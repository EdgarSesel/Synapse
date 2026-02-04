import os
import msgpack
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from contextlib import asynccontextmanager
from backend.core.manager import ConnectionManager
from backend.core.crypto import CryptoVerify
from backend.core.schemas import HandshakePayload, SignalMessage

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
manager = ConnectionManager(REDIS_URL)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Ensure Redis is reachable
    try:
        await manager.redis.ping()
        print("✅ SYSTEM ONLINE: Redis Connection Established")
    except Exception as e:
        print(f"❌ CRITICAL: Redis Unreachable - {e}")
    yield
    # Shutdown logic if needed

app = FastAPI(lifespan=lifespan)

@app.websocket("/ws/v1/grid")
async def websocket_endpoint(websocket: WebSocket):
    # 1. Wait for Binary Handshake
    await websocket.accept()
    client_id = None
    
    try:
        raw_data = await websocket.receive_bytes()
        
        # Deserialize MsgPack
        try:
            unpacked = msgpack.unpackb(raw_data)
            handshake = HandshakePayload(**unpacked)
        except Exception:
            print("Auth Failed: Malformed MsgPack")
            await websocket.close(code=4002)
            return

        # Verify Signature (Zero Trust)
        if not CryptoVerify.verify_handshake(handshake.public_key, handshake.signature, handshake.timestamp):
            print(f"Auth Failed: Invalid Signature from {handshake.public_key[:8]}")
            await websocket.close(code=4001)
            return

        # Connection Accepted
        client_id = handshake.public_key
        await manager.connect(client_id, websocket)
        print(f"🔒 NODE SECURED: {client_id[:8]}...")

        # 2. Main Signal Loop
        while True:
            data = await websocket.receive_bytes()
            payload = msgpack.unpackb(data)
            
            # Construct strict schema
            msg = SignalMessage(
                sender=client_id,
                target=payload.get("target"),
                data=payload.get("data"),
                op_code=payload.get("op", 0)
            )
            
            await manager.route_message(msg)

    except WebSocketDisconnect:
        if client_id:
            await manager.disconnect(client_id)
            print(f"Node Disconnected: {client_id[:8]}")
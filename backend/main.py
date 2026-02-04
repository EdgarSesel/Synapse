import os
import msgpack
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from contextlib import asynccontextmanager
from core.manager import ConnectionManager
from core.crypto import CryptoVerify
from core.schemas import HandshakePayload, SignalMessage
import random

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
manager = ConnectionManager(REDIS_URL)

@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await manager.redis.ping()
        print("✅ SYSTEM ONLINE: Redis Connection Established")
    except Exception as e:
        print(f"❌ CRITICAL: Redis Unreachable - {e}")
    yield

app = FastAPI(lifespan=lifespan)

@app.websocket("/ws/v1/grid")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    client_id = None
    
    try:
        raw_data = await websocket.receive_bytes()
        try:
            unpacked = msgpack.unpackb(raw_data)
            handshake = HandshakePayload(**unpacked)
        except Exception:
            await websocket.close(code=4002)
            return

        if not CryptoVerify.verify_handshake(handshake.public_key, handshake.signature, handshake.timestamp):
            await websocket.close(code=4001)
            return

        client_id = handshake.public_key
        # Connect WITHOUT re-accepting
        await manager.connect(client_id, websocket)
        print(f"🔒 NODE SECURED: {client_id[:8]}...")

        # SEND ACK
        ack = {"op": 255, "message": "IDENTITY_VERIFIED"}
        await websocket.send_bytes(msgpack.packb(ack))
        
        await manager.broadcast_topology_update()

        while True:
            data = await websocket.receive_bytes()
            payload = msgpack.unpackb(data)
            
            op_code = payload.get("op")

            # OP 1: BROADCAST REQUEST (From Controller)
            if op_code == 1:
                print(f"⚡ BROADCASTING JOB FROM {client_id[:8]}")
                # We wrap the data in OP 10 for the workers
                job_packet = msgpack.packb({
                    "sender": client_id,
                    "op": 10, # COMPUTE_TASK
                    "payload": payload.get("data")
                })
                
                # Send to everyone via Redis Manager
                # (Ideally manager handles this, but we iterate locally for the demo)
                for target_id, ws in manager.local_connections.items():
                    # Send to everyone (including self if you want, or exclude self)
                    if target_id != client_id:
                        await ws.send_bytes(job_packet)

            # OP 11: RESULT RESPONSE (From Worker)
            elif op_code == 11:
                target = payload.get("target")
                if target:
                    # Forward the result back to the specific requester
                    msg = SignalMessage(
                        sender=client_id,
                        target=target,
                        data=payload.get("data"),
                        op_code=11
                    )
                    await manager.route_message(msg)

    except WebSocketDisconnect:
        if client_id:
            await manager.disconnect(client_id)
            await manager.broadcast_topology_update()

@app.post("/ingest/signals")
async def ingest_signals(count: int = 100):
    """
    Simulates a Data Engineering pipeline (Role 2 at Kraken).
    Takes 'raw' signals and prepares them for the Compute Grid.
    """
    # 1. Simulate Extract (from a mock Blockchain)
    raw_signals = [
        {"txid": i, "amount": random.random(), "risk_factor": random.uniform(0, 1)}
        for i in range(count)
    ]
    
    # 2. Simulate Transform (Formatting for our MsgPack protocol)
    # This is where 'dbt' or 'Airflow' logic would live in production
    packed_signals = msgpack.packb(raw_signals)
    
    # 3. Load (Push to the Redis queue for the Grid nodes to pick up)
    await manager.redis.lpush("signal_queue", packed_signals)
    
    return {"status": "ingested", "count": count, "pipeline": "ETL_ACTIVE"}
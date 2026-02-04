import msgpack
import asyncio
from fastapi import WebSocket
from redis.asyncio import Redis
from typing import Dict
from .schemas import SignalMessage

class ConnectionManager:
    def __init__(self, redis_url: str):
        self.redis = Redis.from_url(redis_url, decode_responses=False)
        self.local_connections: Dict[str, WebSocket] = {}

    async def connect(self, client_id: str, websocket: WebSocket):
        # REMOVED: await websocket.accept() - It is already accepted in main.py
        self.local_connections[client_id] = websocket
        
        # Register in global topology
        await self.redis.hset("topology:nodes", client_id, "online")
        
        # Spawn the Redis listener for this specific node
        asyncio.create_task(self._subscribe_to_redis(client_id, websocket))

    async def disconnect(self, client_id: str):
        if client_id in self.local_connections:
            del self.local_connections[client_id]
        await self.redis.hdel("topology:nodes", client_id)

    async def route_message(self, message: SignalMessage):
        packed_msg = msgpack.packb(message.model_dump())
        
        if message.target in self.local_connections:
            await self.local_connections[message.target].send_bytes(packed_msg)
        else:
            await self.redis.publish(f"channel:{message.target}", packed_msg)

    async def _subscribe_to_redis(self, client_id: str, websocket: WebSocket):
        pubsub = self.redis.pubsub()
        await pubsub.subscribe(f"channel:{client_id}")
        
        try:
            async for message in pubsub.listen():
                if message["type"] == "message":
                    await websocket.send_bytes(message["data"])
        except Exception as e:
            print(f"DEBUG: Redis sub closed for {client_id}")

    async def broadcast_topology_update(self):
        nodes = list(self.local_connections.keys())
        packet = msgpack.packb({
            "op": 254, # Op 254 = TOPOLOGY_SYNC
            "nodes": nodes
        })
        for ws in self.local_connections.values():
            await ws.send_bytes(packet)
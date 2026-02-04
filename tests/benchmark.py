import sys
import os
import asyncio
import time
import msgpack
import websockets
import random
import string

# Fix Imports so we can see 'backend' modules
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from backend.core.crypto import CryptoVerify
import nacl.signing
import nacl.encoding

# --- BENCHMARK CONFIG ---
SERVER_URL = "ws://localhost:8000/ws/v1/grid"
NUM_MESSAGES = 1000  # High frequency test

class BenchmarkNode:
    def __init__(self):
        # 1. Generate Ed25519 Identity
        self.signing_key = nacl.signing.SigningKey.generate()
        self.verify_key = self.signing_key.verify_key
        
        self.private_hex = self.signing_key.encode(encoder=nacl.encoding.HexEncoder).decode('utf-8')
        self.public_hex = self.verify_key.encode(encoder=nacl.encoding.HexEncoder).decode('utf-8')
        
    def create_handshake(self) -> bytes:
        """Create a signed binary payload."""
        timestamp = time.time()
        
        # Sign the timestamp to prove identity
        message = str(timestamp).encode('utf-8')
        signed = self.signing_key.sign(message)
        signature_hex = signed.signature.hex()
        
        payload = {
            "public_key": self.public_hex,
            "timestamp": timestamp,
            "signature": signature_hex
        }
        
        # Pack to Binary (MsgPack)
        return msgpack.packb(payload)

async def run_stress_test():
    print(f"🚀 INITIALIZING SYNAPSE BENCHMARK")
    print(f"🎯 TARGET: {SERVER_URL}")
    
    node = BenchmarkNode()
    
    try:
        async with websockets.connect(SERVER_URL) as ws:
            # 1. AUTHENTICATE
            t0 = time.perf_counter()
            handshake = node.create_handshake()
            await ws.send(handshake)
            
            print(f"🔒 HANDSHAKE SENT ({len(handshake)} bytes). Waiting for protocol accept...")
            
            # If server doesn't close connection immediately, we are in.
            # (In a real protocol, server would send an ACK, but for now we proceed)
            
            # 2. LATENCY TEST
            print(f"⚡ STARTING {NUM_MESSAGES} MSG BURST...")
            
            start_time = time.perf_counter()
            
            for i in range(NUM_MESSAGES):
                # Construct a binary signal packet
                # Target self to measure round-trip
                signal = {
                    "target": node.public_hex, 
                    "data": f"payload_{i}".encode('utf-8'),
                    "op": 1
                }
                packed = msgpack.packb(signal)
                await ws.send(packed)
                
                # In a real relay, we'd wait for echo, but here we blast
                # to test server throughput
                
            end_time = time.perf_counter()
            duration = end_time - start_time
            tps = NUM_MESSAGES / duration
            
            print(f"✅ COMPLETED.")
            print(f"---------------------------------------------")
            print(f"⏱  TOTAL TIME:   {duration:.4f} seconds")
            print(f"📈 THROUGHPUT:   {tps:.2f} messages/sec")
            print(f"📦 BYTES SENT:   {NUM_MESSAGES * len(packed) / 1024:.2f} KB")
            print(f"---------------------------------------------")

    except Exception as e:
        print(f"❌ TEST FAILED: {e}")

if __name__ == "__main__":
    asyncio.run(run_stress_test())
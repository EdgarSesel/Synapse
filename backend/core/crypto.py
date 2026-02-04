import nacl.signing
import nacl.exceptions
from nacl.encoding import HexEncoder
import time

class CryptoVerify:
    @staticmethod
    def verify_handshake(public_key_hex: str, signature_hex: str, timestamp: float) -> bool:
        """
        Ed25519 Detached Signature Verification.
        """
        # 1. CLOCK SYNC: 10-second safety window
        current_time = time.time()
        if abs(current_time - timestamp) > 10.0:
            print(f"❌ AUTH FAILED: Clock Drift ({abs(current_time - timestamp):.2f}s)")
            return False

        try:
            # 2. PREPARE KEY: Load the public key from hex
            verify_key = nacl.signing.VerifyKey(public_key_hex, encoder=HexEncoder)
            
            # 3. PREPARE MESSAGE: Use integer string to ensure JS and Python match exactly
            # We convert to int to drop any decimal points (e.g., "1738360000")
            message = str(int(timestamp)).encode('utf-8')
            
            # 4. DECODE SIGNATURE: Convert 128-char Hex string to 64-byte raw bytes
            signature_bytes = HexEncoder.decode(signature_hex)
            
            # 5. VERIFY: In PyNaCl, verify(message, signature) handles detached sigs
            verify_key.verify(message, signature_bytes)
            return True
        except Exception as e:
            print(f"❌ AUTH FAILED: Crypto mismatch - {e}")
            return False
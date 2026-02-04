from pydantic import BaseModel, Field
from typing import Optional, Any

class HandshakePayload(BaseModel):
    """
    Initial packet sent upon connection.
    Must contain cryptographic proof of identity.
    """
    public_key: str = Field(..., description="Ed25519 Public Key (Hex)")
    timestamp: float = Field(..., description="UTC Timestamp for Replay Protection")
    signature: str = Field(..., description="Signed Timestamp (Hex)")

class SignalMessage(BaseModel):
    """
    Standard routing packet.
    Server does NOT decrypt 'data'. It blindly routes based on 'target'.
    """
    sender: str
    target: str
    data: bytes # Raw binary payload (could be encrypted tensors)
    op_code: int # 0=Heartbeat, 1=Job, 2=Result
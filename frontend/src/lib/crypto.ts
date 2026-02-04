import nacl from 'tweetnacl';
import util from 'tweetnacl-util';

function toHex(byteArray: Uint8Array): string {
  return Array.from(byteArray)
    .map((byte) => ('0' + (byte & 0xFF).toString(16)).slice(-2))
    .join('');
}

export class CryptoEngine {
  identityKeyPair: nacl.SignKeyPair;

  constructor() {
    this.identityKeyPair = nacl.sign.keyPair();
  }

  getPublicKeyHex(): string {
    return toHex(this.identityKeyPair.publicKey);
  }

  signTimestamp(timestamp: number): string {
    const message = util.decodeUTF8(timestamp.toString());
    const signature = nacl.sign.detached(message, this.identityKeyPair.secretKey);
    return toHex(signature);
  }

  // --- KRAKEN-GRADE SECURITY (AES-GCM) ---

  async generateAndExportSessionKey(): Promise<{ key: CryptoKey, raw: Uint8Array }> {
    const key = await window.crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      true,
      ["encrypt", "decrypt"]
    );
    const rawBuffer = await window.crypto.subtle.exportKey("raw", key);
    return { key, raw: new Uint8Array(rawBuffer) };
  }

  async importSessionKey(rawKey: Uint8Array): Promise<CryptoKey> {
    return await window.crypto.subtle.importKey(
      "raw",
      // Cast to satisfy TS strictness
      rawKey as unknown as BufferSource,
      { name: "AES-GCM" },
      true,
      ["encrypt", "decrypt"]
    );
  }

  async encryptData(data: Uint8Array, key: CryptoKey): Promise<{ iv: Uint8Array, ciphertext: Uint8Array }> {
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    
    const ciphertextBuffer = await window.crypto.subtle.encrypt(
      { name: "AES-GCM", iv: iv as unknown as BufferSource },
      key,
      data as unknown as BufferSource
    );
    
    return { iv, ciphertext: new Uint8Array(ciphertextBuffer) };
  }

  async decryptData(ciphertext: ArrayBuffer | Uint8Array, key: CryptoKey, iv: Uint8Array): Promise<Uint8Array> {
    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as unknown as BufferSource },
      key,
      ciphertext as unknown as BufferSource
    );
    
    return new Uint8Array(decryptedBuffer);
  }
}
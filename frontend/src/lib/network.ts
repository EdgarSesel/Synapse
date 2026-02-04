import { encode, decode } from '@msgpack/msgpack';
import { CryptoEngine } from './crypto';
import { GPUEngine } from './gpu';

export class SynapseNode {
  public peers: string[] = [];
  public onTopologyUpdate?: (nodes: string[]) => void;
  public onComputeComplete?: (duration: number, size: number) => void;
  ws: WebSocket | null = null;
  crypto: CryptoEngine;
  gpu: GPUEngine;
  statusCallback: (status: string) => void;

  constructor(onStatus: (s: string) => void) {
    this.crypto = new CryptoEngine();
    this.statusCallback = onStatus;
    this.gpu = new GPUEngine();
  }

  connect(url: string) {
    this.ws = new WebSocket(url);
    this.ws.binaryType = 'arraybuffer';

    this.ws.onopen = () => {
      this.statusCallback('HANDSHAKING');
      this.performHandshake();
    };

    this.ws.onmessage = async (event) => {
      try {
        const data: any = decode(new Uint8Array(event.data as ArrayBuffer));
        
        if (data.op === 255) {
          this.statusCallback('ONLINE');
        } else if (data.op === 254) {
          this.peers = data.nodes;
          if (this.onTopologyUpdate) this.onTopologyUpdate(data.nodes);
        }
        else if (data.op === 10) { 
           console.log("🔒 SECURE_TASK_RECEIVED from", data.sender);
           await this.handleComputeTask(data.sender, data.payload);
        }
        else if (data.op === 11) {
           console.log(`✅ SECURE_RESULT_RECEIVED from ${data.sender?.slice(0,8)}`);
        }
      } catch (e) {
        console.error("Protocol Error:", e);
      }
    };

    this.ws.onclose = () => this.statusCallback('DISCONNECTED');
  }

  performHandshake() {
    if (!this.ws) return;
    const timestamp = Math.floor(Date.now() / 1000); 
    const signature = this.crypto.signTimestamp(timestamp);
    const pubKey = this.crypto.getPublicKeyHex();

    const payload = {
      public_key: pubKey,
      timestamp: timestamp,
      signature: signature
    };

    this.ws.send(encode(payload));
  }

  async broadcastTask() {
    if (!this.ws) return;
    const size = 2048;
    const matA = new Float32Array(size * size).fill(1.5);
    const matB = new Float32Array(size * size).fill(2.0);

    // 1. Prepare Data
    const innerPayload = encode({
        matA: new Uint8Array(matA.buffer),
        matB: new Uint8Array(matB.buffer),
        rowsA: size, colsA: size, colsB: size
    });

    // 2. Encrypt (E2EE)
    console.log("🔒 GENERATING SESSION KEY & ENCRYPTING...");
    const session = await this.crypto.generateAndExportSessionKey();
    const encrypted = await this.crypto.encryptData(innerPayload, session.key);
    
    // 3. Broadcast Encrypted Blob + Key
    const packet = encode({
        op: 1, 
        data: {
            key: session.raw, 
            iv: encrypted.iv,
            ciphertext: encrypted.ciphertext
        }
    });
    
    this.ws.send(packet);
    
    // 4. Run Locally (Loopback for UI)
    setTimeout(() => {
        this.handleComputeTask('SELF', { 
            key: session.raw, 
            iv: encrypted.iv, 
            data: encrypted.ciphertext // Matches the payload structure
        });
    }, 50);
  }

  async handleComputeTask(sender: string, payload: any) {
    try {
        await this.gpu.init();
        
        // 1. Decrypt incoming task
        const sessionKey = await this.crypto.importSessionKey(payload.key);
        const decryptedBytes = await this.crypto.decryptData(payload.data, sessionKey, payload.iv);
        const taskData: any = decode(decryptedBytes);

        // Bypass SharedArrayBuffer strictness
        const matA = new Float32Array(taskData.matA.buffer as ArrayBuffer);
        const matB = new Float32Array(taskData.matB.buffer as ArrayBuffer);
        
        console.log("⚙️ COMPUTING ON GPU...");
        const t0 = performance.now();
        
        // 2. Compute
        const result = await this.gpu.compute(matA, matB, taskData.rowsA, taskData.colsA, taskData.colsB);
        
        const duration = performance.now() - t0;
        console.log(`⚡ COMPUTE FINISHED in ${duration.toFixed(2)}ms`);

        // SUCCESS UI UPDATE
        if (this.onComputeComplete) {
            this.onComputeComplete(duration, result.length);
        }

        // 3. Encrypt Result
        if (sender !== 'SELF') {
            const resultBlob = encode({ result: new Uint8Array(result.buffer) });
            const { iv: resIv, ciphertext: resCipher } = await this.crypto.encryptData(resultBlob, sessionKey);
            
            this.sendResult(sender, resCipher, resIv, duration);
        }
    } catch (e) {
        console.error("SECURE_COMPUTE_FAILED:", e);
        // FAILURE UI UPDATE (Unstuck the UI)
        // Passing 0 duration signals a failure/stop to the UI
        if (this.onComputeComplete) {
            this.onComputeComplete(0, 0); 
        }
    }
  }

  sendResult(target: string, ciphertext: Uint8Array, iv: Uint8Array, duration: number) {
    if (!this.ws) return;
    const packet = encode({
        target: target,
        op: 11,
        data: { 
            iv: iv,
            ciphertext: ciphertext,
            duration: duration
        }
    });
    this.ws.send(packet);
  }

  // --- CPU BENCHMARK ---
  async runCpuBenchmark(targetSize: number): Promise<number> {
    const t0 = performance.now();
    const testSize = 256; 
    const a = new Float32Array(testSize * testSize).fill(1.5);
    const b = new Float32Array(testSize * testSize).fill(2.0);
    const res = new Float32Array(testSize * testSize);

    for (let row = 0; row < testSize; row++) {
      for (let col = 0; col < testSize; col++) {
        let sum = 0;
        for (let k = 0; k < testSize; k++) {
          sum += a[row * testSize + k] * b[k * testSize + col];
        }
        res[row * testSize + col] = sum;
      }
    }

    const t1 = performance.now();
    const actualTime = t1 - t0;
    const ratio = targetSize / testSize;
    return actualTime * (ratio * ratio * ratio); 
  }
}
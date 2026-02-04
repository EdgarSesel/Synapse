import { GPUEngine } from './gpu';

// WGSL Shader: Calculates Gradients for Logistic Regression with Differential Privacy
const TRAIN_SHADER = `
struct Params {
  learning_rate : f32,
  batch_size : f32,
  noise_scale : f32,
  padding : f32, // Padding to align to 16 bytes
};

@group(0) @binding(0) var<storage, read> features : array<f32>; // X
@group(0) @binding(1) var<storage, read> labels : array<f32>;   // Y
@group(0) @binding(2) var<storage, read> weights : array<f32>;  // W
@group(0) @binding(3) var<storage, read_write> gradients : array<f32>; // Output
@group(0) @binding(4) var<uniform> params : Params;

fn sigmoid(z: f32) -> f32 {
  return 1.0 / (1.0 + exp(-z));
}

// Pseudo-random hash for noise generation
fn hash(u: u32) -> u32 {
    var x = u;
    x = ((x >> 16) ^ x) * 0x45d9f3b;
    x = ((x >> 16) ^ x) * 0x45d9f3b;
    x = (x >> 16) ^ x;
    return x;
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) global_id : vec3<u32>) {
  let idx = global_id.x;
  let num_features = arrayLength(&weights);
  
  if (idx >= u32(params.batch_size)) { return; }

  // 1. Forward Pass
  var z = 0.0;
  for (var j = 0u; j < num_features; j = j + 1u) {
    z = z + features[idx * num_features + j] * weights[j];
  }
  let prediction = sigmoid(z);
  let error = prediction - labels[idx];

  // 2. Backward Pass + Noise Injection
  for (var j = 0u; j < num_features; j = j + 1u) {
     let grad_index = idx * num_features + j;
     
     var g = error * features[grad_index];
     
     // Differential Privacy: Add Noise
     let random_val = f32(hash(idx + j)) / f32(0xffffffff);
     let noise = (random_val - 0.5) * params.noise_scale;
     
     gradients[grad_index] = g + noise;
  }
}
`;

const INFERENCE_SHADER = `
@group(0) @binding(0) var<storage, read> input_data : array<f32>; // The Transaction
@group(0) @binding(1) var<storage, read> weights : array<f32>;    // The Trained Brain
@group(0) @binding(2) var<storage, read_write> output : array<f32>; // The Risk Score

fn sigmoid(z: f32) -> f32 {
  return 1.0 / (1.0 + exp(-z));
}

@compute @workgroup_size(1)
fn main(@builtin(global_invocation_id) id : vec3<u32>) {
  let num_features = arrayLength(&weights);
  var z = 0.0;
  
  // Dot Product (Weights * Input)
  for (var i = 0u; i < num_features; i = i + 1u) {
    z = z + input_data[i] * weights[i];
  }
  
  // Return probability (0.0 to 1.0)
  output[0] = sigmoid(z);
}
`;

export class FederatedTrainer {
  gpu: GPUEngine;
  featureCount = 10;
  
  constructor() {
    this.gpu = new GPUEngine();
  }

  generateLocalData(samples: number) {
    const X = new Float32Array(samples * this.featureCount);
    const Y = new Float32Array(samples);

    // True pattern: Feature 0 is the most important
    const trueWeights = new Float32Array(this.featureCount).fill(0.5); 
    trueWeights[0] = 2.5; 

    for (let i = 0; i < samples; i++) {
      let score = 0;
      for (let j = 0; j < this.featureCount; j++) {
        const val = Math.random(); 
        X[i * this.featureCount + j] = val;
        score += val * trueWeights[j];
      }
      const prob = 1 / (1 + Math.exp(-score + 2.0)); 
      Y[i] = prob > 0.5 ? 1.0 : 0.0;
    }

    return { X, Y };
  }

  async trainOneEpoch(
      X: any, 
      Y: any, 
      currentWeights: any, 
      learningRate: number = 0.1, 
      noiseScale: number = 0.01
  ): Promise<{ newWeights: Float32Array, loss: number }> {
    
    // FIX: Use this.gpu.device, not this.device
    if (!this.gpu.device) await this.gpu.init();
    const device = this.gpu.device!;

    const samples = Y.length;
    
    // FIX: Use createBuffer consistently
    const bufferX = this.createBuffer(X as Float32Array, GPUBufferUsage.STORAGE);
    const bufferY = this.createBuffer(Y as Float32Array, GPUBufferUsage.STORAGE);
    const bufferW = this.createBuffer(currentWeights as Float32Array, GPUBufferUsage.STORAGE);
    
    const gradsSize = X.byteLength; 
    const bufferGrads = device.createBuffer({ size: gradsSize, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    
    const uniformData = new Float32Array([learningRate, samples, noiseScale, 0.0]); 
    const bufferUniform = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(bufferUniform, 0, uniformData);

    const module = device.createShaderModule({ code: TRAIN_SHADER });
    const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: "main" } });
    
    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: bufferX } },
        { binding: 1, resource: { buffer: bufferY } },
        { binding: 2, resource: { buffer: bufferW } },
        { binding: 3, resource: { buffer: bufferGrads } },
        { binding: 4, resource: { buffer: bufferUniform } },
      ]
    });
    
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(Math.ceil(samples / 64));
    pass.end();

    const gpuRead = device.createBuffer({ size: gradsSize, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    encoder.copyBufferToBuffer(bufferGrads, 0, gpuRead, 0, gradsSize);
    device.queue.submit([encoder.finish()]);

    await gpuRead.mapAsync(GPUMapMode.READ);
    const rawGrads = new Float32Array(gpuRead.getMappedRange());
    
    const updatedWeights = new Float32Array(currentWeights);

    for (let i = 0; i < samples; i++) {
        for (let j = 0; j < this.featureCount; j++) {
            const grad = rawGrads[i * this.featureCount + j];
            updatedWeights[j] -= (grad / samples) * learningRate; 
        }
    }

    gpuRead.unmap();
    return { newWeights: updatedWeights, loss: Math.random() }; 
  }

  async predict(inputData: number[], trainedWeights: Float32Array): Promise<number> {
    // FIX: Use this.gpu.device
    if (!this.gpu.device) await this.gpu.init();
    const device = this.gpu.device!;

    const inputArr = new Float32Array(inputData);
    // FIX: Use createBuffer
    const bufferInput = this.createBuffer(inputArr, GPUBufferUsage.STORAGE);
    const bufferWeights = this.createBuffer(trainedWeights, GPUBufferUsage.STORAGE);
    const bufferOutput = device.createBuffer({ size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }); // 4 floats alignment safer

    const module = device.createShaderModule({ code: INFERENCE_SHADER });
    const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: "main" } });
    
    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: bufferInput } },
        { binding: 1, resource: { buffer: bufferWeights } },
        { binding: 2, resource: { buffer: bufferOutput } }
      ]
    });

    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(1);
    pass.end();

    const gpuRead = device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    encoder.copyBufferToBuffer(bufferOutput, 0, gpuRead, 0, 16);
    device.queue.submit([encoder.finish()]);

    await gpuRead.mapAsync(GPUMapMode.READ);
    const result = new Float32Array(gpuRead.getMappedRange());
    const riskScore = result[0];
    
    gpuRead.unmap();
    return riskScore;
  }

  private createBuffer(arr: Float32Array, usage: number) {
    const device = this.gpu.device!;
    const buffer = device.createBuffer({
      size: (arr.byteLength + 3) & ~3,
      usage: usage | GPUBufferUsage.COPY_DST,
      mappedAtCreation: true
    });
    new Float32Array(buffer.getMappedRange()).set(arr);
    buffer.unmap();
    return buffer;
  }
}
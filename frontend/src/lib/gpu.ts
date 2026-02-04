// WGSL Shader for Matrix Multiplication
const SHADER_CODE = `
struct Matrix {
  size : vec2<f32>,
  numbers : array<f32>,
};

@group(0) @binding(0) var<storage, read> firstMatrix : Matrix;
@group(0) @binding(1) var<storage, read> secondMatrix : Matrix;
@group(0) @binding(2) var<storage, read_write> resultMatrix : Matrix;

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) global_id : vec3<u32>) {
  // Use dimensions from the First and Second matrices which are read-only and pre-populated
  let sizeX = u32(secondMatrix.size.x); // Cols of B
  let sizeY = u32(firstMatrix.size.y); // Rows of A

  if (global_id.x >= sizeX || global_id.y >= sizeY) {
    return;
  }

  let resultCell = vec2<u32>(global_id.x, global_id.y);
  var result = 0.0;
  
  // Dot Product
  for (var i = 0u; i < u32(firstMatrix.size.x); i = i + 1u) {
    let a = i + resultCell.y * u32(firstMatrix.size.x);
    let b = resultCell.x + i * u32(secondMatrix.size.x);
    result = result + firstMatrix.numbers[a] * secondMatrix.numbers[b];
  }

  let index = resultCell.y * sizeX + resultCell.x;
  resultMatrix.numbers[index] = result;
  
  // Write dimensions to result for readback (optional, but good practice)
  if (index == 0u) {
    resultMatrix.size = vec2<f32>(f32(sizeX), f32(sizeY));
  }
}
`;

export class GPUEngine {
  device: GPUDevice | null = null;

  async init() {
    if (!navigator.gpu) throw new Error("WebGPU not supported");
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error("No GPU adapter found");
    this.device = await adapter.requestDevice();
  }

  async compute(matrixA: Float32Array, matrixB: Float32Array, rowsA: number, colsA: number, colsB: number): Promise<Float32Array> {
    if (!this.device) await this.init();
    const device = this.device!;

    // 1. Create Buffers
    const gpuBufferA = this.createBuffer(matrixA, rowsA, colsA);
    const gpuBufferB = this.createBuffer(matrixB, colsA, colsB);
    
    // Result needs space for data + 2 floats for dimensions
    const resultBufferSize = Float32Array.BYTES_PER_ELEMENT * (rowsA * colsB + 2);
    // Align to 4 bytes
    const alignedSize = (resultBufferSize + 3) & ~3;

    const resultBuffer = device.createBuffer({
      size: alignedSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
    });

    // Initialize Result Buffer Headers (Rows, Cols) so shader logic holds up
    const dimensions = new Float32Array([rowsA, colsB]);
    device.queue.writeBuffer(resultBuffer, 0, dimensions);

    // 2. Setup Pipeline
    const bindGroupLayout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } }
      ]
    });

    const bindGroup = device.createBindGroup({
      layout: bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: gpuBufferA } },
        { binding: 1, resource: { buffer: gpuBufferB } },
        { binding: 2, resource: { buffer: resultBuffer } }
      ]
    });

    const shaderModule = device.createShaderModule({ code: SHADER_CODE });
    const pipeline = device.createComputePipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
      compute: { module: shaderModule, entryPoint: "main" }
    });

    // 3. Dispatch
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(Math.ceil(colsB / 8), Math.ceil(rowsA / 8));
    pass.end();

    // 4. Retrieve
    const gpuReadBuffer = device.createBuffer({ 
        size: alignedSize, 
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ 
    });
    
    encoder.copyBufferToBuffer(resultBuffer, 0, gpuReadBuffer, 0, alignedSize);
    device.queue.submit([encoder.finish()]);

    // Safety Timeout for MapAsync
    const mapPromise = gpuReadBuffer.mapAsync(GPUMapMode.READ);
    const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error("GPU Timeout - Driver Unresponsive")), 3000)
    );

    try {
        await Promise.race([mapPromise, timeoutPromise]);
        const result = new Float32Array(gpuReadBuffer.getMappedRange());
        const output = result.slice(2); // Skip header
        gpuReadBuffer.unmap();
        return output;
    } catch (e) {
        console.error("GPU Error:", e);
        throw e; // Propagate error to network layer
    }
  }

  private createBuffer(arr: Float32Array, rows: number, cols: number) {
    const paddedArr = new Float32Array(2 + arr.length);
    paddedArr[0] = rows; 
    paddedArr[1] = cols;
    paddedArr.set(arr, 2);

    const buffer = this.device!.createBuffer({
      size: (paddedArr.byteLength + 3) & ~3,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      mappedAtCreation: true
    });
    new Float32Array(buffer.getMappedRange()).set(paddedArr);
    buffer.unmap();
    return buffer;
  }
}
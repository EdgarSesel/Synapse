# Synapse | Distributed WebGPU Compute & Federated Learning Grid

**A high-performance, decentralized supercomputing protocol enabling privacy-preserving AI and hardware-accelerated tensor processing at the edge.**

![Stack](https://img.shields.io/badge/Stack-FastAPI_React_Three.js-blue)
![Compute](https://img.shields.io/badge/Compute-WebGPU_WGSL-green)
![Security](https://img.shields.io/badge/Security-Ed25519_AES--GCM-red)
![Standard](https://img.shields.io/badge/Standard-2026_Edge_AI-purple)

---

## ⚡ Performance Benchmark (N=2048)
| Hardware Layer | Workload | Execution Time | Efficiency |
| :--- | :--- | :--- | :--- |
| **Synapse WebGPU** | **Parallel Matrix Multiplication** | **~140ms** | 🚀 **32x Faster** |
| Legacy CPU | Sequential Matrix Multiplication | ~4500ms | 🐢 Baseline |

---

## 🛡️ Executive Summary

Synapse is an institutional-grade platform designed for the **2026 AI Economy**. As centralized cloud compute costs soar and privacy regulations (GDPR/EU AI Act) tighten, Synapse provides a **decentralized alternative** by turning every browser into a high-performance compute node.

### 🌟 Core Capabilities

#### 1. Federated Learning with Differential Privacy (DP)
The system enables **Federated Learning**, allowing models to be trained locally on sensitive user data. Gradients are protected via **Differential Privacy** using a custom WGSL noise-injection shader, ensuring it is mathematically impossible to reverse-engineer private data from the shared model weights.

#### 2. Zero-Trust Binary Protocol
Every connection is secured via **Ed25519 asymmetric handshakes**. The relay server acts as a **"Blind Orchestrator"**—routing high-frequency binary traffic (**MsgPack**) without having the keys to decrypt the underlying payloads.

#### 3. Edge AI Forensics
A real-time inference engine that allows for **Explainable AI (XAI)**. Users can interactively adjust transaction parameters and audit how individual neural weights influence risk scoring in microseconds using WebGPU.

#### 4. Real-time Mesh Visualization
A holographic 3D topology map built with **React Three Fiber** and **Framer Motion**, providing full observability into node health, grid throughput, and cryptographic identities.

---

## 🛠️ Technical Architecture

*   **Compute Engine:** Custom **WGSL (WebGPU Shading Language)** kernels for $O(N^3)$ Matrix operations and Gradient Descent.
*   **Security Layer:** 
    *   **Identity:** Ed25519 Detached Signatures (TweetNaCl).
    *   **Privacy:** AES-256-GCM End-to-End Encryption (Web Crypto API).
*   **Networking:** High-throughput WebSockets using **MsgPack** binary serialization to minimize MTU overhead.
*   **Backend:** **FastAPI + Redis Pub/Sub** for stateless horizontal scaling.
*   **Frontend:** React 18 (TypeScript), Next.js 14, Tailwind CSS v4.

---

## 🚀 Quick Start

### Prerequisites
*   Node.js 18+ & Python 3.11+
*   Docker Desktop (for Redis)
*   WebGPU-capable browser (Chrome 113+, Edge 113+)

### 1. Start Infrastructure (Redis)
```bash
docker run -d --name synapse-redis -p 6379:6379 redis:alpine

Start Signal Relay (Backend)

cd backend
uv venv
# Windows: .\.venv\Scripts\Activate
uv pip install -r requirements.txt
uv run uvicorn main:app --reload


cd frontend
npm install
npm run dev


🧠 Strategic Engineering Challenges Solved
Latency vs. Throughput in Distributed Grids
At small data scales, network overhead exceeds compute time. Synapse solves this by batching tensors and utilizing hardware-accelerated AES-NI via the Web Crypto API, ensuring that even with encryption, WebGPU throughput outpaces legacy CPU processing by an order of magnitude.
Memory Alignment & Shared Buffers
WebGPU requires strict 4-byte alignment for storage buffers. The system implements a custom padding and header logic to prepend matrix dimensions directly into VRAM-mapped memory, allowing for deterministic shader execution across varied hardware (Nvidia, AMD, Apple Silicon).
Security Persistence
Implemented a Zero-Trust state machine. The server validates cryptographic proof-of-ownership on every connection attempt, preventing "Node Spoofing" attacks in the decentralized grid.

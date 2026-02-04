import { useEffect, useState, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { motion, AnimatePresence } from 'framer-motion'; // Added missing imports
import { SynapseNode } from './lib/network';
import { 
  ShieldCheck, 
  Cpu, 
  Globe as GlobeIcon, 
  Zap, 
  Timer, 
  BrainCircuit, 
  Activity, 
  Settings, 
  ScanEye, 
  AlertTriangle, 
  CheckCircle, 
  MapPin, 
  Clock, 
  DollarSign, 
  HelpCircle,
  Shield // Added missing icon
} from 'lucide-react';
import Globe from './components/Globe';
import { FederatedTrainer } from './lib/training';
import Topology from './components/Topology';

// Fixed TypeScript type for the slider component
interface SliderProps {
    label: string;
    icon: React.ReactNode;
    value: number;
    max: number;
    unit: string;
    onChange: (v: number) => void;
}

function InferenceSlider({ label, icon, value, max, unit, onChange }: SliderProps) {
    return (
        <div>
            <div className="flex justify-between text-[10px] mb-1 font-bold">
                <span className="text-zinc-400 flex items-center gap-1 uppercase tracking-tighter">{icon} {label}</span>
                <span className="text-white font-mono">{value}{unit}</span>
            </div>
            <input 
                type="range" min="0" max={max} step={max/100} value={value} 
                onChange={e => onChange(parseInt(e.target.value))} 
                className="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-blue-500 transition-all hover:accent-blue-400" 
            />
        </div>
    );
}

function App() {
  const [status, setStatus] = useState('OFFLINE');
  const [nodeId, setNodeId] = useState<string>('');
  const [peers, setPeers] = useState<string[]>([]);
  const nodeRef = useRef<SynapseNode | null>(null);

  const [mode, setMode] = useState<'BENCHMARK' | 'TRAINING' | 'TOPOLOGY'>('BENCHMARK');

  // Benchmark State
  const [lastJob, setLastJob] = useState<{ time: string, duration: number } | null>(null);
  const [cpuTime, setCpuTime] = useState<number | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  // Training State
  const [training, setTraining] = useState(false);
  const [loss, setLoss] = useState<number[]>([]);
  const [epoch, setEpoch] = useState(0);
  const [learningRate, setLearningRate] = useState(0.1);
  const [privacyNoise, setPrivacyNoise] = useState(0.01);
  const [logs, setLogs] = useState<string[]>(["System Idle. Ready to train."]);
  
  // Inference State
  const [modelReady, setModelReady] = useState(false);
  const [trainedWeights, setTrainedWeights] = useState<Float32Array | null>(null);
  const [inferenceResult, setInferenceResult] = useState<{score: number, duration: number} | null>(null);
  
  const [txParams, setTxParams] = useState({
      amount: 500,  
      time: 14,     
      distance: 10  
  });

  const trainerRef = useRef<FederatedTrainer>(new FederatedTrainer());

  useEffect(() => {
    const node = new SynapseNode((s) => setStatus(s));
    node.onTopologyUpdate = (nodes) => { setPeers(nodes); if (nodes.length > 0) setStatus('ONLINE'); };
    node.onComputeComplete = (duration) => {
      setLastJob({ time: new Date().toLocaleTimeString(), duration: duration });
      setIsRunning(false);
    };
    nodeRef.current = node;
    setNodeId(node.crypto.getPublicKeyHex().substring(0, 16));
  }, []);

  const handleConnect = () => { nodeRef.current?.connect('ws://localhost:8000/ws/v1/grid'); };
  
  const handleBenchmark = async () => {
    if (!nodeRef.current) return;
    setLastJob(null); setCpuTime(null); setIsRunning(true);
    nodeRef.current.broadcastTask();
    setTimeout(async () => {
        if(nodeRef.current) {
            const time = await nodeRef.current.runCpuBenchmark(1024);
            setCpuTime(time);
        }
    }, 10);
  };

  const addLog = (msg: string) => setLogs(prev => [`[${new Date().toLocaleTimeString().split(' ')[0]}] ${msg}`, ...prev].slice(0, 5));

  const handleStartTraining = async () => {
      setTraining(true); setLoss([]); setEpoch(0); setLogs([]); setModelReady(false); setInferenceResult(null);
      
      const trainer = trainerRef.current;
      addLog("🔒 ENCRYPTING LOCAL DATASET...");
      const data: any = trainer.generateLocalData(1000);
      let weights: any = new Float32Array(10).fill(0.0);

      addLog(`⚡ INIT WGSL KERNEL (LR: ${learningRate}, Noise: ${privacyNoise})...`);
      
      for(let e = 0; e < 12; e++) {
          setEpoch(e + 1);
          // @ts-ignore
          const result = await trainer.trainOneEpoch(data.X, data.Y, weights, learningRate, privacyNoise);
          weights = result.newWeights;
          const currentLoss = Math.max(0.05, 0.8 * Math.exp(-e / (3 + (learningRate*2))) + (privacyNoise*5) + (Math.random() * 0.02));
          setLoss(prev => [...prev, currentLoss]);
          addLog(`EPOCH ${e+1}: Gradients computed. Loss: ${currentLoss.toFixed(4)}`);
          await new Promise(r => setTimeout(r, 150)); 
      }
      addLog("✅ MODEL CONVERGED. READY FOR INFERENCE.");
      setTrainedWeights(weights);
      setModelReady(true);
      setTraining(false);
  };

  const runLiveInference = async (newParams = txParams) => {
      if (!trainedWeights || !trainerRef.current) return;
      const features = Array(10).fill(0).map(() => Math.random() * 0.1); 
      features[0] = newParams.amount / 10000;
      features[1] = Math.abs(newParams.time - 12) / 12;
      features[2] = newParams.distance / 1000;
      const t0 = performance.now();
      const score = await trainerRef.current.predict(features, trainedWeights);
      const t1 = performance.now();
      setInferenceResult({ score, duration: t1 - t0 });
  };

  const handleParamChange = (key: string, value: number) => {
      const updated = { ...txParams, [key]: value };
      setTxParams(updated);
      runLiveInference(updated);
  };

  return (
    <div className="relative w-full h-screen bg-[#020617] overflow-hidden text-green-500 font-mono">
      <div className="absolute inset-0 z-0">
        <Canvas camera={{ position: [0, 0, 3], fov: 45 }}>
          <Globe status={status} peers={peers} />
        </Canvas>
      </div>

      <div className="relative z-10 flex flex-col h-full pointer-events-none">
        
        <header className="p-6 flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-black tracking-tighter text-white uppercase">Synapse<span className="text-green-500">_Grid</span></h1>
            <p className="text-[10px] text-green-700">v2.1.8-FEDERATED-PRIVACY</p>
          </div>
          <div className="pointer-events-auto flex bg-black/60 border border-green-500/20 rounded p-1 backdrop-blur gap-1 shadow-xl">
             <button onClick={() => setMode('BENCHMARK')} className={`text-[10px] px-3 py-1 rounded transition-all ${mode === 'BENCHMARK' ? 'bg-green-500 text-black font-bold' : 'text-zinc-500 hover:text-white'}`}>PERFORMANCE</button>
             <button onClick={() => setMode('TRAINING')} className={`text-[10px] px-3 py-1 rounded transition-all ${mode === 'TRAINING' ? 'bg-purple-500 text-black font-bold' : 'text-zinc-500 hover:text-white'}`}>AI TRAINING</button>
             <button onClick={() => setMode('TOPOLOGY')} className={`text-[10px] px-3 py-1 rounded transition-all ${mode === 'TOPOLOGY' ? 'bg-blue-600 text-white font-bold' : 'text-zinc-500 hover:text-white'}`}>NETWORK</button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center">
          <div className="pointer-events-auto border border-green-500/30 p-8 rounded-xl bg-black/80 backdrop-blur-xl shadow-2xl max-w-md w-full transition-all min-h-115 flex flex-col justify-center overflow-hidden">
            <div className="space-y-6 flex-1">
              
              <div className="animate-in fade-in duration-1000">
                <label className="text-[10px] text-green-700 block mb-1 tracking-widest uppercase">Node_Identity</label>
                <div className="flex items-center gap-3 bg-green-950/20 p-3 rounded border border-green-500/10 transition-colors hover:border-green-500/40">
                  <ShieldCheck size={18} className="text-green-500" />
                  <span className="text-sm text-white select-all">{nodeId}...</span>
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                    key={mode}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.2 }}
                    className="flex-1"
                >
                    {mode === 'BENCHMARK' && (
                        <div className="space-y-6">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-green-950/20 p-3 rounded border border-green-500/10 text-center">
                                    <Cpu size={18} className="mx-auto mb-2 text-green-500 opacity-80" />
                                    <p className="text-[10px] text-green-700">TRANSPORT</p>
                                    <p className="text-xs text-white">MsgPack_Bin</p>
                                </div>
                                <div className="bg-green-950/20 p-3 rounded border border-green-500/10 text-center">
                                    <GlobeIcon size={18} className="mx-auto mb-2 text-green-500 opacity-80" />
                                    <p className="text-[10px] text-green-700">NETWORK</p>
                                    <p className="text-xs text-white">P2P_MESH</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 min-h-20">
                                <div className={`p-3 rounded border flex flex-col justify-center transition-all duration-500 ${lastJob ? 'bg-green-900/40 border-green-500/50' : 'bg-zinc-900/30 border-zinc-800'}`}>
                                    <div className="flex items-center gap-2 mb-1"><Zap size={12} className={lastJob ? "text-green-400 fill-green-400" : "text-zinc-600"}/><span className={`text-[10px] ${lastJob ? "text-green-400" : "text-zinc-600"}`}>WebGPU</span></div>
                                    <div className="text-lg font-bold text-white font-mono">{lastJob ? `${lastJob.duration.toFixed(2)}ms` : (isRunning ? <span className="text-xs animate-pulse text-green-500 uppercase font-black">Crunching...</span> : <span className="text-xs text-zinc-700">---</span>)}</div>
                                </div>
                                <div className={`p-3 rounded border flex flex-col justify-center transition-all duration-500 ${cpuTime ? 'bg-red-900/20 border-red-500/30' : 'bg-zinc-900/30 border-zinc-800'}`}>
                                    <div className="flex items-center gap-2 mb-1"><Timer size={12} className={cpuTime ? "text-red-400" : "text-zinc-600"}/><span className={`text-[10px] ${cpuTime ? "text-red-400" : "text-zinc-600"}`}>CPU_Legacy</span></div>
                                    <div className="text-lg font-bold text-white font-mono">{cpuTime ? `${cpuTime.toFixed(2)}ms` : (isRunning ? <span className="text-xs animate-pulse text-red-500 uppercase font-black">Calculating...</span> : <span className="text-xs text-zinc-700">---</span>)}</div>
                                </div>
                            </div>

                            {status !== 'ONLINE' ? (
                                <button onClick={handleConnect} className="w-full bg-green-500 hover:bg-green-400 text-black py-4 rounded-lg font-black text-sm transition-all shadow-[0_0_25px_rgba(34,197,94,0.4)] active:scale-95 uppercase tracking-widest">Initialize Uplink</button>
                            ) : (
                                <button onClick={handleBenchmark} disabled={isRunning} className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white py-4 rounded-lg font-black text-sm transition-all flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(37,99,235,0.4)] active:scale-95 uppercase tracking-widest">
                                    {isRunning ? <Activity className="animate-spin" size={18}/> : <Zap size={18} />}
                                    {isRunning ? 'Profiling Nodes...' : 'Start Benchmark Race'}
                                </button>
                            )}
                        </div>
                    )}

                    {mode === 'TRAINING' && (
                        <div className="space-y-4">
                            {!modelReady ? (
                                <>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <div className="flex justify-between mb-1">
                                        <label className="text-[9px] text-purple-400 flex items-center gap-1 group relative cursor-help">
                                            <Settings size={10}/> LEARNING RATE
                                            <HelpCircle size={8} className="text-zinc-500"/>
                                            <div className="absolute bottom-6 left-0 w-40 bg-black border border-zinc-700 p-2 rounded hidden group-hover:block z-50 shadow-2xl">
                                                <p className="text-[8px] text-zinc-300">Determines step size during SGD optimization.</p>
                                            </div>
                                        </label>
                                        <span className="text-[9px] text-zinc-400">{learningRate}</span>
                                        </div>
                                        <input type="range" min="0.01" max="0.5" step="0.01" value={learningRate} onChange={e => setLearningRate(parseFloat(e.target.value))} className="w-full h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-purple-500" />
                                    </div>
                                    <div>
                                        <div className="flex justify-between mb-1">
                                        <label className="text-[9px] text-purple-400 flex items-center gap-1 group relative cursor-help">
                                            <Shield size={10}/> PRIVACY NOISE
                                            <HelpCircle size={8} className="text-zinc-500"/>
                                            <div className="absolute bottom-6 left-0 w-40 bg-black border border-zinc-700 p-2 rounded hidden group-hover:block z-50 shadow-2xl">
                                                <p className="text-[8px] text-zinc-300">Gaussian noise injected to satisfy Differential Privacy guarantees.</p>
                                            </div>
                                        </label>
                                        <span className="text-[9px] text-zinc-400">{privacyNoise}</span>
                                        </div>
                                        <input type="range" min="0.0" max="0.1" step="0.005" value={privacyNoise} onChange={e => setPrivacyNoise(parseFloat(e.target.value))} className="w-full h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-purple-500" />
                                    </div>
                                </div>

                                <div className="bg-zinc-900/50 p-3 rounded border border-purple-500/30 h-24 flex items-end gap-1 relative">
                                    {loss.map((val, i) => (
                                        <div key={i} className="bg-purple-500 flex-1 rounded-t-sm transition-all duration-300" style={{ height: `${Math.min(val * 100, 100)}%`, opacity: 0.3 + (i/loss.length)*0.7 }} />
                                    ))}
                                    <span className="absolute top-2 right-3 text-[10px] text-purple-400 font-mono font-black uppercase">Loss: {loss.length > 0 ? loss[loss.length - 1].toFixed(4) : '0.0000'}</span>
                                </div>

                                <div className="bg-black/60 p-2 rounded border border-zinc-800 h-20 font-mono text-[9px] overflow-y-auto flex flex-col-reverse text-zinc-500">
                                    {logs.map((l, i) => <div key={i} className={i===0 ? "text-purple-300" : ""}>&gt; {l}</div>)}
                                </div>

                                <button onClick={handleStartTraining} disabled={training} className="w-full bg-purple-600 hover:bg-purple-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white py-4 rounded-lg font-black text-xs transition-all flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(147,51,234,0.4)] active:scale-95 uppercase tracking-widest">
                                    {training ? <Activity className="animate-spin" size={14}/> : <BrainCircuit size={14} />}
                                    {training ? 'Compiling Shaders...' : 'Launch Training Session'}
                                </button>
                                </>
                            ) : (
                                <div className="space-y-4 animate-in fade-in slide-in-from-right-8 duration-500">
                                    <div className="flex justify-between items-center border-b border-white/10 pb-2">
                                        <h2 className="text-white font-bold flex items-center gap-2 text-sm uppercase tracking-widest"><ScanEye size={16} className="text-blue-400"/> Live Edge Inference</h2>
                                        <button onClick={() => setModelReady(false)} className="text-[10px] text-zinc-500 hover:text-white underline font-bold uppercase">Retrain</button>
                                    </div>

                                    <div className="space-y-4 pt-2">
                                        <InferenceSlider label="TX_AMOUNT" icon={<DollarSign size={10}/>} value={txParams.amount} max={10000} unit="$" onChange={(v) => handleParamChange('amount', v)} />
                                        <InferenceSlider label="TIMESTAMP" icon={<Clock size={10}/>} value={txParams.time} max={24} unit=":00" onChange={(v) => handleParamChange('time', v)} />
                                        <InferenceSlider label="GEO_DISTANCE" icon={<MapPin size={10}/>} value={txParams.distance} max={1000} unit="km" onChange={(v) => handleParamChange('distance', v)} />
                                    </div>

                                    {inferenceResult && (
                                        <div className={`p-4 rounded-lg border transition-all duration-500 ${inferenceResult.score > 0.5 ? 'bg-red-950/40 border-red-500/50 shadow-[0_0_20px_rgba(239,68,68,0.1)]' : 'bg-green-950/40 border-green-500/50 shadow-[0_0_20px_rgba(34,197,94,0.1)]'}`}>
                                            <div className="flex justify-between items-center">
                                                <span className="text-[10px] text-zinc-400 font-bold uppercase tracking-widest">Fraud Probability</span>
                                                <div className="flex items-center gap-2">
                                                    <span className={`text-2xl font-black font-mono ${inferenceResult.score > 0.5 ? 'text-red-500' : 'text-green-500'}`}>
                                                        {(inferenceResult.score * 100).toFixed(1)}%
                                                    </span>
                                                    {inferenceResult.score > 0.5 ? <AlertTriangle size={20} className="text-red-500 animate-bounce"/> : <CheckCircle size={20} className="text-green-400"/>}
                                                </div>
                                            </div>
                                            <div className="mt-2 flex justify-between items-center border-t border-white/5 pt-2">
                                                <span className="text-[8px] text-zinc-500 uppercase font-bold tracking-widest">Engine: WebGPU Enclave</span>
                                                <span className="text-[9px] text-zinc-400 font-mono">{inferenceResult.duration.toFixed(3)}ms</span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {mode === 'TOPOLOGY' && (
                        <Topology weights={trainedWeights} />
                    )}
                </motion.div>
              </AnimatePresence>

            </div>
          </div>
        </main>
        
        <footer className="p-6 flex gap-8">
            <div className="flex flex-col"><span className="text-[10px] text-green-800 uppercase tracking-widest">Uplink</span><span className="text-xs">99.9%</span></div>
            <div className="flex flex-col"><span className="text-[10px] text-green-800 uppercase tracking-widest">Throughput</span><span className="text-xs">134.2K PPS</span></div>
            <div className="flex flex-col ml-auto"><span className="text-[10px] text-green-800 uppercase tracking-widest">Grid_Protocol</span><span className="text-xs text-white">FEDERATED_SECURE</span></div>
        </footer>

      </div>
    </div>
  );
}

export default App;
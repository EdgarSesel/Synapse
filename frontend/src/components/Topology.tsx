import { motion, AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import { Activity, Shield, Brain, Info } from 'lucide-react';

export default function Topology({ weights }: { weights: Float32Array | null }) {
  const [selectedNeuron, setSelectedNeuron] = useState<number | null>(null);
  
  // Data for the neurons
  const displayWeights = weights 
    ? Array.from(weights) 
    : Array(10).fill(0).map(() => Math.random() * 2 - 1);

  const labels = [
    "Transaction Amount", "Time of Day", "IP Distance", "Device Age", 
    "Login Frequency", "Country Risk", "Browser Type", "Account Balance", 
    "Prior Fraud Flag", "Session Duration"
  ];

  return (
    <div className="h-full space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-700">
        
        {/* TOP STATUS BAR */}
        <div className="flex gap-2">
            <div className="flex-1 bg-blue-500/10 border border-blue-500/30 p-3 rounded-lg flex items-center gap-3">
                <div className="p-2 bg-blue-500/20 rounded-full animate-pulse">
                    <Brain size={16} className="text-blue-400" />
                </div>
                <div>
                    <p className="text-[10px] text-blue-400 font-bold uppercase tracking-tighter">Global Brain State</p>
                    <p className="text-xs text-white font-mono">NEURAL_SYNC_ACTIVE</p>
                </div>
            </div>
            <div className="flex-1 bg-green-500/10 border border-green-500/30 p-3 rounded-lg flex items-center gap-3">
                <div className="p-2 bg-green-500/20 rounded-full">
                    <Shield size={16} className="text-green-400" />
                </div>
                <div>
                    <p className="text-[10px] text-green-400 font-bold uppercase tracking-tighter">Privacy Layer</p>
                    <p className="text-xs text-white font-mono">DP_SHIELD: 100%</p>
                </div>
            </div>
        </div>

        {/* INTERACTIVE NEURAL MESH */}
        <div className="bg-black/40 border border-white/10 rounded-xl p-6 relative overflow-hidden min-h-55">
            <div className="absolute inset-0 opacity-10 pointer-events-none bg-[radial-gradient(circle_at_center,var(--tw-gradient-stops))] from-blue-500 via-transparent to-transparent"></div>
            
            <p className="text-[10px] text-zinc-500 mb-6 flex items-center gap-2 relative z-10">
                <Activity size={12}/> INTERACTIVE WEIGHT MAPPING (CLICK TO INSPECT)
            </p>

            <div className="flex flex-wrap justify-center gap-4 relative z-10">
                {displayWeights.map((w, i) => (
                    <motion.button
                        key={i}
                        whileHover={{ scale: 1.2, rotate: 5 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={() => setSelectedNeuron(i)}
                        className={`
                            w-12 h-12 rounded-full border-2 flex items-center justify-center text-[10px] font-bold transition-all duration-500
                            ${selectedNeuron === i ? 'ring-4 ring-blue-500/50 scale-110' : ''}
                            ${w > 0 
                                ? 'bg-green-500/10 border-green-500/40 text-green-400 shadow-[0_0_15px_rgba(34,197,94,0.2)]' 
                                : 'bg-red-500/10 border-red-500/40 text-red-400 shadow-[0_0_15px_rgba(239,68,68,0.2)]'}
                        `}
                    >
                        {i}
                    </motion.button>
                ))}
            </div>

            {/* CONNECTION LINES (MOCK VISUAL) */}
            <svg className="absolute inset-0 w-full h-full opacity-20 pointer-events-none">
                <defs>
                    <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#3b82f6" />
                        <stop offset="100%" stopColor="#10b981" />
                    </linearGradient>
                </defs>
                <path d="M 50,100 Q 150,50 300,100" stroke="url(#grad)" fill="transparent" strokeWidth="1" />
                <path d="M 50,120 Q 200,180 350,120" stroke="url(#grad)" fill="transparent" strokeWidth="1" />
            </svg>
        </div>

        {/* DYNAMIC INSPECTION PANEL */}
        <AnimatePresence mode="wait">
            {selectedNeuron !== null ? (
                <motion.div
                    key={selectedNeuron}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="bg-zinc-900 border border-blue-500/40 p-4 rounded-lg shadow-xl"
                >
                    <div className="flex justify-between items-start">
                        <div>
                            <h3 className="text-white font-bold text-sm">Neuron #{selectedNeuron}: {labels[selectedNeuron]}</h3>
                            <p className="text-[10px] text-zinc-400 mt-1">
                                Responsibility: This weight calculates the risk influence of <b>{labels[selectedNeuron]}</b>.
                            </p>
                        </div>
                        <div className={`px-2 py-1 rounded text-[10px] font-bold ${displayWeights[selectedNeuron] > 0 ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                            Val: {displayWeights[selectedNeuron].toFixed(4)}
                        </div>
                    </div>
                </motion.div>
            ) : (
                <div className="p-4 border border-dashed border-zinc-800 rounded-lg flex items-center justify-center gap-3 text-zinc-600">
                    <Info size={16} />
                    <p className="text-xs">Click any active neuron above to audit its decision influence.</p>
                </div>
            )}
        </AnimatePresence>
    </div>
  );
}
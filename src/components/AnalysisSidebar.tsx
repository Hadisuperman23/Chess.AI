'use client';
import { Activity, BrainCircuit, Target, AlertTriangle, ShieldAlert } from 'lucide-react';
import { EvalScore } from '@/hooks/useStockfish';
import { MoveClassification } from '@/lib/chessUtils';

interface Props {
  evaluation: EvalScore | null;
  bestMove: string | null;
  coachMessage: string;
  classification: MoveClassification | null;
  history: string[];
  currentMoveIndex: number;
}

const getClassificationColor = (classification: MoveClassification | null) => {
  switch (classification) {
    case 'Brilliant': return 'text-cyan-400 border-cyan-400 bg-cyan-900/20';
    case 'Great': return 'text-teal-400 border-teal-400 bg-teal-900/20';
    case 'Best': return 'text-green-500 border-green-500 bg-green-900/20';
    case 'Excellent': return 'text-green-400 border-green-400 bg-green-900/20';
    case 'Good': return 'text-blue-400 border-blue-400 bg-blue-900/20';
    case 'Inaccuracy': return 'text-yellow-500 border-yellow-500 bg-yellow-900/20';
    case 'Mistake': return 'text-orange-500 border-orange-500 bg-orange-900/20';
    case 'Blunder': return 'text-red-600 border-red-600 bg-red-900/20';
    case 'Book': return 'text-gray-400 border-gray-400 bg-gray-600/20';
    default: return 'text-gray-500 border-gray-800 bg-transparent';
  }
};

const formatEval = (evalObj: EvalScore | null) => {
   if (!evalObj) return '0.00';
   if (evalObj.type === 'mate') return `M${Math.abs(evalObj.value)}`;
   const displayScore = (evalObj.value / 100).toFixed(2);
   return evalObj.value > 0 ? `+${displayScore}` : displayScore;
};

export default function AnalysisSidebar({ evaluation, bestMove, coachMessage, classification, history, currentMoveIndex }: Props) {
  
  return (
    <div className="glass-panel w-96 h-full p-6 flex flex-col gap-6 relative overflow-hidden">
      {/* Dynamic Background Glow */}
      <div className={`absolute top-0 right-0 w-32 h-32 rounded-full blur-3xl opacity-20 transition-all duration-1000 ${
         classification === 'Blunder' ? 'bg-red-600' :
         classification === 'Best' ? 'bg-green-500' :
         classification === 'Brilliant' ? 'bg-cyan-500' :
         'bg-transparent'
      }`} />

      <div className="flex items-center gap-3">
        <Activity className="text-red-500 neon-glow" size={28} />
        <h2 className="text-xl font-bold tracking-wider text-red-500 neon-text">ANALYSIS</h2>
      </div>

      <div className="flex bg-[#050505] p-6 rounded-xl border border-red-900/40 items-center justify-between shadow-inner">
         <span className="text-gray-400 font-mono tracking-widest text-sm">ENGINE EVAL</span>
         <span className={`text-4xl font-bold font-mono tracking-tighter ${
             evaluation?.type === 'mate' ? 'text-cyan-400 neon-glow' :
             !evaluation || evaluation.value >= 0 ? 'text-white' : 'text-red-500'
         }`}>
             {formatEval(evaluation)}
         </span>
      </div>

      <div className="flex flex-col gap-2">
         <h3 className="text-sm font-bold text-gray-500 flex items-center gap-2 mb-2">
            <Target size={16} /> RECOMMENDED
         </h3>
         {bestMove && (
             <div className="px-4 py-3 bg-[#0f0a0a] border border-red-900/50 rounded-lg flex items-center justify-between">
                <span className="text-gray-300">Top Engine Line:</span>
                <span className="font-mono text-red-400 font-bold bg-white/5 py-1 px-3 rounded text-lg border border-red-900/30">
                    {bestMove}
                </span>
             </div>
         )}
         {!bestMove && history.length > 0 && <span className="text-sm text-gray-500 italic">Thinking...</span>}
      </div>

      <div className="bg-[#050505] p-4 rounded-xl border border-red-900/40 shadow-inner flex-1 overflow-y-auto custom-scrollbar">
         <h3 className="text-sm font-bold text-gray-500 mb-2">MATCH HISTORY</h3>
         <div className="flex flex-col gap-1 text-sm font-mono text-gray-300">
            {Array.from({ length: Math.ceil(history.length / 2) }).map((_, i) => (
                <div key={i} className="flex gap-4 px-2 py-1.5 rounded hover:bg-white/5 transition-colors">
                  <span className="text-gray-600 w-6 select-none">{i + 1}.</span>
                  <span className={`w-16 px-1 rounded ${currentMoveIndex === i * 2 + 1 ? 'bg-red-900/50 text-white border border-red-500' : ''}`}>{history[i * 2]}</span>
                  <span className={`w-16 px-1 rounded ${currentMoveIndex === i * 2 + 2 ? 'bg-red-900/50 text-white border border-red-500' : 'text-gray-400'}`}>{history[i * 2 + 1] || ''}</span>
                </div>
            ))}
         </div>
         {history.length === 0 && <span className="text-xs text-gray-600">No moves played yet.</span>}
      </div>

      <div className="bg-black/80 rounded-xl border border-red-900/30 p-5 flex flex-col gap-4 relative">
         <div className="flex items-center gap-3 border-b border-red-900/30 pb-3">
            <BrainCircuit className="text-red-500 neon-glow" size={24} />
            <h3 className="font-bold text-gray-200 tracking-wide">AI COACH</h3>
         </div>
         
         {history.length > 0 ? (
            <div className="flex flex-col gap-4 animate-in fade-in slide-in-from-bottom-2 duration-500">
               {classification && (
                   <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest border ${getClassificationColor(classification)} w-max`}>
                      {classification === 'Blunder' && <AlertTriangle size={14} />}
                      {classification === 'Mistake' && <ShieldAlert size={14} />}
                      {classification}
                   </span>
               )}
               <p className="text-gray-300 leading-relaxed text-sm">
                   {coachMessage}
               </p>
            </div>
         ) : (
            <div className="flex h-full items-center justify-center text-gray-600 text-sm italic text-center">
               Import a game or make a move to receive coaching analysis.
            </div>
         )}
      </div>
    </div>
  );
}

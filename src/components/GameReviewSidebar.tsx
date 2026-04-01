'use client';
import { useState } from 'react';
import { BrainCircuit, Trophy, Target, AlertTriangle, Zap, TrendingDown, Star, RotateCcw, ChevronRight, Flame } from 'lucide-react';
import { GameReport, ClassifiedMove, MoveClassification } from '@/lib/chessUtils';

interface Props {
  report: GameReport;
  currentMoveIndex: number;
  onJumpToMove: (idx: number) => void;
  onRetry: () => void;
}

const CLASSIFICATION_CONFIG: Record<MoveClassification, { color: string; bg: string; border: string; icon: string }> = {
  Brilliant: { color: 'text-cyan-400',   bg: 'bg-cyan-900/30',   border: 'border-cyan-400/50',   icon: '!!' },
  Great:     { color: 'text-teal-400',   bg: 'bg-teal-900/30',   border: 'border-teal-400/50',   icon: '!'  },
  Best:      { color: 'text-green-400',  bg: 'bg-green-900/30',  border: 'border-green-400/50',  icon: '✓'  },
  Excellent: { color: 'text-emerald-400',bg: 'bg-emerald-900/30',border: 'border-emerald-400/50',icon: '✓'  },
  Good:      { color: 'text-blue-400',   bg: 'bg-blue-900/30',   border: 'border-blue-400/50',   icon: '·'  },
  Inaccuracy:{ color: 'text-yellow-400', bg: 'bg-yellow-900/30', border: 'border-yellow-400/50', icon: '?'  },
  Mistake:   { color: 'text-orange-400', bg: 'bg-orange-900/30', border: 'border-orange-400/50', icon: '?!' },
  Blunder:   { color: 'text-red-500',    bg: 'bg-red-900/30',    border: 'border-red-500/50',    icon: '??' },
  Book:      { color: 'text-gray-400',   bg: 'bg-gray-800/30',   border: 'border-gray-600/50',   icon: '○'  },
};

type Tab = 'overview' | 'moves' | 'moments';

const AccuracyRing = ({ value, label, color }: { value: number; label: string; color: string }) => {
  const r = 38;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (value / 100) * circumference;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative w-24 h-24">
        <svg className="rotate-[-90deg]" width="96" height="96" viewBox="0 0 96 96">
          <circle cx="48" cy="48" r={r} fill="none" stroke="#1a1a1a" strokeWidth="8" />
          <circle
            cx="48" cy="48" r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="8"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className={`${color} transition-all duration-1000 ease-out`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`text-xl font-bold font-mono ${color}`}>{value.toFixed(0)}%</span>
        </div>
      </div>
      <span className="text-xs text-gray-500 uppercase tracking-widest font-semibold">{label}</span>
    </div>
  );
};

const StatPill = ({ count, label, colorClass }: { count: number; label: string; colorClass: string }) => (
  <div className={`flex flex-col items-center px-3 py-2 rounded-lg border ${colorClass} gap-0.5`}>
    <span className="text-lg font-bold font-mono">{count}</span>
    <span className="text-[10px] uppercase tracking-wider opacity-70">{label}</span>
  </div>
);

export default function GameReviewSidebar({ report, currentMoveIndex, onJumpToMove, onRetry }: Props) {
  const [tab, setTab] = useState<Tab>('overview');

  const countByClass = (cls: MoveClassification) =>
    report.moves.filter(m => m.classification === cls).length;

  const currentMove = report.moves[currentMoveIndex - 1] ?? null;

  return (
    <div className="glass-panel w-96 h-full flex flex-col relative overflow-hidden">
      {/* Ambient glow based on current move */}
      <div className={`absolute top-0 right-0 w-48 h-48 rounded-full blur-3xl opacity-15 transition-all duration-700 pointer-events-none ${
        currentMove?.classification === 'Brilliant' ? 'bg-cyan-500' :
        currentMove?.classification === 'Blunder'   ? 'bg-red-600'  :
        currentMove?.classification === 'Best'       ? 'bg-green-500' :
        'bg-transparent'
      }`} />

      {/* Header */}
      <div className="p-5 border-b border-red-900/30 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <Trophy className="text-yellow-500" size={24} />
          <h2 className="text-lg font-bold tracking-wider text-white">GAME REVIEW</h2>
        </div>
        <span className="text-xs text-gray-500 bg-black/50 border border-gray-800 px-3 py-1 rounded-full font-mono">
          {report.openingName.split(' ').slice(0, 3).join(' ')}
        </span>
      </div>

      {/* Tab Bar */}
      <div className="flex border-b border-red-900/20 shrink-0">
        {(['overview', 'moves', 'moments'] as Tab[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-widest transition-all ${
              tab === t
                ? 'text-red-400 border-b-2 border-red-500 bg-red-900/10'
                : 'text-gray-600 hover:text-gray-400'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar">

        {/* ── OVERVIEW TAB ── */}
        {tab === 'overview' && (
          <div className="p-5 flex flex-col gap-5">

            {/* Accuracy Rings */}
            <div className="bg-black/60 rounded-xl border border-gray-800 p-5">
              <h3 className="text-xs text-gray-500 uppercase tracking-widest mb-4 text-center">Accuracy</h3>
              <div className="flex justify-around">
                <AccuracyRing value={report.whiteAccuracy} label="White" color="text-gray-100" />
                <div className="w-px bg-gray-800" />
                <AccuracyRing value={report.blackAccuracy} label="Black" color="text-gray-400" />
              </div>
            </div>

            {/* Performance Rating */}
            <div className="bg-black/60 rounded-xl border border-red-900/30 p-4 flex justify-around">
              <div className="flex flex-col items-center gap-1">
                <div className="flex items-center gap-1.5">
                  <Flame size={14} className="text-orange-400" />
                  <span className="text-2xl font-bold font-mono text-white">{report.whiteRatingEstimate}</span>
                </div>
                <span className="text-[10px] text-gray-500 uppercase tracking-widest">Played Like (White)</span>
              </div>
              <div className="w-px bg-gray-800" />
              <div className="flex flex-col items-center gap-1">
                <div className="flex items-center gap-1.5">
                  <Flame size={14} className="text-orange-400" />
                  <span className="text-2xl font-bold font-mono text-white">{report.blackRatingEstimate}</span>
                </div>
                <span className="text-[10px] text-gray-500 uppercase tracking-widest">Played Like (Black)</span>
              </div>
            </div>

            {/* Move Tally */}
            <div>
              <h3 className="text-xs text-gray-500 uppercase tracking-widest mb-3">Move Breakdown</h3>
              <div className="grid grid-cols-4 gap-2">
                <StatPill count={countByClass('Brilliant')} label="Brilliant" colorClass="text-cyan-400 border-cyan-900/50 bg-cyan-900/20" />
                <StatPill count={countByClass('Best') + countByClass('Excellent') + countByClass('Great')} label="Best" colorClass="text-green-400 border-green-900/50 bg-green-900/20" />
                <StatPill count={countByClass('Good')} label="Good" colorClass="text-blue-400 border-blue-900/50 bg-blue-900/20" />
                <StatPill count={countByClass('Inaccuracy')} label="Inaccuracy" colorClass="text-yellow-400 border-yellow-900/50 bg-yellow-900/20" />
                <StatPill count={countByClass('Mistake')} label="Mistake" colorClass="text-orange-400 border-orange-900/50 bg-orange-900/20" />
                <StatPill count={countByClass('Blunder')} label="Blunder" colorClass="text-red-500 border-red-900/50 bg-red-900/20" />
              </div>
            </div>
          </div>
        )}

        {/* ── MOVES TAB ── */}
        {tab === 'moves' && (
          <div className="p-3 flex flex-col gap-0.5">
            {Array.from({ length: Math.ceil(report.moves.length / 2) }).map((_, pairIdx) => {
              const whiteMove = report.moves[pairIdx * 2];
              const blackMove = report.moves[pairIdx * 2 + 1];
              return (
                <div key={pairIdx} className="flex gap-1 items-stretch">
                  <span className="text-gray-600 font-mono text-xs w-6 flex items-center justify-center shrink-0 select-none">
                    {pairIdx + 1}.
                  </span>
                  {[whiteMove, blackMove].map((m, side) => {
                    if (!m) return <div key={side} className="flex-1" />;
                    const moveIdx = pairIdx * 2 + side + 1;
                    const cfg = CLASSIFICATION_CONFIG[m.classification];
                    const isActive = currentMoveIndex === moveIdx;
                    return (
                      <button
                        key={side}
                        onClick={() => onJumpToMove(moveIdx)}
                        className={`flex-1 flex items-center gap-1.5 px-2 py-1.5 rounded text-xs font-mono transition-all ${
                          isActive
                            ? `${cfg.bg} ${cfg.border} border ${cfg.color} font-bold`
                            : 'text-gray-300 hover:bg-white/5'
                        }`}
                      >
                        <span className={`font-bold text-[10px] w-4 ${cfg.color}`}>{cfg.icon}</span>
                        <span className="truncate">{m.move}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {/* ── KEY MOMENTS TAB ── */}
        {tab === 'moments' && (
          <div className="p-4 flex flex-col gap-3">
            {report.keyMoments.length === 0 && (
              <p className="text-gray-600 text-sm text-center mt-10">No critical moments found.</p>
            )}
            {report.keyMoments.map((m, i) => {
              const cfg = CLASSIFICATION_CONFIG[m.classification];
              const globalIdx = report.moves.indexOf(m) + 1;
              const moveNum = Math.ceil(globalIdx / 2);
              const side = globalIdx % 2 === 1 ? 'White' : 'Black';
              return (
                <button
                  key={i}
                  onClick={() => onJumpToMove(globalIdx)}
                  className={`text-left w-full p-4 rounded-xl border ${cfg.border} ${cfg.bg} hover:opacity-90 transition-all`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`text-base font-bold font-mono ${cfg.color}`}>{cfg.icon}</span>
                      <span className={`text-xs font-bold uppercase tracking-widest ${cfg.color}`}>
                        {m.classification}
                      </span>
                    </div>
                    <span className="text-xs text-gray-500 font-mono">Move {moveNum} ({side})</span>
                  </div>
                  <p className="text-xs text-gray-300 leading-relaxed">{m.coachMessage}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className={`font-mono text-xs ${cfg.color} font-bold`}>{m.move}</span>
                    {m.bestMove !== m.move && (
                      <>
                        <ChevronRight size={10} className="text-gray-600" />
                        <span className="font-mono text-xs text-green-400">{m.bestMove} was better</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Current Move Coach Panel */}
      {currentMove && (
        <div className="border-t border-red-900/30 p-4 bg-black/80 shrink-0">
          <div className="flex items-start gap-3">
            <BrainCircuit size={18} className="text-red-400 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1.5">
                <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border ${
                  CLASSIFICATION_CONFIG[currentMove.classification].color
                } ${CLASSIFICATION_CONFIG[currentMove.classification].bg} ${CLASSIFICATION_CONFIG[currentMove.classification].border}`}>
                  {CLASSIFICATION_CONFIG[currentMove.classification].icon} {currentMove.classification}
                </span>
              </div>
              <p className="text-xs text-gray-300 leading-relaxed">{currentMove.coachMessage}</p>
              {(currentMove.classification === 'Mistake' || currentMove.classification === 'Blunder') && (
                <button
                  onClick={onRetry}
                  className="mt-2 flex items-center gap-1.5 text-xs text-yellow-400 hover:text-yellow-300 font-semibold transition-colors"
                >
                  <RotateCcw size={12} /> Try Again
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

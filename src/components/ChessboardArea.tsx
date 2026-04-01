'use client';
import { useState, useEffect, useRef } from 'react';
import { Chessboard } from 'react-chessboard';
import type { Arrow } from 'react-chessboard';
import { MoveClassification } from '@/lib/chessUtils';

const CLASSIFICATION_SQUARE_COLOR: Record<string, string> = {
  Brilliant:  'rgba(0, 255, 255, 0.35)',
  Great:      'rgba(20, 184, 166, 0.35)',
  Best:       'rgba(34, 197, 94, 0.35)',
  Excellent:  'rgba(52, 211, 153, 0.30)',
  Good:       'rgba(59, 130, 246, 0.25)',
  Inaccuracy: 'rgba(234, 179, 8, 0.35)',
  Mistake:    'rgba(249, 115, 22, 0.35)',
  Blunder:    'rgba(239, 68, 68, 0.40)',
  Book:       'rgba(148, 163, 184, 0.20)',
};

interface Props {
  fen: string;
  onSquareClick?: (square: string) => void;
  customSquareStyles?: Record<string, React.CSSProperties>;
  evalPercent: number;
  onPieceDrop?: (sourceSquare: string, targetSquare: string) => boolean;
  // Review mode props
  lastMove?: { from: string; to: string } | null;
  bestMoveUci?: string | null;  // e.g. "e2e4"
  classification?: MoveClassification | null;
  tryAgainMode?: boolean;
  // Board orientation
  boardOrientation?: 'white' | 'black';
}

export default function ChessboardArea({
  fen,
  onSquareClick,
  customSquareStyles,
  evalPercent,
  onPieceDrop,
  lastMove,
  bestMoveUci,
  classification,
  tryAgainMode,
  boardOrientation = 'white',
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [boardWidth, setBoardWidth] = useState(0);

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setBoardWidth(containerRef.current.offsetWidth);
      }
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Build arrows: green for best move, colored for played move
  const arrows: Arrow[] = [];

  if (bestMoveUci && bestMoveUci.length >= 4 && bestMoveUci !== '(none)') {
    arrows.push({
      startSquare: bestMoveUci.slice(0, 2),
      endSquare:   bestMoveUci.slice(2, 4),
      color: 'rgba(34, 197, 94, 0.85)', // green
    });
  }

  if (lastMove) {
    arrows.push({
      startSquare: lastMove.from,
      endSquare:   lastMove.to,
      color: classification === 'Blunder'   ? 'rgba(239,68,68,0.75)'  :
             classification === 'Mistake'   ? 'rgba(249,115,22,0.75)' :
             classification === 'Brilliant' ? 'rgba(0,255,255,0.75)'  :
             'rgba(255,255,255,0.35)',
    });
  }

  // Build square styles: highlight last move squares by classification color
  const squareStyles: Record<string, React.CSSProperties> = { ...(customSquareStyles ?? {}) };
  if (lastMove && classification) {
    const color = CLASSIFICATION_SQUARE_COLOR[classification] ?? 'rgba(255,255,255,0.15)';
    squareStyles[lastMove.from] = { backgroundColor: color };
    squareStyles[lastMove.to]   = { backgroundColor: color };
  }

  // "Try Again" mode outline on best move target square
  if (tryAgainMode && bestMoveUci && bestMoveUci.length >= 4) {
    squareStyles[bestMoveUci.slice(2, 4)] = {
      backgroundColor: 'rgba(34, 197, 94, 0.3)',
      boxShadow: 'inset 0 0 0 3px rgb(34,197,94)',
    };
  }

  return (
    <div className="flex gap-6 items-center justify-center p-8 flex-1 h-full relative">
      {/* Eval Bar */}
      <div className="w-10 h-[65vh] rounded-xl flex flex-col-reverse overflow-hidden border border-red-900/50 bg-[#0a0a0a] shadow-lg shadow-black/80 relative transition-all drop-shadow-lg">
        <div
          className="w-full bg-[#eeeeee] transition-all duration-700 ease-[cubic-bezier(0.25,1,0.5,1)]"
          style={{ height: `${evalPercent}%` }}
        />
        <div className="absolute inset-0 border border-white/10 mix-blend-overlay rounded-xl pointer-events-none" />
      </div>

      {/* Board */}
      <div 
        ref={containerRef}
        className="flex-1 max-w-[65vh] w-full aspect-square shadow-[0_0_50px_rgba(139,0,0,0.3)] rounded-md border-4 border-black box-content relative"
      >
        {/* Ambient glow behind board */}
        <div className={`absolute inset-0 blur-xl opacity-20 -z-10 transition-all duration-700 ${
          classification === 'Blunder'   ? 'bg-red-600 animate-pulse' :
          classification === 'Brilliant' ? 'bg-cyan-500 animate-pulse' :
          classification === 'Mistake'   ? 'bg-orange-500' :
          'bg-red-900'
        }`} />

        {boardWidth > 0 && (
          <Chessboard
            options={{
              id: 'main-chessboard',
              position: fen,
              onSquareClick: onSquareClick
                ? ({ square }: { square: string }) => onSquareClick(square)
                : undefined,
              onPieceDrop: onPieceDrop
                ? ({ sourceSquare, targetSquare }: { piece: any; sourceSquare: string; targetSquare: string | null }) =>
                    targetSquare ? onPieceDrop(sourceSquare, targetSquare) : false
                : undefined,
              squareStyles,
              darkSquareStyle: { backgroundColor: '#120000' },
              lightSquareStyle: { backgroundColor: '#4a0000' },
              boardOrientation,
              animationDurationInMs: 300,
              arrows,
            }}
          />
        )}

        {/* Try Again Mode Banner */}
        {tryAgainMode && (
          <div className="absolute bottom-0 left-0 right-0 bg-yellow-500/90 text-black text-xs font-bold text-center py-1.5 tracking-widest uppercase">
            🎯 Find the Best Move!
          </div>
        )}
      </div>
    </div>
  );
}

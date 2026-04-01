'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Chess } from 'chess.js';
import SidebarLeft from '@/components/SidebarLeft';
import ChessboardArea from '@/components/ChessboardArea';
import AnalysisSidebar from '@/components/AnalysisSidebar';
import GameReviewSidebar from '@/components/GameReviewSidebar';
import { useStockfish } from '@/hooks/useStockfish';
import {
  getAbsoluteScore,
  calculateWinPercentage,
  getCoachMessage,
  buildGameReport,
  MoveClassification,
  GameReport,
} from '@/lib/chessUtils';
import { PlayCircle, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Search, Loader2, X, RotateCcw } from 'lucide-react';

type Mode = 'freeplay' | 'reviewing' | 'loading';

export default function Home() {
  const [game, setGame] = useState(new Chess());
  const [fens, setFens] = useState<string[]>([new Chess().fen()]);
  const [moves, setMoves] = useState<string[]>([]);
  const [currentMoveIndex, setCurrentMoveIndex] = useState(0);

  const [evalPercent, setEvalPercent] = useState(50);
  const [coachMsg, setCoachMsg] = useState('Import a game or make a move to begin analysis.');
  const [moveClass, setMoveClass] = useState<MoveClassification | null>(null);

  // Review mode
  const [mode, setMode] = useState<Mode>('freeplay');
  const [reviewProgress, setReviewProgress] = useState(0);
  const [gameReport, setGameReport] = useState<GameReport | null>(null);
  const [tryAgainMode, setTryAgainMode] = useState(false);
  const [tryAgainAnswer, setTryAgainAnswer] = useState<string | null>(null);
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>('white');
  const toggleOrientation = () => setBoardOrientation(o => o === 'white' ? 'black' : 'white');

  const { analyzePosition, analyzeGame, evaluation, bestMove, isEngineReady, isAnalyzingGame, analysisProgress } = useStockfish();
  const cachedEvalsRef = useRef<Record<number, number>>({ 0: 50 });

  // Live real-time eval (freeplay mode)
  useEffect(() => {
    if (mode !== 'freeplay') return;
    if (isEngineReady && fens[currentMoveIndex]) {
      analyzePosition(fens[currentMoveIndex], 15);
    }
  }, [currentMoveIndex, fens, isEngineReady, analyzePosition, mode]);

  useEffect(() => {
    if (!evaluation || mode !== 'freeplay') return;
    const tempGame = new Chess();
    tempGame.load(fens[currentMoveIndex] ?? new Chess().fen());
    const isWhiteTurn = tempGame.turn() === 'w';
    const absoluteCp = getAbsoluteScore(evaluation.value, isWhiteTurn, evaluation.type);
    const winChance = calculateWinPercentage(absoluteCp);
    setEvalPercent(winChance);
    cachedEvalsRef.current[currentMoveIndex] = winChance;
  }, [evaluation, currentMoveIndex, fens, mode]);

  useEffect(() => {
    if (mode !== 'freeplay') return;
    if (currentMoveIndex === 0) {
      setCoachMsg('Starting position.');
      setMoveClass('Book');
      return;
    }
    const tempGame = new Chess();
    tempGame.load(fens[currentMoveIndex]);
    const isWhiteTurnBeforeMove = tempGame.turn() === 'b';
    const historicalPrev = cachedEvalsRef.current[currentMoveIndex - 1] ?? 50;
    const { msg, classification } = getCoachMessage(historicalPrev, evalPercent, isWhiteTurnBeforeMove, false);
    setCoachMsg(msg);
    setMoveClass(classification);
  }, [evalPercent, currentMoveIndex, fens, mode]);

  // Sync progress bar during game analysis
  useEffect(() => {
    if (mode === 'loading') setReviewProgress(analysisProgress);
  }, [analysisProgress, mode]);

  // Update eval bar when navigating in review mode
  useEffect(() => {
    if (mode !== 'reviewing' || !gameReport) return;
    if (currentMoveIndex === 0) {
      setEvalPercent(50);
      return;
    }
    const cm = gameReport.moves[currentMoveIndex - 1];
    if (cm) {
      setEvalPercent(cm.winAfter);
    }
  }, [currentMoveIndex, gameReport, mode]);

  const makeMove = useCallback((move: any) => {
    if (tryAgainMode) {
      // In try-again mode, check if the played move matches the engine recommendation
      const uci = typeof move === 'string' ? move : `${move.from}${move.to}`;
      if (tryAgainAnswer && uci === tryAgainAnswer) {
        setTryAgainMode(false);
        setTryAgainAnswer(null);
        return true;
      }
      return false; // Wrong move — don't allow
    }

    try {
      if (currentMoveIndex < fens.length - 1) {
        const newG = new Chess(fens[currentMoveIndex]);
        const result = newG.move(move);
        if (result) {
          const newFen = newG.fen();
          setGame(newG);
          setFens(prev => { const f = prev.slice(0, currentMoveIndex + 1); f.push(newFen); return f; });
          setMoves(prev => { const m = prev.slice(0, currentMoveIndex); m.push(result.san); return m; });
          setCurrentMoveIndex(prev => prev + 1);
          return true;
        }
        return false;
      }
      const gCopy = new Chess(fens[currentMoveIndex]);
      const result = gCopy.move(move);
      if (result) {
        setGame(gCopy);
        setFens(prev => [...prev, gCopy.fen()]);
        setMoves(prev => [...prev, result.san]);
        setCurrentMoveIndex(prev => prev + 1);
      }
      return result !== null;
    } catch {
      return false;
    }
  }, [fens, currentMoveIndex, tryAgainMode, tryAgainAnswer]);

  const onDrop = (src: string, tgt: string) => makeMove({ from: src, to: tgt, promotion: 'q' });

  const handleGameImport = (pgnOrMoves: string) => {
    const newGame = new Chess();
    let importedOk = false;
    try { newGame.loadPgn(pgnOrMoves); importedOk = newGame.history().length > 0; } catch {}
    if (!importedOk) {
      newGame.reset();
      const moveParts = pgnOrMoves.split(/\s+/).filter(m => m.trim().length > 0 && !m.includes('.'));
      for (const m of moveParts) { try { newGame.move(m); } catch { break; } }
    }
    const history = newGame.history();
    const tempGame = new Chess();
    const allFens = [tempGame.fen()];
    for (const m of history) { tempGame.move(m); allFens.push(tempGame.fen()); }

    setGame(newGame);
    setFens(allFens);
    setMoves(history);
    setCurrentMoveIndex(allFens.length - 1);
    setGameReport(null);
    setMode('freeplay');
    setCoachMsg('Game imported! Click "Review Game" for a full analysis.');
    setMoveClass('Book');
  };

  const startGameReview = async () => {
    if (fens.length < 2) return;
    setMode('loading');
    setReviewProgress(0);
    setGameReport(null);

    try {
      const reports = await analyzeGame(fens, moves, 12, (pct) => setReviewProgress(pct));
      const report = buildGameReport(reports);
      setGameReport(report);
      setCurrentMoveIndex(0);
      setMode('reviewing');
    } catch (e) {
      console.error('Review failed:', e);
      setMode('freeplay');
    }
  };

  const handleRetry = () => {
    if (!gameReport || currentMoveIndex < 1) return;
    const cm = gameReport.moves[currentMoveIndex - 1];
    if (!cm) return;
    // Go back to the position before the mistake
    setCurrentMoveIndex(currentMoveIndex - 1);
    setTryAgainAnswer(cm.bestMove);
    setTryAgainMode(true);
  };

  const exitReview = () => {
    setMode('freeplay');
    setGameReport(null);
    setTryAgainMode(false);
  };

  const handlePrev  = () => { setTryAgainMode(false); setCurrentMoveIndex(p => Math.max(0, p - 1)); };
  const handleNext  = () => { setTryAgainMode(false); setCurrentMoveIndex(p => Math.min(fens.length - 1, p + 1)); };
  const handleStart = () => { setTryAgainMode(false); setCurrentMoveIndex(0); };
  const handleEnd   = () => { setTryAgainMode(false); setCurrentMoveIndex(fens.length - 1); };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft')  handlePrev();
      if (e.key === 'ArrowRight') handleNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [fens.length]);

  // Current move context for board visuals
  const currentClassifiedMove = (mode === 'reviewing' && gameReport && currentMoveIndex > 0)
    ? gameReport.moves[currentMoveIndex - 1]
    : null;

  const lastMove = currentClassifiedMove
    ? (() => {
        const bm = currentClassifiedMove.bestMove;
        // Recreate the last "from/to" from SAN using the move history
        const tempG = new Chess(currentClassifiedMove.fenBefore);
        const history = tempG.history({ verbose: true });
        if (history.length === 0 && currentClassifiedMove.move) {
          // move hasn't been applied yet to fenBefore; play it
          try {
            const mg = new Chess(currentClassifiedMove.fenBefore);
            const res = mg.move(currentClassifiedMove.move);
            if (res) return { from: res.from, to: res.to };
          } catch {}
        }
        return null;
      })()
    : null;

  // Better: track last move squares from the FEN pair
  const lastMoveSquares = (() => {
    if (mode !== 'reviewing' || currentMoveIndex === 0 || !gameReport) return null;
    // We need to figure out from/to. Use chess.js to replay from the previous FEN.
    const cm = gameReport.moves[currentMoveIndex - 1];
    if (!cm) return null;
    try {
      const g = new Chess(cm.fenBefore);
      const result = g.move(cm.move);
      if (result) return { from: result.from, to: result.to };
    } catch {}
    return null;
  })();

  return (
    <main className="flex h-screen w-screen overflow-hidden bg-black text-gray-200">
      <SidebarLeft onGameSelected={handleGameImport} />

      <div className="flex-1 flex flex-col relative overflow-hidden">
        {/* Header */}
        <header className="h-16 border-b border-red-900/30 bg-[#050505] flex items-center px-8 justify-between z-10 shrink-0">
          <div className="flex items-center gap-3">
            <PlayCircle className="text-red-500 neon-glow" size={24} />
            <h1 className="font-bold tracking-[0.2em] text-sm text-red-500 neon-text">CHESS.AI PRO</h1>
          </div>
          <div className="flex items-center gap-4">
            {/* Engine status */}
            <span className={`inline-flex items-center gap-2 text-xs font-mono ${isEngineReady ? 'text-green-500' : 'text-yellow-500'}`}>
              <span className={`w-2 h-2 rounded-full ${isEngineReady ? 'bg-green-500' : 'bg-yellow-500 animate-pulse'}`} />
              STOCKFISH 16
            </span>

            {/* Review Game button or Exit Review */}
            {mode === 'freeplay' && fens.length > 2 && (
              <button
                onClick={startGameReview}
                className="flex items-center gap-2 bg-gradient-to-r from-red-900 to-red-700 hover:from-red-700 hover:to-red-500 text-white px-5 py-2 rounded-lg font-bold text-sm tracking-wide transition-all shadow-lg shadow-red-900/50 neon-glow"
              >
                <Search size={15} />
                Review Game
              </button>
            )}
            {mode === 'reviewing' && (
              <button
                onClick={exitReview}
                className="flex items-center gap-2 border border-gray-700 text-gray-400 hover:text-white px-4 py-2 rounded-lg text-xs font-semibold transition-all"
              >
                <X size={14} /> Exit Review
              </button>
            )}
          </div>
        </header>

        {/* Loading overlay */}
        {mode === 'loading' && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/95 gap-6">
            <div className="relative">
              <Loader2 size={56} className="animate-spin text-red-500" />
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-xs font-bold text-red-400">{reviewProgress}%</span>
              </div>
            </div>
            <div className="flex flex-col items-center gap-3">
              <p className="text-lg font-bold text-white tracking-wider">Analyzing Game…</p>
              <p className="text-sm text-gray-500">Running Stockfish at depth 12 on every position</p>
              {/* Progress bar */}
              <div className="w-64 h-2 bg-gray-900 rounded-full overflow-hidden border border-gray-800">
                <div
                  className="h-full bg-gradient-to-r from-red-700 to-red-400 transition-all duration-300 rounded-full"
                  style={{ width: `${reviewProgress}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Board */}
        <ChessboardArea
          fen={fens[currentMoveIndex]}
          onPieceDrop={onDrop}
          evalPercent={evalPercent}
          lastMove={lastMoveSquares}
          bestMoveUci={mode === 'reviewing' && currentClassifiedMove ? currentClassifiedMove.bestMove : (tryAgainMode && tryAgainAnswer ? tryAgainAnswer : null)}
          classification={currentClassifiedMove?.classification ?? moveClass}
          tryAgainMode={tryAgainMode}
          boardOrientation={boardOrientation}
        />

        {/* Nav Controls */}
        <div className="h-16 border-t border-red-900/30 bg-[#0a0a0a] flex items-center justify-center gap-4 shrink-0">
          <button onClick={handleStart} disabled={currentMoveIndex === 0} className="p-2 rounded hover:bg-red-900/20 disabled:opacity-30 disabled:hover:bg-transparent transition-all">
            <ChevronsLeft className="text-gray-400" />
          </button>
          <button onClick={handlePrev} disabled={currentMoveIndex === 0} className="p-2 rounded hover:bg-red-900/20 disabled:opacity-30 disabled:hover:bg-transparent transition-all">
            <ChevronLeft className="text-gray-400" />
          </button>
          <span className="font-mono text-sm text-gray-500 min-w-16 text-center">
            {currentMoveIndex} / {fens.length - 1}
          </span>
          <button onClick={handleNext} disabled={currentMoveIndex === fens.length - 1} className="p-2 rounded hover:bg-red-900/20 disabled:opacity-30 disabled:hover:bg-transparent transition-all">
            <ChevronRight className="text-gray-400" />
          </button>
          <button onClick={handleEnd} disabled={currentMoveIndex === fens.length - 1} className="p-2 rounded hover:bg-red-900/20 disabled:opacity-30 disabled:hover:bg-transparent transition-all">
            <ChevronsRight className="text-gray-400" />
          </button>

          {/* Flip Board */}
          <div className="w-px h-6 bg-gray-800 mx-1" />
          <button
            onClick={toggleOrientation}
            title="Flip board"
            className={`p-2 rounded transition-all ${
              boardOrientation === 'black'
                ? 'bg-red-900/40 text-red-400 border border-red-700'
                : 'hover:bg-red-900/20 text-gray-500 hover:text-gray-300'
            }`}
          >
            <RotateCcw size={18} className={boardOrientation === 'black' ? '' : ''} />
          </button>
        </div>
      </div>

      {/* Right Sidebar — switches between live analysis and review */}
      {mode === 'reviewing' && gameReport ? (
        <GameReviewSidebar
          report={gameReport}
          currentMoveIndex={currentMoveIndex}
          onJumpToMove={(idx) => { setTryAgainMode(false); setCurrentMoveIndex(idx); }}
          onRetry={handleRetry}
        />
      ) : (
        <AnalysisSidebar
          evaluation={evaluation}
          bestMove={bestMove}
          coachMessage={coachMsg}
          classification={moveClass}
          history={moves}
          currentMoveIndex={currentMoveIndex}
        />
      )}
    </main>
  );
}

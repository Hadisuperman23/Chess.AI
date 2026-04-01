import { Chess } from 'chess.js';
import { MoveReport } from '@/hooks/useStockfish';

export type MoveClassification =
  | 'Brilliant'
  | 'Great'
  | 'Best'
  | 'Excellent'
  | 'Good'
  | 'Inaccuracy'
  | 'Mistake'
  | 'Blunder'
  | 'Book';

export interface ClassifiedMove extends MoveReport {
  classification: MoveClassification;
  coachMessage: string;
  winBefore: number;
  winAfter: number;
  winIfBest: number;
}

export interface GameReport {
  moves: ClassifiedMove[];
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteRatingEstimate: number;
  blackRatingEstimate: number;
  keyMoments: ClassifiedMove[];
  openingName: string;
}

// ─────────────────────────────────────────────
// Score helpers
// ─────────────────────────────────────────────

export const getAbsoluteScore = (
  value: number,
  isWhiteToMove: boolean,
  type: 'cp' | 'mate'
): number => {
  if (type === 'mate') return isWhiteToMove ? value * 1000 : -value * 1000;
  return isWhiteToMove ? value : -value;
};

export const calculateWinPercentage = (absoluteScore: number): number => {
  const winFraction = 1 / (1 + Math.exp(-0.00368208 * absoluteScore));
  return Math.max(0, Math.min(100, winFraction * 100));
};

// ─────────────────────────────────────────────
// Position-aware analysis helpers (using chess.js)
// ─────────────────────────────────────────────

const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Count total material on the board for a given color */
const countMaterial = (game: Chess, color: 'w' | 'b'): number => {
  let total = 0;
  const board = game.board();
  for (const row of board) {
    for (const sq of row) {
      if (sq && sq.color === color && sq.type !== 'k') {
        total += PIECE_VALUES[sq.type] ?? 0;
      }
    }
  }
  return total;
};

/** Count how many pieces of a given color are attacked by the opponent */
const countHangingPieces = (game: Chess, color: 'w' | 'b'): { square: string; piece: string }[] => {
  const board = game.board();
  const hanging: { square: string; piece: string }[] = [];
  const opponentColor = color === 'w' ? 'b' : 'w';

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq || sq.color !== color || sq.type === 'k') continue;

      const file = String.fromCharCode(97 + c);
      const rank = String.fromCharCode(49 + (7 - r));
      const squareId = `${file}${rank}`;

      // Check if any opponent piece attacks this square
      const isAttacked = game.isAttacked(squareId as any, opponentColor);
      const isDefended = game.isAttacked(squareId as any, color);

      if (isAttacked && !isDefended) {
        hanging.push({ square: squareId, piece: sq.type });
      }
    }
  }
  return hanging;
};

/** Check if the king is in a dangerous position (many attackers) */
const getKingSafety = (game: Chess, color: 'w' | 'b'): 'safe' | 'exposed' | 'danger' => {
  const board = game.board();
  let kingSquare: string | null = null;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (sq && sq.color === color && sq.type === 'k') {
        const file = String.fromCharCode(97 + c);
        const rank = String.fromCharCode(49 + (7 - r));
        kingSquare = `${file}${rank}`;
      }
    }
  }

  if (!kingSquare) return 'safe';

  const opponentColor = color === 'w' ? 'b' : 'w';
  if (game.isAttacked(kingSquare as any, opponentColor)) return 'danger';

  // Check squares adjacent to the king
  const file = kingSquare.charCodeAt(0) - 97;
  const rank = parseInt(kingSquare[1]) - 1;
  let exposedCount = 0;
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      const f = file + df;
      const r = rank + dr;
      if (f < 0 || f > 7 || r < 0 || r > 7) continue;
      const sq = `${String.fromCharCode(97 + f)}${r + 1}`;
      if (game.isAttacked(sq as any, opponentColor)) exposedCount++;
    }
  }
  if (exposedCount >= 4) return 'exposed';
  return 'safe';
};

/** Check how many legal moves are available (mobility) */
const getMobility = (game: Chess): number => game.moves().length;

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king'
};

/**
 * The core function: generate a specific, position-aware coaching message
 * by actually analyzing what changed between fenBefore and fenAfter.
 */
export const generatePositionAwareMessage = (
  classification: MoveClassification,
  fenBefore: string,
  fenAfter: string,
  moveSan: string,
  bestMoveSan: string,
  evalDropPct: number,   // positive = bad for player who moved
  isWhiteTurn: boolean
): string => {
  let before: Chess;
  let after: Chess;
  try {
    before = new Chess(fenBefore);
    after = new Chess(fenAfter);
  } catch {
    return getFallbackMessage(classification, moveSan, bestMoveSan);
  }

  const playerColor: 'w' | 'b' = isWhiteTurn ? 'w' : 'b';
  const opponentColor: 'w' | 'b' = isWhiteTurn ? 'b' : 'w';
  const playerName = isWhiteTurn ? 'White' : 'Black';
  const oppName    = isWhiteTurn ? 'Black' : 'White';

  // Material change
  const matBefore = countMaterial(before, playerColor);
  const matAfter  = countMaterial(after,  playerColor);
  const oppMatBefore = countMaterial(before, opponentColor);
  const oppMatAfter  = countMaterial(after,  opponentColor);
  const playerMatChange   = matAfter  - matBefore;       // positive = gained
  const opponentMatChange = oppMatAfter - oppMatBefore;  // positive = opponent gained

  // Hanging pieces after the move
  const hangingAfter = countHangingPieces(after, playerColor);
  const oppHangingAfter = countHangingPieces(after, opponentColor);

  // King safety
  const kingSafetyBefore = getKingSafety(before, playerColor);
  const kingSafetyAfter  = getKingSafety(after,  playerColor);
  const oppKingSafetyAfter = getKingSafety(after, opponentColor);

  // Checks
  const isCheck = after.inCheck();
  const mobilityAfter = getMobility(after);

  // ---------- BRILLIANT ----------
  if (classification === 'Brilliant') {
    if (playerMatChange < 0 && opponentMatChange <= 0) {
      const sacrificed = PIECE_NAMES[moveSan[0]?.toLowerCase()] ?? 'piece';
      return `Brilliant!! ${playerName} sacrificed material with ${moveSan} — a non-obvious tactical idea that seizes a decisive positional advantage. Engines rate this as the best move in the position.`;
    }
    if (isCheck) {
      return `Brilliant!! ${moveSan} delivers check while setting up a devastating sequence. Only top-level players would find this forcing idea.`;
    }
    return `Brilliant!! ${moveSan} is a deeply non-obvious move that the engine loves. It creates multiple threats that are very hard to meet simultaneously.`;
  }

  // ---------- BLUNDER ----------
  if (classification === 'Blunder') {
    if (hangingAfter.length > 0) {
      const h = hangingAfter[0];
      return `Blunder! After ${moveSan}, your ${PIECE_NAMES[h.piece]} on ${h.square.toUpperCase()} is left undefended. ${oppName} can win it immediately. The engine recommends ${bestMoveSan} instead.`;
    }
    if (oppKingSafetyAfter === 'safe' && kingSafetyAfter === 'danger') {
      return `Blunder! ${moveSan} opens up your king to a direct attack. ${oppName} now has a decisive forced sequence. Correct was ${bestMoveSan}.`;
    }
    if (opponentMatChange < 0 && playerMatChange < opponentMatChange) {
      return `Blunder! The material exchange after ${moveSan} heavily favors ${oppName}. You gave up too much. ${bestMoveSan} keeps the balance.`;
    }
    if (mobilityAfter <= 5 && !after.isGameOver()) {
      return `Blunder! ${moveSan} severely limits your own options — you only have ${mobilityAfter} legal moves left. ${oppName} can now dictate the pace completely. Try ${bestMoveSan}.`;
    }
    return `Blunder! ${moveSan} gives ${oppName} a winning advantage. The eval swings by ${evalDropPct.toFixed(0)}% in their favor. Engine's choice was ${bestMoveSan}.`;
  }

  // ---------- MISTAKE ----------
  if (classification === 'Mistake') {
    if (hangingAfter.length > 0) {
      const h = hangingAfter[0];
      return `Mistake. ${moveSan} leaves your ${PIECE_NAMES[h.piece]} on ${h.square.toUpperCase()} en prise. A better option was ${bestMoveSan}, keeping all pieces safe.`;
    }
    if (kingSafetyAfter === 'exposed' && kingSafetyBefore === 'safe') {
      return `Mistake. ${moveSan} weakens your king's defenses. Your king is now exposed to potential attacks. ${bestMoveSan} maintains better king safety.`;
    }
    if (playerMatChange < -2) {
      return `Mistake. The trade after ${moveSan} costs you too much material. ${bestMoveSan} avoids the unfavorable exchange.`;
    }
    return `Mistake. ${moveSan} gives your opponent a meaningful advantage (${evalDropPct.toFixed(0)}% swing). Better was ${bestMoveSan}, which keeps the position more balanced.`;
  }

  // ---------- INACCURACY ----------
  if (classification === 'Inaccuracy') {
    if (oppHangingAfter.length > 0) {
      const h = oppHangingAfter[0];
      return `Inaccuracy. With ${moveSan}, you missed a chance to win the ${PIECE_NAMES[h.piece]} on ${h.square.toUpperCase()}. ${bestMoveSan} would have grabbed free material.`;
    }
    if (mobilityAfter < 10) {
      return `Inaccuracy. ${moveSan} reduces your options. ${bestMoveSan} keeps more flexibility and maintains active piece play.`;
    }
    return `Inaccuracy. ${moveSan} is a playable move, but ${bestMoveSan} was significantly stronger — it creates more threats while improving your position.`;
  }

  // ---------- GOOD / GREAT / BEST / EXCELLENT ----------
  if (classification === 'Great' || classification === 'Best' || classification === 'Excellent') {
    if (isCheck) return `${classification}. ${moveSan} delivers check while keeping your position coordinated and active.`;
    if (playerMatChange > 0) return `${classification}. ${moveSan} wins material — you're now up ${playerMatChange} point(s). Excellent technique.`;
    if (oppHangingAfter.length > 0) return `${classification}. ${moveSan} creates an immediate threat on ${oppHangingAfter[0].square.toUpperCase()} that ${oppName} must deal with.`;
    if (oppKingSafetyAfter === 'exposed') return `${classification}. ${moveSan} exposes ${oppName}'s king to attack. Your pieces are now perfectly coordinated for an assault.`;
  }

  // GENERIC FALLBACKS by classification
  if (classification === 'Best') {
    if (isCheck) return `Best move! ${moveSan} forces a response and maintains your initiative.`;
    if (playerMatChange > 0) return `Best move! ${moveSan} wins material cleanly.`;
    return `Best move. ${moveSan} is exactly what the engine recommends — optimal play in this position.`;
  }
  if (classification === 'Excellent') {
    return `Excellent move. ${moveSan} keeps your position active and well-coordinated. Only marginally below the engine's top choice.`;
  }
  if (classification === 'Great') {
    return `Great move! ${moveSan} is a strong practical choice that puts real pressure on ${oppName}.`;
  }
  if (classification === 'Good') {
    if (isCheck) return `Good move. ${moveSan} gives check and maintains the initiative.`;
    return `Good, solid move. ${moveSan} keeps the position stable without creating new weaknesses.`;
  }
  if (classification === 'Book') {
    return `Theory. ${moveSan} is a well-known opening move. You are still within established theory.`;
  }

  return getFallbackMessage(classification, moveSan, bestMoveSan);
};

const getFallbackMessage = (cls: MoveClassification, move: string, best: string): string => {
  const msgs: Record<MoveClassification, string> = {
    Brilliant:  `Brilliant!! ${move} is a non-obvious, engine-approved idea.`,
    Great:      `Great move! ${move} keeps your position in top shape.`,
    Best:       `Best move. ${move} is the engine's top recommendation.`,
    Excellent:  `Excellent move. ${move} nearly matches engine-perfect play.`,
    Good:       `Good move. ${move} maintains a solid position.`,
    Inaccuracy: `Inaccuracy. ${move} is playable but ${best} was stronger.`,
    Mistake:    `Mistake. ${move} lets your opponent seize an advantage. Better was ${best}.`,
    Blunder:    `Blunder! ${move} loses significant advantage. Engine preferred ${best}.`,
    Book:       `${move} is standard opening theory.`,
  };
  return msgs[cls];
};

// ─────────────────────────────────────────────
// Classification
// ─────────────────────────────────────────────

const classifyMove = (
  winBefore: number,
  winAfter: number,
  winIfBest: number,
  isWhiteTurn: boolean,
  move: MoveReport
): MoveClassification => {
  const prevWin = isWhiteTurn ? winBefore : 100 - winBefore;
  const currWin = isWhiteTurn ? winAfter  : 100 - winAfter;
  const bestWin = isWhiteTurn ? winIfBest : 100 - winIfBest;

  const drop       = prevWin - currWin;
  const gapToBest  = bestWin - currWin;

  // Brilliant: move is nearly as good as best AND player was previously equal/losing
  // AND it involved something non-obvious (bestMove ≠ move but gap is tiny)
  const moveMatchesBest = move.bestMove === move.move
    || move.bestMove.slice(2, 4) === move.move.slice(2, 4); // same destination is a softer match
  if (gapToBest <= 3 && drop < 0 && !moveMatchesBest) return 'Brilliant';

  // Strict Thresholds:
  if (gapToBest <= 2  && drop <= 2)  return 'Best';
  if (gapToBest <= 5  && drop <= 3)  return 'Excellent';
  if (gapToBest <= 10 && drop <= 6)  return 'Great';
  if (gapToBest <= 18 && drop <= 12) return 'Good';
  if (drop <= 20)                     return 'Inaccuracy';
  if (drop <= 35)                     return 'Mistake';
  return 'Blunder';
};

// ─────────────────────────────────────────────
// Opening Book
// ─────────────────────────────────────────────

const OPENING_BOOK: Record<string, string> = {
  'e2e4 e7e5': 'Open Game',
  'e2e4 e7e5 g1f3 b8c6 f1b5': 'Ruy López',
  'e2e4 e7e5 g1f3 b8c6 f1c4': 'Italian Game',
  'e2e4 e7e5 g1f3 b8c6 d1h5': "Scholar's Mate attempt",
  'e2e4 c7c5': 'Sicilian Defense',
  'e2e4 c7c6': 'Caro-Kann Defense',
  'e2e4 e7e6': 'French Defense',
  'e2e4 d7d5': 'Scandinavian Defense',
  'e2e4 g7g6': "Modern Defense",
  'e2e4 d7d6': "Pirc Defense",
  'd2d4 d7d5': 'Closed Game',
  'd2d4 d7d5 c2c4': "Queen's Gambit",
  'd2d4 d7d5 c2c4 e7e6': "Queen's Gambit Declined",
  'd2d4 d7d5 c2c4 d5c4': "Queen's Gambit Accepted",
  'd2d4 g8f6': 'Indian Defense',
  'd2d4 g8f6 c2c4 g7g6': "King's Indian Defense",
  'd2d4 g8f6 c2c4 e7e6 g1f3 f8b4': 'Nimzo-Indian Defense',
  'd2d4 g8f6 c2c4 e7e6': "Queen's Indian / Nimzo",
  'g1f3 d7d5': 'Réti Opening',
  'g1f3 g8f6 c2c4': "English / Réti",
  'c2c4': 'English Opening',
  'b2b3': "Larsen's Opening",
  'f2f4': "Bird's Opening",
};

export const detectOpening = (moves: string[]): string => {
  for (let len = Math.min(moves.length, 8); len >= 1; len--) {
    const key = moves.slice(0, len).join(' ');
    if (OPENING_BOOK[key]) return OPENING_BOOK[key];
  }
  return 'Unknown Opening';
};

// ─────────────────────────────────────────────
// Accuracy (CAPS formula)
// ─────────────────────────────────────────────

export const calculateAccuracy = (moveWinDeltas: number[]): number => {
  if (moveWinDeltas.length === 0) return 100;
  const totalLoss = moveWinDeltas.reduce((acc, d) => acc + Math.max(0, d), 0);
  const avgLoss = totalLoss / moveWinDeltas.length;
  return Math.max(0, Math.min(100, 100 - avgLoss));
};

export const estimatePerformanceRating = (accuracy: number): number => {
  // Sigmoid-based approximation matching chess.com rough equivalents
  // 100% → ~3200, 90% → ~2200, 80% → ~1600, 70% → ~1200, 60% → ~900
  const elo = Math.round(500 + ((accuracy / 100) ** 1.8) * 2700);
  return Math.max(500, Math.min(3200, elo));
};

// ─────────────────────────────────────────────
// Full Game Report Builder
// ─────────────────────────────────────────────

export const buildGameReport = (reports: MoveReport[]): GameReport => {
  const classifiedMoves: ClassifiedMove[] = [];
  const whiteDeltas: number[] = [];
  const blackDeltas: number[] = [];
  let prevWinPct = 50;

  for (let i = 0; i < reports.length; i++) {
    const r = reports[i];
    const isWhiteTurn = i % 2 === 0;

    const absAfter  = getAbsoluteScore(r.evaluation.value, !isWhiteTurn, r.evaluation.type);
    const absBest   = getAbsoluteScore(r.bestEval.value,   isWhiteTurn,  r.bestEval.type);

    const winAfter  = calculateWinPercentage(absAfter);
    const winIfBest = calculateWinPercentage(absBest);
    const winBefore = prevWinPct;

    const classification = classifyMove(winBefore, winAfter, winIfBest, isWhiteTurn, r);

    const playerWinBefore = isWhiteTurn ? winBefore : 100 - winBefore;
    const playerWinAfter  = isWhiteTurn ? winAfter  : 100 - winAfter;
    const delta = playerWinBefore - playerWinAfter;
    if (isWhiteTurn) whiteDeltas.push(delta);
    else blackDeltas.push(delta);

    // Position-aware message using chess.js analysis
    const coachMessage = generatePositionAwareMessage(
      classification,
      r.fenBefore,
      r.fenAfter,
      r.move,
      r.bestMove,
      Math.abs(delta),
      isWhiteTurn
    );

    classifiedMoves.push({ ...r, classification, coachMessage, winBefore, winAfter, winIfBest });
    prevWinPct = winAfter;
  }

  const whiteAccuracy = calculateAccuracy(whiteDeltas);
  const blackAccuracy = calculateAccuracy(blackDeltas);

  const keyMoments = [...classifiedMoves]
    .filter(m => ['Blunder', 'Mistake', 'Brilliant'].includes(m.classification))
    .sort((a, b) => Math.abs(b.winAfter - b.winBefore) - Math.abs(a.winAfter - a.winBefore))
    .slice(0, 5);

  // Opening detection using the actual best moves as UCI proxies
  const openingName = classifiedMoves.length > 0
    ? detectOpening(classifiedMoves.slice(0, 8).map(m => m.bestMove))
    : 'Unknown Opening';

  return {
    moves: classifiedMoves,
    whiteAccuracy,
    blackAccuracy,
    whiteRatingEstimate: estimatePerformanceRating(whiteAccuracy),
    blackRatingEstimate: estimatePerformanceRating(blackAccuracy),
    keyMoments,
    openingName,
  };
};

// ─────────────────────────────────────────────
// Legacy real-time coach (freeplay mode)
// ─────────────────────────────────────────────

export const getCoachMessage = (
  prevEval: number,
  newEval: number,
  isWhiteTurnBeforeMove: boolean,
  wasPieceCaptured: boolean
): { msg: string; classification: MoveClassification } => {
  const diff = isWhiteTurnBeforeMove ? newEval - prevEval : prevEval - newEval;

  if (diff > 5)   return { msg: 'Brilliant!! You seized a huge advantage.',           classification: 'Brilliant' };
  if (diff > 2)   return { msg: 'Great move. You improved your position considerably.',classification: 'Great'     };
  if (diff >= -2) return { msg: 'Best move. Optimal play in this position.',           classification: 'Best'      };
  if (diff >= -8) return { msg: 'Excellent move. Keeps the pressure on.',              classification: 'Excellent' };
  if (diff >= -15) return { msg: 'Good, solid move.',                                  classification: 'Good'      };
  if (diff >= -25) return { msg: 'Inaccuracy. A stronger option was available.',        classification: 'Inaccuracy'};
  if (diff >= -45) {
    return {
      msg: wasPieceCaptured
        ? 'Mistake. The recapture sequence loses material value.'
        : 'Mistake. You allowed your opponent to seize control.',
      classification: 'Mistake',
    };
  }
  return {
    msg: wasPieceCaptured
      ? 'Blunder! You lost material or walked into a forced tactic.'
      : 'Blunder! This move allows a decisive attack.',
    classification: 'Blunder',
  };
};

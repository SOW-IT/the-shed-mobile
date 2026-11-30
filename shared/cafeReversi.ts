// Reversi on the cafe tables: an 8x8 board, the first player (a, mark 1)
// moves first. A move must flip at least one line of the other colour; a
// player with no move passes by themselves, and the game ends when neither
// can move. Pure functions, shared by the server and the offline game.

export const REVERSI_SIZE = 8;
const N = REVERSI_SIZE;

type Mark = 1 | 2;
const other = (mark: Mark): Mark => (mark === 1 ? 2 : 1);

/** The usual starting four: each colour on a diagonal of the middle square. */
export const reversiStart = () => {
  const cells = Array.from({ length: N * N }, () => 0);
  cells[3 * N + 3] = 2;
  cells[3 * N + 4] = 1;
  cells[4 * N + 3] = 1;
  cells[4 * N + 4] = 2;
  return cells;
};

const STEPS = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
] as const;

/** The discs a disc of `mark` at `index` would flip, in all eight directions; empty when the move isn't legal. */
export const flipsFor = (cells: readonly number[], index: number, mark: Mark): number[] => {
  if (!Number.isInteger(index) || index < 0 || index >= N * N || cells[index] !== 0) return [];
  const x0 = index % N;
  const y0 = Math.floor(index / N);
  const flips: number[] = [];
  for (const [dx, dy] of STEPS) {
    const run: number[] = [];
    let x = x0 + dx;
    let y = y0 + dy;
    while (x >= 0 && x < N && y >= 0 && y < N && cells[y * N + x] === other(mark)) {
      run.push(y * N + x);
      x += dx;
      y += dy;
    }
    if (run.length > 0 && x >= 0 && x < N && y >= 0 && y < N && cells[y * N + x] === mark) flips.push(...run);
  }
  return flips;
};

export const legalMoves = (cells: readonly number[], mark: Mark) => cells.flatMap((_, index) => (flipsFor(cells, index, mark).length > 0 ? [index] : []));

export const discCount = (cells: readonly number[], mark: Mark) => cells.filter((cell) => cell === mark).length;

type ReversiPlay = {
  cells: number[];
  flipped: number[];
  /** Who plays next: the other colour, or the same one again when the other has no move. */
  next: Mark;
  /** The colour that had no move and was passed over, if one was. */
  passed?: Mark;
  /** Set when neither colour can move: the colour with more discs, or 0 for a draw. */
  winner?: Mark | 0;
};

/** Plays `index` for `mark`, or null when it flips nothing. */
export const playReversi = (cells: readonly number[], index: number, mark: Mark): ReversiPlay | null => {
  const flipped = flipsFor(cells, index, mark);
  if (flipped.length === 0) return null;
  const next = [...cells];
  next[index] = mark;
  for (const spot of flipped) next[spot] = mark;
  if (legalMoves(next, other(mark)).length > 0) return { cells: next, flipped, next: other(mark) };
  if (legalMoves(next, mark).length > 0) return { cells: next, flipped, next: mark, passed: other(mark) };
  const mine = discCount(next, mark);
  const theirs = discCount(next, other(mark));
  return { cells: next, flipped, next: other(mark), winner: mine === theirs ? 0 : mine > theirs ? mark : other(mark) };
};

// How much the bot likes each square: corners most, the squares beside an
// empty corner least (they hand it over), edges a little.
const CORNER = 100;
const BESIDE_CORNER = -12;
const NEXT_TO_CORNER = -30;
const EDGE = 8;

const corners = [0, N - 1, N * (N - 1), N * N - 1];

const nearCorner = (index: number) => {
  const x = index % N;
  const y = Math.floor(index / N);
  for (const corner of corners) {
    const cx = corner % N;
    const cy = Math.floor(corner / N);
    const dx = Math.abs(x - cx);
    const dy = Math.abs(y - cy);
    if (dx <= 1 && dy <= 1 && dx + dy > 0) return { corner, diagonal: dx === 1 && dy === 1 };
  }
  return null;
};

const weightOf = (cells: readonly number[], index: number) => {
  if (corners.includes(index)) return CORNER;
  const near = nearCorner(index);
  if (near && cells[near.corner] === 0) return near.diagonal ? NEXT_TO_CORNER : BESIDE_CORNER;
  const x = index % N;
  const y = Math.floor(index / N);
  return x === 0 || y === 0 || x === N - 1 || y === N - 1 ? EDGE : 0;
};

/** How often the bot takes its second-best move instead, so it can be beaten. */
export const REVERSI_BOT_SLIP = 0.25;

/**
 * Cinna's move: greedy, each legal square scored by the discs it flips plus
 * where it is (corners good, the squares that give a corner away bad). Not
 * perfect play: it never looks ahead, and now and then takes its second
 * choice. Null when it has no move.
 */
export const reversiBotMove = (cells: readonly number[], mark: Mark, random: () => number = Math.random): number | null => {
  const ranked = legalMoves(cells, mark)
    .map((index) => ({ index, score: flipsFor(cells, index, mark).length + weightOf(cells, index) + random() }))
    .sort((p, q) => q.score - p.score);
  if (ranked.length === 0) return null;
  const slip = ranked.length > 1 && ranked[1].score > 0 && random() < REVERSI_BOT_SLIP;
  return ranked[slip ? 1 : 0].index;
};

// Bot's Four in a Row: looks four discs ahead (its move, the reply, its next,
// the reply to that), scoring the board by the open runs of two and three
// each side has and the discs in the middle column. It always takes a win and
// blocks one, and now and then takes its second-best column.
import { dropRow, gridOf } from "../cafeGames";
import { bestOrSlip, markOf, otherMark, type CafeBot, type Mark } from "./common";

const { width: W, height: H, need: NEED } = gridOf("fourInARow");
const CENTRE = Math.floor(W / 2);
// Middle columns first, so the search cuts off sooner.
const ORDER = Array.from({ length: W }, (_, i) => i).sort((p, q) => Math.abs(p - CENTRE) - Math.abs(q - CENTRE));

/** How many discs ahead it looks, its own and the replies. */
export const FOUR_BOT_DEPTH = 4;
/** How often it takes its second-best column, so it can be beaten. */
export const FOUR_BOT_SLIP = 0.2;

const WIN = 100_000;
const LOSES = -WIN / 2;

// Every run of four squares on the board, once, laid end to end (four
// squares a run), and the runs through each square, for the win check.
const RUNS: number[] = [];
const RUNS_AT: number[][] = Array.from({ length: W * H }, () => []);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, -1],
    ]) {
      const endX = x + dx * (NEED - 1);
      const endY = y + dy * (NEED - 1);
      if (endX < 0 || endX >= W || endY < 0 || endY >= H) continue;
      const run = RUNS.length / NEED;
      for (let i = 0; i < NEED; i++) {
        const index = (y + dy * i) * W + x + dx * i;
        RUNS.push(index);
        RUNS_AT[index].push(run);
      }
    }
  }
}
const RUN_COUNT = RUNS.length / NEED;

const runScore = (mine: number, theirs: number) => {
  if (mine > 0 && theirs > 0) return 0;
  if (mine === 3) return 5;
  if (mine === 2) return 2;
  if (theirs === 3) return -6;
  if (theirs === 2) return -2;
  return 0;
};

/** The board as `mark` sees it: its open runs, less the other side's, and the middle column. */
const evaluate = (cells: readonly number[], mark: Mark) => {
  let score = 0;
  for (let run = 0; run < RUN_COUNT; run++) {
    let mine = 0;
    let theirs = 0;
    for (let i = run * NEED; i < run * NEED + NEED; i++) {
      const cell = cells[RUNS[i]];
      if (cell === mark) mine++;
      else if (cell !== 0) theirs++;
    }
    score += runScore(mine, theirs);
  }
  for (let y = 0; y < H; y++) {
    const cell = cells[y * W + CENTRE];
    if (cell === mark) score += 3;
    else if (cell !== 0) score -= 3;
  }
  return score;
};

/** Whether the disc at `index` finishes a run of four. */
const wins = (cells: readonly number[], index: number) => {
  const mark = cells[index];
  return RUNS_AT[index].some((run) => {
    for (let i = run * NEED; i < run * NEED + NEED; i++) if (cells[RUNS[i]] !== mark) return false;
    return true;
  });
};

/** Drops `mark` down `column` (changing `cells`) and says where it landed and whether it won; null when the column is full. */
const drop = (cells: number[], column: number, mark: Mark) => {
  const row = dropRow(cells, column);
  if (row === null) return null;
  const index = row * W + column;
  cells[index] = mark;
  return { index, won: wins(cells, index) };
};

// Negamax with alpha-beta: the board's worth to `mark`, to move, `depth` discs on.
const search = (cells: number[], mark: Mark, depth: number, alpha: number, beta: number): number => {
  if (depth === 0) return evaluate(cells, mark);
  let best = -Infinity;
  let moved = false;
  for (const column of ORDER) {
    const played = drop(cells, column, mark);
    if (!played) continue;
    moved = true;
    const score = played.won ? WIN + depth : -search(cells, otherMark(mark), depth - 1, -beta, -alpha);
    cells[played.index] = 0;
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return moved ? best : 0;
};

/** A column that wins at once for `mark`, or null. */
export const fourWinAt = (cells: readonly number[], mark: Mark) => {
  const board = [...cells];
  for (const column of ORDER) {
    const played = drop(board, column, mark);
    if (!played) continue;
    board[played.index] = 0;
    if (played.won) return column;
  }
  return null;
};

export const fourInARowBot: CafeBot = (board, side, random) => {
  const mark = markOf(side);
  const cells = [...board.cells];
  const now = fourWinAt(cells, mark) ?? fourWinAt(cells, otherMark(mark));
  if (now !== null) return now;
  // Only the best two columns need exact scores (the best, and the one it
  // slips to), so each column is searched only as far as it takes to tell
  // whether it beats the second best so far. A column that doesn't is only
  // bounded (its score is at most the second best), so it's ranked below
  // that, and the random tie-break (under 1, as scores are whole numbers)
  // only orders columns whose scores are exact.
  const scored: { move: number; score: number }[] = [];
  const exact: number[] = [];
  let second = -Infinity;
  for (const column of ORDER) {
    const played = drop(cells, column, mark);
    if (!played) continue;
    const score = -search(cells, otherMark(mark), FOUR_BOT_DEPTH - 1, -Infinity, -second);
    cells[played.index] = 0;
    if (score > second) {
      scored.push({ move: column, score: score + random() / 2 });
      exact.push(score);
      second = exact.sort((p, q) => q - p)[1] ?? -Infinity;
    } else scored.push({ move: column, score: score - 1 / 2 });
  }
  return bestOrSlip(scored, FOUR_BOT_SLIP, random, LOSES);
};

/** Each column's exact score for `mark` to drop in, searched in full (for the tests); null when it's full. */
export const fourColumnScores = (cells: readonly number[], mark: Mark) => {
  const board = [...cells];
  return Array.from({ length: W }, (_, column) => {
    const played = drop(board, column, mark);
    if (!played) return null;
    const score = -search(board, otherMark(mark), FOUR_BOT_DEPTH - 1, -Infinity, Infinity);
    board[played.index] = 0;
    return score;
  });
};

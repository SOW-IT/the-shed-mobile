// Bot's Tic-tac-toe. The board is small enough to see to the end, so it
// does, but it isn't perfect: it always takes a win and blocks one, and
// otherwise now and then plays any open square, which can leave a fork.
import { markOf, otherMark, pickOf, type CafeBot, type Mark } from "./common";

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;

const open = (cells: readonly number[]) => cells.flatMap((cell, index) => (cell === 0 ? [index] : []));

const won = (cells: readonly number[], mark: Mark) => LINES.some((line) => line.every((index) => cells[index] === mark));

/** A square that finishes a line for `mark`, or null. */
export const ticTacToeWinAt = (cells: readonly number[], mark: Mark) =>
  open(cells).find((index) => {
    const next = [...cells];
    next[index] = mark;
    return won(next, mark);
  }) ?? null;

// The game's value for `mark`, to move: above 0 a win (more the sooner), 0
// a draw, below 0 a loss. `seen` keeps each position's value, as one is
// reached many ways (and always at the same depth, by its count of marks).
const value = (cells: number[], mark: Mark, depth: number, seen: Map<string, number>): number => {
  const key = cells.join("");
  const known = seen.get(key);
  if (known !== undefined) return known;
  const squares = open(cells);
  if (squares.length === 0) return 0;
  let best = -Infinity;
  for (const index of squares) {
    cells[index] = mark;
    const score = won(cells, mark) ? 10 - depth : -value(cells, otherMark(mark), depth + 1, seen);
    cells[index] = 0;
    if (score > best) best = score;
  }
  seen.set(key, best);
  return best;
};

const OPENINGS = [4, 0, 2, 6, 8];

/** How often, with no win or block to make, Bot plays any open square instead of the best one. */
export const TIC_TAC_TOE_BOT_SLIP = 0.25;

export const ticTacToeBot: CafeBot = (board, side, random) => {
  const cells = [...board.cells];
  const squares = open(cells);
  if (squares.length === 0) return null;
  const mark = markOf(side);
  const win = ticTacToeWinAt(cells, mark) ?? ticTacToeWinAt(cells, otherMark(mark));
  if (win !== null) return win;
  if (random() < TIC_TAC_TOE_BOT_SLIP) return pickOf(squares, random);
  // On an empty board every square draws with best play; the centre and the
  // corners give the other player most chances to go wrong. Seeing to the end
  // from here would also be the one slow search (half a million positions).
  if (squares.length === cells.length) return pickOf(OPENINGS, random);
  const seen = new Map<string, number>();
  const scored = squares.map((index) => {
    cells[index] = mark;
    const score = -value(cells, otherMark(mark), 1, seen);
    cells[index] = 0;
    return { index, score };
  });
  const top = Math.max(...scored.map((s) => s.score));
  return pickOf(
    scored.filter((s) => s.score === top).map((s) => s.index),
    random
  );
};

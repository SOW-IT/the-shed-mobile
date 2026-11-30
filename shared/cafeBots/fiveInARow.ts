// Bot's Five in a Row. The board is too big to look ahead on a phone, so it
// scores each open square near the stones by the runs it would make there
// for itself and the runs it would break up for the other player (longer
// runs, and runs open at both ends, count for much more). It always takes a
// win and blocks one, and now and then takes its second-best square.
import { gridOf } from "../cafeGames";
import { bestOrSlip, markOf, otherMark, type CafeBot, type Mark } from "./common";

const { width: N, need: NEED } = gridOf("fiveInARow");
const CENTRE = Math.floor(N / 2) * N + Math.floor(N / 2);
const DIRECTIONS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
] as const;
/** Squares further than this from every stone aren't considered. */
const REACH = 2;
/** How often it takes its second-best square, so it can be beaten. */
export const FIVE_BOT_SLIP = 0.15;
/** How much breaking up the other player's run counts against making its own. */
const DEFENCE = 0.9;

const inside = (x: number, y: number) => x >= 0 && x < N && y >= 0 && y < N;

/** The run `mark` would have through `index` in one direction, and how many of its two ends are open. */
const runThrough = (cells: readonly number[], index: number, mark: Mark, dx: number, dy: number) => {
  let length = 1;
  let open = 0;
  for (const sign of [1, -1]) {
    let x = (index % N) + dx * sign;
    let y = Math.floor(index / N) + dy * sign;
    while (inside(x, y) && cells[y * N + x] === mark) {
      length++;
      x += dx * sign;
      y += dy * sign;
    }
    if (inside(x, y) && cells[y * N + x] === 0) open++;
  }
  return { length, open };
};

const RUN_WORTH: Record<number, readonly [number, number]> = {
  // [one end open, both open]
  4: [1_000, 20_000],
  3: [100, 1_500],
  2: [10, 120],
  1: [1, 10],
};

const runWorth = ({ length, open }: { length: number; open: number }) => {
  if (length >= NEED) return 1_000_000;
  if (open === 0) return 0;
  return RUN_WORTH[length][open - 1];
};

/** What a stone of `mark` at `index` is worth to `mark`, over the four directions. */
const worth = (cells: readonly number[], index: number, mark: Mark) =>
  DIRECTIONS.reduce((sum, [dx, dy]) => sum + runWorth(runThrough(cells, index, mark, dx, dy)), 0);

const makesFive = (cells: readonly number[], index: number, mark: Mark) => DIRECTIONS.some(([dx, dy]) => runThrough(cells, index, mark, dx, dy).length >= NEED);

/** The open squares within REACH of a stone. */
const nearStones = (cells: readonly number[]) =>
  cells.flatMap((cell, index) => {
    if (cell !== 0) return [];
    const x0 = index % N;
    const y0 = Math.floor(index / N);
    for (let dy = -REACH; dy <= REACH; dy++) {
      for (let dx = -REACH; dx <= REACH; dx++) if (inside(x0 + dx, y0 + dy) && cells[(y0 + dy) * N + x0 + dx] !== 0) return [index];
    }
    return [];
  });

/** A square that makes five for `mark` at once, or null. */
export const fiveWinAt = (cells: readonly number[], mark: Mark) => nearStones(cells).find((index) => makesFive(cells, index, mark)) ?? null;

export const fiveInARowBot: CafeBot = (board, side, random) => {
  const { cells } = board;
  if (cells.every((cell) => cell !== 0)) return null;
  // The first stone goes in the middle.
  if (cells.every((cell) => cell === 0)) return CENTRE;
  const mark = markOf(side);
  const now = fiveWinAt(cells, mark) ?? fiveWinAt(cells, otherMark(mark));
  if (now !== null) return now;
  // There's always a square near a stone: the board has stones, and isn't full.
  const scored = nearStones(cells).map((index) => ({ move: index, score: worth(cells, index, mark) + DEFENCE * worth(cells, index, otherMark(mark)) + random() }));
  return bestOrSlip(scored, FIVE_BOT_SLIP, random);
};

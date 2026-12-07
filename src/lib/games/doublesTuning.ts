export const DOUBLES = {
  size: 4,
  startTiles: 2,
  goal: 2048,
  fourChance: 0.1,
  move: {
    shortestSeconds: 0.05,
    longestSeconds: 30,
  },
  longestRunSeconds: 6 * 60 * 60,
} as const;

export const CELLS = DOUBLES.size * DOUBLES.size;

const BIGGEST_SPAWN = 4;
const BIGGEST_EXPONENT = CELLS + Math.log2(BIGGEST_SPAWN) - 1;
const BIGGEST_BOARD = 2 ** (BIGGEST_EXPONENT + 1);
const START_SUM = DOUBLES.startTiles * BIGGEST_SPAWN;

export const scoreBoundForSum = (sum: number) => (sum <= 2 ? 0 : sum * (Math.log2(sum) - 1));

export const sumBoundAfter = (moves: number) => Math.min(BIGGEST_BOARD, START_SUM + BIGGEST_SPAWN * moves);

export const maxDoublesScore = () => scoreBoundForSum(BIGGEST_BOARD);

export const maxDoublesPerSecond = () => {
  let most = 0;
  const lastMove = (BIGGEST_BOARD - START_SUM) / BIGGEST_SPAWN;
  for (let moves = 1; moves <= lastMove; moves++) {
    most = Math.max(most, scoreBoundForSum(sumBoundAfter(moves)) / (moves * DOUBLES.move.shortestSeconds));
  }
  return most;
};

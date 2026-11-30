// Snakes' numbers in one place: the field, the pace and its steps, what
// each bite is worth, the specials and when the garden's obstacles come.
// The score limits in shared/games.ts are derived from these, and the
// tests check that (snakes.test.ts).

export const SNAKES = {
  /** The field inside the hedge, in squares. */
  cols: 13,
  rows: 19,
  /** The snake at the start: this long, heading right, on the middle row. */
  start: { length: 3, x: 3 },
  pace: {
    /** Seconds a step takes at the start. */
    first: 0.18,
    /** And how much quicker each step of the pace is: about a sixth. */
    faster: 0.016,
    /** A step of the pace every this many bites. */
    every: 4,
    /** The fastest a step gets. */
    fastest: 0.084,
  },
  /** Each bite of produce. Every bite of anything grows the snake a square. */
  food: { points: 10 },
  /** A golden pumpkin: worth a lot, and gone after a few seconds. */
  golden: {
    points: 50,
    /** Not before this many bites, */
    after: 6,
    /** then after a bite, this likely, */
    chance: 0.3,
    /** and never sooner than this long after the last one came. */
    gap: 12,
    /** Seconds it stays, and the last of them it blinks. */
    lasts: 5,
    blinks: 1.6,
  },
  /** A snail: eating one slows the pace for a few seconds. */
  snail: {
    points: 10,
    after: 16,
    chance: 0.2,
    gap: 20,
    lasts: 7,
    blinks: 1.6,
    /** Seconds the pace stays slow, and how much longer each step is meanwhile. */
    slow: 5,
    slowBy: 1.45,
  },
  obstacles: {
    /** The first comes with this bite, then another every `every` bites, up to `most`. */
    first: 12,
    every: 4,
    most: 9,
    /** Never this close to the head (squares, any way), so one never lands in front of you. */
    clear: 3,
    /** Nor on the squares the head is about to go over, this many ahead. */
    ahead: 5,
  },
  /** Ticks the "Nice!" over a golden bite stays up. */
  niceSteps: 6,
} as const;

export const CELLS = SNAKES.cols * SNAKES.rows;

/** The most points one bite is worth. */
const BIGGEST_BITE = Math.max(SNAKES.food.points, SNAKES.golden.points, SNAKES.snail.points);

/**
 * The most a run can score: every bite grows the snake a square, so a run
 * can't take more bites than there are squares to fill.
 */
export const maxSnakesScore = () => (CELLS - SNAKES.start.length) * BIGGEST_BITE;

/**
 * The most points a run can average a second: a bite of produce every step
 * at the fastest pace, with a golden pumpkin as often as one can come.
 */
export const maxSnakesPerSecond = () =>
  SNAKES.food.points / SNAKES.pace.fastest + SNAKES.golden.points / SNAKES.golden.gap + SNAKES.snail.points / SNAKES.snail.gap;

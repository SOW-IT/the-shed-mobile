// Stack's numbers in one place: the bales, how fast they slide, what a
// drop is worth and when a bale grows back. The score limits in
// shared/games.ts are derived from these, and the tests check that
// (stack.test.ts).
import { MAX_RUN_MS } from "../../../shared/games";

export const STACK = {
  /** Every bale is this tall, on a board 390 wide. */
  baleHeight: 30,
  /** The first bale, on the pallet, and the widest a bale grows back to. */
  startWidth: 200,
  /**
   * How fast the bale slides, a little faster with every bale stacked:
   * gentle to begin with, and the top speed is meant to be very hard.
   */
  speed: {
    /** Board units a second for the first bale. */
    start: 150,
    /** And this much faster for every bale already stacked, */
    perBale: 2,
    /** up to this, reached at bale 250. */
    top: 650,
  },
  /** A drop this close to the bale below (either way) lands square: nothing is cut off. */
  perfect: 4,
  /** A bale narrower than this falls through: it's a miss. */
  narrowest: 2,
  points: {
    /** A bale that lands, with its overhang cut off. */
    drop: 1,
    /** A perfect drop. */
    perfect: 2,
  },
  /** Every third perfect drop in a row widens the bale by this, up to the start width. */
  regrow: { every: 3, by: 16 },
  /** Seconds after a drop before the next bale can be dropped. */
  settle: 0.15,
  /** Seconds a missed bale falls before the run ends. */
  topple: 0.8,
  /** The bale that's sliding is kept this far down the board, as a share of its height. */
  focus: 0.38,
  /** How quickly the view catches up with the stack: a share of the gap each second. */
  follow: 5,
  /** The lawn under the pallet. */
  ground: 72,
  /** How fast a cut-off piece falls. */
  gravity: 1400,
} as const;

/**
 * The most points a run can average a second: a perfect drop as soon as
 * each bale can be dropped. A tap the moment a bale comes in can be perfect
 * when the stack is right up against that side.
 */
export const maxStackPerSecond = () => STACK.points.perfect / STACK.settle;

/** The most a run can score: that pace for the longest run allowed. */
export const maxStackScore = () => Math.ceil(maxStackPerSecond() * (MAX_RUN_MS / 1000));

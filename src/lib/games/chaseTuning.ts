// Garden Dash's numbers, in one place. Lengths are World units (a person is
// about 1.6 tall), times are seconds. The track generator, the autopilot and
// the tests all read these, so a change here can't make a track the rules
// can't pass without a test saying so.

export const CHASE = {
  /** The path's three lanes, left to right, and how far apart they are. */
  lanes: [-1, 0, 1] as const,
  laneWidth: 1.3,
  /** The paving past the outside lanes, to the hedge. */
  verge: 0.35,
  /** Lanes a second a lane change moves (about a seventh of a second a lane). */
  laneSpeed: 7,
  /** How close to a lane's middle you count as in it: past half, a change in progress is in both. */
  occupy: 0.55,
  /**
   * Tilt to steer: the tilt is where you are across the path, not lane by
   * lane (tilt.ts, CHASE_TILT_EDGE). You run to that place at up to this many
   * lanes a second: quick enough to feel like the phone moves you (a wall in
   * your lane, 0.55 of a lane, see occupy, is cleared in under a twentieth
   * of a second), without jumping across the path between frames. The far
   * edges are this far either side of the middle, in lanes: the outside
   * lanes' middles and a little past, still clear of the hedge.
   */
  drift: { speed: 12, edge: 1.2 },
  /** Half the runner's length along the path, for hits. */
  half: 0.3,
  standHeight: 1.5,
  slideHeight: 0.6,
  /**
   * A jump: up at this speed, under this gravity. Air time is 2 × jump ÷
   * gravity, the peak jump² ÷ (2 × gravity). Daniel, 2 Dec 2026: "make
   * jumping go higher". Both went up 1.4 times (from 7.2 and 22), so the peak
   * is 1.4 times as high (1.65 from 1.18) and the air time is the same 0.65 s:
   * the spacing of everything on the path still fits.
   */
  jumpSpeed: 10.08,
  gravity: 30.8,
  /** Swiping down in the air drops you at least this fast. */
  fastFall: 9,
  slideSeconds: 0.6,
  /**
   * Speed, units a second, from the distance run (speedAt). It starts at
   * `start`, gains up to `rise.gain` more over the first stretch of the run
   * (most of it by `rise.over` × 2 units, about 45 seconds), and then keeps
   * climbing for as long as the run lasts: `climb.gain` more each time the
   * distance past the start grows by e times `climb.over`. There's no top
   * speed. The climb is slow enough that even a flawless six-hour run stays
   * under the server's points-a-second limit (shared/games.ts, checked by
   * the tests).
   */
  speed: { start: 12.5, rise: { gain: 11, over: 450 }, climb: { gain: 5, over: 800 } },
  /** Strides a second, at most: past this the legs would blur, so a stride gets longer instead. */
  cadence: 15,
  /** A step of the run moves at most this far, so nothing is passed between steps at any speed. */
  stepUnits: 0.5,
  /** The first segment's run-up with nothing on it. */
  runUp: 36,
  /** The clear stretch after each corner: this many seconds at the speed there, plus this much. */
  afterCornerSeconds: 0.75,
  afterCornerExtra: 3,
  /**
   * Between corners: the first stretch's length, then a gap drawn from three
   * kinds, in seconds' run at the speed there. Short gaps come in runs of
   * two (three after `longerRunsFrom` units), a corner straight after a
   * corner, with nothing between but the zone; long ones are a breather.
   * However fast the run, a short gap is never less than the clear stretch
   * after a corner plus the next corner's whole zone (see `turnRoom`).
   */
  segment: {
    first: 84,
    gaps: {
      short: { weight: 0.26, seconds: [1.9, 2.6] },
      medium: { weight: 0.5, seconds: [3.2, 4.8] },
      long: { weight: 0.24, seconds: [6.5, 9.5] },
    },
    /** At most this many short gaps in a row, then this many from `longerRunsFrom` units run. */
    shortRun: 2,
    longerRun: 3,
    longerRunsFrom: 2500,
    /** No short gap until this many corners in. */
    shortFrom: 2,
  },
  /**
   * Splits, where the path goes more than one way: the first segment that
   * may end in one, and how many junctions are a T (left or right), a
   * three-way (left, straight on or right) and a side fork (straight on, or
   * off to one side). The rest are corners. Two splits never come in a row.
   */
  fork: { from: 2, tee: 0.16, threeWay: 0.1, sideFork: 0.14 },
  /**
   * Chains: rows hard on each other's heels. None before `from` units run
   * (by then you've met every kind of row on its own), then more and longer
   * up to `full`: at most `most` rows after the first. Between links, this
   * many seconds' run at the speed there (plus `extra`) to land and slide,
   * change lanes and jump, or slide and change lanes.
   */
  chains: { from: 700, full: 2600, most: 3, seconds: { slide: 0.75, jump: 0.55, dodge: 0.6 }, extra: 1.5 },
  /** Rows of obstacles: at least this many seconds apart at the speed there, plus this much. */
  rowSeconds: 1.1,
  rowExtra: 4,
  /** Up to this many more seconds between rows, at random. */
  rowSpread: 0.5,
  /**
   * The turn zone, marked on the path before each corner: speed × this +
   * turnExtra long. A sideways swipe in it is the turn, not a lane change.
   */
  turnSeconds: 0.9,
  turnExtra: 3,
  /**
   * A turn swiped this many seconds past the corner is still made, with a
   * stumble. Never further than the corner's own paving reaches.
   */
  lateSeconds: 0.14,
  lateRoom: 0.45,
  /** No rows in the last speed × this + this many units before a corner. */
  cornerClearSeconds: 1.4,
  cornerClearExtra: 6,
  obstacles: {
    gap: { length: 2.4, /** A foot this far over the edge still lands. */ forgive: 0.3 },
    /**
     * A pit. Across the whole path it's short, to jump. In one or two lanes
     * it's speed × laneSeconds + laneExtra long, further than a jump carries
     * you, so you change lanes.
     */
    pit: { length: 2.4, laneSeconds: 0.7, laneExtra: 1, forgive: 0.3, /** How far down you drop. */ depth: 1.3 },
    branch: { length: 0.4, bottom: 1.0, top: 1.35 },
    wall: { length: 1.0, height: 1.8 },
    fence: { length: 0.25, height: 0.55 },
  },
  coins: { spacing: 1.6, points: 5, min: 5, max: 8, /** A coin this close (along, up) is picked up. */ reach: 0.7, lift: 0.6 },
  chasers: {
    /** Units behind you: close on your heels, and far back out of sight. */
    close: 2.0,
    far: 14,
    /** Units a second they gain or drop back. */
    closeIn: 9,
    dropBack: 3,
    /** Seconds they stay on your heels at the start, and after a stumble. A second stumble in that time and they catch you. */
    intro: 3,
    recover: 7,
    /** Seconds from a crash to the group hug. */
    catchSeconds: 1.1,
  },
  /** Points: one a unit run, and coins' points for each coin. */
  pointsPerUnit: 1,
  /** The worlds the run passes through, in turn, this many units each: the Garden, the Forest, the Farm, then round again. */
  worlds: { span: 900, order: ["garden", "forest", "farm"] as const },
  /** Day until here, the sunset by duskAt, and night from nightAt (units run). */
  sky: { dayUntil: 1500, duskAt: 2500, nightAt: 3500 },
  /** Units of the run drawn ahead of you: at least `least`, and `seconds`' run at your speed. */
  drawAhead: { least: 64, seconds: 2.5 },
  /**
   * The camera's heading: how fast it eases round after you (a quarter turn
   * is nine tenths done in about 0.3 seconds), and how far it looks into a
   * corner as you run up to it, in quarter turns.
   */
  camera: { swing: 7, peek: 0.18 },
  /** How fast a corner's sideways step (you turn about the corner's middle, in your lane) is smoothed out. */
  slipEase: 12,
  /** Units a stride takes, for the running frames. */
  stride: 1.7,
} as const;

export type ChaseLane = (typeof CHASE.lanes)[number];

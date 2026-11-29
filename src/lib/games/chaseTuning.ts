// Garden Dash's numbers, in one place. Lengths are World units (a person is
// about 1.6 tall), times are seconds. The track generator, the autopilot and
// the tests all read these, so a change here can't make a track the rules
// can't pass without a test saying so.

export const CHASE = {
  /** The path's three lanes, left to right, and how far apart they are. */
  lanes: [-1, 0, 1] as const,
  laneWidth: 1.3,
  /** Lanes a second a lane change moves (about a seventh of a second a lane). */
  laneSpeed: 7,
  /** How close to a lane's middle you count as in it: past half, a change in progress is in both. */
  occupy: 0.55,
  /** Half the runner's length along the path, for hits. */
  half: 0.3,
  standHeight: 1.5,
  slideHeight: 0.6,
  /** A jump: up at this speed, under this gravity. Air time is 2 × jump ÷ gravity. */
  jumpSpeed: 7.2,
  gravity: 22,
  /** Swiping down in the air drops you at least this fast. */
  fastFall: 9,
  slideSeconds: 0.6,
  /** Speed, units a second: from the start, rising with the distance run, to the top. */
  speed: { start: 8, top: 20, /** Distance over which most of the rise happens. */ rise: 1800 },
  /** The first segment's run-up with nothing on it, and the clear stretch after each corner. */
  runUp: 34,
  afterCorner: 10,
  /** Segment lengths between corners. */
  segment: { first: 120, min: 70, max: 150 },
  /** Rows of obstacles: at least this many seconds apart at the speed there, plus this much. */
  rowSeconds: 1.1,
  rowExtra: 4,
  /** Up to this many more seconds between rows, at random. */
  rowSpread: 0.5,
  /** Seconds before a corner it may be turned: the turn window is speed × this + turnExtra. */
  turnSeconds: 0.9,
  turnExtra: 3,
  /** No rows in the last speed × this + this many units before a corner. */
  cornerClearSeconds: 1.4,
  cornerClearExtra: 6,
  obstacles: {
    gap: { length: 2.4, /** A foot this far over the edge still lands. */ forgive: 0.3 },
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
  /** Day until here, the sunset by duskAt, and night from nightAt (units run). */
  sky: { dayUntil: 1500, duskAt: 2500, nightAt: 3500 },
  /** Units of the run drawn ahead of you. */
  drawAhead: 70,
  /** Units a stride takes, for the running frames. */
  stride: 1.7,
} as const;

export type ChaseLane = (typeof CHASE.lanes)[number];

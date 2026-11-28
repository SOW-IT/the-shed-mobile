// Hop's numbers. Board units are the board's own pixels (its width is
// always GAME_VIEWS.hop.size), with altitude going up.
const GRAVITY = 1800;
const JUMP_SPEED = 880;
/** A spring sends you this many times as high as a normal bounce. */
const SPRING_HEIGHT = 2.2;

export const HOP = {
  /** Board units of climb per point of score. */
  unitsPerPoint: 2,
  gravity: GRAVITY,
  jumpSpeed: JUMP_SPEED,
  springHeight: SPRING_HEIGHT,
  /**
   * A height multiplier, not a speed one: with the same gravity, the launch
   * speed that rises SPRING_HEIGHT times as high is sqrt(SPRING_HEIGHT) times
   * the normal one.
   */
  springSpeed: JUMP_SPEED * Math.sqrt(SPRING_HEIGHT),
  /**
   * Steering: full speed the frame you press, the same the frame you turn
   * round, and almost a dead stop when let go (two frames at 60 fps, about
   * 5 units).
   */
  maxSpeed: 360,
  glide: 12_000,
  /**
   * The route is still laid as if steering took a moment to get going and to
   * turn round, as it did in launch Hop. Steering is instant now, so every
   * jump has that much reach to spare.
   */
  routeSteer: { accel: 2800, reverse: 5200 },
  /** Everyone's collision box, whichever character is drawn. */
  box: { width: 40, height: 50 },
  platform: { width: 64, height: 14 },
  spring: { width: 22, height: 12 },
  item: { size: 28 },
  propeller: { seconds: 2.5, speed: 640 },
  jetpack: { seconds: 3.5, speed: 1150 },
  /** The last part of a flight, when the lift fades to a normal jump's speed. */
  boostFade: { seconds: 0.4, endSpeed: JUMP_SPEED * 0.6 },
  /** A route's next platform sits at least this far below the top of the jump that reaches it. */
  landingMargin: 26,
  /** And at least this far inside the sideways distance the jump can steer. */
  reachMargin: 14,
  /** The camera keeps you at most this share of the board above its bottom. */
  cameraShare: 0.45,
  /** Generated this far above the top of the board; dropped this far below its bottom. */
  ahead: 320,
  behind: 220,
  /** Falling off: how long the tumble lasts, and how far the camera follows you down. */
  dyingSeconds: 0.45,
  dyingPan: 70,
  /** How long landing squash, breaks and pickups take to play out. */
  landSeconds: 0.18,
  effectSeconds: 0.9,
  maxEffects: 12,
} as const;

/** Where a boost first turns up, in points. */
export const HOP_LEVELS = {
  propeller: 150,
  jetpack: 1500,
} as const;

/** The narrowest a platform gets: just wider than you, so it's still a fair landing. */
export const HOP_MIN_WIDTH = 34;

/**
 * How hard the climb is, by points. Between two rows every number follows a
 * smooth curve (no cliff, no kink, and never past either row's value); past
 * the last row it holds.
 *
 * - `width`: how wide route platforms (and breakable decoys) are.
 * - `gapMin`/`gapMax`: how far up the next route platform is.
 * - `side`: how far across it is, as a share of the most the jump can steer:
 *   at least this share, up to all of it.
 * - `speed`/`range`: how fast moving platforms go, and how far either side.
 * - `moving`/`oneBounce`: the share of route platforms that move, or crumble
 *   after one bounce; the rest are plain.
 * - `oneBounceMoving`: of the one-bounce ones, how many slide too.
 * - `breakable`/`breakableMoving`: how often a breakable decoy sits beside
 *   the route, and how often it slides; `oneBounceDecoy` the same for a
 *   one-bounce decoy between two steps.
 * - `spring`: the chance of a spring on a plain platform.
 *
 * The page turns to night at 5,000 and to the aurora at 10,000 (HOP_STAGES).
 */
export const HOP_CURVE = [
  { at: 0, width: 64, gapMin: 50, gapMax: 92, side: 0, speed: 45, range: 36, moving: 0, oneBounce: 0, oneBounceMoving: 0, breakable: 0, breakableMoving: 0, oneBounceDecoy: 0, spring: 0.1 },
  // The opening stays plain: nothing moves, crumbles or breaks before 300.
  { at: 300, width: 64, gapMin: 55, gapMax: 100, side: 0.02, speed: 49, range: 38, moving: 0, oneBounce: 0, oneBounceMoving: 0, breakable: 0, breakableMoving: 0, oneBounceDecoy: 0, spring: 0.095 },
  { at: 1000, width: 64, gapMin: 66, gapMax: 118, side: 0.08, speed: 60, range: 44, moving: 0.16, oneBounce: 0.04, oneBounceMoving: 0, breakable: 0.26, breakableMoving: 0, oneBounceDecoy: 0.05, spring: 0.085 },
  { at: 2500, width: 58, gapMin: 88, gapMax: 148, side: 0.2, speed: 85, range: 54, moving: 0.25, oneBounce: 0.12, oneBounceMoving: 0.12, breakable: 0.38, breakableMoving: 0.16, oneBounceDecoy: 0.1, spring: 0.065 },
  { at: 5000, width: 50, gapMin: 112, gapMax: 172, side: 0.38, speed: 125, range: 66, moving: 0.34, oneBounce: 0.18, oneBounceMoving: 0.32, breakable: 0.5, breakableMoving: 0.36, oneBounceDecoy: 0.15, spring: 0.045 },
  { at: 7500, width: 45, gapMin: 124, gapMax: 180, side: 0.48, speed: 160, range: 74, moving: 0.4, oneBounce: 0.21, oneBounceMoving: 0.42, breakable: 0.55, breakableMoving: 0.45, oneBounceDecoy: 0.17, spring: 0.04 },
  { at: 10_000, width: 41, gapMin: 132, gapMax: 185, side: 0.56, speed: 190, range: 80, moving: 0.45, oneBounce: 0.24, oneBounceMoving: 0.5, breakable: 0.6, breakableMoving: 0.52, oneBounceDecoy: 0.19, spring: 0.035 },
  { at: 15_000, width: 36, gapMin: 140, gapMax: 189, side: 0.66, speed: 240, range: 88, moving: 0.52, oneBounce: 0.28, oneBounceMoving: 0.58, breakable: 0.65, breakableMoving: 0.6, oneBounceDecoy: 0.2, spring: 0.03 },
  { at: 30_000, width: HOP_MIN_WIDTH, gapMin: 145, gapMax: 189, side: 0.72, speed: 270, range: 94, moving: 0.56, oneBounce: 0.3, oneBounceMoving: 0.62, breakable: 0.66, breakableMoving: 0.65, oneBounceDecoy: 0.2, spring: 0.03 },
] as const;

export const HOP_EXTRAS = {
  /** Gaps inside a boost's landing corridor, where every jump can reach anywhere. */
  corridorGap: [60, 135],
  propellerChance: 0.03,
  jetpackChance: 0.012,
  /** Route platforms come this much either side of the table's width. */
  widthJitter: 0.06,
} as const;

/**
 * The page's wash as you climb, in points. Between two stops the colours
 * blend; past the last the aurora stays.
 */
export const HOP_STAGES = [
  { at: 0, stage: "morning" },
  { at: 1100, stage: "morning" },
  { at: 1700, stage: "clouds" },
  { at: 2500, stage: "clouds" },
  { at: 3200, stage: "dusk" },
  { at: 4100, stage: "dusk" },
  { at: 5000, stage: "night" },
  { at: 8800, stage: "night" },
  { at: 10_000, stage: "aurora" },
] as const;

/** Moving platforms' colour runs from slow to fast over these speeds. */
export const HOP_SPEED_TONES = { slow: 45, fast: 250 } as const;

/** Altitude marks are inked every this many points. */
export const HOP_MARK_EVERY = 500;

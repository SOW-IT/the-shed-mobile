// Garden Crossing's numbers, in one place. Lengths are squares of the grid
// (a square is one hop), times are seconds. The row generator, the solver
// and the tests all read these, so a change here can't make a garden the
// rules can't cross without a test saying so.

export const CROSSING = {
  /** Squares across the board, and the one you start on. */
  cols: 9,
  startCol: 4,
  /** A hop takes this long. One more can wait behind it. */
  hopSeconds: 0.12,
  /** Half your width, for hits. */
  playerHalf: 0.28,
  /** A vehicle's ends are this much softer than they look. */
  inset: 0.1,
  /** Your middle may be this far past a plank's end and still be on it. */
  plankGrace: 0.1,
  /** Standing still this long brings Josh; the warning shows from idleWarn. */
  idleSeconds: 7,
  idleWarn: 4,
  camera: {
    /** Rows kept in view behind you. */
    back: 4,
    /** How quickly it catches up when you hop ahead. */
    ease: 5,
    /** Rows a second it creeps forward on its own: at the start, and by the hardest stretch. */
    creep: { start: 0.22, top: 0.7 },
    /** Rows kept below you when a run ends off the back of the screen. */
    endBack: 1.5,
  },
  /** The row by which everything is as hard as it gets. */
  hardBy: 260,
  /** Rows kept ahead of the camera, and behind it. */
  ahead: 26,
  behind: 5,
  /** Water can start from this row, and the fast lane from this one. */
  waterFrom: 6,
  railFrom: 12,
  /** At the hardest, this share of strips come with no grass before them, up to this many lanes in a row. */
  skipGrass: 0.4,
  maxHazards: 7,
  /** Two lanes side by side go opposite ways unless their speeds differ by this much (squares a second). */
  lanesApart: 1.2,
  /** Vehicles speed up by this share by the hardest stretch. */
  speedUp: 0.45,
  /** The space between vehicles: at least base + speed × perSpeed, plus up to `easy` more at the start and `hard` at the hardest. */
  gap: { base: 1.6, perSpeed: 0.5, easy: 4, hard: 1 },
  planks: { speed: [0.9, 1.6], speedUp: 0.35, gap: [1.2, 2.2] },
  rail: {
    /** The train: this long, this fast, this many seconds apart, with this much warning. */
    length: 10,
    speed: 26,
    speedUp: 8,
    every: [5.5, 8],
    sooner: 2,
    warn: 1.3,
    warnLess: 0.4,
  },
  /** A coin is on about this share of rows, and is worth this many points. */
  coinChance: 0.18,
  coinPoints: 2,
  /** Seconds from the end of a run to its game-over card. */
  endSeconds: { hit: 1.1, train: 1.1, splash: 1.0, swept: 1.0, idle: 2.6, behind: 2.6 },
  /** Josh's visit: riding in, telling you off, and seeing you out. */
  josh: { ride: 1.0, shoo: 0.7 },
} as const;

/** The garden's traffic: how many squares long, and how fast (squares a second) at the start. */
export const VEHICLES = {
  tractor: { length: 3, speed: [1.0, 1.5] },
  excavator: { length: 2, speed: [0.8, 1.2] },
  ute: { length: 2, speed: [1.9, 2.7] },
  cart: { length: 1, speed: [1.4, 2.0] },
  mower: { length: 1, speed: [2.8, 3.8] },
} as const;

export type VehicleKind = keyof typeof VEHICLES;
export const VEHICLE_KINDS = Object.keys(VEHICLES) as VehicleKind[];

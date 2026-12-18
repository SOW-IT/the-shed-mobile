// Crossing's numbers, in one place. Lengths are squares of the grid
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
  /** No new points for this long brings Josh; the warning (and his mower at the edge) shows from idleWarn. */
  idleSeconds: 7,
  idleWarn: 4.5,
  camera: {
    /** Rows kept in view behind you. */
    back: 4,
    /** How quickly it catches up when you hop ahead. */
    ease: 5,
    /** Rows kept below you when a run ends off the back of the screen. */
    endBack: 1.5,
  },
  /** The row by which everything is as hard as it gets: the last row of RAMP. */
  hardBy: 160,
  /** Rows kept ahead of the camera, and behind it. */
  ahead: 26,
  behind: 5,
  /** Water can start from this row, and the fast lane from this one. */
  waterFrom: 6,
  railFrom: 12,
  /** Hazard lanes in a row at most, with no grass between. */
  maxHazards: 8,
  /** Two lanes side by side go opposite ways unless their speeds differ by this much (squares a second). */
  lanesApart: 1.2,
  /** The space between vehicles: at least base + speed × perSpeed, plus RAMP's carGap. */
  gap: { base: 1.6, perSpeed: 0.5 },
  planks: { speed: [0.9, 1.6], gap: [1.2, 2.2] },
  rail: {
    /** The train: this long, this many seconds apart (less RAMP's railSooner). */
    length: 10,
    every: [5.5, 8],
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

/**
 * How hard it gets, row by row: the one place the difficulty curve lives.
 * Each setting runs in a straight line between these rows and stays at the
 * last one after. Gentle for the first 6 rows, a clear step up by row 20,
 * then a steep climb to the hardest at row 160.
 */
export const RAMP_ROWS = [0, 6, 20, 50, 100, 160] as const;
export const RAMP = {
  /** Path lanes in a strip: 1 to 1 + this (at most 5). */
  roadLanes: [1.7, 1.7, 2.9, 3.8, 4.5, 5],
  /** Water lanes in a river: 1 to 1 + this (at most 6). */
  riverLanes: [1.6, 1.6, 3, 4, 5, 6],
  /** Vehicles' speed, times their kind's own. */
  carSpeed: [1, 1, 1.3, 1.5, 1.7, 1.9],
  /** Room between vehicles on top of the least (squares, on average). */
  carGap: [4, 4, 2.4, 1.4, 0.9, 0.5],
  /** How many of the quick vehicles (utes and mowers) turn up: 0 few, 1 many. */
  quick: [0, 0, 0.4, 0.7, 0.9, 1],
  /** Planks' and logs' speed, times their base. */
  plankSpeed: [1, 1, 1.3, 1.5, 1.7, 1.9],
  /** A plank's length on average (squares, 2 to 4). */
  plankLength: [3.5, 3.5, 3, 2.6, 2.3, 2.1],
  /** More water between planks, on top of the base gap's top (squares). */
  plankGap: [0, 0, 0.4, 0.7, 0.9, 1.1],
  /** Lily pads in a row, on average. */
  lilyPads: [4.5, 4.5, 4.2, 3.9, 3.6, 3.4],
  /** Trees, rocks and planters on a grass row away from water: up to this many. */
  props: [2.6, 2.6, 4.2, 5.2, 6, 6.6],
  /** Grass rows before a strip: 1 to 1 + this, less some of the time. */
  grass: [3, 3, 2.2, 1.6, 0.8, 0],
  /** The share of strips that come straight after the last, with no grass. */
  skipGrass: [0, 0, 0.12, 0.22, 0.32, 0.4],
  /** Rows a second the camera creeps forward on its own. */
  creep: [0.22, 0.22, 0.34, 0.46, 0.6, 0.72],
  /** The fast lane: the train's speed (squares a second), seconds of warning, seconds sooner between trains, and the chance of a path beside it. */
  railSpeed: [26, 26, 28, 30, 32, 34],
  railWarn: [1.3, 1.3, 1.2, 1.1, 1, 0.9],
  railSooner: [0, 0, 0.5, 1, 1.5, 2],
  railFlank: [0, 0, 0.1, 0.25, 0.4, 0.5],
} as const;

type Level = { -readonly [K in keyof typeof RAMP]: number };

/** Which stretch of RAMP_ROWS a row is in, and how far along it. */
const rampSpan = (row: number) => {
  const last = RAMP_ROWS.length - 1;
  let i = 0;
  while (i < last - 1 && row > RAMP_ROWS[i + 1]) i++;
  const p = Math.min(1, Math.max(0, (row - RAMP_ROWS[i]) / (RAMP_ROWS[i + 1] - RAMP_ROWS[i])));
  return { i, p };
};

/** Every setting of RAMP at a row. */
export const levelAt = (row: number): Level => {
  const { i, p } = rampSpan(row);
  const level = {} as Level;
  for (const key of Object.keys(RAMP) as (keyof typeof RAMP)[]) level[key] = RAMP[key][i] + (RAMP[key][i + 1] - RAMP[key][i]) * p;
  return level;
};

/** One setting of RAMP at a row: what levelAt(row)[key] is, without working out the rest (the creep is asked every step). */
export const rampAt = (key: keyof typeof RAMP, row: number) => {
  const { i, p } = rampSpan(row);
  return RAMP[key][i] + (RAMP[key][i + 1] - RAMP[key][i]) * p;
};

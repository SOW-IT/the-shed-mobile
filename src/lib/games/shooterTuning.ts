export const SHOOTER_V2 = {
  fromSeconds: 75,
  waveSeconds: 30,
  wavesToHalfway: 12,
  spawnFloor: 0.22,
  fireFloor: 0.75,
  bulletSpeedGrowth: 22,
  enemySpeedGrowth: 22,
  mostBigShare: 0.38,
  patternFrom: { double: 120, ring: 150, wideFan: 240, burst: 360 },
  doubleSpread: [-0.08, 0.08],
  burstSpread: [-0.12, 0, 0.12],
  wideFanSpread: [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6],
  ringBullets: 8,
  ringSpeedShare: 0.72,
  /** Enemies must be visible on screen this long before they can shoot. */
  enemyFireDelay: 0.5,
  coneAngles: [-0.22, 0.22],
  /** How hard a score makes the waves, as seconds of a run: up to `timeAtTenK` at `rampToScore`, then as much again as `timePerLateSpan` for each such span. The guns' scores are apart, in GUN_DROPS. */
  rampFromScore: 1000,
  rampToScore: 10000,
  timeAtTenK: 190,
  timePerLateSpan: 540,
  fastFromScore: 7000,
  mostFastFromScore: 14000,
  fastShare: 0.15,
  mostFastShare: 0.35,
  fastSpeedShare: 1.4,
  fastFireShare: 0.7,
  fastBulletSpeedShare: 1.1,
  /** Enemies take more hits once the diagonal, and then the triple, can be won. */
  tougherFrom: [13000, 20000],
  giantFromScore: 12000,
  giantShare: 0.12,
  giantSpeedShare: 0.35,
  giantFireShare: 1.35,
  giantRingBullets: 12,
} as const;

/** The plane's guns, in the order they're won. */
export const GUNS = ["single", "double", "diagonal", "triple", "spray"] as const;
export type Gun = (typeof GUNS)[number];

/**
 * How each gun after the first is won: from a score, an enemy brings it, and
 * shooting that one down drops it. The last two are brought by mini bosses.
 */
export const GUN_DROPS = {
  double: { from: 3000, kind: "big", hp: 12, points: 300 },
  diagonal: { from: 10000, kind: "big", hp: 32, points: 500 },
  triple: { from: 17500, kind: "gunship", hp: 160, points: 1500 },
  spray: { from: 25000, kind: "tempest", hp: 340, points: 2500 },
} as const;

export const DROPS = {
  /** Where a carrier or a boss stops coming down, and how fast it drifts there. */
  hoverY: 120,
  enterSpeed: 80,
  driftSpeed: 45,
  /** Seconds a carrier stays before it flies off. A boss stays until it's beaten. */
  carrierStays: 14,
  /** A carrier shoots this much less often than others of its kind. */
  carrierFire: 1.6,
  /** Seconds until a carrier that got away, or a missed pickup, comes back. */
  comesBackAfter: 8,
  /** Seconds after a new gun before the next one can come. */
  restAfterGun: 10,
  pickupSpeed: 95,
  pickupRadius: 18,
  /** Other enemies come this much less often while a boss, or a carrier or its pickup, is here. */
  bossCalm: 2.4,
  carrierCalm: 1.6,
} as const;

/** The spray sweeps this far to each side (radians), there and back in this many seconds. */
export const SPRAY = { every: 0.045, reach: 0.42, seconds: 0.9 } as const;

/** Mini bosses: each attack is shown for `tell` seconds before its first bullet. */
export const BOSSES = {
  gunship: { radius: 42, tell: 0.8, rest: 1.5, tiredRest: 1.2, attacks: ["fan", "wall"] },
  tempest: { radius: 50, tell: 0.7, rest: 1.2, tiredRest: 0.7, attacks: ["spiral", "walls", "fan"] },
} as const;

export const BOSS_ATTACKS = {
  /** Aimed fans, one after another. */
  fan: { volleys: 3, every: 0.5, speed: 200 },
  /** A row of bullets from the top edge, with one gap to fly through. */
  wall: { volleys: 1, every: 1, speed: 140 },
  walls: { volleys: 2, every: 1.5, speed: 150 },
  /** Two arms of bullets turning round the boss. */
  spiral: { volleys: 26, every: 0.09, speed: 135 },
} as const;
export const BOSS_FAN = [-0.44, -0.22, 0, 0.22, 0.44] as const;
export const WALL = { spacing: 30, gap: 104, mostShift: 130 } as const;
export const SPIRAL_TURN = 0.31;

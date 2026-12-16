/**
 * A knob that moves `perWorld` a step from `first` until it reaches `limit`.
 * One with a `late` value then keeps going, more slowly (GLIDER_V3.late),
 * closing in on `late`, the most a player can fly, a little more every day
 * and never quite reaching it, so there is no last, hardest day.
 */
type Ramp = { readonly first: number; readonly perWorld: number; readonly limit: number; readonly late?: number };

/** Difficulty steps from Day 1 to Day n (glider.ts, difficulty): the same number every day, with no top. */
export const curveSteps = (world: number) => GLIDER_V3.difficulty.perWorld * (Math.max(1, Math.floor(world)) - 1);

/** How far a knob has gone from its limit towards its late value: 0 until `from` steps, then rising towards 1, `over` steps to go about two thirds of the way. */
export const lateShare = (steps: number, from: number, over: number = GLIDER_V3.late.steps) =>
  1 - Math.exp(-Math.max(0, steps - from) / over);

export const ramp = (setting: Ramp, steps: number): number => {
  const linear = setting.first + setting.perWorld * Math.max(0, steps);
  const value = setting.perWorld < 0 ? Math.max(setting.limit, linear) : Math.min(setting.limit, linear);
  if (setting.late === undefined) return value;
  return value + (setting.late - value) * lateShare(steps, (setting.limit - setting.first) / setting.perWorld);
};

export const GLIDER_V3 = {
  speed: {
    start: 280,
    min: 155,
    max: 1120,
    feverMax: 1360,
    doubleFeverMax: 1600,
    feverStreak: 3,
    doubleFeverStreak: 6,
    feverBoost: 0.12,
    doubleFeverBoost: 0.24,
    feverDragScale: 0.73,
    doubleFeverDragScale: 0.48,
    lightGravity: 560,
    heavyGravity: 2350,
    groundDrag: 0.000055,
    airDrag: 0.00003,
    perfectBoost: 0.12,
    perfectAir: 0.25,
    longFlight: 1.3,
    perfectTime: 0.65,
    flightTime: 0.48,
    cloudTime: 0.35,
    cloudAbovePeaks: 820,
    maxAbovePeaks: 1360,
  },
  /**
   * The same steps every day, with no top: 4.1 at Day 3, 14.2 at Day 8, 30.5
   * at Day 16, 63 at Day 32 and 2 more every day after. Until Dec 2026 it was
   * a log curve (9 at Day 8, 16.5 at Day 16) that stopped at Day 32 (27).
   * Daniel, 16 Dec: Day 32 almost impossible, as hard as this PR's Day 100 had
   * been (63), and after Day 32 "harder at the same rate as before".
   */
  difficulty: { a: 1, perWorld: 63 / 31 },
  hardestWorld: 8,
  /**
   * Once a knob with a `late` value reaches its limit, it closes in on the
   * late value: 1 - e^(-steps since / 40). Steepness reaches its limit on
   * Day 6 and is most of the way on by Day 32; past about Day 100 the hills
   * are at what a bird can fly, and only the day keeps getting shorter.
   */
  late: { steps: 40 },
  /**
   * From tailWorld the day loses time the course doesn't (glider.ts,
   * dayLength), more with every difficulty step, towards lateSeconds:
   * 14.25 s on Day 32 (on a course sized for 15 s), 13.2 s on Day 60, 12.1 s
   * on Day 100. That is what makes Day 32 almost impossible: the hills there
   * are already near what a bird can fly. The world stays as long as Day 32's.
   */
  day: { firstSeconds: 35, floorSeconds: 15, floorWorld: 32, tailWorld: 16, lateSeconds: 10, lateSteps: 200, curve: Math.log(0.25) / Math.log(0.4) },
  pace: { first: 375, perWorld: 34, limit: 530 },
  latePace: { first: 495, perWorld: -7, limit: 340 },
  span: { first: 370, perWorld: -18, limit: 156, late: 135 },
  drop: { first: 165, perWorld: 12.5, limit: 425, late: 520 },
  featureRoom: { first: -180, perWorld: 20, limit: 360, late: 460 },
  longestClimb: { first: 420, perWorld: 12, limit: 740, late: 860 },
  squeeze: { first: 0, perWorld: 0.04, limit: 0.46, late: 0.55 },
  bumpiness: { first: 0.1, perWorld: 0.036, limit: 0.52, late: 0.62 },
  perfectLandingDegrees: { first: 34, perWorld: -2.2, limit: 6, late: 5 },
  steepest: { first: 1.31, perWorld: 0.08, limit: 2.03, late: 2.55 },
  oddShapeLimit: 0.97,
  backToBackShare: { first: 0, perWorld: 0.035, limit: 0.92 },
  landingZone: { first: 1, perWorld: -0.06, limit: 0.2 },
  roughLandingKeep: { first: 0.72, perWorld: -0.02, limit: 0.45, late: 0.4 },
  features: {
    uneven: { firstWorld: 2, chance: { first: 0.08, perWorld: 0.015, limit: 0.18 } },
    double: { firstWorld: 2, chance: { first: 0.06, perWorld: 0.015, limit: 0.18 } },
    plateau: { firstWorld: 3, chance: { first: 0.06, perWorld: -0.004, limit: 0.02 } },
    ramp: { firstWorld: 3, chance: { first: 0.05, perWorld: 0.006, limit: 0.09 } },
    gorge: { firstWorld: 5, chance: { first: 0.06, perWorld: 0.018, limit: 0.22 } },
    wall: { firstWorld: 5, chance: { first: 0.05, perWorld: 0.016, limit: 0.2 } },
    drop: { firstWorld: 6, chance: { first: 0.06, perWorld: 0.018, limit: 0.2 } },
    cliff: { firstWorld: 6, chance: { first: 0.05, perWorld: 0.016, limit: 0.18 } },
    jagged: { firstWorld: 8, chance: { first: 0.04, perWorld: 0.01, limit: 0.12 } },
  },
  deepValley: { first: 1.2, perWorld: 0.025, limit: 1.85 },
  wallHeight: { first: 1.15, perWorld: 0.02, limit: 1.65 },
  jaggedSteps: { first: 2, perWorld: 0.08, limit: 4 },
  jaggedDip: { first: 18, perWorld: 2, limit: 65 },
  doubleDip: { first: 50, perWorld: 2.5, limit: 115 },
  doubleDipShare: { first: 0.3, perWorld: 0.02, limit: 0.65 },
  sharpestBend: 0.052,
  levelSwing: { first: 60, perWorld: 18, limit: 540 },
  levelWavelength: 0.3,
  levelHigh: 0.7,
  levelBelow: 0.35,
  levelSettle: 0.9,
  levelShare: 0.6,
  levelLanding: 30,
} as const satisfies Record<string, unknown>;

import { expect, test } from "vitest";
import { cloudLap, flapSteps, flightSteps, SNOW_BLOWS, snowLaps, SWAY_MS, swaySteps } from "./artLoops";
import { BUTTERFLY_BEAT_MS, BUTTERFLY_LAP_MS, butterflyAt } from "./butterflies";
import { loopAt, type LoopStep } from "./loopSteps";

/** Seconds of the field's clock, over several laps of everything but the slowest cloud. */
const TIMES = Array.from({ length: 400 }, (_, i) => i * 0.37);
/** Where a loop is `t` seconds in, as `Loop.tsx` has it. */
const at = (steps: readonly LoopStep[], ms: number, t: number, begin = 0) => loopAt(steps, ((t * 1000 + begin) % ms) / ms);

// Each formula is the one the field drew with before its small art was loops: these are the speeds people know.
test("plants sway as they did", () => {
  for (const t of TIMES) {
    expect(Math.abs((at(swaySteps("tuft", 0.8), SWAY_MS.tuft, t).turn ?? 0) - Math.sin(t * 1.6 + 0.8) * 7)).toBeLessThan(0.1);
    expect(Math.abs((at(swaySteps("flower", 2.1), SWAY_MS.flower, t).turn ?? 0) - Math.sin(t * 1.3 + 2.1) * 9)).toBeLessThan(0.1);
  }
});

test("snow falls and blows as it did", () => {
  for (const [depth, speed] of [["near", 0.104], ["far", 0.046]] as const) {
    const { down, across } = snowLaps(depth);
    for (const t of TIMES) {
      expect(((t * 1000) % down) / down).toBeCloseTo((t * speed) % 1);
      expect(Math.abs((at(SNOW_BLOWS, across, t).x ?? 0) - Math.sin(t * speed * 8) * 6)).toBeLessThan(0.1);
    }
  }
});

test("clouds drift as they did", () => {
  const [span, start, speed] = [56, 14, 0.25];
  const { ms, begin } = cloudLap({ start, speed }, span);
  for (const t of TIMES) expect((((t * 1000 + begin) % ms) / ms) * span).toBeCloseTo((start + t * speed) % span);
});

test("butterflies fly and beat their wings as they did", () => {
  for (const i of [0, 3]) {
    const path = flightSteps({ x: 3, z: 4 }, i, ({ x, z }) => ({ x, y: z }));
    for (const t of TIMES) {
      const [now, then] = [at(path, BUTTERFLY_LAP_MS, t), butterflyAt(3, 4, i, t)];
      expect(Math.hypot((now.x ?? 0) - then.x, (now.y ?? 0) - then.z)).toBeLessThan(0.01);
      expect(Math.abs((at(flapSteps(i), BUTTERFLY_BEAT_MS, t).wide ?? 0) - (0.25 + 0.75 * Math.abs(Math.sin(t * 13 + i))))).toBeLessThan(0.1);
    }
  }
});

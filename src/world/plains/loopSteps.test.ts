import { expect, test } from "vitest";
import { butterflyAt, BUTTERFLY_BEAT_MS, BUTTERFLY_LAP_MS } from "./butterflies";
import { loopAt, loopSteps } from "./loopSteps";

test("a loop goes straight from step to step and ends where it began", () => {
  const steps = loopSteps(4, (share) => ({ x: share * 8, turn: Math.sin(share * 2 * Math.PI) }));
  expect(steps).toHaveLength(5);
  expect(loopAt(steps, 0)).toMatchObject({ x: 0, wide: 1 });
  expect(loopAt(steps, 0.3).x).toBeCloseTo(2.4);
  expect(loopAt(steps, 0.125).turn).toBeCloseTo(0.5);
  expect(loopAt(steps, 1).x).toBe(8);
});

test("a butterfly is back where it began after a lap, and its wings after a beat", () => {
  for (let i = 0; i < 5; i++) {
    for (const t of [0, 7.3]) {
      const [now, later] = [butterflyAt(3, 4, i, t), butterflyAt(3, 4, i, t + BUTTERFLY_LAP_MS / 1000)];
      expect(later.x).toBeCloseTo(now.x);
      expect(later.y).toBeCloseTo(now.y);
      expect(later.z).toBeCloseTo(now.z);
    }
    expect(Math.abs(Math.sin((BUTTERFLY_BEAT_MS / 1000) * 13 + i))).toBeCloseTo(Math.abs(Math.sin(i)));
  }
});

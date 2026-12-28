// @module-tag simulation
import { describe, expect, test } from "vitest";
import { SCORE_LIMITS } from "../../../shared/games";
import { newHarvest, stepHarvest, type HarvestState } from "./harvest";
import { autoStep, ORDINARY, playOut } from "./harvestBot";

const run = (state: HarvestState, seconds: number, step = stepHarvest) => {
  let s = state;
  for (let left = seconds; left > 1e-9 && !s.over; left -= 1 / 60) s = step(s, Math.min(1 / 60, left));
  return s;
};

describe("how long a run lasts", () => {
  test("an ordinary player's run lasts about 3 to 8 minutes", () => {
    const minutes = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => playOut(newHarvest(seed * 7919), { ...ORDINARY, seed: seed * 104729 }).time / 60).sort((a, b) => a - b);
    expect(minutes[0]).toBeGreaterThan(2.5);
    expect(minutes[3]).toBeGreaterThan(3);
    expect(minutes[4]).toBeLessThan(8);
    expect(minutes[7]).toBeLessThan(12);
  }, 60_000);

  test("a run that plays itself well stays under the per-second limit, and so does a careless one", () => {
    const limit = SCORE_LIMITS[2].harvest.perSecond;
    const good = run(newHarvest(77), 240, autoStep(1e9));
    expect(good.score).toBeGreaterThan(0);
    expect(good.score).toBeLessThanOrEqual(100 + limit * good.time);
    const careless = run(newHarvest(78), 900, autoStep(0));
    expect(careless.over).toBe(true);
    expect(careless.score).toBeLessThanOrEqual(100 + limit * careless.time);
  }, 60_000);
});

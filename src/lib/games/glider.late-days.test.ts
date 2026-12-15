// The late days stay flyable. Split out of glider.runs.test.ts so CI's test shards can run it alongside the rest.
import { describe, expect, test } from "vitest";
import { hold, newGlider, stepGlider } from "./glider";
import { FRAME, careful, finishWorld, good, perfectRun } from "./gliderTestPilots";

const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);

/** How many days in a row, of `days`, a pilot clears from the start of `world`, carrying its speed across days. */
const daysCleared = (world: number, seed: number, days: number) => {
  const pilot = careful();
  let state = newGlider(seed, 2, world);
  while (!state.over && state.world < world + days) state = stepGlider(hold(state, pilot(state)), FRAME);
  return state.world - world;
};

describe("no top: the late days stay flyable", () => {
  // The practised pilots (the ones that finish worlds 1 to 30) finish every
  // seed, and a good run, with the odd late move, finishes most.
  test.each([40, 60, 100])("day %i can be finished on every seed", (world) => {
    for (const seed of SEEDS) {
      const used = perfectRun(world, seed);
      expect(used, `day ${world}, seed ${seed}`).not.toBeNull();
      expect(used ?? 1).toBeLessThan(1);
    }
    const finished = SEEDS.filter((seed) => finishWorld(world, seed, good(seed)) !== null).length;
    expect(finished, `day ${world}`).toBeGreaterThanOrEqual(6);
  }, 120_000);

  // A real run has to clear the days one after another, so a run from each
  // of these days goes on for six more.
  test.each([40, 60, 100])("a careful run from day %i clears the next six days on every seed", (world) => {
    for (const seed of SEEDS) expect(daysCleared(world, seed, 6), `day ${world}, seed ${seed}`).toBe(6);
  }, 240_000);
});

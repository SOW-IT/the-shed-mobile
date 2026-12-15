// The late days stay flyable. Split out of glider.runs.test.ts so CI's test shards can run it alongside the rest
// (glider.late-run.test.ts has the run that carries on from day 100).
import { describe, expect, test } from "vitest";
import { perfectRun } from "./gliderTestPilots";

describe("no top: the late days stay flyable", () => {
  // The practised pilots that finish worlds 1 to 30 finish every seed tried.
  test.each([40, 60, 100])("day %i can be finished on seeds 1 to 10", (world) => {
    for (let seed = 1; seed <= 10; seed++) {
      const used = perfectRun(world, seed);
      expect(used, `day ${world}, seed ${seed}`).not.toBeNull();
      expect(used ?? 1).toBeLessThan(1);
    }
  }, 120_000);
});

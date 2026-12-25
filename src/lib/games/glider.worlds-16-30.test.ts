// @module-tag simulation
// Worlds 16-30; glider.worlds-1-15.test.ts has the rest. Split out of glider.test.ts so CI's test shards can run it alongside the rest.
import { describe, expect, test } from "vitest";
import { perfectRun } from "./gliderTestPilots";

describe("wide hills first, odd shapes later", () => {
  // One test per world: as one test, all 30 took 172-230 s on CI against a
  // 240 s limit, and timed out now and then.
  test.each(Array.from({ length: 15 }, (_, i) => i + 16))("a perfect run finishes world %i in time", (world) => {
    for (const seed of [1, 2, 3]) {
      const used = perfectRun(world, seed);
      expect(used, `world ${world}, seed ${seed}`).not.toBeNull();
      expect(used!).toBeLessThan(1);
    }
  });
});

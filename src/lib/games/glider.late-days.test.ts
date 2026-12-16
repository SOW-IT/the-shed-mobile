// Daniel, 16 Dec 2026: "make it so day 32 is almost impossible", and after it "harder at the same rate as before".
// A file of its own so CI's test shards can run it alongside the rest.
import { describe, expect, test } from "vitest";
import { autoHold, cameraTarget, earthFloor, GLIDER, groundAt, hold, newGlider, stepGlider, worldRules } from "./glider";
import { FRAME, finishWorld, good, perfectRun } from "./gliderTestPilots";

const goodFinishes = (world: number) => Array.from({ length: 10 }, (_, i) => finishWorld(world, i + 1, good(i + 1))).filter((used) => used !== null).length;

describe("day 32 is almost impossible, and later days get past it", () => {
  test("the practised pilots still finish day 32 on seeds 1 to 10, but the good pilot only rarely", () => {
    for (let seed = 1; seed <= 10; seed++) expect(perfectRun(32, seed), `seed ${seed}`).not.toBeNull();
    const finished = goodFinishes(32);
    expect(finished).toBeGreaterThanOrEqual(1);
    expect(finished).toBeLessThanOrEqual(3);
  }, 120_000);

  // The first day the good pilot finishes no seed of 1 to 10 (it still finishes the odd seed on some later days).
  test("by day 101 the good pilot finishes no seed", () => {
    expect(goodFinishes(101)).toBe(0);
  }, 120_000);
});

describe("very high days still make a valid world", () => {
  test.each([500, 100_000])("day %i: finite, flyable-shaped ground, and a run that steps and frames without breaking", (world) => {
    const rules = worldRules(world);
    for (const value of Object.values(rules)) expect(Number.isFinite(value)).toBe(true);
    expect(rules.day).toBeGreaterThan(0);
    expect(rules.length).toBeGreaterThan(0);
    for (let seed = 1; seed <= 3; seed++) {
      let state = newGlider(seed, 2, world);
      const hills = state.hills;
      for (let i = 1; i < hills.length; i++) {
        expect(hills[i].x).toBeGreaterThanOrEqual(hills[i - 1].x);
        expect(Number.isFinite(hills[i].y)).toBe(true);
      }
      for (let x = hills[0].x; x < hills[hills.length - 1].x; x += 25) expect(Math.abs(groundAt(hills, x).slope)).toBeLessThanOrEqual(GLIDER.maxSlope + 1e-6);
      expect(Number.isFinite(earthFloor(hills))).toBe(true);
      for (let frame = 0; frame < 60 * 20 && !state.over; frame++) state = stepGlider(hold(state, autoHold(state)), FRAME);
      for (const key of ["x", "y", "vx", "vy", "score", "daylight", "peakRef"] as const) expect(Number.isFinite(state[key]), key).toBe(true);
      const camera = cameraTarget(state);
      for (const value of Object.values(camera)) if (typeof value === "number") expect(Number.isFinite(value)).toBe(true);
    }
  }, 120_000);
});

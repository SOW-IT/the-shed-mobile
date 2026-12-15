// Split out of glider.test.ts so CI's test shards can run it alongside the rest.
import { describe, expect, test } from "vitest";
import { FIRST_WORLD, GLIDER, HILL_SHAPES, difficulty, hold, newGlider, stepGlider, shapeChance, worldHills, worldRules, worldShapes } from "./glider";
import { FRAME, SEEDS, reading, good, withMistakes, finishWorld } from "./gliderTestPilots";

describe("wide hills first, odd shapes later", () => {
  test("in the middle worlds a good run, with the odd late move, uses most of the day, and a run with a few real mistakes mostly runs out of daylight", () => {
    const seeds = [1, 2, 3, 4, 5, 6];
    for (const world of [8, 12, 15]) {
      // Ten seeds, not six: on six, one seed's luck decided it (main had 3 of 6 on worlds 12 and 15).
      const used = SEEDS.slice(0, 10)
        .map((seed) => finishWorld(world, seed, good(seed)))
        .filter((share): share is number => share !== null)
        .sort((a, b) => a - b);
      expect(used.length, `world ${world}`).toBeGreaterThanOrEqual(5);
      expect(used[1], `world ${world}`).toBeGreaterThan(0.7);
      const sloppyDone = seeds.filter((seed) => finishWorld(world, seed, withMistakes(good(seed), seed)) !== null).length;
      expect(sloppyDone, `world ${world}`).toBeLessThanOrEqual(2);
    }
    const first = seeds.map((seed) => finishWorld(1, seed, good(seed)));
    expect(first.every((used) => used !== null && used < 0.9)).toBe(true);
  }, 240_000);

  test("day 1 is smooth rolling waves; mountain shapes unlock progressively from day 2 to day 8 and stay clearable", () => {
    expect(HILL_SHAPES).toEqual(["uneven", "double", "plateau", "ramp", "gorge", "wall", "drop", "cliff", "jagged"]);
    for (const seed of SEEDS) expect(worldShapes(seed, 1, 0)).toEqual([]);
    for (const shape of HILL_SHAPES) {
      expect(shapeChance(shape, FIRST_WORLD[shape] - 1)).toBe(0);
      expect(shapeChance(shape, FIRST_WORLD[shape])).toBeGreaterThan(0);
    }
    const share = (shape: (typeof HILL_SHAPES)[number], world: number) => {
      let length = 0;
      let shaped = 0;
      for (const seed of SEEDS) {
        length += worldHills(seed, world, 0).at(-1)!.x;
        for (const stretch of worldShapes(seed, world, 0)) if (stretch.shape === shape) shaped += stretch.to - stretch.from;
      }
      return shaped / length;
    };
    for (const shape of HILL_SHAPES) {
      expect(share(shape, FIRST_WORLD[shape] - 1)).toBe(0);
      expect(share(shape, FIRST_WORLD[shape])).toBeGreaterThan(0);
    }
    const over: Record<string, number> = {};
    const met: Record<string, number> = {};
    for (const seed of SEEDS.slice(0, 3)) {
      for (const world of [3, 6, 9, 12]) {
        const pilot = reading();
        const stretches = worldShapes(seed, world, 0);
        let state = newGlider(seed, 2, world);
        let next = 0;
        while (!state.over && state.world === world) {
          const before = state;
          state = stepGlider(hold(state, pilot(state)), FRAME);
          while (next < stretches.length && before.x < stretches[next].to && state.x >= stretches[next].to) {
            const { shape } = stretches[next];
            met[shape] = (met[shape] ?? 0) + 1;
            if (Math.hypot(state.vx, state.vy) > 2 * GLIDER.minSpeed) over[shape] = (over[shape] ?? 0) + 1;
            next++;
          }
        }
      }
    }
    for (const shape of HILL_SHAPES) {
      expect(met[shape]).toBeGreaterThan(0);
      expect((over[shape] ?? 0) / met[shape], shape).toBeGreaterThanOrEqual(0.5);
    }
  }, 120_000);
});

describe("no top: the mountains keep getting harder, and stay flyable", () => {
  test("every day to day 100 is harder than the one before", () => {
    for (let world = 1; world < 100; world++) {
      const today = worldRules(world);
      const next = worldRules(world + 1);
      expect(difficulty(world + 1), `day ${world + 1}`).toBeGreaterThan(difficulty(world));
      expect(next.steepest, `day ${world + 1}`).toBeGreaterThanOrEqual(today.steepest);
      expect(next.drop, `day ${world + 1}`).toBeGreaterThan(today.drop);
      expect(next.span, `day ${world + 1}`).toBeLessThan(today.span);
      expect(next.day, `day ${world + 1}`).toBeLessThanOrEqual(today.day);
      if (world >= 32) {
        expect(next.steepest, `day ${world + 1}`).toBeGreaterThan(today.steepest);
        expect(next.day, `day ${world + 1}`).toBeLessThan(today.day);
      }
    }
  });

  // Days 40 to 100, and runs from them, are checked in glider.late-days.test.ts.
});

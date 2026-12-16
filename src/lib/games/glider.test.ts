import { describe, expect, test } from "vitest";
import { CURRENT_GAME_VERSION, SCORE_LIMITS, scoreProblem } from "../../../shared/games";
import { GLIDER_V3 } from "./gliderTuning";
import {
  autoHold,
  blend,
  cameraTarget,
  cloudAltitude,
  colourAt,
  dayProgress,
  dayLength,
  difficulty,
  FIRST_WORLD,
  flagWithin,
  FLOOR_DAY,
  GLIDER,
  GLIDER_PREVIEWS,
  gliderScore,
  groundAt,
  HARDEST_WORLD,
  harshness,
  highestFlight,
  hold,
  isGliderPreview,
  islandPalette,
  land,
  leavesGround,
  localPeak,
  lowestGround,
  maxFlightAltitude,
  maxGliderScore,
  maxWorldScore,
  parallaxShift,
  terrainLod,
  worldAtX,
  WIDEST_BOARD,
  newGlider,
  previewGlider,
  resize,
  stepGlider,
  viewSize,
  VIEW,
  worldBonus,
  levelSwing,
  worldHills,
  worldLength,
  worldProgress,
  worldShapes,
  worldRules,
  type GliderState,
  type HillPoint,
} from "./glider";
import { FRAME, type Pilot, fly, never, SEEDS, practised, reading, careful } from "./gliderTestPilots";

/** One valley between two hilltops, for the physics tests. */
const VALLEY: HillPoint[] = [
  { x: 0, y: 300 },
  { x: 400, y: 60 },
  { x: 700, y: 300 },
  { x: 1100, y: 60 },
];
const onValley = (overrides: Partial<GliderState>): GliderState => ({
  ...newGlider(1, 2),
  hills: VALLEY,
  worldEnd: 1e9,
  ...overrides,
});

describe("Swoop's hills", () => {
  test("are the same for the same seed and world, and differ for another", () => {
    expect(worldHills(7, 1, 0)).toEqual(worldHills(7, 1, 0));
    expect(worldHills(8, 1, 0)).not.toEqual(worldHills(7, 1, 0));
    expect(worldHills(7, 2, 0)).not.toEqual(worldHills(7, 1, 0));
  });

  test("start and end on a hilltop of the same height, so worlds join without a seam", () => {
    for (const world of [1, 2, 5, 12]) {
      const hills = worldHills(3, world, 5000);
      expect(hills[0]).toEqual({ x: 5000, y: GLIDER.peak });
      expect(hills.at(-1)?.y).toBe(GLIDER.peak);
      expect(hills.at(-1)!.x - 5000).toBeGreaterThanOrEqual(worldRules(world).length);
    }
  });

  test("go hilltop, valley, hilltop, with flat tops and floors, inside the world's floor and ceiling raised or lowered by its swing", () => {
    for (const world of [1, 3, 6, 12, 30]) {
      const hills = worldHills(11, world, 0);
      hills.forEach((point, i) => {
        const room = levelSwing(world) + 40 * world;
        expect(point.y).toBeGreaterThanOrEqual(GLIDER.floor - room);
        expect(point.y).toBeLessThanOrEqual(GLIDER.ceiling + room);
        if (i === 0) return;
        expect(point.x).toBeGreaterThan(hills[i - 1].x);
        if (i === hills.length - 1) return;
        const before = Math.sign(point.y - hills[i - 1].y);
        const after = Math.sign(hills[i + 1].y - point.y);
        expect(before !== 0 && before === after).toBe(false);
      });
    }
  });

  test("are smooth: no jumps, no corners, and never steeper than the limit", () => {
    for (const world of [1, 4, 9, 20, 30]) {
      const hills = worldHills(5, world, 0);
      const end = hills.at(-1)!.x;
      let previous = groundAt(hills, 0);
      for (let x = 1; x <= end; x += 1) {
        const ground = groundAt(hills, x);
        expect(Math.abs(ground.y - previous.y)).toBeLessThan(GLIDER.maxSlope + 0.01);
        expect(Math.abs(ground.slope - previous.slope)).toBeLessThan(0.08);
        expect(Math.abs(ground.slope)).toBeLessThanOrEqual(GLIDER.maxSlope + 1e-9);
        previous = ground;
      }
    }
  });

  test("give a slope and a bend that match the height", () => {
    const hills = worldHills(2, 3, 0);
    for (const x of [37, 410, 1234, 2500]) {
      const e = 0.01;
      const at = groundAt(hills, x);
      const before = groundAt(hills, x - e);
      const after = groundAt(hills, x + e);
      expect(at.slope).toBeCloseTo((after.y - before.y) / (2 * e), 4);
      expect(at.curve).toBeCloseTo((after.slope - before.slope) / (2 * e), 4);
    }
  });

  test("are flat beyond either end, and no hills at all is flat ground", () => {
    expect(groundAt(VALLEY, -50)).toEqual({ y: 300, slope: 0, curve: 0 });
    expect(groundAt(VALLEY, 5000)).toEqual({ y: 60, slope: 0, curve: 0 });
    expect(groundAt([], 10)).toEqual({ y: 0, slope: 0, curve: 0 });
    expect(groundAt([{ x: 0, y: 9 }], 10)).toEqual({ y: 9, slope: 0, curve: 0 });
  });

  test("know the lowest ground in a stretch", () => {
    expect(lowestGround(VALLEY, 100, 600)).toBe(60);
    expect(lowestGround(VALLEY, 500, 650)).toBeCloseTo(groundAt(VALLEY, 500).y, 6);
  });
});

describe("each world is harder than the last", () => {
  test("difficulty rises the same every day with no top: Day 32 as hard as the first cut's Day 100, and no slower after", () => {
    const steps = (pick: (world: number) => number, from: number, to: number) =>
      Array.from({ length: to - from }, (_, i) => pick(from + i + 1) - pick(from + i));
    const diffs = steps(difficulty, 1, 200);
    expect(diffs.every((d) => d > 0)).toBe(true);
    // Daniel, 16 Dec 2026: Day 32 almost impossible (as hard as this PR's Day 100 had been, 63 steps), and
    // after Day 32 "harder at the same rate as before": the same steps every day, before and after.
    for (const d of diffs) expect(d).toBeCloseTo(diffs[0], 9);
    const at = (world: number) => difficulty(world) - difficulty(1);
    expect(at(32)).toBeCloseTo(63, 6);
    // Days 1 to 3 stay gentle; days 8 and 16 step up from this PR's earlier 11.3 and 20.7.
    expect(at(3)).toBeLessThan(4.2);
    expect(at(8)).toBeGreaterThan(11.3 + 2);
    expect(at(16)).toBeGreaterThan(20.7 + 5);
    expect(at(100) - at(32)).toBeCloseTo(68 * diffs[0], 6);
    // What that does on days 8 and 16 against the first cut: a tighter landing window, narrower valleys, deeper drops.
    expect(worldRules(8).tolerance).toBeLessThan((10 * Math.PI) / 180);
    expect(worldRules(8).span).toBeLessThan(180);
    expect(worldRules(16).drop).toBeGreaterThan(415);
    // And no dip after them: day 9 and day 17 are no easier.
    for (const world of [8, 16]) expect(at(world + 1)).toBeGreaterThan(at(world));
    expect(harshness(1)).toBe(0);
    expect(harshness(HARDEST_WORLD)).toBeCloseTo(1, 6);
    // Exactly 3 on the old log curve; a straight line makes Day 32 31/7 of Day 8.
    expect(harshness(32)).toBeCloseTo(31 / 7, 6);
    expect(levelSwing(8)).toBeGreaterThan(levelSwing(1));
    // The level swing has no late value: it tops out at its limit around day 14.
    expect(levelSwing(16)).toBeGreaterThan(levelSwing(8));
    expect(levelSwing(32)).toBe(GLIDER_V3.levelSwing.limit);
    for (const pick of [
      (w: number) => worldRules(w).span,
      (w: number) => worldRules(w).drop,
      (w: number) => worldRules(w).steepest,
      (w: number) => worldRules(w).tolerance,
      (w: number) => worldRules(w).squeeze,
      (w: number) => worldRules(w).bumpiness,
      (w: number) => worldRules(w).roughKeep,
    ]) {
      const all = steps(pick, 1, 100);
      expect(all[0]).not.toBe(0);
      expect(all.every((step) => Math.sign(step) === Math.sign(all[0]) || step === 0)).toBe(true);
      // No top: past day 32 every knob moves every day, the same way it always has.
      expect(all.slice(31).every((step) => Math.sign(step) === Math.sign(all[0]))).toBe(true);
    }
    // ...but only towards what a bird can fly: never past the late limits.
    for (const world of [100, 1000, 100_000]) {
      const rules = worldRules(world);
      expect(rules.steepest).toBeLessThanOrEqual(GLIDER.maxSlope);
      // At the steps a high day has, a knob can land on its late value exactly.
      expect(rules.span).toBeGreaterThanOrEqual(GLIDER_V3.span.late);
      expect(rules.drop).toBeLessThanOrEqual(GLIDER_V3.drop.late);
      expect(rules.tolerance).toBeGreaterThanOrEqual((GLIDER_V3.perfectLandingDegrees.late * Math.PI) / 180 - 1e-12);
      expect(rules.day).toBeGreaterThanOrEqual(GLIDER_V3.day.lateSeconds);
    }
    // Daniel, 16 Dec 2026: steeper late hills than this PR's first cut (late limit 2.45), which gave these.
    for (const [world, before] of [[32, 2.2], [60, 2.27], [100, 2.32], [200, 2.37]]) {
      expect(worldRules(world).steepest).toBeGreaterThan(before + 0.02);
    }
    // Day 5 is about at the old limit (2.03), and from there it climbs slowly on towards the late one.
    expect(worldRules(5).steepest).toBeLessThan(GLIDER_V3.steepest.limit);
    expect(worldRules(6).steepest).toBeGreaterThan(GLIDER_V3.steepest.limit);
    expect(worldRules(HARDEST_WORLD).steepest).toBeLessThan(GLIDER_V3.steepest.limit + 0.1);
    expect(worldRules(32).steepest).toBeGreaterThan(worldRules(16).steepest);
    expect(worldRules(1).oddity).toBe(0);
    for (let world = 1; world < 40; world++) expect(worldRules(world + 1).oddity).toBeGreaterThanOrEqual(worldRules(world).oddity);
    expect(worldRules(8).oddity).toBeGreaterThan(0.7);
    expect(worldRules(32).oddity).toBeGreaterThan(0.9);
    expect(worldRules(32).oddity).toBeLessThanOrEqual(0.97);
    for (let world = 1; world < 300; world++) expect(worldRules(world).length / worldRules(world).day).toBeLessThan(GLIDER.maxSpeed);
    expect(worldRules(0)).toEqual(worldRules(1));
  });

  test("the day starts at 35 s, hits 20 s at day 8 and 16.8 s at day 16, then shortens faster than the course, towards 10 s", () => {
    const days = Array.from({ length: 200 }, (_, i) => dayLength(i + 1));
    expect(days[0]).toBe(35);
    expect(FLOOR_DAY).toBe(15);
    expect(days[7]).toBe(20);
    // From day 16 the day loses time the course doesn't: Day 32 is 14.25 s on a course sized for 15 s.
    expect(days[31]).toBeCloseTo(14.25, 2);
    expect(days[23]).toBeLessThan(15.5);
    expect(days[39]).toBeLessThan(days[31]);
    expect(days[59]).toBeLessThan(days[39]);
    expect(days[99]).toBeLessThan(days[59]);
    expect(days[199]).toBeLessThan(days[99]);
    expect(Math.min(...days)).toBeGreaterThan(GLIDER_V3.day.lateSeconds);
    expect(GLIDER_V3.day.lateSeconds).toBe(10);
    expect(days[99]).toBeCloseTo(12.1, 1);
    expect(dayLength(100_000)).toBeCloseTo(10, 6);
    for (let world = 2; world <= 200; world++) expect(days[world - 1]).toBeLessThanOrEqual(days[world - 2]);
    expect(days[0] - days[1]).toBeGreaterThan(days[9] - days[10]);
    expect(days[1]).toBeCloseTo(29.3, 1);
    expect(days[3]).toBeCloseTo(24.2, 1);
    expect(days[15]).toBeCloseTo(16.8, 1);
    for (let world = 1; world <= 60; world++) expect(worldRules(world).day).toBe(dayLength(world));
    // The day shortens past day 32 and the world doesn't, so the pace the bird must keep keeps rising.
    for (const world of [40, 60, 100, 200]) expect(worldLength(world)).toBe(worldLength(32));
    const pace = (world: number) => worldLength(world) / dayLength(world);
    expect(pace(32)).toBeGreaterThan(worldLength(32) / FLOOR_DAY);
    expect(pace(40)).toBeGreaterThan(pace(32));
    expect(pace(100)).toBeGreaterThan(pace(60));
  });

  test("world 1 is gentle and not much longer than before, and worlds get shorter from world 9 as the ground gets harder", () => {
    expect(worldLength(1)).toBeLessThan(1.7 * 8_938);
    for (let world = 9; world < 100; world++) expect(worldLength(world + 1)).toBeLessThanOrEqual(worldLength(world));
    expect(worldLength(30)).toBeLessThan(worldLength(10));
  });
});

describe("landing", () => {
  const tolerance = worldRules(1).tolerance;

  test("along a downslope after a real flight is perfect, and a little faster", () => {
    const slope = -0.8;
    const { speed, landing } = land(500, 500 * slope, slope, false, tolerance, 1);
    expect(landing).toBe("perfect");
    expect(speed).toBeGreaterThan(Math.hypot(500, 400));
  });

  test("a hop that barely left the ground is only smooth", () => {
    expect(land(500, -400, -0.8, false, tolerance, 0.1).landing).toBe("smooth");
  });

  test("onto an upslope is rough and costs speed, more so while heavy", () => {
    const light = land(600, -400, 0.5, false, tolerance, 1);
    const heavy = land(600, -400, 0.5, true, tolerance, 1);
    expect(light.landing).toBe("rough");
    expect(light.speed).toBeLessThan(Math.hypot(600, 400) * 0.6);
    expect(heavy.speed).toBeLessThan(light.speed);
  });

  test("never stops the bird", () => {
    expect(land(200, -900, 1.4, true, tolerance, 1).speed).toBe(GLIDER.minSpeed);
  });
});

describe("taking off", () => {
  const crest = groundAt(VALLEY, 690);

  test("a fast bird leaves a hilltop's curve; a slow one follows it", () => {
    expect(crest.curve).toBeLessThan(0);
    expect(leavesGround(crest, 900, GLIDER.lightGravity)).toBe(true);
    expect(leavesGround(crest, 150, GLIDER.lightGravity)).toBe(false);
  });

  test("holding keeps the bird down at speeds where letting go would fly", () => {
    const speed = Math.sqrt(GLIDER.lightGravity / -crest.curve) * 1.2;
    expect(leavesGround(crest, speed, GLIDER.lightGravity)).toBe(true);
    expect(leavesGround(crest, speed, GLIDER.heavyGravity)).toBe(false);
  });

  test("a valley floor never throws the bird off", () => {
    expect(leavesGround(groundAt(VALLEY, 400), 1500, GLIDER.lightGravity)).toBe(false);
  });
});

describe("momentum", () => {
  const slideFor = (state: GliderState, heavy: boolean, seconds: number) => {
    let current = hold(state, heavy);
    for (let t = 0; t < seconds; t += FRAME) current = stepGlider(current, FRAME);
    return current;
  };

  test("heavy on a downslope speeds up faster than light", () => {
    const start = onValley({ x: 120, y: groundAt(VALLEY, 120).y, speed: 300 });
    expect(slideFor(start, true, 0.3).speed).toBeGreaterThan(slideFor(start, false, 0.3).speed + 100);
  });

  test("heavy on an upslope slows down faster than light", () => {
    const start = onValley({ x: 450, y: groundAt(VALLEY, 450).y, speed: 700 });
    expect(slideFor(start, true, 0.2).speed).toBeLessThan(slideFor(start, false, 0.2).speed - 60);
  });

  test("diving into the valley and letting go at the bottom launches the bird off the next hill", () => {
    let state = hold(onValley({ x: 20, y: groundAt(VALLEY, 20).y, speed: 300 }), true);
    while (state.x < 400) state = stepGlider(state, FRAME);
    state = hold(state, false);
    let highest = 0;
    let launched: GliderState | null = null;
    while (state.x < 1000) {
      state = stepGlider(state, FRAME);
      if (!state.grounded && !launched) launched = state;
      highest = Math.max(highest, state.y);
    }
    expect(launched).not.toBeNull();
    expect(launched!.x).toBeGreaterThan(400);
    expect(launched!.x).toBeLessThan(700);
    expect(launched!.vy).toBeGreaterThan(0);
    // Higher than the hilltop it flew off.
    expect(highest).toBeGreaterThan(400);
    expect(highest - launched!.y).toBeLessThanOrEqual(launched!.vy ** 2 / (2 * GLIDER.lightGravity));
  });

  const OVER = 450;
  const crestSpeeds = (pilot: Pilot, seed: number, count: number) => {
    let state = newGlider(seed, 2);
    const crests = state.hills.filter((_, i) => i % 2 === 0).slice(1, count + 1);
    const speeds: number[] = [];
    while (!state.over && speeds.length < crests.length) {
      const before = state;
      state = stepGlider(hold(state, pilot(state)), FRAME);
      if (before.x < crests[speeds.length].x && state.x >= crests[speeds.length].x) {
        speeds.push(Math.hypot(state.vx, state.vy));
      }
    }
    return speeds;
  };
  test("diving down each slope and letting go in time, as a practised player does, carries the bird over world 1's first two hills on nearly every seed", () => {
    const over = SEEDS.filter((seed) => crestSpeeds(practised, seed, 2).every((speed) => speed > OVER));
    expect(over.length).toBeGreaterThanOrEqual(SEEDS.length - 1);
  });

  test("the same flying carries it over at least four of world 1's first five hills", () => {
    for (const seed of SEEDS) {
      expect(crestSpeeds(practised, seed, 5).filter((speed) => speed > OVER).length).toBeGreaterThanOrEqual(4);
    }
  });

  test("without diving, the bird only waddles over the hills", () => {
    for (const seed of SEEDS) {
      for (const speed of crestSpeeds(never, seed, 5)) expect(speed).toBeLessThan(OVER);
    }
  });

  test("never stalls, and never goes past top speed", () => {
    const { frames } = fly(autoHold, 4);
    for (const frame of frames) {
      expect(frame.vx).toBeGreaterThan(0);
      expect(frame.grounded ? frame.speed : 0).toBeLessThanOrEqual(GLIDER.maxSpeed);
      expect(frame.vx).toBeLessThanOrEqual(GLIDER.maxSpeed);
    }
  });
});

describe("the day", () => {
  test("night falls on a bird that never dives, before it finishes the first world", () => {
    const { state } = fly(never, 1);
    expect(state.over).toBe(true);
    expect(state.ended).toBe("night");
    expect(state.world).toBe(1);
    expect(state.time).toBeCloseTo(worldRules(1).day, 1);
    expect(state.daylight).toBe(0);
    expect(dayProgress(state)).toBe(1);
    expect(worldProgress(state)).toBeLessThan(1);
  });

  test("the sun moves from sunrise toward night", () => {
    const start = newGlider(1);
    expect(dayProgress(start)).toBe(0);
    const later = stepGlider(start, worldRules(1).day / 2);
    expect(dayProgress(later)).toBeCloseTo(0.5, 5);
  });

  test("perfect landings and long flights never pause or rewind daylight progression", () => {
    const { frames } = fly(practised, 2, (state) => state.world > 1);
    const firstWorld = frames.filter((frame) => frame.world === 1);
    expect(firstWorld.some((frame) => frame.perfects > 0)).toBe(true);
    for (let i = 1; i < firstWorld.length; i++) {
      expect(firstWorld[i].regained).toBe(0);
      expect(firstWorld[i].daylight).toBeLessThan(firstWorld[i - 1].daylight);
    }
  });
});

describe("worlds", () => {
  test("simple diving finishes the first world before night falls", () => {
    const { state, frames } = fly(autoHold, 1);
    const done = frames.findIndex((frame) => frame.world === 2);
    expect(done).toBeGreaterThan(0);
    const next = frames[done];
    expect(next.worldStart).toBe(frames[done - 1].worldEnd);
    expect(next.daylight).toBeGreaterThan(worldRules(2).day - FRAME - 1e-9);
    expect(next.daylight).toBeLessThanOrEqual(worldRules(2).day);
    expect(next.regained).toBe(0);
    expect(next.bonus - frames[done - 1].bonus).toBeGreaterThanOrEqual(GLIDER.worldPoints);
    expect(next.popups.some((p) => p.kind === "world" && p.text.startsWith("Day 1 done"))).toBe(true);
    expect(state.ended).toBe("night");
    expect(state.world).toBeGreaterThanOrEqual(2);
  });

  test("reaching the flag counts only before night falls, even inside one frame", () => {
    const start = newGlider(1, 2);
    const atFlag = (daylight: number): GliderState => ({
      ...start,
      x: start.worldEnd - 1,
      y: groundAt(start.hills, start.worldEnd - 1).y,
      speed: 220,
      daylight,
    });
    // One unit at 220 a second takes under 5 ms: a frame is 17.
    const late = stepGlider(atFlag(0.001), FRAME);
    expect(late.over).toBe(true);
    expect(late.ended).toBe("night");
    expect(late.world).toBe(1);
    const inTime = stepGlider(atFlag(0.01), FRAME);
    expect(inTime.over).toBe(false);
    expect(inTime.world).toBe(2);
    expect(inTime.daylight).toBeGreaterThan(worldRules(2).day - FRAME);
  });

  test("a perfect run, timing dives and flights, gets several worlds further in one go", () => {
    const { state } = fly(reading(), 1, (now) => now.world > 4, 400);
    expect(state.world).toBeGreaterThanOrEqual(4);
    expect(state.perfects).toBeGreaterThan(20);
  }, 60_000);

  test("the ground under the bird is always there across a world's edge", () => {
    const { frames } = fly(autoHold, 3);
    expect(frames.some((frame) => frame.world > 1)).toBe(true);
    for (const frame of frames.filter((frame, i) => frame.world > 1 && i % 10 === 0)) {
      expect(frame.hills[0].x).toBeLessThanOrEqual(frame.camera.x);
      expect(frame.hills.at(-1)!.x).toBeGreaterThan(frame.worldEnd);
    }
  });
});

describe("wide hills first, odd shapes later", () => {
  const sloppy = (early: number, late: number): Pilot => {
    const wanted: boolean[] = [];
    return (state) => {
      wanted.push(groundAt(state.hills, state.x).slope < -early && (state.grounded || state.vy < 0));
      return wanted.length > late ? wanted[wanted.length - 1 - late] : true;
    };
  };
  const reached = (pilot: Pilot, seed: number) => fly(pilot, seed, () => false, 600).state.world;
  const crestGap = (world: number) => {
    let length = 0;
    let crests = 0;
    for (const seed of SEEDS) {
      const hills = worldHills(seed, world, 0);
      length += hills.at(-1)!.x;
      crests += 1 + hills.filter((point, i) => i > 0 && i < hills.length - 1 && point.y >= hills[i - 1].y && point.y > hills[i + 1].y).length;
    }
    return length / crests;
  };

  test("the hills narrow quickly to world 5, then keep narrowing slowly", () => {
    // Past world 6 the crest gap is mostly the odd shapes' doing (plateaus,
    // ramps, cliffs), so it is the usual span that keeps narrowing.
    const gaps = [1, 3, 5].map(crestGap);
    gaps.slice(1).forEach((gap, i) => expect(gap).toBeLessThan(gaps[i]));
    expect(gaps[0]).toBeGreaterThan(1.5 * gaps[2]);
    const spans = Array.from({ length: 100 }, (_, i) => worldRules(i + 1).span);
    spans.slice(1).forEach((span, i) => expect(span).toBeLessThan(spans[i]));
    expect(spans[3] - spans[4]).toBeGreaterThan(5 * (spans[20] - spans[21]));
  });

  test("the ground gets harsher from day 1 through day 16, and its settings keep escalating after", () => {
    const harshIndex = (world: number) => {
      let length = 0;
      let shaped = 0;
      let relief = 0;
      let steep = 0;
      let samples = 0;
      let rise = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const hills = worldHills(seed, world, 0);
        length += hills.at(-1)!.x;
        rise += Math.max(...hills.map((point) => point.y)) - Math.min(...hills.map((point) => point.y));
        for (const stretch of worldShapes(seed, world, 0)) shaped += (stretch.to - stretch.from) * (1 + FIRST_WORLD[stretch.shape] / 4);
        for (let i = 1; i < hills.length; i++) relief += Math.abs(hills[i].y - hills[i - 1].y);
        for (let x = 0; x < hills.at(-1)!.x; x += 10) {
          samples++;
          if (Math.abs(groundAt(hills, x).slope) > 1.2) steep++;
        }
      }
      return shaped / length + steep / samples + relief / length + rise / 40 / 500;
    };
    const early = Array.from({ length: 8 }, (_, i) => harshIndex(i + 1));
    const steps = early.slice(1).map((value, i) => value - early[i]);
    const mean = steps.reduce((sum, step) => sum + step, 0) / steps.length;
    expect(mean).toBeGreaterThan(0.15);
    expect(early[7]).toBeGreaterThan(early[0] + 1.5);
    expect(early[3]).toBeGreaterThan(early[0] + 0.45);
    const later = [8, 12, 16].map(harshIndex);
    later.slice(1).forEach((value, i) => expect(value).toBeGreaterThan(later[i]));
    // From about day 16 the hills are near what a bird can fly (ceiling, floor
    // and the late limits), so 40 seeds' index wobbles around day 16's (6.0 to
    // 6.5 to day 100); the knobs themselves keep moving (see "each world is
    // harder than the last").
    expect(harshIndex(60)).toBeGreaterThan(later[2]);
    const range = (world: number) => {
      let total = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const heights = worldHills(seed, world, 0).map((point) => point.y);
        total += Math.max(...heights) - Math.min(...heights);
      }
      return total / 40;
    };
    expect(range(16)).toBeGreaterThan(1.7 * range(1));
    // Past day 16 the ceiling and floor bound how far a day's ground can climb, so the range stops growing there.
    expect(range(16)).toBeGreaterThan(range(8));
  }, 60_000);

  test("diving a little early still gets through world 1 on nearly every seed, diving a little late every time doesn't, and neither gets past world 5", () => {
    const early = SEEDS.map((seed) => reached(sloppy(0.3, 0), seed));
    const late = SEEDS.map((seed) => reached(sloppy(0, 10), seed));
    expect(early.filter((world) => world >= 2).length).toBeGreaterThanOrEqual(SEEDS.length - 2);
    expect(late.filter((world) => world === 1).length).toBeGreaterThanOrEqual(SEEDS.length / 2);
    expect(Math.max(...early, ...late)).toBeLessThanOrEqual(5);
  }, 60_000);
});

describe("Tiny Wings fever, cloud ceiling, and terrain LOD", () => {
  test("3 good swoops trigger Gold Fever, 3 more consecutive Fevers trigger Purple Double Fever, and a rough bump ends it", () => {
    const downX = 120;
    const downGround = groundAt(VALLEY, downX);
    const makePerfectTouchdown = (base: GliderState): GliderState => {
      const speed = 700;
      const len = Math.hypot(1, downGround.slope);
      return stepGlider(
        {
          ...base,
          x: downX,
          y: downGround.y + 1,
          vx: speed / len,
          vy: (speed * downGround.slope) / len - 80,
          grounded: false,
          air: 0.6,
          heavy: true,
        },
        FRAME
      );
    };
    let state = onValley({});
    expect(state.fever).toBe(false);
    expect(state.feverLevel).toBe(0);
    const daylightStart = state.daylight;
    state = makePerfectTouchdown(state);
    expect(state.streak).toBe(1);
    expect(state.feverLevel).toBe(0);
    // Normal swoops do not pause or rewind daylight progression either.
    expect(state.daylight).toBeLessThan(daylightStart);
    state = makePerfectTouchdown(state);
    expect(state.streak).toBe(2);
    expect(state.feverLevel).toBe(0);
    state = makePerfectTouchdown(state);
    expect(state.streak).toBe(3);
    expect(state.fever).toBe(true);
    expect(state.feverLevel).toBe(1);
    expect(state.popups.some((p) => p.kind === "fever" && p.text === "Fever!")).toBe(true);
    // 3 consecutive Fever swoops (4, 5, 6) upgrade into Purple Double Fever.
    const daylightBefore = state.daylight;
    state = makePerfectTouchdown(state);
    expect(state.streak).toBe(4);
    expect(state.feverLevel).toBe(1);
    expect(state.daylight).toBeLessThan(daylightBefore);
    state = makePerfectTouchdown(state);
    expect(state.streak).toBe(5);
    expect(state.feverLevel).toBe(1);
    state = makePerfectTouchdown(state);
    expect(state.streak).toBe(6);
    expect(state.fever).toBe(true);
    expect(state.feverLevel).toBe(2);
    expect(state.popups.some((p) => p.kind === "doubleFever" && p.text === "Double Fever!")).toBe(true);

    // Speed progression: normal < Gold Fever < Purple Double Fever.
    expect(GLIDER.feverMaxSpeed).toBeGreaterThan(GLIDER.maxSpeed);
    expect(GLIDER.doubleFeverMaxSpeed).toBeGreaterThan(GLIDER.feverMaxSpeed);
    const normalRun = onValley({ x: 80, y: groundAt(VALLEY, 80).y, speed: GLIDER.maxSpeed, fever: false, feverLevel: 0, heavy: true });
    const feverRun = onValley({ x: 80, y: groundAt(VALLEY, 80).y, speed: GLIDER.maxSpeed, fever: true, feverLevel: 1, heavy: true });
    const doubleRun = onValley({ x: 80, y: groundAt(VALLEY, 80).y, speed: GLIDER.feverMaxSpeed, fever: true, feverLevel: 2, heavy: true });
    let normalNext = normalRun;
    let feverNext = feverRun;
    let doubleNext = doubleRun;
    for (let i = 0; i < 20; i++) {
      normalNext = stepGlider(normalNext, FRAME);
      feverNext = stepGlider(feverNext, FRAME);
      doubleNext = stepGlider(doubleNext, FRAME);
    }
    expect(normalNext.speed).toBeLessThanOrEqual(GLIDER.maxSpeed);
    expect(feverNext.speed).toBeGreaterThan(GLIDER.maxSpeed);
    expect(feverNext.speed).toBeLessThanOrEqual(GLIDER.feverMaxSpeed);
    expect(doubleNext.speed).toBeGreaterThan(GLIDER.feverMaxSpeed);
    expect(doubleNext.trail.length).toBeGreaterThan(0);

    // Slamming onto an upslope triggers a bump and ends Double Fever.
    const upX = 520;
    const upGround = groundAt(VALLEY, upX);
    const bumped = stepGlider(
      {
        ...doubleNext,
        x: upX,
        y: upGround.y + 1,
        vx: 700,
        vy: -600,
        grounded: false,
        air: 0.6,
        heavy: true,
      },
      FRAME
    );
    expect(bumped.fever).toBe(false);
    expect(bumped.feverLevel).toBe(0);
    expect(bumped.streak).toBe(0);
    expect(bumped.trail).toEqual([]);
  });

  test("cloud arc triggers on strong launches, slows parabola progression without losing horizontal speed, and only applies gradual pickup after Cloudtouch", () => {
    // A normal flight below the clouds keeps cloudPace === 1 and zero cloud exit pickup.
    let normal = onValley({ x: 200, y: 260, vx: 650, vy: 620, grounded: false, heavy: false });
    for (let i = 0; i < 240 && !normal.grounded; i++) {
      normal = stepGlider(normal, FRAME);
      expect(normal.cloudTouched).toBe(false);
      expect(normal.cloudPace).toBe(1);
      expect(normal.cloudExitBoost).toBe(0);
    }

    const runCloudEntry = (vx: number, vy: number) => {
      let state = onValley({ x: 200, y: 300, vx, vy, grounded: false, heavy: false });
      const peak = localPeak(state.hills, state.x);
      let maxY = state.y;
      let sawCloudPopup = false;
      let cloudFrames = 0;
      let minCloudPace = 1;
      let paceAtExit = 1;
      let paceAfterExit = 1;
      let speedAtExit = 0;
      let speedAfterExit = 0;
      let minVxInCloud = Infinity;
      let exitFrames = -1;
      let wasAbove = false;
      let entryVyBefore = 0;
      let entryVyAfter = 0;
      let regainedInAir = 0;
      const startDaylight = state.daylight;
      let daylightAtCloud = 0;
      let timeAtCloud = 0;
      for (let i = 0; i < 420 && !state.grounded; i++) {
        const prevVy = state.vy * state.cloudPace;
        state = stepGlider(state, FRAME);
        maxY = Math.max(maxY, state.y);
        expect(state.y).toBeLessThan(maxFlightAltitude(state.peakRef));
        const above = state.y >= cloudAltitude(state.peakRef);
        if (!wasAbove && above && entryVyBefore === 0) {
          entryVyBefore = prevVy;
          entryVyAfter = state.vy * state.cloudPace;
          regainedInAir = state.regained;
          daylightAtCloud = state.daylight;
          timeAtCloud = state.time;
        }
        if (above) {
          cloudFrames += 1;
          minCloudPace = Math.min(minCloudPace, state.cloudPace);
          minVxInCloud = Math.min(minVxInCloud, state.vx);
        }
        if (wasAbove && !above && exitFrames < 0) {
          paceAtExit = state.cloudPace;
          speedAtExit = Math.hypot(state.vx, state.vy * state.cloudPace);
          exitFrames = 0;
        } else if (exitFrames >= 0) {
          exitFrames += 1;
          if (exitFrames === 40) {
            paceAfterExit = state.cloudPace;
            speedAfterExit = Math.hypot(state.vx, state.vy * state.cloudPace);
          }
        }
        wasAbove = above;
        if (state.popups.some((p) => p.kind === "cloud")) sawCloudPopup = true;
      }
      return {
        state,
        peak,
        maxY,
        sawCloudPopup,
        cloudSeconds: cloudFrames * FRAME,
        minCloudPace,
        paceAtExit,
        paceAfterExit,
        speedAtExit,
        speedAfterExit,
        minVxInCloud,
        entryVyBefore,
        entryVyAfter,
        startDaylight,
        regainedInAir,
        daylightAtCloud,
        timeAtCloud,
      };
    };
    const gentle = runCloudEntry(620, 1020);
    const fast = runCloudEntry(1020, 1220);
    expect(gentle.maxY).toBeGreaterThan(cloudAltitude(gentle.peak) + 20);
    expect(fast.maxY).toBeGreaterThan(gentle.maxY);
    expect(fast.maxY).toBeLessThan(maxFlightAltitude(fast.peak));
    expect(fast.state.cloudTouches).toBe(1);
    expect(fast.sawCloudPopup).toBe(true);
    // Cloudtouch never pauses daylight progression.
    expect(fast.regainedInAir).toBe(0);
    expect(fast.daylightAtCloud).toBeCloseTo(fast.startDaylight - fast.timeAtCloud, 3);
    // Entering the clouds has no abrupt velocity drop (continuous upward slope across cloudY).
    expect(fast.entryVyAfter).toBeGreaterThan(fast.entryVyBefore * 0.9);
    // Horizontal speed stays full in the clouds (only vertical parabola progression slows).
    expect(fast.minVxInCloud).toBeGreaterThan(850);
    expect(fast.minCloudPace).toBeLessThan(0.75);
    // Faster entries float in the clouds noticeably longer.
    expect(fast.cloudSeconds).toBeGreaterThan(gentle.cloudSeconds + 0.25);
    expect(fast.cloudSeconds).toBeGreaterThan(1.1);
    // Dropping back below the clouds gradually ramps cloudPace back toward 1 and builds descent speed.
    expect(fast.paceAfterExit).toBeGreaterThan(fast.paceAtExit + 0.1);
    expect(fast.speedAfterExit).toBeGreaterThan(fast.speedAtExit + 80);
  });

  test("Cloudtouch counts when the bird ends a frame inside the band as drawn, even if the band moved down onto it", () => {
    // peakRef well above the valley's own peak, so the band sinks this frame.
    const start = onValley({ x: 200, vx: 700, vy: 0, grounded: false, heavy: false });
    const peakRef = localPeak(start.hills, start.x) + 500;
    const before = cloudAltitude(peakRef);
    let state = stepGlider({ ...start, peakRef, y: before - 3 }, FRAME);
    // Below the band the physics step used, but inside the band drawn this frame.
    expect(state.y).toBeLessThan(before);
    expect(state.y).toBeGreaterThanOrEqual(cloudAltitude(state.peakRef));
    expect(state.cloudTouched).toBe(true);
    expect(state.cloudTouches).toBe(1);
    expect(state.bonus).toBe(GLIDER.cloudPoints);
    expect(state.popups.some((p) => p.kind === "cloud")).toBe(true);
    // Still once per flight, however often the bird crosses the band again.
    for (let i = 0; i < 600 && !state.grounded; i++) state = stepGlider(state, FRAME);
    expect(state.cloudTouches).toBe(1);
  });

  test("islandPalette never repeats colours across worlds and worldAtX splits colours at the finish flag", () => {
    /* eslint-disable no-restricted-syntax -- test stub palette for non-repeating check */
    const stub = [
      { farHill: "#111111", nearHill: "#222222", ground: "#333333", grass: "#444444" },
      { farHill: "#555555", nearHill: "#666666", ground: "#777777", grass: "#888888" },
    ] as const;
    /* eslint-enable no-restricted-syntax */
    const grounds = new Set(Array.from({ length: 40 }, (_, i) => islandPalette(i + 1, stub).ground));
    expect(grounds.size).toBe(40);
    // Before worldStart stays the previous world; after worldEnd is already the next world.
    expect(worldAtX(999, 2, 1000, 5000)).toBe(1);
    expect(worldAtX(1000, 2, 1000, 5000)).toBe(2);
    expect(worldAtX(4999, 2, 1000, 5000)).toBe(2);
    expect(worldAtX(5000, 2, 1000, 5000)).toBe(3);
    expect(worldAtX(-100, 1, 0, 5000)).toBe(1);
    // A chunk splits at a flag anywhere inside it, even within its last unit.
    expect(flagWithin(4616, 5000.5, 2, 1000, 5000)).toBe(5000);
    expect(flagWithin(4616, 5000, 2, 1000, 5000)).toBeNull();
    expect(flagWithin(5000, 5384, 2, 1000, 5000)).toBeNull();
    expect(flagWithin(900, 1284, 2, 1000, 5000)).toBe(1000);
    expect(flagWithin(-200, 184, 1, 0, 5000)).toBeNull();
  });

  test("terrainLod coarsens strips as zoom drops so rendered chunk views stay bounded", () => {
    const close = terrainLod(1);
    const mid = terrainLod(0.5);
    const far = terrainLod(0.25);
    expect(close.strip).toBeLessThan(mid.strip);
    expect(mid.strip).toBeLessThan(far.strip);
    for (const zoom of [1, 0.7, 0.5, 0.35, 0.2]) {
      const lod = terrainLod(zoom);
      const viewWidth = VIEW.width / zoom;
      const chunks = Math.ceil(viewWidth / lod.chunk) + 2;
      const totalViews = chunks * lod.chunkStrips * 3;
      expect(totalViews).toBeLessThan(650);
    }
  });

  test("terrainLod holds its level until the zoom is clearly past an edge, and the run keeps that level", () => {
    // Hovering around the 0.72 edge stays on whichever level it was on.
    for (const zoom of [0.75, 0.72, 0.7, 0.69]) expect(terrainLod(zoom, 0).level).toBe(0);
    for (const zoom of [0.69, 0.72, 0.74, 0.75]) expect(terrainLod(zoom, 1).level).toBe(1);
    expect(terrainLod(0.67, 0).level).toBe(1);
    expect(terrainLod(0.77, 1).level).toBe(0);
    // Same around 0.42, and a jump of more than one level isn't held back.
    expect(terrainLod(0.4, 1).level).toBe(1);
    expect(terrainLod(0.44, 2).level).toBe(2);
    expect(terrainLod(0.3, 0).level).toBe(2);
    expect(terrainLod(1, 2).level).toBe(0);
    // Held levels still keep the mounted views bounded.
    for (const [zoom, level] of [[0.685, 0], [0.385, 1]] as const) {
      const lod = terrainLod(zoom, level);
      expect(lod.level).toBe(level);
      const chunks = Math.ceil(VIEW.width / zoom / lod.chunk) + 2;
      expect(chunks * lod.chunkStrips * 3).toBeLessThan(650);
    }
    const { frames } = fly(autoHold, 2);
    let previous = frames[0].terrainLevel;
    for (const frame of frames) {
      expect(frame.terrainLevel).toBe(terrainLod(frame.camera.zoom, previous).level);
      previous = frame.terrainLevel;
    }
  });
});

describe("score", () => {
  test("is the distance in metres plus bonuses, and only goes up", () => {
    const { frames, state } = fly(autoHold, 2);
    let last = 0;
    for (const frame of frames) {
      expect(frame.score).toBe(Math.floor(frame.x / GLIDER.unitsPerPoint) + frame.bonus);
      expect(frame.score).toBeGreaterThanOrEqual(last);
      last = frame.score;
    }
    expect(gliderScore({ x: -5, bonus: 3 })).toBe(3);
    expect(
      scoreProblem(
        { runId: "run-swoop-1", game: "glider", score: state.score, durationMs: state.time * 1000, playedAt: Date.now() },
        Date.now()
      )
    ).toBeNull();
  });

  test("the server's limits sit above anything the rules allow, per second, and above any believable run in all", () => {
    const version = CURRENT_GAME_VERSION.glider;
    const limit = SCORE_LIMITS[version].glider;
    expect(version).toBe(4);
    expect(worldBonus(3)).toBe(3 * GLIDER.worldPoints);
    expect(worldBonus(500)).toBe(worldBonus(GLIDER.pointedWorlds));
    // Past day 32 the days shorten, so a world can't be worth more than an earlier one.
    expect(maxWorldScore(1000)).toBeLessThanOrEqual(maxWorldScore(200));
    expect(maxWorldScore(200)).toBeLessThanOrEqual(maxWorldScore(32));
    expect(maxGliderScore(15)).toBeLessThanOrEqual(limit.max);
    // Upper bound on v3's scoring rate. Every term takes the best case: the
    // bird always at the Double Fever top speed, every bonus at the Double
    // Fever multiplier and the full streak, and a Cloudtouch on every flight.
    const top = Math.max(GLIDER.maxSpeed, GLIDER.feverMaxSpeed, GLIDER.doubleFeverMaxSpeed);
    expect(top).toBe(GLIDER.doubleFeverMaxSpeed);
    const mult = Math.max(1, GLIDER.feverMultiplier, GLIDER.doubleFeverMultiplier);
    expect(mult).toBe(GLIDER.doubleFeverMultiplier);
    // A flight scores at most once each: a perfect landing (needs perfectAir
    // in the air), a Cloudtouch, and big-flight points (needs longFlight).
    // This counts the Cloudtouch even on the shortest perfect flight.
    // Its points over its air time give the rate; time on the ground in
    // between only lowers it.
    const flightRate = Math.max(
      ...Array.from({ length: 2000 }, (_, i) => {
        const air = GLIDER.perfectAir + i * 0.005;
        const flight = air >= GLIDER.longFlight ? GLIDER.flightPoints * Math.floor(air / 0.5) : 0;
        return ((GLIDER.perfectPoints * GLIDER.maxStreak + GLIDER.cloudPoints + flight) * mult) / air;
      })
    );
    // Cloudtouch can come before perfectAir, so a flight whose only award is
    // a Cloudtouch needs its own rate. Launch straight off the ground at the
    // top speed, at every angle and across worlds, and time the shortest
    // climb into the band; then halve it to leave room for peakRef lagging
    // the hills during a real run.
    let fastestClimb = Infinity;
    for (const world of [1, 4, 8, 16, 32]) {
      const run = newGlider(3, 2, world);
      for (let k = 0; k < 30; k++) {
        const x = 300 + k * 151;
        for (const angle of [0.5, 0.8, 1.1, 1.35, 1.5]) {
          let flight: GliderState = {
            ...run,
            x,
            y: groundAt(run.hills, x).y,
            peakRef: localPeak(run.hills, x),
            grounded: false,
            vx: top * Math.cos(angle),
            vy: top * Math.sin(angle),
            feverLevel: 2,
            fever: true,
          };
          for (let i = 0; i < 240 && !flight.grounded && flight.cloudTouches === 0; i++) flight = stepGlider(hold(flight, false), FRAME);
          if (flight.cloudTouches > 0) fastestClimb = Math.min(fastestClimb, flight.air);
        }
      }
    }
    expect(fastestClimb).toBeGreaterThanOrEqual(GLIDER.cloudAbovePeaks / top);
    const cloudOnlyRate = (GLIDER.cloudPoints * mult) / (fastestClimb / 2);
    const worldBonusPerSecond = Math.max(
      ...Array.from({ length: 300 }, (_, i) => {
        const rules = worldRules(i + 1);
        return (worldBonus(rules.world) + rules.day * GLIDER.daylightPoints) / (rules.length / top);
      })
    );
    const perSecond = top / GLIDER.unitsPerPoint + Math.max(flightRate, cloudOnlyRate) + worldBonusPerSecond;
    expect(perSecond).toBeLessThanOrEqual(limit.perSecond);
    // A run scoring at that bound the whole way is still accepted.
    const durationMs = 10 * 60_000;
    expect(
      scoreProblem(
        { runId: "run-swoop-max", game: "glider", version, score: Math.floor((perSecond * durationMs) / 1000), durationMs, playedAt: Date.now() },
        Date.now()
      )
    ).toBeNull();
    const flown = (pilot: Pilot) => {
      let run = newGlider(1, 2, 20);
      while (!run.over && run.world === 20) run = stepGlider(hold(run, pilot(run)), FRAME);
      return run;
    };
    const first = flown(reading());
    const state = first.world === 21 ? first : flown(careful());
    expect(state.world).toBe(21);
    const fastest = state.score / state.time;
    expect(fastest).toBeLessThan(limit.perSecond / 2);
    const perWorld = state.score;
    expect(limit.max / perWorld).toBeGreaterThan(300);
    expect((limit.max / perWorld) * state.time).toBeGreaterThan(60 * 60);
  }, 60_000);
});

describe("the camera", () => {
  test("keeps the bird in view, in from the left, all run", () => {
    const { frames } = fly(practised, 3, () => false, 90);
    for (const frame of frames) {
      const view = viewSize(frame.aspect, frame.camera.zoom);
      const across = (frame.x - frame.camera.x) / view.width;
      expect(across).toBeCloseTo(VIEW.lead, 5);
      const up = (frame.y - frame.camera.y) / view.height;
      expect(up).toBeGreaterThan(0);
      expect(up).toBeLessThan(1);
    }
  }, 60_000);

  const inView = (camera: { y: number; zoom: number }, aspect: number, y: number) =>
    y >= camera.y && y <= camera.y + viewSize(aspect, camera.zoom).height;

  test("no run flies higher than the highest flight there can be", () => {
    for (const pilot of [practised, autoHold, never]) {
      const { frames } = fly(pilot, 5, () => false, 150);
      for (const frame of frames) expect(frame.y).toBeLessThan(highestFlight(Math.max(...frame.hills.map((point) => point.y))));
    }
  }, 60_000);

  test("aims to show the hills under the bird whenever they fit at the widest zoom, and keeps the bird in view however high it flies, even before it has caught up", () => {
    for (const aspect of [1.38, 1.8, 2.3]) {
      for (const world of [1, 6, 20]) {
        const hills = worldHills(4, world, 0);
        for (let x = 0; x < hills.at(-1)!.x; x += 337) {
          const ground = groundAt(hills, x).y;
          const top = highestFlight(Math.max(ground, ...hills.filter((point) => point.x > x - 2500 && point.x <= x).map((point) => point.y)));
          for (let y = ground; y <= top + 1; y += Math.max(1, (top - ground) / 24)) {
            const state: GliderState = { ...newGlider(1, aspect), hills, worldEnd: 1e9, x, y, grounded: false, vx: 600, vy: 0 };
            const target = cameraTarget(state);
            const fits = y + GLIDER.radius * 2 + VIEW.margin - (ground - VIEW.footing) <= viewSize(aspect, VIEW.minZoom).height;
            if (fits) expect(inView(target, aspect, ground)).toBe(true);
            expect(inView(target, aspect, y)).toBe(true);
            const next = stepGlider({ ...state, camera: { x: 0, y: ground - VIEW.margin, zoom: 1 } }, FRAME);
            expect(inView(next.camera, aspect, next.y)).toBe(true);
          }
        }
      }
    }
  }, 60_000);

  test("zooms smoothly, with the ground under the bird in view all run", () => {
    const { frames } = fly(practised, 3, () => false, 120);
    expect(Math.min(...frames.map((frame) => frame.camera.zoom))).toBeLessThan(0.7);
    frames.forEach((frame, i) => {
      expect(inView(frame.camera, frame.aspect, groundAt(frame.hills, frame.x).y)).toBe(true);
      if (i > 0) expect(Math.abs(Math.log(frame.camera.zoom / frames[i - 1].camera.zoom))).toBeLessThan(0.06);
    });
  }, 60_000);

  test("zooms out when the bird flies high, and not past its limit", () => {
    const low = onValley({ x: 400, y: 60 });
    const high = { ...low, y: 1400, grounded: false };
    expect(cameraTarget(low).zoom).toBe(1);
    expect(cameraTarget(high).zoom).toBeLessThan(1);
    expect(cameraTarget({ ...low, y: 1e6 }).zoom).toBe(VIEW.minZoom);
  });

  test("zooms to the same width on every supported board shape, so no shape sees further ahead", () => {
    const hills = worldHills(4, 6, 0);
    for (let x = 400; x < 9000; x += 977) {
      for (const height of [0, 300, 900]) {
        const widths = [1.38, 1.8, 2.3].map((aspect) => {
          const state: GliderState = { ...newGlider(1, aspect), hills, worldEnd: 1e9, x, y: groundAt(hills, x).y + height };
          return viewSize(aspect, cameraTarget(state).zoom).width;
        });
        for (const width of widths) expect(width).toBeCloseTo(widths[0], 6);
      }
    }
    expect(WIDEST_BOARD).toBeLessThan(2.35);
  });

  test("shows the same distance ahead on every board, and more sky and ground on a taller one", () => {
    for (const aspect of [1.38, 1.8, 2.3]) expect(viewSize(aspect, 1).width).toBe(VIEW.width);
    expect(viewSize(1.38, 1).height).toBeGreaterThan(viewSize(2.3, 1).height);
    expect(viewSize(760 / 334, 1).height).toBeCloseTo(440, -1);
    expect(viewSize(2, 0.5)).toEqual({ width: VIEW.width * 2, height: VIEW.width });
  });
});

describe("controls", () => {
  test("holding and letting go change nothing when already so, or after the run", () => {
    const state = newGlider(1);
    expect(hold(state, false)).toBe(state);
    expect(hold(state, true).heavy).toBe(true);
    const over = { ...state, over: true };
    expect(hold(over, true)).toBe(over);
    expect(stepGlider(over, FRAME)).toBe(over);
  });

  test("a new board shape changes the camera's shape, not the run", () => {
    const state = newGlider(1, 2);
    expect(resize(state, 2)).toBe(state);
    expect(resize(state, 0)).toBe(state);
    expect(resize(state, 0.6).aspect).toBe(0.6);
    // A finished run is never remade, or it would be recorded twice.
    const over = { ...state, over: true };
    expect(resize(over, 0.6)).toBe(over);
  });

  test("a long frame is split, so it lands the same as short ones", () => {
    const start = hold(newGlider(9), true);
    let short = start;
    for (let i = 0; i < 6; i++) short = stepGlider(short, FRAME / 2);
    const long = stepGlider(start, FRAME * 3);
    expect(long.x).toBeCloseTo(short.x, 3);
  });
});

/* eslint-disable no-restricted-syntax -- the colour maths is checked on plain black, red and white, not the app's palette */
describe("sky colours", () => {
  const STOPS = [
    [0, "#000000"],
    [0.5, "#ff0000"],
    [1, "#ffffff"],
  ] as const;

  test("blend between two colours", () => {
    expect(blend("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(blend("#102030", "#102030", 0.3)).toBe("#102030");
    expect(blend("#000000", "#ffffff", 2)).toBe("#ffffff");
  });

  test("follow the stops through the day", () => {
    expect(colourAt(STOPS, 0)).toBe("#000000");
    expect(colourAt(STOPS, 0.25)).toBe("#800000");
    expect(colourAt(STOPS, 0.75)).toBe("#ff8080");
    expect(colourAt(STOPS, 1)).toBe("#ffffff");
    expect(colourAt(STOPS, 1.5)).toBe("#ffffff");
    expect(colourAt(STOPS, -1)).toBe("#000000");
  });
});
/* eslint-enable no-restricted-syntax */

describe("previews", () => {
  test("each shows its moment", () => {
    expect(GLIDER_PREVIEWS.every(isGliderPreview)).toBe(true);
    expect(isGliderPreview("double")).toBe(false);
    const dive = previewGlider("dive");
    expect(dive.heavy && dive.grounded).toBe(true);
    expect(groundAt(dive.hills, dive.x).slope).toBeLessThan(0);
    const launch = previewGlider("launch");
    expect(launch.grounded).toBe(false);
    expect(launch.vy).toBeGreaterThan(0);
    const high = previewGlider("high");
    expect(high.grounded).toBe(false);
    expect(high.y - groundAt(high.hills, high.x).y).toBeGreaterThan(400);
    expect(high.vy).toBeLessThan(0);
    const world = previewGlider("world");
    expect(world.world).toBe(2);
    expect(world.popups.some((p) => p.kind === "world")).toBe(true);
    for (const [kind, number] of [["world3", 3], ["world6", 6]] as const) {
      const later = previewGlider(kind);
      expect(later.world).toBe(number);
      expect(later.daylight).toBeLessThan(worldRules(number).day);
      expect(later.x).toBeGreaterThan(0);
    }
    const night = previewGlider("night");
    expect(night.over && night.ended === "night").toBe(true);
  });
});

describe("the sun and the far hills", () => {
  test("the sun moves strictly forward through every world without pausing on swoops", () => {
    let state = newGlider(2, 2);
    for (let i = 0; i < 60 * 120 && !state.over; i++) {
      const before = state;
      state = stepGlider(hold(state, practised(state)), FRAME);
      if (state.world !== before.world) {
        expect(state.daySeen).toBeLessThan(0.05);
        continue;
      }
      expect(dayProgress(state)).toBeGreaterThan(dayProgress(before));
      expect(state.daySeen).toBeCloseTo(dayProgress(state), 6);
      expect(state.daySeen - before.daySeen).toBeLessThan(0.01);
    }
  }, 60_000);

  test("the far hills slide the way the ground does, much slower, the farther ones slowest, whatever the zoom", () => {
    for (const layer of ["far", "near"] as const) {
      expect(parallaxShift(1000, layer)).toBeGreaterThan(parallaxShift(0, layer));
      expect(parallaxShift(2000, layer) - parallaxShift(1000, layer)).toBeCloseTo(parallaxShift(1000, layer) - parallaxShift(0, layer));
      expect(parallaxShift(1000, layer)).toBeLessThan(100);
    }
    expect(parallaxShift(1000, "far")).toBeLessThan(parallaxShift(1000, "near"));
  });
});


import { describe, expect, it } from "vitest";
import { artOf, PLAINS } from "../../../shared/plains";
import { crowdView } from "./crowdBench";
import { FIREBALL_BURST_MS, FIREBALL_FLIGHT_MS } from "./fieldEffects";
import { hasMood, hazeAt, isMoodMonster, litBy, moodLights, pictureSide, POOL_TINTS, poolsOf, slowWatch, steadyEdge, type MoodLight } from "./moodLight";
import type { Effect, FieldView } from "./usePlainsRoom";

const MAP = "mountains3";
const quiet = crowdView(0, false, MAP);
const showing = (effects: Effect[], after = 0): FieldView => ({ ...quiet, now: quiet.now + after, effects });
const moving = (view: FieldView, calm = false) => moodLights(MAP, view, calm).filter((light) => !light.painted);
const lamp = (x: number, over: Partial<MoodLight> = {}): MoodLight => ({ x, z: 0, reach: 4, tint: "ember", glow: 1, ...over });

describe("the lights on The Mountains 3", () => {
  it("is the only map lit this way, and has a picture for each of its monsters", () => {
    expect(Object.keys(PLAINS).filter((map) => hasMood(map as keyof typeof PLAINS))).toEqual([MAP]);
    for (const kind of PLAINS[MAP].monsters) expect(isMoodMonster(kind)).toBe(true);
    expect(isMoodMonster(PLAINS[MAP].boss?.kind ?? "stump")).toBe(true);
  });

  it("lights each gate, whose pool is painted on the ground", () => {
    expect(moodLights(MAP, quiet, false)).toHaveLength(PLAINS[MAP].portals.length);
    expect(moving(quiet)).toEqual([]);
  });

  it("carries a Fireball's light along with it, flares where it lands and goes out", () => {
    const shot: Effect = { id: 1, kind: "shot", shot: "fireball", from: { x: 0, z: 0 }, to: { x: 4, z: 2 }, at: quiet.now, by: "me" };
    const [flying] = moving(showing([shot], FIREBALL_FLIGHT_MS / 2));
    expect(flying).toMatchObject({ x: 2, z: 1, tint: "ember" });
    const [landed] = moving(showing([shot], FIREBALL_FLIGHT_MS));
    expect(landed).toMatchObject({ x: 4, z: 2, glow: 1 });
    expect(landed.reach).toBeGreaterThan(flying.reach);
    expect(moving(showing([shot], FIREBALL_FLIGHT_MS + FIREBALL_BURST_MS))).toEqual([]);
    expect(moving(showing([shot], -1))).toEqual([]);
  });

  it("rolls an Arcane Orb's light with the orb, and gives an unlit skill none", () => {
    const orb: Effect = { id: 1, kind: "zone", skill: "arcaneorb", x: 0, z: 0, heading: Math.PI / 2, size: 1, lasts: 1500, at: quiet.now };
    const [early] = moving(showing([orb], 300));
    const [late] = moving(showing([orb], 900));
    expect(early.tint).toBe("arcane");
    expect(late.x).toBeGreaterThan(early.x);
    expect(moving(showing([{ ...orb, skill: "smokebomb" }], 300))).toEqual([]);
  });

  it("keeps only the lights that stand still for the battery saver", () => {
    const fight = crowdView(3700, true, MAP, true);
    expect(moving(fight).length).toBeGreaterThan(1);
    expect(moving(fight, true).map((light) => light.tint)).toEqual(["frost"]);
  });
});

describe("the pools", () => {
  it("shows the brightest lights of each colour in that colour's own places, and none for a gate", () => {
    const pools = poolsOf([lamp(1), lamp(2, { glow: 0.8 }), lamp(3, { glow: 0.6 }), lamp(4, { tint: "frost" }), lamp(5, { painted: true })]);
    expect(pools.map((light) => light?.x)).toEqual([1, 2, undefined, undefined, undefined, 4, undefined]);
    expect(pools).toHaveLength(POOL_TINTS.length);
  });
});

describe("the light on someone", () => {
  it("comes from the side the light is on, and from the brightest there", () => {
    expect(litBy([lamp(2)], { x: 0, z: 0 })).toMatchObject({ side: 1, tint: "ember" });
    expect(litBy([lamp(-2)], { x: 0, z: 0 })?.side).toBe(-1);
    expect(litBy([lamp(3), lamp(-1, { tint: "frost" })], { x: 0, z: 0 })?.tint).toBe("frost");
  });

  it("doesn't reach someone far off", () => {
    expect(litBy([lamp(9)], { x: 0, z: 0 })).toBeNull();
    expect(litBy([], { x: 0, z: 0 })).toBeNull();
  });

  it("falls on the other side of a picture drawn mirrored", () => {
    expect(pictureSide(-1, false)).toBe("left");
    expect(pictureSide(-1, true)).toBe("right");
    expect(pictureSide(1, true)).toBe("left");
  });
});

describe("the haze", () => {
  it("is thickest at the back and gone nearer than that", () => {
    const art = artOf(MAP);
    expect(hazeAt(art.minZ, art)).toBe(0.5);
    expect(hazeAt(art.minZ + 1, art)).toBeLessThan(0.5);
    expect(hazeAt(art.minZ + 0.6 * (art.maxZ - art.minZ), art)).toBe(0);
  });
});

describe("a phone falling behind", () => {
  const run = (gap: number, frames: number, watch = slowWatch(), from = 0) => {
    let slow = false;
    for (let n = 1; n <= frames; n++) slow = watch(from + n * gap);
    return slow;
  };

  it("is one that can't keep 42 frames a second for a second and a half", () => {
    expect(run(1000 / 60, 2000)).toBe(false);
    expect(run(33, 60)).toBe(false);
    expect(run(33, 200)).toBe(true);
  });

  it("isn't one that was put away and came back, and stays one once it is", () => {
    const watch = slowWatch();
    run(16, 100, watch);
    expect(watch(60_000)).toBe(false);
    run(33, 200, watch, 60_000);
    expect(run(16, 500, watch, 70_000)).toBe(true);
  });
});

it("an edge keeps its light through a flicker, and lets it go when the light is gone", () => {
  const steady = steadyEdge();
  const fire = (glow: number) => ({ side: 1 as const, tint: "ember" as const, glow });
  expect(steady(fire(0.3), 0)).toBeNull();
  const lit = steady(fire(0.6), 100);
  expect(lit).toEqual({ side: 1, tint: "ember" });
  expect(steady(fire(0.3), 700)).toBe(lit);
  expect(steady(null, 1200)).toBeNull();
});

it("an edge between two lights holds one for a while before it takes the other", () => {
  const steady = steadyEdge();
  steady({ side: 1, tint: "ember", glow: 0.6 }, 0);
  const frost = { side: -1 as const, tint: "frost" as const, glow: 0.7 };
  expect(steady(frost, 200)).toMatchObject({ tint: "ember" });
  expect(steady(frost, 500)).toEqual({ side: -1, tint: "frost" });
});

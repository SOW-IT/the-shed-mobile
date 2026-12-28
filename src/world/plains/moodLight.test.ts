import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { artOf, mapMonsterKinds, MONSTERS, PLAINS, type PlainsMap } from "../../../shared/plains";
import { crowdView } from "./crowdBench";
import { FIREBALL_BURST_MS, FIREBALL_FLIGHT_MS } from "./fieldEffects";
import { hazeAt, leftAfter, lightNow, lightsOn, litBy, moodLights, mostCut, pictureSide, POOL_TINTS, PACE_AT_START, paceAfter, poolsOf, steadyEdge, type MoodLight, type Pace } from "./moodLight";
import { inPlainRed } from "./plainRed";
import { hud, plains as colours } from "../palette";
import type { Effect, FieldView } from "./usePlainsRoom";

const MAP = "mountains3";
const quiet = crowdView(0, false, MAP);
const showing = (effects: Effect[], after = 0): FieldView => ({ ...quiet, now: quiet.now + after, effects });
const moving = (view: FieldView, calm = false) => moodLights(MAP, view, calm).filter((light) => !light.painted);
const lamp = (x: number, over: Partial<MoodLight> = {}): MoodLight => ({ x, z: 0, reach: 4, tint: "ember", glow: 1, ...over });

describe("the lights on The Mountains 3", () => {
  it("lights each gate, whose pool is painted on the ground", () => {
    expect(moodLights(MAP, quiet, false)).toHaveLength(PLAINS[MAP].portals.length);
    expect(moving(quiet)).toEqual([]);
  });

  it("lights the ground round each tree that is a lamp, which is painted there too", () => {
    const pines = PLAINS[MAP].trees.filter((tree) => tree.kind === "pine");
    expect(pines.length).toBeGreaterThan(0);
    const lamps = moodLights(MAP, quiet, true, { pine: { reach: 3.4, glow: 0.8 } }).filter((light) => light.reach === 3.4);
    expect(lamps).toHaveLength(pines.length);
    expect(lamps[0]).toMatchObject({ tint: "ember", glow: 0.8, painted: true });
    expect(pines).toContainEqual(expect.objectContaining({ x: lamps[0].x, z: lamps[0].z }));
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
    expect(hazeAt(art.minZ, art, 0.5)).toBe(0.5);
    expect(hazeAt(art.minZ + 1, art, 0.5)).toBeLessThan(0.5);
    expect(hazeAt(art.minZ + 0.6 * (art.maxZ - art.minZ), art, 0.5)).toBe(0);
  });
});

describe("a phone falling behind", () => {
  const FULL = 1000 / 60;
  /** The pace after this many seconds of frames `gap` ms apart. */
  const run = (pace: Pace, gap: number, seconds: number) => {
    let after = pace;
    for (let ms = 0; ms < seconds * 1000; ms += gap) after = paceAfter(after, gap);
    return after;
  };

  it("goes without nothing at full speed, or for a stumble of a second", () => {
    expect(run(PACE_AT_START, FULL, 60).cut).toBe(0);
    expect(run(run(PACE_AT_START, 40, 1), FULL, 5).cut).toBe(0);
  });

  it("gives up the near snow first, then the spells' light, and no more", () => {
    expect(run(PACE_AT_START, 33, 2.5).cut).toBe(1);
    expect(run(PACE_AT_START, 33, 5).cut).toBe(2);
    expect(run(PACE_AT_START, 33, 60).cut).toBe(2);
  });

  it("gets both back, one at a time, once it keeps up, and waits longer each time that fails", () => {
    const slow = run(PACE_AT_START, 33, 5);
    expect(run(slow, FULL, 10).cut).toBe(2);
    const one = run(slow, FULL, 17);
    expect(one.cut).toBe(1);
    expect(run(one, FULL, 17).cut).toBe(0);
    expect(run(one, 33, 2.5).wait).toBe(2 * slow.wait);
  });

  it("gives up only the spells' light where nothing drifts, and gets it back in one go", () => {
    let slow = PACE_AT_START;
    for (let ms = 0; ms < 60_000; ms += 33) slow = paceAfter(slow, 33, 1);
    expect(slow.cut).toBe(1);
    for (let ms = 0; ms < 17_000; ms += FULL) slow = paceAfter(slow, FULL, 1);
    expect(slow.cut).toBe(0);
  });

  it("loses the near air and then the spells' light, or the spells' light first where nothing drifts", () => {
    expect(([0, 1, 2] as const).map((cut) => leftAfter(cut, "snow"))).toEqual([{ nearAir: true, spells: true }, { nearAir: false, spells: true }, { nearAir: false, spells: false }]);
    expect(([0, 1] as const).map((cut) => leftAfter(cut, null))).toEqual([{ nearAir: false, spells: true }, { nearAir: false, spells: false }]);
    expect([mostCut("snow"), mostCut(null)]).toEqual([2, 1]);
  });

  it("goes without one thing, not two, once it comes to a map where nothing drifts", () => {
    expect(paceAfter({ ...PACE_AT_START, cut: 2 }, FULL, 1).cut).toBe(1);
  });

  it("isn't one that was put away and came back", () => {
    expect(paceAfter(PACE_AT_START, 60_000)).toBe(PACE_AT_START);
  });
});

describe("what must be read on a lit map", () => {
  const channel = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  const lightness = ([r, g, b]: number[]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const hex = (colour: string) => [1, 3, 5].map((n) => parseInt(colour.slice(n, n + 2), 16));
  const against = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

  it("a warning's light line or its dark one is 3 to 1 against ground of any lightness", () => {
    for (let ground = 0; ground <= 1; ground += 0.01) expect(Math.max(against(lightness(hex(colours.warnLight)), ground), against(lightness(hex(colours.warnDeep)), ground))).toBeGreaterThanOrEqual(3);
  });

  const over = (paint: string, under: number[]) => {
    const [r, g, b, a] = (paint.match(/[\d.]+/g) ?? []).map(Number);
    return [r, g, b].map((c, n) => c * a + under[n] * (1 - a));
  };

  const readAgain = "run `node scripts/plains-mood.mjs` and commit scripts/lib/plainsMoodGrounds.json";
  const measured = JSON.parse(readFileSync(new URL("../../../scripts/lib/plainsMoodGrounds.json", import.meta.url), "utf8")) as Record<string, { picture: string; darkToLight: number[][]; thickest?: number }>;

  it.each(Object.keys(measured))("what was measured of %s is of the picture there now", (name) => {
    expect(createHash("sha256").update(readFileSync(new URL(`../../../assets/images/plains/mood/${name}.webp`, import.meta.url))).digest("hex"), readAgain).toBe(measured[name].picture);
  });

  const warnersOn = (map: PlainsMap) => mapMonsterKinds(map).filter((kind) => MONSTERS[kind].move !== undefined || MONSTERS[kind].moves !== undefined);
  const outlinedOn = (map: PlainsMap) => warnersOn(map).filter((kind) => !inPlainRed(kind));
  const groundOf = (map: PlainsMap) => `field-${map.replace(/(\d)$/, "-$1")}`;

  it.each(["plains2", "plains3", "forest1", "forest2", "forest3", "beach1", "beach2", "highlands1", "highlands2", "highlands3", "ruins1", "ruins2", "ruins3", "mountains1", "mountains2", "desert1", "desert2", "desert3", "terraces1", "terraces2", "terraces3", "terraces4", "cloudtop"] as const)("every outlined warning on %s is 3 to 1 against its ground from its darkest spot to its lightest, empty or filling", (map) => {
    const field = groundOf(map);
    const { picture, darkToLight } = measured[field];
    expect(createHash("sha256").update(readFileSync(new URL(`../../../assets/images/plains/mood/${field}.webp`, import.meta.url))).digest("hex"), readAgain).toBe(picture);
    expect(outlinedOn(map).length).toBeGreaterThan(0);
    const lines = [colours.warnLight, colours.warnDeep].map((line) => lightness(hex(line)));
    expect(against(lines[0], lines[1])).toBeGreaterThanOrEqual(3);
    for (const ground of darkToLight) {
      const band = over(colours.warnFill, ground);
      for (const under of [ground, band, over(colours.warnFill, band)]) expect(Math.max(...lines.map((line) => against(line, lightness(under)))), `on ${ground.join()}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(["plains1", "plains2", "plains3", "forest1", "forest2", "forest3", "beach1", "beach2", "highlands1", "ruins1", "ruins2", "ruins3", "mountains1", "desert1", "terraces1", "terraces2", "terraces3", "terraces4", "cloudtop"] as const)("%s has no bird, whose plain red would be lost there", (map) => {
    expect(warnersOn(map).filter(inPlainRed)).toEqual([]);
    const red = lightness(hex(colours.stompRing));
    expect(Math.min(...measured[groundOf(map)].darkToLight.map((ground) => against(red, lightness(ground))))).toBeLessThan(3);
  });

  it.each([["highlands2", "hawk"], ["highlands3", "hawk"], ["desert2", "vulture"]] as const)("%s has one bird, the %s, whose warning keeps the plain red Daniel chose", (map, bird) => {
    expect([...new Set(warnersOn(map).filter(inPlainRed))]).toEqual([bird]);
  });

  it.each(["highlands1", "highlands2", "highlands3"] as const)("the mist in front of the fight on %s leaves an outlined warning 3 to 1", (map) => {
    const { picture, thickest = 0 } = measured["highlands-mist-near"];
    expect(createHash("sha256").update(readFileSync(new URL("../../../assets/images/plains/mood/highlands-mist-near.webp", import.meta.url))).digest("hex"), readAgain).toBe(picture);
    expect(thickest).toBeGreaterThan(0);
    const through = (colour: number[]) => lightness(over(`rgba(255,255,255,${thickest})`, colour));
    for (const ground of measured[groundOf(map)].darkToLight) {
      const band = over(colours.warnFill, ground);
      for (const under of [ground, band, over(colours.warnFill, band)]) expect(Math.max(...[colours.warnLight, colours.warnDeep].map((line) => against(through(hex(line)), through(under)))), `on ${ground.join()}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("the rim of a bird's one red circle is 3 to 1 against its own inside, empty or full, on any ground there", () => {
    // 99 in 100 spots of field-mountains-3.webp are under 0.32 in lightness, which is this grey's.
    for (let ground = 0; ground <= 153; ground += 3) {
      const disc = over(colours.duskDisc, [ground, ground, ground]);
      for (const inside of [disc, over(colours.duskFill, disc)]) expect(against(lightness(hex(colours.duskRing)), lightness(inside))).toBeGreaterThanOrEqual(3);
    }
  });

  it("the rim of the vulture's one red circle on The Desert 3, lit as dusk, is 3 to 1 against its own inside on all but the lightest spot of the ground there", () => {
    expect([...new Set(warnersOn("desert3").filter(inPlainRed))]).toEqual(["vulture"]);
    for (const ground of measured["field-desert-3"].darkToLight.slice(0, -1)) {
      const disc = over(colours.duskDisc, ground);
      for (const inside of [disc, over(colours.duskFill, disc)]) expect(against(lightness(hex(colours.duskRing)), lightness(inside)), `on ${ground.join()}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("the eagle's one red circle on The Mountains 2 is 3 to 1 on every tone of the snow, by its dark inside or by its rim, empty or full", () => {
    expect([...new Set(warnersOn("mountains2").filter(inPlainRed))]).toEqual(["eagle"]);
    for (const ground of measured["field-mountains-2"].darkToLight) {
      const disc = over(colours.duskDisc, ground);
      for (const inside of [disc, over(colours.duskFill, disc)]) {
        const shows = [against(lightness(inside), lightness(ground)), against(lightness(hex(colours.duskRing)), lightness(inside))];
        expect(Math.max(...shows), `on ${ground.join()}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("a level or a name is 4.5 to 1 on its plate, over anything", () => {
    const [r, g, b, a] = (colours.moodPlate.match(/[\d.]+/g) ?? []).map(Number);
    for (const under of [0, 128, 255]) expect(against(lightness(hex(hud.card)), lightness([r, g, b].map((c) => c * a + under * (1 - a))))).toBeGreaterThan(4.5);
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

it("lights the Great Yeti by a Fireball that bursts right on it, and not by its own crown", () => {
  const boss = { ...quiet.monsters[0], ...{ id: 77, kind: "great-yeti" as const, x: 2, z: 1, stompAt: undefined } };
  const burst: Effect = { id: 1, kind: "shot", shot: "fireball", from: { x: 0, z: 0 }, to: { x: 2, z: 1 }, at: quiet.now - FIREBALL_FLIGHT_MS, by: "me" };
  const falls = (effects: Effect[]) => litBy(lightsOn(moodLights(MAP, { ...quiet, monsters: [boss], effects }, false), boss), boss);
  expect(falls([burst])?.tint).toBe("ember");
  expect(falls([])).toBeNull();
});

it("says why the light is reduced, and promises it back only while the phone is being timed", () => {
  const now = (over: Partial<Parameters<typeof lightNow>[0]>) => lightNow({ asked: false, cut: 0, everCut: false, air: "petals", ...over }, true);
  expect(now({ cut: 1 })).toMatch(/no petals in front of the fight. It comes back by itself/);
  expect(now({ cut: 2 })).toMatch(/come back by themselves/);
  for (const cut of [0, 1, 2] as const) expect(now({ asked: true, cut })).toMatch(/battery saver or reduced motion is on, so spells don't light/);
  expect(now({})).toMatch(/^Full lighting/);
  // Where nothing drifts, only the spells' light can go.
  for (const over of [{ asked: true }, { cut: 1 as const }]) expect(now({ ...over, air: null })).toMatch(/so spells don't light the ground\./);
});

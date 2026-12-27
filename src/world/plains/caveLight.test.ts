import { expect, test } from "vitest";
import { CAVE_REACH, PUDDLE_MS } from "../../../shared/plains";
import { CAVE_LIGHT, caveFieldOf, castOpacity, lampGlow, lightAt, lightsOf, litShare, nameOpacity, puddleGlow, spellLightsOf } from "./caveLight";
import { darkSceneOf, darkTestField, darkTestView } from "./darkTest";

const NOW = 1_000_000;
const REACH = CAVE_LIGHT.normal.reach;
const lit = (x: number, z: number, glow = 1) => ({ x, z, reach: 4, glow });

test("a light is full in its middle, gone at its edge, and never gets brighter on the way out", () => {
  expect(litShare(0)).toBe(1);
  expect(litShare(0.5)).toBe(1);
  expect(litShare(1)).toBe(0);
  expect(litShare(3)).toBe(0);
  const shares = Array.from({ length: 50 }, (_, n) => litShare(n / 49));
  expect(shares).toEqual([...shares].sort((a, b) => b - a));
});

test("where lights meet, a spot is as lit as the brighter makes it, as the ground is drawn", () => {
  const spot = { x: 3, z: 0 };
  const near = lightAt([lit(0.5, 0)], spot);
  const far = lightAt([lit(6.4, 0)], spot);
  expect(near).toBeGreaterThan(far);
  expect(far).toBeGreaterThan(0);
  expect(lightAt([lit(6.4, 0), lit(0.5, 0)], spot)).toBe(near);
  expect(lightAt([], spot)).toBe(0);
  expect(lightAt([lit(3, 0, 0.5)], spot)).toBe(0.5);
});

test("a lit crystal burns full, flickers for its last 3 seconds and goes out; with the battery saver it is dimmer and steady", () => {
  const glows = (calm: boolean, left: readonly number[]) => left.map((ms) => lampGlow(NOW + ms, NOW, calm));
  expect(glows(false, [20_000, 3001, 0, -5])).toEqual([1, 1, 0, 0]);
  const last = Array.from({ length: 18 }, (_, n) => 100 + n * 160);
  expect(new Set(glows(false, last)).size).toBeGreaterThan(3);
  for (const glow of glows(false, last)) expect(glow).toBeGreaterThan(0.4);
  expect(new Set(glows(true, last)).size).toBe(1);
  expect(glows(true, [2900])[0]).toBeLessThan(1);
});

test("something in the dark is a faint shape with no name, and all there in the light", () => {
  const { cast } = CAVE_LIGHT.normal;
  expect(castOpacity(0, cast, false)).toBe(0.25);
  expect(castOpacity(1, cast, false)).toBe(1);
  expect(nameOpacity(0, false)).toBe(0);
  expect(nameOpacity(0.2, false)).toBe(0);
  expect(nameOpacity(1, false)).toBe(1);
  expect(castOpacity(0, CAVE_LIGHT.bright.cast, false)).toBe(0.7);
});

test("with the battery saver something is seen or it isn't, with nothing between", () => {
  const seen = Array.from({ length: 21 }, (_, n) => castOpacity(n / 20, 0.25, true));
  expect(new Set(seen)).toEqual(new Set([0.25, 1]));
  const named = Array.from({ length: 21 }, (_, n) => nameOpacity(n / 20, true));
  expect(named.map((n) => n === 1)).toEqual(seen.map((n) => n === 1));
});

test("everyone carries the same light, and an unlit crystal gives none", () => {
  const lightsIn = (asked: string) => {
    const scene = darkSceneOf(asked);
    return lightsOf(darkTestField(scene, 0), darkTestView(scene, NOW, false), REACH, false);
  };
  expect(lightsIn("alone")).toHaveLength(1);
  expect(lightsIn("friends").map((light) => light.reach)).toEqual([REACH, REACH]);
  expect(lightsIn("crystal").map((light) => light.reach)).toEqual([4.5, REACH]);
  expect(lightsIn("six")).toHaveLength(6);
  expect(lightsIn("no such scene")).toHaveLength(1);
});

test("a friend's light shows you the monster beside them", () => {
  const scene = darkSceneOf("friends");
  const view = darkTestView(scene, NOW, false);
  const beside = view.monsters.find((m) => m.id === 2);
  if (!beside) throw new Error("the scene has no monster beside the friend");
  const field = darkTestField(scene, 0);
  expect(lightAt(lightsOf(field, view, REACH, false), beside)).toBeGreaterThan(0.9);
  expect(lightAt(lightsOf(field, { ...view, others: [] }, REACH, false), beside)).toBeLessThan(0.3);
});

test("The Caverns 1's dark: its crystals, lit until the room says, and the daylight at its mouth, always lit; no dark elsewhere", () => {
  const picture = 0;
  expect(caveFieldOf("desert1", picture)).toBeNull();
  const field = caveFieldOf("caverns1", picture);
  if (!field) throw new Error("caverns1 is dark");
  expect(field.lamps.map((lamp) => [lamp.kind, lamp.reach])).toEqual([
    ["crystal", CAVE_REACH.crystal],
    ["crystal", CAVE_REACH.crystal],
    ["crystal", CAVE_REACH.crystal],
    ["daylight", 4.8],
  ]);
  const view = { ...darkTestView("alone", NOW, false), lit: { [field.lamps[1].id]: NOW + 5000 } };
  expect(field.litUntil(view)).toEqual([0, NOW + 5000, 0, Number.POSITIVE_INFINITY]);
  expect(field.litUntil({ ...view, lit: undefined })).toEqual([0, 0, 0, Number.POSITIVE_INFINITY]);
  expect(lightsOf(field, view, REACH, false).map((light) => light.reach)).toEqual([CAVE_REACH.crystal, 4.8, REACH]);
});

test("a beaten glow-worm's puddle lights 2.5 units for 8 seconds, going out as a crystal does", () => {
  const field = darkTestField("alone", 0, true);
  const puddle = { id: 1, kind: "puddle" as const, x: 4, z: 1, at: NOW };
  const view = (now: number) => ({ ...darkTestView("alone", now, false), effects: [puddle] });
  const puddles = (now: number) => lightsOf(field, view(now), REACH, false).filter((light) => light.x === puddle.x && light.z === puddle.z);
  expect(puddles(NOW + 1000)).toEqual([{ x: 4, z: 1, reach: CAVE_REACH.puddle, glow: 1 }]);
  expect(puddleGlow(puddle, NOW + PUDDLE_MS - 1000, false)).toBeLessThan(1);
  expect(puddles(NOW + PUDDLE_MS)).toEqual([]);
});

const spell = (x: number, glow: number) => ({ ...lit(x, 0, glow), tint: "ember" as const });

test("the six brightest spells light the dark, never past full, and a light painted on the ground adds none", () => {
  const view = { ...darkTestView("alone", NOW, false), effects: [] };
  const spells = spellLightsOf([spell(19, 1.4), { ...spell(5, 0.9), painted: true as const }, ...[0.8, 0.7, 0.6, 0.5, 0.4, 0.3].map((glow, n) => spell(n, glow))], view);
  expect(spells).toEqual([lit(19, 0), ...[0.8, 0.7, 0.6, 0.5, 0.4].map((glow, n) => lit(n, 0, glow))]);
  const field = darkTestField("alone", 0);
  expect(lightAt(lightsOf(field, view, REACH, false), { x: 19, z: 0 })).toBe(0);
  expect(lightAt(lightsOf(field, view, REACH, false, spells), { x: 19, z: 0 })).toBe(1);
});

test("the Crystal Spider's lights out halves how far a spell lights the dark, as it does your own light, until it is over", () => {
  const view = darkTestView("alone", NOW, false);
  const reachIn = (dimmedUntil: number | undefined) => spellLightsOf([spell(0, 1)], { me: { ...view.me, dimmedUntil }, now: NOW })[0].reach;
  expect([undefined, NOW + 1, NOW].map(reachIn)).toEqual([4, 2, 4]);
});

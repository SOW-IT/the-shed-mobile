import { expect, test } from "vitest";
import { CAVE_LIGHT, castOpacity, lampGlow, lightAt, lightsOf, litShare, nameOpacity } from "./caveLight";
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

import { basename } from "node:path";
import { expect, it, test, vi } from "vitest";
import { LOOKS } from "../../../scripts/lib/plainsMoods.mjs";
import { PLAINS, type MonsterKind, type PlainsMap } from "../../../shared/plains";

// Metro turns a required picture into a number; here it is its own name, and one that isn't there still throws.
vi.hoisted(() => {
  for (const end of [".webp", ".png", ".jpg"])
    require.extensions[end] = (module) => {
      module.exports = module.filename;
    };
});
vi.mock("@shared/plains", () => import("../../../shared/plains"));

const { MAP_MOODS } = await import("./mapMoods");
const { MONSTER_ART } = await import("./plainsArt");

const lit = (Object.keys(MAP_MOODS) as PlainsMap[]).map((map) => {
  const mood = MAP_MOODS[map];
  if (!mood) throw new Error(`${map} has no mood`);
  return { map, mood };
});
const named = (picture: unknown) => basename(String(picture), ".webp");

/** Every picture in an entry, by name. */
const picturesIn = (value: unknown): string[] => (typeof value === "string" ? (value.endsWith(".webp") ? [named(value)] : []) : value !== null && typeof value === "object" ? Object.values(value).flatMap(picturesIn) : []);

it("lights The Mountains 3 alone, as dusk", () => {
  expect(lit.map(({ map }) => map)).toEqual(["mountains3"]);
  expect(MAP_MOODS.mountains3?.dusk).toBe(true);
});

test.each(lit)("$map has a picture for each monster, its boss and each kind of tree there", ({ map, mood }) => {
  const { monsters, boss, trees } = PLAINS[map];
  const kinds: MonsterKind[] = [...monsters, ...(boss ? [boss.kind] : [])];
  for (const kind of kinds) {
    expect(mood.monsters[kind], kind).toBeDefined();
    expect(mood.monsters[kind]?.flying !== undefined, `${kind} in the air`).toBe(MONSTER_ART[kind].flying !== undefined);
  }
  for (const { kind } of trees) expect(mood.trees[kind], kind).toBeDefined();
});

test.each(lit)("$map's air always blows right and down, which its tiles need to go round", ({ mood }) => {
  for (const { wind } of [mood.air.near, mood.air.far]) expect(Math.min(wind.x, wind.y)).toBeGreaterThan(0);
});

it("draws just what the bake makes", () => {
  const baked = Object.values(LOOKS).flatMap(({ prefix, fields, standing, dying, trees, air }) => [
    ...fields,
    ...[...standing.flatMap((name) => ["sun-left", "sun-right", "lit-left", "lit-right"].map((end) => `${name}-${end}`)), ...dying, ...trees, `${air}-near`, `${air}-far`, ...["ember", "arcane", "holy", "frost", "heal"].map((tint) => `glow-${tint}`)].map((name) => prefix + name),
  ]);
  expect([...new Set(lit.flatMap(({ mood }) => picturesIn(mood)))].sort()).toEqual([...new Set(baked)].sort());
});

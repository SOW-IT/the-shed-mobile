import { describe, expect, test } from "vitest";
import { addFighter, arrivalSpot, HUNTING_MAPS, isBossKind, isMiniKind, MONSTERS, newField, newFighter, PLAINS, removeFighter, type Field, type Monster, type MonsterKind, type PlainsMap } from "./plains";

const T0 = 1_000_000;
const arrival = (map: PlainsMap) => arrivalSpot(map, PLAINS[map].portals[0].to);
const enter = (map: PlainsMap, level: number, seed = 5) => {
  const field = newField(map, T0, seed);
  field.miniAt = null;
  addFighter(field, newFighter("me", { level, exp: 0 }, arrival(map), T0));
  return field;
};
const swapped = (m: Monster) => !isBossKind(m.kind) && !isMiniKind(m.kind) && MONSTERS[m.kind].pack === undefined && MONSTERS[m.kind].drain === undefined;
const byGap = (field: Field, at: { x: number; z: number }) => field.monsters.filter(swapped).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z));
const levelsAway = (kind: MonsterKind, level: number) => Math.abs(MONSTERS[kind].level - level);
const bands = (map: PlainsMap) => [PLAINS[map].recommended[0], PLAINS[map].recommended[1] ?? PLAINS[map].recommended[0]];

describe("the monsters of your level stand nearest where you come in (Daniel, 28 Dec 2026: \"make the default spawn more monsters on your level first when entering a map\")", () => {
  test("on every map, alone at either end of its band, the nearer a monster stands the nearer its kind is to your level", () => {
    for (const map of HUNTING_MAPS) {
      for (const level of bands(map)) {
        const gaps = byGap(enter(map, level), arrival(map)).map((m) => levelsAway(m.kind, level));
        expect(gaps, `${map} at Lv. ${level}`).toEqual([...gaps].sort((a, b) => a - b));
      }
    }
  });

  test("only which kind stands where changes: at either end of a band the monsters have the same ids and spots, and the room's random draws are the same", () => {
    for (const map of HUNTING_MAPS.filter((each) => PLAINS[each].monsters.every((kind) => MONSTERS[kind].pack === undefined))) {
      const [low, high] = bands(map).map((level) => enter(map, level));
      expect(high.monsters.map(({ id, x, z }) => ({ id, x, z })), map).toEqual(low.monsters.map(({ id, x, z }) => ({ id, x, z })));
      expect(high.seed, map).toBe(low.seed);
    }
  });

  test("someone joining moves only the monsters added for them: the ones already there keep their kinds", () => {
    const map: PlainsMap = "mountains1";
    const [low, high] = bands(map);
    const field = enter(map, low);
    const there = field.monsters.map(({ id, kind }) => ({ id, kind }));
    addFighter(field, newFighter("p1", { level: high, exp: 0 }, arrival(map), T0));
    expect(field.monsters.slice(0, there.length).map(({ id, kind }) => ({ id, kind }))).toEqual(there);
    const theirs = field.monsters.slice(there.length).filter(swapped).sort((a, b) => Math.hypot(a.x - arrival(map).x, a.z - arrival(map).z) - Math.hypot(b.x - arrival(map).x, b.z - arrival(map).z));
    const gaps = theirs.map((m) => levelsAway(m.kind, high));
    expect(new Set(gaps).size).toBeGreaterThan(1);
    expect(gaps).toEqual([...gaps].sort((a, b) => a - b));
  });

  test("walking onto an empty map, a hurt monster or one still chasing keeps its kind", () => {
    const map: PlainsMap = "desert1";
    const [low, high] = bands(map);
    const field = enter(map, high);
    removeFighter(field, "me");
    const [hurt, chasing] = byGap(field, arrival(map)).slice(-2);
    hurt.hp -= 1;
    chasing.chasing = "gone";
    const kinds = [hurt.kind, chasing.kind];
    addFighter(field, newFighter("me", { level: low, exp: 0 }, arrival(map), T0));
    expect([hurt.kind, chasing.kind]).toEqual(kinds);
    expect(field.monsters).toEqual(expect.arrayContaining([hurt, chasing]));
  });
});

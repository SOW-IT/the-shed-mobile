import { describe, expect, test } from "vitest";
import { addFighter, advance, HUNTING_MAPS, leanedShares, MONSTER_SET, monsterSetOf, MONSTERS, newField, newFighter, PLAINS, sharesHere, unseenBy, type Field, type MonsterKind, type PlainsMap } from "./plains";

const T0 = 1_000_000;
const regular = (field: Field) => field.monsters.filter((m) => PLAINS[field.map].monsters.includes(m.kind));
const countOf = (field: Field) => {
  const counts = new Map<MonsterKind, number>();
  for (const m of regular(field)) counts.set(m.kind, (counts.get(m.kind) ?? 0) + 1);
  return counts;
};
const spread = (map: PlainsMap) => new Set(PLAINS[map].monsters.map((kind) => MONSTERS[kind].level)).size > 1;
const MAPS = HUNTING_MAPS.filter((map) => !PLAINS[map].dungeon && new Set(PLAINS[map].monsters).size > 1 && spread(map));
const enter = (map: PlainsMap, level: number, seed = 3) => {
  const field = newField(map, T0, seed);
  addFighter(field, newFighter("me", { level, exp: 0 }, PLAINS[map].start, T0));
  return field;
};
const nearest = (map: PlainsMap, level: number) => {
  const kinds = [...new Set(PLAINS[map].monsters)];
  const least = Math.min(...kinds.map((kind) => Math.abs(MONSTERS[kind].level - level)));
  return kinds.filter((kind) => Math.abs(MONSTERS[kind].level - level) === least);
};
const killAll = (field: Field, times: number) => {
  for (let n = 0; n < times; n++) {
    const [m] = regular(field);
    field.monsters = field.monsters.filter((other) => other !== m);
    field.owed.push(m.kind);
    field.respawns.push(field.now);
    advance(field, field.now + 50);
  }
};

describe("the first monsters on a map lean to the kinds nearest your level", () => {
  test("the lean keeps the map's number and one of every kind, and gives the nearest kind more", () => {
    const shares = new Map<MonsterKind, number>([["green-snail", 6], ["blue-snail", 3], ["red-snail", 3]]);
    const leaned = leanedShares(shares, MONSTERS["red-snail"].level);
    expect([...leaned.values()].reduce((a, b) => a + b, 0)).toBe(12);
    expect(Math.min(...leaned.values())).toBeGreaterThanOrEqual(1);
    expect(leaned.get("red-snail") ?? 0).toBeGreaterThan(3);
    expect(leanedShares(new Map([["green-snail", 5]]), 40)).toEqual(new Map([["green-snail", 5]]));
  });

  test.each(MAPS)("%s: entering at either end of its levels fills the usual number, every kind there, the nearest ones first", (map) => {
    const levels = PLAINS[map].monsters.map((kind) => MONSTERS[kind].level);
    for (const level of [Math.min(...levels), Math.max(...levels)]) {
      const field = enter(map, level);
      const counts = countOf(field);
      const usual = sharesHere(field);
      expect(regular(field).length, `${map} Lv. ${level}`).toBe([...usual.values()].reduce((a, b) => a + b, 0));
      for (const [kind, share] of usual) if (share > 0) expect(counts.get(kind) ?? 0, `${map} Lv. ${level} ${kind}`).toBeGreaterThanOrEqual(1);
      const near = nearest(map, level);
      const nearNow = near.reduce((sum, kind) => sum + (counts.get(kind) ?? 0), 0);
      const nearUsual = near.reduce((sum, kind) => sum + (usual.get(kind) ?? 0), 0);
      expect(nearNow, `${map} Lv. ${level}`).toBeGreaterThanOrEqual(nearUsual);
    }
  });

  test.each(MAPS.slice(0, 6))("%s: far above or below its monsters, it still fills as usual", (map) => {
    for (const level of [1, 75]) {
      const field = enter(map, level);
      expect(regular(field).length).toBe([...sharesHere(field).values()].reduce((a, b) => a + b, 0));
      for (const [kind, share] of sharesHere(field)) if (share > 0) expect(regular(field).some((m) => m.kind === kind), `${map} Lv. ${level} ${kind}`).toBe(true);
    }
  });

  test("respawns go back to the map's usual mix", () => {
    const map = MAPS[0];
    const levels = PLAINS[map].monsters.map((kind) => MONSTERS[kind].level);
    const field = enter(map, Math.max(...levels));
    killAll(field, 200);
    expect(countOf(field)).toEqual(sharesHere(field));
  });

  test("a party leans to its lowest level; someone else on the map doesn't count", () => {
    const map = MAPS[0];
    const kinds = [...new Set(PLAINS[map].monsters)].sort((a, b) => MONSTERS[a].level - MONSTERS[b].level);
    const low = MONSTERS[kinds[0]].level;
    const high = MONSTERS[kinds[kinds.length - 1]].level;
    const party = { id: "p", leader: "low", members: ["low", "high"] };
    const field = newField(map, T0, 3);
    addFighter(field, { ...newFighter("low", { level: low, exp: 0 }, PLAINS[map].start, T0), party });
    addFighter(field, { ...newFighter("high", { level: high, exp: 0 }, PLAINS[map].start, T0), party });
    const stranger = newField(map, T0, 3);
    addFighter(stranger, newFighter("low", { level: low, exp: 0 }, PLAINS[map].start, T0));
    addFighter(stranger, newFighter("high", { level: high, exp: 0 }, PLAINS[map].start, T0));
    expect((countOf(field).get(kinds[0]) ?? 0)).toBeGreaterThanOrEqual(countOf(stranger).get(kinds[0]) ?? 0);
    expect((countOf(field).get(kinds[kinds.length - 1]) ?? 0)).toBeLessThanOrEqual(countOf(stranger).get(kinds[kinds.length - 1]) ?? 0);
  });
});

describe("phones on different monster sets on one map", () => {
  const map = HUNTING_MAPS.find((one) => PLAINS[one].monsters.some((kind) => monsterSetOf(kind) === MONSTER_SET));
  test("an older phone there doesn't keep the newest monsters out for a phone that can fight them, whoever came first", () => {
    if (!map) throw new Error("a map has the newest set");
    const newestKinds = PLAINS[map].monsters.filter((kind) => monsterSetOf(kind) === MONSTER_SET);
    const level = MONSTERS[newestKinds[0]].level;
    for (const oldFirst of [true, false]) {
      const field = newField(map, T0, 5);
      const old = { ...newFighter("old", { level, exp: 0 }, PLAINS[map].start, T0), unseen: unseenBy("9.9.9", true, true, 0) };
      const fresh = { ...newFighter("new", { level, exp: 0 }, PLAINS[map].start, T0), unseen: unseenBy("9.9.9", true, true, MONSTER_SET) };
      for (const f of oldFirst ? [old, fresh] : [fresh, old]) addFighter(field, f);
      killAll(field, 60);
      for (const kind of newestKinds) expect(regular(field).some((m) => m.kind === kind), `${kind}, old phone ${oldFirst ? "first" : "second"}`).toBe(true);
    }
  });
});

import { describe, expect, test } from "vitest";
import { addFighter, advance, HUNTING_MAPS, leanedShares, MONSTER_SET, monsterSetOf, MONSTERS, nearestKinds, newField, newFighter, PLAINS, sharesHere, unseenBy, type Field, type Fighter, type MonsterKind, type PlainsMap } from "./plains";

const T0 = 1_000_000;
const regular = (field: Field) => field.monsters.filter((m) => PLAINS[field.map].monsters.includes(m.kind));
const countOf = (field: Field) => {
  const counts = new Map<MonsterKind, number>();
  for (const m of regular(field)) counts.set(m.kind, (counts.get(m.kind) ?? 0) + 1);
  return counts;
};
const sum = (shares: Map<MonsterKind, number>) => [...shares.values()].reduce((a, b) => a + b, 0);
const middle = (map: PlainsMap) => {
  const [low, high] = PLAINS[map].recommended;
  return Math.floor((low + (high ?? low)) / 2);
};
const enter = (map: PlainsMap, level: number, seed = 3, extra: Partial<Fighter> = {}) => {
  const field = newField(map, T0, seed);
  field.miniAt = null;
  addFighter(field, { ...newFighter("me", { level, exp: 0 }, PLAINS[map].start, T0), ...extra });
  return field;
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
const MAPS = HUNTING_MAPS.filter((map) => !PLAINS[map].dungeon && new Set(PLAINS[map].monsters).size > 1);

describe("the lean", () => {
  test("moves places from the far kinds with the most to the nearest, never taking a far kind below one, to half as many again as the nearest had, and at least one more", () => {
    const shares = new Map<MonsterKind, number>([["green-snail", 6], ["blue-snail", 3], ["red-snail", 3]]);
    expect(leanedShares(shares, MONSTERS["red-snail"].level)).toEqual(new Map([["green-snail", 4], ["blue-snail", 3], ["red-snail", 5]]));
    expect(leanedShares(new Map([["green-snail", 4], ["sprout", 1]]), MONSTERS.sprout.level)).toEqual(new Map([["green-snail", 3], ["sprout", 2]]));
    expect(leanedShares(new Map([["green-snail", 1], ["sprout", 1]]), MONSTERS.sprout.level)).toEqual(new Map([["green-snail", 1], ["sprout", 1]]));
    expect(leanedShares(new Map([["green-snail", 5]]), 40)).toEqual(new Map([["green-snail", 5]]));
  });

  test.each(MAPS)("%s: at every level, the total stays, the nearest kinds never lose and the far ones never gain", (map) => {
    for (let level = 1; level <= 75; level += 2) {
      for (const people of [1, 2, 4]) {
        const field = newField(map, T0, 1);
        for (let n = 0; n < people; n++) field.fighters[`p${n}`] = newFighter(`p${n}`, { level, exp: 0 }, PLAINS[map].start, T0);
        const usual = sharesHere(field);
        const leaned = leanedShares(usual, level);
        const near = nearestKinds([...usual.keys()], level);
        expect(sum(leaned), `${map} Lv. ${level}`).toBe(sum(usual));
        for (const [kind, places] of usual) {
          if (near.includes(kind)) expect(leaned.get(kind) ?? 0).toBeGreaterThanOrEqual(places);
          else expect(leaned.get(kind) ?? 0).toBeLessThanOrEqual(places);
          if (places > 0) expect(leaned.get(kind) ?? 0, `${map} Lv. ${level} ${kind}`).toBeGreaterThanOrEqual(1);
        }
      }
    }
  });
});

describe("coming into a map", () => {
  test.each([
    ["plains2", "ladybug"],
    ["ruins2", "scarab"],
    ["plains3", "stump"],
  ] as const)("%s at its middle level: the first fill is the leaned one, more %s than usual", (map, kind) => {
    const field = enter(map, middle(map));
    const usual = sharesHere(field);
    expect(countOf(field).get(kind) ?? 0).toBeGreaterThan(usual.get(kind) ?? 0);
    expect(countOf(field)).toEqual(new Map([...leanedShares(usual, middle(map))].filter(([, places]) => places > 0)));
  });

  test.each([
    ["plains2", "ladybug"],
    ["ruins2", "scarab"],
    ["plains3", "stump"],
  ] as const)("%s: the nearest kind stands nearest where you come in: the closest of the first monsters are all it", (map, kind) => {
    for (let seed = 1; seed <= 6; seed++) {
      const field = enter(map, middle(map), seed);
      const me = field.fighters.me;
      const all = regular(field).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
      const ours = all.filter((m) => m.kind === kind).length;
      expect(all.slice(0, ours).map((m) => m.kind), `seed ${seed}`).toEqual(Array.from({ length: ours }, () => kind));
      expect(all.slice(0, ours).every((m) => m.hp === MONSTERS[kind].hp)).toBe(true);
    }
  });

  test.each(MAPS.slice(0, 8))("%s: far above or below its monsters, it still fills its usual number with every kind it holds", (map) => {
    for (const level of [1, 75]) {
      const field = enter(map, level);
      expect(regular(field).length).toBe(sum(sharesHere(field)));
      for (const [kind, places] of sharesHere(field)) if (places > 0) expect(regular(field).some((m) => m.kind === kind), `${map} Lv. ${level} ${kind}`).toBe(true);
    }
  });

  test("respawns go back to the map's usual mix", () => {
    const field = enter("ruins2", middle("ruins2"));
    expect(countOf(field)).not.toEqual(new Map([...sharesHere(field)].filter(([, places]) => places > 0)));
    killAll(field, 200);
    expect(countOf(field)).toEqual(new Map([...sharesHere(field)].filter(([, places]) => places > 0)));
  });

  test("a party leans to its lowest level; a stranger on the map doesn't count", () => {
    const map = "ruins2";
    const low = MONSTERS.skeleton.level;
    const high = MONSTERS.gargoyle.level;
    const party = { id: "p", leader: "low", members: ["low", "high"] };
    const together = newField(map, T0, 3);
    addFighter(together, { ...newFighter("low", { level: low, exp: 0 }, PLAINS[map].start, T0), party });
    addFighter(together, { ...newFighter("high", { level: high, exp: 0 }, PLAINS[map].start, T0), party });
    const strangers = newField(map, T0, 3);
    addFighter(strangers, newFighter("low", { level: low, exp: 0 }, PLAINS[map].start, T0));
    addFighter(strangers, newFighter("high", { level: high, exp: 0 }, PLAINS[map].start, T0));
    expect(countOf(together).get("skeleton") ?? 0).toBeGreaterThan(countOf(strangers).get("skeleton") ?? 0);
    expect(countOf(together).get("gargoyle") ?? 0).toBeLessThanOrEqual(countOf(strangers).get("gargoyle") ?? 0);
  });

  test("it leans only to kinds everyone on the map can fight: an older phone gets no fewer it can fight", () => {
    const map = "ruins2";
    const old = unseenBy("9.9.9", true, true, 0);
    const field = enter(map, MONSTERS.scarab.level, 3, { unseen: old });
    const fought = regular(field).filter((m) => !old.includes(m.kind)).length;
    expect(fought).toBeGreaterThanOrEqual(sum(sharesHere(field)));
    expect(countOf(field).get("scarab") ?? 0).toBe(0);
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

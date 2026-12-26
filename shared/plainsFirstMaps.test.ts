import { describe, expect, test } from "vitest";
import {
  gaitLift,
  gaitPace,
  gaitTilt,
  MONSTER_SET,
  monsterSetOf,
  MONSTERS,
  PLAINS,
  PLAINS_MAPS,
  questExp,
  questsOn,
  QUESTS,
  SET_KINDS,
  spoilPrice,
  unseenBy,
  type MonsterKind,
} from "./plains";

const NEW: readonly { kind: MonsterKind; level: number; map: "plains1" | "plains2" | "plains3"; below: MonsterKind; above: MonsterKind }[] = [
  { kind: "sprout", level: 2, map: "plains1", below: "green-snail", above: "blue-snail" },
  { kind: "ladybug", level: 4, map: "plains2", below: "blue-snail", above: "red-snail" },
  { kind: "hedgehog", level: 6, map: "plains2", below: "red-snail", above: "stump" },
  { kind: "leaf-pile", level: 8, map: "plains3", below: "stump", above: "mushroom" },
];

const levelsOn = (map: "plains1" | "plains2" | "plains3") => [...new Set(PLAINS[map].monsters.map((kind) => MONSTERS[kind].level))].sort((a, b) => a - b);

describe("a monster for every level of The Plains 1 to 3", () => {
  test("Lv. 2, 4, 6 and 8 each have their own monster, so every level from 1 to 9 has one", () => {
    expect(levelsOn("plains1")).toEqual([1, 2]);
    expect(levelsOn("plains2")).toEqual([3, 4, 5, 6]);
    expect(levelsOn("plains3")).toEqual([5, 7, 8]);
    const levels = new Set(PLAINS_MAPS.flatMap((map) => PLAINS[map].monsters.map((kind) => MONSTERS[kind].level)));
    for (let level = 1; level <= 9; level++) expect(levels.has(level), `Lv. ${level}`).toBe(true);
    for (const { kind, map } of NEW) expect(PLAINS_MAPS.filter((one) => PLAINS[one].monsters.includes(kind))).toEqual([map]);
  });

  test.each(NEW)("the $kind sits between the $below and the $above: HP, touch and EXP on the same curves, spoils no likelier than either, and 1 coin", ({ kind, level, below, above }) => {
    const [low, me, high] = [below, kind, above].map((one) => MONSTERS[one]);
    expect(me.level).toBe(level);
    for (const pick of [(m: typeof me) => m.hp, (m: typeof me) => m.exp, (m: typeof me) => m.touch.min, (m: typeof me) => m.touch.max]) {
      expect(pick(me)).toBeGreaterThan(pick(low));
      expect(pick(me)).toBeLessThan(pick(high));
    }
    expect(me.spoil.chance).toBeLessThanOrEqual(Math.min(low.spoil.chance, high.spoil.chance));
    expect(spoilPrice(me.spoil.id)).toBe(1);
    expect(me.chaseSpeed).toBeLessThanOrEqual(MONSTERS["green-snail"].chaseSpeed);
  });

  test("each only touches, as every monster below Lv. 16 does: no move, no stomp", () => {
    for (const { kind } of NEW) expect([MONSTERS[kind].move, MONSTERS[kind].moves, MONSTERS[kind].stomp]).toEqual([undefined, undefined, undefined]);
  });

  test("each walks its own way, a gait no other monster has, and keeps its own speed on average", () => {
    const gaits = NEW.map(({ kind }) => MONSTERS[kind].gait);
    expect(new Set(gaits).size).toBe(4);
    for (const [kind, spec] of Object.entries(MONSTERS)) if (!NEW.some((one) => one.kind === kind)) expect(gaits).not.toContain(spec.gait);
    for (const { kind } of NEW) {
      const samples = Array.from({ length: 6000 }, (_, i) => gaitPace(kind, 0, i));
      expect(samples.reduce((a, b) => a + b, 0) / samples.length, kind).toBeCloseTo(1, 1);
    }
  });

  test("the sprout toddles, leaning one way then the other on every step; the ladybug patters in runs, then stops", () => {
    const at = (period: number, share: number) => period * 1000 + share * period;
    expect([0.25, 0.75].map((share) => Math.sign(gaitTilt("sprout", 0, at(900, share))))).toEqual([1, -1]);
    expect(gaitPace("sprout", 0, at(900, 0.4))).toBe(1);
    expect(gaitLift("sprout", 0, at(900, 0.25))).toBeCloseTo(1);
    expect(gaitPace("ladybug", 0, at(1500, 0.3))).toBeGreaterThan(1);
    expect([gaitPace("ladybug", 0, at(1500, 0.8)), gaitTilt("ladybug", 0, at(1500, 0.8)), gaitLift("ladybug", 0, at(1500, 0.3))]).toEqual([0, 0, 0]);
  });

  test("the hedgehog bustles, bobbing on quick steps, then stops; the leaf pile sits until a gust slides it on, puffed up and leaning", () => {
    const at = (period: number, share: number) => period * 1000 + share * period;
    expect(gaitLift("hedgehog", 0, at(1100, 0.075))).toBeCloseTo(1);
    expect(gaitTilt("hedgehog", 0, at(1100, 0.3))).toBe(0);
    expect([gaitPace("hedgehog", 0, at(1100, 0.9)), gaitLift("hedgehog", 0, at(1100, 0.9))]).toEqual([0, 0]);
    expect(gaitPace("leaf-pile", 0, at(2000, 0.175))).toBeGreaterThan(2);
    expect(gaitLift("leaf-pile", 0, at(2000, 0.175))).toBeGreaterThan(0.5);
    expect(gaitTilt("leaf-pile", 0, at(2000, 0.175))).toBeLessThan(-8);
    expect([gaitPace("leaf-pile", 0, at(2000, 0.6)), gaitLift("leaf-pile", 0, at(2000, 0.6)), gaitTilt("leaf-pile", 0, at(2000, 0.6))]).toEqual([0, 0, 0]);
  });
});

describe("the quests of The Plains 1 to 3", () => {
  test("keep their goals, coins and EXP: none asks for a new monster, and none is added", () => {
    expect(Object.fromEntries((["plains1", "plains2", "plains3"] as const).flatMap(questsOn).map((id) => [id, { goal: QUESTS[id].goal, coins: QUESTS[id].coins, exp: questExp(id) }]))).toEqual({
      "snail-trouble": { goal: { "green-snail": 12 }, coins: 0, exp: 95 },
      "more-snail-trouble": { goal: { "green-snail": 24 }, coins: 1, exp: 95 },
      "snail-season": { goal: { "green-snail": 40 }, coins: 1, exp: 95 },
      "feeling-blue": { goal: { "blue-snail": 12 }, coins: 0, exp: 190 },
      "still-feeling-blue": { goal: { "blue-snail": 20, "red-snail": 10 }, coins: 1, exp: 210 },
      "deep-blue": { goal: { "blue-snail": 30, "red-snail": 20 }, coins: 1, exp: 210 },
      stumped: { goal: { stump: 10 }, coins: 0, exp: 470 },
      "still-stumped": { goal: { stump: 20, "red-snail": 10 }, coins: 1, exp: 560 },
      "stumped-for-good": { goal: { stump: 25, "red-snail": 20 }, coins: 1, exp: 599 },
    });
  });
});

describe("phones from before them", () => {
  test("the four are the first set: a phone that doesn't say it in its hello never sees them, and one that does sees them all", () => {
    expect(MONSTER_SET).toBe(1);
    expect([...SET_KINDS].sort()).toEqual(NEW.map(({ kind }) => kind).sort());
    for (const kind of SET_KINDS) expect(monsterSetOf(kind)).toBe(1);
    expect(unseenBy("2.17.331", true, true)).toEqual(SET_KINDS);
    expect(unseenBy("2.17.331", true, true, MONSTER_SET)).toEqual([]);
  });
});

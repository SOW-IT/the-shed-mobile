import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  askCast,
  HIT_AT_MS,
  isBossKind,
  isMiniKind,
  maxHp,
  monstersFor,
  newField,
  newFighter,
  removeFighter,
  RESPAWN_MS,
  STEP_MS,
  type Field,
  type PlainsMap,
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
import { upgradeFrom } from "./plainsJobs";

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
  test("keep their EXP and pay no coins; the follow-ups climb through the new monsters, each keeping its old goal for older phones (28 Dec)", () => {
    expect(Object.fromEntries((["plains1", "plains2", "plains3"] as const).flatMap(questsOn).map((id) => [id, { goal: QUESTS[id].goal, ...("before" in QUESTS[id] ? { before: QUESTS[id].before } : {}), coins: QUESTS[id].coins, exp: questExp(id) }]))).toEqual({
      "snail-trouble": { goal: { "green-snail": 12 }, coins: 0, exp: 95 },
      "more-snail-trouble": { goal: { "green-snail": 15, sprout: 8 }, before: { "green-snail": 24 }, coins: 0, exp: 95 },
      "snail-season": { goal: { "green-snail": 24, sprout: 12 }, before: { "green-snail": 40 }, coins: 0, exp: 95 },
      "feeling-blue": { goal: { "blue-snail": 12 }, coins: 0, exp: 190 },
      "still-feeling-blue": { goal: { "blue-snail": 15, ladybug: 5, "red-snail": 10 }, before: { "blue-snail": 20, "red-snail": 10 }, coins: 0, exp: 210 },
      "deep-blue": { goal: { "blue-snail": 20, "red-snail": 15, hedgehog: 10 }, before: { "blue-snail": 30, "red-snail": 20 }, coins: 0, exp: 210 },
      stumped: { goal: { stump: 10 }, coins: 0, exp: 470 },
      "still-stumped": { goal: { "red-snail": 8, stump: 12, "leaf-pile": 8 }, before: { stump: 20, "red-snail": 10 }, coins: 0, exp: 560 },
      "stumped-for-good": { goal: { "red-snail": 12, stump: 18, "leaf-pile": 10 }, before: { stump: 25, "red-snail": 20 }, coins: 0, exp: 599 },
    });
  });
});

describe("phones from before them", () => {
  test("the four are the first set: a phone that doesn't say it in its hello never sees them, and one that does sees them all", () => {
    const first = SET_KINDS.filter((kind) => monsterSetOf(kind) === 1);
    expect([...first].sort()).toEqual(NEW.map(({ kind }) => kind).sort());
    expect(unseenBy("2.17.331", true, true)).toEqual(SET_KINDS);
    expect(unseenBy("2.17.331", true, true, 1)).toEqual(SET_KINDS.filter((kind) => monsterSetOf(kind) > 1));
    expect(unseenBy("2.17.331", true, true, MONSTER_SET)).toEqual([]);
  });
});

describe("a phone from before them is never left short of monsters it can fight", () => {
  const T0 = 1_000_000;
  const OLD = "2.17.331";
  const oldFighter = (id: string, at: { x: number; z: number }) => Object.assign(newFighter(id, { level: 30, exp: 0 }, at, T0), { unseen: unseenBy(OLD, true, true) });
  const listed = (kind: MonsterKind) => !isBossKind(kind) && !isMiniKind(kind);
  const counts = (field: Field, by: string) => {
    const regular = field.monsters.filter((m) => listed(m.kind));
    const seen = regular.filter((m) => !field.fighters[by]?.unseen?.includes(m.kind)).length;
    return { seen, hidden: regular.length - seen };
  };
  const roomOf = (map: PlainsMap, people: number) => {
    const field = newField(map, T0, 7);
    field.miniAt = null;
    field.bossAt = null;
    const start = PLAINS[map].start;
    addFighter(field, oldFighter("old", start));
    for (let i = 1; i < people; i++) addFighter(field, newFighter(`p${i}`, { level: 30, exp: 0 }, start, T0));
    advance(field, field.now + 5000);
    return field;
  };
  const beatOneSeen = (field: Field, by: string) => {
    const start = PLAINS[field.map].start;
    const me = field.fighters[by];
    Object.assign(me, { x: start.x, z: start.z, heading: 0, hp: maxHp(30), dead: false, lockedOn: null });
    const target = field.monsters.find((m) => listed(m.kind) && !me.unseen?.includes(m.kind));
    if (!target) return;
    Object.assign(target, { x: start.x, z: start.z + 1, hp: 1, bornAt: -Infinity, restUntil: Infinity, chasing: null, push: null, stunUntil: 0, moving: false, wanderTo: null });
    me.input.attack = true;
    advance(field, field.now + HIT_AT_MS + STEP_MS);
    me.input.attack = false;
  };

  test.each([
    ["plains1", 2],
    ["plains1", 4],
    ["plains1", 8],
    ["plains2", 2],
    ["plains2", 4],
    ["plains2", 8],
    ["plains3", 2],
    ["plains3", 4],
    ["plains3", 8],
  ] as const)("%s after %i people, everyone else gone: six minutes of hunting, and it always has a whole map's worth to fight", (map, people) => {
    const field = roomOf(map, people);
    for (let i = 1; i < people; i++) removeFighter(field, `p${i}`);
    const want = monstersFor(map, 1);
    const seen: number[] = [];
    for (let t = 0; t < 6 * 60_000; t += 3000) {
      beatOneSeen(field, "old");
      advance(field, field.now + 3000 - HIT_AT_MS - STEP_MS);
      seen.push(counts(field, "old").seen);
    }
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(want - 2);
    expect(seen.slice(-40).every((n) => n <= want)).toBe(true);
    advance(field, field.now + RESPAWN_MS + STEP_MS);
    expect(counts(field, "old").seen).toBe(want);
  });

  test("two older phones alone together have the two-person count to fight", () => {
    const field = newField("plains2", T0, 9);
    field.miniAt = null;
    for (const id of ["a", "b"]) addFighter(field, oldFighter(id, PLAINS.plains2.start));
    for (let t = 0; t < 2 * 60_000; t += 3000) {
      beatOneSeen(field, "a");
      advance(field, field.now + 3000 - HIT_AT_MS - STEP_MS);
    }
    advance(field, field.now + RESPAWN_MS + STEP_MS);
    expect(counts(field, "a").seen).toBe(monstersFor("plains2", 2));
  });

  test("with an updated phone there, nothing changes: the new monsters count and spawn as any; when it drops out and comes back, nothing goes and nothing extra comes", () => {
    const field = roomOf("plains1", 2);
    const total = () => field.monsters.filter((m) => listed(m.kind)).length;
    expect(total()).toBe(monstersFor("plains1", 2));
    expect(field.monsters.filter((m) => m.kind === "sprout")).toHaveLength(2);
    const there = field.monsters.map((m) => m.id);
    removeFighter(field, "p1");
    advance(field, field.now + 1000);
    expect(field.monsters.map((m) => m.id)).toEqual(there);
    addFighter(field, newFighter("p1", { level: 30, exp: 0 }, PLAINS.plains1.start, field.now));
    advance(field, field.now + 1000);
    expect(field.monsters.map((m) => m.id)).toEqual(there);
    expect(counts(field, "old")).toEqual({ seen: 6, hidden: 2 });
  });

  test("an older Warrior's War Cry turns the monsters it can see, not the ones it can't", () => {
    const field = newField("plains1", T0, 3);
    field.miniAt = null;
    advance(field, field.now + STEP_MS);
    field.monsters = field.monsters.filter((m) => m.kind === "sprout").slice(0, 1).concat(field.monsters.filter((m) => m.kind === "green-snail").slice(0, 1));
    field.respawns = [];
    field.owed = [];
    const [sprout, snail] = field.monsters;
    Object.assign(sprout, { x: 1, z: 1, chasing: null, restUntil: Infinity, bornAt: -Infinity });
    Object.assign(snail, { x: -1, z: 1, chasing: null, restUntil: Infinity, bornAt: -Infinity });
    const warrior = Object.assign(newFighter("w", { level: 30, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "warrior", [{ id: upgradeFrom("warcry") ?? "warcry", level: 10 }, { id: "warcry", level: 1 }]), { unseen: unseenBy(OLD, true, true) });
    addFighter(field, warrior);
    askCast(field, "w", "warcry", "cast", null);
    advance(field, field.now + STEP_MS);
    expect([sprout.chasing, snail.chasing]).toEqual([null, "w"]);
  });
});

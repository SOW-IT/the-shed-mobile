import { afterEach, describe, expect, test } from "vitest";
import {
  HIT_AT_MS,
  MONSTERS,
  PLAINS,
  HUNTING_MAPS, PLAINS_MAPS,
  RESPAWN_MS,
  STEP_MS,
  addFighter,
  advance,
  isBossKind,
  maxHp,
  monsterCount,
  monstersFor,
  monsterShares,
  newFighter,
  newField,
  type Field,
  type FieldEvent,
  type MonsterKind,
  type PlainsMap,
} from "./plains";

// Daniel, 7 Dec: "for an area control the different lvld mobs separately instead of it choosing randomly after
// killing a mob, because sometimes there's just one type of mob".

const T0 = 1_000_000;

const fieldOn = (map: PlainsMap, people = 1, seed = 7) => {
  const field = newField(map, T0, seed);
  // Only the ordinary ones: a mini boss takes no place of theirs (shared/plainsMinis.test.ts).
  field.miniAt = null;
  for (let i = 0; i < people; i++) addFighter(field, newFighter(i === 0 ? "me" : `p${i}`, { level: 30, exp: 0 }, { x: 0, z: 0 }, T0));
  return field;
};

const counts = (field: Field) => {
  const held = new Map<MonsterKind, number>();
  for (const m of field.monsters) if (!isBossKind(m.kind)) held.set(m.kind, (held.get(m.kind) ?? 0) + 1);
  return held;
};

/** By people, by how much of the map is ground (The Caverns 1 is 88% of a first-layout map) and by its `crowd`. */
const sharesFor = (field: Field) => monsterShares(field.map, monstersFor(field.map, Object.keys(field.fighters).length));

const kills = (events: FieldEvent[]) => events.filter((e): e is Extract<FieldEvent, { kind: "kill" }> => e.kind === "kill");

/** Kills the monster `id` with one swing: it stands in front of "me" on 1 hp, every other monster well away. */
const kill = (field: Field, id: number) => {
  const me = field.fighters.me;
  Object.assign(me, { x: 0, z: 0, heading: 0, hp: maxHp(30), dead: false, lockedOn: null });
  for (const m of field.monsters) {
    if (m.id === id) Object.assign(m, { x: 0, z: 1, hp: 1, restUntil: Infinity, bornAt: -Infinity, chasing: null, push: null, stunUntil: 0, moving: false, wanderTo: null });
    else Object.assign(m, { x: 10, z: -8, restUntil: Infinity, chasing: null, push: null, moving: false, wanderTo: null });
  }
  me.input.attack = true;
  const events = advance(field, field.now + HIT_AT_MS + STEP_MS);
  me.input.attack = false;
  const died = kills(events);
  expect(died.map((k) => k.monster)).toEqual([id]);
  return died[0].monsterKind;
};

const firstOf = (field: Field, kind: MonsterKind) => {
  const found = field.monsters.find((m) => m.kind === kind);
  if (!found) throw new Error(`no ${kind} on the field`);
  return found.id;
};

/** A small seeded random, so a run picks its victims the same way every time. */
const picker = (seed: number) => {
  let s = seed;
  return () => {
    s = (s * 1_103_515_245 + 12_345) % 2 ** 31;
    return s / 2 ** 31;
  };
};

const THREE_KINDS: readonly MonsterKind[] = ["red-snail", "stump", "mushroom"];
const listed = PLAINS.plains3.monsters;
afterEach(() => {
  PLAINS.plains3.monsters = listed;
});

describe("monster shares", () => {
  test("each map's kinds split its monsters by how often the map lists them, and always add up to the total", () => {
    for (const map of HUNTING_MAPS) {
      for (let people = 1; people <= 8; people++) {
        const want = monsterCount(people);
        const shares = monsterShares(map, want);
        expect([...shares.values()].reduce((a, b) => a + b, 0)).toBe(want);
        expect(new Set(shares.keys())).toEqual(new Set(PLAINS[map].monsters));
      }
    }
    expect(Object.fromEntries(monsterShares("plains1", 8))).toEqual({ "green-snail": 8 });
    // Two of one kind to one of the other: 8 is 5 and 3, 10 is 7 and 3, 12 is 8 and 4, 20 is 13 and 7.
    expect(Object.fromEntries(monsterShares("plains2", 8))).toEqual({ "blue-snail": 5, "red-snail": 3 });
    expect(Object.fromEntries(monsterShares("plains2", 10))).toEqual({ "blue-snail": 7, "red-snail": 3 });
    expect(Object.fromEntries(monsterShares("plains2", 12))).toEqual({ "blue-snail": 8, "red-snail": 4 });
    expect(Object.fromEntries(monsterShares("plains2", 20))).toEqual({ "blue-snail": 13, "red-snail": 7 });
    // An even three-way split gives the odd one to the kind listed first.
    PLAINS.plains3.monsters = THREE_KINDS;
    expect(Object.fromEntries(monsterShares("plains3", 8))).toEqual({ "red-snail": 3, stump: 3, mushroom: 2 });
  });

  test("a room's first fill has every kind, each at its share", () => {
    for (const map of PLAINS_MAPS) {
      for (const people of [1, 3]) {
        const field = fieldOn(map, people);
        expect(counts(field)).toEqual(sharesFor(field));
      }
    }
    PLAINS.plains3.monsters = THREE_KINDS;
    const field = fieldOn("plains3");
    expect(Object.fromEntries(counts(field))).toEqual({ "red-snail": 3, stump: 3, mushroom: 2 });
  });

  test("someone joining fills the new places by share, and after they leave kills bring the field back to the smaller shares", () => {
    const field = fieldOn("plains2");
    addFighter(field, newFighter("p1", { level: 30, exp: 0 }, { x: 0, z: 0 }, T0));
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 7, "red-snail": 3 });
    delete field.fighters.p1;
    // 7 and 3 is over the 5 and 3 one person gets: two blue kills aren't replaced.
    for (let i = 0; i < 2; i++) {
      kill(field, firstOf(field, "blue-snail"));
      advance(field, field.now + RESPAWN_MS + STEP_MS);
    }
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 5, "red-snail": 3 });
  });
});

describe("a kill brings back its own kind", () => {
  const longRun = (map: PlainsMap, people: number, seed: number) => {
    const field = fieldOn(map, people, seed);
    const shares = sharesFor(field);
    const pick = picker(seed);
    const killed: MonsterKind[] = [];
    const born: MonsterKind[] = [];
    let seen = new Set(field.monsters.map((m) => m.id));
    for (let round = 0; round < 300; round++) {
      // Kills come faster than respawns (about one a second against 4), so several are owed at once.
      // Bosses keep their own timer and aren't counted here.
      const regular = field.monsters.filter((m) => !isBossKind(m.kind));
      const kind = kill(field, regular[Math.floor(pick() * regular.length)].id);
      killed.push(kind);
      advance(field, field.now + 800 + Math.floor(pick() * 600));
      for (const m of field.monsters) if (!seen.has(m.id) && !isBossKind(m.kind)) born.push(m.kind);
      seen = new Set(field.monsters.map((m) => m.id));
      // Alive plus owed always holds each kind at its share.
      const held = counts(field);
      for (const owed of field.owed) held.set(owed, (held.get(owed) ?? 0) + 1);
      expect(held).toEqual(shares);
    }
    advance(field, field.now + RESPAWN_MS + STEP_MS);
    for (const m of field.monsters) if (!seen.has(m.id) && !isBossKind(m.kind)) born.push(m.kind);
    expect(counts(field)).toEqual(shares);
    // Respawns come in kill order, each the kind that died.
    expect(born).toEqual(killed);
  };

  test("300 kills on a two-kind map keep both kinds at their shares, alone or with others", () => {
    longRun("plains2", 1, 11);
    longRun("forest2", 3, 12);
    longRun("beach2", 2, 13);
  });

  test("300 kills on a three-kind map keep all three at their shares", () => {
    PLAINS.plains3.monsters = THREE_KINDS;
    longRun("plains3", 1, 21);
    longRun("plains3", 4, 22);
  });

  test("killing only one kind over and over never lets the other take its places", () => {
    const field = fieldOn("plains2");
    for (let i = 0; i < 100; i++) {
      expect(kill(field, firstOf(field, "red-snail"))).toBe("red-snail");
      const before = new Set(field.monsters.map((m) => m.id));
      advance(field, field.now + RESPAWN_MS + STEP_MS);
      expect(field.monsters.filter((m) => !before.has(m.id)).map((m) => m.kind)).toEqual(["red-snail"]);
    }
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 5, "red-snail": 3 });
  });

  test("a field left all one kind (a room from before shares) evens out as kills happen", () => {
    const field = fieldOn("plains2");
    for (const m of field.monsters) Object.assign(m, { kind: "blue-snail", hp: MONSTERS["blue-snail"].hp });
    field.owed = [];
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 8 });
    for (let i = 0; i < 3; i++) {
      kill(field, firstOf(field, "blue-snail"));
      advance(field, field.now + RESPAWN_MS + STEP_MS);
    }
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 5, "red-snail": 3 });
  });
});

import { describe, expect, test } from "vitest";
import {
  HIT_AT_MS,
  HUNTING_MAPS,
  MONSTERS,
  PLAINS,
  QUESTS,
  RESPAWN_MS,
  STEP_MS,
  addFighter,
  advance,
  isBossKind,
  isMiniKind,
  kindsNear,
  maxHp,
  monstersFor,
  nearLevelShares,
  newField,
  newFighter,
  questAccepted,
  questWantsOn,
  removeFighter,
  sharesHere,
  unseenBy,
  type Field,
  type FieldEvent,
  type Fighter,
  type MonsterKind,
  type PlainsMap,
} from "./plains";

const T0 = 1_000_000;

const kindsOf = (map: PlainsMap) => [...new Set(PLAINS[map].monsters)];
const levelsOf = (map: PlainsMap) => {
  const [low, high] = PLAINS[map].recommended;
  return Array.from({ length: (high ?? low) - low + 1 }, (_, i) => low + i);
};
const person = (id: string, level: number, over: Partial<Fighter> = {}): Fighter => ({ ...newFighter(id, { level, exp: 0 }, { x: 0, z: 0 }, T0), ...over });
const sum = (shares: Map<MonsterKind, number>) => [...shares.values()].reduce((a, b) => a + b, 0);
const away = (kind: MonsterKind, level: number) => Math.abs(MONSTERS[kind].level - level);

const fieldWith = (map: PlainsMap, people: readonly Fighter[], seed = 7) => {
  const field = newField(map, T0, seed);
  field.miniAt = null;
  field.bossAt = null;
  for (const f of people) addFighter(field, f);
  return field;
};
const regular = (field: Field) => field.monsters.filter((m) => !isBossKind(m.kind) && !isMiniKind(m.kind) && MONSTERS[m.kind].drain === undefined);
const kills = (events: FieldEvent[]) => events.filter((e): e is Extract<FieldEvent, { kind: "kill" }> => e.kind === "kill");

const beat = (field: Field, id: number) => {
  const me = field.fighters.me;
  const at = PLAINS[field.map].start;
  Object.assign(me, { ...at, heading: 0, hp: maxHp(me.level), dead: false, lockedOn: null });
  for (const m of field.monsters) {
    if (m.id === id) Object.assign(m, { x: at.x, z: at.z + 1, hp: 1, restUntil: Infinity, bornAt: -Infinity, chasing: null, push: null, stunUntil: 0, moving: false, wanderTo: null });
    else Object.assign(m, { x: at.x + 30, z: at.z + 30, restUntil: Infinity, chasing: null, push: null, moving: false, wanderTo: null });
  }
  me.input.attack = true;
  const events = advance(field, field.now + HIT_AT_MS + STEP_MS);
  me.input.attack = false;
  expect(kills(events).map((k) => k.monster)).toEqual([id]);
};
const beatAll = (field: Field, rounds: number) => {
  for (let i = 0; i < rounds; i++) {
    const next = regular(field)[0];
    if (next) beat(field, next.id);
    advance(field, field.now + RESPAWN_MS + 2000);
  }
};

const NOW = {
  plains1: [9, 9, 14, 20], plains2: [11, 11, 13, 19], plains3: [11, 11, 14, 21], forest1: [11, 11, 18, 24], forest2: [11, 11, 17, 24], forest3: [11, 11, 17, 24],
  beach1: [7, 7, 12, 18], beach2: [7, 7, 12, 16], highlands1: [11, 11, 16, 23], highlands2: [11, 11, 14, 21], highlands3: [11, 11, 15, 21],
  ruins1: [14, 14, 15, 22], ruins2: [14, 14, 17, 24], ruins3: [14, 14, 15, 22], mountains1: [14, 14, 22, 24], mountains2: [14, 14, 15, 22], mountains3: [14, 14, 19, 24],
  desert1: [14, 14, 21, 24], desert2: [14, 14, 21, 24], desert3: [14, 14, 17, 24], caverns1: [9, 9, 12, 18], caverns2: [14, 14, 20, 24], caverns3: [14, 14, 18, 24], caverns4: [14, 14, 20, 24],
  metro1: [9, 9, 15, 22], metro2: [11, 12, 21, 24], metro3: [11, 13, 23, 24], metro4: [9, 12, 22, 24], cloudtop: [9, 13, 22, 24],
  terraces1: [9, 12, 21, 24], terraces2: [9, 14, 24, 24], terraces3: [9, 13, 24, 24], terraces4: [9, 10, 18, 24], cloudtop2: [9, 12, 21, 24], cloudtop3: [9, 13, 23, 24],
} as Partial<Record<PlainsMap, readonly number[]>>;

describe("how many there are", () => {
  test.each(HUNTING_MAPS)("%s holds no more than before 1 Jan 2027 at 1, 2, 4 and 7 people, and 14 at most alone", (map) => {
    const people = [1, 2, 4, 7];
    const counts = people.map((n) => monstersFor(map, n));
    counts.forEach((count, i) => expect(count, `${map}, ${people[i]} people`).toBeLessThanOrEqual(NOW[map]?.[i] ?? 0));
    expect(counts[0]).toBeLessThanOrEqual(14);
    expect(counts[0]).toBeGreaterThan(0);
  });

  test("the count follows the ground and the people, not how many kinds a map lists", () => {
    expect([1, 2, 4, 7].map((people) => monstersFor("plains1", people))).toEqual([5, 8, 14, 20]);
    expect([1, 2, 4, 7].map((people) => monstersFor("desert1", people))).toEqual([8, 12, 21, 24]);
    expect([1, 2, 4, 7].map((people) => monstersFor("metro1", people))).toEqual([8, 9, 15, 22]);
  });
});

describe("alone, the kinds within a level of you, most of them the kind at your level", () => {
  test.each(HUNTING_MAPS)("%s at every level of its band", (map) => {
    const kinds = kindsOf(map);
    const want = monstersFor(map, 1);
    for (const level of levelsOf(map)) {
      const shares = nearLevelShares(kinds, want, [person("me", level)]);
      expect(sum(shares), `${map} Lv. ${level}`).toBe(want);
      const near = kinds.filter((kind) => away(kind, level) <= 1);
      const nearest = Math.min(...kinds.map((kind) => away(kind, level)));
      const allowed = near.length > 0 ? near : kinds.filter((kind) => away(kind, level) === nearest);
      for (const kind of shares.keys()) expect(allowed, `${map} Lv. ${level}: ${kind}`).toContain(kind);
      const own = kinds.filter((kind) => away(kind, level) === 0);
      if (own.length > 0) expect(own.reduce((total, kind) => total + (shares.get(kind) ?? 0), 0), `${map} Lv. ${level}`).toBeGreaterThan(want / 2);
    }
  });

  test("when two places for each quest monster fit exactly, each gets its two", () => {
    const shares = nearLevelShares(kindsOf("mountains2"), 6, [person("me", 43, { questWants: { [kindsOf("mountains2")[0]]: 9, [kindsOf("mountains2")[1]]: 1, [kindsOf("mountains2")[2]]: 1 } })]);
    for (const kind of kindsOf("mountains2").slice(0, 3)) expect(shares.get(kind), kind).toBe(2);
  });

  test("on The Plains 2 at Lv. 4: ladybugs mostly, then blue snails and red snails a level either side", () => {
    expect(Object.fromEntries(nearLevelShares(kindsOf("plains2"), 5, [person("me", 4)]))).toEqual({ ladybug: 3, "blue-snail": 1, "red-snail": 1 });
  });

  test("below a map's band you meet only its lowest kind, above it only its highest", () => {
    for (const map of HUNTING_MAPS) {
      const kinds = kindsOf(map);
      const levels = kinds.map((kind) => MONSTERS[kind].level);
      const [lowest, highest] = [Math.min(...levels), Math.max(...levels)];
      const below = nearLevelShares(kinds, monstersFor(map, 1), [person("me", Math.max(1, lowest - 5))]);
      const above = nearLevelShares(kinds, monstersFor(map, 1), [person("me", highest + 5)]);
      if (lowest > 6) for (const kind of below.keys()) expect(MONSTERS[kind].level, `${map} below`).toBe(lowest);
      for (const kind of above.keys()) expect(MONSTERS[kind].level, `${map} above`).toBe(highest);
    }
  });

  test("at a level no kind is within one of, the nearest kinds", () => {
    expect(kindsNear(["green-snail", "hedgehog"], { level: 3 })).toEqual({ own: ["green-snail"], beside: [] });
    expect(kindsNear(["green-snail", "hedgehog"], { level: 10 })).toEqual({ own: ["hedgehog"], beside: [] });
    expect(kindsNear(["mushroom", "slime"], { level: 10 })).toEqual({ own: ["mushroom", "slime"], beside: [] });
  });

  test("a room of its own fills up with only those kinds", () => {
    const field = fieldWith("mountains1", [person("me", 36)]);
    while (field.now < T0 + 30_000) advance(field, field.now + STEP_MS);
    for (const m of regular(field)) expect(away(m.kind, 36), m.kind).toBeLessThanOrEqual(1);
    expect(regular(field).length).toBe(monstersFor("mountains1", 1));
  });

  test("a phone that can't see a kind is given the ones it can", () => {
    const shares = nearLevelShares(kindsOf("mountains1"), 8, [person("old", 39, { unseen: ["marmot"] })]);
    expect([...shares.keys()]).toEqual(["wolf"]);
  });
});

describe("with more people, everyone's level counts", () => {
  test("two people at either end of a map each get their part near their own level", () => {
    const want = monstersFor("caverns4", 2);
    const shares = nearLevelShares(kindsOf("caverns4"), want, [person("a", 60), person("b", 65)]);
    expect(sum(shares)).toBe(want);
    const placesOf = (kinds: readonly MonsterKind[]) => kinds.reduce((total, kind) => total + (shares.get(kind) ?? 0), 0);
    expect(placesOf(["pangolin", "cave-wisp"])).toBe(Math.ceil(want / 2));
    expect(placesOf(["cave-toad", "stalagmite"])).toBe(Math.floor(want / 2));
    expect(shares.get("pangolin") ?? 0).toBeGreaterThan(shares.get("cave-wisp") ?? 0);
    expect(shares.get("stalagmite") ?? 0).toBeGreaterThan(shares.get("cave-toad") ?? 0);
  });

  test("the parts are fair whoever came first", () => {
    expect(nearLevelShares(kindsOf("plains1"), 8, [person("a", 1), person("b", 3)])).toEqual(nearLevelShares(kindsOf("plains1"), 8, [person("b", 3), person("a", 1)]));
  });
});

describe("a quest's monsters stay in reach", () => {
  test("a kind an unfinished quest still needs keeps two places, even far from your level", () => {
    const shares = nearLevelShares(kindsOf("caverns4"), 7, [person("me", 65, { questWants: { pangolin: 1 } })]);
    expect(shares.get("pangolin")).toBeGreaterThanOrEqual(2);
    expect(sum(shares)).toBe(7);
  });

  test("the monsters someone's quests still need take half their part, split by how many are left, and the rest is near their level", () => {
    const shares = nearLevelShares(kindsOf("caverns4"), 14, [person("me", 65, { questWants: { pangolin: 9, "cave-wisp": 3 } })]);
    expect(Object.fromEntries(shares)).toEqual({ pangolin: 5, "cave-wisp": 2, stalagmite: 5, "cave-toad": 2 });
    const none = nearLevelShares(kindsOf("caverns4"), 14, [person("me", 65)]);
    expect(Object.fromEntries(none)).toEqual({ stalagmite: 9, "cave-toad": 5 });
  });

  test("one place each when places are short", () => {
    const shares = nearLevelShares(kindsOf("caverns4"), 5, [person("me", 65, { questWants: { pangolin: 1, "cave-wisp": 1, spiderling: 1 } })]);
    expect([shares.get("pangolin"), shares.get("cave-wisp"), shares.get("spiderling")]).toEqual([1, 1, 1]);
    expect(sum(shares)).toBe(5);
  });

  test("the room reads the kinds from the quests it was given: taken, not ready, not claimed, and only what is still to beat", () => {
    const taken = questAccepted("sting-operation", T0, true);
    const goal = QUESTS["sting-operation"].goal as Partial<Record<MonsterKind, number>>;
    const [first, ...rest] = Object.entries(goal) as [MonsterKind, number][];
    expect(questWantsOn("desert1", { "sting-operation": taken })).toEqual(goal);
    expect(questWantsOn("desert1", { "sting-operation": { ...taken, progress: { [first[0]]: first[1], ...Object.fromEntries(rest.map(([kind]) => [kind, 1])) } } })).toEqual(Object.fromEntries(rest.map(([kind, count]) => [kind, count - 1])));
    expect(questWantsOn("desert1", { "sting-operation": { ...taken, doneAt: T0 } })).toEqual({});
    expect(questWantsOn("desert1", { "sting-operation": { ...taken, progress: { ...goal } } })).toEqual({});
    expect(questWantsOn("desert1", { "sting-operation": taken, "shifting-sands": questAccepted("shifting-sands", T0, true) })).toEqual(Object.fromEntries([...new Set([...Object.keys(goal), ...Object.keys(QUESTS["shifting-sands"].goal)])].map((kind) => [kind, ((goal as Record<string, number>)[kind] ?? 0) + ((QUESTS["shifting-sands"].goal as Record<string, number>)[kind] ?? 0)])));
    expect(questWantsOn("desert2", { "sting-operation": taken })).toEqual({});
    expect(questWantsOn("desert1", undefined)).toEqual({});
  });

  test("in the room, a quest's kind a few levels off keeps its places among the near ones", () => {
    const field = fieldWith("caverns4", [person("me", 65, { questWants: { pangolin: 9 } })]);
    beatAll(field, 30);
    expect(sharesHere(field).get("pangolin")).toBeGreaterThanOrEqual(2);
    expect(regular(field).filter((m) => m.kind === "pangolin").length).toBeGreaterThanOrEqual(1);
  });
});

describe("nothing vanishes in front of anyone: the mix changes as monsters are beaten and come back", () => {
  test("levelling up keeps every monster there, and what comes back is near the new level", () => {
    const field = fieldWith("plains2", [person("me", 3)]);
    const before = regular(field).map((m) => m.id);
    field.fighters.me.level = 6;
    advance(field, field.now + STEP_MS);
    expect(regular(field).map((m) => m.id)).toEqual(before);
    beatAll(field, 25);
    for (const m of regular(field)) expect(away(m.kind, 6), m.kind).toBeLessThanOrEqual(1);
  });

  test("someone leaving takes no monster away; kills bring the field back to the smaller count near who is left", () => {
    const field = fieldWith("plains3", [person("me", 6), person("p1", 9)]);
    const there = regular(field).map((m) => m.id);
    removeFighter(field, "p1");
    advance(field, field.now + STEP_MS);
    expect(regular(field).map((m) => m.id)).toEqual(there);
    beatAll(field, 40);
    expect(regular(field).length).toBe(monstersFor("plains3", 1));
    for (const m of regular(field)) expect(away(m.kind, 6), m.kind).toBeLessThanOrEqual(1);
  });

  test("someone joining keeps the monsters already there, and finds some at their own level among those added for them", () => {
    const field = fieldWith("caverns4", [person("me", 60)]);
    const there = regular(field).map(({ id, kind }) => ({ id, kind }));
    addFighter(field, person("p1", 65, { ...PLAINS.caverns4.start }));
    expect(regular(field).slice(0, there.length).map(({ id, kind }) => ({ id, kind }))).toEqual(there);
    const added = regular(field).slice(there.length);
    expect(added.length).toBeGreaterThan(0);
    expect(added.some((m) => away(m.kind, 65) <= 1)).toBe(true);
  });
});

test("a phone that can see none of a map's kinds still gets a map's worth to fight, and the room fills", () => {
  const field = fieldWith("caverns1", [person("old", 49, { unseen: unseenBy(undefined, false, false, 0) })]);
  expect(regular(field).length).toBe(monstersFor("caverns1", 1));
});

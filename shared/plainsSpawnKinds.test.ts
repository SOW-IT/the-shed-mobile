import { afterEach, describe, expect, test } from "vitest";
import {
  HIT_AT_MS,
  MONSTERS,
  PLAINS,
  HUNTING_MAPS, PLAINS_MAPS,
  RESPAWN_MS,
  STEP_MS,
  SWING_MS,
  addFighter,
  advance,
  isBossKind,
  maxHp,
  monsterCount,
  monstersFor,
  monsterShares,
  sharesHere,
  newFighter,
  newField,
  questsOn,
  questTargets,
  removeFighter,
  type Field,
  type FieldEvent,
  type MonsterKind,
  type PlainsMap,
} from "./plains";

// Daniel, 7 Dec: "for an area control the different lvld mobs separately instead of it choosing randomly after
// killing a mob, because sometimes there's just one type of mob".

const T0 = 1_000_000;

const counts = (field: Field) => {
  const held = new Map<MonsterKind, number>();
  for (const m of field.monsters) if (!isBossKind(m.kind)) held.set(m.kind, (held.get(m.kind) ?? 0) + 1);
  return held;
};
const listedCounts = (field: Field) => new Map([...counts(field)].filter(([kind]) => PLAINS[field.map].monsters.includes(kind)));
const atShares = (field: Field) => {
  const shares = new Map([...sharesHere(field)].filter(([, places]) => places > 0));
  for (let n = 0; n < 200; n++) {
    const held = listedCounts(field);
    const over = field.monsters.find((m) => PLAINS[field.map].monsters.includes(m.kind) && (held.get(m.kind) ?? 0) > (shares.get(m.kind) ?? 0));
    if (!over) break;
    field.monsters = field.monsters.filter((m) => m !== over);
    field.owed.push(over.kind);
    field.respawns.push(field.now);
    advance(field, field.now + STEP_MS);
  }
  return field;
};

const fieldOn = (map: PlainsMap, people = 1, seed = 7, settle = true) => {
  const field = newField(map, T0, seed);
  // Only the ordinary ones: a mini boss takes no place of theirs (shared/plainsMinis.test.ts).
  field.miniAt = null;
  for (let i = 0; i < people; i++) addFighter(field, newFighter(i === 0 ? "me" : `p${i}`, { level: 30, exp: 0 }, { x: 0, z: 0 }, T0));
  return settle ? atShares(field) : field;
};

/** By people, by how much of the map is ground (The Caverns 1 is 88% of a first-layout map) and by its `crowd`. */
const sharesFor = (field: Field) => monsterShares(field.map, monstersFor(field.map, Object.keys(field.fighters).length));

const kills = (events: FieldEvent[]) => events.filter((e): e is Extract<FieldEvent, { kind: "kill" }> => e.kind === "kill");

/** Kills the monster `id` with one swing: it stands in front of "me" (at `at`, open ground) on 1 hp, every other monster well away. */
const kill = (field: Field, id: number, at = { x: 0, z: 0 }) => {
  const me = field.fighters.me;
  Object.assign(me, { ...at, heading: 0, hp: maxHp(30), dead: false, lockedOn: null });
  for (const m of field.monsters) {
    if (m.id === id) Object.assign(m, { x: at.x, z: at.z + 1, hp: 1, restUntil: Infinity, bornAt: -Infinity, chasing: null, push: null, stunUntil: 0, moving: false, wanderTo: null });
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
const TWO_KINDS: readonly MonsterKind[] = ["blue-snail", "blue-snail", "red-snail"];
const listed = PLAINS.plains3.monsters;
const listedSecond = PLAINS.plains2.monsters;
const aloneSecond = PLAINS.plains2.alone;
const twoKinds = () => {
  PLAINS.plains2.monsters = TWO_KINDS;
  PLAINS.plains2.alone = undefined;
};
afterEach(() => {
  PLAINS.plains3.monsters = listed;
  PLAINS.plains2.monsters = listedSecond;
  PLAINS.plains2.alone = aloneSecond;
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
    expect(Object.fromEntries(monsterShares("plains1", 8))).toEqual({ "green-snail": 6, sprout: 2 });
    expect(Object.fromEntries(monsterShares("plains2", 8))).toEqual({ "blue-snail": 4, ladybug: 1, "red-snail": 2, hedgehog: 1 });
    expect(Object.fromEntries(monsterShares("plains3", 8))).toEqual({ "red-snail": 2, stump: 5, "leaf-pile": 1 });
    twoKinds();
    // Two of one kind to one of the other: 8 is 5 and 3, 10 is 7 and 3, 12 is 8 and 4, 20 is 13 and 7.
    expect(Object.fromEntries(monsterShares("plains2", 8))).toEqual({ "blue-snail": 5, "red-snail": 3 });
    expect(Object.fromEntries(monsterShares("plains2", 10))).toEqual({ "blue-snail": 7, "red-snail": 3 });
    expect(Object.fromEntries(monsterShares("plains2", 12))).toEqual({ "blue-snail": 8, "red-snail": 4 });
    expect(Object.fromEntries(monsterShares("plains2", 20))).toEqual({ "blue-snail": 13, "red-snail": 7 });
    // An even three-way split gives the odd one to the kind listed first.
    PLAINS.plains3.monsters = THREE_KINDS;
    expect(Object.fromEntries(monsterShares("plains3", 8))).toEqual({ "red-snail": 3, stump: 3, mushroom: 2 });
  });

  test("a room's first fill has the map's number and every kind it holds, leaning to the newcomer's level, and comes to the shares as monsters fall", () => {
    for (const map of PLAINS_MAPS) {
      for (const people of [1, 3]) {
        const field = fieldOn(map, people, 7, false);
        const held = counts(field);
        expect([...held.values()].reduce((a, b) => a + b, 0), map).toBe(HUNTING_MAPS.includes(map) ? monstersFor(map, people) : 0);
        const filledAloneFirst = PLAINS[map].alone !== undefined && people > 1;
        if (!filledAloneFirst) for (const [kind, places] of sharesHere(field)) if (places > 0) expect(held.get(kind) ?? 0, `${map} ${kind}`).toBeGreaterThan(0);
        if (!filledAloneFirst) expect(listedCounts(atShares(field)), map).toEqual(new Map([...sharesHere(field)].filter(([, places]) => places > 0)));
      }
    }
    PLAINS.plains3.monsters = THREE_KINDS;
    const field = fieldOn("plains3");
    expect(Object.fromEntries(counts(field))).toEqual({ "red-snail": 2, stump: 2, mushroom: 1 });
  });

  test("however few people, every map has every kind it lists, so each quest's monster is there", () => {
    for (const map of HUNTING_MAPS) {
      const asked = new Set(questsOn(map).flatMap((id) => questTargets(id).map(([kind]) => kind)));
      for (const people of [0, 1, 2, 3, 4, 6]) {
        const want = monstersFor(map, people);
        const shares = monsterShares(map, want);
        const unasked = [...shares.keys()].filter((kind) => !asked.has(kind)).length;
        const room = unasked + 2 * (shares.size - unasked) <= want;
        // Two of each, as the rarest kind had for one person before 23 Dec 2026 (Fable on #1060).
        for (const kind of PLAINS[map].monsters) expect(shares.get(kind), `${map}, ${people}: ${kind}`).toBeGreaterThanOrEqual(asked.has(kind) && room ? 2 : 1);
      }
    }
    expect([1, 2, 3].map((people) => Object.fromEntries(monsterShares("plains1", monstersFor("plains1", people))))).toEqual([{ "green-snail": 4, sprout: 1 }, { "green-snail": 6, sprout: 2 }, { "green-snail": 9, sprout: 2 }]);
    expect([0, 1, 2].map((people) => monstersFor("plains2", people))).toEqual([7, 7, 8]);
    expect(Object.fromEntries(monsterShares("plains2", monstersFor("plains2", 1)))).toEqual({ "blue-snail": 3, ladybug: 1, "red-snail": 2, hedgehog: 1 });
    expect(Object.fromEntries(monsterShares("plains3", monstersFor("plains3", 1)))).toEqual({ "red-snail": 2, stump: 2, "leaf-pile": 1 });
    // More kinds than the 5 one person gets: one of each.
    PLAINS.plains3.monsters = ["red-snail", "stump", "mushroom", "slime", "crab", "pig", "deer"];
    expect([...monsterShares("plains3", monstersFor("plains3", 1)).values()]).toEqual([1, 1, 1, 1, 1, 1, 1]);
    // Few places for a list that names one kind more than another: one each, then two each, the rest by the list.
    PLAINS.plains3.monsters = ["red-snail", "red-snail", "red-snail", "stump", "stump", "mushroom"];
    expect([3, 6, 7, 12].map((want) => [...monsterShares("plains3", want).values()])).toEqual([[1, 1, 1], [3, 2, 1], [4, 2, 1], [6, 4, 2]]);
    const metro = PLAINS.metro4.monsters;
    PLAINS.metro4.monsters = ["rust-centipede", "rust-centipede", "rust-centipede", "clockwork-porter", "clockwork-porter", "fuse-sprite"];
    try {
      expect([3, 6, 7, 12].map((want) => [...monsterShares("metro4", want).values()])).toEqual([[1, 1, 1], [2, 2, 2], [3, 2, 2], [6, 4, 2]]);
    } finally {
      PLAINS.metro4.monsters = metro;
    }
  });

  test("alone on The Plains 2, the places no quest needs go to the new monster nearest your level, and the snails stay", () => {
    const hunt = (level: number) => {
      const field = newField("plains2", T0, 5);
      field.miniAt = null;
      addFighter(field, newFighter("me", { level, exp: 0 }, PLAINS.plains2.start, T0));
      const entered = counts(field);
      const usual = sharesHere(field);
      expect([...entered.values()].reduce((a, b) => a + b, 0)).toBe([...usual.values()].reduce((a, b) => a + b, 0));
      for (const [kind, places] of usual) if (places > 0) expect(entered.get(kind) ?? 0, `Lv. ${level} ${kind}`).toBeGreaterThan(0);
      for (let i = 0; i < 40; i++) {
        const next = field.monsters[i % field.monsters.length];
        Object.assign(field.fighters.me, { level, exp: 0 });
        kill(field, next.id, PLAINS.plains2.start);
        advance(field, field.now + RESPAWN_MS + STEP_MS);
      }
      return field;
    };
    const mix = (level: number) => Object.fromEntries([...counts(hunt(level))].sort(([a], [b]) => a.localeCompare(b)));
    for (const level of [1, 3, 4]) expect(mix(level), `Lv. ${level}`).toEqual({ "blue-snail": 3, ladybug: 2, "red-snail": 2 });
    expect(mix(5)).toEqual({ "blue-snail": 3, hedgehog: 1, ladybug: 1, "red-snail": 2 });
    for (const level of [6, 9, 40]) expect(mix(level), `Lv. ${level}`).toEqual({ "blue-snail": 3, hedgehog: 2, "red-snail": 2 });
    const joined = hunt(3);
    addFighter(joined, newFighter("p1", { level: 6, exp: 0 }, PLAINS.plains2.start, joined.now));
    expect(Object.fromEntries(sharesHere(joined))).toEqual({ "blue-snail": 4, ladybug: 1, "red-snail": 2, hedgehog: 1 });
  });

  test("someone joining fills the new places by share, and after they leave kills bring the field back to the smaller shares", () => {
    twoKinds();
    const field = fieldOn("plains2");
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 3, "red-snail": 2 });
    // At once, not a respawn later.
    addFighter(field, newFighter("p1", { level: 30, exp: 0 }, { x: 0, z: 0 }, T0));
    expect([...counts(field).values()].reduce((a, b) => a + b, 0)).toBe(8);
    expect(Object.fromEntries(counts(atShares(field)))).toEqual({ "blue-snail": 5, "red-snail": 3 });
    removeFighter(field, "p1");
    // Nobody left behind sees one vanish: the same 8 are there until they are beaten.
    const there = field.monsters.map((m) => m.id);
    advance(field, field.now + 3 * RESPAWN_MS);
    expect(field.monsters.map((m) => m.id)).toEqual(there);
    // 5 and 3 is over the 3 and 2 one person gets: three kills aren't replaced, and the next one is.
    for (const kind of ["blue-snail", "red-snail", "blue-snail"] as const) {
      kill(field, firstOf(field, kind));
      advance(field, field.now + RESPAWN_MS + STEP_MS);
    }
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 3, "red-snail": 2 });
    kill(field, firstOf(field, "blue-snail"));
    advance(field, field.now + RESPAWN_MS + STEP_MS);
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 3, "red-snail": 2 });
  });
});

// Fable on #1060: nothing came back while a map was over its count, so a kind beaten to the last one stayed away until
// many of the others were beaten, and a quest with only that kind left had nothing to hunt.
describe("after people leave, a kind beaten to its last one comes back", () => {
  test.each([
    ["mountains1", 4, "wolf", "mountain-goat"],
    ["caverns4", 3, "spiderling", "boulder-bug"],
  ] as const)("%s, %i people and all but one leave: every %s beaten, then only %ss", (map, people, rare, common) => {
    const field = fieldOn(map, people);
    field.bossAt = null;
    for (let i = 1; i < people; i++) removeFighter(field, `p${i}`);
    const alive = (kind: MonsterKind) => counts(field).get(kind) ?? 0;
    const others = field.monsters.length - alive(rare);
    const left = monstersFor(map, 1);
    expect(others).toBeGreaterThan(left);
    while (alive(rare) > 0) {
      kill(field, firstOf(field, rare), PLAINS[map].start);
      // The rest of the swing, before the next can start.
      advance(field, field.now + SWING_MS - HIT_AT_MS);
    }
    advance(field, field.now + RESPAWN_MS + STEP_MS);
    // One is back, and the others are as they were: over the count still, none gone and none added.
    expect(alive(rare)).toBe(1);
    expect(field.monsters.length).toBe(others + 1);
    // However many of the common kind are beaten, it is there, and the map comes down to one person's count.
    for (let i = 0; i < 30; i++) {
      kill(field, firstOf(field, common), PLAINS[map].start);
      advance(field, field.now + RESPAWN_MS + STEP_MS);
      expect(alive(rare), `after ${i + 1}`).toBeGreaterThan(0);
      expect(alive(common), `after ${i + 1}`).toBeGreaterThan(0);
    }
    expect(field.monsters.length).toBeLessThan(others);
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
    twoKinds();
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
    twoKinds();
    const field = fieldOn("plains2");
    for (let i = 0; i < 100; i++) {
      expect(kill(field, firstOf(field, "red-snail"))).toBe("red-snail");
      const before = new Set(field.monsters.map((m) => m.id));
      advance(field, field.now + RESPAWN_MS + STEP_MS);
      expect(field.monsters.filter((m) => !before.has(m.id)).map((m) => m.kind)).toEqual(["red-snail"]);
    }
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 3, "red-snail": 2 });
  });

  test("a field left all one kind (a room from before shares) evens out as kills happen", () => {
    twoKinds();
    const field = fieldOn("plains2");
    for (const m of field.monsters) Object.assign(m, { kind: "blue-snail", hp: MONSTERS["blue-snail"].hp });
    field.owed = [];
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 5 });
    for (let i = 0; i < 2; i++) {
      kill(field, firstOf(field, "blue-snail"));
      advance(field, field.now + RESPAWN_MS + STEP_MS);
    }
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 3, "red-snail": 2 });
  });
});

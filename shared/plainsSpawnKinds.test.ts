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

const fieldOn = (map: PlainsMap, people = 1, seed = 7, level = 30) => {
  const field = newField(map, T0, seed);
  // Only the ordinary ones: a mini boss takes no place of theirs (shared/plainsMinis.test.ts).
  field.miniAt = null;
  for (let i = 0; i < people; i++) addFighter(field, newFighter(i === 0 ? "me" : `p${i}`, { level, exp: 0 }, { x: 0, z: 0 }, T0));
  return field;
};

const counts = (field: Field) => {
  const held = new Map<MonsterKind, number>();
  for (const m of field.monsters) if (!isBossKind(m.kind)) held.set(m.kind, (held.get(m.kind) ?? 0) + 1);
  return held;
};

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
const aloneThird = PLAINS.plains3.alone;
const listedSecond = PLAINS.plains2.monsters;
const aloneSecond = PLAINS.plains2.alone;
const twoKinds = () => {
  PLAINS.plains2.monsters = TWO_KINDS;
  PLAINS.plains2.alone = undefined;
};
const thirdGuests = PLAINS.plains3.guests;
const thirdListing = (monsters: readonly MonsterKind[]) => {
  PLAINS.plains3.monsters = monsters;
  PLAINS.plains3.alone = undefined;
  PLAINS.plains3.guests = undefined;
};
afterEach(() => {
  PLAINS.plains3.monsters = listed;
  PLAINS.plains3.alone = aloneThird;
  PLAINS.plains3.guests = thirdGuests;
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
    expect(Object.fromEntries(monsterShares("plains1", 8))).toEqual({ "green-snail": 5, sprout: 2, "blue-snail": 1 });
    expect(Object.fromEntries(monsterShares("plains2", 8))).toEqual({ "blue-snail": 4, ladybug: 1, "red-snail": 2, hedgehog: 1 });
    expect(Object.fromEntries(monsterShares("plains3", 8))).toEqual({ "red-snail": 2, stump: 3, "leaf-pile": 1, hedgehog: 1, mushroom: 1 });
    twoKinds();
    // Two of one kind to one of the other: 8 is 5 and 3, 10 is 7 and 3, 12 is 8 and 4, 20 is 13 and 7.
    expect(Object.fromEntries(monsterShares("plains2", 8))).toEqual({ "blue-snail": 5, "red-snail": 3 });
    expect(Object.fromEntries(monsterShares("plains2", 10))).toEqual({ "blue-snail": 7, "red-snail": 3 });
    expect(Object.fromEntries(monsterShares("plains2", 12))).toEqual({ "blue-snail": 8, "red-snail": 4 });
    expect(Object.fromEntries(monsterShares("plains2", 20))).toEqual({ "blue-snail": 13, "red-snail": 7 });
    // An even three-way split gives the odd one to the kind listed first.
    thirdListing(THREE_KINDS);
    expect(Object.fromEntries(monsterShares("plains3", 8))).toEqual({ "red-snail": 3, stump: 3, mushroom: 2 });
  });

  test("a room's first fill has every kind, each at its share", () => {
    for (const map of PLAINS_MAPS) {
      for (const people of [1, 3]) {
        const field = fieldOn(map, people);
        const held = counts(field);
        const filledAloneFirst = PLAINS[map].alone !== undefined && people > 1;
        if (filledAloneFirst) expect([...held.values()].reduce((a, b) => a + b, 0)).toBe(monstersFor(map, people));
        else expect(held).toEqual(new Map([...sharesHere(field)].filter(([, places]) => places > 0)));
      }
    }
    thirdListing(THREE_KINDS);
    const field = fieldOn("plains3");
    expect(Object.fromEntries(counts(field))).toEqual({ "red-snail": 2, stump: 2, mushroom: 4 });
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
    expect([1, 2, 3].map((people) => Object.fromEntries(monsterShares("plains1", monstersFor("plains1", people))))).toEqual([{ "green-snail": 5, sprout: 1, "blue-snail": 1 }, { "green-snail": 5, sprout: 2, "blue-snail": 1 }, { "green-snail": 7, sprout: 2, "blue-snail": 2 }]);
    expect([0, 1, 2].map((people) => monstersFor("plains2", people))).toEqual([9, 9, 9]);
    expect(Object.fromEntries(monsterShares("plains2", monstersFor("plains2", 1)))).toEqual({ "blue-snail": 5, ladybug: 1, "red-snail": 2, hedgehog: 1 });
    expect(Object.fromEntries(monsterShares("plains3", monstersFor("plains3", 1)))).toEqual({ "red-snail": 2, stump: 5, "leaf-pile": 1, hedgehog: 1, mushroom: 1 });
    // As many places as kinds: one of each.
    PLAINS.plains3.monsters = ["red-snail", "stump", "mushroom", "slime", "crab", "pig", "deer"];
    expect([...monsterShares("plains3", 7).values()]).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(monstersFor("plains3", 1)).toBe(12);
    // Few places for a list that names one kind more than another: one each, then two each, the rest by the list.
    thirdListing(["red-snail", "red-snail", "red-snail", "stump", "stump", "mushroom"]);
    expect([3, 6, 7, 12].map((want) => [...monsterShares("plains3", want).values()])).toEqual([[1, 1, 1], [3, 2, 1], [4, 2, 1], [6, 4, 2]]);
    const metro = PLAINS.metro4.monsters;
    PLAINS.metro4.monsters = ["rust-centipede", "rust-centipede", "rust-centipede", "clockwork-porter", "clockwork-porter", "fuse-sprite"];
    try {
      expect([3, 6, 7, 12].map((want) => [...monsterShares("metro4", want).values()])).toEqual([[1, 1, 1], [2, 2, 2], [3, 2, 2], [6, 4, 2]]);
    } finally {
      PLAINS.metro4.monsters = metro;
    }
  });

  test("alone on The Plains 2, two blue snails, two red, a ladybug and a hedgehog, and three more of the kind nearest your level, shared with a quest's kind a level away: more of that kind than before at every level of the map", () => {
    const hunt = (level: number) => {
      const field = newField("plains2", T0, 5);
      field.miniAt = null;
      addFighter(field, newFighter("me", { level, exp: 0 }, PLAINS.plains2.start, T0));
      const entered = Object.fromEntries(counts(field));
      expect(entered).toEqual(Object.fromEntries([...sharesHere(field)].filter(([, places]) => places > 0)));
      for (let i = 0; i < 40; i++) {
        const next = field.monsters[i % field.monsters.length];
        Object.assign(field.fighters.me, { level, exp: 0 });
        kill(field, next.id, PLAINS.plains2.start);
        advance(field, field.now + RESPAWN_MS + STEP_MS);
      }
      return field;
    };
    const mix = (level: number) => Object.fromEntries([...counts(hunt(level))].sort(([a], [b]) => a.localeCompare(b)));
    for (const level of [1, 3]) expect(mix(level), `Lv. ${level}`).toEqual({ "blue-snail": 5, hedgehog: 1, ladybug: 1, "red-snail": 2 });
    expect(mix(4)).toEqual({ "blue-snail": 4, hedgehog: 1, ladybug: 2, "red-snail": 2 });
    expect(mix(5)).toEqual({ "blue-snail": 2, hedgehog: 1, ladybug: 1, "red-snail": 5 });
    expect(mix(6)).toEqual({ "blue-snail": 2, hedgehog: 2, ladybug: 1, "red-snail": 4 });
    for (const level of [9, 40]) expect(mix(level), `Lv. ${level}`).toEqual({ "blue-snail": 2, hedgehog: 4, ladybug: 1, "red-snail": 2 });
    const joined = hunt(3);
    addFighter(joined, newFighter("p1", { level: 6, exp: 0 }, PLAINS.plains2.start, joined.now));
    expect(Object.fromEntries(sharesHere(joined))).toEqual({ "blue-snail": 4, ladybug: 1, "red-snail": 3, hedgehog: 1 });
  });

  test("someone joining fills the new places by share, and after they leave kills bring the field back to the smaller shares", () => {
    twoKinds();
    const level = MONSTERS["blue-snail"].level;
    const field = fieldOn("plains2", 1, 7, level);
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 5, "red-snail": 2 });
    // At once, not a respawn later.
    addFighter(field, newFighter("p1", { level, exp: 0 }, { x: 0, z: 0 }, T0));
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 6, "red-snail": 2 });
    removeFighter(field, "p1");
    // Nobody left behind sees one vanish: the same 8 are there until they are beaten.
    const there = field.monsters.map((m) => m.id);
    advance(field, field.now + 3 * RESPAWN_MS);
    expect(field.monsters.map((m) => m.id)).toEqual(there);
    // 6 and 2 is over the 5 and 2 one person gets: one kill isn't replaced, and the next one is.
    kill(field, firstOf(field, "blue-snail"));
    advance(field, field.now + RESPAWN_MS + STEP_MS);
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 5, "red-snail": 2 });
    kill(field, firstOf(field, "blue-snail"));
    advance(field, field.now + RESPAWN_MS + STEP_MS);
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 5, "red-snail": 2 });
  });
});

describe("more of the kinds near the levels of the people there (Daniel, 31 Dec 2026: \"spawn more of the ones when you enter an area that is closer to your level\")", () => {
  const enter = (map: PlainsMap, levels: readonly number[]) => {
    const field = newField(map, T0, 3);
    field.miniAt = null;
    field.bossAt = null;
    levels.forEach((level, i) => addFighter(field, newFighter(i === 0 ? "me" : `p${i}`, { level, exp: 0 }, PLAINS[map].start, T0)));
    return field;
  };
  const sharesAt = (map: PlainsMap, levels: readonly number[]) => sharesHere(enter(map, levels));
  const levelsOf = (map: PlainsMap) => [...new Set(PLAINS[map].monsters)].map((kind) => MONSTERS[kind].level);
  const held = (field: Field) => new Map([...sharesHere(field)].filter(([, places]) => places > 0));

  test("on every map, for one to eight people at any level, the count is the map's, every kind keeps a place, each quest's kind two where there is room, and every kind at least half its share", () => {
    for (const map of HUNTING_MAPS) {
      const asked = new Set(questsOn(map).flatMap((id) => questTargets(id).map(([kind]) => kind)));
      for (const people of [1, 2, 3, 5, 8]) {
        const base = monsterShares(map, monstersFor(map, people));
        const unasked = [...base.keys()].filter((kind) => !asked.has(kind)).length;
        const room = unasked + 2 * (base.size - unasked) <= monstersFor(map, people);
        for (const level of [1, ...levelsOf(map), 75]) {
          const shares = sharesAt(map, Array.from({ length: people }, (_, i) => level + i));
          expect([...shares.values()].reduce((a, b) => a + b, 0), `${map}, ${people} at Lv. ${level}`).toBe(monstersFor(map, people));
          for (const [kind, places] of base) {
            expect(shares.get(kind), `${map}, ${people} at Lv. ${level}: ${kind}`).toBeGreaterThanOrEqual(Math.max(asked.has(kind) && room ? 2 : 1, Math.floor(places / 2)));
          }
        }
      }
    }
  });

  test("alone, the kind nearest your level never has fewer places than its share, and far below or above the map its lowest or highest kind has at least what it has at its own level", () => {
    for (const map of HUNTING_MAPS) {
      const base = monsterShares(map, monstersFor(map, 1));
      for (const kind of base.keys()) expect(sharesAt(map, [MONSTERS[kind].level]).get(kind), `${map}: ${kind}`).toBeGreaterThanOrEqual(base.get(kind) ?? 0);
      const own = [...base.keys()].filter((kind) => !PLAINS[map].guests?.includes(kind));
      for (const [far, end] of [[1, Math.min], [75, Math.max]] as const) {
        const kind = own.find((one) => MONSTERS[one].level === end(...own.map((other) => MONSTERS[other].level))) ?? own[0];
        expect(sharesAt(map, [far]).get(kind), `${map} at Lv. ${far}: ${kind}`).toBeGreaterThanOrEqual(sharesAt(map, [MONSTERS[kind].level]).get(kind) ?? 0);
      }
    }
  });

  test("alone at the bottom and top of every map's band, the map's own kind nearest your level has at least 3 and no fewer than any other kind, or 2 when it shares with a quest's kind a level away, which gets more; a guest keeps its one", () => {
    let shared = 0;
    for (const map of HUNTING_MAPS) {
      const asked = new Set(questsOn(map).flatMap((id) => questTargets(id).map(([kind]) => kind)));
      const [low, high] = PLAINS[map].recommended;
      for (const level of [low, high ?? low]) {
        const shares = sharesAt(map, [level]);
        const away = (kind: MonsterKind) => Math.abs(MONSTERS[kind].level - level);
        const own = [...shares].filter(([kind]) => !PLAINS[map].guests?.includes(kind));
        const least = Math.min(...own.map(([kind]) => away(kind)));
        const nearKinds = own.filter(([kind]) => away(kind) === least);
        const nearest = Math.max(...nearKinds.map(([, places]) => places));
        const sharing = !nearKinds.some(([kind]) => asked.has(kind)) && own.some(([kind]) => asked.has(kind) && away(kind) <= 1);
        for (const guest of PLAINS[map].guests ?? []) expect(shares.get(guest), `${map} at Lv. ${level}: ${guest}`).toBe(1);
        expect(nearest, `${map} at Lv. ${level}`).toBeGreaterThanOrEqual(sharing ? 2 : 3);
        if (sharing) {
          shared++;
          const questNear = Math.max(...own.filter(([kind]) => asked.has(kind) && away(kind) <= 1).map(([, places]) => places));
          expect(questNear, `${map} at Lv. ${level}: the quest's kind`).toBeGreaterThan(nearest);
        } else expect(nearest, `${map} at Lv. ${level}`).toBe(Math.max(...shares.values()));
      }
    }
    expect(shared).toBeGreaterThan(0);
  });

  test("two people at either end of a map split the places that move between their two kinds, within one", () => {
    let split = 0;
    for (const map of HUNTING_MAPS) {
      const own = [...new Set(PLAINS[map].monsters)].filter((kind) => !PLAINS[map].guests?.includes(kind));
      const [low, high] = [Math.min(...own.map((kind) => MONSTERS[kind].level)), Math.max(...own.map((kind) => MONSTERS[kind].level))];
      const lowKinds = own.filter((kind) => MONSTERS[kind].level === low);
      const highKinds = own.filter((kind) => MONSTERS[kind].level === high);
      const asked = new Set(questsOn(map).flatMap((id) => questTargets(id).map(([kind]) => kind)));
      const sharesWithQuest = (kind: MonsterKind) => !asked.has(kind) && own.some((other) => asked.has(other) && Math.abs(MONSTERS[other].level - MONSTERS[kind].level) <= 1);
      if (low === high || lowKinds.length > 1 || highKinds.length > 1 || sharesWithQuest(lowKinds[0]) || sharesWithQuest(highKinds[0])) continue;
      const [atLow, atHigh, both] = [sharesAt(map, [low, low]), sharesAt(map, [high, high]), sharesAt(map, [low, high])];
      const lowGain = (both.get(lowKinds[0]) ?? 0) - (atHigh.get(lowKinds[0]) ?? 0);
      const highGain = (both.get(highKinds[0]) ?? 0) - (atLow.get(highKinds[0]) ?? 0);
      expect(lowGain + highGain, map).toBe((atLow.get(lowKinds[0]) ?? 0) - (atHigh.get(lowKinds[0]) ?? 0));
      expect(Math.abs(lowGain - highGain), map).toBeLessThanOrEqual(1);
      if (lowGain + highGain > 1) split++;
    }
    expect(split).toBeGreaterThan(10);
  });

  test("walking onto a map nobody is on fills it for your level at once, and a hurt monster stays", () => {
    const map: PlainsMap = "desert1";
    const [low, high] = [Math.min(...levelsOf(map)), Math.max(...levelsOf(map))];
    const field = enter(map, [low]);
    removeFighter(field, "me");
    advance(field, field.now + 1000);
    addFighter(field, newFighter("me", { level: high, exp: 0 }, PLAINS[map].start, field.now));
    expect(counts(field)).toEqual(held(field));
    removeFighter(field, "me");
    const hurt = field.monsters[0];
    hurt.hp -= 1;
    addFighter(field, newFighter("me", { level: low, exp: 0 }, PLAINS[map].start, field.now));
    expect(field.monsters).toContain(hurt);
    expect(field.monsters.length).toBe(monstersFor(map, 1));
  });

  test("a hurt monster that stays counts toward its kind: walking in, you get no more of its kind than your share", () => {
    const map: PlainsMap = "desert1";
    const [low, high] = [Math.min(...levelsOf(map)), Math.max(...levelsOf(map))];
    const field = enter(map, [low]);
    removeFighter(field, "me");
    const lowKind = [...new Set(PLAINS[map].monsters)].find((kind) => MONSTERS[kind].level === low) ?? PLAINS[map].monsters[0];
    const hurt = field.monsters.find((m) => m.kind === lowKind);
    if (!hurt) throw new Error(`no ${lowKind} on the field`);
    hurt.hp -= 1;
    addFighter(field, newFighter("me", { level: high, exp: 0 }, PLAINS[map].start, field.now));
    expect(field.monsters).toContain(hurt);
    expect(counts(field).get(lowKind)).toBe(held(field).get(lowKind));
    expect(field.monsters.length).toBe(monstersFor(map, 1));
  });

  test("joining someone there takes no monster away: the new places come at once, and respawns bring the rest round to the new shares", () => {
    const map: PlainsMap = "desert3";
    const field = enter(map, [Math.max(...levelsOf(map))]);
    const there = field.monsters.map((m) => m.id);
    addFighter(field, newFighter("p1", { level: Math.min(...levelsOf(map)), exp: 0 }, PLAINS[map].start, field.now));
    expect(field.monsters.map((m) => m.id).slice(0, there.length)).toEqual(there);
    expect(field.monsters.length).toBe(monstersFor(map, 2));
    expect(counts(field)).not.toEqual(held(field));
    for (let i = 0; i < 40; i++) {
      kill(field, field.monsters[i % field.monsters.length].id, PLAINS[map].start);
      advance(field, field.now + RESPAWN_MS + STEP_MS);
    }
    expect(counts(field)).toEqual(held(field));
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
    const shares = sharesHere(field);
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
    thirdListing(THREE_KINDS);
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
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 2, "red-snail": 5 });
  });

  test("a field left all one kind (a room from before shares) evens out as kills happen", () => {
    twoKinds();
    const field = fieldOn("plains2");
    for (const m of field.monsters) Object.assign(m, { kind: "blue-snail", hp: MONSTERS["blue-snail"].hp });
    field.owed = [];
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 7 });
    for (let i = 0; i < 5; i++) {
      kill(field, firstOf(field, "blue-snail"));
      advance(field, field.now + RESPAWN_MS + STEP_MS);
    }
    expect(Object.fromEntries(counts(field))).toEqual({ "blue-snail": 2, "red-snail": 5 });
  });
});

test("a monster that stands in for a kite when someone walks in again isn't tied to the kite's old post", () => {
  const field = newField("terraces1", 0, 7);
  const enter = (level: number) => addFighter(field, newFighter("me", { level, exp: 0 }, PLAINS.terraces1.start, 0));
  let swapped = 0;
  for (let visit = 0; visit < 8; visit++) {
    enter(visit % 2 === 0 ? 34 : 36);
    for (const m of field.monsters) if (MONSTERS[m.kind].tether === undefined && m.post === undefined) swapped++;
    expect(field.monsters.filter((m) => MONSTERS[m.kind].tether === undefined && m.post !== undefined)).toEqual([]);
    for (const m of field.monsters) if (MONSTERS[m.kind].tether !== undefined && m.post) expect(Math.hypot(m.post.x - m.x, m.post.z - m.z)).toBeLessThanOrEqual((MONSTERS[m.kind].tether ?? 0) + 0.01);
    for (let step = 1; step <= 40; step++) advance(field, field.now + STEP_MS);
    removeFighter(field, "me");
  }
  expect(swapped).toBeGreaterThan(0);
});

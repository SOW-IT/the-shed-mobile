import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  gaitLift,
  gaitPace,
  gaitTilt,
  HIT_AT_MS,
  HUNTING_MAPS,
  isBossKind,
  isMiniKind,
  maxHp,
  MONSTER_SET,
  monsterSetOf,
  monstersFor,
  MONSTERS,
  MONSTERS_BEFORE,
  newField,
  newFighter,
  PLAINS,
  PLAINS_MAPS,
  removeFighter,
  RESPAWN_MS,
  SET_KINDS,
  spoilPrice,
  STEP_MS,
  tiltsForward,
  unseenBy,
  type FieldEvent,
  type Monster,
  type MonsterKind,
  type MoveKind,
  type PlainsMap,
} from "./plains";
import { WALK_SPEED } from "./world";

const T0 = 1_000_000;

type Row = { set: number; kind: MonsterKind; level: number; map: PlainsMap; below: MonsterKind; above: MonsterKind; coins: number; move: MoveKind | null; off: number; period: number; tips: boolean };
const NEW: readonly Row[] = [
  { set: 2, kind: "pinecone", level: 10, map: "forest1", below: "mushroom", above: "slime", coins: 1, move: null, off: 0, period: 1300, tips: true },
  { set: 2, kind: "tree-frog", level: 17, map: "forest3", below: "monkey", above: "snake", coins: 1, move: "leap", off: 3, period: 1600, tips: true },
  { set: 3, kind: "paper-parasol", level: 39, map: "terraces3", below: "drum-panda", above: "tile-gecko", coins: 2, move: "star", off: 2.9, period: 1800, tips: false },
  { set: 3, kind: "dango", level: 41, map: "terraces4", below: "tile-gecko", above: "petal-mantis", coins: 2, move: "leap", off: 3, period: 1900, tips: true },
  { set: 3, kind: "snow-penguin", level: 43, map: "mountains3", below: "eagle", above: "yeti", coins: 2, move: "charge", off: 3, period: 2400, tips: true },
  { set: 3, kind: "snowman", level: 45, map: "mountains3", below: "snow-penguin", above: "yeti", coins: 2, move: "barrage", off: 4, period: 1700, tips: true },
  { set: 4, kind: "thistle", level: 22, map: "highlands2", below: "boar", above: "hawk", coins: 1, move: "throw", off: 3.5, period: 1500, tips: false },
  { set: 4, kind: "haggis", level: 25, map: "highlands3", below: "bat", above: "skeleton", coins: 1, move: "leap", off: 3, period: 1200, tips: true },
  { set: 4, kind: "cairn", level: 27, map: "highlands3", below: "bull", above: "mummy", coins: 1, move: "barrage", off: 4, period: 2000, tips: true },
  { set: 5, kind: "tumbleweed", level: 50, map: "desert1", below: "glow-worm", above: "mole", coins: 2, move: "charge", off: 3.5, period: 1600, tips: true },
  { set: 5, kind: "glowcap", level: 54, map: "caverns2", below: "pale-newt", above: "crystal-crab", coins: 2, move: "barrage", off: 4, period: 2000, tips: false },
  { set: 5, kind: "prickly-pear", level: 55, map: "desert2", below: "pale-newt", above: "crystal-crab", coins: 2, move: "throw", off: 3.5, period: 1400, tips: true },
  { set: 5, kind: "quartz-tortoise", level: 59, map: "caverns3", below: "boulder-bug", above: "cave-wisp", coins: 2, move: "star", off: 2.6, period: 2200, tips: false },
  { set: 5, kind: "dust-devil", level: 62, map: "desert3", below: "cave-wisp", above: "spiderling", coins: 2, move: "lunge", off: 2.5, period: 700, tips: false },
  { set: 5, kind: "stalagmite", level: 65, map: "caverns4", below: "spiderling", above: "tunnel-rat", coins: 2, move: "leap", off: 3, period: 2400, tips: true },
  { set: 6, kind: "pigeon", level: 67, map: "metro1", below: "tunnel-rat", above: "lamp-moth", coins: 2, move: "charge", off: 3.5, period: 1000, tips: true },
  { set: 6, kind: "mop-bucket", level: 69, map: "metro2", below: "lamp-moth", above: "track-cricket", coins: 2, move: "star", off: 2.6, period: 1800, tips: true },
  { set: 6, kind: "sky-jelly", level: 70, map: "cloudtop", below: "mop-bucket", above: "cloud-lamb", coins: 2, move: "leap", off: 3, period: 1600, tips: true },
  { set: 7, kind: "scarab", level: 29, map: "ruins2", below: "cairn", above: "mummy", coins: 1, move: "charge", off: 3.5, period: 1400, tips: true },
  { set: 7, kind: "gargoyle", level: 31, map: "ruins2", below: "mummy", above: "asp", coins: 2, move: "leap", off: 3, period: 1600, tips: true },
  { set: 7, kind: "asp", level: 33, map: "ruins3", below: "gargoyle", above: "stone-golem", coins: 2, move: "lunge", off: 2.6, period: 1400, tips: false },
  { set: 8, kind: "bagpipe", level: 20, map: "highlands1", below: "deer", above: "boar", coins: 1, move: "breath", off: 2, period: 1500, tips: false },
  { set: 8, kind: "canopic-jar", level: 28, map: "ruins2", below: "cairn", above: "scarab", coins: 1, move: "star", off: 2.6, period: 1700, tips: false },
  { set: 8, kind: "jackal", level: 32, map: "ruins3", below: "gargoyle", above: "asp", coins: 2, move: "charge", off: 3.5, period: 1300, tips: true },
  { set: 9, kind: "snow-fox", level: 44, map: "mountains3", below: "snow-penguin", above: "snowman", coins: 2, move: "lunge", off: 2.6, period: 1500, tips: true },
  { set: 9, kind: "antlion", level: 48, map: "desert1", below: "scorpion", above: "tumbleweed", coins: 2, move: "breath", off: 2, period: 1200, tips: false },
  { set: 10, kind: "pangolin", level: 60, map: "caverns3", below: "quartz-tortoise", above: "cave-wisp", coins: 2, move: "fan", off: 4, period: 1800, tips: true },
  { set: 10, kind: "cave-toad", level: 64, map: "caverns4", below: "spiderling", above: "stalagmite", coins: 2, move: "breath", off: 2, period: 1600, tips: true },
  { set: 11, kind: "wildcat", level: 24, map: "highlands2", below: "hawk", above: "haggis", coins: 1, move: "lunge", off: 2.6, period: 1600, tips: true },
  { set: 11, kind: "marmot", level: 39, map: "mountains1", below: "wolf", above: "eagle", coins: 2, move: "burrow", off: 4, period: 1400, tips: false },
  { set: 11, kind: "firefly", level: 50, map: "caverns2", below: "glow-worm", above: "mole", coins: 2, move: "star", off: 2, period: 900, tips: false },
  { set: 12, kind: "cave-slug", level: 55, map: "caverns3", below: "glowcap", above: "crystal-crab", coins: 2, move: "cross", off: 2, period: 2000, tips: true },
  { set: 12, kind: "raccoon", level: 70, map: "metro2", below: "mop-bucket", above: "track-cricket", coins: 2, move: "fan", off: 4, period: 1600, tips: false },
  { set: 12, kind: "sky-snail", level: 72, map: "cloudtop", below: "cloud-lamb", above: "sky-ray", coins: 2, move: "barrage", off: 4, period: 1800, tips: false },
  { set: 13, kind: "ice-beetle", level: 40, map: "mountains2", below: "marmot", above: "dango", coins: 2, move: "star", off: 2.5, period: 1600, tips: false },
  { set: 13, kind: "spanner-crab", level: 73, map: "metro3", below: "rust-centipede", above: "clockwork-porter", coins: 2, move: "throw", off: 3.5, period: 1400, tips: false },
  { set: 13, kind: "sky-koi", level: 74, map: "cloudtop3", below: "sky-ray", above: "thunderhead", coins: 2, move: "lunge", off: 2.6, period: 1600, tips: false },
  { set: 14, kind: "squirrel", level: 13, map: "forest2", below: "horned-mushroom", above: "blue-slime", coins: 1, move: "throw", off: 3.5, period: 1500, tips: false },
  { set: 14, kind: "ushabti", level: 35, map: "ruins3", below: "stone-golem", above: "mountain-goat", coins: 2, move: "cross", off: 2, period: 1400, tips: false },
  { set: 14, kind: "ptarmigan", level: 37, map: "mountains1", below: "mountain-goat", above: "wolf", coins: 2, move: "fan", off: 4, period: 1600, tips: true },
  { set: 14, kind: "snow-yak", level: 47, map: "mountains3", below: "yeti", above: "antlion", coins: 2, move: "breath", off: 2, period: 2200, tips: false },
];
const SETS: readonly { set: number; before: string; hunts: readonly (readonly [PlainsMap, number, number])[] }[] = [
  { set: 2, before: "2.17.331", hunts: [["forest1", 8, 0], ["forest3", 2, 1]] },
  { set: 3, before: "2.17.331", hunts: [["terraces3", 8, 0], ["terraces4", 2, 0], ["mountains3", 8, 2]] },
  { set: 4, before: "2.17.348", hunts: [["highlands2", 2, 3], ["highlands3", 8, 2]] },
  { set: 5, before: "2.17.349", hunts: [["desert1", 8, 0], ["caverns2", 4, 3], ["desert2", 4, 4], ["caverns3", 2, 4], ["desert3", 8, 2], ["caverns4", 8, 0]] },
  { set: 6, before: "2.17.350", hunts: [["metro1", 8, 0], ["metro2", 4, 5], ["cloudtop", 2, 3]] },
  { set: 7, before: "2.17.350", hunts: [["ruins2", 8, 0], ["ruins3", 2, 6]] },
  { set: 8, before: "2.17.406", hunts: [["highlands1", 4, 7], ["ruins2", 2, 7], ["ruins3", 8, 0]] },
  { set: 9, before: "2.17.406", hunts: [["mountains3", 2, 8], ["desert1", 4, 8], ["caverns1", 8, 0]] },
  { set: 10, before: "2.17.406", hunts: [["caverns3", 2, 9], ["caverns4", 4, 9], ["caverns4", 8, 0]] },
  { set: 11, before: "2.17.406", hunts: [["highlands2", 2, 10], ["highlands3", 4, 10], ["mountains1", 8, 0]] },
  { set: 12, before: "2.17.406", hunts: [["caverns3", 2, 11], ["metro2", 2, 11], ["cloudtop", 8, 0]] },
  { set: 13, before: "2.17.406", hunts: [["mountains2", 2, 12], ["metro3", 2, 12], ["cloudtop3", 8, 0]] },
  { set: 14, before: "2.17.406", hunts: [["forest2", 2, 13], ["ruins3", 2, 13], ["mountains1", 2, 13], ["mountains3", 8, 0]] },
];
const OPEN: Partial<Record<PlainsMap, { x: number; z: number }>> = {
  terraces3: { x: 6, z: 5 },
  terraces4: { x: 0, z: 1.5 },
  mountains3: { x: 4, z: 2 },
  highlands2: { x: 0, z: 0 },
  highlands3: { x: 2, z: -3 },
  metro1: { x: 5, z: 3 },
  metro2: { x: 8, z: 4 },
  cloudtop: { x: 0, z: -1 },
  ruins2: { x: 7, z: 6 },
  ruins3: { x: -9, z: -2 },
};
const openOn = (map: PlainsMap) => OPEN[map] ?? PLAINS[map].start;
const levelOn = (map: PlainsMap) => PLAINS[map].recommended[1] ?? 0;
const kindsOf = (set: number) => NEW.filter((row) => row.set === set).map(({ kind }) => kind);
const beforeOf = (set: number) => SETS.find((one) => one.set === set)?.before ?? "";
const movesOf = (kind: MonsterKind): MoveKind[] => (MONSTERS[kind].moves ?? (MONSTERS[kind].move ? [MONSTERS[kind].move] : [])).map((move) => move.kind);
const listed = (kind: MonsterKind) => !isBossKind(kind) && !isMiniKind(kind) && kind !== "drain-eel";

const alone = (map: PlainsMap, kind: MonsterKind, off: number) => {
  const at = openOn(map);
  const field = newField(map, T0, 7);
  field.miniAt = null;
  field.bossAt = null;
  addFighter(field, newFighter("me", { level: levelOn(map), exp: 0 }, at, field.now));
  const m: Monster = { id: field.nextId++, kind, x: at.x - off, z: at.z, heading: 0, moving: false, hp: MONSTERS[kind].hp, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: T0 - 10_000, nextMoveAt: 0 };
  field.monsters = [m];
  field.respawns = [];
  field.owed = [];
  return { field, m, me: field.fighters.me, at };
};

test("every level from 9 to 75 has an ordinary monster on a map's list", () => {
  const levels = new Set(PLAINS_MAPS.filter((map) => !PLAINS[map].dungeon).flatMap((map) => PLAINS[map].monsters.filter(listed).map((kind) => MONSTERS[kind].level)));
  expect(Array.from({ length: 67 }, (_, i) => 9 + i).filter((level) => !levels.has(level))).toEqual([]);
});

const levelsOf = (map: PlainsMap) => {
  const [low, high] = PLAINS[map].recommended;
  return Array.from({ length: (high ?? low) - low + 1 }, (_, i) => low + i);
};

test("every level a map recommends has an ordinary monster on its list, but these six, on maps already at their crowd cap alone", () => {
  const missing = HUNTING_MAPS.flatMap((map) => {
    const held = new Set(PLAINS[map].monsters.filter(listed).map((kind) => MONSTERS[kind].level));
    const gaps = levelsOf(map).filter((level) => !held.has(level));
    return gaps.length > 0 ? [[map, gaps] as const] : [];
  });
  expect(Object.fromEntries(missing)).toEqual({
    desert1: [49],
    desert2: [54],
    desert3: [61],
    caverns2: [55],
    caverns3: [57],
    caverns4: [62],
  });
  for (const [map] of missing) expect(monstersFor(map, 1), map).toBe(Math.ceil(monstersFor("plains1", 1) * 1.55));
});

test("every kind a map lists is of a level the map recommends (Daniel, 31 Dec 2026: \"obviously the monsters will stay in the range of the area\")", () => {
  const outside = HUNTING_MAPS.flatMap((map) => [...new Set(PLAINS[map].monsters)].filter((kind) => !levelsOf(map).includes(MONSTERS[kind].level)).map((kind) => `${map}: ${kind}`));
  expect(outside).toEqual([]);
});

describe.each(NEW)("the $kind", ({ set, kind, level, map, below, above, coins, move, off, period, tips }) => {
  const homes = HUNTING_MAPS.filter((one) => PLAINS[one].monsters.includes(kind));
  test("lives on its maps, whose levels hold its own", () => {
    expect(homes).toContain(map);
    for (const home of homes) {
      expect(level, home).toBeGreaterThanOrEqual(PLAINS[home].recommended[0]);
      expect(level, home).toBeLessThanOrEqual(levelOn(home));
    }
  });

  test(`sits between the ${below} and the ${above}: HP listed and in play, touch and EXP, its spoil no likelier and no dearer`, () => {
    const [low, me, high] = [below, kind, above].map((one) => MONSTERS[one]);
    expect(me.level).toBe(level);
    const listedHp = [below, above].map((one) => MONSTERS_BEFORE[one].hp);
    expect(MONSTERS_BEFORE[kind].hp).toBeGreaterThan(Math.min(...listedHp));
    expect(MONSTERS_BEFORE[kind].hp).toBeLessThan(Math.max(...listedHp));
    expect(low.level).toBeLessThan(level);
    expect(high.level).toBeGreaterThan(level);
    for (const pick of [(m: typeof me) => m.hp, (m: typeof me) => m.exp, (m: typeof me) => m.touch.min, (m: typeof me) => m.touch.max]) {
      expect(pick(me)).toBeGreaterThan(Math.min(pick(low), pick(high)));
      expect(pick(me)).toBeLessThan(Math.max(pick(low), pick(high)));
    }
    expect(me.spoil.chance).toBeLessThanOrEqual(Math.min(low.spoil.chance, high.spoil.chance));
    expect(spoilPrice(me.spoil.id)).toBe(coins);
    expect(coins).toBeLessThanOrEqual(Math.max(spoilPrice(low.spoil.id), spoilPrice(high.spoil.id)));
    expect(me.chaseSpeed).toBeLessThanOrEqual(Math.max(low.chaseSpeed, high.chaseSpeed));
  });

  test("has a move no other ordinary monster of its maps has", () => {
    expect(movesOf(kind)).toEqual(move ? [move] : []);
    for (const home of homes) {
      const others = new Set([...PLAINS[home].monsters, ...(PLAINS[home].drains ? (["drain-eel"] as const) : [])]);
      others.delete(kind);
      if (move) for (const other of others) expect(movesOf(other), `${home}: ${other}`).not.toContain(move);
    }
  });

  test("walks its own way, without a jump, and keeps its own speed on average", () => {
    const { gait } = MONSTERS[kind];
    expect(Object.values(MONSTERS).filter((spec) => spec.gait === gait)).toHaveLength(1);
    expect(tiltsForward(gait)).toBe(tips);
    const steps = Array.from({ length: 4 * period + 1 }, (_, i) => T0 + i);
    const paces = steps.slice(1).map((now) => gaitPace(kind, 0, now));
    expect(paces.reduce((a, b) => a + b, 0) / paces.length).toBeCloseTo(1, 2);
    const biggest = (pick: typeof gaitTilt) => Math.max(...steps.slice(1).map((now) => Math.abs(pick(kind, 0, now) - pick(kind, 0, now - 1))));
    expect(biggest(gaitTilt)).toBeLessThan(0.6);
    expect(biggest(gaitLift)).toBeLessThan(0.02);
  });

  const fight = (walk: "still" | "aside") => {
    const { field, m, me } = alone(map, kind, off);
    const shoots = Boolean(MONSTERS[kind].move?.shots);
    let marked = false;
    let hurts = 0;
    for (let t = 0; t < 6000; t += STEP_MS) {
      const during = Boolean(m.move);
      if (marked && !during) break;
      if (m.move && (!shoots || m.move.shots?.length)) marked = true;
      if (marked && walk === "aside") me.z += (WALK_SPEED * STEP_MS) / 1000;
      me.hp = maxHp(levelOn(map));
      field.monsters = [m];
      const events = advance(field, field.now + STEP_MS);
      if (during) hurts += events.filter((e) => e.kind === "hurt" && e.fighter === "me").length;
    }
    expect(marked).toBe(true);
    return hurts;
  };

  test.runIf(move)("hurts whoever stands still, and nobody who walks aside as its mark shows", () => {
    expect(fight("still")).toBeGreaterThan(0);
    expect(fight("aside")).toBe(0);
  });

  test("never hurts a fighter on the set before it beside the one it chases, and that fighter never hits it", () => {
    const { field, m, me, at } = alone(map, kind, 2.5);
    addFighter(field, Object.assign(newFighter("old", { level: levelOn(map), exp: 0 }, at, field.now), { unseen: unseenBy(beforeOf(set), true, true, set - 1) }));
    const { old } = field.fighters;
    const events: FieldEvent[] = [];
    for (let t = 0; t < 15_000; t += STEP_MS) {
      Object.assign(me, { hp: 1_000_000 });
      Object.assign(old, { x: me.x, z: me.z, heading: -Math.PI / 2 });
      old.input.attack = true;
      field.monsters = [m];
      events.push(...advance(field, field.now + STEP_MS));
    }
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "me")).toBe(true);
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "old")).toBe(false);
    expect(m.hp).toBe(MONSTERS[kind].hp);
    expect(old.lockedOn).toBeNull();
  });
});

describe.each(SETS)("phones from before set $set", ({ set, before, hunts }) => {
  test("never see its kinds, and today's see them all", () => {
    const kinds = kindsOf(set);
    expect(kinds.map(monsterSetOf)).toEqual(kinds.map(() => set));
    expect(SET_KINDS).toEqual(expect.arrayContaining(kinds));
    for (let older = 0; older < set; older++) expect(unseenBy(before, true, true, older)).toEqual(expect.arrayContaining(kinds));
    expect(unseenBy(before, true, true, set - 1).filter((kind) => monsterSetOf(kind) <= set).sort()).toEqual([...kinds].sort());
    expect(unseenBy(before, true, true, set).filter((kind) => monsterSetOf(kind) <= set)).toEqual([]);
    expect(unseenBy(before, true, true, MONSTER_SET)).toEqual([]);
  });

  test.each(hunts)("%s after %i people, everyone else gone, a phone on set %i hunting for six minutes always has a whole map's worth to fight", (map, people, phoneSet) => {
    const field = newField(map, T0, 7);
    field.miniAt = null;
    field.bossAt = null;
    const start = PLAINS[map].start;
    const level = levelOn(map);
    addFighter(field, Object.assign(newFighter("old", { level, exp: 0 }, start, T0), { unseen: unseenBy(before, true, true, phoneSet) }));
    for (let i = 1; i < people; i++) addFighter(field, newFighter(`p${i}`, { level, exp: 0 }, start, T0));
    advance(field, field.now + 5000);
    for (let i = 1; i < people; i++) removeFighter(field, `p${i}`);
    const me = field.fighters.old;
    const seen = () => field.monsters.filter((m) => listed(m.kind) && !me.unseen?.includes(m.kind));
    const counts: number[] = [];
    let kills = 0;
    for (let t = 0; t < 6 * 60_000; t += 3000) {
      Object.assign(me, { x: start.x, z: start.z, heading: 0, hp: maxHp(level), dead: false, lockedOn: null });
      const [target] = seen();
      if (target) {
        Object.assign(target, { x: start.x, z: start.z + 1, hp: 1, bornAt: -Infinity, restUntil: Infinity, chasing: null, push: null, stunUntil: 0, moving: false, wanderTo: null, move: null });
        me.input.attack = true;
        kills += advance(field, field.now + HIT_AT_MS + STEP_MS).filter((e) => e.kind === "kill").length;
        me.input.attack = false;
      }
      advance(field, field.now + 3000 - HIT_AT_MS - STEP_MS);
      counts.push(seen().length);
    }
    const want = monstersFor(map, 1);
    expect(kills).toBeGreaterThan(0);
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(want - 2);
    advance(field, field.now + RESPAWN_MS + STEP_MS);
    expect(seen()).toHaveLength(want);
  });
});

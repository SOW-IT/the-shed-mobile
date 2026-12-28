import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  gaitLift,
  gaitPace,
  gaitTilt,
  HIT_AT_MS,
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
  questExp,
  questsOn,
  QUESTS,
  removeFighter,
  RESPAWN_MS,
  sharesHere,
  spoilPrice,
  STEP_MS,
  tiltsForward,
  unseenBy,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
  type MoveKind,
  type PlainsMap,
} from "./plains";
import { WALK_SPEED } from "./world";

const T0 = 1_000_000;
const OLD = "2.17.350";
const NEW: readonly { kind: MonsterKind; level: number; map: PlainsMap; below: MonsterKind; above: MonsterKind }[] = [
  { kind: "scarab", level: 29, map: "ruins2", below: "cairn", above: "mummy" },
  { kind: "gargoyle", level: 31, map: "ruins2", below: "mummy", above: "asp" },
  { kind: "asp", level: 33, map: "ruins3", below: "gargoyle", above: "stone-golem" },
];
const MAPS: readonly PlainsMap[] = ["ruins2", "ruins3"];
const PERIODS: Partial<Record<MonsterKind, number>> = { scarab: 1400, gargoyle: 1600, asp: 1400 };
const OPEN: Partial<Record<PlainsMap, { x: number; z: number }>> = { ruins2: { x: 7, z: 6 }, ruins3: { x: -9, z: -2 } };
const openOn = (map: PlainsMap) => OPEN[map] ?? PLAINS[map].start;
const between = (value: number, a: number, b: number) => value > Math.min(a, b) && value < Math.max(a, b);
const movesOf = (kind: MonsterKind): MoveKind[] => (MONSTERS[kind].moves ?? (MONSTERS[kind].move ? [MONSTERS[kind].move] : [])).map((move) => move.kind);
const listed = (kind: MonsterKind) => !isBossKind(kind) && !isMiniKind(kind);

describe("a monster for Lv. 29, 31 and 33", () => {
  test("every level from 23 to 35 has an ordinary monster on a map's list but Lv. 28 and 32", () => {
    const levels = new Set(PLAINS_MAPS.filter((map) => !PLAINS[map].dungeon).flatMap((map) => PLAINS[map].monsters.filter(listed).map((kind) => MONSTERS[kind].level)));
    expect(Array.from({ length: 13 }, (_, i) => 23 + i).filter((level) => !levels.has(level))).toEqual([28, 32]);
  });

  test("each lives on one map, whose levels hold its own: Lv. 29 and 31 on The Ruins 2, Lv. 33 on The Ruins 3", () => {
    for (const { kind, map, level } of NEW) {
      expect(PLAINS_MAPS.filter((one) => PLAINS[one].monsters.includes(kind)), kind).toEqual([map]);
      expect(level).toBeGreaterThanOrEqual(PLAINS[map].recommended[0]);
      expect(level).toBeLessThanOrEqual(PLAINS[map].recommended[1] ?? 0);
    }
    expect(PLAINS.ruins2.monsters).toEqual(["skeleton", "skeleton", "skeleton", "skeleton", "mummy", "mummy", "scarab", "gargoyle"]);
    expect(PLAINS.ruins3.monsters).toEqual(["mummy", "mummy", "mummy", "mummy", "stone-golem", "stone-golem", "asp"]);
  });

  test.each(NEW)("the $kind sits between the $below and the $above: HP listed and in play, touch and EXP; its spoil no likelier and no dearer", ({ kind, level, below, above }) => {
    const [low, me, high] = [below, kind, above].map((one) => MONSTERS[one]);
    expect(me.level).toBe(level);
    expect(low.level).toBeLessThan(level);
    expect(high.level).toBeGreaterThan(level);
    expect(between(MONSTERS_BEFORE[kind].hp, MONSTERS_BEFORE[below].hp, MONSTERS_BEFORE[above].hp)).toBe(true);
    for (const pick of [(m: typeof me) => m.hp, (m: typeof me) => m.exp, (m: typeof me) => m.touch.min, (m: typeof me) => m.touch.max]) expect(between(pick(me), pick(low), pick(high)), String(pick(me))).toBe(true);
    expect(me.spoil.chance).toBeLessThanOrEqual(Math.min(low.spoil.chance, high.spoil.chance));
    expect(spoilPrice(me.spoil.id)).toBeLessThanOrEqual(Math.max(spoilPrice(low.spoil.id), spoilPrice(high.spoil.id)));
    expect(me.chaseSpeed).toBeLessThanOrEqual(Math.max(low.chaseSpeed, high.chaseSpeed));
  });

  test("their spoils sell as the other spoils of their maps: 1 coin on The Ruins 2, 2 on The Ruins 3, so the gargoyle's is a coin under the mummy's, which lives on The Ruins 3 too", () => {
    expect(NEW.map(({ kind }) => spoilPrice(MONSTERS[kind].spoil.id))).toEqual([1, 1, 2]);
    expect([spoilPrice("old-bone"), spoilPrice("linen-wrap"), spoilPrice("golem-core")]).toEqual([1, 2, 2]);
  });

  test("each has one move, and no other ordinary monster of its map has it", () => {
    expect(NEW.map(({ kind }) => movesOf(kind))).toEqual([["charge"], ["leap"], ["lunge"]]);
    for (const { kind, map } of NEW) for (const other of new Set(PLAINS[map].monsters)) if (other !== kind) expect(movesOf(other), `${kind} ${other}`).not.toContain(movesOf(kind)[0]);
    expect(MONSTERS["stone-golem"].stomp).toBeDefined();
  });

  test("each walks its own way and keeps its own speed on average", () => {
    const gaits = NEW.map(({ kind }) => MONSTERS[kind].gait);
    expect(new Set(gaits).size).toBe(NEW.length);
    for (const [kind, spec] of Object.entries(MONSTERS)) if (!NEW.some((one) => one.kind === kind)) expect(gaits).not.toContain(spec.gait);
    expect(gaits.map(tiltsForward)).toEqual([true, true, false]);
    for (const { kind } of NEW) {
      const samples = Array.from({ length: (PERIODS[kind] ?? 0) * 4 }, (_, i) => gaitPace(kind, 0, i));
      expect(samples.reduce((a, b) => a + b, 0) / samples.length, kind).toBeCloseTo(1, 2);
    }
  });

  const at = (period: number, share: number) => Math.round(period * 1000 + share * period);
  const range = (kind: MonsterKind, period: number, from: number, to: number, pick: typeof gaitLift) => Array.from({ length: Math.round((to - from) * period) }, (_, i) => pick(kind, 0, at(period, from) + i));

  test("the scarab skitters in four quick dashes, leaning into each, low to the ground, then stops", () => {
    const moving = range("scarab", 1400, 0, 1, gaitPace).map((pace) => pace > 0);
    expect(moving.filter((on, i) => on && !moving[i - 1])).toHaveLength(4);
    expect(gaitTilt("scarab", 0, at(1400, 0.05))).toBeGreaterThan(4.5);
    expect(Math.min(...range("scarab", 1400, 0, 1, gaitTilt))).toBe(0);
    expect(Math.max(...range("scarab", 1400, 0, 1, gaitLift))).toBe(0);
    expect([gaitPace("scarab", 0, at(1400, 0.13)), gaitPace("scarab", 0, at(1400, 0.8)), gaitTilt("scarab", 0, at(1400, 0.8))]).toEqual([0, 0, 0]);
  });

  test("the gargoyle hops twice on its little wings, leaning forward as it springs and back as it lands, then crouches", () => {
    const moving = range("gargoyle", 1600, 0, 1, gaitPace).map((pace) => pace > 0);
    expect(moving.filter((on, i) => on && !moving[i - 1])).toHaveLength(2);
    expect(gaitLift("gargoyle", 0, at(1600, 0.11))).toBeCloseTo(0.3, 2);
    expect(gaitLift("gargoyle", 0, at(1600, 0.41))).toBeCloseTo(0.3, 2);
    expect(gaitTilt("gargoyle", 0, at(1600, 0.055))).toBeGreaterThan(8);
    expect(gaitTilt("gargoyle", 0, at(1600, 0.165))).toBeLessThan(-8);
    expect([gaitPace("gargoyle", 0, at(1600, 0.26)), gaitPace("gargoyle", 0, at(1600, 0.8)), gaitLift("gargoyle", 0, at(1600, 0.8)), gaitTilt("gargoyle", 0, at(1600, 0.8))]).toEqual([0, 0, 0, 0]);
  });

  test("the asp sidewinds without stopping: it surges twice for each sway from side to side, and stays on the ground", () => {
    const paces = range("asp", 1400, 0, 1, gaitPace);
    expect(Math.min(...paces)).toBeGreaterThan(0.35);
    expect(gaitPace("asp", 0, at(1400, 0.125))).toBeCloseTo(1.6, 2);
    expect(gaitPace("asp", 0, at(1400, 0.625))).toBeCloseTo(1.6, 2);
    expect(gaitTilt("asp", 0, at(1400, 0.25))).toBeCloseTo(6, 2);
    expect(gaitTilt("asp", 0, at(1400, 0.75))).toBeCloseTo(-6, 2);
    expect(Math.max(...range("asp", 1400, 0, 1, gaitLift))).toBe(0);
  });

  test("a tilt or a lift never jumps as one step runs into the next", () => {
    for (const { kind } of NEW) {
      for (let t = 0; t < 2 * (PERIODS[kind] ?? 0); t++) {
        expect(Math.abs(gaitTilt(kind, 0, T0 + t + 1) - gaitTilt(kind, 0, T0 + t)), `${kind} tilt ${t}`).toBeLessThan(0.6);
        expect(Math.abs(gaitLift(kind, 0, T0 + t + 1) - gaitLift(kind, 0, T0 + t)), `${kind} lift ${t}`).toBeLessThan(0.02);
      }
    }
  });
});

const alone = (map: PlainsMap, me: { x: number; z: number }) => {
  const field = newField(map, T0, 7);
  field.miniAt = null;
  field.bossAt = null;
  addFighter(field, newFighter("me", { level: 35, exp: 0 }, me, field.now));
  field.monsters = [];
  field.respawns = [];
  field.owed = [];
  return field;
};
const put = (field: Field, kind: MonsterKind, at: { x: number; z: number }, chasing = "me"): Monster => {
  const m: Monster = { id: field.nextId++, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: MONSTERS[kind].hp, chasing, farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: T0 - 10_000, nextMoveAt: 0 };
  field.monsters.push(m);
  return m;
};

describe("their moves", () => {
  const fight = (kind: MonsterKind, map: PlainsMap, off: number, walk: "still" | "aside") => {
    const at = openOn(map);
    const field = alone(map, at);
    const m = put(field, kind, { x: at.x - off, z: at.z });
    const me = field.fighters.me;
    let started: number | null = null;
    let marked = false;
    const events: FieldEvent[] = [];
    for (let t = 0; t < 6000; t += STEP_MS) {
      if (m.move) started ??= t;
      if (started !== null && !m.move) break;
      if (m.move) marked = true;
      if (marked && walk === "aside") me.z += (WALK_SPEED * STEP_MS) / 1000;
      me.hp = maxHp(35);
      field.monsters = [m];
      const during = Boolean(m.move);
      const stepped = advance(field, field.now + STEP_MS);
      if (during) events.push(...stepped);
    }
    expect(started).not.toBeNull();
    expect(marked).toBe(true);
    return events.filter((e) => e.kind === "hurt" && e.fighter === "me").length;
  };

  test.each([
    ["scarab", 3.5],
    ["gargoyle", 3],
    ["asp", 2.6],
  ] as const)("the %s hurts whoever stands still, and nobody who walks aside as its mark shows", (kind, off) => {
    const map = NEW.find((one) => one.kind === kind)?.map ?? "ruins2";
    expect(fight(kind, map, off, "still")).toBeGreaterThan(0);
    expect(fight(kind, map, off, "aside")).toBe(0);
  });

  test("each move hits within its neighbours' moves and slams, a new neighbour counted as the mummy below it or the stone golem above it", () => {
    const hit = (kind: MonsterKind) => MONSTERS[kind].move?.damage ?? MONSTERS[kind].stomp?.damage ?? { min: 0, max: 0 };
    const older = (kind: MonsterKind, instead: MonsterKind): MonsterKind => (NEW.some((one) => one.kind === kind) ? instead : kind);
    for (const { kind, below, above } of NEW) {
      const [low, high] = [older(below, "mummy"), older(above, "stone-golem")];
      expect(hit(kind).min, kind).toBeGreaterThanOrEqual(Math.min(hit(low).min, hit(high).min));
      expect(hit(kind).max, kind).toBeLessThanOrEqual(Math.max(hit(low).max, hit(high).max));
    }
    expect(NEW.map(({ kind }) => hit(kind))).toEqual([
      { min: 31, max: 35 },
      { min: 76, max: 86 },
      { min: 82, max: 93 },
    ]);
  });
});

describe("the quests of The Ruins 2 and 3", () => {
  test("keep their EXP and coins; the follow-ups climb through the new monsters, each keeping its old goal for older phones (28 Dec)", () => {
    const now = Object.fromEntries(MAPS.flatMap(questsOn).map((id) => [id, { goal: QUESTS[id].goal, ...("before" in QUESTS[id] ? { before: QUESTS[id].before } : {}), exp: questExp(id), coins: QUESTS[id].coins }]));
    expect(now).toEqual({
      "under-wraps": { goal: { skeleton: 10, mummy: 5 }, exp: 5705, coins: 0 },
      "bare-bones": { goal: { skeleton: 12, scarab: 6, mummy: 10 }, before: { skeleton: 20, mummy: 10 }, exp: 6845, coins: 0 },
      "curse-of-the-tomb": { goal: { scarab: 10, mummy: 20, gargoyle: 10 }, before: { skeleton: 32, mummy: 16 }, exp: 8210, coins: 0 },
      "its-a-wrap": { goal: { scarab: 12, mummy: 24, gargoyle: 10 }, before: { skeleton: 36, mummy: 18 }, exp: 9855, coins: 0 },
      "set-in-stone": { goal: { mummy: 10, "stone-golem": 5 }, exp: 7555, coins: 0 },
      "rock-bottom": { goal: { mummy: 10, asp: 6, "stone-golem": 12 }, before: { mummy: 20, "stone-golem": 10 }, exp: 9070, coins: 0 },
      "heart-of-stone": { goal: { mummy: 15, asp: 10, "stone-golem": 20 }, before: { mummy: 32, "stone-golem": 16 }, exp: 10885, coins: 0 },
      "stone-cold": { goal: { mummy: 15, asp: 10, "stone-golem": 25 }, before: { mummy: 36, "stone-golem": 18 }, exp: 13060, coins: 0 },
    });
  });
});

describe("how many there are", () => {
  const sharesFor = (map: PlainsMap, levels: readonly number[], older = 0) => {
    const field = newField(map, T0, 7);
    levels.forEach((level, i) => addFighter(field, Object.assign(newFighter(`p${i}`, { level, exp: 0 }, PLAINS[map].start, T0), i < older ? { unseen: unseenBy(OLD, true, true, 6) } : {})));
    return Object.fromEntries([...sharesHere(field)].filter(([, n]) => n > 0));
  };

  test("alone, The Ruins 2 holds 8: four skeletons and two mummies as before, and two of the new monster nearest your level", () => {
    expect(monstersFor("ruins2", 1)).toBe(8);
    expect([27, 28, 29, 30, 31].map((level) => sharesFor("ruins2", [level]))).toEqual([
      { skeleton: 4, mummy: 2, scarab: 2 },
      { skeleton: 4, mummy: 2, scarab: 2 },
      { skeleton: 4, mummy: 2, scarab: 2 },
      { skeleton: 4, mummy: 2, scarab: 1, gargoyle: 1 },
      { skeleton: 4, mummy: 2, gargoyle: 2 },
    ]);
  });

  test("alone, The Ruins 3 holds 6: three mummies and two stone golems as before, and an asp", () => {
    expect(monstersFor("ruins3", 1)).toBe(6);
    for (const level of [31, 33, 35]) expect(sharesFor("ruins3", [level])).toEqual({ mummy: 3, "stone-golem": 2, asp: 1 });
  });

  test("one person gets two more than before on The Ruins 2 and one more on The Ruins 3", () => {
    expect(MAPS.map((map) => monstersFor(map, 1))).toEqual([8, 6]);
    expect(MAPS.map((map) => PLAINS[map].alone)).toEqual([8, 6]);
  });

  test("two people or more get as many as before, the new kinds taking a share of them", () => {
    expect(MAPS.map((map) => [2, 3, 4, 5, 6, 7, 8].map((people) => monstersFor(map, people)))).toEqual([
      [10, 13, 17, 20, 22, 24, 24],
      [9, 12, 15, 17, 20, 22, 22],
    ]);
    expect([2, 4, 8].map((people) => sharesFor("ruins2", Array.from({ length: people }, () => 29)))).toEqual([
      { skeleton: 5, mummy: 3, scarab: 1, gargoyle: 1 },
      { skeleton: 9, mummy: 4, scarab: 2, gargoyle: 2 },
      { skeleton: 12, mummy: 6, scarab: 3, gargoyle: 3 },
    ]);
    expect([2, 4, 8].map((people) => sharesFor("ruins3", Array.from({ length: people }, () => 33)))).toEqual([
      { mummy: 5, "stone-golem": 3, asp: 1 },
      { mummy: 9, "stone-golem": 4, asp: 2 },
      { mummy: 13, "stone-golem": 6, asp: 3 },
    ]);
  });

  test("a phone from before alone gets the map's number of the kinds it knows, and beside an updated phone the kinds it knows at their shares", () => {
    expect(MAPS.map((map) => sharesFor(map, [PLAINS[map].recommended[0]], 1))).toEqual([
      { skeleton: 5, mummy: 3 },
      { mummy: 4, "stone-golem": 2 },
    ]);
    expect(sharesFor("ruins2", [29, 29], 2)).toEqual({ skeleton: 7, mummy: 3 });
    expect(sharesFor("ruins2", [29, 29], 1)).toEqual({ skeleton: 5, mummy: 3, scarab: 1, gargoyle: 1 });
  });
});

describe("phones from before them", () => {
  test("the three are set 7: a phone on set 6 or less never sees them, and today's sees them all", () => {
    expect(MONSTER_SET).toBeGreaterThanOrEqual(7);
    expect(NEW.map(({ kind }) => monsterSetOf(kind))).toEqual([7, 7, 7]);
    for (const set of [0, 1, 2, 3, 4, 5, 6]) expect(unseenBy(OLD, true, true, set)).toEqual(expect.arrayContaining(NEW.map(({ kind }) => kind)));
    expect(unseenBy(OLD, true, true, 6).filter((kind) => monsterSetOf(kind) <= 7)).toEqual(NEW.map(({ kind }) => kind));
    expect(unseenBy(OLD, true, true, MONSTER_SET)).toEqual([]);
  });

  test.each(NEW)("the $kind never hurts a fighter on set 6 beside the one it chases, and that fighter never hits it", ({ kind, map }) => {
    const at = openOn(map);
    const field = alone(map, at);
    addFighter(field, Object.assign(newFighter("old", { level: 35, exp: 0 }, at, field.now), { unseen: unseenBy(OLD, true, true, 6) }));
    const m = put(field, kind, { x: at.x - 2.5, z: at.z });
    const { me, old } = field.fighters;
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

  test.each([
    ["ruins2", 2, 6],
    ["ruins2", 8, 0],
    ["ruins2", 4, 6],
    ["ruins3", 2, 6],
    ["ruins3", 8, 4],
  ] as const)("%s after %i people, everyone else gone, a phone on set %i hunting for six minutes always has a whole map's worth to fight", (map, people, set) => {
    const field = newField(map, T0, 7);
    field.miniAt = null;
    field.bossAt = null;
    const start = PLAINS[map].start;
    addFighter(field, Object.assign(newFighter("old", { level: 35, exp: 0 }, start, T0), { unseen: unseenBy(OLD, true, true, set) }));
    for (let i = 1; i < people; i++) addFighter(field, newFighter(`p${i}`, { level: 35, exp: 0 }, start, T0));
    advance(field, field.now + 5000);
    for (let i = 1; i < people; i++) removeFighter(field, `p${i}`);
    const me = field.fighters.old;
    const seen = () => field.monsters.filter((m) => listed(m.kind) && !me.unseen?.includes(m.kind)).length;
    const counts: number[] = [];
    let kills = 0;
    for (let t = 0; t < 6 * 60_000; t += 3000) {
      Object.assign(me, { x: start.x, z: start.z, heading: 0, hp: maxHp(35), dead: false, lockedOn: null });
      const target = field.monsters.find((m) => listed(m.kind) && !me.unseen?.includes(m.kind));
      if (target) {
        Object.assign(target, { x: start.x, z: start.z + 1, hp: 1, bornAt: -Infinity, restUntil: Infinity, chasing: null, push: null, stunUntil: 0, moving: false, wanderTo: null, move: null });
        me.input.attack = true;
        kills += advance(field, field.now + HIT_AT_MS + STEP_MS).filter((e) => e.kind === "kill").length;
        me.input.attack = false;
      }
      advance(field, field.now + 3000 - HIT_AT_MS - STEP_MS);
      counts.push(seen());
    }
    const want = monstersFor(map, 1);
    expect(kills).toBeGreaterThan(0);
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(want - 2);
    advance(field, field.now + RESPAWN_MS + STEP_MS);
    expect(seen()).toBe(want);
  });
});

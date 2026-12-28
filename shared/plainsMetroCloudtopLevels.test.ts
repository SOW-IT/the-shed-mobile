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
  pulseRise,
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
  { kind: "pigeon", level: 67, map: "metro1", below: "tunnel-rat", above: "lamp-moth" },
  { kind: "mop-bucket", level: 69, map: "metro2", below: "lamp-moth", above: "track-cricket" },
  { kind: "sky-jelly", level: 70, map: "cloudtop", below: "mop-bucket", above: "cloud-lamb" },
];
const MAPS = NEW.map(({ map }) => map);
const PERIODS: Partial<Record<MonsterKind, number>> = { pigeon: 1000, "mop-bucket": 1800, "sky-jelly": 1600 };
const OPEN: Partial<Record<PlainsMap, { x: number; z: number }>> = { metro1: { x: 5, z: 3 }, metro2: { x: 8, z: 4 }, cloudtop: { x: 0, z: -1 } };
const openOn = (map: PlainsMap) => OPEN[map] ?? PLAINS[map].start;
const between = (value: number, a: number, b: number) => value > Math.min(a, b) && value < Math.max(a, b);
const movesOf = (kind: MonsterKind): MoveKind[] => (MONSTERS[kind].moves ?? (MONSTERS[kind].move ? [MONSTERS[kind].move] : [])).map((move) => move.kind);
const listed = (kind: MonsterKind) => !isBossKind(kind) && !isMiniKind(kind);

describe("a monster for Lv. 67, 69 and 70", () => {
  test("every level from 65 to 75 has an ordinary monster on a map's list", () => {
    const levels = new Set(PLAINS_MAPS.filter((map) => !PLAINS[map].dungeon).flatMap((map) => PLAINS[map].monsters.filter(listed).map((kind) => MONSTERS[kind].level)));
    expect(Array.from({ length: 11 }, (_, i) => 65 + i).filter((level) => !levels.has(level))).toEqual([]);
  });

  test("each lives on one map, whose levels hold its own, and each of those maps has one new monster", () => {
    for (const { kind, map, level } of NEW) {
      expect(PLAINS_MAPS.filter((one) => PLAINS[one].monsters.includes(kind)), kind).toEqual([map]);
      expect(level).toBeGreaterThanOrEqual(PLAINS[map].recommended[0]);
      expect(level).toBeLessThanOrEqual(PLAINS[map].recommended[1] ?? 0);
    }
    expect(new Set(MAPS).size).toBe(NEW.length);
  });

  test.each(NEW)("the $kind sits between the $below and the $above: HP, touch and EXP, spoils no likelier and no dearer", ({ kind, level, below, above }) => {
    const [low, me, high] = [below, kind, above].map((one) => MONSTERS[one]);
    expect(me.level).toBe(level);
    expect(low.level).toBeLessThan(level);
    expect(high.level).toBeGreaterThan(level);
    for (const pick of [(m: typeof me) => m.hp, (m: typeof me) => m.exp, (m: typeof me) => m.touch.min, (m: typeof me) => m.touch.max]) expect(between(pick(me), pick(low), pick(high)), String(pick(me))).toBe(true);
    expect(me.spoil.chance).toBeLessThanOrEqual(Math.min(low.spoil.chance, high.spoil.chance));
    expect(spoilPrice(me.spoil.id)).toBeLessThanOrEqual(Math.max(spoilPrice(low.spoil.id), spoilPrice(high.spoil.id)));
    expect(spoilPrice(me.spoil.id)).toBeGreaterThanOrEqual(Math.min(spoilPrice(low.spoil.id), spoilPrice(high.spoil.id)));
    expect(me.chaseSpeed).toBeLessThanOrEqual(Math.max(low.chaseSpeed, high.chaseSpeed));
  });

  test("the mop bucket is the drain eel's level, as hard to beat and paying as much", () => {
    expect(MONSTERS["mop-bucket"].level).toBe(MONSTERS["drain-eel"].level);
    expect(MONSTERS["mop-bucket"].exp).toBe(MONSTERS["drain-eel"].exp);
    expect(MONSTERS["mop-bucket"].touch).toEqual(MONSTERS["drain-eel"].touch);
    expect(MONSTERS["mop-bucket"].hp / MONSTERS["drain-eel"].hp).toBeCloseTo(1, 1);
  });

  test("each has one move, and no other ordinary monster of its map has it", () => {
    expect(NEW.map(({ kind }) => movesOf(kind))).toEqual([["charge"], ["star"], ["leap"]]);
    for (const { kind, map } of NEW) for (const other of new Set([...PLAINS[map].monsters, ...(PLAINS[map].drains ? (["drain-eel"] as const) : [])])) if (other !== kind) expect(movesOf(other), `${kind} ${other}`).not.toContain(movesOf(kind)[0]);
  });

  test("each walks its own way and keeps its own speed on average", () => {
    const gaits = NEW.map(({ kind }) => MONSTERS[kind].gait);
    expect(new Set(gaits).size).toBe(NEW.length);
    for (const [kind, spec] of Object.entries(MONSTERS)) if (!NEW.some((one) => one.kind === kind)) expect(gaits).not.toContain(spec.gait);
    expect(gaits.map(tiltsForward)).toEqual([true, true, true]);
    for (const { kind } of NEW) {
      const samples = Array.from({ length: (PERIODS[kind] ?? 0) * 4 }, (_, i) => gaitPace(kind, 0, i));
      expect(samples.reduce((a, b) => a + b, 0) / samples.length, kind).toBeCloseTo(1, 2);
    }
  });

  const at = (period: number, share: number) => Math.round(period * 1000 + share * period);
  const range = (kind: MonsterKind, period: number, from: number, to: number, pick: typeof gaitLift) => Array.from({ length: Math.round((to - from) * period) }, (_, i) => pick(kind, 0, at(period, from) + i));

  test("the pigeon struts in five quick steps, nodding forward and back on each, then stops", () => {
    const moving = range("pigeon", 1000, 0, 1, gaitPace).map((pace) => pace > 0);
    expect(moving.filter((on, i) => on && !moving[i - 1])).toHaveLength(5);
    expect(gaitTilt("pigeon", 0, at(1000, 0.025))).toBeGreaterThan(5);
    expect(gaitTilt("pigeon", 0, at(1000, 0.075))).toBeLessThan(-5);
    expect(Math.max(...range("pigeon", 1000, 0, 0.7, gaitLift))).toBeCloseTo(0.08, 2);
    expect([gaitPace("pigeon", 0, at(1000, 0.12)), gaitPace("pigeon", 0, at(1000, 0.8)), gaitTilt("pigeon", 0, at(1000, 0.8))]).toEqual([0, 0, 0]);
  });

  test("the mop bucket rolls on its castors with a small wobble, then brakes, tipping forward and rocking back, and stands", () => {
    const rolling = range("mop-bucket", 1800, 0, 0.55, gaitTilt);
    expect(Math.max(...rolling.map(Math.abs))).toBeLessThan(2.6);
    expect(new Set(range("mop-bucket", 1800, 0, 0.55, gaitPace))).toEqual(new Set([1 / 0.55]));
    expect(Math.max(...range("mop-bucket", 1800, 0, 1, gaitLift))).toBe(0);
    const braking = range("mop-bucket", 1800, 0.55, 0.85, gaitTilt);
    expect(Math.max(...braking)).toBeGreaterThan(5);
    expect(Math.min(...braking)).toBeLessThan(-2);
    expect(braking.findIndex((tilt) => tilt > 5)).toBeLessThan(braking.findIndex((tilt) => tilt < -2));
    expect([gaitPace("mop-bucket", 0, at(1800, 0.7)), gaitPace("mop-bucket", 0, at(1800, 0.9)), gaitTilt("mop-bucket", 0, at(1800, 0.9))]).toEqual([0, 0, 0]);
  });

  test("the sky jelly never touches the ground: it surges forward leaning in, rises, and slows leaning back as it sinks", () => {
    const lifts = range("sky-jelly", 1600, 0, 1, gaitLift);
    expect(Math.min(...lifts)).toBeGreaterThan(0.15);
    expect(gaitLift("sky-jelly", 0, at(1600, 0.25))).toBeGreaterThan(gaitLift("sky-jelly", 0, at(1600, 0.75)) + 0.5);
    expect(gaitPace("sky-jelly", 0, at(1600, 0))).toBeGreaterThan(1.8);
    expect(gaitPace("sky-jelly", 0, at(1600, 0.5))).toBeLessThan(0.2);
    expect(gaitTilt("sky-jelly", 0, at(1600, 0))).toBeGreaterThan(5);
    expect(gaitTilt("sky-jelly", 0, at(1600, 0.5))).toBeLessThan(-5);
  });

  test("the sky jelly's bell squeezes by how far it has risen: fully at its highest, wide open at its lowest, as it was at its middle height", () => {
    expect(pulseRise(gaitLift("sky-jelly", 0, at(1600, 0.25)))).toBeCloseTo(1, 5);
    expect(pulseRise(gaitLift("sky-jelly", 0, at(1600, 0.75)))).toBeCloseTo(-1, 5);
    expect(pulseRise(gaitLift("sky-jelly", 0, at(1600, 0)))).toBeCloseTo(0, 5);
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
  addFighter(field, newFighter("me", { level: 70, exp: 0 }, me, field.now));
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
    const spec = MONSTERS[kind].move;
    if (!spec) throw new Error(`expected a move for the ${kind}`);
    let started: number | null = null;
    let marked = false;
    const events: FieldEvent[] = [];
    for (let t = 0; t < 6000; t += STEP_MS) {
      if (m.move) started ??= t;
      if (started !== null && !m.move) break;
      if (m.move) marked = true;
      if (marked && walk === "aside") me.z += (WALK_SPEED * STEP_MS) / 1000;
      me.hp = maxHp(70);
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
    ["pigeon", 3.5],
    ["mop-bucket", 2.6],
    ["sky-jelly", 3],
  ] as const)("the %s hurts whoever stands still, and nobody who walks aside as its mark shows", (kind, off) => {
    const map = NEW.find((one) => one.kind === kind)?.map ?? "metro1";
    expect(fight(kind, map, off, "still")).toBeGreaterThan(0);
    expect(fight(kind, map, off, "aside")).toBe(0);
  });

  test("the mop bucket's four lines leave room to walk between their splashes", () => {
    const move = MONSTERS["mop-bucket"].move;
    const rays = move?.rays ?? { count: 0, at: [] };
    expect(rays.count).toBe(4);
    for (const ring of rays.at) expect(2 * ring * Math.sin(Math.PI / rays.count)).toBeGreaterThan(2 * (move?.radius ?? 0) + 0.4);
  });

  test("each move hits within its neighbours' moves", () => {
    const hit = (kind: MonsterKind) => MONSTERS[kind].move?.damage ?? MONSTERS[kind].moves?.[0]?.damage ?? { min: 0, max: 0 };
    for (const { kind, below, above } of NEW) {
      expect(hit(kind).min, kind).toBeGreaterThanOrEqual(Math.min(hit(below).min, hit(above).min));
      expect(hit(kind).max, kind).toBeLessThanOrEqual(Math.max(hit(below).max, hit(above).max));
    }
  });
});

describe("the quests of The Metro 1 and 2 and The Cloudtop", () => {
  test("keep their EXP and coins; the follow-ups climb through the new monsters, each keeping its old goal for older phones (28 Dec)", () => {
    const now = Object.fromEntries(MAPS.flatMap(questsOn).map((id) => [id, { goal: QUESTS[id].goal, ...("before" in QUESTS[id] ? { before: QUESTS[id].before } : {}), exp: questExp(id), coins: QUESTS[id].coins }]));
    expect(now).toEqual({
      "mind-the-gap": { goal: { "tunnel-rat": 15 }, exp: 128010, coins: 2 },
      "rat-run": { goal: { "tunnel-rat": 20, pigeon: 10 }, before: { "tunnel-rat": 30 }, exp: 153615, coins: 3 },
      "end-of-the-line": { goal: { "tunnel-rat": 30, pigeon: 18 }, before: { "tunnel-rat": 48 }, exp: 184340, coins: 3 },
      "moths-to-the-lamp": { goal: { "tunnel-rat": 9, "lamp-moth": 6 }, exp: 152090, coins: 3 },
      "change-here": { goal: { "tunnel-rat": 12, "lamp-moth": 10, "mop-bucket": 8 }, before: { "tunnel-rat": 18, "lamp-moth": 12 }, exp: 182510, coins: 3 },
      "all-change": { goal: { "tunnel-rat": 18, "lamp-moth": 18, "mop-bucket": 12 }, before: { "tunnel-rat": 29, "lamp-moth": 19 }, exp: 219010, coins: 3 },
      "counting-sheep": { goal: { "cloud-lamb": 10, "sky-ray": 6, thunderhead: 3 }, exp: 214690, coins: 2 },
      "head-in-the-clouds": { goal: { "cloud-lamb": 15, "sky-jelly": 8, "sky-ray": 15 }, before: { "cloud-lamb": 18, "sky-ray": 12, thunderhead: 6 }, exp: 257630, coins: 2 },
      "silver-lining": { goal: { "cloud-lamb": 24, "sky-ray": 16, thunderhead: 8 }, exp: 309155, coins: 2 },
      "storm-in-a-teacup": { goal: { "cloud-lamb": 27, "sky-ray": 18, thunderhead: 9 }, exp: 370985, coins: 2 },
      "steal-their-thunder": { goal: { "cloud-lamb": 33, "sky-ray": 22, thunderhead: 11 }, exp: 445180, coins: 2 },
    });
  });
});

describe("how many there are", () => {
  const sharesFor = (map: PlainsMap, levels: readonly number[], older = 0) => {
    const field = newField(map, T0, 7);
    levels.forEach((level, i) => addFighter(field, Object.assign(newFighter(`p${i}`, { level, exp: 0 }, PLAINS[map].start, T0), i < older ? { unseen: unseenBy(OLD, true, true, 5) } : {})));
    return Object.fromEntries([...sharesHere(field)].filter(([, n]) => n > 0));
  };
  const firstLevel = (map: PlainsMap) => PLAINS[map].recommended[0];

  test.each([
    ["metro1", 7, { "tunnel-rat": 6, pigeon: 1 }],
    ["metro2", 8, { "tunnel-rat": 4, "lamp-moth": 3, "mop-bucket": 1 }],
    ["cloudtop", 8, { "cloud-lamb": 3, "sky-ray": 2, thunderhead: 2, "sky-jelly": 1 }],
  ] as const)("alone, %s holds %i", (map, count, mix) => {
    expect(monstersFor(map, 1)).toBe(count);
    for (const level of [firstLevel(map), PLAINS[map].recommended[1] ?? 0]) expect(sharesFor(map, [level])).toEqual(mix);
  });

  test("one person gets two more than before on The Metro 1, and as many on The Metro 2 and The Cloudtop", () => {
    const before = [5, 8, 8];
    expect(MAPS.map((map) => monstersFor(map, 1) - before[MAPS.indexOf(map)])).toEqual([2, 0, 0]);
    expect(MAPS.map((map) => PLAINS[map].alone)).toEqual([7, undefined, undefined]);
  });

  test("two people or more get as many as before, the new kinds taking a share of them", () => {
    expect(MAPS.map((map) => [2, 3, 4, 5, 6, 7, 8].map((people) => monstersFor(map, people)))).toEqual([
      [9, 12, 15, 18, 20, 22, 22],
      [12, 17, 21, 24, 24, 24, 24],
      [13, 18, 22, 24, 24, 24, 24],
    ]);
    expect([2, 4, 8].map((people) => sharesFor("metro1", Array.from({ length: people }, () => 65)))).toEqual([
      { "tunnel-rat": 8, pigeon: 1 },
      { "tunnel-rat": 13, pigeon: 2 },
      { "tunnel-rat": 19, pigeon: 3 },
    ]);
    expect([2, 4, 8].map((people) => sharesFor("cloudtop", Array.from({ length: people }, () => 70)))).toEqual([
      { "cloud-lamb": 5, "sky-ray": 4, thunderhead: 2, "sky-jelly": 2 },
      { "cloud-lamb": 10, "sky-ray": 6, thunderhead: 3, "sky-jelly": 3 },
      { "cloud-lamb": 10, "sky-ray": 7, thunderhead: 4, "sky-jelly": 3 },
    ]);
  });

  test("a phone from before alone gets the map's number of the kinds it knows, and beside an updated phone the kinds it knows at their shares", () => {
    expect(MAPS.map((map) => sharesFor(map, [firstLevel(map)], 1))).toEqual([{ "tunnel-rat": 7 }, { "tunnel-rat": 5, "lamp-moth": 3 }, { "cloud-lamb": 3, "sky-ray": 3, thunderhead: 2 }]);
    expect(sharesFor("metro1", [65, 65], 2)).toEqual({ "tunnel-rat": 9 });
    expect(sharesFor("metro1", [65, 65], 1)).toEqual({ "tunnel-rat": 8, pigeon: 1 });
  });
});

describe("phones from before them", () => {
  test("the three are set 6: a phone on set 5 or less never sees them, and today's sees them all", () => {
    expect(MONSTER_SET).toBeGreaterThanOrEqual(6);
    expect(NEW.map(({ kind }) => monsterSetOf(kind))).toEqual([6, 6, 6]);
    for (const set of [0, 1, 2, 3, 4, 5]) expect(unseenBy(OLD, true, true, set)).toEqual(expect.arrayContaining(NEW.map(({ kind }) => kind)));
    expect(unseenBy(OLD, true, true, 5).filter((kind) => monsterSetOf(kind) <= 6)).toEqual(NEW.map(({ kind }) => kind));
    expect(unseenBy(OLD, true, true, MONSTER_SET)).toEqual([]);
  });

  test.each(NEW)("the $kind never hurts a fighter on set 5 beside the one it chases, and that fighter never hits it", ({ kind, map }) => {
    const at = openOn(map);
    const field = alone(map, at);
    addFighter(field, Object.assign(newFighter("old", { level: 70, exp: 0 }, at, field.now), { unseen: unseenBy(OLD, true, true, 5) }));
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
    ["metro1", 2, 5],
    ["metro1", 8, 0],
    ["metro2", 4, 5],
    ["cloudtop", 2, 3],
    ["cloudtop", 8, 5],
  ] as const)("%s after %i people, everyone else gone, a phone on set %i hunting for six minutes always has a whole map's worth to fight", (map, people, set) => {
    const field = newField(map, T0, 7);
    field.miniAt = null;
    field.bossAt = null;
    const start = PLAINS[map].start;
    addFighter(field, Object.assign(newFighter("old", { level: 70, exp: 0 }, start, T0), { unseen: unseenBy(OLD, true, true, set) }));
    for (let i = 1; i < people; i++) addFighter(field, newFighter(`p${i}`, { level: 70, exp: 0 }, start, T0));
    advance(field, field.now + 5000);
    for (let i = 1; i < people; i++) removeFighter(field, `p${i}`);
    const me = field.fighters.old;
    const seen = () => field.monsters.filter((m) => listed(m.kind) && m.kind !== "drain-eel" && !me.unseen?.includes(m.kind)).length;
    const counts: number[] = [];
    let kills = 0;
    for (let t = 0; t < 6 * 60_000; t += 3000) {
      Object.assign(me, { x: start.x, z: start.z, heading: 0, hp: maxHp(70), dead: false, lockedOn: null });
      const target = field.monsters.find((m) => listed(m.kind) && m.kind !== "drain-eel" && !me.unseen?.includes(m.kind));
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

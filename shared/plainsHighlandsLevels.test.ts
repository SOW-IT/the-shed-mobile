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
  type PlainsMap,
} from "./plains";
import { WALK_SPEED } from "./world";

const T0 = 1_000_000;
const OLD = "2.17.348";
const NEW: readonly { kind: MonsterKind; level: number; map: PlainsMap; below: MonsterKind; above: MonsterKind }[] = [
  { kind: "thistle", level: 22, map: "highlands2", below: "boar", above: "hawk" },
  { kind: "haggis", level: 25, map: "highlands3", below: "bat", above: "skeleton" },
  { kind: "cairn", level: 27, map: "highlands3", below: "bull", above: "mummy" },
];
const PERIODS: Partial<Record<MonsterKind, number>> = { thistle: 1500, haggis: 1200, cairn: 2000 };
const OPEN: Partial<Record<PlainsMap, { x: number; z: number }>> = { highlands2: { x: 0, z: 0 }, highlands3: { x: 2, z: -3 } };
const openOn = (map: PlainsMap) => OPEN[map] ?? PLAINS[map].start;
const between = (value: number, a: number, b: number) => value > Math.min(a, b) && value < Math.max(a, b);

describe("a monster for Lv. 22, 25 and 27", () => {
  test("The Highlands 2 has a monster at 21, 22 and 23, and The Highlands 3 at 23, 25, 26 and 27", () => {
    const levelsOn = (map: PlainsMap) => [...new Set(PLAINS[map].monsters.map((kind) => MONSTERS[kind].level))].sort((a, b) => a - b);
    expect([levelsOn("highlands2"), levelsOn("highlands3")]).toEqual([[21, 22, 23], [23, 25, 26, 27]]);
    for (const { kind, map } of NEW) expect(PLAINS_MAPS.filter((one) => PLAINS[one].monsters.includes(kind))).toEqual([map]);
    for (const { level, map } of NEW) expect(level).toBeGreaterThanOrEqual(PLAINS[map].recommended[0]);
    for (const { level, map } of NEW) expect(level).toBeLessThanOrEqual(PLAINS[map].recommended[1] ?? 0);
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

  test("each has a move no other listed monster of its map has", () => {
    expect(NEW.map(({ kind }) => MONSTERS[kind].move?.kind)).toEqual(["throw", "leap", "barrage"]);
    for (const { kind, map } of NEW) for (const other of PLAINS[map].monsters) if (other !== kind) expect(MONSTERS[other].move?.kind, `${kind} ${other}`).not.toBe(MONSTERS[kind].move?.kind);
  });

  test("each walks its own way and keeps its own speed on average", () => {
    const gaits = NEW.map(({ kind }) => MONSTERS[kind].gait);
    expect(new Set(gaits).size).toBe(3);
    for (const [kind, spec] of Object.entries(MONSTERS)) if (!NEW.some((one) => one.kind === kind)) expect(gaits).not.toContain(spec.gait);
    expect(gaits.map(tiltsForward)).toEqual([false, true, true]);
    for (const { kind } of NEW) {
      const samples = Array.from({ length: (PERIODS[kind] ?? 0) * 4 }, (_, i) => gaitPace(kind, 0, i));
      expect(samples.reduce((a, b) => a + b, 0) / samples.length, kind).toBeCloseTo(1, 2);
    }
  });

  test("the thistle shuffles one way and then the other, then stops and shakes; the haggis lollops along leaning to its short legs, then stops; the cairn totters forward twice, rocks back between and wobbles still", () => {
    const at = (period: number, share: number) => Math.round(period * 1000 + share * period);
    expect(gaitTilt("thistle", 0, at(1500, 0.11))).toBeGreaterThan(5);
    expect(gaitTilt("thistle", 0, at(1500, 0.41))).toBeLessThan(-5);
    expect(gaitPace("thistle", 0, at(1500, 0.11))).toBeGreaterThan(0);
    expect(gaitPace("thistle", 0, at(1500, 0.65))).toBe(0);
    expect(Math.max(...Array.from({ length: 300 }, (_, i) => Math.abs(gaitTilt("thistle", 0, at(1500, 0.6) + i))))).toBeGreaterThan(3);
    const run = Array.from({ length: 780 }, (_, i) => gaitTilt("haggis", 0, at(1200, 0) + i));
    expect(run.reduce((a, b) => a + b, 0) / run.length).toBeGreaterThan(5);
    expect(Math.max(...Array.from({ length: 780 }, (_, i) => gaitLift("haggis", 0, at(1200, 0) + i)))).toBeCloseTo(0.7, 1);
    expect([gaitPace("haggis", 0, at(1200, 0.8)), gaitTilt("haggis", 0, at(1200, 0.8))]).toEqual([0, 0]);
    for (const share of [0.19, 0.53]) {
      expect(gaitTilt("cairn", 0, at(2000, share)), String(share)).toBeGreaterThan(12);
      expect(gaitPace("cairn", 0, at(2000, share)), String(share)).toBeGreaterThan(0);
    }
    expect(gaitTilt("cairn", 0, at(2000, 0.36))).toBeLessThan(-4);
    expect(gaitPace("cairn", 0, at(2000, 0.36))).toBe(0);
    expect(gaitPace("cairn", 0, at(2000, 0.75))).toBe(0);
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
  addFighter(field, newFighter("me", { level: 27, exp: 0 }, me, field.now));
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
      if (m.move && (!spec.shots || m.move.shots?.length)) marked = true;
      if (marked && walk === "aside") me.z += (WALK_SPEED * STEP_MS) / 1000;
      me.hp = maxHp(27);
      field.monsters = [m];
      events.push(...advance(field, field.now + STEP_MS));
    }
    expect(started).not.toBeNull();
    expect(marked).toBe(true);
    return events.filter((e) => e.kind === "hurt" && e.fighter === "me").length;
  };

  test.each([
    ["thistle", 3.5],
    ["haggis", 3],
    ["cairn", 4],
  ] as const)("the %s hurts whoever stands still, and nobody who walks aside as its mark shows", (kind, off) => {
    const map = NEW.find((one) => one.kind === kind)?.map ?? "highlands3";
    expect(fight(kind, map, off, "still")).toBeGreaterThan(0);
    expect(fight(kind, map, off, "aside")).toBe(0);
  });

  test("three pebbles together do no more than the bull's charge; the burr hits between the hawk's strafe and the boar's charge, and the haggis's landing between the hawk's strafe and the bull's charge", () => {
    const pebbles = MONSTERS.cairn.move;
    expect((pebbles?.shots?.count ?? 0) * (pebbles?.damage.max ?? 0)).toBeLessThanOrEqual(MONSTERS.bull.move?.damage.max ?? 0);
    const hit = (kind: MonsterKind) => MONSTERS[kind].move?.damage ?? { min: 0, max: 0 };
    expect(hit("thistle").min).toBeGreaterThanOrEqual(hit("hawk").min);
    expect(hit("thistle").max).toBeLessThanOrEqual(hit("boar").max);
    expect(hit("haggis").min).toBeGreaterThan(hit("hawk").min);
    expect(hit("haggis").max).toBeLessThan(hit("bull").max);
  });
});

describe("the quests of The Highlands 2 and 3", () => {
  test("keep their EXP; the follow-ups climb through the new monsters, each keeping its old goal for older phones (28 Dec)", () => {
    expect(Object.fromEntries((["highlands2", "highlands3"] as const).flatMap(questsOn).map((id) => [id, { goal: QUESTS[id].goal, ...("before" in QUESTS[id] ? { before: QUESTS[id].before } : {}), exp: questExp(id), coins: QUESTS[id].coins }]))).toEqual({
      "boar-hunt": { goal: { boar: 10, hawk: 5 }, exp: 3815, coins: 0 },
      hawkeye: { goal: { boar: 10, thistle: 6, hawk: 15 }, before: { boar: 20, hawk: 10 }, exp: 4575, coins: 0 },
      "eyes-on-the-skies": { goal: { boar: 15, thistle: 12, hawk: 24 }, before: { boar: 32, hawk: 16 }, exp: 5490, coins: 0 },
      "seeing-red": { goal: { hawk: 10, bull: 5 }, exp: 4490, coins: 0 },
      "by-the-horns": { goal: { hawk: 8, haggis: 6, bull: 12 }, before: { hawk: 20, bull: 10 }, exp: 5385, coins: 0 },
      "top-of-the-world": { goal: { haggis: 10, bull: 15, cairn: 10 }, before: { hawk: 32, bull: 16 }, exp: 6465, coins: 0 },
    });
  });
});

describe("how many there are", () => {
  const sharesFor = (map: PlainsMap, levels: readonly number[], older = 0) => {
    const field = newField(map, T0, 7);
    levels.forEach((level, i) => addFighter(field, Object.assign(newFighter(`p${i}`, { level, exp: 0 }, PLAINS[map].start, T0), i < older ? { unseen: unseenBy(OLD, true, true, 3) } : {})));
    return Object.fromEntries([...sharesHere(field)].filter(([, n]) => n > 0));
  };

  test("alone, The Highlands 2 holds six (it held five): its three boars and two hawks as before, and a thistle", () => {
    expect(monstersFor("highlands2", 1)).toBe(6);
    expect(sharesFor("highlands2", [21])).toEqual({ boar: 3, hawk: 2, thistle: 1 });
  });

  test("alone, The Highlands 3 holds seven (it held five): its three hawks and two bulls as before, and two of the new monster nearest your level", () => {
    expect(monstersFor("highlands3", 1)).toBe(7);
    expect(sharesFor("highlands3", [24])).toEqual({ hawk: 3, bull: 2, haggis: 2 });
    expect(sharesFor("highlands3", [25])).toEqual({ hawk: 3, bull: 2, haggis: 2 });
    expect(sharesFor("highlands3", [26])).toEqual({ hawk: 3, bull: 2, haggis: 1, cairn: 1 });
    expect(sharesFor("highlands3", [27])).toEqual({ hawk: 3, bull: 2, cairn: 2 });
  });

  test("two people or more get as many as before, the new kinds taking a share of them (was 5 boars and 3 hawks, 9 and 5, 14 and 7; 6 hawks and 3 bulls, 10 and 5, 14 and 7)", () => {
    expect([2, 3, 4, 5, 6, 7, 8].map((people) => monstersFor("highlands2", people))).toEqual([8, 11, 14, 16, 19, 21, 21]);
    expect([2, 3, 4, 5, 6, 7, 8].map((people) => monstersFor("highlands3", people))).toEqual([9, 12, 15, 17, 19, 21, 21]);
    const levels = (people: number) => Array.from({ length: people }, () => 24);
    expect([2, 4, 8].map((people) => sharesFor("highlands2", levels(people)))).toEqual([{ boar: 5, hawk: 2, thistle: 1 }, { boar: 8, hawk: 4, thistle: 2 }, { boar: 12, hawk: 6, thistle: 3 }]);
    expect([2, 4, 8].map((people) => sharesFor("highlands3", levels(people)))).toEqual([{ hawk: 5, bull: 2, haggis: 1, cairn: 1 }, { hawk: 7, bull: 4, haggis: 2, cairn: 2 }, { hawk: 10, bull: 5, haggis: 3, cairn: 3 }]);
  });

  test("a phone from before alone gets the map's six or seven of the kinds it knows, and beside an updated phone the kinds it knows at their shares", () => {
    expect(sharesFor("highlands2", [24], 1)).toEqual({ boar: 4, hawk: 2 });
    expect(sharesFor("highlands3", [24], 1)).toEqual({ hawk: 5, bull: 2 });
    expect(sharesFor("highlands3", [24, 24], 2)).toEqual({ hawk: 6, bull: 3 });
    expect(sharesFor("highlands3", [24, 24], 1)).toEqual({ hawk: 5, bull: 2, haggis: 1, cairn: 1 });
  });
});

describe("phones from before them", () => {
  const listed = (kind: MonsterKind) => !isBossKind(kind) && !isMiniKind(kind);

  test("the three are set 4: a phone on set 3 or less never sees them, and today's sees them all", () => {
    expect(MONSTER_SET).toBeGreaterThanOrEqual(4);
    expect(NEW.map(({ kind }) => monsterSetOf(kind))).toEqual([4, 4, 4]);
    for (const set of [0, 1, 2, 3]) expect(unseenBy(OLD, true, true, set)).toEqual(expect.arrayContaining(NEW.map(({ kind }) => kind)));
    expect(unseenBy(OLD, true, true, 3).filter((kind) => monsterSetOf(kind) <= 4)).toEqual(NEW.map(({ kind }) => kind));
    expect(unseenBy(OLD, true, true, MONSTER_SET)).toEqual([]);
  });

  test.each(NEW)("the $kind never hurts a fighter on set 3 beside the one it chases, and that fighter never hits it", ({ kind, map }) => {
    const at = openOn(map);
    const field = alone(map, at);
    addFighter(field, Object.assign(newFighter("old", { level: 27, exp: 0 }, at, field.now), { unseen: unseenBy(OLD, true, true, 3) }));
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
    ["highlands2", 2, 3],
    ["highlands2", 8, 0],
    ["highlands3", 2, 3],
    ["highlands3", 4, 0],
    ["highlands3", 8, 2],
  ] as const)("%s after %i people, everyone else gone, a phone on set %i hunting for six minutes always has a whole map's worth to fight", (map, people, set) => {
    const field = newField(map, T0, 7);
    field.miniAt = null;
    field.bossAt = null;
    const start = PLAINS[map].start;
    addFighter(field, Object.assign(newFighter("old", { level: 27, exp: 0 }, start, T0), { unseen: unseenBy(OLD, true, true, set) }));
    for (let i = 1; i < people; i++) addFighter(field, newFighter(`p${i}`, { level: 27, exp: 0 }, start, T0));
    advance(field, field.now + 5000);
    for (let i = 1; i < people; i++) removeFighter(field, `p${i}`);
    const me = field.fighters.old;
    const seen = () => field.monsters.filter((m) => listed(m.kind) && !me.unseen?.includes(m.kind)).length;
    const counts: number[] = [];
    let kills = 0;
    for (let t = 0; t < 6 * 60_000; t += 3000) {
      Object.assign(me, { x: start.x, z: start.z, heading: 0, hp: maxHp(27), dead: false, lockedOn: null });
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

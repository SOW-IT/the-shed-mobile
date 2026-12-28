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
  monsterShares,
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
const OLD = "2.17.331";
const NEW: readonly { kind: MonsterKind; level: number; map: PlainsMap; below: MonsterKind; above: MonsterKind }[] = [
  { kind: "paper-parasol", level: 39, map: "terraces3", below: "drum-panda", above: "tile-gecko" },
  { kind: "dango", level: 41, map: "terraces4", below: "tile-gecko", above: "petal-mantis" },
  { kind: "snow-penguin", level: 43, map: "mountains3", below: "eagle", above: "yeti" },
  { kind: "snowman", level: 45, map: "mountains3", below: "snow-penguin", above: "yeti" },
];
const OPEN: Partial<Record<PlainsMap, { x: number; z: number }>> = { terraces3: { x: 6, z: 5 }, terraces4: { x: 0, z: 1.5 }, mountains3: { x: 4, z: 2 } };
const openOn = (map: PlainsMap) => OPEN[map] ?? PLAINS[map].start;

describe("a monster for Lv. 39, 41, 43 and 45", () => {
  test("The Terraces 3 has a monster at 38, 39 and 40, The Terraces 4 at 40, 41 and 42, and The Mountains 3 at 42, 43, 45 and 46", () => {
    const levelsOn = (map: PlainsMap) => [...new Set(PLAINS[map].monsters.map((kind) => MONSTERS[kind].level))].sort((a, b) => a - b);
    expect([levelsOn("terraces3"), levelsOn("terraces4"), levelsOn("mountains3")]).toEqual([[38, 39, 40], [40, 41, 42], [42, 43, 45, 46]]);
    for (const { kind, map } of NEW) expect(PLAINS_MAPS.filter((one) => PLAINS[one].monsters.includes(kind))).toEqual([map]);
  });

  test.each(NEW)("the $kind sits between the $below and the $above: HP, touch and EXP on the same curves, spoils no likelier, and 2 coins", ({ kind, level, below, above }) => {
    const [low, me, high] = [below, kind, above].map((one) => MONSTERS[one]);
    expect(me.level).toBe(level);
    for (const pick of [(m: typeof me) => m.hp, (m: typeof me) => m.exp, (m: typeof me) => m.touch.min, (m: typeof me) => m.touch.max]) {
      expect(pick(me)).toBeGreaterThan(pick(low));
      expect(pick(me)).toBeLessThan(pick(high));
    }
    expect(me.spoil.chance).toBeLessThanOrEqual(Math.min(low.spoil.chance, high.spoil.chance));
    expect(spoilPrice(me.spoil.id)).toBe(2);
    expect(me.chaseSpeed).toBeLessThanOrEqual(Math.max(low.chaseSpeed, high.chaseSpeed));
  });

  test("each has a move no other listed monster of its map has", () => {
    expect(NEW.map(({ kind }) => MONSTERS[kind].move?.kind)).toEqual(["star", "leap", "charge", "barrage"]);
    for (const { kind, map } of NEW) for (const other of PLAINS[map].monsters) if (other !== kind) expect(MONSTERS[other].move?.kind, `${kind} ${other}`).not.toBe(MONSTERS[kind].move?.kind);
  });

  test("each walks its own way and keeps its own speed on average", () => {
    const gaits = NEW.map(({ kind }) => MONSTERS[kind].gait);
    expect(new Set(gaits).size).toBe(4);
    for (const [kind, spec] of Object.entries(MONSTERS)) if (!NEW.some((one) => one.kind === kind)) expect(gaits).not.toContain(spec.gait);
    expect(gaits.map(tiltsForward)).toEqual([false, true, true, true]);
    const periods: Partial<Record<MonsterKind, number>> = { "paper-parasol": 1800, dango: 1900, "snow-penguin": 2400, snowman: 1700 };
    for (const { kind } of NEW) {
      const samples = Array.from({ length: (periods[kind] ?? 0) * 4 }, (_, i) => gaitPace(kind, 0, i));
      expect(samples.reduce((a, b) => a + b, 0) / samples.length, kind).toBeCloseTo(1, 2);
    }
  });

  test("the parasol spins three turns then wobbles to a stop; the dango taps twice on the spot then bounds; the penguin waddles, flops and slides slower and slower; the snowman leans back, then heaves itself over", () => {
    const at = (period: number, share: number) => Math.round(period * 1000 + share * period);
    const turns = Array.from({ length: 1260 }, (_, i) => gaitLift("paper-parasol", 0, 1_800_000 + i));
    expect(turns.filter((lift, i) => i > 0 && i < turns.length - 1 && lift > turns[i - 1] && lift >= turns[i + 1])).toHaveLength(3);
    expect([gaitPace("paper-parasol", 0, at(1800, 0.8)), gaitLift("paper-parasol", 0, at(1800, 0.8))]).toEqual([0, 0]);
    expect(Math.abs(gaitTilt("paper-parasol", 0, at(1800, 0.74)))).toBeGreaterThan(5);
    expect([0.085, 0.255].map((share) => gaitPace("dango", 0, at(1900, share)))).toEqual([0, 0]);
    for (const share of [0.085, 0.255]) expect(gaitLift("dango", 0, at(1900, share))).toBeCloseTo(0.45, 1);
    expect(gaitLift("dango", 0, at(1900, 0.61))).toBeCloseTo(1.9);
    expect(gaitPace("snow-penguin", 0, at(2400, 0.1))).toBe(0);
    expect(gaitTilt("snow-penguin", 0, at(2400, 0.6))).toBe(78);
    const slide = [0.32, 0.5, 0.7, 0.86].map((share) => gaitPace("snow-penguin", 0, at(2400, share)));
    expect([...slide].sort((a, b) => b - a)).toEqual(slide);
    expect(slide[0]).toBeLessThan(3.5);
    expect(gaitTilt("snowman", 0, at(1700, 0.34))).toBeLessThan(-15);
    expect(gaitPace("snowman", 0, at(1700, 0.2))).toBe(0);
    expect(gaitTilt("snowman", 0, at(1700, 0.69))).toBeGreaterThan(20);
  });

  test("a tilt never jumps as one step runs into the next", () => {
    for (const { kind } of NEW) for (let t = 0; t < 12_000; t += 10) expect(Math.abs(gaitTilt(kind, 0, T0 + t + 10) - gaitTilt(kind, 0, T0 + t)), `${kind} ${t}`).toBeLessThan(6);
  });
});

const alone = (map: PlainsMap, me: { x: number; z: number }) => {
  const field = newField(map, T0, 7);
  field.miniAt = null;
  field.bossAt = null;
  addFighter(field, newFighter("me", { level: 45, exp: 0 }, me, field.now));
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
  const fight = (kind: MonsterKind, map: PlainsMap, off: number, walk: "still" | "away" | "aside") => {
    const at = openOn(map);
    const field = alone(map, at);
    const m = put(field, kind, { x: at.x - off, z: at.z });
    const me = field.fighters.me;
    let started: number | null = null;
    const events: FieldEvent[] = [];
    const lasts = 5000;
    for (let t = 0; t < lasts; t += STEP_MS) {
      if (m.move) started ??= t;
      if (started !== null && !m.move) break;
      const step = (WALK_SPEED * STEP_MS) / 1000;
      if (started !== null && walk === "aside") me.z += step;
      if (started !== null && walk === "away") me.x += step;
      me.hp = maxHp(45);
      field.monsters = [m];
      events.push(...advance(field, field.now + STEP_MS));
    }
    expect(started).not.toBeNull();
    return events.filter((e) => e.kind === "hurt" && e.fighter === "me").length;
  };

  test.each([
    ["paper-parasol", 2.9],
    ["dango", 3],
    ["snow-penguin", 3],
    ["snowman", 4],
  ] as const)("the %s hurts whoever stands still, and nobody who walks aside as its mark shows", (kind, off) => {
    const map = NEW.find((one) => one.kind === kind)?.map ?? "mountains3";
    expect(fight(kind, map, off, "still")).toBeGreaterThan(0);
    expect(fight(kind, map, off, "aside")).toBe(0);
  });

  test("three snowballs together do no more than the yeti's slam", () => {
    const balls = MONSTERS.snowman.move;
    expect((balls?.shots?.count ?? 0) * (balls?.damage.max ?? 0)).toBeLessThanOrEqual(MONSTERS.yeti.stomp?.damage.max ?? 0);
  });
});

describe("the quests of The Terraces 3 and 4 and The Mountains 3", () => {
  test("keep their EXP; the follow-ups climb through the new monsters, each keeping its old goal for older phones (28 Dec)", () => {
    expect(Object.fromEntries((["terraces3", "terraces4", "mountains3"] as const).flatMap(questsOn).map((id) => [id, { goal: QUESTS[id].goal, ...("before" in QUESTS[id] ? { before: QUESTS[id].before } : {}), exp: questExp(id) }]))).toEqual({
      "drum-roll": { goal: { "drum-panda": 10, "tile-gecko": 5 }, exp: 12620 },
      "on-the-tiles": { goal: { "drum-panda": 8, "paper-parasol": 6, "tile-gecko": 15 }, before: { "drum-panda": 20, "tile-gecko": 10 }, exp: 15140 },
      "beat-the-drum": { goal: { "drum-panda": 20, "paper-parasol": 12, "tile-gecko": 15 }, before: { "drum-panda": 32, "tile-gecko": 16 }, exp: 18170 },
      "cut-flowers": { goal: { "petal-mantis": 10, "tile-gecko": 5 }, exp: 15255 },
      "praying-for-rain": { goal: { "tile-gecko": 10, dango: 6, "petal-mantis": 15 }, before: { "petal-mantis": 20, "tile-gecko": 10 }, exp: 18305 },
      "festival-night": { goal: { "tile-gecko": 20, dango: 12, "petal-mantis": 18 }, before: { "petal-mantis": 32, "tile-gecko": 16 }, exp: 21965 },
      "snow-blind": { goal: { eagle: 10, yeti: 5 }, exp: 20955 },
      "big-foot": { goal: { eagle: 8, "snow-penguin": 5, yeti: 15 }, before: { eagle: 20, yeti: 10 }, exp: 25145 },
      "peak-season": { goal: { "snow-penguin": 12, snowman: 12, yeti: 20 }, before: { eagle: 32, yeti: 16 }, exp: 30175 },
      abominable: { goal: { "snow-penguin": 12, snowman: 12, yeti: 25 }, before: { eagle: 36, yeti: 18 }, exp: 36210 },
    });
  });
});

describe("phones from before them", () => {
  const listed = (kind: MonsterKind) => !isBossKind(kind) && !isMiniKind(kind);

  test("the four are set 3: a phone on set 2 or less never sees them, and today's sees them all", () => {
    expect(NEW.map(({ kind }) => monsterSetOf(kind))).toEqual([3, 3, 3, 3]);
    for (const set of [0, 1, 2]) expect(unseenBy(OLD, true, true, set)).toEqual(expect.arrayContaining(NEW.map(({ kind }) => kind)));
    expect(unseenBy(OLD, true, true, 2).filter((kind) => monsterSetOf(kind) === 3)).toHaveLength(4);
    expect(unseenBy(OLD, true, true, MONSTER_SET)).toEqual([]);
  });

  test.each(NEW)("the $kind never hurts a fighter on set 2 beside the one it chases, and that fighter never hits it", ({ kind, map }) => {
    const at = openOn(map);
    const field = alone(map, at);
    addFighter(field, Object.assign(newFighter("old", { level: 45, exp: 0 }, at, field.now), { unseen: unseenBy(OLD, true, true, 2) }));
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
    ["terraces3", 2, 2],
    ["terraces3", 8, 0],
    ["terraces4", 2, 0],
    ["terraces4", 8, 2],
    ["mountains3", 2, 2],
    ["mountains3", 4, 0],
    ["mountains3", 8, 2],
  ] as const)("%s after %i people, everyone else gone, a phone on set %i hunting for six minutes always has a whole map's worth to fight", (map, people, set) => {
    const field = newField(map, T0, 7);
    field.miniAt = null;
    field.bossAt = null;
    const start = PLAINS[map].start;
    addFighter(field, Object.assign(newFighter("old", { level: 45, exp: 0 }, start, T0), { unseen: unseenBy(OLD, true, true, set) }));
    for (let i = 1; i < people; i++) addFighter(field, newFighter(`p${i}`, { level: 45, exp: 0 }, start, T0));
    advance(field, field.now + 5000);
    for (let i = 1; i < people; i++) removeFighter(field, `p${i}`);
    const me = field.fighters.old;
    const seen = () => field.monsters.filter((m) => listed(m.kind) && !me.unseen?.includes(m.kind)).length;
    const counts: number[] = [];
    let kills = 0;
    for (let t = 0; t < 6 * 60_000; t += 3000) {
      Object.assign(me, { x: start.x, z: start.z, heading: 0, hp: maxHp(45), dead: false, lockedOn: null });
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

test("alone, you meet one of each new kind, and at least two of each kind the quests ask for", () => {
  for (const map of ["terraces3", "terraces4", "mountains3"] as const) {
    const shares = monsterShares(map, monstersFor(map, 1));
    for (const { kind } of NEW.filter((one) => one.map === map)) expect(shares.get(kind), kind).toBe(1);
    for (const kind of questsOn(map).flatMap((id) => Object.keys(QUESTS[id].goal) as MonsterKind[])) expect(shares.get(kind), kind).toBeGreaterThanOrEqual(2);
  }
});

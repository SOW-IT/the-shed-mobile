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
  SET_KINDS,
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
import { filterStateFor, seenMonster } from "./plainsRoom";
import { WALK_SPEED } from "./world";

const T0 = 1_000_000;
const NEW: readonly { kind: MonsterKind; level: number; map: PlainsMap; below: MonsterKind; above: MonsterKind }[] = [
  { kind: "pinecone", level: 10, map: "forest1", below: "mushroom", above: "slime" },
  { kind: "tree-frog", level: 17, map: "forest3", below: "monkey", above: "snake" },
];

describe("a monster for Lv. 10 and Lv. 17 in The Forest", () => {
  test("The Forest 1 has a monster at 9, 10 and 11, and The Forest 3 at 16, 17 and 18", () => {
    const levelsOn = (map: PlainsMap) => [...new Set(PLAINS[map].monsters.map((kind) => MONSTERS[kind].level))].sort((a, b) => a - b);
    expect(levelsOn("forest1")).toEqual([9, 10, 11]);
    expect(levelsOn("forest3")).toEqual([16, 17, 18]);
    for (const { kind, map } of NEW) expect(PLAINS_MAPS.filter((one) => PLAINS[one].monsters.includes(kind))).toEqual([map]);
  });

  test.each(NEW)("the $kind sits between the $below and the $above: HP, touch and EXP on the same curves, spoils no likelier, and 1 coin", ({ kind, level, below, above }) => {
    const [low, me, high] = [below, kind, above].map((one) => MONSTERS[one]);
    expect(me.level).toBe(level);
    for (const pick of [(m: typeof me) => m.hp, (m: typeof me) => m.exp, (m: typeof me) => m.touch.min, (m: typeof me) => m.touch.max]) {
      expect(pick(me)).toBeGreaterThan(pick(low));
      expect(pick(me)).toBeLessThan(pick(high));
    }
    expect(me.spoil.chance).toBeLessThanOrEqual(Math.min(low.spoil.chance, high.spoil.chance));
    expect(spoilPrice(me.spoil.id)).toBe(1);
    expect(me.chaseSpeed).toBeLessThanOrEqual(Math.max(low.chaseSpeed, high.chaseSpeed));
  });

  test("the pinecone only touches, as every monster below Lv. 16 does; the tree frog leaps, its blow between the monkey's coconut and the snake's bite", () => {
    expect([MONSTERS.pinecone.move, MONSTERS.pinecone.stomp]).toEqual([undefined, undefined]);
    const leap = MONSTERS["tree-frog"].move;
    expect(leap?.kind).toBe("leap");
    expect(leap?.damage.min).toBeGreaterThan(MONSTERS.monkey.move?.damage.min ?? 0);
    expect(leap?.damage.max).toBeLessThan(MONSTERS.snake.move?.damage.max ?? 0);
  });

  test("each walks its own way, tipping or springing toward where it goes, and keeps its own speed on average", () => {
    const gaits = NEW.map(({ kind }) => MONSTERS[kind].gait);
    for (const [kind, spec] of Object.entries(MONSTERS)) if (!NEW.some((one) => one.kind === kind)) expect(gaits).not.toContain(spec.gait);
    for (const gait of gaits) expect(tiltsForward(gait)).toBe(true);
    for (const { kind } of NEW) {
      const samples = Array.from({ length: 20_800 }, (_, i) => gaitPace(kind, 0, i));
      expect(samples.reduce((a, b) => a + b, 0) / samples.length, kind).toBeCloseTo(1, 3);
    }
    const at = (period: number, share: number) => period * 1000 + share * period;
    expect(gaitTilt("pinecone", 0, at(1300, 0.225))).toBeCloseTo(30);
    expect(gaitLift("pinecone", 0, at(1300, 0.225))).toBeCloseTo(0.4);
    expect([gaitPace("pinecone", 0, at(1300, 0.7)), gaitTilt("pinecone", 0, at(1300, 0.7))]).toEqual([0, 0]);
    expect(gaitLift("tree-frog", 0, at(1600, 0.15))).toBeCloseTo(1.2);
    expect(gaitTilt("tree-frog", 0, at(1600, 0.15))).toBeCloseTo(-10);
    expect([gaitPace("tree-frog", 0, at(1600, 0.6)), gaitLift("tree-frog", 0, at(1600, 0.6))]).toEqual([0, 0]);
  });
});

describe("the tree frog's leap", () => {
  const glade = (me: { x: number; z: number }) => {
    const field = newField("forest3", T0, 7);
    field.miniAt = null;
    addFighter(field, newFighter("me", { level: 17, exp: 0 }, me, field.now));
    field.monsters = [];
    field.respawns = [];
    field.owed = [];
    return field;
  };
  const frogAt = (field: Field, at: { x: number; z: number }): Monster => {
    const m: Monster = { id: field.nextId++, kind: "tree-frog", x: at.x, z: at.z, heading: 0, moving: false, hp: MONSTERS["tree-frog"].hp, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: T0 - 10_000, nextMoveAt: 0 };
    field.monsters.push(m);
    return m;
  };

  test("standing still, it lands where you stood and hurts you", () => {
    const me = PLAINS.forest3.start;
    const field = glade(me);
    const frog = frogAt(field, { x: me.x - 3, z: me.z });
    const events = advance(field, field.now + 2000);
    expect(events.find((e) => e.kind === "landed" && e.monster === frog.id)).toMatchObject({ move: "leap", x: me.x, z: me.z });
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "me")).toBe(true);
  });

  test("walking on as its ring shows takes you out of it before it lands", () => {
    const from = PLAINS.forest3.start;
    const field = glade(from);
    const frog = frogAt(field, { x: from.x - 3, z: from.z });
    const radius = MONSTERS["tree-frog"].move?.radius ?? 0;
    const landings: { clear: number; hurt: boolean }[] = [];
    for (let t = 0; t < 2500 && landings.length === 0; t += STEP_MS) {
      if (frog.move?.kind === "leap") Object.assign(field.fighters.me, { z: field.fighters.me.z + (WALK_SPEED * STEP_MS) / 1000, hp: maxHp(17) });
      const events = advance(field, field.now + STEP_MS);
      const landed = events.find((e) => e.kind === "landed" && e.monster === frog.id);
      if (landed && landed.kind === "landed") landings.push({ clear: Math.hypot(field.fighters.me.x - landed.x, field.fighters.me.z - landed.z), hurt: events.some((e) => e.kind === "hurt" && e.fighter === "me") });
    }
    expect(landings).toHaveLength(1);
    expect(landings[0].clear).toBeGreaterThan(radius);
    expect(landings[0].hurt).toBe(false);
  });
});

describe("the tree frog and a phone from before it", () => {
  test("its leap and its touch never hurt a fighter on set 1, its blows never reach the frog, and that phone is never sent the frog or its landing", () => {
    const field = newField("forest3", T0, 7);
    field.miniAt = null;
    const at = PLAINS.forest3.start;
    addFighter(field, newFighter("fresh", { level: 17, exp: 0 }, at, field.now));
    addFighter(field, Object.assign(newFighter("old", { level: 17, exp: 0 }, at, field.now), { unseen: unseenBy("2.17.331", true, true, 1) }));
    field.monsters = [];
    field.respawns = [];
    field.owed = [];
    const frog: Monster = { id: field.nextId++, kind: "tree-frog", x: at.x - 3, z: at.z, heading: 0, moving: false, hp: MONSTERS["tree-frog"].hp, chasing: "fresh", farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: T0 - 10_000, nextMoveAt: 0 };
    field.monsters.push(frog);
    const { fresh, old } = field.fighters;
    const events: FieldEvent[] = [];
    for (let t = 0; t < 12_000; t += STEP_MS) {
      Object.assign(fresh, { hp: 1_000_000 });
      Object.assign(old, { x: fresh.x, z: fresh.z, heading: Math.PI });
      old.input.attack = true;
      events.push(...advance(field, field.now + STEP_MS));
    }
    expect(events.filter((e) => e.kind === "landed" && e.monster === frog.id).length).toBeGreaterThan(0);
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "fresh")).toBe(true);
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "old")).toBe(false);
    expect(events.some((e) => e.kind === "hit" && e.by === "old")).toBe(false);
    expect(old.lockedOn).toBeNull();
    const state = { t: "state" as const, now: field.now, fighters: [], monsters: [seenMonster(frog)], events };
    const kinds = new Map<number, MonsterKind>([[frog.id, frog.kind]]);
    const sent = filterStateFor("2.17.331", state, kinds, (_version, capability) => !(SET_KINDS as string[]).includes(capability) || monsterSetOf(capability as MonsterKind) <= 1, undefined, "old");
    expect(sent.monsters).toEqual([]);
    expect(sent.events.some((e) => "monster" in e && e.monster === frog.id)).toBe(false);
  });
});

describe("The Forest's quests", () => {
  test("keep their EXP and pay no coins; the follow-ups climb through the new monsters, each keeping its old goal for older phones (28 Dec)", () => {
    expect(Object.fromEntries((["forest1", "forest3"] as const).flatMap(questsOn).map((id) => [id, { goal: QUESTS[id].goal, ...("before" in QUESTS[id] ? { before: QUESTS[id].before } : {}), coins: QUESTS[id].coins, exp: questExp(id) }]))).toEqual({
      "into-the-woods": { goal: { mushroom: 10, slime: 5 }, coins: 0, exp: 1180 },
      "deeper-into-the-woods": { goal: { mushroom: 10, pinecone: 8, slime: 10 }, before: { mushroom: 20, slime: 10 }, coins: 0, exp: 1415 },
      "lost-in-the-woods": { goal: { mushroom: 18, pinecone: 10, slime: 18 }, before: { mushroom: 32, slime: 16 }, coins: 0, exp: 1695 },
      "monkey-business": { goal: { monkey: 10, snake: 5 }, coins: 0, exp: 2130 },
      "snakes-in-the-grass": { goal: { monkey: 8, "tree-frog": 8, snake: 12 }, before: { monkey: 20, snake: 10 }, coins: 0, exp: 2560 },
      "king-of-the-jungle": { goal: { monkey: 20, "tree-frog": 12, snake: 15 }, before: { monkey: 32, snake: 16 }, coins: 0, exp: 3070 },
    });
  });
});

describe("phones from before them", () => {
  const OLD = "2.17.331";
  const listed = (kind: MonsterKind) => !isBossKind(kind) && !isMiniKind(kind);

  test("the pinecone and the tree frog are set 2: a phone on set 1, or none, never sees them", () => {
    expect(NEW.map(({ kind }) => monsterSetOf(kind))).toEqual([2, 2]);
    for (const set of [0, 1]) expect(unseenBy(OLD, true, true, set)).toEqual(expect.arrayContaining(["pinecone", "tree-frog"]));
    for (const { kind } of NEW) expect(unseenBy(OLD, true, true, 2)).not.toContain(kind);
    expect(SET_KINDS).toEqual(expect.arrayContaining(["pinecone", "tree-frog"]));
  });

  test.each([
    ["forest1", 2, 1],
    ["forest1", 4, 1],
    ["forest1", 8, 0],
    ["forest3", 2, 1],
    ["forest3", 4, 0],
    ["forest3", 8, 1],
  ] as const)("%s after %i people, everyone else gone, a phone on set %i hunting for six minutes always has a whole map's worth to fight", (map, people, set) => {
    const field = newField(map, T0, 7);
    field.miniAt = null;
    field.bossAt = null;
    const start = PLAINS[map].start;
    addFighter(field, Object.assign(newFighter("old", { level: 17, exp: 0 }, start, T0), { unseen: unseenBy(OLD, true, true, set) }));
    for (let i = 1; i < people; i++) addFighter(field, newFighter(`p${i}`, { level: 17, exp: 0 }, start, T0));
    advance(field, field.now + 5000);
    for (let i = 1; i < people; i++) removeFighter(field, `p${i}`);
    const me = field.fighters.old;
    const seen = () => field.monsters.filter((m) => listed(m.kind) && !me.unseen?.includes(m.kind)).length;
    const counts: number[] = [];
    let kills = 0;
    for (let t = 0; t < 6 * 60_000; t += 3000) {
      Object.assign(me, { x: start.x, z: start.z, heading: 0, hp: maxHp(17), dead: false, lockedOn: null });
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

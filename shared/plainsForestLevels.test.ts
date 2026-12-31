import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  gaitLift,
  gaitPace,
  gaitTilt,
  monsterSetOf,
  MONSTERS,
  newField,
  newFighter,
  PLAINS,
  questExp,
  questsOn,
  QUESTS,
  SET_KINDS,
  STEP_MS,
  unseenBy,
  type FieldEvent,
  type Monster,
  type MonsterKind,
  type PlainsMap,
} from "./plains";
import { filterStateFor, seenMonster } from "./plainsRoom";

const T0 = 1_000_000;

describe("a monster for Lv. 10 and Lv. 17 in The Forest", () => {
  test("The Forest 1 has a monster at 9, 10, 11 and 12, and The Forest 3 at 15, 16, 17 and 18", () => {
    const levelsOn = (map: PlainsMap) => [...new Set(PLAINS[map].monsters.map((kind) => MONSTERS[kind].level))].sort((a, b) => a - b);
    expect(levelsOn("forest1")).toEqual([9, 10, 11, 12]);
    expect(levelsOn("forest3")).toEqual([15, 16, 17, 18]);
  });

  test("the pinecone only touches, as every monster below Lv. 16 does; the tree frog leaps, its blow between the monkey's coconut and the snake's bite", () => {
    expect([MONSTERS.pinecone.move, MONSTERS.pinecone.stomp]).toEqual([undefined, undefined]);
    const leap = MONSTERS["tree-frog"].move;
    expect(leap?.kind).toBe("leap");
    expect(leap?.damage.min).toBeGreaterThan(MONSTERS.monkey.move?.damage.min ?? 0);
    expect(leap?.damage.max).toBeLessThan(MONSTERS.snake.move?.damage.max ?? 0);
  });

  test("the pinecone tips over toward where it goes, then rests; the tree frog springs up leaning back, then rests", () => {
    const at = (period: number, share: number) => period * 1000 + share * period;
    expect(gaitTilt("pinecone", 0, at(1300, 0.225))).toBeCloseTo(30);
    expect(gaitLift("pinecone", 0, at(1300, 0.225))).toBeCloseTo(0.4);
    expect([gaitPace("pinecone", 0, at(1300, 0.7)), gaitTilt("pinecone", 0, at(1300, 0.7))]).toEqual([0, 0]);
    expect(gaitLift("tree-frog", 0, at(1600, 0.15))).toBeCloseTo(1.2);
    expect(gaitTilt("tree-frog", 0, at(1600, 0.15))).toBeCloseTo(-10);
    expect([gaitPace("tree-frog", 0, at(1600, 0.6)), gaitLift("tree-frog", 0, at(1600, 0.6))]).toEqual([0, 0]);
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
      field.monsters = [frog];
      events.push(...advance(field, field.now + STEP_MS));
      field.monsters = field.monsters.filter((m) => m === frog);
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
  test("keep their goals and EXP and pay no coins: none asks for a new monster, and none is added", () => {
    expect(Object.fromEntries((["forest1", "forest3"] as const).flatMap(questsOn).map((id) => [id, { goal: QUESTS[id].goal, coins: QUESTS[id].coins, exp: questExp(id) }]))).toEqual({
      "into-the-woods": { goal: { mushroom: 10, slime: 5 }, coins: 0, exp: 1180 },
      "deeper-into-the-woods": { goal: { mushroom: 20, slime: 10 }, coins: 0, exp: 1415 },
      "lost-in-the-woods": { goal: { mushroom: 32, slime: 16 }, coins: 0, exp: 1695 },
      "monkey-business": { goal: { monkey: 10, snake: 5 }, coins: 0, exp: 2130 },
      "snakes-in-the-grass": { goal: { monkey: 20, snake: 10 }, coins: 0, exp: 2560 },
      "king-of-the-jungle": { goal: { monkey: 32, snake: 16 }, coins: 0, exp: 3070 },
    });
  });
});

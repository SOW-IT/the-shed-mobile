import { describe, expect, test } from "vitest";
import { addFighter, advance, inBounds, MONSTERS, newField, newFighter, PAPER_DRAGON_KIND, PLAINS, ribbonAt, ribbonPath, STEP_MS, SWORD_REACH, TOUCH_RANGE, treesOf, type Field, type FieldEvent, type Monster, type MoveKind, type MoveSpec } from "./plains";
import { WALK_SPEED } from "./world";

type Spot = { x: number; z: number };
const T0 = 1_000_000;
const MAP = "terraces4";
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const movesOf = (kind: typeof PAPER_DRAGON_KIND) => MONSTERS[kind].moves ?? [];
const specOf = (kind: MoveKind): MoveSpec => {
  const spec = movesOf(PAPER_DRAGON_KIND).find((move) => move.kind === kind);
  if (!spec) throw new Error(`the Paper Dragon has no ${kind}`);
  return spec;
};
const LANTERNS = treesOf(MAP).filter((tree) => tree.kind === "lantern");

/** The dragon at `at`, one fighter at `me`, and only `kind` left for it to do, once. */
const begun = (kind: MoveKind, at: Spot, me: Spot) => {
  const field = newField(MAP, T0, 11);
  addFighter(field, newFighter("me", { level: 42, exp: 0 }, me, T0));
  const dragon: Monster = { id: 100, kind: PAPER_DRAGON_KIND, ...at, heading: 0, moving: false, hp: 10_000_000, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: { me: 1 }, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity };
  field.monsters = [dragon];
  field.respawns = [];
  field.bossAt = null;
  // Its moves are picked by a hash of the time: wait for the one asked for.
  for (let i = 0; i < 4000 && dragon.move?.kind !== kind; i++) {
    Object.assign(dragon, at, { move: null, nextMoveAt: 0, stunUntil: 0, push: null });
    Object.assign(field.fighters.me, me, { hp: 1000, dead: false, push: null });
    advance(field, field.now + STEP_MS);
  }
  if (dragon.move?.kind !== kind) throw new Error(`it never made its ${kind}`);
  return { field, dragon };
};
/** Runs until the move is over, the fighter standing where `stand` says; the hurts it did, and where the dragon went. */
const played = ({ field, dragon }: { field: Field; dragon: Monster }, stand: (now: number) => Spot) => {
  const events: FieldEvent[] = [];
  const way: Spot[] = [];
  const at = dragon.move?.at;
  while (dragon.move?.at === at && at !== undefined) {
    Object.assign(field.fighters.me, stand(field.now), { hp: 1000, dead: false, push: null, input: { ...field.fighters.me.input, stick: null } });
    events.push(...advance(field, field.now + STEP_MS));
    field.monsters = field.monsters.filter((m) => !PLAINS[MAP].monsters.includes(m.kind));
    way.push({ x: dragon.x, z: dragon.z });
  }
  return { hurt: events.filter((e) => e.kind === "hurt").length, bangs: events.filter((e) => e.kind === "landed").length, way };
};

describe("the Paper Dragon (docs/plains/plans/new-area.md, Lv. 43)", () => {
  test("The Terraces 4's boss: the set and weapons of its level, 1 in 10, and three moves", () => {
    expect(PLAINS[MAP].boss).toMatchObject({ kind: PAPER_DRAGON_KIND, drops: ["obsidian-helmet", "obsidian-plate"], weaponLevel: 40, dropChance: 0.1 });
    expect(MONSTERS[PAPER_DRAGON_KIND].level).toBe(43);
    expect(movesOf(PAPER_DRAGON_KIND).map((move) => move.kind)).toEqual(["ribbon", "barrage", "coil"]);
  });

  describe("Ribbon Run", () => {
    const from = { x: -8, z: 2 };
    const spec = specOf("ribbon");

    test("a long S that ends beside a stone lantern, swinging out both ways, never off the map", () => {
      for (const start of [from, { x: 8, z: 3 }, { x: 0, z: 1 }, { x: 0, z: 7 }]) {
        const { dragon } = begun("ribbon", start, { x: start.x * 0.4, z: 3 });
        const move = dragon.move;
        if (!move) throw new Error("no move");
        expect(Math.min(...LANTERNS.map((lantern) => gap(lantern, move.to)))).toBeLessThan(1.6);
        expect(gap(move.from, move.to)).toBeGreaterThan(3);
        const long = gap(move.from, move.to);
        const sides = ribbonPath(spec, move, MAP).map((p) => ((p.x - move.from.x) * (move.to.z - move.from.z) - (p.z - move.from.z) * (move.to.x - move.from.x)) / long);
        expect(Math.max(...sides)).toBeGreaterThan(0.7);
        expect(Math.min(...sides)).toBeLessThan(-0.7);
      }
    });

    test("it flies just the way it marked: on the line you're hit once, a step off it you're not", () => {
      const start = begun("ribbon", from, { x: 0, z: 3 });
      const move = structuredClone(start.dragon.move);
      if (!move) throw new Error("no move");
      const path = ribbonPath(spec, move, MAP);
      const on = inBounds(ribbonAt(spec, move, MAP, 0.7), MAP);
      const { hurt, way } = played(start, () => on);
      expect(hurt).toBe(1);
      for (const p of way) expect(Math.min(...path.map((q) => gap(p, q)))).toBeLessThan(gap(move.from, move.to) / 16);
      const off = begun("ribbon", from, { x: 0, z: 3 });
      const its = structuredClone(off.dragon.move);
      if (!its) throw new Error("no move");
      const line = Array.from({ length: 200 }, (_, i) => ribbonAt(spec, its, MAP, i / 199));
      const mid = ribbonAt(spec, its, MAP, 0.7);
      const clear = Array.from({ length: 36 }, (_, i) => ({ x: mid.x + 1.6 * Math.sin(i / 5.73), z: mid.z + 1.6 * Math.cos(i / 5.73) })).find((p) => Math.min(...line.map((q) => gap(p, q))) > spec.radius + 0.1 && gap(inBounds(p, MAP), p) < 1e-6);
      if (!clear) throw new Error("nowhere clear beside it");
      expect(played(off, () => clear).hurt).toBe(0);
    });

    test("then it hangs tangled on the lantern for 3 seconds, still and harmless", () => {
      const start = begun("ribbon", from, { x: 0, z: 3 });
      const { field, dragon } = start;
      played(start, () => ({ x: 9, z: 8 }));
      const caught = { x: dragon.x, z: dragon.z };
      const until = field.now + 3000 - 2 * STEP_MS;
      while (field.now < until) {
        Object.assign(field.fighters.me, { x: caught.x + SWORD_REACH, z: caught.z, hp: 1000 });
        advance(field, field.now + STEP_MS);
        expect({ x: dragon.x, z: dragon.z }).toEqual(caught);
        expect(dragon.move ?? null).toBeNull();
      }
    });

    test("standing against it while it hangs there doesn't hurt", () => {
      const start = begun("ribbon", from, { x: 0, z: 3 });
      const { field, dragon } = start;
      played(start, () => ({ x: 9, z: 8 }));
      const until = field.now + 3000 - 2 * STEP_MS;
      const events: FieldEvent[] = [];
      while (field.now < until) {
        Object.assign(field.fighters.me, { x: dragon.x + TOUCH_RANGE / 2, z: dragon.z, hp: 1000, guardUntil: 0, push: null });
        events.push(...advance(field, field.now + STEP_MS));
      }
      expect(events.filter((e) => e.kind === "hurt")).toEqual([]);
    });
  });

  test("Firecrackers: five, each marked where you stood; keep walking and none hits you", () => {
    const from = { x: -3, z: 2 };
    expect(specOf("barrage").shots?.count).toBe(5);
    // Being hit guards you for a moment, so standing there takes fewer than all five.
    const still = played(begun("barrage", from, { x: 2, z: 3 }), () => ({ x: 2, z: 3 }));
    expect(still.bangs).toBe(5);
    expect(still.hurt).toBeGreaterThanOrEqual(2);
    const moving = begun("barrage", from, { x: 2, z: -2 });
    const began = moving.field.now;
    expect(played(moving, (now) => ({ x: 2, z: -2 + (WALK_SPEED * (now - began)) / 1000 })).hurt).toBe(0);
  });

  describe("The Coil", () => {
    const spec = specOf("coil");
    const me = { x: 4, z: 3 };

    test("you stand in the fire as it starts, and the safe middle is a run you can make with half a second to spare", () => {
      for (const at of [me, { x: -9, z: 3 }, { x: 0, z: 7 }, { x: 0, z: 1 }]) {
        const { dragon } = begun("coil", { x: at.x > 0 ? at.x - 4 : at.x + 4, z: 3 }, at);
        const off = gap(at, dragon.move?.to ?? at);
        expect(off).toBeLessThan(spec.radius);
        expect((WALK_SPEED * (spec.windupMs + spec.flightMs - 500)) / 1000).toBeGreaterThan(off - (spec.inner ?? 0));
      }
    });

    test("the ring burns whoever is in it, once; the middle and outside are safe, and the dragon goes right round it", () => {
      const at = { x: 0, z: 3 };
      const start = begun("coil", at, me);
      const middle = start.dragon.move?.to;
      if (!middle) throw new Error("no move");
      const { hurt, way } = played(start, () => me);
      expect(hurt).toBe(1);
      const quarters = new Set(way.map((p) => `${p.x > middle.x}${p.z > middle.z}`));
      expect(quarters.size).toBe(4);
      expect(played(begun("coil", at, me), () => middle).hurt).toBe(0);
    });
  });
});

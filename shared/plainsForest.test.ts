import { describe, expect, test } from "vitest";
import {
  addFighter,
  FIELD_TOP,
  advance,
  gapAfter,
  inBounds,
  inMoveMark,
  maxHp,
  MONSTERS,
  reachPastTrees,
  treesOf,
  TOUCH_RANGE,
  TREE_TRUNK,
  MOVE_WINDUP_MS,
  newField,
  newFighter,
  PLAINS,
  QUESTS,
  questsOn,
  STEP_MS,
  type FieldEvent,
  type Monster,
  type MonsterKind,
  type PlainsMap,
} from "./plains";
import { seenMonster } from "./plainsRoom";

/**
 * Where the moves are tried: open ground round (0, 0) with a tree to one side. The Forest 3's middle is the Great Tree
 * now (map-layouts.md), so the monkeys and snakes are tried on The Plains 1, which keeps the first layout.
 */
const OPEN: PlainsMap = "plains1";

const sideTree = () => {
  const tree = treesOf(OPEN).find((t) => t.x === -2.6 && t.z === 1.8);
  if (!tree) throw new Error("The Plains 1 has no tree at (-2.6, 1.8)");
  return tree;
};

const ofKind = <K extends FieldEvent["kind"]>(events: readonly FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

const START = 50_000;

const moveOf = (kind: MonsterKind) => {
  const spec = MONSTERS[kind].move;
  if (!spec) throw new Error(`${kind} has no special move`);
  return spec;
};

const monster = (kind: MonsterKind, at: { x: number; z: number }, chasing: string | null, extra: Partial<Monster> = {}): Monster => ({
  id: 7,
  kind,
  x: at.x,
  z: at.z,
  heading: 0,
  moving: false,
  hp: MONSTERS[kind].hp,
  chasing,
  farSince: null,
  wanderTo: null,
  restUntil: 0,
  damage: {},
  hitAt: 0,
  stunUntil: 0,
  push: null,
  bornAt: START - 5000,
  ...extra,
});

const fieldWith = (map: PlainsMap, fighters: { id: string; at: { x: number; z: number } }[], m: Monster) => {
  const field = newField(map, START, 3);
  for (const f of fighters) addFighter(field, newFighter(f.id, { level: 16, exp: 0 }, f.at, START));
  field.monsters = [m];
  field.respawns = [];
  // Past the ids given here, so what fills the map beside them never shares one.
  field.nextId = 100;
  field.bossAt = null;
  return field;
};

describe("The Forest 2 and 3 (Daniel, 6 Dec)", () => {
  test("the forest runs on, Lv. 9-12, 12-15 and 15-18, each map leading to the next and back", () => {
    expect(PLAINS.forest1.portals.map((p) => p.to)).toEqual(["plains3", "forest2", "beach1"]);
    expect(PLAINS.forest2.portals.map((p) => p.to)).toEqual(["forest1", "forest3"]);
    expect(PLAINS.forest3.portals.map((p) => p.to)).toEqual(["forest2", "highlands1"]);
    expect([PLAINS.forest1.recommended, PLAINS.forest2.recommended, PLAINS.forest3.recommended]).toEqual([
      [9, 12],
      [12, 15],
      [15, 18],
    ]);
    expect(new Set(PLAINS.forest2.monsters)).toEqual(new Set(["horned-mushroom", "blue-slime"]));
    expect(new Set(PLAINS.forest3.monsters)).toEqual(new Set(["monkey", "snake", "tree-frog"]));
    expect([PLAINS.forest2.signpost?.quests, PLAINS.forest3.signpost?.quests]).toEqual(["forest2", "forest3"]);
  });

  test("each monster is two levels above the last, on past the slime, and harder each time", () => {
    const line = (["slime", "horned-mushroom", "blue-slime", "monkey", "snake"] as const).map((kind) => MONSTERS[kind]);
    expect(line.map((m) => m.level)).toEqual([11, 12, 14, 16, 18]);
    for (let i = 1; i < line.length; i++) {
      expect(line[i].hp).toBeGreaterThan(line[i - 1].hp);
      expect(line[i].touch.min).toBeGreaterThan(line[i - 1].touch.min);
      expect(line[i].exp).toBeGreaterThan(line[i - 1].exp);
    }
    expect(MONSTERS.monkey.move?.kind).toBe("throw");
    expect(MONSTERS.snake.move?.kind).toBe("lunge");
    for (const kind of ["horned-mushroom", "blue-slime"] as const) expect(MONSTERS[kind].move).toBeUndefined();
  });

  test("three quests on each new signpost, a follow-up after the one before", () => {
    expect(questsOn("forest2")).toEqual(["horns-and-goo", "more-horns-and-goo", "the-dark-woods"]);
    expect(questsOn("forest3")).toEqual(["monkey-business", "snakes-in-the-grass", "king-of-the-jungle"]);
    expect(QUESTS["more-horns-and-goo"].after).toBe("horns-and-goo");
    expect(QUESTS["king-of-the-jungle"]).toMatchObject({ goal: { monkey: 20, "tree-frog": 12, snake: 15 }, before: { monkey: 32, snake: 16 }, after: "snakes-in-the-grass" });
  });
});

describe("special moves (Daniel, 6 Dec: wind-up + ground mark)", () => {
  test("a monkey throws at where you stood: after the wind-up and the flight, whoever is in the ring is hit, and you can walk out", () => {
    const m = monster("monkey", { x: 0, z: 0 }, "target");
    const field = fieldWith(OPEN, [{ id: "target", at: { x: 0, z: 3 } }, { id: "beside", at: { x: 0.4, z: 3 } }], m);
    const spec = moveOf("monkey");
    advance(field, START + STEP_MS);
    expect(m.move).toMatchObject({ kind: "throw", at: START + STEP_MS, from: { x: 0, z: 0 }, to: { x: 0, z: 3 } });
    // The target steps out of the ring during the wind-up; the one beside stays.
    field.fighters.target.x = 2;
    const before = advance(field, START + STEP_MS + spec.windupMs + spec.flightMs - STEP_MS);
    expect(ofKind(before, "landed")).toHaveLength(0);
    const land = advance(field, START + STEP_MS + spec.windupMs + spec.flightMs);
    expect(ofKind(land, "landed")).toEqual([{ kind: "landed", monster: 7, move: "throw", x: 0, z: 3, radius: spec.radius }]);
    expect(field.fighters.target.hp).toBe(maxHp(16));
    expect(field.fighters.beside.hp).toBeLessThan(maxHp(16));
    expect(m.move).toBeNull();
    expect(m.nextMoveAt).toBe(field.now + gapAfter(spec.gapMs, 7, field.now));
    expect(m.x).toBeGreaterThan(0);
  });

  test("a monkey keeps walking at you while it throws, and the coconut leaves from where it stood at the release", () => {
    const m = monster("monkey", { x: 0, z: 0 }, "target");
    const field = fieldWith(OPEN, [{ id: "target", at: { x: 0, z: 4 } }], m);
    const spec = moveOf("monkey");
    advance(field, START + STEP_MS);
    expect(m.move?.kind).toBe("throw");
    advance(field, START + STEP_MS + spec.windupMs / 2);
    expect(m.moving).toBe(true);
    advance(field, START + STEP_MS + spec.windupMs);
    expect(m.z).toBeGreaterThan(0.2);
    const released = { x: m.x, z: m.z };
    expect(m.move?.from).toEqual(released);
    advance(field, START + STEP_MS + spec.windupMs + spec.flightMs - STEP_MS);
    expect(m.move?.from).toEqual(released);
    expect(m.z).toBeGreaterThan(released.z);
    expect(m.move?.to).toEqual({ x: 0, z: 4 });
  });

  test("a snake lunges 2 units along a lane: it hits whoever is in the lane and ends there, not someone to the side", () => {
    const m = monster("snake", { x: 0, z: 0 }, "target");
    const field = fieldWith(OPEN, [{ id: "target", at: { x: 0, z: 1.8 } }, { id: "side", at: { x: 1.2, z: 1 } }], m);
    const spec = moveOf("snake");
    advance(field, START + STEP_MS);
    expect(m.move).toMatchObject({ kind: "lunge", from: { x: 0, z: 0 } });
    expect(m.move?.to.z).toBeCloseTo(2);
    advance(field, START + STEP_MS + spec.windupMs - STEP_MS);
    expect(m.z).toBe(0);
    const land = advance(field, START + STEP_MS + spec.windupMs + spec.flightMs + STEP_MS);
    expect(ofKind(land, "landed")).toHaveLength(1);
    expect(m.z).toBeCloseTo(2);
    expect(field.fighters.target.hp).toBeLessThan(maxHp(16));
    expect(field.fighters.side.hp).toBe(maxHp(16));
  });

  test("a snake's lunge stops at a trunk in its way instead of running through it (CodeRabbit on #787)", () => {
    const tree = sideTree();
    const m = monster("snake", { x: tree.x, z: tree.z - 1 }, "target");
    const field = fieldWith(OPEN, [{ id: "target", at: { x: tree.x, z: tree.z + 0.9 } }], m);
    const spec = moveOf("snake");
    advance(field, START + STEP_MS);
    expect(m.move?.to.x).toBeCloseTo(tree.x);
    expect(m.move?.to.z).toBeCloseTo(tree.z - TREE_TRUNK);
    for (let at = START + 2 * STEP_MS; at <= START + STEP_MS + spec.windupMs + spec.flightMs; at += STEP_MS) {
      advance(field, at);
      expect(Math.hypot(m.x - tree.x, m.z - tree.z)).toBeGreaterThanOrEqual(TREE_TRUNK - 1e-9);
    }
  });

  test("a snake by the edge lunges straight at you and stops at the edge, rather than sliding along it (CodeRabbit on #798)", () => {
    const from = { x: 2, z: FIELD_TOP + 0.5 };
    const at = { x: 3.5, z: FIELD_TOP };
    const m = monster("snake", from, "target");
    const field = fieldWith(OPEN, [{ id: "target", at }], m);
    advance(field, START + STEP_MS);
    const to = m.move?.to ?? from;
    expect((to.x - from.x) * (at.z - from.z) - (to.z - from.z) * (at.x - from.x)).toBeCloseTo(0, 9);
    expect(to.x).toBeCloseTo(at.x);
    expect(to.z).toBeCloseTo(at.z);
  });

  test("inBounds keeps every spot inside the map and out of every trunk (CodeRabbit on #798)", () => {
    const maps = Object.keys(PLAINS) as PlainsMap[];
    for (const map of maps) {
      const edge = PLAINS[map].layout.edges;
      for (const tree of treesOf(map)) {
        for (let r = 0; r < TREE_TRUNK; r += 0.05) {
          for (let turn = 0; turn < 24; turn++) {
            const spot = { x: tree.x + r * Math.sin((turn * Math.PI) / 12), z: tree.z + r * Math.cos((turn * Math.PI) / 12) };
            const kept = inBounds(spot, map);
            expect(kept.x).toBeGreaterThanOrEqual(edge.minX);
            expect(kept.x).toBeLessThanOrEqual(edge.maxX);
            expect(kept.z).toBeGreaterThanOrEqual(edge.minZ);
            expect(kept.z).toBeLessThanOrEqual(edge.maxZ);
            for (const other of treesOf(map)) expect(Math.hypot(kept.x - other.x, kept.z - other.z)).toBeGreaterThanOrEqual(TREE_TRUNK - 1e-9);
          }
        }
      }
    }
  });

  test("a monster chasing you round a tree walks round its trunk instead of stalling against it, on every map from every side (Daniel, 8 Dec)", () => {
    for (const map of Object.keys(PLAINS) as PlainsMap[]) {
      for (const tree of treesOf(map)) {
        for (let turn = 0; turn < 8; turn++) {
          const angle = (turn * Math.PI) / 4;
          const away = { x: Math.sin(angle), z: Math.cos(angle) };
          const m = monster("stump", { x: tree.x - away.x * 1.6, z: tree.z - away.z * 1.6 }, "target");
          const field = fieldWith(map, [{ id: "target", at: { x: tree.x + away.x * 1, z: tree.z + away.z * 1 } }], m);
          field.fighters.target.guardUntil = Infinity;
          let closest = Infinity;
          while (field.now < START + 8000 && closest > TOUCH_RANGE) {
            advance(field, field.now + STEP_MS);
            closest = Math.min(closest, Math.hypot(m.x - field.fighters.target.x, m.z - field.fighters.target.z));
          }
          expect(closest, `${map} ${tree.id} from ${turn}`).toBeLessThanOrEqual(TOUCH_RANGE);
        }
      }
    }
  });

  test("reachPastTrees: full reach with nothing in the way, short of the first trunk otherwise", () => {
    const tree = sideTree();
    const below = { x: tree.x, z: tree.z - 1 };
    expect(reachPastTrees({ x: 0, z: 0 }, 0, 1, 2, OPEN)).toBe(2);
    expect(reachPastTrees(below, 0, 1, 2, OPEN)).toBeCloseTo(1 - TREE_TRUNK);
    expect(reachPastTrees(below, 0, 1, 2, "plains2")).toBe(2);
    expect(reachPastTrees({ x: tree.x, z: tree.z + 1 }, 0, 1, 2, OPEN)).toBe(2);
    expect(reachPastTrees({ x: tree.x + 1, z: tree.z - 1 }, 0, 1, 2, OPEN)).toBe(2);
    expect(reachPastTrees(below, 0, 1, 0.4, OPEN)).toBe(0.4);
    expect(reachPastTrees({ x: tree.x, z: tree.z - 0.1 }, 0, 1, 2, OPEN)).toBe(2);
  });

  test("a monster mid-move isn't knocked back or stunned by a hit, though the hit lands", () => {
    const m = monster("monkey", { x: 0, z: 0 }, "target");
    const field = fieldWith(OPEN, [{ id: "target", at: { x: 0, z: 3 } }, { id: "hitter", at: { x: 0, z: 1 } }], m);
    const hitter = field.fighters.hitter;
    hitter.heading = Math.PI;
    advance(field, START + STEP_MS);
    expect(m.move).not.toBeNull();
    hitter.input.attack = true;
    const events = advance(field, START + STEP_MS + 450);
    expect(ofKind(events, "hit").length + ofKind(advance(field, START + STEP_MS + 500), "hit").length).toBeGreaterThan(0);
    expect(m.hp).toBeLessThan(MONSTERS.monkey.hp);
    expect(m.push).toBeNull();
    expect(m.stunUntil).toBe(0);
  });

  test("its body doesn't hurt on touch while it moves", () => {
    const m = monster("snake", { x: 0, z: 0 }, "target");
    const field = fieldWith(OPEN, [{ id: "target", at: { x: 0, z: 0.5 } }], m);
    advance(field, START + STEP_MS);
    expect(m.move).not.toBeNull();
    advance(field, START + STEP_MS + MOVE_WINDUP_MS - STEP_MS);
    expect(field.fighters.target.hp).toBe(maxHp(16));
  });

  test("a monkey walks right up to you while its throw cools down, with no standing off (Daniel, 8 Dec)", () => {
    const m = monster("monkey", { x: 0, z: 0 }, "target", { nextMoveAt: START + 60_000 });
    const field = fieldWith(OPEN, [{ id: "target", at: { x: 0, z: 2 } }], m);
    advance(field, START + 3000);
    expect(2 - m.z).toBeLessThan(1);
  });

  test("the mark: a lane for a lunge, a ring for a throw", () => {
    const lunge = { kind: "lunge" as const, from: { x: 0, z: 0 }, to: { x: 0, z: 2 } };
    expect(inMoveMark(lunge, 0.5, { x: 0.4, z: 1 })).toBe(true);
    expect(inMoveMark(lunge, 0.5, { x: 0.6, z: 1 })).toBe(false);
    expect(inMoveMark(lunge, 0.5, { x: 0, z: 2.4 })).toBe(true);
    expect(inMoveMark(lunge, 0.5, { x: 0, z: -0.6 })).toBe(false);
    const thrown = { kind: "throw" as const, from: { x: 0, z: 0 }, to: { x: 3, z: 0 } };
    expect(inMoveMark(thrown, 0.85, { x: 3.8, z: 0 })).toBe(true);
    expect(inMoveMark(thrown, 0.85, { x: 1, z: 0 })).toBe(false);
  });

  test("the room tells phones about a move, so they can draw its mark", () => {
    const m = monster("snake", { x: 0, z: 0 }, "target");
    const field = fieldWith(OPEN, [{ id: "target", at: { x: 0, z: 1.8 } }], m);
    advance(field, START + STEP_MS);
    expect(seenMonster(m).move).toMatchObject({ kind: "lunge", at: START + STEP_MS, from: { x: 0, z: 0 }, to: { x: 0, z: 2 } });
    expect(seenMonster(monster("snake", { x: 0, z: 0 }, null)).move).toBeUndefined();
  });
});

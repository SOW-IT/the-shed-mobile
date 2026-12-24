import { describe, expect, test } from "vitest";
import {
  acceptClaim,
  addFighter,
  advance,
  arrivalSpot,
  facesCamera,
  gaitLift,
  gaitPace,
  gaitTilt,
  isSpoilId,
  levelToEnter,
  MONSTERS,
  newField,
  newFighter,
  PLAINS,
  portalAt,
  questBefore,
  questGoal,
  questsOn,
  questTargets,
  QUESTS,
  recommendedLabel,
  SCUTTLE_MS,
  spoilPrice,
  STEP_MS,
  tooLowFor,
  type Monster,
  type MonsterKind,
  type PlainsMap,
} from "./plains";
import { parseRoomPath } from "./plainsRoom";

const START = 50_000;
const RUN_MS = 5000;
const BEACH: readonly MonsterKind[] = ["crab", "pig", "ribboned-pig", "lobster"];
const branchGate = () => {
  const gate = PLAINS.forest1.portals.find((p) => p.to === "beach1");
  if (!gate) throw new Error("The Forest 1 has no gate to The Beach 1");
  return gate;
};
const NOWHERE = { x: Infinity, z: Infinity };
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const monster = (kind: MonsterKind, at: { x: number; z: number }): Monster => ({
  id: 7,
  kind,
  x: at.x,
  z: at.z,
  heading: 0,
  moving: false,
  hp: MONSTERS[kind].hp,
  chasing: null,
  farSince: null,
  wanderTo: null,
  restUntil: 0,
  damage: {},
  hitAt: 0,
  stunUntil: 0,
  push: null,
  bornAt: START - 5000,
});

const averagePace = (kind: MonsterKind, period: number) => {
  let sum = 0;
  for (let t = 0; t < period; t++) sum += gaitPace(kind, 3, START + t);
  return sum / period;
};

describe("The Beach 1 and 2, a side road off The Forest 1 (Daniel, 7 Dec: the beach comes out of forest 1, not plains 3)", () => {
  test("The Forest 1 has a third gate to The Beach 1, which leads on to The Beach 2 and back, and The Plains 3 has none", () => {
    expect(PLAINS.forest1.portals.map((p) => p.to)).toEqual(["plains3", "forest2", "beach1"]);
    expect(PLAINS.plains3.portals.map((p) => p.to)).toEqual(["plains2", "forest1"]);
    expect(PLAINS.plains3.portals.some((p) => p.to === "beach1")).toBe(false);
    expect(PLAINS.beach1.portals.map((p) => p.to)).toEqual(["forest1", "beach2"]);
    expect(PLAINS.beach2.portals.map((p) => p.to)).toEqual(["beach1"]);
    expect([PLAINS.beach1.recommended, PLAINS.beach2.recommended]).toEqual([
      [13, 14],
      [15, 16],
    ]);
    expect([recommendedLabel("beach1"), recommendedLabel("beach2")]).toEqual(["Lv. 13-14", "Lv. 15-16"]);
    expect([PLAINS.beach1.title, PLAINS.beach2.title]).toEqual(["The Beach 1", "The Beach 2"]);
    expect([PLAINS.beach1.signpost?.quests, PLAINS.beach2.signpost?.quests]).toEqual(["beach1", "beach2"]);
  });

  test("the branch gate sits mid-way along the bottom edge, clear of the other gates, the signpost and the start", () => {
    const gate = branchGate();
    // The Forest 1's own bottom edge since its layout (map-layouts.md, "Three Clearings"): the S gate, half-way across.
    const { edges } = PLAINS.forest1.layout;
    expect([gate.side, gate.x]).toEqual(["S", (edges.minX + edges.maxX) / 2]);
    for (const other of PLAINS.forest1.portals.filter((p) => p !== gate)) expect(distance(gate, other)).toBeGreaterThanOrEqual(4);
    expect(distance(gate, PLAINS.forest1.signpost ?? NOWHERE)).toBeGreaterThanOrEqual(3);
    expect(distance(gate, PLAINS.forest1.start)).toBeGreaterThanOrEqual(3);
    expect(gate.z).toBeLessThan(edges.maxZ);
    expect(gate.z).toBeGreaterThan(edges.maxZ - 2);
    expect(portalAt("forest1", gate)?.to).toBe("beach1");
    expect(portalAt("plains3", gate)).toBeNull();
    const back = arrivalSpot("forest1", "beach1");
    expect(distance(back, gate)).toBeGreaterThanOrEqual(1);
    expect(distance(back, gate)).toBeLessThanOrEqual(2.5);
    expect(portalAt("forest1", back)).toBeNull();
    expect(arrivalSpot("plains3", "beach1")).toEqual(PLAINS.plains3.start);
    const arrive = arrivalSpot("beach1", "forest1");
    expect(portalAt("beach1", arrive)).toBeNull();
    expect(distance(arrive, PLAINS.beach1.portals[0])).toBeLessThanOrEqual(2.5);
  });

  test("the room sends a portal to The Beach 1 from The Forest 1's gate and nothing from the same spot in The Plains 3", () => {
    const gate = branchGate();
    const stand = (map: PlainsMap) => {
      const field = newField(map, START, 3);
      field.respawns = [];
      field.monsters = [];
      addFighter(field, newFighter("me", { level: 13, exp: 0 }, { x: gate.x, z: gate.z }, START));
      return advance(field, START + 2500).filter((e) => e.kind === "portal");
    };
    expect(stand("forest1")).toEqual([{ kind: "portal", fighter: "me", to: "beach1" }]);
    expect(stand("plains3")).toEqual([]);
  });

  test("palm trees line the beaches' edges and none stands near a gate", () => {
    for (const map of ["beach1", "beach2", "plains3", "forest1"] as const) for (const tree of PLAINS[map].trees) for (const gate of PLAINS[map].portals) expect(distance(tree, gate), `${map} ${tree.id}`).toBeGreaterThanOrEqual(2.2);
    expect(new Set(PLAINS.beach1.trees.map((t) => t.kind))).toEqual(new Set(["palm"]));
    expect(new Set(PLAINS.beach2.trees.map((t) => t.kind))).toEqual(new Set(["palm"]));
  });

  test("teleports need the map's lowest level; a portal walk does not", () => {
    expect([levelToEnter("beach1"), levelToEnter("beach2")]).toEqual([13, 15]);
    expect(tooLowFor(12, "beach1")).toBe(true);
    expect(tooLowFor(13, "beach1")).toBe(false);
    expect(tooLowFor(14, "beach2")).toBe(true);
  });

  test("each beach monster is harder than the last, crab, pig, ribboned pig, lobster, between the forest's a level either side", () => {
    expect(BEACH.map((kind) => MONSTERS[kind].level)).toEqual([13, 14, 15, 16]);
    for (let i = 1; i < BEACH.length; i++) {
      const [was, now] = [MONSTERS[BEACH[i - 1]], MONSTERS[BEACH[i]]];
      expect(now.hp, BEACH[i]).toBeGreaterThan(was.hp);
      expect(now.touch.min, BEACH[i]).toBeGreaterThan(was.touch.min);
      expect(now.exp, BEACH[i]).toBeGreaterThan(was.exp);
    }
    expect(MONSTERS["horned-mushroom"].hp).toBeLessThan(MONSTERS.crab.hp);
    expect(MONSTERS.crab.hp).toBeLessThan(MONSTERS["blue-slime"].hp);
    expect(MONSTERS["blue-slime"].hp).toBeLessThan(MONSTERS.pig.hp);
    expect(MONSTERS.pig.hp).toBeLessThan(MONSTERS.monkey.hp);
    expect(MONSTERS["ribboned-pig"].hp).toBeLessThan(MONSTERS.monkey.hp);
    expect(MONSTERS.monkey.hp).toBeLessThan(MONSTERS.lobster.hp);
    expect(MONSTERS.lobster.hp).toBeLessThan(MONSTERS.snake.hp);
    for (const kind of BEACH) expect(MONSTERS[kind].move?.kind, kind).toBe(kind === "lobster" ? "lunge" : undefined);
  });

  test("two of the easier monster spawn for each harder one, and only on their own beach", () => {
    expect([...PLAINS.beach1.monsters]).toEqual(["crab", "crab", "pig"]);
    expect([...PLAINS.beach2.monsters]).toEqual(["ribboned-pig", "ribboned-pig", "lobster"]);
    for (const map of ["beach1", "beach2"] as const) {
      const field = newField(map, START, 3);
      addFighter(field, newFighter("one", { level: 13, exp: 0 }, PLAINS[map].start, START));
      const kinds = new Set(PLAINS[map].monsters);
      expect(field.monsters.length).toBeGreaterThan(0);
      for (const m of field.monsters) expect(kinds.has(m.kind), `${map} ${m.kind}`).toBe(true);
    }
  });

  test("the gaits: the crab scuttles in bursts, the pigs trot, the ribboned pig wiggles, the lobster glides", () => {
    expect(BEACH.map((kind) => MONSTERS[kind].gait)).toEqual(["scuttle", "trot", "wiggle", "glide"]);
    expect(averagePace("crab", SCUTTLE_MS)).toBeCloseTo(1, 2);
    expect(gaitPace("pig", 3, START)).toBe(1);
    expect(gaitPace("lobster", 3, START)).toBe(1);
    const paces = new Set(Array.from({ length: SCUTTLE_MS }, (_, t) => gaitPace("crab", 3, START + t)));
    expect(paces.has(0)).toBe(true);
    for (let t = 0; t < 1000; t += 10) {
      for (const kind of ["pig", "ribboned-pig"] as const) {
        expect(gaitLift(kind, 3, START + t)).toBeGreaterThanOrEqual(0);
        expect(gaitLift(kind, 3, START + t)).toBeLessThanOrEqual(1);
      }
      expect(Math.abs(gaitTilt("crab", 3, START + t))).toBeLessThanOrEqual(4);
      expect(Math.abs(gaitTilt("ribboned-pig", 3, START + t))).toBeLessThanOrEqual(7);
      expect(gaitTilt("pig", 3, START + t)).toBe(0);
      expect(gaitTilt("lobster", 3, START + t)).toBe(0);
      expect(gaitLift("lobster", 3, START + t)).toBe(0);
    }
    expect(Math.max(...Array.from({ length: 300 }, (_, t) => gaitTilt("ribboned-pig", 3, START + t)))).toBeGreaterThan(6);
    expect(BEACH.filter(facesCamera)).toEqual(["crab"]);
  });

  test("a scuttling crab covers about the ground a gliding one would, in bursts", () => {
    const run = (kind: MonsterKind) => {
      const field = newField("beach1", START, 3);
      addFighter(field, newFighter("far", { level: 13, exp: 0 }, { x: 4.5, z: 0 }, START));
      const m = monster(kind, { x: -3, z: 0 });
      field.monsters = [m];
      field.respawns = [];
      // Past its id, so what fills the map beside it never shares it.
      field.nextId = 100;
      m.chasing = "far";
      const xs: number[] = [];
      for (let t = STEP_MS; t <= RUN_MS; t += STEP_MS) {
        advance(field, START + t);
        xs.push(m.x);
      }
      return { covered: m.x + 3, xs };
    };
    const crab = run("crab");
    const glider = (MONSTERS.crab.chaseSpeed * RUN_MS) / 1000;
    expect(crab.covered).toBeGreaterThan(glider * 0.85);
    expect(crab.covered).toBeLessThan(glider * 1.15);
    const still = crab.xs.slice(1).filter((x, i) => x === crab.xs[i]).length;
    expect(still).toBeGreaterThan(crab.xs.length * 0.2);
  });

  test("three quests on each beach signpost, two kinds each, each after the one before, with more to beat and more coins", () => {
    for (const map of ["beach1", "beach2"] as const satisfies readonly PlainsMap[]) {
      const ids = questsOn(map);
      expect(ids.length).toBe(3);
      expect(questBefore(ids[0])).toBeNull();
      for (let i = 1; i < ids.length; i++) {
        expect(questBefore(ids[i])).toBe(ids[i - 1]);
        expect(QUESTS[ids[i]].coins).toBeGreaterThanOrEqual(QUESTS[ids[i - 1]].coins);
        for (const [kind, count] of questTargets(ids[i])) expect(count).toBeGreaterThan((questTargets(ids[i - 1]).find(([k]) => k === kind)?.[1] ?? Infinity));
      }
      for (const id of ids) expect(new Set(questTargets(id).map(([kind]) => kind))).toEqual(new Set(PLAINS[map].monsters));
    }
    expect(questsOn("beach1").map((id) => QUESTS[id].coins)).toEqual([1, 1, 2]);
    expect(questsOn("beach2").map((id) => QUESTS[id].coins)).toEqual([1, 2, 2]);
    expect(questGoal("pinch-and-oink")).toBe("Beat 10 crabs and 5 pigs in The Beach 1");
    expect(questGoal("shore-thing")).toBe("Beat 32 ribboned pigs and 16 lobsters in The Beach 2");
  });

  test("four new 1-coin spoils, and Convex keeps a beach's own kills only", () => {
    for (const id of ["crab-claw", "truffle", "pink-ribbon", "lobster-tail"]) {
      expect(isSpoilId(id)).toBe(true);
      if (isSpoilId(id)) expect(spoilPrice(id)).toBe(1);
    }
    expect(BEACH.map((kind) => MONSTERS[kind].spoil.id)).toEqual(["crab-claw", "truffle", "pink-ribbon", "lobster-tail"]);
    const saved = { level: 13, exp: 0, credit: 30, creditAt: START, batch: 0 };
    const after = acceptClaim("beach1", saved, { batch: 1, exp: 200, kills: 7, killsBy: { crab: 4, pig: 2, lobster: 1 }, spoils: { "crab-claw": 1 }, died: false }, START);
    expect(after.killsBy).toEqual({ crab: 4, pig: 2 });
    expect(after.spoils).toEqual({ "crab-claw": 1 });
    expect(acceptClaim("beach2", saved, { batch: 1, exp: 9999, kills: 2, spoils: {}, died: false }, START).gained).toBe(2 * MONSTERS["big-lobster"].exp);
  });

  test("the room opens beach rooms by path", () => {
    expect(parseRoomPath("/rooms/beach2/3")).toEqual({ map: "beach2", copy: 3 });
    expect(parseRoomPath("/rooms/beach1/1")).toEqual({ map: "beach1", copy: 1 });
    expect(parseRoomPath("/rooms/beach/0")).toBeNull();
  });
});

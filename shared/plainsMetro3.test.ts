import { describe, expect, test } from "vitest";
import {
  acceptClaim,
  addFighter,
  advance,
  arrivalSpot,
  buried,
  groundPace,
  inBounds,
  inLane,
  levelToEnter,
  MONSTERS,
  monstersFor,
  newField,
  newFighter,
  PLAINS,
  questsOn,
  recommendedLabel,
  spoilPrice,
  STEP_MS,
  TRACK_WIDTH,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
} from "./plains";
import { isBlocked } from "./plainsGround";

type Spot = { x: number; z: number };

const START = 50_000;
const LEVEL = 71;
const TRACKS = PLAINS.metro3.tracks ?? [];
const SIDINGS = PLAINS.metro3.sidings ?? [];
const DRAINS = PLAINS.metro3.drains ?? [];
const LINE = TRACKS[0];
const inAnyLane = (p: Spot) => TRACKS.some((track) => inLane(track, p));
const carriages = PLAINS.metro3.layout.blocks.filter((block) => block.shape === "box");

/** The Metro 3 with "me" at `at`, no monsters but the ones a test puts down, and no train for ten minutes. */
const depot = (at: Spot) => {
  const field = newField("metro3", START, 7);
  addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, at, field.now));
  field.trains = TRACKS.map(() => ({ at: START + 600_000 }));
  field.monsters = [];
  field.respawns = [];
  field.owed = [];
  field.drainEels = DRAINS.map(() => null);
  return field;
};

/** A monster of `kind` at `at`, after whoever is "me", ready to move at once. */
const put = (field: Field, kind: MonsterKind, at: Spot): Monster => {
  const m: Monster = { id: field.nextId++, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: MONSTERS[kind].hp, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: START - 10_000, nextMoveAt: 0 };
  field.monsters.push(m);
  return m;
};

/** Steps on with "me" standing still, nobody new coming. */
const wait = (field: Field, ms: number) => {
  const events: FieldEvent[] = [];
  for (let t = 0; t < ms; t += STEP_MS) {
    field.fighters.me.input = { stick: null, walkTo: null, attack: false };
    events.push(...advance(field, field.now + STEP_MS));
    field.respawns = [];
    field.owed = [];
  }
  return events;
};

describe("The Metro 3, \"The Depot\" (docs/plains/plans/metro.md, build plan, 3)", () => {
  test("in from The Metro 2's east gate on its west, Lv. 70-73, teleport from Lv. 70; you arrive on open ground off the line", () => {
    expect(PLAINS.metro2.portals.find((p) => p.to === "metro3")).toMatchObject({ side: "E", title: "The Metro 3" });
    expect(PLAINS.metro3.portals).toEqual([expect.objectContaining({ to: "metro2", side: "W", title: "The Metro 2" }), expect.objectContaining({ to: "metro4", side: "E", title: "The Metro 4" }), expect.objectContaining({ to: "cloudtop", side: "S", title: "The Cloudtop 1" })]);
    expect(recommendedLabel("metro3")).toBe("Lv. 70-73");
    expect(levelToEnter("metro3")).toBe(70);
    for (const [map, from] of [["metro3", "metro2"], ["metro2", "metro3"]] as const) {
      const spot = arrivalSpot(map, from);
      expect(isBlocked(PLAINS[map].layout, spot), map).toBe(false);
      expect(inBounds(spot, map)).toEqual(spot);
      expect((PLAINS[map].tracks ?? []).some((track) => inLane(track, spot)), map).toBe(false);
    }
    expect([isBlocked(PLAINS.metro3.layout, PLAINS.metro3.start), inAnyLane(PLAINS.metro3.start)]).toEqual([false, false]);
    const fromCloud = arrivalSpot("metro3", "cloudtop");
    expect([isBlocked(PLAINS.metro3.layout, fromCloud), inAnyLane(fromCloud), inBounds(fromCloud, "metro3")]).toEqual([false, false, fromCloud]);
    const stairs = PLAINS.metro3.portals.find((p) => p.to === "cloudtop");
    for (const spot of [PLAINS.metro3.start, PLAINS.metro3.signpost ?? PLAINS.metro3.start, ...(PLAINS.metro3.drains ?? []), ...PLAINS.metro3.portals.filter((p) => p !== stairs)]) expect(Math.hypot(spot.x - (stairs?.x ?? 0), spot.z - (stairs?.z ?? 0))).toBeGreaterThan(5);
  });

  test("one live line across the middle, a siding either side with two parked carriages on each, solid; no train runs on a siding", () => {
    const { art } = PLAINS.metro3.layout;
    expect(TRACKS).toHaveLength(1);
    expect([LINE.along, LINE.maxZ - LINE.minZ, LINE.minX, LINE.maxX]).toEqual(["x", TRACK_WIDTH, art.minX, art.maxX]);
    expect(SIDINGS.map((siding) => [siding.along, siding.maxZ - siding.minZ])).toEqual([["x", TRACK_WIDTH], ["x", TRACK_WIDTH]]);
    expect(SIDINGS[0].maxZ).toBeLessThan(LINE.minZ);
    expect(SIDINGS[1].minZ).toBeGreaterThan(LINE.maxZ);
    expect(carriages).toHaveLength(4);
    for (const [i, carriage] of carriages.entries()) {
      // Each stands on a siding: its middle on the siding's middle, as deep as the rails are wide.
      const middle = (carriage.minZ + carriage.maxZ) / 2;
      expect(SIDINGS.filter((siding) => Math.abs((siding.minZ + siding.maxZ) / 2 - middle) < 0.01), `carriage ${i}`).toHaveLength(1);
      expect(carriage.maxZ - carriage.minZ, `carriage ${i}`).toBeCloseTo(TRACK_WIDTH);
      expect(isBlocked(PLAINS.metro3.layout, { x: (carriage.minX + carriage.maxX) / 2, z: (carriage.minZ + carriage.maxZ) / 2 }), `carriage ${i}`).toBe(true);
    }
    // The line itself is clear edge to edge, as every Metro line is.
    const z = (LINE.minZ + LINE.maxZ) / 2;
    for (let x = LINE.minX + 0.5; x < LINE.maxX; x += 0.5) expect(isBlocked(PLAINS.metro3.layout, { x, z }), `x ${x}`).toBe(false);
    expect(newField("metro3", START, 1).trains).toHaveLength(1);
  });

  test("two crickets to each centipede, an eel in each of its four grates, and three quests", () => {
    expect(PLAINS.metro3.monsters).toEqual(["raccoon", "raccoon", "raccoon", "track-cricket", "track-cricket", "track-cricket", "rust-centipede", "rust-centipede", "spanner-crab"]);
    expect(DRAINS).toHaveLength(4);
    for (const drain of DRAINS) expect([isBlocked(PLAINS.metro3.layout, drain), inAnyLane(drain)]).toEqual([false, false]);
    const field = newField("metro3", START, 3);
    addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, PLAINS.metro3.start, field.now));
    advance(field, field.now + STEP_MS);
    expect(field.monsters.filter((m) => m.kind === "drain-eel").map((m) => m.drain)).toEqual([0, 1, 2, 3]);
    expect(field.monsters.filter((m) => m.kind !== "drain-eel")).toHaveLength(monstersFor("metro3", 1));
    expect(questsOn("metro3")).toEqual(["leap-of-faith", "off-the-rails", "shunting-yard"]);
    expect([spoilPrice("cricket-wing"), spoilPrice("rusty-segment"), spoilPrice("eel-fin")]).toEqual([2, 2, 2]);
    const saved = { level: LEVEL, exp: 0, credit: 30, creditAt: START, batch: 0 };
    const claim = acceptClaim("metro3", saved, { batch: 1, exp: 2 * MONSTERS["drain-eel"].exp, kills: 2, killsBy: { "drain-eel": 1, "rust-centipede": 1 }, spoils: {}, died: false }, START);
    expect(claim.killsBy).toEqual({ "drain-eel": 1, "rust-centipede": 1 });
  });

  test("a track cricket leaps at you from up to 5 units: a ring where you stand, then it lands there", () => {
    const me = { x: LINE.minX + 10, z: LINE.minZ - 5 };
    const field = depot(me);
    const cricket = put(field, "track-cricket", { x: me.x - 4, z: me.z });
    const events = wait(field, 2000);
    expect(events.find((e) => e.kind === "landed" && e.monster === cricket.id)).toMatchObject({ move: "leap", x: me.x, z: me.z, radius: MONSTERS["track-cricket"].move?.radius });
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "me")).toBe(true);
    expect(Math.hypot(cricket.x - me.x, cricket.z - me.z)).toBeLessThan(1.5);
  });

  test("a track cricket can't leap over a carriage: it walks round", () => {
    const carriage = carriages[0];
    const x = (carriage.minX + carriage.maxX) / 2;
    const me = { x, z: carriage.minZ - 0.8 };
    const field = depot(me);
    const cricket = put(field, "track-cricket", { x, z: carriage.maxZ + 1.5 });
    expect(Math.hypot(cricket.x - me.x, cricket.z - me.z)).toBeLessThan(MONSTERS["track-cricket"].move?.triggerRange ?? 0);
    const leapt: number[] = [];
    for (let t = 0; t < 1000; t += STEP_MS) {
      wait(field, STEP_MS);
      if (cricket.move?.kind === "leap") leapt.push(t);
    }
    expect(leapt).toEqual([]);
  });

  test("every way round the carriages is 5 units or more (#927's rule; Fable on #976)", () => {
    // Against the walkable edges, not the picture's (`art` runs past them).
    const { edges } = PLAINS.metro3.layout;
    const north = carriages.filter((c) => c.maxZ < LINE.minZ).sort((a, b) => a.minX - b.minX);
    const south = carriages.filter((c) => c.minZ > LINE.maxZ).sort((a, b) => a.minX - b.minX);
    expect([north.length, south.length]).toEqual([2, 2]);
    // Behind each row, between the two of a row, and to each side wall.
    const ways = [
      ...north.map((c) => c.minZ - edges.minZ),
      ...south.map((c) => edges.maxZ - c.maxZ),
      north[1].minX - north[0].maxX,
      south[1].minX - south[0].maxX,
      ...[north[0], south[0]].map((c) => c.minX - edges.minX),
      ...[north[1], south[1]].map((c) => edges.maxX - c.maxX),
    ];
    for (const [i, way] of ways.entries()) expect(way, `way ${i}`).toBeGreaterThanOrEqual(5);
  });

  test("a track cricket leaps at a fighter it touches too, so a melee fighter steps out of its ring through the fight", () => {
    const me = { x: LINE.minX + 10, z: LINE.minZ - 5 };
    const field = depot(me);
    const cricket = put(field, "track-cricket", { x: me.x - 1, z: me.z });
    expect(wait(field, 2000).some((e) => e.kind === "landed" && e.monster === cricket.id && e.move === "leap")).toBe(true);
  });

  test("a train passes under a track cricket in the air over the line, and still runs over one on the ground", () => {
    // Across the line from each other, in the gap between the carriages: its leap carries it over the line.
    const x = (carriages.filter((c) => c.maxZ < LINE.minZ).map((c) => c.maxX).sort((a, b) => a - b)[0] + carriages.filter((c) => c.maxZ < LINE.minZ).map((c) => c.minX).sort((a, b) => b - a)[0]) / 2;
    const me = { x, z: LINE.maxZ + 0.6 };
    const field = depot(me);
    const cricket = put(field, "track-cricket", { x, z: LINE.minZ - 0.6 });
    const windupMs = MONSTERS["track-cricket"].move?.windupMs ?? 0;
    let sent = false;
    const events: FieldEvent[] = [];
    for (let t = 0; t < 3000 && !sent; t += STEP_MS) {
      const move = cricket.move;
      if (move?.kind === "leap" && field.now >= move.at + windupMs && inLane(LINE, cricket)) {
        field.trains = [{ at: field.now }];
        sent = true;
      }
      events.push(...wait(field, STEP_MS));
    }
    expect(sent).toBe(true);
    expect(events.some((e) => e.kind === "run-over" && e.monster === cricket.id)).toBe(false);
    // On the ground in the lane, the same train takes its 30%.
    const field2 = depot(me);
    const sitting = put(field2, "track-cricket", { x, z: (LINE.minZ + LINE.maxZ) / 2 });
    sitting.chasing = null;
    field2.trains = [{ at: field2.now }];
    expect(wait(field2, STEP_MS).some((e) => e.kind === "run-over" && e.monster === sitting.id)).toBe(true);
  });

  test("a rust centipede runs fast along the rails and slowly on the platform", () => {
    const onLine = { x: LINE.minX + 4, z: (LINE.minZ + LINE.maxZ) / 2 };
    const onPlatform = { x: LINE.minX + 4, z: LINE.minZ - 5 };
    expect([groundPace("metro3", { kind: "rust-centipede", ...onLine }), groundPace("metro3", { kind: "rust-centipede", ...onPlatform }), groundPace("metro3", { kind: "track-cricket", ...onLine })]).toEqual([1.8, 0.75, 1]);
    expect(groundPace("metro3", { kind: "rust-centipede", x: onLine.x, z: (SIDINGS[0].minZ + SIDINGS[0].maxZ) / 2 })).toBe(1.8);
    const ran = (from: Spot) => {
      const field = depot({ x: from.x + 14, z: from.z });
      const centipede = put(field, "rust-centipede", from);
      wait(field, 1500);
      return centipede.x - from.x;
    };
    expect(ran(onLine) / ran(onPlatform)).toBeGreaterThan(2);
  });

  test("a rust centipede bites twice: two short charges, one straight after the other", () => {
    const me = { x: LINE.minX + 10, z: LINE.minZ - 5 };
    const field = depot(me);
    const centipede = put(field, "rust-centipede", { x: me.x - 2, z: me.z });
    const events = wait(field, 2500);
    expect(events.filter((e) => e.kind === "landed" && e.monster === centipede.id).map((e) => e.kind === "landed" && e.move)).toEqual(["charge", "charge"]);
  });

  test("an eel in each grate, under until someone comes near", () => {
    const field = newField("metro3", START, 5);
    addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, PLAINS.metro3.start, field.now));
    advance(field, field.now + STEP_MS);
    for (const eel of field.monsters.filter((m) => m.kind === "drain-eel")) expect(buried(eel, field.now)).toBe(true);
  });
});

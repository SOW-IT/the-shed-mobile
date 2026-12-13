import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  avalancheLanes,
  BOULDER_RADIUS,
  boulderZ,
  breathMarkCorners,
  CHILLED_PACE,
  DEEP_SNOW_PACE,
  FIELD_TOP,
  GATE_SPOTS,
  GREAT_YETI_KIND,
  inCone,
  MONSTERS,
  moveSpecOf,
  newField,
  newFighter,
  PLAINS,
  SIGNPOST_REACH,
  snowPace,
  snowPatchAt,
  STEP_MS,
  steer,
  walkPace,
  walkStep,
  type FieldEvent,
  type Monster,
  type MoveKind,
  type PlainsMap,
} from "./plains";

const START = 50_000;
const MOUNTAINS = ["mountains1", "mountains2", "mountains3"] as const satisfies readonly PlainsMap[];

const ofKind = <K extends FieldEvent["kind"]>(events: readonly FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

const greatYeti = (at: { x: number; z: number }, extra: Partial<Monster> = {}): Monster => ({
  id: 7,
  kind: GREAT_YETI_KIND,
  x: at.x,
  z: at.z,
  heading: 0,
  moving: false,
  hp: MONSTERS[GREAT_YETI_KIND].hp,
  chasing: "a",
  farSince: null,
  wanderTo: null,
  restUntil: START + 60_000,
  damage: {},
  hitAt: 0,
  stunUntil: 0,
  push: null,
  bornAt: START - 5000,
  ...extra,
});

const fieldWith = (fighters: { id: string; at: { x: number; z: number } }[], monsters: Monster[]) => {
  const field = newField("mountains3", START, 3);
  for (const f of fighters) addFighter(field, newFighter(f.id, { level: 47, exp: 0 }, f.at, START));
  for (const f of Object.values(field.fighters)) f.hp = 100_000;
  field.monsters = monsters;
  field.respawns = [];
  field.bossAt = null;
  return field;
};

const specOf = (kind: MoveKind) => {
  const spec = moveSpecOf(GREAT_YETI_KIND, kind);
  if (!spec) throw new Error(`the Great Yeti has no ${kind}`);
  return spec;
};

/** How far a point is from the segment a to b. */
const toSegment = (p: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }) => {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
};

describe("deep snow (Daniel, 9 Dec 5:31pm: deep snow slows you, packed paths don't)", () => {
  test("each Mountains map has deep snow, more the higher it is, and no other map has any", () => {
    expect(MOUNTAINS.map((map) => PLAINS[map].snow?.length)).toEqual([2, 3, 4]);
    for (const map of Object.keys(PLAINS) as PlainsMap[]) if (!map.startsWith("mountains")) expect(PLAINS[map].snow).toBeUndefined();
  });

  test("the packed road from gate to gate, the start, the signpost and every gate stay clear of it", () => {
    const [near, far] = GATE_SPOTS;
    for (const map of MOUNTAINS) {
      const spec = PLAINS[map];
      for (const patch of spec.snow ?? []) {
        const edge = Math.max(patch.rx, patch.rz);
        expect(toSegment(patch, near, far) - edge).toBeGreaterThan(2);
        for (const spot of [spec.start, ...spec.portals, ...(spec.signpost ? [spec.signpost] : [])]) expect(Math.hypot(patch.x - spot.x, patch.z - spot.z) - edge).toBeGreaterThan(SIGNPOST_REACH);
      }
    }
  });

  test("walking in it goes at DEEP_SNOW_PACE, out of it at full pace, on the phone's walk as in the room's", () => {
    const patch = PLAINS.mountains1.snow?.[0];
    if (!patch) throw new Error("no snow");
    expect(snowPatchAt("mountains1", patch)).toBe(patch);
    expect(snowPace("mountains1", patch)).toBe(DEEP_SNOW_PACE);
    expect(snowPace("mountains1", PLAINS.mountains1.start)).toBe(1);
    expect(snowPace("ruins3", patch)).toBe(1);
    const stick = { x: 1, z: 0 };
    const inSnow = walkStep(patch, stick, 0.1, "mountains1");
    const onRoad = walkStep(PLAINS.mountains1.start, stick, 0.1, "mountains1");
    if (!inSnow || !onRoad) throw new Error("no step");
    expect(inSnow.x - patch.x).toBeCloseTo((onRoad.x - PLAINS.mountains1.start.x) * DEEP_SNOW_PACE, 6);
  });

  test("the room slows someone walking through it", () => {
    const patch = PLAINS.mountains2.snow?.[0];
    if (!patch) throw new Error("no snow");
    const field = newField("mountains2", START, 3);
    field.monsters = [];
    field.respawns = [];
    addFighter(field, newFighter("a", { level: 40, exp: 0 }, { x: patch.x - 0.5, z: patch.z }, START));
    addFighter(field, newFighter("b", { level: 40, exp: 0 }, { x: PLAINS.mountains2.start.x, z: PLAINS.mountains2.start.z }, START));
    steer(field, "a", { stick: { x: 1, z: 0 } });
    steer(field, "b", { stick: { x: 1, z: 0 } });
    for (let i = 0; i < 4; i++) advance(field, field.now + STEP_MS);
    expect((field.fighters.a.x - (patch.x - 0.5)) / (field.fighters.b.x - PLAINS.mountains2.start.x)).toBeCloseTo(DEEP_SNOW_PACE, 2);
  });
});

describe("snowfall (drawn only): light in The Mountains 1, thicker in 3", () => {
  test("more flakes the higher the map, and none anywhere else", () => {
    const flakes = MOUNTAINS.map((map) => PLAINS[map].snowfall ?? 0);
    expect(flakes[0]).toBeGreaterThan(0);
    expect(flakes[1]).toBeGreaterThan(flakes[0]);
    expect(flakes[2]).toBeGreaterThan(flakes[1]);
    expect(flakes[2]).toBeLessThanOrEqual(40);
    for (const map of Object.keys(PLAINS) as PlainsMap[]) if (!map.startsWith("mountains")) expect(PLAINS[map].snowfall).toBeUndefined();
  });
});

describe("the Great Yeti's ice breath: a cone that slows", () => {
  const breath = specOf("breath");

  test("it breathes from past its stomp's reach out to 6, never up close, where it stomps", () => {
    expect(breath.minRange).toBeGreaterThanOrEqual(MONSTERS[GREAT_YETI_KIND].stomp?.triggerRange ?? 0);
    expect(breath.triggerRange).toBe(6);
    expect(breath.cone).toBeGreaterThan(0);
  });

  test("inCone: within its reach and either side of its aim, not behind it or past its reach", () => {
    const move = { from: { x: 0, z: 0 }, to: { x: 0, z: 6 } };
    expect(inCone(move, breath, { x: 0, z: 4 })).toBe(true);
    expect(inCone(move, breath, { x: 1.5, z: 4 })).toBe(true);
    expect(inCone(move, breath, { x: 4, z: 2 })).toBe(false);
    expect(inCone(move, breath, { x: 0, z: -2 })).toBe(false);
    expect(inCone(move, breath, { x: 0, z: 6.5 })).toBe(false);
  });

  test("it hurts whoever is in the cone when it lands and slows them for chillMs; someone beside it is left alone", () => {
    const m = greatYeti({ x: 0, z: 0 });
    const field = fieldWith(
      [
        { id: "a", at: { x: 0, z: 4 } },
        { id: "b", at: { x: 4, z: 0 } },
      ],
      [m],
    );
    m.move = { kind: "breath", at: field.now, from: { x: 0, z: 0 }, to: { x: 0, z: breath.reach } };
    const hurt: string[] = [];
    while (m.move && field.now < START + 3000) {
      for (const e of ofKind(advance(field, field.now + STEP_MS), "hurt")) hurt.push(e.fighter);
    }
    expect(hurt).toEqual(["a"]);
    expect(field.fighters.a.chilledUntil).toBe(field.now + (breath.chillMs ?? 0));
    expect(field.fighters.b.chilledUntil).toBeUndefined();
    expect(walkPace(field.fighters.a, field.now)).toBe(CHILLED_PACE);
    expect(walkPace(field.fighters.a, field.now + (breath.chillMs ?? 0))).toBe(1);
  });
});

describe("the ice breath's warning (CodeRabbit on #880)", () => {
  const breath = specOf("breath");
  const inside = (p: { x: number; z: number }, [a, b, c]: readonly { x: number; z: number }[]) => {
    const cross = (o: { x: number; z: number }, q: { x: number; z: number }) => (q.x - o.x) * (p.z - o.z) - (q.z - o.z) * (p.x - o.x);
    const sides = [cross(a, b), cross(b, c), cross(c, a)];
    return sides.every((d) => d >= -1e-9) || sides.every((d) => d <= 1e-9);
  };

  test("its mark holds every spot the breath hits, whichever way it aims", () => {
    for (const turn of [0, 0.3, Math.PI / 4, 1.2, Math.PI, 4]) {
      const move = { from: { x: 1, z: -2 }, to: { x: 1 + Math.sin(turn) * breath.reach, z: -2 + Math.cos(turn) * breath.reach } };
      const corners = breathMarkCorners(move, breath);
      for (let x = -7; x <= 9; x += 0.25)
        for (let z = -10; z <= 6; z += 0.25) if (inCone(move, breath, { x, z })) expect(inside({ x, z }, corners), `${turn} (${x}, ${z})`).toBe(true);
    }
    // CodeRabbit's spot: aimed along x from (0, 0), (5, 2.5) is hit, and inside the mark.
    expect(inCone({ from: { x: 0, z: 0 }, to: { x: 6, z: 0 } }, breath, { x: 5, z: 2.5 })).toBe(true);
    expect(inside({ x: 5, z: 2.5 }, breathMarkCorners({ from: { x: 0, z: 0 }, to: { x: 6, z: 0 } }, breath))).toBe(true);
  });

  test("the warning shows for one second and the breath lands as it ends", () => {
    expect(breath.windupMs + breath.flightMs).toBe(1000);
    const m = greatYeti({ x: 0, z: 0 });
    const field = fieldWith([{ id: "a", at: { x: 0, z: 4 } }], [m]);
    const at = field.now;
    m.move = { kind: "breath", at, from: { x: 0, z: 0 }, to: { x: 0, z: breath.reach } };
    let hitAt: number | null = null;
    while (hitAt === null && field.now < at + 3000) if (ofKind(advance(field, field.now + STEP_MS), "hurt").length > 0) hitAt = field.now;
    expect(hitAt).toBe(at + 1000);
  });
});

describe("the Great Yeti's avalanche: lanes of boulders with a warning mark first", () => {
  const avalanche = specOf("avalanche");

  test("three lanes across the field, one on whoever it chases, and none off the map", () => {
    expect(avalancheLanes(avalanche, { to: { x: 0, z: 0 } }, "mountains3")).toEqual([-3.4, 0, 3.4]);
    expect(avalancheLanes(avalanche, { to: { x: 10, z: 0 } }, "mountains3")).toEqual([6.6, 10]);
    expect(boulderZ(0, "mountains3")).toBe(FIELD_TOP);
    expect(boulderZ(1, "mountains3")).toBeGreaterThan(9);
  });

  test("it comes from past the stomp's reach, and its warning lasts longer than any other move's wind-up", () => {
    expect(avalanche.minRange).toBeGreaterThanOrEqual(MONSTERS[GREAT_YETI_KIND].stomp?.triggerRange ?? 0);
    expect(avalanche.windupMs).toBeGreaterThanOrEqual(specOf("breath").windupMs);
  });

  test("a boulder hits whoever is in its lane once as it rolls past; someone between the lanes is left alone", () => {
    const m = greatYeti({ x: 0, z: -6 });
    const field = fieldWith(
      [
        { id: "a", at: { x: 0, z: 2 } },
        { id: "b", at: { x: 1.7, z: 2 } },
        { id: "c", at: { x: -3.4, z: 6 } },
      ],
      [m],
    );
    m.move = { kind: "avalanche", at: field.now, from: { x: 0, z: -6 }, to: { x: 0, z: 2 } };
    const hurt: string[] = [];
    while (m.move && field.now < START + 6000) {
      for (const e of ofKind(advance(field, field.now + STEP_MS), "hurt")) hurt.push(e.fighter);
      for (const id of ["a", "b", "c"]) Object.assign(field.fighters[id], { push: null });
    }
    expect(hurt.sort()).toEqual(["a", "c"]);
    expect(m.move).toBeNull();
    expect(BOULDER_RADIUS).toBeGreaterThan(0);
  });

  test("nothing rolls during the warning: the first boulder leaves the fence once the wind-up ends", () => {
    const m = greatYeti({ x: 0, z: -6 });
    const field = fieldWith([{ id: "a", at: { x: 0, z: FIELD_TOP + 0.2 } }], [m]);
    m.move = { kind: "avalanche", at: field.now, from: { x: 0, z: -6 }, to: { x: 0, z: 2 } };
    let firstHurt: number | null = null;
    while (firstHurt === null && field.now < START + 4000) {
      if (ofKind(advance(field, field.now + STEP_MS), "hurt").length > 0) firstHurt = field.now;
    }
    expect(firstHurt).not.toBeNull();
    expect((firstHurt ?? 0) - START).toBeGreaterThanOrEqual(avalanche.windupMs);
  });
});

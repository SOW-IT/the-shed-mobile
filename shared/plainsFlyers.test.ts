import { describe, expect, test } from "vitest";
import { addFighter, advance, flyHigh, gaitPace, HAWK_HIGH, hawkHeight, MONSTERS, moveSpecOf, newField, newFighter, ORBIT_RADIUS, orbitNow, STEP_MS, TAKEOFF_MS, type Field, type Monster, type MonsterKind, type PlainsMap } from "./plains";

// Daniel, 10 Dec: "also the eagle and the bat should have slightly different moves and animations to the highlands hawk".

const START = 50_000;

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
  restUntil: START + 60_000,
  damage: {},
  hitAt: 0,
  stunUntil: 0,
  push: null,
  bornAt: START - 5000,
  ...extra,
});

const fieldWith = (map: PlainsMap, m: Monster, target: { x: number; z: number }) => {
  const field = newField(map, START, 3);
  addFighter(field, newFighter("target", { level: 40, exp: 0 }, target, START));
  field.monsters = [m];
  field.respawns = [];
  field.bossAt = null;
  return field;
};

const stepTo = (field: Field, until: number, each?: () => void) => {
  while (field.now + STEP_MS <= until) {
    advance(field, field.now + STEP_MS);
    each?.();
  }
};

const dive = (kind: MonsterKind) => {
  const spec = moveSpecOf(kind, "dive");
  if (!spec) throw new Error(`expected ${kind} to dive`);
  return spec;
};

describe("the eagle and the bat fly their own way, not the hawk's", () => {
  test("the hawk is as it was: HAWK_HIGH, a straight glide down, a steady circle", () => {
    const hawk = dive("hawk");
    expect(hawk).toMatchObject({ flightMs: 350, triggerRange: 6, lowMs: 2500 });
    expect(hawk.high ?? hawk.stoop ?? hawk.weave ?? hawk.retreat).toBeUndefined();
    expect(flyHigh("hawk")).toBe(HAWK_HIGH);
    expect(orbitNow(hawk, 7, START)).toEqual({ orbit: ORBIT_RADIUS, turn: 1 });
  });

  test("their damage, HP, reach of a hit and how often they dive stay the hawk-like numbers they had", () => {
    expect(dive("eagle")).toMatchObject({ windupMs: 600, flightMs: 500, gapMs: { min: 3000, max: 4600 }, triggerRange: 7, radius: 1.1, damage: { min: 102, max: 115 }, lowMs: 2500, orbit: 6 });
    expect(dive("bat")).toMatchObject({ windupMs: 600, gapMs: { min: 2000, max: 3200 }, radius: 1.0, damage: { min: 61, max: 69 } });
    expect([MONSTERS.eagle.hp, MONSTERS.bat.hp]).toEqual([2560, 680]);
  });

  test("the eagle circles higher than the hawk, then stoops: it holds its height most of the dive and drops steeply at the end", () => {
    const eagle = dive("eagle");
    const hawk = dive("hawk");
    expect(flyHigh("eagle")).toBeGreaterThan(flyHigh("hawk"));
    expect(hawkHeight({ kind: "eagle", aloftSince: 0 }, 5000)).toBe(flyHigh("eagle"));
    const at = (kind: MonsterKind, share: number) => {
      const spec = kind === "eagle" ? eagle : hawk;
      const move = { kind: "dive" as const, at: 1000, from: { x: 0, z: 0 }, to: { x: 1, z: 0 } };
      return hawkHeight({ kind, aloftSince: 500, move }, 1000 + spec.windupMs + spec.flightMs * share) / flyHigh(kind);
    };
    // Halfway through, the hawk is halfway down; the eagle is still near the top.
    expect(at("hawk", 0.5)).toBeCloseTo(0.5);
    expect(at("eagle", 0.5)).toBeGreaterThan(0.85);
    // The last fifth of the eagle's dive drops further than the hawk's: steeper at the end.
    expect(at("eagle", 0.8) - at("eagle", 1)).toBeGreaterThan(at("hawk", 0.8) - at("hawk", 1));
    expect(at("eagle", 1)).toBe(0);
  });

  test("the bat flits lower than the hawk and swoops from closer in, quicker", () => {
    const bat = dive("bat");
    const hawk = dive("hawk");
    expect(flyHigh("bat")).toBeLessThan(flyHigh("hawk"));
    expect(bat.triggerRange).toBeLessThan(hawk.triggerRange);
    expect(bat.triggerRange).toBeGreaterThan(ORBIT_RADIUS + (bat.weave?.depth ?? 0));
    expect(bat.flightMs).toBeLessThan(hawk.flightMs);
  });

  test("the bat zig-zags: each leg carries it well round whoever it circles before it turns back, nearer and further off by turns", () => {
    const bat = dive("bat");
    const m = monster("bat", { x: ORBIT_RADIUS, z: -2 }, "target", { aloftSince: START - 2000, nextMoveAt: START + 60_000 });
    const field = fieldWith("ruins1", m, { x: 0, z: -2 });
    const target = field.fighters.target;
    let last = Math.atan2(m.x - target.x, m.z - target.z);
    let way = 0;
    let leg = 0;
    const legs: number[] = [];
    const gaps: number[] = [];
    stepTo(field, START + 6000, () => {
      const angle = Math.atan2(m.x - target.x, m.z - target.z);
      const swept = Math.atan2(Math.sin(angle - last), Math.cos(angle - last));
      last = angle;
      if (swept !== 0) {
        if (way !== 0 && Math.sign(swept) !== way) {
          legs.push(Math.abs(leg));
          leg = 0;
        }
        way = Math.sign(swept);
        leg += swept;
      }
      gaps.push(Math.hypot(m.x - target.x, m.z - target.z));
    });
    // A whole leg is how far round it goes before turning back: the first may start part-way through. Each goes more
    // than 30 degrees round, where the first cut went 7 to 10 (a bob in and out, found by the plains-flyers check).
    const whole = legs.slice(1);
    expect(whole.length).toBeGreaterThanOrEqual(5);
    for (const swept of whole) expect(swept).toBeGreaterThan((30 * Math.PI) / 180);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(0.3);
    expect(Math.min(...gaps)).toBeGreaterThan(1.5);
    expect(Math.max(...gaps)).toBeLessThan(bat.triggerRange);
  });

  test("the bat darts back out once it takes off after a dive, faster than it chases; the hawk climbs away at its usual pace", () => {
    const flown = (kind: MonsterKind) => {
      const m = monster(kind, { x: 0.4, z: -2 }, "target", { aloftSince: null, lowUntil: START + 100, nextMoveAt: START + 60_000 });
      const field = fieldWith("ruins1", m, { x: 0, z: -2 });
      stepTo(field, START + 100 + TAKEOFF_MS + STEP_MS);
      let path = 0;
      let from = { x: m.x, z: m.z };
      stepTo(field, field.now + 500, () => {
        path += Math.hypot(m.x - from.x, m.z - from.z);
        from = { x: m.x, z: m.z };
      });
      return path / 0.5 / MONSTERS[kind].chaseSpeed;
    };
    expect(flown("bat")).toBeGreaterThan(1.5);
    expect(flown("hawk")).toBeLessThan(1.05);
  });
});

describe("flight paths in room steps", () => {
  test("a bat banks by at most 18 degrees per 50 ms step, including the turn onto its mark", () => {
    const m = monster("bat", { x: ORBIT_RADIUS, z: -2 }, "target", { heading: Math.PI - 0.01, aloftSince: START - 2000, nextMoveAt: START + 6000 });
    const field = fieldWith("ruins1", m, { x: 0, z: -2 });
    let last = { ...m };
    let peak = 0;
    stepTo(field, START + 6600, () => {
      const diff = m.heading - last.heading;
      peak = Math.max(peak, Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff))));
      expect(Math.hypot(m.x - last.x, m.z - last.z)).toBeLessThanOrEqual(MONSTERS.bat.chaseSpeed * STEP_MS / 1000 + 1e-9);
      last = { ...m };
    });
    expect(peak * 180 / Math.PI).toBeCloseTo(18, 6);
    expect(m.move?.kind).toBe("dive");
    const dx = field.fighters.target.x - m.x;
    const dz = field.fighters.target.z - m.z;
    expect(Math.cos(m.heading - Math.atan2(dx, dz))).toBeCloseTo(1, 6);
  });

  test("a vulture banks the opposite way, wider and more slowly than a hawk", () => {
    const vulture = dive("vulture");
    const { orbit, turn } = orbitNow(vulture, 7, START);
    expect(turn).toBe(-1);
    expect(orbit).toBeGreaterThan(ORBIT_RADIUS);
    const m = monster("vulture", { x: orbit, z: 0 }, "target", { aloftSince: START - 2000, nextMoveAt: START + 5000 });
    const field = fieldWith("desert2", m, { x: 0, z: 0 });
    stepTo(field, START + 500);
    expect(m.z).toBeGreaterThan(0.5);
    expect(Math.hypot(m.x - orbit, m.z)).toBeLessThan(MONSTERS.hawk.chaseSpeed * 0.5);
  });

  test.each(["hawk", "bat", "eagle", "vulture"] as const)("%s reaches its marked spot on the advertised tick with its own speed profile", (kind) => {
    const spec = dive(kind);
    const from = { x: 2, z: -2 };
    const to = { x: 0, z: -2 };
    const move = { kind: "dive" as const, at: START, from, to, chases: "target" };
    const m = monster(kind, from, "target", { move, aloftSince: START - 2000 });
    const field = fieldWith("ruins1", m, to);
    const launch = START + spec.windupMs;
    stepTo(field, launch);
    const distances: number[] = [];
    let x = m.x;
    stepTo(field, launch + spec.flightMs, () => {
      distances.push(x - m.x);
      x = m.x;
    });
    expect(m.x).toBeCloseTo(to.x);
    expect(m.z).toBeCloseTo(to.z);
    expect(m.lowUntil).toBe(field.now + (spec.lowMs ?? 0));
    const last = distances[distances.length - 1];
    if (kind === "hawk") expect(last).toBeCloseTo(distances[0]);
    if (kind === "eagle") expect(last).toBeGreaterThan(5 * distances[0]);
    if (kind === "vulture") expect(distances[0]).toBeGreaterThan(5 * last);
    if (kind === "bat") {
      expect(distances[2]).toBeGreaterThan(2 * Math.max(distances[0], last));
      expect(hawkHeight({ kind, move }, launch + 100)).toBeLessThan(0.25 * flyHigh(kind));
    }
  });

  test("the moth pulses at the same mean pace and dusts a wider patch than the blinking wisp", () => {
    const speeds = Array.from({ length: 52 }, (_, i) => gaitPace("lamp-moth", 7, START + i * STEP_MS));
    expect(Math.max(...speeds)).toBeGreaterThan(1.4);
    expect(Math.min(...speeds)).toBeLessThan(0.6);
    expect(speeds.reduce((sum, pace) => sum + pace, 0) / speeds.length).toBeCloseTo(1);
    expect(MONSTERS["lamp-moth"].move).toMatchObject({ kind: "throw", radius: 1.2, chillMs: 3000 });
    expect(MONSTERS["cave-wisp"]).toMatchObject({ blinks: { reach: 4 }, keepsAway: 3.5, move: { kind: "throw", radius: 1 } });
    expect(MONSTERS["cave-wisp"].move?.chillMs).toBeUndefined();
  });
});

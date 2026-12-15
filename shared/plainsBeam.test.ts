import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, isBossKind, lockOn, MONSTERS, newField, newFighter, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
import { BEAM } from "./plainsUltimates";

const T0 = 1_000_000;

/** A Mage at the origin with the Arcane Beam ready, facing +z. */
const mage = (level = 40) => {
  const field = newField("forest1", T0, 11);
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "mage", []));
  field.fighters.me.ult = 1;
  field.fighters.me.hp = 1_000_000;
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  return field;
};

/** Monsters chasing the Mage, up the beam's line, all set to make their move on it at once, and to blink just after the beam's first tick. */
const chasers = (field: Field, kind: MonsterKind, spots: { x: number; z: number }[], patch: Partial<Monster> = {}) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind, x: at.x, z: at.z, heading: Math.PI, moving: false, hp: 10_000_000, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, nextMoveAt: 0, nextBlinkAt: T0 + BEAM.everyMs + 100, ...patch }));
  return field.monsters;
};

const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

type Step = { from: number; to: number; held: boolean };

/**
 * Runs the beam in steps of `stepMs`, from its first tick on, noting each monster's distance from the Mage before and
 * after every step, and whether a tick of the beam held it for the whole step.
 */
const beamRun = (field: Field, ms: number = BEAM.lastsMs, stepMs = 50) => {
  askCast(field, "me", "arcanebeam", "cast", { x: 0, z: 1 });
  const steps = new Map<number, Step[]>();
  const events: FieldEvent[] = [];
  const me = field.fighters.me;
  const away = (m: Monster) => Math.hypot(m.x - me.x, m.z - me.z);
  for (let t = 0; t < ms; t += stepMs) {
    const ticking = events.some((e) => e.kind === "hit" && e.skill === "arcanebeam");
    const before = new Map(field.monsters.map((m) => [m.id, { from: away(m), held: field.now + stepMs < m.stunUntil }]));
    events.push(...advance(field, field.now + stepMs));
    if (!ticking) continue;
    for (const m of field.monsters) {
      const was = before.get(m.id);
      if (was) steps.set(m.id, [...(steps.get(m.id) ?? []), { ...was, to: away(m) }]);
    }
  }
  return { steps, events };
};

/** The most a monster the beam held came closer to the Mage over one step. */
const worstHeldStep = (steps: readonly Step[]) => Math.max(0, ...steps.filter((step) => step.held).map((step) => step.from - step.to));

// Ground monsters that walk, lunge, charge, burrow or blink at whoever they chase: none is a boss or steady.
const CHASERS: MonsterKind[] = ["slime", "snake", "bull", "wolf", "mountain-goat", "crystal-crab", "boulder-bug", "cave-wisp", "glow-worm", "sand-worm"];

describe("Arcane Beam holds and pushes back what it burns", () => {
  test("the kinds this checks are ground monsters, not bosses, and between them walk, lunge, charge, burrow and blink", () => {
    for (const kind of CHASERS) {
      expect(isBossKind(kind)).toBe(false);
      expect(MONSTERS[kind].steady).not.toBe(true);
    }
    const kinds = new Set(CHASERS.flatMap((kind) => [MONSTERS[kind].move?.kind, MONSTERS[kind].blinks ? "blink" : undefined]));
    for (const kind of ["lunge", "charge", "burrow", "throw", "blink"]) expect(kinds.has(kind)).toBe(true);
  });

  for (const kind of CHASERS) {
    test(`a ${kind} held in the beam, at its middle and its edge, never comes closer, and ends further off`, () => {
      const field = mage();
      // Middle of the beam near and far, and at its side edge.
      const [near, far, edge] = chasers(field, kind, [{ x: 0, z: 1.6 }, { x: 0, z: 3.2 }, { x: BEAM.halfWidth * 0.9, z: 2.4 }]);
      const { steps, events } = beamRun(field);
      for (const m of [near, far, edge]) {
        const run = steps.get(m.id) ?? [];
        // Held most of the beam: those pushed out past its end walk back in and are held again.
        expect(run.filter((step) => step.held).length).toBeGreaterThan(run.length / 2);
        expect({ kind, monster: m.id, closer: worstHeldStep(run) }).toEqual({ kind, monster: m.id, closer: 0 });
        expect(run.at(-1)?.to ?? 0).toBeGreaterThan(run[0].from);
      }
      // Nothing in the beam got a move off at the Mage, nor blinked.
      expect(ofKind(events, "landed").filter((e) => [near.id, far.id, edge.id].includes(e.monster))).toEqual([]);
    });
  }

  test("each tick pushes along the beam, away from the Mage", () => {
    const field = mage();
    // Locked on one straight ahead, so the beam runs up +z; the other stands at its side, near the Mage.
    const [, side] = chasers(field, "slime", [{ x: 0, z: 3 }, { x: 0.4, z: 1.2 }], { chasing: null, restUntil: Infinity });
    lockOn(field, "me", 100);
    const { events } = beamRun(field, 1000);
    expect(field.fighters.me.heading).toBeCloseTo(0, 6);
    const hits = ofKind(events, "hit").filter((hit) => hit.skill === "arcanebeam" && hit.monster === side.id);
    expect(hits.length).toBeGreaterThanOrEqual(3);
    // Straight up the beam, not out to the side (from the Mage to it would push it mostly sideways).
    expect(side.z).toBeGreaterThan(1.3);
    expect(side.x).toBeCloseTo(0.4, 6);
  });

  test("a stronger push someone else gave it isn't cut short by a tick of the beam", () => {
    const field = mage();
    const [shoved] = chasers(field, "slime", [{ x: 0, z: 2 }], { chasing: null, restUntil: Infinity });
    askCast(field, "me", "arcanebeam", "cast", { x: 0, z: 1 });
    advance(field, field.now + 200);
    shoved.push = { x: 0, z: 1, speed: 5, left: 1, wait: 0 };
    advance(field, field.now + 100);
    expect(shoved.push?.left ?? 0).toBeCloseTo(0.5, 6);
  });

  test("a steady boss stands its ground in the beam, as it does for every hit", () => {
    const field = mage();
    const [boss] = chasers(field, "giant-monkey", [{ x: 0, z: 3 }], { chasing: null, restUntil: Infinity });
    beamRun(field, 1000);
    expect(boss.z).toBeCloseTo(3, 6);
  });

  test("the hold lasts from one tick to the next, and no longer than a short stun after the beam", () => {
    expect(BEAM.stunMs).toBeGreaterThan(BEAM.everyMs);
    expect(BEAM.stunMs).toBeLessThan(2 * BEAM.everyMs);
    expect(BEAM.knockback).toBeGreaterThan(0);
  });
});

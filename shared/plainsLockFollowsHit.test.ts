import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, hitAtMs, lockOn, newField, newFighter, setAutoLock, type Field, type FieldEvent, type Monster } from "./plains";
import type { Job, LearnedJobSkills } from "./plainsJobs";

const T0 = 1_000_000;

const classed = (job: Job, jobSkills: LearnedJobSkills = []) => {
  const field = newField("forest1", T0, 11);
  addFighter(field, newFighter("me", { level: 15, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], job, jobSkills));
  field.fighters.me.heading = 0;
  return field;
};

const slimes = (field: Field, spots: { x: number; z: number }[]): Monster[] => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind: "slime", x: at.x, z: at.z, heading: 0, moving: false, hp: 2000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  return field.monsters;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const hitIds = (events: FieldEvent[]) => events.flatMap((e) => (e.kind === "hit" ? [e.monster] : []));

const swingOnce = (field: Field, job: Job) => {
  field.fighters.me.input.attack = true;
  const events = run(field, hitAtMs(job) + 100);
  field.fighters.me.input.attack = false;
  return events;
};

describe("the lock follows your hits", () => {
  test("a swing that hits a near monster moves the lock off a far one, unless auto-lock is off", () => {
    const field = classed("rogue");
    const [far, near] = slimes(field, [{ x: 0, z: 6 }, { x: 0, z: 1 }]);
    lockOn(field, "me", far.id);
    expect(hitIds(swingOnce(field, "rogue"))).toEqual([near.id]);
    expect(field.fighters.me.lockedOn).toBe(near.id);

    const off = classed("rogue");
    const [offFar, offNear] = slimes(off, [{ x: 0, z: 6 }, { x: 0, z: 1 }]);
    setAutoLock(off, "me", false);
    lockOn(off, "me", offFar.id);
    expect(hitIds(swingOnce(off, "rogue"))).toEqual([offNear.id]);
    expect(off.fighters.me.lockedOn).toBe(offFar.id);
  });

  test("a swing that hits several keeps a lock among them, and otherwise locks the nearest one hit", () => {
    const keeps = classed("warrior");
    const [, locked] = slimes(keeps, [{ x: 0.3, z: 1 }, { x: -0.3, z: 1.8 }]);
    lockOn(keeps, "me", locked.id);
    expect(new Set(hitIds(swingOnce(keeps, "warrior")))).toEqual(new Set([100, 101]));
    expect(keeps.fighters.me.lockedOn).toBe(locked.id);

    const moves = classed("warrior");
    const [far, further, nearest] = slimes(moves, [{ x: 0, z: 6 }, { x: -0.3, z: 1.8 }, { x: 0.3, z: 1 }]);
    lockOn(moves, "me", far.id);
    expect(new Set(hitIds(swingOnce(moves, "warrior")))).toEqual(new Set([further.id, nearest.id]));
    expect(moves.fighters.me.lockedOn).toBe(nearest.id);

    const killed = classed("warrior");
    const [dying, survivor] = slimes(killed, [{ x: 0.3, z: 1 }, { x: -0.3, z: 1.8 }]);
    dying.hp = 1;
    lockOn(killed, "me", dying.id);
    const events = swingOnce(killed, "warrior");
    expect(events.some((e) => e.kind === "kill" && e.monster === dying.id)).toBe(true);
    expect(hitIds(events)).toContain(survivor.id);
    expect(killed.fighters.me.lockedOn).toBe(survivor.id);
  });

  test("a hit that kills everything it touched keeps a lock on a living monster, and clears a dead one", () => {
    const keeps = classed("rogue");
    const [far, near] = slimes(keeps, [{ x: 0, z: 6 }, { x: 0, z: 1 }]);
    near.hp = 1;
    lockOn(keeps, "me", far.id);
    const events = swingOnce(keeps, "rogue");
    expect(events.some((e) => e.kind === "kill" && e.monster === near.id)).toBe(true);
    expect(keeps.fighters.me.lockedOn).toBe(far.id);

    const clears = classed("warrior");
    const [locked, other] = slimes(clears, [{ x: 0.3, z: 1 }, { x: -0.3, z: 1.8 }]);
    locked.hp = 1;
    other.hp = 1;
    lockOn(clears, "me", locked.id);
    expect(swingOnce(clears, "warrior").filter((e) => e.kind === "kill")).toHaveLength(2);
    expect(clears.fighters.me.lockedOn).toBeNull();
  });

  test("Arrow Rain ticks on another monster leave the lock where it is", () => {
    const field = classed("archer", [{ id: "arrowrain", level: 1 }]);
    const [locked, under] = slimes(field, [{ x: -4, z: 0 }, { x: 0, z: 5.5 }]);
    lockOn(field, "me", locked.id);
    askCast(field, "me", "arrowrain", "charge", null);
    run(field, 400);
    askCast(field, "me", "arrowrain", "release", { x: 0, z: 1 }, true);
    const hits = hitIds(run(field, 4000));
    expect(hits.length).toBeGreaterThan(1);
    expect(new Set(hits)).toEqual(new Set([under.id]));
    expect(field.fighters.me.lockedOn).toBe(locked.id);
  });
});

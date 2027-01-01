import "../test/openForest";
// The Warrior's Charge (Daniel, 11 Dec 2026: "make it so the warrior becomes
// invincible and the enemies are stunned and the charge itself is longer, so
// bad i always get recoil"): nothing hurts or knocks the Warrior back from the
// press until a moment after the rush stops, every monster it hits is stunned
// (a boss for half as long), and it runs about twice as far.
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, newField, newFighter, STEP_MS, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
import { CHARGE_BOSS_DAZE, chargeDazeMsOf, jobDistance, jobSkillNumbers, jobSkillRow, RUSH_GRACE_MS, type LearnedJobSkills } from "./plainsJobs";

const T0 = 1_000_000;
const RUSH_MS = 500;

const warrior = (learned: LearnedJobSkills = [{ id: "rush", level: 1 }]) => {
  const field = newField("forest1", T0, 11);
  addFighter(field, newFighter("me", { level: 20, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "warrior", learned));
  return field;
};

const monsters = (field: Field, spots: { x: number; z: number }[], kind: MonsterKind = "slime", patch: Partial<Monster> = {}) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: 5000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, ...patch }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field.monsters;
};

/** A slime that has never been hit, standing right against the Warrior: it bumps them unless they can't be touched. */
const bumper = (field: Field, id: number): Monster => {
  const me = field.fighters.me;
  const m: Monster = { id, kind: "slime", x: me.x + 0.2, z: me.z + 0.2, heading: 0, moving: false, hp: 5000, chasing: "me", farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: Infinity, push: null, bornAt: -Infinity };
  field.monsters.push(m);
  return m;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);
/** Facing +z (heading 0), a press with the stick at rest. */
const press = (field: Field) => askCast(field, "me", "rush", "cast", null);

describe("Charge's numbers", () => {
  test("about twice as far (2.5 units, was 1.2) and faster (5 units a second, was 3), so the Warrior is busy only 100 ms longer", () => {
    const row = jobSkillRow("rush");
    expect(jobDistance("rush", 1)).toBe(2.5);
    expect(jobDistance("rush", 5)).toBe(2.5);
    expect(row.moveMs).toBe(500);
    expect(row.lastsMs).toBe(500);
    expect(jobDistance("rush", 1) / ((row.moveMs ?? 0) / 1000)).toBeGreaterThan(1.2 / 0.4);
  });

  test("stuns 1.56 s at rank 1 (old rank 2, from Daniel's 1.5 s), to 2 s at rank 5; a boss half that", () => {
    expect(jobSkillRow("rush").dazeMs?.[0]).toBe(1500);
    expect([1, 2, 3, 4, 5].map(chargeDazeMsOf)).toEqual([1556, 1667, 1778, 1889, 2000]);
    expect(CHARGE_BOSS_DAZE).toBe(0.5);
    expect(jobSkillNumbers("rush", 1)).toBe("160% damage, stunned 1.56 s, 11.3 s cooldown");
    expect(jobSkillNumbers("rush", 5)).toBe("264% damage, stunned 2 s, 7.4 s cooldown");
    expect(jobSkillRow("rush").blurb).toMatch(/unhurt/);
    expect(jobSkillRow("rush").blurb).toMatch(/stunning them/);
  });
});

describe("Charge in a map", () => {
  test("with nothing in the way it runs its whole 2.5 units", () => {
    const field = warrior();
    monsters(field, []);
    press(field);
    run(field, STEP_MS);
    run(field, 900);
    expect(field.fighters.me.z).toBeCloseTo(2.5, 5);
  });

  test("it reaches a monster 2 units off, which the old 1.2-unit charge fell short of", () => {
    const field = warrior();
    const [far] = monsters(field, [{ x: 0, z: 2 }]);
    press(field);
    const events = run(field, STEP_MS);
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "rush", target: far.id }]);
    expect(ofKind(events, "hit").map((hit) => hit.monster)).toEqual([far.id]);
  });

  test("every monster it hits, the first and those beside it, is stunned 1.56 s at rank 1, and stunned ones don't bump", () => {
    const field = warrior();
    const [first, beside, away] = monsters(field, [{ x: 0, z: 2 }, { x: 0.8, z: 1.8 }, { x: -4, z: 0 }], "slime", { chasing: "me", restUntil: 0 });
    press(field);
    const events = run(field, STEP_MS);
    const cast = ofKind(events, "cast");
    expect(ofKind(events, "hit").map((hit) => hit.monster).sort()).toEqual([first.id, beside.id]);
    expect(first.dazedUntil).toBe(cast[0].at + 1556);
    expect(beside.dazedUntil).toBe(cast[0].at + 1556);
    expect(away.dazedUntil).toBeUndefined();
    // Past the grace, stand right against the stunned one: it doesn't move or bump.
    run(field, RUSH_MS + RUSH_GRACE_MS);
    const me = field.fighters.me;
    Object.assign(first, { x: me.x, z: me.z + 0.3, push: null });
    const at = { x: first.x, z: first.z };
    expect(ofKind(run(field, 300), "hurt")).toEqual([]);
    expect(first).toMatchObject(at);
    run(field, 600);
    expect(first.dazedUntil).toBeUndefined();
  });

  test("rank 5 stuns 2 s", () => {
    const field = warrior([{ id: "rush", level: 5 }]);
    const [first] = monsters(field, [{ x: 0, z: 1.5 }]);
    press(field);
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(first.dazedUntil).toBe(cast[0].at + 2000);
  });

  test("a boss is stunned for half as long", () => {
    const field = warrior();
    const [boss] = monsters(field, [{ x: 0, z: 1.5 }], "giant-snail", { nextStompAt: Infinity });
    press(field);
    const events = run(field, STEP_MS);
    expect(ofKind(events, "hit")).toMatchObject([{ monster: boss.id, skill: "rush" }]);
    expect(boss.dazedUntil).toBe(ofKind(events, "cast")[0].at + 778);
  });
});

describe("Charge can't be hurt (the recoil Daniel kept getting)", () => {
  test("a monster bumping the Warrior from the press until the grace after the rush neither hurts nor knocks them back", () => {
    const field = warrior();
    monsters(field, []);
    const hp = field.fighters.me.hp;
    press(field);
    const at = ofKind(run(field, STEP_MS), "cast")[0].at;
    const seen: FieldEvent[] = [];
    let id = 200;
    // A fresh, unstunned slime against the Warrior every step of the way, the grace too.
    while (field.now + STEP_MS < at + RUSH_MS + RUSH_GRACE_MS) {
      bumper(field, id++);
      seen.push(...run(field, STEP_MS));
    }
    expect(ofKind(seen, "hurt")).toEqual([]);
    expect(field.fighters.me.hp).toBe(hp);
    expect(field.fighters.me.z).toBeCloseTo(2.5, 5);
  });

  test("once the grace is over, a bump hurts again", () => {
    const field = warrior();
    monsters(field, []);
    press(field);
    const at = ofKind(run(field, STEP_MS), "cast")[0].at;
    run(field, at + RUSH_MS + RUSH_GRACE_MS - field.now);
    bumper(field, 300);
    expect(ofKind(run(field, STEP_MS * 2), "hurt")).toHaveLength(1);
  });

  test("charging into a pack, the monsters it doesn't hit can't hurt the Warrior either", () => {
    const field = warrior();
    // The first in the way, and a ring of others round where the Warrior stops but out of the hit's reach.
    monsters(field, [{ x: 0, z: 2 }, { x: 1.4, z: 1.6 }, { x: -1.4, z: 1.6 }, { x: 0, z: 0.2 }], "slime", { chasing: "me", restUntil: 0 });
    const hp = field.fighters.me.hp;
    press(field);
    const events = [...run(field, STEP_MS), ...run(field, RUSH_MS + RUSH_GRACE_MS - 2 * STEP_MS)];
    expect(ofKind(events, "hurt")).toEqual([]);
    expect(field.fighters.me.hp).toBe(hp);
  });
});

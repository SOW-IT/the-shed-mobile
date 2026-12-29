import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, maxHp, newField, newFighter, type Field, type FieldEvent } from "./plains";
import { castAs, JOB_SKILL_MAX, JOB_SKILL_TABLE, jobSkillNumbers, jobSkillRow, stealCapOf, stealOf, type JobSkillId, type LearnedJobSkills } from "./plainsJobs";
import { MASTERIES } from "./plainsMasteries";

const T0 = 1_000_000;
const FLURRY: LearnedJobSkills = ["twinstab", "triplestab", "flurry"].map((id) => ({ id, level: JOB_SKILL_MAX }));
const RAZOR: LearnedJobSkills = [...FLURRY, ...["fanofknives", "bladestorm", "cyclone"].map((id) => ({ id, level: JOB_SKILL_MAX })), { id: "razorwind", level: JOB_SKILL_MAX }];

const rogue = (learned: LearnedJobSkills, level = 75, hp = 5_000_000) => {
  const field = newField("plains1", T0, 11);
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "rogue", learned));
  field.fighters.me.safe = { from: 0, until: Infinity };
  field.monsters = [{ id: 100, kind: "slime", x: 0, z: 2, heading: 0, moving: false, hp, top: Math.max(hp, 10), chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: Infinity, push: null, bornAt: -Infinity }];
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const heals = (events: FieldEvent[]) => events.flatMap((e) => (e.kind === "heal" && e.fighter === "me" ? [e] : []));
const lunge = (field: Field) => {
  askCast(field, "me", "twinstab", "charge", null);
  const charged = run(field, 350);
  askCast(field, "me", "twinstab", "release", null, false, 350);
  return [...charged, ...run(field, 1200)];
};

describe("the Rogue's stab line heals", () => {
  test("Twin Stab, Triple Stab and Flurry heal 8%, 10% and 12% of what they deal, up to 3%, 3.5% and 4% of max HP a use, and nothing else of the Rogue's does", () => {
    expect([stealOf("twinstab"), stealOf("triplestab"), stealOf("flurry")]).toEqual([0.08, 0.1, 0.12]);
    expect([stealCapOf("twinstab"), stealCapOf("triplestab"), stealCapOf("flurry")]).toEqual([0.03, 0.035, 0.04]);
    const others = (Object.keys(JOB_SKILL_TABLE) as JobSkillId[]).filter((id) => !["twinstab", "triplestab", "flurry"].includes(id));
    for (const id of others) expect([stealOf(id), stealCapOf(id)], id).toEqual([0, 0]);
    expect([stealOf(undefined), stealCapOf(undefined)]).toEqual([0, 0]);
    expect(stealOf("pierce")).toBe(0);
  });

  test("each says so: its blurb, and its line on the Moves card", () => {
    for (const id of ["twinstab", "triplestab", "flurry"] as const) expect(jobSkillRow(id).blurb).toContain("The stabs heal you for a share of the damage they deal.");
    expect(jobSkillNumbers("twinstab", 1)).toMatch(/^2 x \d+% damage, heals you 8% of it, up to 3% of your max HP a use, [\d.]+ s cooldown$/);
    expect(jobSkillNumbers("triplestab", 1)).toMatch(/heals you 10% of it, up to 3\.5% of your max HP a use, /);
    expect(jobSkillNumbers("flurry", 5)).toMatch(/^5 x \d+% damage, heals you 12% of it, up to 4% of your max HP a use, [\d.]+ s cooldown$/);
    expect(jobSkillNumbers("backstab", 5)).not.toContain("heals");
  });

  test("a Flurry heals as it lands, up to its cap of the Rogue's max HP a use, each heal shown as any heal is", () => {
    const field = rogue(FLURRY);
    field.fighters.me.hp = 1;
    expect(castAs(field.fighters.me, "twinstab")).toBe("flurry");
    const events = lunge(field);
    const healed = heals(events);
    const top = maxHp(75, "rogue");
    expect(events.filter((e) => e.kind === "hit" && e.skill === "flurry").length).toBeGreaterThan(1);
    expect(healed.length).toBeGreaterThan(0);
    expect(healed.every((e) => e.by === "me" && e.rest === undefined)).toBe(true);
    expect(healed.reduce((sum, e) => sum + e.healed, 0)).toBe(Math.round(top * stealCapOf("flurry")));
    expect(field.fighters.me.hp).toBe(1 + Math.round(top * stealCapOf("flurry")));
  });

  test("the next use has a cap of its own", () => {
    const field = rogue(FLURRY);
    field.fighters.me.hp = 1;
    const first = heals(lunge(field));
    field.fighters.me.readyAt = {};
    run(field, 1000);
    const second = heals(lunge(field));
    const cap = Math.round(maxHp(75, "rogue") * stealCapOf("flurry"));
    expect(first.reduce((sum, e) => sum + e.healed, 0)).toBe(cap);
    expect(second.reduce((sum, e) => sum + e.healed, 0)).toBe(cap);
  });

  test("a small hit heals its share of what it took off, not of the hit", () => {
    const field = rogue([{ id: "twinstab", level: 1 }], 20, 30);
    field.fighters.me.hp = 1;
    const healed = heals(lunge(field));
    expect(healed.map((e) => e.healed)).toEqual([Math.round(30 * 0.08)]);
  });

  test("never past the Rogue's max HP, and nothing at all at full health", () => {
    const top = maxHp(75, "rogue");
    const near = rogue(FLURRY);
    near.fighters.me.hp = top - 3;
    expect(heals(lunge(near)).reduce((sum, e) => sum + e.healed, 0)).toBe(3);
    expect(near.fighters.me.hp).toBe(top);
    const full = rogue(FLURRY);
    expect(heals(lunge(full))).toEqual([]);
  });

  test("Backstab's line doesn't heal", () => {
    const field = rogue(["twinstab", "backstab"].map((id) => ({ id, level: JOB_SKILL_MAX })));
    field.fighters.me.hp = 1;
    const events = lunge(field);
    expect(events.some((e) => e.kind === "hit" && e.skill === "backstab")).toBe(true);
    expect(heals(events)).toEqual([]);
  });

  test("Razor Wind's heal and the stab line's never add up in one use: no stab lands while Cyclone spins", () => {
    expect(MASTERIES.razorwind.perks).toHaveProperty("leech");
    const field = rogue(RAZOR);
    field.fighters.me.hp = 1;
    askCast(field, "me", "fanofknives", "cast", null);
    const spin = run(field, 300);
    askCast(field, "me", "twinstab", "charge", null);
    askCast(field, "me", "twinstab", "release", null, false, 350);
    spin.push(...run(field, 1500));
    expect(heals(spin).length).toBeGreaterThan(0);
    expect(heals(spin).every((e) => e.healed === Math.round(maxHp(75, "rogue") * 0.02))).toBe(true);
    expect(spin.some((e) => e.kind === "hit" && e.skill === "cyclone")).toBe(true);
    expect(spin.some((e) => e.kind === "hit" && e.skill === "flurry")).toBe(false);
    field.fighters.me.readyAt = {};
    const stabbed = heals(lunge(field));
    expect(stabbed.reduce((sum, e) => sum + e.healed, 0)).toBe(Math.round(maxHp(75, "rogue") * stealCapOf("flurry")));
  });

  test("a shadow's copy of a stab heals no one", () => {
    const stab = (shadows: boolean) => {
      const field = rogue([{ id: "twinstab", level: 1 }, ...(shadows ? ["shadowclone", "twinfang", "shadowdance"].map((id) => ({ id, level: JOB_SKILL_MAX })) : [])], 10);
      field.fighters.me.hp = 1;
      if (shadows) {
        askCast(field, "me", "shadowclone", "cast", null);
        run(field, 5000);
        field.fighters.me.readyAt = {};
      }
      return lunge(field);
    };
    const shadowed = stab(true);
    const alone = stab(false);
    const cap = Math.round(maxHp(10, "rogue") * stealCapOf("twinstab"));
    const copies = shadowed.flatMap((e) => (e.kind === "hit" && e.skill === "shadowdance" ? [e.damage] : []));
    expect(copies.length).toBeGreaterThan(0);
    expect(Math.round(Math.max(...copies) * stealOf("twinstab"))).toBeGreaterThan(0);
    expect(heals(alone)[0].healed).toBeLessThan(cap);
    expect(heals(shadowed).map((e) => e.healed)).toEqual(heals(alone).map((e) => e.healed));
    const mine = shadowed.filter((e) => (e.kind === "hit" && e.by === "me") || (e.kind === "heal" && e.fighter === "me"));
    const healedAfter = mine.flatMap((e, n) => (e.kind === "heal" ? [mine[n - 1]] : []));
    expect(healedAfter.length).toBeGreaterThan(0);
    for (const before of healedAfter) expect(before.kind === "hit" ? before.skill : before.kind).toBe("twinstab");
  });
});

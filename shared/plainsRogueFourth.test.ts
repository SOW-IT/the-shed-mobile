// The Rogue's fourth skill (docs/plains/plans/skills-layer3.md, section 4; PR 9 of the skills rework): Shadow Clone,
// from Lv. 20, with Twin Fang and Split Shade under it and Shadow Dance and Shadow Army under those. The room's
// messages to older phones are in plainsRoom.test.ts ("the twelfth round").
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, newField, newFighter, setJob, type Field, type FieldEvent, type MonsterKind } from "./plains";
import { canRaiseJobSkill, cloneOf, cloneShare, critMultiplierOf, jobCooldownOf, jobSkillNumbers, jobSkillRow, JOB_SKILL_MAX, knownBefore, opensAtOf, skillLineDps, topThreeDps, unknownTo, upgradesOf, type JobSkillId, type LearnedJobSkills } from "./plainsJobs";

const T0 = 1_000_000;
const THREE: LearnedJobSkills = [{ id: "twinstab", level: 5 }, { id: "dodge", level: 5 }, { id: "fanofknives", level: 5 }];
const FAMILY = ["shadowclone", "twinfang", "splitshade", "shadowdance", "shadowarmy"] as const;
type Shadow = (typeof FAMILY)[number];

const rogue = (learned: LearnedJobSkills, level = 45, seed = 12) => {
  const field = newField("plains1", T0, seed);
  // The Plains 1 keeps open ground round (0, 0).
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "rogue", learned));
  return field;
};
const monsters = (field: Field, spots: { x: number; z: number; kind?: MonsterKind }[]) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind: at.kind ?? "slime", x: at.x, z: at.z, heading: 0, moving: false, hp: 500_000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field.monsters;
};
const run = (field: Field, ms: number) => advance(field, field.now + ms);
type Hit = Extract<FieldEvent, { kind: "hit" }>;
const hitsOf = (events: FieldEvent[]) => events.filter((e): e is Hit => e.kind === "hit");
const withShadow = (id: Shadow, level = 1): LearnedJobSkills => {
  const path: Shadow[] = id === "shadowclone" ? [] : id === "twinfang" || id === "splitshade" ? [id] : [id === "shadowdance" ? "twinfang" : "splitshade", id];
  return [...THREE, { id: "shadowclone", level: id === "shadowclone" ? level : JOB_SKILL_MAX }, ...path.map((p) => ({ id: p, level: p === id ? level : JOB_SKILL_MAX }))];
};
/** Calls the shadows, then stabs `monster` (locked on) with basic attacks for `ms`; returns those events. */
const callAndStab = (field: Field, skill: Shadow, monster: number, ms: number) => {
  askCast(field, "me", skill, "cast", null);
  run(field, 400);
  field.fighters.me.lockedOn = monster;
  field.fighters.me.input.attack = true;
  const events = run(field, ms);
  field.fighters.me.input.attack = false;
  return events;
};
/** Each of the Rogue's own hits, with the copies of it that follow in the same step. */
const pairs = (events: FieldEvent[], skill: Shadow) => {
  const all = hitsOf(events);
  return all.filter((e) => e.skill !== skill && e.by === "me").map((own) => ({ own, copies: all.filter((c) => c.skill === skill && c.at === own.at && c.monster === own.monster) }));
};

describe("the Rogue's fourth skill in the tree", () => {
  test("Shadow Clone is a fourth class skill from Lv. 20, with a pair under it and one under each of those, in the twelfth round", () => {
    expect(jobSkillRow("shadowclone").set).toBe(12);
    for (const id of FAMILY) expect(opensAtOf(id), id).toBe(20);
    expect(upgradesOf("shadowclone")).toEqual(["twinfang", "splitshade"]);
    expect(upgradesOf("twinfang")).toEqual(["shadowdance"]);
    expect(upgradesOf("splitshade")).toEqual(["shadowarmy"]);
    const some: LearnedJobSkills = [{ id: "twinstab", level: 5 }, { id: "dodge", level: 3 }, { id: "fanofknives", level: 3 }];
    expect(canRaiseJobSkill(19, "rogue", some, "shadowclone")).toBe(false);
    expect(canRaiseJobSkill(20, "rogue", some, "shadowclone")).toBe(true);
    for (const id of FAMILY) expect(jobSkillNumbers(id, 1), id).toMatch(/^For \d s, .*cooldown/);
  });

  test("older phones are told nothing of it: it has no skill above it to go by", () => {
    for (const id of FAMILY) {
      expect(unknownTo(id, 11), id).toBe(true);
      expect(unknownTo(id, 12), id).toBe(false);
    }
    expect(knownBefore("shadowclone", 1)).toBe("shadowclone");
  });

  test("the plan's numbers: 6 s rising from 10% to 15% (23% at rank 5), Twin Fang 7 s, Split Shade two shadows, Shadow Dance 8 s with crits, Shadow Army three", () => {
    expect([cloneOf(1).ms, cloneOf(1).clones, cloneOf(1).from, cloneOf(1).to, cloneOf(5).to]).toEqual([6000, 1, 0.1, 0.15, 0.253]);
    expect(FAMILY.map((id) => [cloneOf(1, id).ms, cloneOf(1, id).clones, cloneOf(1, id).onTarget, cloneOf(1, id).crits])).toEqual([
      [6000, 1, false, false],
      [7000, 1, true, false],
      [7000, 2, false, false],
      [8000, 1, true, true],
      [8000, 3, false, false],
    ]);
    // Halfway through its stay, halfway between its start's share and its end's; never past either.
    expect(cloneShare(cloneOf(1), 3000)).toBeCloseTo(0.125, 9);
    expect([cloneShare(cloneOf(1), -50), cloneShare(cloneOf(1), 9000)]).toEqual([0.1, 0.15]);
    // The plan's 20 s (18 at the top); its upgrades carry the top rank's 10% off.
    expect([jobCooldownOf("shadowclone", 1), jobCooldownOf("shadowclone", 5)]).toEqual([20_000, 18_000]);
    expect(FAMILY.slice(1).map((id) => jobCooldownOf(id, 1))).toEqual([18_000, 18_000, 18_000, 18_000]);
  });

  test("each layer beats the one above it at rank 1, the upgrades Shadow Clone at rank 5, the layer 3s their upgrade at rank 5", () => {
    const dps = (id: JobSkillId, rank: number) => skillLineDps("rogue", id, rank).dps;
    for (const [low, high] of [["shadowclone", "twinfang"], ["shadowclone", "splitshade"], ["twinfang", "shadowdance"], ["splitshade", "shadowarmy"]] as const) expect(dps(high, 1), `${high} over ${low}`).toBeGreaterThan(dps(low, 5));
  });

  test("the model counts the shadows' copies of all the Rogue's damage on the one monster, at their average share, crits as plain hits but Shadow Dance's", () => {
    const all = topThreeDps("rogue");
    for (const id of FAMILY) {
      const clone = cloneOf(5, id);
      const line = skillLineDps("rogue", id, 5).dps;
      const ratio = (line * jobCooldownOf(id, 5)) / (clone.clones * ((clone.from + clone.to) / 2) * clone.ms * all);
      // Shadow Dance copies the whole of it; the rest what it would be without crits.
      if (clone.crits) expect(ratio, id).toBeCloseTo(1, 9);
      else expect(ratio, id).toBeLessThan(1);
    }
  });
});

describe("the shadows", () => {
  test("copy each hit the Rogue lands, on the same monster, at a share that rises across their stay, then leave", () => {
    const field = rogue(withShadow("shadowclone"));
    monsters(field, [{ x: 0, z: 1.2 }]);
    const events = callAndStab(field, "shadowclone", 100, 7000);
    const copied = pairs(events, "shadowclone").filter((p) => p.copies.length > 0);
    expect(copied.length).toBeGreaterThanOrEqual(4);
    for (const { own, copies } of copied) {
      expect(copies).toHaveLength(1);
      expect(copies[0].monster).toBe(own.monster);
    }
    // Later copies take a bigger share of the hit they copy than earlier ones.
    const share = (p: (typeof copied)[number]) => p.copies[0].damage / (p.own.crit ? p.own.damage / critMultiplierOf("rogue") : p.own.damage);
    expect(share(copied[copied.length - 1])).toBeGreaterThan(share(copied[0]));
    expect(share(copied[0])).toBeGreaterThanOrEqual(0.09);
    expect(share(copied[copied.length - 1])).toBeLessThanOrEqual(0.16);
    expect(field.fighters.me.shadows === null || field.now >= (field.fighters.me.shadows?.until ?? 0)).toBe(true);
    // Gone, the Rogue's hits are theirs alone.
    const after = callAndStabWithout(field, 2000);
    expect(hitsOf(after).filter((e) => e.skill === "shadowclone")).toHaveLength(0);
  });

  test("a copy neither pushes nor stuns its monster, and isn't copied again", () => {
    const field = rogue(withShadow("shadowarmy"));
    const [slime] = monsters(field, [{ x: 0, z: 1.2 }]);
    askCast(field, "me", "shadowarmy", "cast", null);
    run(field, 400);
    field.fighters.me.lockedOn = slime.id;
    // One hit of the Rogue's to copy, as `strike` queues it: a copy of it per shadow, three, and no more.
    Object.assign(slime, { stunUntil: 0, push: null });
    field.copies = [{ by: "me", monster: slime, struck: 1000, crit: false }];
    const copies = hitsOf(run(field, 50)).filter((e) => e.skill === "shadowarmy");
    expect(copies).toHaveLength(3);
    expect([slime.stunUntil, slime.push]).toEqual([0, null]);
    expect(field.copies ?? []).toHaveLength(0);
  });

  test("Twin Fang copies only hits on the Rogue's target; Split Shade every hit, two copies each", () => {
    const fang = rogue(withShadow("twinfang"));
    monsters(fang, [{ x: 0, z: 1.2 }, { x: 0.8, z: 1.2 }]);
    askCast(fang, "me", "twinfang", "cast", null);
    run(fang, 400);
    fang.fighters.me.lockedOn = 100;
    // Fan of Knives hits both: only the copy on the locked one.
    askCast(fang, "me", "fanofknives", "cast", null);
    const fan = run(fang, 600);
    expect(new Set(hitsOf(fan).filter((e) => e.skill === "fanofknives").map((e) => e.monster))).toEqual(new Set([100, 101]));
    expect(hitsOf(fan).filter((e) => e.skill === "twinfang").map((e) => e.monster)).toEqual([100]);

    const shade = rogue(withShadow("splitshade"));
    monsters(shade, [{ x: 0, z: 1.2 }, { x: 0.8, z: 1.2 }]);
    askCast(shade, "me", "splitshade", "cast", null);
    run(shade, 400);
    shade.fighters.me.lockedOn = 100;
    askCast(shade, "me", "fanofknives", "cast", null);
    const both = hitsOf(run(shade, 600)).filter((e) => e.skill === "splitshade");
    expect(both.map((e) => e.monster).sort()).toEqual([100, 100, 101, 101]);
  });

  test("Shadow Dance copies a critical hit as one; Twin Fang as the hit it would have been", () => {
    for (const id of ["shadowdance", "twinfang"] as const) {
      const field = rogue(withShadow(id));
      const [slime] = monsters(field, [{ x: 0, z: 1.2 }]);
      askCast(field, "me", id, "cast", null);
      run(field, 400);
      field.fighters.me.lockedOn = slime.id;
      const out = field.fighters.me.shadows;
      field.copies = [{ by: "me", monster: slime, struck: 1000, crit: true }];
      const [copy] = hitsOf(run(field, 50)).filter((e) => e.skill === id);
      const share = cloneShare(cloneOf(1, id), field.now - (out?.at ?? 0));
      if (id === "shadowdance") expect([copy.crit, copy.damage]).toEqual([true, Math.round(1000 * share)]);
      else expect([copy.crit, copy.damage]).toEqual([undefined, Math.round((1000 / critMultiplierOf("rogue")) * share)]);
    }
  });

  test("stay their time while the Rogue is away; leave when they die or stop being a Rogue", () => {
    const away = rogue(withShadow("shadowclone"));
    monsters(away, [{ x: 0, z: 1.2 }]);
    askCast(away, "me", "shadowclone", "cast", null);
    run(away, 400);
    away.fighters.me.away = true;
    run(away, 2000);
    expect(away.fighters.me.shadows).not.toBeNull();

    const changed = rogue(withShadow("shadowclone"));
    monsters(changed, [{ x: 0, z: 1.2 }]);
    askCast(changed, "me", "shadowclone", "cast", null);
    run(changed, 400);
    setJob(changed, "me", "mage", [{ id: "twinclaw", level: 1 }]);
    expect(changed.fighters.me.shadows).toBeNull();

    const dies = rogue(withShadow("shadowclone"));
    const [slime] = monsters(dies, [{ x: 0, z: 1.2 }]);
    askCast(dies, "me", "shadowclone", "cast", null);
    run(dies, 400);
    // A scorpion's poison takes the last of their HP.
    Object.assign(dies.fighters.me, { hp: 1, poison: { monster: slime.id, kind: "scorpion", left: 4, next: dies.now } });
    run(dies, 100);
    expect(dies.fighters.me.dead).toBe(true);
    expect(dies.fighters.me.shadows).toBeNull();
  });
});

/** The Rogue stabs on with no shadows called. */
const callAndStabWithout = (field: Field, ms: number) => {
  field.fighters.me.input.attack = true;
  const events = run(field, ms);
  field.fighters.me.input.attack = false;
  return events;
};

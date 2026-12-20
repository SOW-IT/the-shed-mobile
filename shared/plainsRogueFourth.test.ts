// The Rogue's fourth skill (docs/plains/plans/skills-layer3.md, section 4; PR 9 of the skills rework): Shadow Clone,
// from Lv. 20, with Twin Fang and Split Shade under it and Shadow Dance and Shadow Army under those. The room's
// messages to older phones are in plainsRoom.test.ts ("the twelfth round").
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, newField, newFighter, setJob, type Field, type FieldEvent, type MonsterKind } from "./plains";
import { canRaiseJobSkill, cloneOf, shadowStepOf, cloneShare, critMultiplierOf, jobCooldownOf, jobSkillNumbers, jobSkillRow, JOB_SKILL_MAX, knownBefore, opensAtOf, skillLineDps, topThreeDps, unknownTo, upgradesOf, type JobSkillId, type LearnedJobSkills } from "./plainsJobs";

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

  test("the model counts the shadows' copies of the Rogue's damage on the one monster, skills cast into their window, and keeps each line under 15% of it", () => {
    const all = topThreeDps("rogue");
    for (const id of FAMILY) {
      const clone = cloneOf(5, id);
      const line = skillLineDps("rogue", id, 5).dps;
      // Spread evenly over the cooldown, crits copied whole: Flurry's and Assassinate's casts pressed with the shadows
      // put more of them in the window than that (Fable on #1028), and a crit copied plain takes some off again.
      const even = (clone.clones * ((clone.from + clone.to) / 2) * clone.ms * all) / jobCooldownOf(id, 5);
      if (clone.crits) expect(line / even, id).toBeGreaterThan(1);
      expect(line / all, id).toBeLessThan(0.15);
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
    field.copies = [{ by: "me", monster: slime, struck: 1000, plain: 1000, crit: false, onTarget: true }];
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

  test("a stab the Rogue lands is copied once by each shadow, for its share of the stab, in the same step, and the copies aren't copied again", () => {
    const field = rogue(withShadow("shadowarmy"));
    const [slime] = monsters(field, [{ x: 0, z: 1.2 }]);
    askCast(field, "me", "shadowarmy", "cast", null);
    run(field, 400);
    const out = field.fighters.me.shadows;
    const events = landStab(field, slime.id);
    const own = hitsOf(events).find((e) => e.by === "me" && e.skill === undefined);
    expect(own).toBeDefined();
    const copies = hitsOf(events).filter((e) => e.skill === "shadowarmy");
    expect(copies).toHaveLength(3);
    const share = cloneShare(cloneOf(1, "shadowarmy"), (own?.at ?? 0) - (out?.at ?? 0));
    const struck = own?.crit ? (own.damage / critMultiplierOf("rogue")) : (own?.damage ?? 0);
    for (const copy of copies) {
      expect([copy.at, copy.monster, copy.crit]).toEqual([own?.at, slime.id, undefined]);
      expect(copy.damage).toBe(Math.max(1, Math.round(struck * share)));
    }
  });

  test("Shadow Dance copies a primed stab's critical hit as one; Twin Fang as the stab it would have been", () => {
    for (const id of ["shadowdance", "twinfang"] as const) {
      const field = rogue(withShadow(id));
      const [slime] = monsters(field, [{ x: 0, z: 1.2 }]);
      askCast(field, "me", id, "cast", null);
      run(field, 400);
      const out = field.fighters.me.shadows;
      // A rank-5 Shadow Step's priming: the next stab is a sure critical hit, with the priming's bonus on its multiplier.
      const { bonus } = shadowStepOf(5, "shadowstep");
      field.fighters.me.primed = { until: field.now + 5000, bonus };
      const events = landStab(field, slime.id);
      const own = hitsOf(events).find((e) => e.by === "me" && e.skill === undefined);
      expect(own?.crit, id).toBe(true);
      const [copy] = hitsOf(events).filter((e) => e.skill === id);
      const share = cloneShare(cloneOf(1, id), (own?.at ?? 0) - (out?.at ?? 0));
      const damage = own?.damage ?? 0;
      if (id === "shadowdance") expect([copy.crit, copy.damage]).toEqual([true, Math.round(damage * share)]);
      // Twin Fang's is the stab it would have been: the multiplier and the priming's bonus on it both off, from the
      // stab's unrounded base, which the stab's damage pins to within half a point (CodeRabbit on #1028).
      else {
        const multiplier = critMultiplierOf("rogue") + bonus;
        expect(copy.crit).toBeUndefined();
        expect(copy.damage).toBeGreaterThanOrEqual(Math.round(((damage - 0.5) / multiplier) * share));
        expect(copy.damage).toBeLessThanOrEqual(Math.round(((damage + 0.5) / multiplier) * share));
      }
    }
  });

  test("a barb Barbed Volley plants stays with shadows out: a copy neither tears it nor is made of its tear, which leaves the monster on whoever tore it", () => {
    const learned: LearnedJobSkills = [...withShadow("splitshade"), { id: "daggervolley", level: JOB_SKILL_MAX }, { id: "barbedvolley", level: 1 }];
    const field = rogue(learned);
    addFighter(field, newFighter("w", { level: 45, exp: 0 }, { x: 0, z: 2.6 }, field.now, undefined, {}, [], "warrior", [{ id: "cleave", level: 1 }]));
    const [slime] = monsters(field, [{ x: 0, z: 1.4 }]);
    askCast(field, "me", "splitshade", "cast", null);
    run(field, 400);
    field.fighters.me.heading = 0;
    askCast(field, "me", "barbedvolley", "cast", null);
    let planted: FieldEvent[] = [];
    for (let n = 0; n < 40 && slime.barb === undefined; n++) planted = [...planted, ...run(field, 50)];
    expect(slime.barb, "planted").toBeDefined();
    // The volley's own hit was copied, and the copies left the barb in.
    expect(hitsOf(planted).filter((e) => e.skill === "splitshade").length).toBeGreaterThan(0);
    run(field, 50);
    expect(slime.barb).toBeDefined();
    // The Warrior's swing tears it: the tear is the Rogue's, the monster stays on the Warrior, and no shadow copies it.
    slime.chasing = "w";
    field.fighters.w.heading = Math.PI;
    field.fighters.w.lockedOn = slime.id;
    field.fighters.w.input.attack = true;
    let torn: FieldEvent[] = [];
    for (let n = 0; n < 80 && slime.barb !== undefined; n++) torn = [...torn, ...run(field, 50)];
    field.fighters.w.input.attack = false;
    const tear = hitsOf(torn).find((e) => e.torn === true);
    expect(tear?.by).toBe("me");
    expect(hitsOf(torn).filter((e) => e.skill === "splitshade" && e.at === tear?.at)).toHaveLength(0);
    expect(slime.chasing).toBe("w");
  });

  test("Twin Fang copies a stab on the monster it lands on, even locked on one out of reach; an area hit, only on the target, which a ring doesn't move", () => {
    // Locked on a boss-like slime 5 off, stabbing the one in between: each stab is copied.
    const far = rogue(withShadow("twinfang"));
    const [near] = monsters(far, [{ x: 0, z: 1.2 }, { x: 0, z: 5 }]);
    askCast(far, "me", "twinfang", "cast", null);
    run(far, 400);
    // The lock held on the far one through each step (the room would move it to the one stabbed, which isn't the case
    // here: a boss the Rogue keeps locked while an add walks in between).
    far.fighters.me.input.attack = true;
    let stabbed: FieldEvent[] = [];
    for (let n = 0; n < 80 && !hitsOf(stabbed).some((e) => e.by === "me" && e.skill === undefined); n++) {
      far.fighters.me.lockedOn = 101;
      stabbed = run(far, 50);
    }
    far.fighters.me.input.attack = false;
    const own = hitsOf(stabbed).find((e) => e.by === "me" && e.skill === undefined);
    expect(own?.monster).toBe(near.id);
    expect(hitsOf(stabbed).filter((e) => e.skill === "twinfang").map((e) => e.monster)).toEqual([near.id]);

    // No lock: the monster stabbed last stays the target through a Fan of Knives on both, copied there alone.
    const ring = rogue(withShadow("twinfang"));
    monsters(ring, [{ x: 0.8, z: 1.2 }, { x: 0, z: 1.2 }]);
    askCast(ring, "me", "twinfang", "cast", null);
    run(ring, 400);
    landStab(ring, 101);
    ring.fighters.me.lockedOn = null;
    expect(ring.fighters.me.lastHit?.id).toBe(101);
    askCast(ring, "me", "fanofknives", "cast", null);
    const fan = run(ring, 600);
    expect(new Set(hitsOf(fan).filter((e) => e.skill === "fanofknives").map((e) => e.monster))).toEqual(new Set([100, 101]));
    expect(hitsOf(fan).filter((e) => e.skill === "twinfang").map((e) => e.monster)).toEqual([101]);
    expect(ring.fighters.me.lastHit?.id).toBe(101);
  });

  test("with no lock, Dagger Volley's fan keeps the target on the monster stabbed last: copied there alone", () => {
    const learned: LearnedJobSkills = [...withShadow("twinfang"), { id: "daggervolley", level: 1 }];
    const field = rogue(learned);
    // Both in reach; the one stabbed last is the second in the room's list, so the fan hits the other first.
    monsters(field, [{ x: 0.7, z: 1.1 }, { x: 0, z: 1.1 }]);
    askCast(field, "me", "twinfang", "cast", null);
    run(field, 400);
    field.fighters.me.input.attack = true;
    let stabbed: FieldEvent[] = [];
    for (let n = 0; n < 80 && !hitsOf(stabbed).some((e) => e.by === "me" && e.skill === undefined && e.monster === 101); n++) {
      field.fighters.me.lockedOn = 101;
      stabbed = run(field, 50);
    }
    field.fighters.me.input.attack = false;
    field.fighters.me.lockedOn = null;
    expect(field.fighters.me.lastHit?.id).toBe(101);
    field.fighters.me.heading = 0;
    askCast(field, "me", "daggervolley", "cast", null);
    const fan = run(field, 800);
    expect(new Set(hitsOf(fan).filter((e) => e.skill === "daggervolley").map((e) => e.monster))).toEqual(new Set([100, 101]));
    expect(hitsOf(fan).filter((e) => e.skill === "twinfang").map((e) => e.monster)).toEqual([101]);
    expect(field.fighters.me.lastHit?.id).toBe(101);
  });

  test("a copy that finishes what Assassinate struck makes it ready again, as the stab would have", () => {
    const learned: LearnedJobSkills = [...withShadow("twinfang"), { id: "backstab", level: JOB_SKILL_MAX }, { id: "assassinate", level: 1 }];
    // The same fight again and again, the monster's HP moved by what the stab left last time, until it leaves 1
    // (Assassinate hits harder the lower its monster, so one try isn't enough).
    const fight = (hp: number) => {
      const field = rogue(learned);
      const [slime] = monsters(field, [{ x: 0, z: 2 }]);
      slime.hp = hp;
      askCast(field, "me", "twinfang", "cast", null);
      run(field, 400);
      field.fighters.me.lockedOn = slime.id;
      askCast(field, "me", "assassinate", "cast", null);
      const events = run(field, 1500);
      return { field, events, stab: hitsOf(events).find((e) => e.skill === "assassinate") };
    };
    let hp = 500_000;
    let tried = fight(hp);
    for (let n = 0; n < 30 && tried.stab?.left !== 1; n++) {
      hp = tried.stab?.left ? hp - tried.stab.left + 1 : hp + 1;
      tried = fight(hp);
    }
    const { field, events, stab } = tried;
    expect(stab?.left).toBe(1);
    const kill = hitsOf(events).find((e) => e.skill === "twinfang");
    expect(kill?.left).toBe(0);
    // The phone resets the skill the marked hit names: Assassinate's own, not the copy's (CodeRabbit on #1028).
    expect([stab?.again, kill?.again]).toEqual([true, undefined]);
    expect(field.fighters.me.readyAt.assassinate).toBe(0);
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

/** Stabs `monster` (locked on) until one stab lands; that step's events and those before it. */
const landStab = (field: Field, monster: number) => {
  field.fighters.me.lockedOn = monster;
  field.fighters.me.input.attack = true;
  let events: FieldEvent[] = [];
  for (let n = 0; n < 80 && !hitsOf(events).some((e) => e.by === "me" && e.skill === undefined); n++) events = run(field, 50);
  field.fighters.me.input.attack = false;
  return events;
};

/** The Rogue stabs on with no shadows called. */
const callAndStabWithout = (field: Field, ms: number) => {
  field.fighters.me.input.attack = true;
  const events = run(field, ms);
  field.fighters.me.input.attack = false;
  return events;
};

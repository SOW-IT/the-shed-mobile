// The Rogue's upgrades (Daniel, 8 Dec 2026; docs/plains/DESIGN.md "Plan:
// upgrades"): Triple Stab and Backstab from Twin Stab, Shadow Step and Smoke
// Bomb from Dodge, Blade Storm and Dagger Volley from Fan of Knives. The tree,
// choosing and saving are in plainsUpgrades.test.ts.
import "../test/openMeadow";
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, isCrit, jobSkillRoll, newField, newFighter, setRewind, steer, STEP_MS, swordRoll, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
import {
  backstabCritOf,
  JOB_SKILL_MAX,
  jobSkillRow,
  castAs,
  isChargeSkill,
  isDodgeSkill,
  isLungeStab,
  isTeleportSkill,
  jobCooldownOf,
  jobDamageShare,
  jobDistance,
  jobRadius,
  jobReach,
  jobSafeMs,
  jobSkillNumbers,
  JOBS,
  knownBefore,
  shadowStepOf,
  skillsOfJob,
  smokeMsOf,
  sustainedDps,
  UPGRADE_SET,
  upgradeFrom,
  upgradesOf,
  type JobSkillId,
  type LearnedJobSkills,
} from "./plainsJobs";

const T0 = 1_000_000;
const UPGRADES = ["triplestab", "backstab", "shadowstep", "smokebomb", "bladestorm", "daggervolley"] as const;
const DAMAGING = ["triplestab", "backstab", "bladestorm", "daggervolley"] as const;
const taking = (id: JobSkillId, level = 1): LearnedJobSkills => [{ id: upgradeFrom(id) ?? id, level: JOB_SKILL_MAX }, { id, level }];

const rogue = (learned: LearnedJobSkills, level = 20) => {
  // The Plains 1 keeps the first layout: open ground round (0, 0), where The Forest 1 now has its thickets.
  const field = newField("plains1", T0, 11);
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "rogue", learned));
  return field;
};

const monsters = (field: Field, spots: { x: number; z: number }[], kind: MonsterKind = "slime", patch: Partial<Monster> = {}) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: 5000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, ...patch }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field.monsters;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);
/** Facing +z (heading 0), a press with the stick at rest. */
const press = (field: Field, skill: JobSkillId) => askCast(field, "me", skill, "cast", null);
const holdAndLetGo = (field: Field, skill: JobSkillId, heldMs: number) => {
  askCast(field, "me", skill, "charge", null);
  const charged = run(field, heldMs);
  askCast(field, "me", skill, "release", null, false, heldMs);
  return [...charged, ...run(field, STEP_MS)];
};
/** Sets the monster's HP to one at which a hit `prefix` doesn't crit by the class's chance, so its roll is the plain one. */
const plainRollAt = (m: Monster, prefix: string) => {
  while (isCrit({ id: "me", job: "rogue" }, m, prefix)) m.hp -= 1;
  return { ...m };
};
/** Runs on until `count` hits have landed, or 3 s have passed. */
const hitsUntil = (field: Field, count: number) => {
  let hits: Extract<FieldEvent, { kind: "hit" }>[] = [];
  for (let ms = 0; ms < 3000 && hits.length < count; ms += STEP_MS) hits = [...hits, ...ofKind(run(field, STEP_MS), "hit")];
  return hits;
};
const critTimes = 1 + JOBS.rogue.critChance * (JOBS.rogue.critMultiplier - 1);
/** One cast's damage on one monster, in weapon hits, crits counted. */
const oneCast = (id: JobSkillId, rank: number) => {
  const hits = id === "triplestab" || id === "bladestorm" ? 3 : id === "twinstab" ? 2 : 1;
  const crits = id === "backstab" ? 1 + backstabCritOf(rank) * (JOBS.rogue.critMultiplier - 1) : critTimes;
  return hits * jobDamageShare(id, rank) * crits;
};

describe("which skills are the Rogue's upgrades", () => {
  test("every Rogue skill opens a pair", () => {
    // Shadow Clone, from Lv. 20, is the fourth (PR 9: shared/plainsRogueFourth.test.ts).
    expect(skillsOfJob("rogue")).toEqual(["twinstab", "dodge", "fanofknives", "shadowclone"]);
    expect(upgradesOf("twinstab")).toEqual(["triplestab", "backstab"]);
    expect(upgradesOf("dodge")).toEqual(["shadowstep", "smokebomb"]);
    expect(upgradesOf("fanofknives")).toEqual(["bladestorm", "daggervolley"]);
  });

  test("Triple Stab lunges as Twin Stab does and is held; Backstab teleports on a press; Dodge's upgrades sidestep", () => {
    expect((["twinstab", "triplestab", "backstab", "rush"] as const).map(isLungeStab)).toEqual([true, true, false, false]);
    expect((["triplestab", "backstab", "shadowstep", "smokebomb", "bladestorm", "daggervolley"] as const).map(isChargeSkill)).toEqual([true, false, false, false, false, false]);
    expect((["dodge", "shadowstep", "smokebomb", "blink"] as const).map(isDodgeSkill)).toEqual([true, true, true, false]);
    expect((["backstab", "blink", "warp", "dodge"] as const).map(isTeleportSkill)).toEqual([true, true, true, false]);
    expect(jobDistance("triplestab", 5)).toBe(jobDistance("twinstab", 5));
    for (const id of ["shadowstep", "smokebomb"] as const) expect(jobDistance(id, 5)).toBe(jobDistance("dodge", 5));
  });

  test("they came in a fourth round: a phone that knows the third knows them by the skill they come from", () => {
    expect(UPGRADE_SET).toBeGreaterThanOrEqual(4);
    for (const id of UPGRADES) {
      const from = upgradeFrom(id);
      for (const set of [0, 1, 2, 3]) expect(knownBefore(id, set)).toBe(from);
      expect(knownBefore(id, 4)).toBe(id);
      expect(castAs({ jobSkills: taking(id) }, from ?? id)).toBe(id);
    }
    expect(knownBefore("fallingstar", 3)).toBe("fallingstar");
  });
});

describe("the numbers Daniel decided (8 Dec; his rank 1 is old rank 1, before ranks went to 5)", () => {
  test("Triple Stab: 3 x 128% at 6.6 s at rank 1 (old rank 2, with an upgrade's 10%), to 3 x 185% at 5.9 s at rank 5", () => {
    expect(jobSkillRow("triplestab").damage).toEqual([1.1, 0.064444]);
    expect([1, 2, 3, 4, 5].map((rank) => jobDamageShare("triplestab", rank))).toEqual([1.2808, 1.4226, 1.5644, 1.7062, 1.848]);
    expect([1, 2, 3, 4, 5].map((rank) => jobCooldownOf("triplestab", rank))).toEqual([6600, 6400, 6200, 6000, 5900]);
    expect(jobSkillNumbers("triplestab", 1)).toBe("3 x 128% damage, heals you 10% of it, up to 3.5% of your max HP a use, 6.6 s cooldown");
    expect(jobSkillNumbers("triplestab", 5)).toBe("3 x 185% damage, heals you 10% of it, up to 3.5% of your max HP a use, 5.9 s cooldown");
  });

  test("Backstab: 312% with a 43% critical chance at rank 1 (old rank 2's 284%, with an upgrade's 10%), to 347% and 70% at rank 5, at Twin Stab's rank-5 cooldown", () => {
    expect(jobSkillRow("backstab").damage?.[0]).toBe(2.8);
    expect(jobSkillRow("backstab").critChance?.[0]).toBe(0.4);
    expect([1, 2, 3, 4, 5].map(backstabCritOf)).toEqual([0.4333, 0.5, 0.5667, 0.6333, 0.7]);
    expect(jobSkillNumbers("backstab", 1)).toBe("312% damage, 43% critical hits, 4 units away, 6.2 s cooldown");
    expect(jobSkillNumbers("backstab", 5)).toBe("347% damage, 70% critical hits, 4 units away, 6.2 s cooldown");
    for (let rank = 1; rank <= 5; rank++) expect(jobCooldownOf("backstab", rank)).toBe(jobCooldownOf("twinstab", 5));
    expect(jobCooldownOf("twinstab", 5)).toBe(6200);
  });

  test("Shadow Step: 0.57 s untouchable and a sure critical +58% within 1.3 s at rank 1 (old rank 2), to 0.7 s and +120% within 2 s; Smoke Bomb: lost 1.67 s, to 3 s", () => {
    for (const id of ["shadowstep", "smokebomb"] as const) {
      // Daniel's 0.55 s, at old rank 1.
      expect(jobSkillRow(id).safeMs?.[0]).toBe(550);
      expect(jobSafeMs(id, 1)).toBeCloseTo(566.67, 1);
      expect(jobSafeMs(id, 5)).toBeCloseTo(700, 0);
    }
    for (let rank = 1; rank <= 5; rank++) expect(jobCooldownOf("smokebomb", rank)).toBe(jobCooldownOf("dodge", 5));
    // Daniel, 9 Dec 2026: "start with only 1.2s of critical hit chance and cooldown should start longer than lvl 10 of dodge".
    // Then (7:48am): "shadow step should start at around rank 5 of dodge's cooldown" (old ranks): it now starts at 2.3 s, between Dodge's ranks 3 and 4 (2.4 s and 2.2 s).
    // It falls from there to Dodge's top rank, never under it; the window grows 1.3 s to 2 s.
    expect([1, 2, 3, 4, 5].map((rank) => jobCooldownOf("shadowstep", rank))).toEqual([2300, 2200, 2000, 1900, 1800]);
    expect([1, 2, 3, 4, 5].map((rank) => jobCooldownOf("dodge", rank))).toEqual([2900, 2700, 2400, 2200, 1800]);
    expect(jobCooldownOf("shadowstep", 5)).toBe(jobCooldownOf("dodge", 5));
    for (let rank = 1; rank <= 5; rank++) expect(jobCooldownOf("shadowstep", rank)).toBeGreaterThanOrEqual(jobCooldownOf("dodge", 5));
    expect(jobCooldownOf("shadowstep", 1)).toBeGreaterThan(jobCooldownOf("dodge", 5));
    expect([1, 2, 3, 4, 5].map((rank) => shadowStepOf(rank).ms)).toEqual([1300, 1500, 1600, 1800, 2000]);
    expect(jobSkillRow("shadowstep").primed?.[0]).toBe(0.5);
    expect(shadowStepOf(1)).toEqual({ ms: 1300, bonus: 0.5778, stabs: 1 });
    expect(shadowStepOf(5).bonus).toBeCloseTo(1.2, 3);
    expect(jobSkillRow("smokebomb").lostMs?.[0]).toBe(1500);
    expect(smokeMsOf(1)).toBe(1667);
    expect(smokeMsOf(5)).toBe(3000);
    expect(jobSkillNumbers("shadowstep", 1)).toBe("0.57 s untouchable, your next stab within 1.3 s a sure critical hit for 208%, 2.3 s cooldown");
    expect(jobSkillNumbers("shadowstep", 5)).toBe("0.7 s untouchable, your next stab within 2 s a sure critical hit for 270%, 1.8 s cooldown");
    expect(jobSkillNumbers("smokebomb", 1)).toBe("0.57 s untouchable, monsters chasing you lose you for 1.667 s, 1.8 s cooldown");
    expect(jobSkillNumbers("smokebomb", 5)).toBe("0.7 s untouchable, monsters chasing you lose you for 3 s, 1.8 s cooldown");
  });

  test("Blade Storm: 3 x 70% within 3.2 units at rank 1 (old rank 2, with an upgrade's 10%), to 3 x 105% within 3.6; Dagger Volley: 164% in a fan 4.6 long, to 242% and 5.5; at Fan of Knives' rank-5 cooldown", () => {
    expect(jobSkillRow("bladestorm").damage?.[0]).toBe(0.6);
    expect(jobSkillRow("bladestorm").radius?.[0]).toBe(3.1);
    expect(jobSkillRow("daggervolley").damage?.[0]).toBe(1.4);
    expect(jobSkillRow("daggervolley").reach?.[0]).toBe(4.5);
    // Blade Storm starts at least as wide as Fan of Knives at its top rank.
    expect(jobRadius("fanofknives", 5)).toBe(3.1);
    expect(jobRadius("bladestorm", 1)).toBe(3.1556);
    expect(jobSkillNumbers("bladestorm", 1)).toBe("3 x 70% damage in 3.2 units, 7.4 s cooldown");
    expect(jobSkillNumbers("bladestorm", 5)).toBe("3 x 105% damage in 3.6 units, 7.4 s cooldown");
    expect(jobSkillNumbers("daggervolley", 1)).toBe("164% damage in a fan 4.6 units long, 7.4 s cooldown");
    expect(jobSkillNumbers("daggervolley", 5)).toBe("242% damage in a fan 5.5 units long, 7.4 s cooldown");
    for (const id of ["bladestorm", "daggervolley"] as const) for (let rank = 1; rank <= 5; rank++) expect(jobCooldownOf(id, rank)).toBe(jobCooldownOf("fanofknives", 5));
  });
});

describe("balance", () => {
  const today = sustainedDps("rogue", JOB_SKILL_MAX);

  test("rank 1 of each damaging upgrade beats rank 5 of its parent in one cast and over a fight, and each rank beats the last", () => {
    for (const id of DAMAGING) {
      const from = upgradeFrom(id) as JobSkillId;
      expect(oneCast(id, 1), id).toBeGreaterThan(oneCast(from, 5));
      expect(sustainedDps("rogue", 5, { id, rank: 1 }), id).toBeGreaterThan(today);
      for (let rank = 2; rank <= 5; rank++) expect(sustainedDps("rogue", 5, { id, rank })).toBeGreaterThan(sustainedDps("rogue", 5, { id, rank: rank - 1 }));
    }
    // Backstab beats Twin Stab in one cast even without its higher critical chance.
    expect(jobDamageShare("backstab", 1)).toBeGreaterThan(2 * jobDamageShare("twinstab", 5));
  });

  test("Dodge's upgrades do more of what Dodge is for: longer untouchable at rank 1 than Dodge at rank 5", () => {
    for (const id of ["shadowstep", "smokebomb"] as const) expect(jobSafeMs(id, 1)).toBeGreaterThan(jobSafeMs("dodge", 5));
  });

  test("a maxed Triple Stab lifts the Rogue about 15% (Daniel: the Rogue needn't rise as much): within 3 points, 5 with the rank-5 bonus, and Backstab too", () => {
    for (const id of ["triplestab", "backstab"] as const) {
      const gain = sustainedDps("rogue", 5, { id, rank: 5 }) / today - 1;
      expect(gain, id).toBeGreaterThan(0.12);
      // Triple Stab gains 19% with the rank-5 bonus of 17 Dec 2026 (an upgrade has it at every rank).
      expect(gain, id).toBeLessThan(0.2);
    }
    // Triple Stab is the main gain on one monster: the area upgrades gain less there, on purpose.
    const main = sustainedDps("rogue", 5, { id: "triplestab", rank: 5 });
    for (const id of DAMAGING.filter((upgrade) => upgrade !== "triplestab")) expect(sustainedDps("rogue", 5, { id, rank: 5 }), id).toBeLessThan(main);
  });

  test("the order holds: maxed, the Rogue stays ahead of every other class maxed; today's order is unchanged", () => {
    const rogueMaxed = sustainedDps("rogue", 5, { id: "triplestab", rank: 5 });
    expect(rogueMaxed).toBeGreaterThan(sustainedDps("archer", 5, { id: "tripleshot", rank: 5 }));
    expect(rogueMaxed).toBeGreaterThan(sustainedDps("mage", 5, { id: "tripleclaw", rank: 5 }));
    expect(rogueMaxed).toBeGreaterThan(sustainedDps("warrior", 5));
    expect(today).toBeGreaterThan(sustainedDps("warrior", 5));
    expect(sustainedDps("warrior", 5)).toBeGreaterThan(sustainedDps("archer", 5));
    expect(sustainedDps("archer", 5)).toBeGreaterThan(sustainedDps("mage", 5));
  });
});

describe("Triple Stab in a map", () => {
  test("hold and let go: a lunge into the monster and two more stabs, all Triple Stab", () => {
    const field = rogue(taking("triplestab"));
    const [slime] = monsters(field, [{ x: 0, z: 2.5 }]);
    const was = { ...slime };
    const events = [...holdAndLetGo(field, "triplestab", 350), ...run(field, 700)];
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "triplestab", target: slime.id }]);
    const hits = ofKind(events, "hit");
    expect(hits.map((hit) => hit.skill)).toEqual(["triplestab", "triplestab", "triplestab"]);
    expect(hits.every((hit) => hit.monster === slime.id)).toBe(true);
    expect(hits[0].damage).toBe(jobSkillRoll(field.fighters.me, was, "triplestab", 1, 0));
    expect(hits[2].at - hits[1].at).toBe(150);
  });

  test("holding Twin Stab on a phone that knows only it casts the Triple Stab taken", () => {
    const field = rogue(taking("triplestab"));
    monsters(field, [{ x: 0, z: 2.5 }]);
    const events = [...holdAndLetGo(field, "twinstab", 350), ...run(field, 700)];
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "triplestab" }]);
    expect(ofKind(events, "hit")).toHaveLength(3);
  });
});

describe("Backstab in a map", () => {
  test("you appear behind the monster, facing it, and one stab lands 200 ms later", () => {
    const field = rogue(taking("backstab"));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    press(field, "backstab");
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject([{ skill: "backstab", target: slime.id }]);
    const me = field.fighters.me;
    expect(me.x).toBeCloseTo(0, 5);
    expect(me.z).toBeCloseTo(3.9, 5);
    expect(Math.cos(me.heading)).toBeCloseTo(-1, 5);
    expect(cast[0].to).toMatchObject({ x: 0, z: 3.9 });
    const was = plainRollAt(slime, "backstab:1");
    const hits = ofKind(run(field, 400), "hit");
    expect(hits).toMatchObject([{ skill: "backstab", monster: slime.id }]);
    expect(hits[0].at - cast[0].at).toBe(200);
    const roll = jobSkillRoll(me, was, "backstab", 1, 1);
    expect([roll, Math.round(roll * JOBS.rogue.critMultiplier)]).toContain(hits[0].damage);
  });

  test("a phone that sees the monster late picks it where it saw it, but lands behind where it is now, where the stab looks", () => {
    const field = rogue(taking("backstab"));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    run(field, 700);
    // It has moved on since this phone's view of it, 600 ms ago.
    slime.z = 3.8;
    setRewind(field, "me", 600);
    press(field, "backstab");
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject([{ skill: "backstab", target: slime.id }]);
    expect(field.fighters.me.z).toBeCloseTo(4.7, 5);
    expect(ofKind(run(field, 400), "hit")).toMatchObject([{ skill: "backstab", monster: slime.id }]);
  });

  test("it still lands behind a monster this phone saw in reach that has since walked past the reach", () => {
    const field = rogue(taking("backstab"));
    const [slime] = monsters(field, [{ x: 0, z: 3.8 }]);
    run(field, 700);
    slime.z = 4.6;
    setRewind(field, "me", 600);
    press(field, "backstab");
    expect(ofKind(run(field, STEP_MS), "cast")).toMatchObject([{ skill: "backstab", target: slime.id }]);
    expect(field.fighters.me.z).toBeCloseTo(5.5, 5);
    expect(ofKind(run(field, 400), "hit")).toMatchObject([{ skill: "backstab", monster: slime.id }]);
  });

  test("its own critical chance: about 43% of stabs at rank 1 and 70% at rank 5, where the class's is 15%", () => {
    const me = { id: "me", job: "rogue" as const };
    const share = (chance?: number) => Array.from({ length: 2000 }, (_, hp) => isCrit(me, { id: 7, hp: hp + 1 }, "backstab:1", T0, chance)).filter(Boolean).length / 2000;
    expect(share(backstabCritOf(1))).toBeCloseTo(0.43, 1);
    expect(share(backstabCritOf(5))).toBeCloseTo(0.7, 1);
    expect(share()).toBeCloseTo(0.15, 1);
  });

  test("with no monster in reach it does nothing, and the cooldown isn't spent", () => {
    const field = rogue(taking("backstab"));
    monsters(field, [{ x: 0, z: 6 }]);
    press(field, "backstab");
    const events = run(field, STEP_MS);
    expect(ofKind(events, "fizzle")).toMatchObject([{ skill: "backstab" }]);
    expect(field.fighters.me).toMatchObject({ x: 0, z: 0 });
    expect(field.fighters.me.readyAt.backstab).toBeUndefined();
  });

  test("holding and letting go of Twin Stab on an older phone casts it on the letting go", () => {
    const field = rogue(taking("backstab"));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    const events = [...holdAndLetGo(field, "twinstab", 350), ...run(field, 400)];
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "backstab", target: slime.id }]);
    expect(ofKind(events, "hit")).toMatchObject([{ skill: "backstab" }]);
  });
});

describe("Shadow Step in a map", () => {
  test("a sidestep nothing touches, then the next stab is a sure critical hit for 208%, and the one after rolls as any", () => {
    const field = rogue(taking("shadowstep"));
    const me = field.fighters.me;
    press(field, "shadowstep");
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject([{ skill: "shadowstep" }]);
    expect(me.safe?.until).toBeCloseTo(cast[0].at + 566.67, 1);
    expect(me.primed).toEqual({ until: cast[0].at + 1300, bonus: 0.5778 });
    run(field, 300);
    // A slime right in front: the next stab lands on it.
    const [slime] = monsters(field, [{ x: me.x + Math.sin(me.heading), z: me.z + Math.cos(me.heading) }]);
    const was = plainRollAt(slime, "sword");
    me.input.attack = true;
    const hits = hitsUntil(field, 2);
    me.input.attack = false;
    // A sure critical hit, at the critical multiplier (150%) and Shadow Step's +57.78%: 2.0778 times the plain stab.
    expect(hits[0]).toMatchObject({ crit: true, damage: Math.round(swordRoll(me, was) * 2.0778) });
    expect(me.primed).toBeNull();
    expect(hits[1].damage).toBeLessThan(hits[0].damage);
  });

  test("the priming runs out after 2 s at rank 5", () => {
    const field = rogue(taking("shadowstep", 5));
    const me = field.fighters.me;
    press(field, "shadowstep");
    run(field, 2100);
    const [slime] = monsters(field, [{ x: me.x + Math.sin(me.heading), z: me.z + Math.cos(me.heading) }]);
    const was = plainRollAt(slime, "sword");
    me.input.attack = true;
    const hits = hitsUntil(field, 1);
    expect(hits[0]).toMatchObject({ damage: swordRoll(me, was) });
    expect(hits[0].crit).toBeUndefined();
  });

  test("the priming runs out after 1.3 s at rank 1", () => {
    const field = rogue(taking("shadowstep"));
    const me = field.fighters.me;
    press(field, "shadowstep");
    run(field, 1400);
    const [slime] = monsters(field, [{ x: me.x + Math.sin(me.heading), z: me.z + Math.cos(me.heading) }]);
    const was = plainRollAt(slime, "sword");
    me.input.attack = true;
    const hits = hitsUntil(field, 1);
    expect(hits[0]).toMatchObject({ damage: swordRoll(me, was) });
    expect(hits[0].crit).toBeUndefined();
  });
});

describe("Smoke Bomb in a map", () => {
  test("every monster chasing you loses you until the smoke clears, then takes up the chase; a boss is never fooled", () => {
    const field = rogue(taking("smokebomb"));
    const [near, far] = monsters(field, [{ x: 4, z: 4 }, { x: -6, z: 2 }], "slime", { chasing: "me", restUntil: 0 });
    field.monsters.push({ ...near, id: 300, kind: "giant-snail", x: -4, z: -4, nextStompAt: Infinity });
    const boss = field.monsters[2];
    press(field, "smokebomb");
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject([{ skill: "smokebomb", size: 1.6, lasts: 1667, spot: { x: 0, z: 0 } }]);
    expect([near.chasing, far.chasing, boss.chasing]).toEqual([null, null, "me"]);
    expect(near.lost).toEqual({ fighter: "me", until: cast[0].at + 1667 });
    run(field, 1500);
    expect([near.chasing, far.chasing]).toEqual([null, null]);
    run(field, 300);
    expect([near.chasing, far.chasing]).toEqual(["me", "me"]);
    expect(near.lost).toBeUndefined();
  });

  test("when the smoke clears under Shadow Veil, a monster that lost you doesn't take up the chase", () => {
    const field = rogue(taking("smokebomb"));
    const [slime] = monsters(field, [{ x: 4, z: 4 }], "slime", { chasing: "me", restUntil: 0 });
    press(field, "smokebomb");
    run(field, STEP_MS);
    expect(slime.chasing).toBeNull();
    field.fighters.me.ultimate = { skill: "shadowveil", at: field.now, until: field.now + 10_000 };
    run(field, 1700);
    expect(slime.lost).toBeUndefined();
    expect(slime.chasing).toBeNull();
  });

  test("hitting a monster that lost you ends it at once", () => {
    const field = rogue(taking("smokebomb", 5));
    const [slime] = monsters(field, [{ x: 0, z: 2.5 }], "slime", { chasing: "me", restUntil: 0 });
    press(field, "smokebomb");
    run(field, 300);
    expect(slime.chasing).toBeNull();
    const me = field.fighters.me;
    // Right in front of the Rogue once the sidestep is over, standing still, long before the smoke clears.
    Object.assign(slime, { x: me.x + Math.sin(me.heading), z: me.z + Math.cos(me.heading), push: null, restUntil: Infinity, wanderTo: null });
    me.input.attack = true;
    expect(hitsUntil(field, 1)).toHaveLength(1);
    expect(field.now).toBeLessThan(T0 + smokeMsOf(5));
    expect(slime.chasing).toBe("me");
    expect(slime.lost).toBeUndefined();
  });
});

describe("Blade Storm in a map", () => {
  test("three hits on every monster within 3.16 units, none past it", () => {
    const field = rogue(taking("bladestorm"));
    const [front, back, out] = monsters(field, [{ x: 0, z: 2 }, { x: -2, z: -2 }, { x: 0, z: 3.6 }]);
    const was = { ...front };
    press(field, "bladestorm");
    const events = [...run(field, STEP_MS), ...run(field, 800)];
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "bladestorm", size: 3.1556, lasts: 700 }]);
    const hits = ofKind(events, "hit");
    expect(hits.filter((hit) => hit.monster === front.id)).toHaveLength(3);
    expect(hits.filter((hit) => hit.monster === back.id).length).toBeGreaterThanOrEqual(1);
    expect(out.hp).toBe(5000);
    expect(hits.every((hit) => hit.skill === "bladestorm")).toBe(true);
    expect(hits[0].damage).toBe(jobSkillRoll(field.fighters.me, was, "bladestorm", 1, 1));
  });
});

describe("Dagger Volley in a map", () => {
  test("one dagger each at every monster in the fan ahead, as far as 4.61 units; none beside or behind", () => {
    const field = rogue(taking("daggervolley"));
    const [close, far, wide, beside, past, behind] = monsters(field, [
      { x: 0, z: 1.5 },
      { x: 0.5, z: 4.3 },
      { x: 1.5, z: 3 },
      { x: 3, z: 1 },
      { x: 0, z: 5 },
      { x: 0, z: -2 },
    ]);
    press(field, "daggervolley");
    const events = [...run(field, STEP_MS), ...run(field, 500)];
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "daggervolley", size: 4.6111, lasts: 450 }]);
    const hits = ofKind(events, "hit");
    expect(hits.map((hit) => hit.monster).sort()).toEqual([close.id, far.id, wide.id]);
    for (const untouched of [beside, past, behind]) expect(untouched.hp).toBe(5000);
    expect(jobReach("daggervolley", 5)).toBeCloseTo(5.5, 3);
  });

  test("the daggers fly from where they were thrown, even if a knock moves the Rogue mid-throw", () => {
    const field = rogue(taking("daggervolley"));
    const [ahead, aside] = monsters(field, [{ x: 0, z: 2 }, { x: 3, z: 2 }]);
    press(field, "daggervolley");
    run(field, STEP_MS);
    // Knocked 3 units sideways before the daggers leave (200 ms in).
    field.fighters.me.x = 3;
    const hits = ofKind(run(field, 400), "hit");
    expect(hits.map((hit) => hit.monster)).toEqual([ahead.id]);
    expect(aside.hp).toBe(5000);
  });

  test("the Rogue stands still for the throw, so the fan drawn is the fan that hits", () => {
    const field = rogue(taking("daggervolley"));
    monsters(field, [{ x: 0, z: 2 }]);
    steer(field, "me", { stick: { x: 1, z: 0 } });
    press(field, "daggervolley");
    run(field, STEP_MS);
    const from = { x: field.fighters.me.x, z: field.fighters.me.z };
    run(field, 300);
    expect(field.fighters.me).toMatchObject(from);
  });
});

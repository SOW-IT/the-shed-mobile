// Upgrades: the two stronger skills a class skill opens at its top rank (Daniel,
// 8 Dec 2026; docs/plains/DESIGN.md "Plan: upgrades", docs/adr/0026). This PR
// has the Mage's first pair, Triple Claw and Fireball, from Twin Claw.
import { MASTERY_LEVEL } from "./plainsMasteries";
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, jobSkillRoll, MAX_LEVEL, needsTarget, newField, newFighter, setRewind, STEP_MS, type Field, type FieldEvent, type Monster } from "./plains";
import {
  canRaiseJobSkill,
  castAs,
  castLevelOf,
  classLearnedOf,
  JOB_SKILL_IDS,
  JOB_SKILL_MAX,
  jobCooldownOf,
  jobDamageShare,
  jobPoints,
  jobPointsLeft,
  jobPointsToSpend,
  jobPointsSpent,
  jobRadius,
  jobSkillNumbers,
  jobSkillRow,
  jobSkillsWaiting,
  jobSlotsOf,
  jobSplashShare,
  knownBefore,
  raisedJobSkill,
  savedLearned,
  skillsOfJob,
  sustainedDps,
  upgradeFrom,
  upgradesOf,
  upgradeState,
  type JobSkillId,
  type LearnedJobSkills,
} from "./plainsJobs";

const T0 = 1_000_000;
const MAXED: LearnedJobSkills = [{ id: "twinclaw", level: JOB_SKILL_MAX }];
/** Twin Claw at its top rank as the saved lists from before ranks went to 5 have it. */
const OLD_MAXED: LearnedJobSkills = [{ id: "twinclaw", level: 10 }];
const TRIPLE: LearnedJobSkills = [...MAXED, { id: "tripleclaw", level: 1 }];

const mage = (learned: LearnedJobSkills, level = 20) => {
  const field = newField("forest1", T0, 11);
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "mage", learned));
  return field;
};

const slimes = (field: Field, spots: { x: number; z: number }[], patch: Partial<Monster> = {}) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind: "slime", x: at.x, z: at.z, heading: 0, moving: false, hp: 5000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, ...patch }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  return field.monsters;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

/** What one cast does to one monster, in weapon hits. */
const aCast = (id: JobSkillId, rank: number) => jobDamageShare(id, rank) * (jobSkillRow(id).hitsAtMs?.length ?? 0);

describe("which skills are upgrades", () => {
  test("Twin Claw opens Triple Claw and Fireball (the other pairs: plainsMageUpgrades.test.ts)", () => {
    expect(upgradesOf("twinclaw")).toEqual(["tripleclaw", "fireball"]);
    expect(upgradeFrom("tripleclaw")).toBe("twinclaw");
    expect(upgradeFrom("fireball")).toBe("twinclaw");
    expect(upgradeFrom("twinclaw")).toBeUndefined();
    // Upgrades aren't among a class's class skills: the Mage has its three and, from PR 7, Arcane Orb from Lv. 20.
    expect(skillsOfJob("mage")).toEqual(["twinclaw", "blink", "groupheal", "arcaneorb"]);
    // Every upgrade comes from a skill of its own class.
    for (const id of JOB_SKILL_IDS) {
      const from = upgradeFrom(id);
      if (from !== undefined) expect(jobSkillRow(from).job).toBe(jobSkillRow(id).job);
    }
  });

  test("an upgrade is locked until its skill is at rank 5, then open, then one is taken and the other closed for good", () => {
    expect(JOB_SKILL_MAX).toBe(5);
    expect(upgradeState([{ id: "twinclaw", level: 4 }], "tripleclaw")).toBe("locked");
    expect(upgradeState([], "fireball")).toBe("locked");
    expect(upgradeState(MAXED, "tripleclaw")).toBe("open");
    expect(upgradeState(MAXED, "fireball")).toBe("open");
    expect(upgradeState(TRIPLE, "tripleclaw")).toBe("taken");
    expect(upgradeState(TRIPLE, "fireball")).toBe("closed");
    expect(upgradeState(TRIPLE, "twinclaw")).toBeNull();
  });

  test("taking an upgrade costs a class point, as does each rank after; the other of the pair can never be raised", () => {
    // Lv. 12 has 5 points, all in Twin Claw: nothing left to take an upgrade with.
    expect(jobPoints(12)).toBe(5);
    expect(canRaiseJobSkill(12, "mage", MAXED, "tripleclaw")).toBe(false);
    expect(canRaiseJobSkill(13, "mage", MAXED, "tripleclaw")).toBe(true);
    expect(canRaiseJobSkill(13, "mage", MAXED, "fireball")).toBe(true);
    expect(canRaiseJobSkill(30, "mage", [{ id: "twinclaw", level: 4 }], "tripleclaw")).toBe(false);
    expect(canRaiseJobSkill(13, "warrior", MAXED, "tripleclaw")).toBe(false);
    const taken = raisedJobSkill(MAXED, "tripleclaw");
    expect(taken).toEqual(TRIPLE);
    expect(jobPointsSpent(taken)).toBe(6);
    expect(jobPointsLeft(13, taken)).toBe(0);
    expect(canRaiseJobSkill(30, "mage", taken, "fireball")).toBe(false);
    expect(canRaiseJobSkill(30, "mage", taken, "tripleclaw")).toBe(true);
    // Five ranks: one upgrade maxed is 10 points, Lv. 17.
    const full: LearnedJobSkills = [...MAXED, { id: "tripleclaw", level: JOB_SKILL_MAX }];
    expect(jobPointsSpent(full)).toBe(10);
    expect(jobPoints(17)).toBe(10);
    expect(canRaiseJobSkill(30, "mage", full, "tripleclaw")).toBe(false);
  });

  test("the skills badge counts class points only while some class skill or upgrade can still take one (the level cap leaves points over)", () => {
    // A Warrior's go into its upgrades (the fifth round), until the points run out.
    // The three the Warrior has from the start (Leap's ranks are counted in plainsWarriorFourth.test.ts).
    const warriorMaxed: LearnedJobSkills = skillsOfJob("warrior").slice(0, 3).map((id) => ({ id, level: JOB_SKILL_MAX }));
    expect(jobPointsLeft(23, warriorMaxed)).toBe(1);
    expect(jobSkillsWaiting(23, "warrior", warriorMaxed)).toBe(1);
    expect(jobSkillsWaiting(23, "warrior", warriorMaxed.slice(0, 2))).toBe(6);
    // With an upgrade taken from each skill, its layer 3 too, and every one at the top rank, the points left have nowhere to go.
    const warriorUpgraded: LearnedJobSkills = [...warriorMaxed, ...(["crushingblow", "trample", "fortress"] as const).map((id) => ({ id, level: JOB_SKILL_MAX }))];
    expect(jobSkillsWaiting(50, "warrior", warriorUpgraded)).toBe(13);
    const warriorDone: LearnedJobSkills = [...warriorUpgraded, ...(["staggerblow", "batteringram", "thornwall", "leap", "guardianleap", "laststand"] as const).map((id) => ({ id, level: JOB_SKILL_MAX }))];
    expect(jobSkillsWaiting(MASTERY_LEVEL - 1, "warrior", warriorDone)).toBe(0);
    expect(jobSkillsWaiting(MAX_LEVEL, "warrior", warriorDone)).toBe(8);
    // A Rogue's go into its upgrades (the fourth round), until the points run out.
    // The three the Rogue has from the start (Shadow Clone's ranks are counted in plainsRogueFourth.test.ts).
    const rogueMaxed: LearnedJobSkills = skillsOfJob("rogue").slice(0, 3).map((id) => ({ id, level: JOB_SKILL_MAX }));
    expect(jobSkillsWaiting(23, "rogue", rogueMaxed)).toBe(1);
    // At Lv. 50 (43 points, 28 left) the three upgrades' 15 ranks, then their layer 3s' 15, can take all 28.
    expect(jobSkillsWaiting(50, "rogue", rogueMaxed)).toBe(28);
    expect(jobSkillsWaiting(30, "rogue", [...rogueMaxed, { id: "triplestab", level: JOB_SKILL_MAX }, { id: "shadowstep", level: 3 }])).toBe(0);
    // The three the Mage has from the start (Arcane Orb's ranks are counted in plainsMageFourth.test.ts).
    const mageSkills: LearnedJobSkills = skillsOfJob("mage").slice(0, 3).map((id) => ({ id, level: JOB_SKILL_MAX }));
    expect(jobSkillsWaiting(26, "mage", mageSkills)).toBe(4);
    const mageHalfway: LearnedJobSkills = [...mageSkills, { id: "tripleclaw", level: 2 }];
    expect(jobSkillsWaiting(32, "mage", mageHalfway)).toBe(8);
    const mageDone: LearnedJobSkills = [...mageSkills, { id: "tripleclaw", level: JOB_SKILL_MAX }];
    expect(jobPointsLeft(30, mageDone)).toBe(3);
    // Blink's and Group Heal's upgrades (the second round) can still take the Mage's last points.
    expect(jobSkillsWaiting(30, "mage", mageDone)).toBe(3);
    expect(jobSkillsWaiting(30, "mage", [...mageDone, { id: "warp", level: 3 }])).toBe(0);
    expect(jobSkillsWaiting(27, "mage", mageDone)).toBe(0);
  });

  test("filling three skills, an upgrade of each and its layer 3 takes 45 class points; the cap at 75 gives 68, and from Lv. 70 the 23 over buy layer 4 (The Metro's plan, \"Picked\" 1, before ranks went to 5; every class has its layer 3 since PR 6 of the skills rework); the fourth skill's path takes 15 of the 23, leaving 8", () => {
    expect([jobPoints(35), jobPoints(37), jobPoints(MAX_LEVEL)]).toEqual([28, 30, 68]);
    const full: LearnedJobSkills = [...skillsOfJob("warrior").slice(0, 3), ...(["crushingblow", "trample", "fortress", "staggerblow", "batteringram", "thornwall"] as const)].map((id) => ({ id, level: JOB_SKILL_MAX }));
    expect(jobPointsSpent(full)).toBe(45);
    expect(jobPointsLeft(MAX_LEVEL, full)).toBe(23);
    // The 23 spare points show nowhere: not on the badge, not on the Skills card's pill (Fable on #960).
    // Leap's path (PR 10) waits for 15 of them; with it taken, the last 8 show nowhere.
    expect(jobSkillsWaiting(MASTERY_LEVEL - 1, "warrior", full)).toBe(15);
    expect(jobPointsToSpend(MAX_LEVEL, "warrior", full)).toBe(23);
    const fourPaths: LearnedJobSkills = [...full, ...(["leap", "earthquake", "aftershock"] as const).map((id) => ({ id, level: JOB_SKILL_MAX }))];
    expect(jobPointsSpent(fourPaths)).toBe(60);
    expect(jobPointsLeft(MAX_LEVEL, fourPaths)).toBe(8);
    expect(jobSkillsWaiting(MASTERY_LEVEL - 1, "warrior", fourPaths)).toBe(0);
    expect(jobPointsToSpend(MAX_LEVEL, "warrior", fourPaths)).toBe(8);
    expect(jobPointsToSpend(MAX_LEVEL, "warrior", [])).toBe(68);
    expect(jobPointsToSpend(35, "warrior", [])).toBe(28);
    const warriorSkills: LearnedJobSkills = skillsOfJob("warrior").slice(0, 3).map((id) => ({ id, level: JOB_SKILL_MAX }));
    expect(jobSkillsWaiting(35, "warrior", warriorSkills)).toBe(13);
    // The three upgrades' and layer 3s' 30 ranks, and Leap's path's 15.
    expect(jobSkillsWaiting(MASTERY_LEVEL - 1, "warrior", warriorSkills)).toBe(45);
  });
});

describe("how upgrades are saved (ADR 0026)", () => {
  test("upgrades are read from their own field, after the class skills", () => {
    // The old lists are in old ranks: Twin Claw at 10 reads as 5, Triple Claw at 4 as 4.
    expect(classLearnedOf(OLD_MAXED, [{ id: "tripleclaw", level: 4 }], "mage", undefined)).toEqual([...MAXED, { id: "tripleclaw", level: 4 }]);
    // classRanks keeps both kinds in one list; the class skills still come first.
    expect(classLearnedOf(undefined, undefined, "mage", [{ id: "tripleclaw", level: 4 }, ...MAXED])).toEqual([...MAXED, { id: "tripleclaw", level: 4 }]);
    expect(savedLearned([...MAXED, { id: "blink", level: 2 }, { id: "tripleclaw", level: 4 }])).toEqual({ jobSkills: [...MAXED, { id: "blink", level: 2 }], jobUpgrades: [{ id: "tripleclaw", level: 4 }] });
    expect(savedLearned(MAXED)).toEqual({ jobSkills: MAXED, jobUpgrades: [] });
  });

  test("a saved upgrade counts only for its class, with its skill at its top rank (5, or 10 in the old lists), and one for each skill", () => {
    // Old rank 9 is above 5, so the skill reads as 5, but its upgrade never opened.
    expect(classLearnedOf([{ id: "twinclaw", level: 9 }], [{ id: "tripleclaw", level: 1 }], "mage", undefined)).toEqual([{ id: "twinclaw", level: 5 }]);
    expect(classLearnedOf(undefined, undefined, "mage", [{ id: "twinclaw", level: 4 }, { id: "tripleclaw", level: 1 }])).toEqual([{ id: "twinclaw", level: 4 }]);
    expect(classLearnedOf(OLD_MAXED, [{ id: "tripleclaw", level: 1 }, { id: "fireball", level: 3 }], "mage", undefined)).toEqual(TRIPLE);
    expect(classLearnedOf(undefined, undefined, "mage", [...TRIPLE, { id: "fireball", level: 3 }])).toEqual(TRIPLE);
    expect(classLearnedOf(OLD_MAXED, [{ id: "tripleclaw", level: 1 }], "archer", undefined)).toEqual([]);
    expect(classLearnedOf(OLD_MAXED, [{ id: "tripleclaw", level: 1 }], undefined, undefined)).toEqual([]);
    expect(classLearnedOf(OLD_MAXED, [{ id: "tripleclaw", level: 99 }], "mage", undefined)).toEqual([...MAXED, { id: "tripleclaw", level: 5 }]);
    expect(classLearnedOf(undefined, undefined, "mage", [...MAXED, { id: "tripleclaw", level: 99 }])).toEqual([...MAXED, { id: "tripleclaw", level: 5 }]);
    expect(classLearnedOf(OLD_MAXED, [{ id: "meteor", level: 1 }, { id: "blink", level: 2 }, null, "x"], "mage", undefined)).toEqual(MAXED);
    expect(classLearnedOf(OLD_MAXED, "nonsense", "mage", undefined)).toEqual(MAXED);
    // An upgrade id put in the class skills field isn't a class skill.
    expect(classLearnedOf([...OLD_MAXED, { id: "fireball", level: 5 }], undefined, "mage", undefined)).toEqual(MAXED);
  });

  test("the upgrade takes its skill's slot, in the order the skills were learned", () => {
    const learned: LearnedJobSkills = [{ id: "blink", level: 1 }, ...MAXED, { id: "groupheal", level: 1 }];
    expect(jobSlotsOf(learned)).toEqual(["blink", "twinclaw", "groupheal"]);
    expect(jobSlotsOf([...learned, { id: "fireball", level: 2 }])).toEqual(["blink", "fireball", "groupheal"]);
  });

  test("a press of the old skill casts the upgrade, and an app from before upgrades is told the old skill's name", () => {
    expect(castAs({ jobSkills: TRIPLE }, "twinclaw")).toBe("tripleclaw");
    expect(castAs({ jobSkills: TRIPLE }, "tripleclaw")).toBe("tripleclaw");
    expect(castAs({ jobSkills: MAXED }, "twinclaw")).toBe("twinclaw");
    expect(castAs({ jobSkills: TRIPLE }, "blink")).toBe("blink");
    expect(castAs({}, "heavy")).toBe("heavy");
    expect(knownBefore("tripleclaw")).toBe("twinclaw");
    expect(knownBefore("fireball")).toBe("twinclaw");
    expect(knownBefore("twinclaw")).toBe("twinclaw");
    expect(knownBefore("pierce")).toBe("pierce");
    expect(castLevelOf({ job: "mage", skills: [], jobSkills: [...MAXED, { id: "fireball", level: 3 }] }, "fireball")).toBe(3);
    expect(castLevelOf({ job: "mage", skills: [], jobSkills: MAXED }, "fireball")).toBe(0);
  });
});

describe("Triple Claw and Fireball's numbers (rank 1 are Daniel's, 8 Dec)", () => {
  test("Triple Claw: three claws of 126.5% at 5.3 s at rank 1 (old rank 2's 115% at 5.9 s, with an upgrade's 10%), to 170.5% at 4.6 s at rank 5", () => {
    expect(jobSkillRow("tripleclaw").hitsAtMs).toHaveLength(3);
    // Daniel's rank 1 (old ranks): 110%, 5 points a rank.
    expect(jobSkillRow("tripleclaw").damage).toEqual([1.1, 0.05]);
    expect([1, 2, 3, 4, 5].map((rank) => jobDamageShare("tripleclaw", rank))).toEqual([1.265, 1.375, 1.485, 1.595, 1.705]);
    expect([1, 2, 3, 4, 5].map((rank) => jobCooldownOf("tripleclaw", rank))).toEqual([5300, 5100, 5000, 4800, 4600]);
    expect(jobSkillNumbers("tripleclaw", 1)).toBe("3 x 126% damage, 4.5 units away, 5.3 s cooldown");
    expect(jobSkillNumbers("tripleclaw", 5)).toBe("3 x 171% damage, 4.5 units away, 4.6 s cooldown");
  });

  test("Fireball: 353% on its target and 149% within 1.56 units at rank 1 (old rank 2, with an upgrade's 10%), to 451% and 286% within 2.0 at rank 5, at 4.9 s", () => {
    // Daniel's rank 1 (old ranks): 310%, 120% within 1.5 units.
    expect(jobSkillRow("fireball").damage?.[0]).toBe(3.1);
    expect(jobSkillRow("fireball").splash?.[0]).toBe(1.2);
    expect(jobSkillRow("fireball").radius?.[0]).toBe(1.5);
    expect(jobDamageShare("fireball", 1)).toBe(3.5322);
    expect(jobSplashShare("fireball", 1)).toBe(1.4912);
    expect(jobRadius("fireball", 1)).toBe(1.5556);
    expect(jobDamageShare("fireball", 5)).toBe(4.5099);
    expect(jobSplashShare("fireball", 5)).toBe(2.8604);
    expect(jobRadius("fireball", 5)).toBe(2.0004);
    for (let rank = 1; rank <= 5; rank++) {
      expect(jobCooldownOf("fireball", rank)).toBe(4900);
      // The monsters around the target always take less than it does, and more each rank.
      expect(jobSplashShare("fireball", rank)).toBeLessThan(jobDamageShare("fireball", rank));
      if (rank > 1) expect(jobSplashShare("fireball", rank)).toBeGreaterThan(jobSplashShare("fireball", rank - 1));
    }
    expect(jobSkillNumbers("fireball", 1)).toBe("353% damage, 149% to others within 1.6 units, 4.5 units away, 4.9 s cooldown");
    expect(jobSkillNumbers("fireball", 5)).toBe("451% damage, 286% to others within 2.0 units, 4.5 units away, 4.9 s cooldown");
  });
});

describe("balance (Daniel, 8 Dec: \"lvl1 of both is higher dmg than lvl10 of twin claw\"; now its top rank, 5)", () => {
  const today = sustainedDps("mage", JOB_SKILL_MAX);

  test("rank 1 of each upgrade does more in one cast than Twin Claw at rank 5", () => {
    expect(aCast("twinclaw", 5)).toBeCloseTo(3.19, 9);
    expect(aCast("tripleclaw", 1)).toBeCloseTo(3.795, 9);
    expect(aCast("fireball", 1)).toBeCloseTo(3.5322, 9);
    for (const id of upgradesOf("twinclaw")) expect(aCast(id, 1)).toBeGreaterThan(aCast("twinclaw", JOB_SKILL_MAX));
  });

  test("over a fight both upgrades at rank 1 are ahead of Twin Claw at rank 5 (Triple Claw 2.5%, Fireball 2.0%), and level with each other", () => {
    const fire = sustainedDps("mage", 5, { id: "fireball", rank: 1 });
    expect(fire / today - 1).toBeCloseTo(0.0203, 4);
    const triple = sustainedDps("mage", 5, { id: "tripleclaw", rank: 1 });
    expect(triple / today - 1).toBeCloseTo(0.025, 4);
    // And the two upgrades start level with each other on one monster, within half a percent.
    expect(Math.abs(fire / triple - 1)).toBeLessThan(0.005);
    // Each rank is more than the last.
    for (let rank = 2; rank <= 5; rank++) {
      expect(sustainedDps("mage", 5, { id: "tripleclaw", rank })).toBeGreaterThan(sustainedDps("mage", 5, { id: "tripleclaw", rank: rank - 1 }));
      expect(sustainedDps("mage", 5, { id: "fireball", rank })).toBeGreaterThan(sustainedDps("mage", 5, { id: "fireball", rank: rank - 1 }));
    }
  });

  test("a maxed Triple Claw lifts the Mage about 25% (Daniel: \"make all the gains around 25%\"): within 3 points", () => {
    const gain = sustainedDps("mage", 5, { id: "tripleclaw", rank: 5 }) / today - 1;
    expect(gain).toBeGreaterThan(0.22);
    expect(gain).toBeLessThan(0.28);
  });

  test("Fireball gains less on one monster than Triple Claw at every rank: its extra is the burst", () => {
    for (let rank = 1; rank <= 5; rank++) {
      expect(sustainedDps("mage", 5, { id: "fireball", rank })).toBeLessThan(sustainedDps("mage", 5, { id: "tripleclaw", rank }));
      // On a pack of three it is ahead of Triple Claw from rank 1.
      expect(aCast("fireball", rank) + 2 * jobSplashShare("fireball", rank)).toBeGreaterThan(aCast("tripleclaw", rank));
    }
  });

  test("an upgrade only changes the class it belongs to, and no upgrade leaves today's numbers as they were", () => {
    expect(sustainedDps("archer", 5, { id: "tripleclaw", rank: 5 })).toBe(sustainedDps("archer", 5));
    expect(sustainedDps("mage", 5, { id: "twinclaw", rank: 1 })).toBe(today);
  });
});

describe("Triple Claw in a map", () => {
  test("three claws on the target, each for its rank's share, then its cooldown", () => {
    const field = mage([...MAXED, { id: "tripleclaw", level: 4 }]);
    const [target] = slimes(field, [{ x: 4, z: 0 }]);
    askCast(field, "me", "tripleclaw", "cast", null);
    expect(ofKind(run(field, STEP_MS), "cast")).toMatchObject([{ skill: "tripleclaw", target: target.id }]);
    expect(field.fighters.me.readyAt.tripleclaw).toBe(field.now + jobCooldownOf("tripleclaw", 4));
    const hits: Extract<FieldEvent, { kind: "hit" }>[] = [];
    // The claws land 200, 420 and 640 ms into the cast, on the room's 50 ms steps.
    for (const [n, ms] of [[1, 200], [2, 250], [3, 200]] as const) {
      const before = { ...target };
      const landed = ofKind(run(field, ms), "hit");
      expect(landed).toHaveLength(1);
      expect(landed[0].damage).toBe(jobSkillRoll(field.fighters.me, before, "tripleclaw", 4, n));
      hits.push(...landed);
    }
    expect(hits.every((hit) => hit.skill === "tripleclaw" && hit.from !== undefined && hit.monster === target.id)).toBe(true);
    expect(ofKind(run(field, 400), "hit")).toHaveLength(0);
  });

  test("the phone asks for a monster in reach before it sends Twin Claw or either upgrade, and for no other skill", () => {
    expect((["twinclaw", "tripleclaw", "fireball"] as const).map(needsTarget)).toEqual([true, true, true]);
    expect((["blink", "groupheal", "doubleshot", "arrowrain", "cleave", "heavy"] as const).map(needsTarget)).toEqual([false, false, false, false, false, false]);
  });

  test("with nothing in reach it fizzles and spends no cooldown", () => {
    const field = mage(TRIPLE);
    slimes(field, [{ x: 9, z: 0 }]);
    askCast(field, "me", "tripleclaw", "cast", null);
    expect(ofKind(run(field, STEP_MS), "fizzle")).toMatchObject([{ skill: "tripleclaw" }]);
    expect(field.fighters.me.readyAt.tripleclaw).toBeUndefined();
  });

  test("a claw that kills its target sends the next one to another monster in reach", () => {
    const field = mage(TRIPLE);
    const [weak, other] = slimes(field, [{ x: 3, z: 0 }, { x: 3.5, z: 1 }]);
    weak.hp = 1;
    askCast(field, "me", "tripleclaw", "cast", null);
    const events = [...run(field, STEP_MS), ...run(field, 800)];
    expect(ofKind(events, "kill").map((kill) => kill.monster)).toEqual([weak.id]);
    expect(ofKind(events, "hit").map((hit) => hit.monster)).toEqual([weak.id, other.id, other.id]);
  });

  test("pressing Twin Claw casts the Triple Claw you took (an app from before upgrades), and Twin Claw itself is gone", () => {
    const field = mage(TRIPLE);
    const [target] = slimes(field, [{ x: 4, z: 0 }]);
    askCast(field, "me", "twinclaw", "cast", null);
    const events = [...run(field, STEP_MS), ...run(field, 800)];
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "tripleclaw", target: target.id }]);
    expect(ofKind(events, "hit")).toHaveLength(3);
    expect(field.fighters.me.readyAt.twinclaw).toBeUndefined();
    // While it cools down, another press of either name is refused.
    askCast(field, "me", "twinclaw", "cast", null);
    expect(ofKind(run(field, 1000), "cast")).toHaveLength(0);
  });

  test("an upgrade you haven't taken can't be cast, whatever the phone sends", () => {
    const field = mage(MAXED);
    slimes(field, [{ x: 4, z: 0 }]);
    askCast(field, "me", "fireball", "cast", null);
    askCast(field, "me", "tripleclaw", "cast", null);
    const events = [...run(field, STEP_MS), ...run(field, 800)];
    expect(ofKind(events, "cast")).toHaveLength(0);
    expect(ofKind(events, "hit")).toHaveLength(0);
  });
});

describe("Fireball in a map", () => {
  const FIRE: LearnedJobSkills = [...MAXED, { id: "fireball", level: 1 }];

  // CodeRabbit on #854: three things the burst got wrong.
  test("a monster the burst hits is pushed from the burst's middle, and its hit says so for the phone's prediction", () => {
    const field = mage(FIRE);
    const [target, near] = slimes(field, [{ x: 4, z: 0 }, { x: 4, z: 1 }]);
    field.fighters.me.lockedOn = target.id;
    askCast(field, "me", "fireball", "cast", null);
    const hits = ofKind(run(field, 600), "hit");
    expect(hits.find((hit) => hit.monster === near.id)?.pushedFrom).toEqual({ x: 4, z: 0 });
    expect(hits.find((hit) => hit.monster === target.id)?.pushedFrom).toBeUndefined();
    // Straight away from the target along z, not diagonally away from the Mage at (0, 0).
    expect(near.push?.x).toBeCloseTo(0, 6);
    expect(near.push?.z).toBeGreaterThan(0);
  });

  test("when the burst kills its target, the lock moves to a monster the burst also hit", () => {
    const field = mage(FIRE);
    const [target, near] = slimes(field, [{ x: 4, z: 0 }, { x: 4, z: 1 }]);
    target.hp = 1;
    field.fighters.me.lockedOn = target.id;
    askCast(field, "me", "fireball", "cast", null);
    run(field, 600);
    expect(field.monsters).not.toContain(target);
    expect(field.fighters.me.lockedOn).toBe(near.id);
  });

  test("on a slow connection the burst measures its target and the monsters around it at the same moment", () => {
    const field = mage(FIRE);
    setRewind(field, "me", 200);
    const [target, near] = slimes(field, [{ x: 4, z: 0 }, { x: 2.625, z: 0 }]);
    field.fighters.me.lockedOn = target.id;
    askCast(field, "me", "fireball", "cast", null);
    run(field, 500);
    // Both step 0.25 the same way just before it lands: still 1.375 apart, inside the 1.56 burst.
    target.x += 0.25;
    near.x += 0.25;
    const hits = ofKind(run(field, 100), "hit");
    expect(hits.map((hit) => hit.monster).sort()).toEqual([target.id, near.id]);
  });

  test("the target takes the full hit; monsters within its burst take the smaller one; those outside take nothing", () => {
    const field = mage(FIRE);
    const [target, near, edge, far] = slimes(field, [{ x: 4, z: 0 }, { x: 4, z: 1.2 }, { x: 4, z: -1.45 }, { x: 4, z: 2.2 }]);
    field.fighters.me.lockedOn = target.id;
    askCast(field, "me", "fireball", "cast", null);
    expect(ofKind(run(field, STEP_MS), "cast")).toMatchObject([{ skill: "fireball", target: target.id }]);
    expect(field.fighters.me.readyAt.fireball).toBe(field.now + jobCooldownOf("fireball", 1));
    // Nothing lands while the Mage winds up and the ball is on its way.
    expect(ofKind(run(field, 500), "hit")).toHaveLength(0);
    const was = [target, near, edge].map((m) => ({ ...m }));
    const hits = ofKind(run(field, 100), "hit");
    expect(hits.map((hit) => hit.monster).sort()).toEqual([target.id, near.id, edge.id].sort());
    const on = (m: Monster) => hits.find((hit) => hit.monster === m.id);
    expect(on(target)?.damage).toBe(jobSkillRoll(field.fighters.me, was[0], "fireball", 1, 1));
    // The burst is drawn as wide as it reaches, from the hit on the target; the smaller hits fly from nowhere.
    expect(on(target)).toMatchObject({ skill: "fireball", burst: 1.5556 });
    expect(on(target)?.from).toBeDefined();
    for (const beside of [near, edge]) {
      expect(on(beside)?.from).toBeUndefined();
      expect(on(beside)?.burst).toBeUndefined();
      expect(on(beside)?.damage).toBeLessThan(on(target)?.damage ?? 0);
      expect(on(beside)?.damage).toBeGreaterThan(0);
    }
    expect(far.hp).toBe(5000);
    expect(ofKind(run(field, 600), "hit")).toHaveLength(0);
  });

  test("the smaller hit is its rank's share of a weapon hit: about 149% at rank 1 and 286% at rank 5 of what 100% does", () => {
    const share = (level: number) => {
      const field = mage([...MAXED, { id: "fireball", level }]);
      const [target, near] = slimes(field, [{ x: 4, z: 0 }, { x: 4, z: 1 }]);
      field.fighters.me.lockedOn = target.id;
      askCast(field, "me", "fireball", "cast", null);
      const hits = ofKind([...run(field, STEP_MS), ...run(field, 700)], "hit");
      return { target: hits.find((hit) => hit.monster === target.id)?.damage ?? 0, near: hits.find((hit) => hit.monster === near.id)?.damage ?? 0 };
    };
    const one = share(1);
    const ten = share(5);
    // A Lv. 20 Mage's bare weapon roll is 20 to 24 or so: the shares hold within the roll's spread.
    expect(one.near / one.target).toBeGreaterThan(0.25);
    expect(one.near / one.target).toBeLessThan(0.55);
    expect(ten.near / ten.target).toBeGreaterThan(0.45);
    expect(ten.near / ten.target).toBeLessThan(0.85);
    expect(ten.near).toBeGreaterThan(one.near);
    expect(ten.target).toBeGreaterThan(one.target);
  });

  test("with nothing in reach it fizzles; alone, its target takes the one hit", () => {
    const none = mage(FIRE);
    slimes(none, [{ x: 9, z: 0 }]);
    askCast(none, "me", "fireball", "cast", null);
    expect(ofKind(run(none, STEP_MS), "fizzle")).toMatchObject([{ skill: "fireball" }]);
    const alone = mage(FIRE);
    const [target] = slimes(alone, [{ x: 3, z: 0 }]);
    askCast(alone, "me", "fireball", "cast", null);
    expect(ofKind([...run(alone, STEP_MS), ...run(alone, 700)], "hit").map((hit) => hit.monster)).toEqual([target.id]);
  });

  test("pressing Twin Claw casts the Fireball you took", () => {
    const field = mage(FIRE);
    slimes(field, [{ x: 4, z: 0 }]);
    askCast(field, "me", "twinclaw", "cast", null);
    expect(ofKind(run(field, STEP_MS), "cast")).toMatchObject([{ skill: "fireball" }]);
  });
});

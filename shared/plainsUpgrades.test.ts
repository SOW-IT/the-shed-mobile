// Upgrades: the two stronger skills a class skill opens at rank 10 (Daniel,
// 8 Dec 2026; docs/plains/DESIGN.md "Plan: upgrades", docs/adr/0026). This PR
// has the Mage's first pair, Triple Claw and Fireball, from Twin Claw.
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
const MAXED: LearnedJobSkills = [{ id: "twinclaw", level: 10 }];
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
    // A class still has three class skills: upgrades aren't among them.
    expect(skillsOfJob("mage")).toEqual(["twinclaw", "blink", "groupheal"]);
    // Every upgrade comes from a skill of its own class.
    for (const id of JOB_SKILL_IDS) {
      const from = upgradeFrom(id);
      if (from !== undefined) expect(jobSkillRow(from).job).toBe(jobSkillRow(id).job);
    }
  });

  test("an upgrade is locked until its skill is at rank 10, then open, then one is taken and the other closed for good", () => {
    expect(upgradeState([{ id: "twinclaw", level: 9 }], "tripleclaw")).toBe("locked");
    expect(upgradeState([], "fireball")).toBe("locked");
    expect(upgradeState(MAXED, "tripleclaw")).toBe("open");
    expect(upgradeState(MAXED, "fireball")).toBe("open");
    expect(upgradeState(TRIPLE, "tripleclaw")).toBe("taken");
    expect(upgradeState(TRIPLE, "fireball")).toBe("closed");
    expect(upgradeState(TRIPLE, "twinclaw")).toBeNull();
  });

  test("taking an upgrade costs a class point, as does each rank after; the other of the pair can never be raised", () => {
    // Lv. 17 has 10 points, all in Twin Claw: nothing left to take an upgrade with.
    expect(jobPoints(17)).toBe(10);
    expect(canRaiseJobSkill(17, "mage", MAXED, "tripleclaw")).toBe(false);
    expect(canRaiseJobSkill(18, "mage", MAXED, "tripleclaw")).toBe(true);
    expect(canRaiseJobSkill(18, "mage", MAXED, "fireball")).toBe(true);
    expect(canRaiseJobSkill(30, "mage", [{ id: "twinclaw", level: 9 }], "tripleclaw")).toBe(false);
    expect(canRaiseJobSkill(18, "warrior", MAXED, "tripleclaw")).toBe(false);
    const taken = raisedJobSkill(MAXED, "tripleclaw");
    expect(taken).toEqual(TRIPLE);
    expect(jobPointsSpent(taken)).toBe(11);
    expect(jobPointsLeft(18, taken)).toBe(0);
    expect(canRaiseJobSkill(30, "mage", taken, "fireball")).toBe(false);
    expect(canRaiseJobSkill(30, "mage", taken, "tripleclaw")).toBe(true);
    // Ten ranks: one upgrade maxed is 20 points, Lv. 27.
    const full: LearnedJobSkills = [...MAXED, { id: "tripleclaw", level: JOB_SKILL_MAX }];
    expect(jobPointsSpent(full)).toBe(20);
    expect(jobPoints(27)).toBe(20);
    expect(canRaiseJobSkill(30, "mage", full, "tripleclaw")).toBe(false);
  });

  test("the skills badge counts class points only while some class skill or upgrade can still take one (the cap at 50 leaves points over)", () => {
    // A Warrior's go into its upgrades (the fifth round), until the points run out.
    const warriorMaxed: LearnedJobSkills = skillsOfJob("warrior").map((id) => ({ id, level: JOB_SKILL_MAX }));
    expect(jobPointsLeft(38, warriorMaxed)).toBe(1);
    expect(jobSkillsWaiting(38, "warrior", warriorMaxed)).toBe(1);
    expect(jobSkillsWaiting(38, "warrior", warriorMaxed.slice(0, 2))).toBe(11);
    // With an upgrade taken from each skill and every one at the top rank, the points left have nowhere to go.
    const warriorDone: LearnedJobSkills = [...warriorMaxed, ...(["crushingblow", "trample", "fortress"] as const).map((id) => ({ id, level: JOB_SKILL_MAX }))];
    expect(jobSkillsWaiting(50, "warrior", warriorDone)).toBe(0);
    // An Archer's go into its upgrades (the third round), until the points run out.
    const archerMaxed: LearnedJobSkills = skillsOfJob("archer").map((id) => ({ id, level: JOB_SKILL_MAX }));
    expect(jobSkillsWaiting(38, "archer", archerMaxed)).toBe(1);
    expect(jobSkillsWaiting(50, "archer", archerMaxed)).toBe(13);
    expect(jobSkillsWaiting(50, "archer", [...archerMaxed, { id: "tripleshot", level: JOB_SKILL_MAX }, { id: "pinningshot", level: 3 }])).toBe(0);
    const mageSkills: LearnedJobSkills = skillsOfJob("mage").map((id) => ({ id, level: JOB_SKILL_MAX }));
    expect(jobSkillsWaiting(41, "mage", mageSkills)).toBe(4);
    const mageHalfway: LearnedJobSkills = [...mageSkills, { id: "tripleclaw", level: 5 }];
    expect(jobSkillsWaiting(50, "mage", mageHalfway)).toBe(8);
    const mageDone: LearnedJobSkills = [...mageSkills, { id: "tripleclaw", level: JOB_SKILL_MAX }];
    expect(jobPointsLeft(50, mageDone)).toBe(3);
    // Blink's and Group Heal's upgrades (the second round) can still take the Mage's last points.
    expect(jobSkillsWaiting(50, "mage", mageDone)).toBe(3);
    expect(jobSkillsWaiting(50, "mage", [...mageDone, { id: "warp", level: 3 }])).toBe(0);
    expect(jobSkillsWaiting(39, "mage", mageDone)).toBe(0);
  });

  test("Lv. 65 gives 58 class points, two short of filling three skills and an upgrade of each; the cap at 75 gives 68, so from Lv. 67 points have nothing to buy and nothing says they wait (The Metro's plan, \"Picked\" 1)", () => {
    expect([jobPoints(50), jobPoints(65), jobPoints(67), jobPoints(MAX_LEVEL)]).toEqual([43, 58, 60, 68]);
    const full: LearnedJobSkills = [...skillsOfJob("mage"), ...(["tripleclaw", "warp", "guardianlight"] as const)].map((id) => ({ id, level: JOB_SKILL_MAX }));
    expect(jobPointsSpent(full) - jobPoints(65)).toBe(2);
    expect(jobPointsLeft(MAX_LEVEL, full)).toBe(8);
    // The 8 spare points show nowhere: not on the badge, not on the Skills card's pill (Fable on #960).
    expect(jobSkillsWaiting(MAX_LEVEL, "mage", full)).toBe(0);
    expect(jobPointsToSpend(MAX_LEVEL, "mage", full)).toBe(0);
    expect(jobPointsToSpend(MAX_LEVEL, "mage", [])).toBe(60);
    expect(jobPointsToSpend(65, "mage", [])).toBe(58);
    const mageSkills: LearnedJobSkills = skillsOfJob("mage").map((id) => ({ id, level: JOB_SKILL_MAX }));
    expect(jobSkillsWaiting(65, "mage", mageSkills)).toBe(28);
    expect(jobSkillsWaiting(MAX_LEVEL, "mage", mageSkills)).toBe(30);
  });
});

describe("how upgrades are saved (ADR 0026)", () => {
  test("upgrades are read from their own field, after the class skills", () => {
    expect(classLearnedOf(MAXED, [{ id: "tripleclaw", level: 4 }], "mage")).toEqual([...MAXED, { id: "tripleclaw", level: 4 }]);
    expect(savedLearned([...MAXED, { id: "blink", level: 2 }, { id: "tripleclaw", level: 4 }])).toEqual({ jobSkills: [...MAXED, { id: "blink", level: 2 }], jobUpgrades: [{ id: "tripleclaw", level: 4 }] });
    expect(savedLearned(MAXED)).toEqual({ jobSkills: MAXED, jobUpgrades: [] });
  });

  test("a saved upgrade counts only for its class, with its skill at rank 10, and one for each skill", () => {
    expect(classLearnedOf([{ id: "twinclaw", level: 9 }], [{ id: "tripleclaw", level: 1 }], "mage")).toEqual([{ id: "twinclaw", level: 9 }]);
    expect(classLearnedOf(MAXED, [{ id: "tripleclaw", level: 1 }, { id: "fireball", level: 3 }], "mage")).toEqual(TRIPLE);
    expect(classLearnedOf(MAXED, [{ id: "tripleclaw", level: 1 }], "archer")).toEqual([]);
    expect(classLearnedOf(MAXED, [{ id: "tripleclaw", level: 1 }], undefined)).toEqual([]);
    expect(classLearnedOf(MAXED, [{ id: "tripleclaw", level: 99 }], "mage")).toEqual([...MAXED, { id: "tripleclaw", level: 10 }]);
    expect(classLearnedOf(MAXED, [{ id: "meteor", level: 1 }, { id: "blink", level: 2 }, null, "x"], "mage")).toEqual(MAXED);
    expect(classLearnedOf(MAXED, "nonsense", "mage")).toEqual(MAXED);
    // An upgrade id put in the class skills field isn't a class skill.
    expect(classLearnedOf([...MAXED, { id: "fireball", level: 5 }], undefined, "mage")).toEqual(MAXED);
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
  test("Triple Claw: three claws of 110% at 6 s, to 155% at 5.1 s, 0.1 s less each rank", () => {
    expect(jobSkillRow("tripleclaw").hitsAtMs).toHaveLength(3);
    expect(jobDamageShare("tripleclaw", 1)).toBe(1.1);
    expect(jobDamageShare("tripleclaw", 10)).toBe(1.55);
    for (let rank = 1; rank <= 10; rank++) expect(jobCooldownOf("tripleclaw", rank)).toBe(6000 - 100 * (rank - 1));
    expect(jobSkillNumbers("tripleclaw", 1)).toBe("3 x 110% damage, 4.5 units away, 6 s cooldown");
    expect(jobSkillNumbers("tripleclaw", 10)).toBe("3 x 155% damage, 4.5 units away, 5.1 s cooldown");
  });

  test("Fireball: 310% on its target and 120% within 1.5 units, to 410% and 260% within 2.0, at 5.5 s", () => {
    expect(jobDamageShare("fireball", 1)).toBe(3.1);
    expect(jobSplashShare("fireball", 1)).toBe(1.2);
    expect(jobRadius("fireball", 1)).toBe(1.5);
    expect(jobDamageShare("fireball", 10)).toBeCloseTo(4.1, 3);
    expect(jobSplashShare("fireball", 10)).toBeCloseTo(2.6, 3);
    expect(jobRadius("fireball", 10)).toBeCloseTo(2, 3);
    for (let rank = 1; rank <= 10; rank++) {
      expect(jobCooldownOf("fireball", rank)).toBe(5500);
      // The monsters around the target always take less than it does, and more each rank.
      expect(jobSplashShare("fireball", rank)).toBeLessThan(jobDamageShare("fireball", rank));
      if (rank > 1) expect(jobSplashShare("fireball", rank)).toBeGreaterThan(jobSplashShare("fireball", rank - 1));
    }
    expect(jobSkillNumbers("fireball", 1)).toBe("310% damage, 120% to others within 1.5 units, 4.5 units away, 5.5 s cooldown");
    expect(jobSkillNumbers("fireball", 10)).toBe("410% damage, 260% to others within 2.0 units, 4.5 units away, 5.5 s cooldown");
  });
});

describe("balance (Daniel, 8 Dec: \"lvl1 of both is higher dmg than lvl10 of twin claw\")", () => {
  const today = sustainedDps("mage", 10);

  test("rank 1 of each upgrade does more in one cast than Twin Claw at rank 10", () => {
    expect(aCast("twinclaw", 10)).toBeCloseTo(2.9, 9);
    expect(aCast("tripleclaw", 1)).toBeCloseTo(3.3, 9);
    expect(aCast("fireball", 1)).toBeCloseTo(3.1, 9);
    for (const id of upgradesOf("twinclaw")) expect(aCast(id, 1)).toBeGreaterThan(aCast("twinclaw", 10));
  });

  test("over a fight Fireball at rank 1 is ahead, and Triple Claw level: the tie Daniel accepted (\"start at 330% 6s\")", () => {
    const fire = sustainedDps("mage", 10, { id: "fireball", rank: 1 });
    expect(fire).toBeGreaterThan(today);
    const triple = sustainedDps("mage", 10, { id: "tripleclaw", rank: 1 });
    // Level, not behind: within a tenth of a percent of Twin Claw at rank 10 (the third claw costs a basic attack's time).
    expect(Math.abs(triple / today - 1)).toBeLessThan(0.001);
    // And the two upgrades start level with each other on one monster, within a fifth of a percent.
    expect(Math.abs(fire / triple - 1)).toBeLessThan(0.002);
    // From rank 2 it is ahead, and each rank is more than the last.
    for (let rank = 2; rank <= 10; rank++) {
      expect(sustainedDps("mage", 10, { id: "tripleclaw", rank })).toBeGreaterThan(today);
      expect(sustainedDps("mage", 10, { id: "tripleclaw", rank })).toBeGreaterThan(sustainedDps("mage", 10, { id: "tripleclaw", rank: rank - 1 }));
      expect(sustainedDps("mage", 10, { id: "fireball", rank })).toBeGreaterThan(sustainedDps("mage", 10, { id: "fireball", rank: rank - 1 }));
    }
  });

  test("a maxed Triple Claw lifts the Mage about 25% (Daniel: \"make all the gains around 25%\"): within 3 points", () => {
    const gain = sustainedDps("mage", 10, { id: "tripleclaw", rank: 10 }) / today - 1;
    expect(gain).toBeGreaterThan(0.22);
    expect(gain).toBeLessThan(0.28);
  });

  test("Fireball gains less on one monster than Triple Claw from rank 2: its extra is the burst", () => {
    for (let rank = 1; rank <= 10; rank++) {
      if (rank > 1) expect(sustainedDps("mage", 10, { id: "fireball", rank })).toBeLessThan(sustainedDps("mage", 10, { id: "tripleclaw", rank }));
      // On a pack of three it is ahead of Triple Claw from rank 1.
      expect(aCast("fireball", rank) + 2 * jobSplashShare("fireball", rank)).toBeGreaterThan(aCast("tripleclaw", rank));
    }
  });

  test("an upgrade only changes the class it belongs to, and no upgrade leaves today's numbers as they were", () => {
    expect(sustainedDps("archer", 10, { id: "tripleclaw", rank: 10 })).toBe(sustainedDps("archer", 10));
    expect(sustainedDps("mage", 10, { id: "twinclaw", rank: 1 })).toBe(today);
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
    // Both step 0.25 the same way just before it lands: still 1.375 apart, inside the 1.5 burst.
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
    expect(on(target)).toMatchObject({ skill: "fireball", burst: 1.5 });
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

  test("the smaller hit is its rank's share of a weapon hit: about 120% at rank 1 and 260% at rank 10 of what 100% does", () => {
    const share = (level: number) => {
      const field = mage([...MAXED, { id: "fireball", level }]);
      const [target, near] = slimes(field, [{ x: 4, z: 0 }, { x: 4, z: 1 }]);
      field.fighters.me.lockedOn = target.id;
      askCast(field, "me", "fireball", "cast", null);
      const hits = ofKind([...run(field, STEP_MS), ...run(field, 700)], "hit");
      return { target: hits.find((hit) => hit.monster === target.id)?.damage ?? 0, near: hits.find((hit) => hit.monster === near.id)?.damage ?? 0 };
    };
    const one = share(1);
    const ten = share(10);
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

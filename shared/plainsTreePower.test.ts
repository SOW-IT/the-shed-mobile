import { describe, expect, test } from "vitest";
import { MONSTERS, MONSTERS_BEFORE, treePower, type MonsterKind } from "./plains";
import { hitGrowth } from "./plainsGear";
import { basicDpsOf, JOB_IDS, JOB_SKILL_MAX, jobPoints, jobSkillRow, OLD_JOB_SKILL_MAX, opensAtOf, skillLineDps, skillsOfJob, upgradesOf, type Job, type JobSkillId, type RankReader } from "./plainsJobs";
import { longerCooldown } from "./plainsSkills";

/**
 * The tree's power (docs/plains/plans/skills-layer3.md, "Monster HP" and "Phased"), worked out again from the skill
 * table: at each level, each class spends its points the best way on one monster (a class skill to rank 5 opens its
 * upgrades; one upgrade a skill, as the game allows), and the average class's best over a reading of the same table
 * is the tree's power at that level. Basic attacks and skills add up apart (`skillLineDps`), so the best build is a
 * knapsack over the three skills.
 */
type Scale = readonly [number, number] | undefined;
const round4 = (n: number) => Math.round(n * 10000) / 10000;
const readerOf = (value: (scale: Scale, rank: number) => number): RankReader => ({
  share: (id, rank) => value(jobSkillRow(id).damage, rank),
  cooldownMs: (id, rank) => longerCooldown(value(jobSkillRow(id).cooldownMs, rank)),
  critChance: (id, rank) => (jobSkillRow(id).critChance ? value(jobSkillRow(id).critChance, rank) : undefined),
});
/** Ranks 1 to 5 without the top rank's 10% (rank r reads the table's old rank 2r). */
const WITHOUT_TOP_BONUS = readerOf((scale, rank) => (scale ? round4(scale[0] + scale[1] * (rank * 2 - 1)) : 0));
/** Before 17 Dec 2026: ranks 1 to 10 read the table as written, upgrades opening at 10. */
const RANKS_TO_10 = readerOf((scale, rank) => (scale ? round4(scale[0] + scale[1] * (rank - 1)) : 0));

/** `layer3`: whether the class's layer 3s (one under each upgrade, opened at its rank 5) may be bought, where it has them. */
/**
 * `level`: the fighter's, when a fourth class skill (from Lv. 20, with its upgrades and layer 3s) may be bought as well;
 * left out, it isn't, as for the 15% rule, which is held before the fourth skill (section 5).
 */
const bestDps = (job: Job, points: number, top: number, read?: RankReader, layer3 = true, level = 0) => {
  const basic = basicDpsOf(job);
  // What a skill adds: its own damage, less the swings it costs.
  const adds = (id: JobSkillId, rank: number) => {
    const line = skillLineDps(job, id, rank, read);
    return line.dps - basic * line.busy;
  };
  let best = new Map<number, number>([[0, 0]]);
  for (const skill of skillsOfJob(job).filter((id) => opensAtOf(id) === 0 || (layer3 && level >= opensAtOf(id)))) {
    const choices: [number, number][] = [[0, 0]];
    for (let rank = 1; rank <= top; rank++) choices.push([rank, adds(skill, rank)]);
    for (const upgrade of upgradesOf(skill)) {
      for (let rank = 1; rank <= top; rank++) choices.push([top + rank, adds(upgrade, rank)]);
      // A layer 3 takes its upgrade's place on the ring: what it adds is its own line, not the upgrade's too.
      if (layer3) for (const third of upgradesOf(upgrade)) for (let rank = 1; rank <= top; rank++) choices.push([2 * top + rank, adds(third, rank)]);
    }
    const next = new Map<number, number>();
    for (const [spent, sum] of best) {
      for (const [cost, more] of choices) {
        if (spent + cost <= points) next.set(spent + cost, Math.max(next.get(spent + cost) ?? -Infinity, sum + more));
      }
    }
    best = next;
  }
  return basic + Math.max(...best.values());
};
const HIGHEST = Math.max(...(Object.keys(MONSTERS) as MonsterKind[]).map((kind) => MONSTERS[kind].level));
/** The plan's figures for the tree's power once all ten PRs are in (docs/plains/plans/skills-layer3.md, "Monster HP"). */
const FINAL_FIGURES: readonly (readonly [number, number])[] = [[20, 1.15], [30, 1.3], [45, 1.4], [75, 1.42]];
/** The plan's lobster (Lv. 16) with all ten PRs in: 385 → 1,141, which puts its curve at about 1.05 there. */
const PLAN_LOBSTER = 1141;
/**
 * The plan's curve at every level: 1 until class skills (Lv. 10), then straight lines through the lobster's level and
 * the plan's figures, holding at 1.42 past Lv. 75.
 */
const finalCurve = (level: number) => {
  const lobster = MONSTERS_BEFORE.lobster;
  const points: readonly (readonly [number, number])[] = [[10, 1], [lobster.level, PLAN_LOBSTER / (lobster.hp * hitGrowth(lobster.level))], ...FINAL_FIGURES];
  if (level <= points[0][0]) return 1;
  for (let i = 1; i < points.length; i++) {
    const [from, at] = points[i - 1];
    const [to, next] = points[i];
    if (level <= to) return at + ((next - at) * (level - from)) / (to - from);
  }
  return points[points.length - 1][1];
};
const averageOver = (ratio: (job: Job) => number) => JOB_IDS.reduce((sum, job) => sum + ratio(job), 0) / JOB_IDS.length;

describe("the tree's power", () => {
  test("the model gives section 5's rank-5 column at Lv. 75, today's tree with every skill at the new rank 5 over the old rank 10", () => {
    const at75 = Object.fromEntries(JOB_IDS.map((job) => [job, [bestDps(job, jobPoints(75), JOB_SKILL_MAX, undefined, false), bestDps(job, jobPoints(75), OLD_JOB_SKILL_MAX, RANKS_TO_10, false)].map((dps) => Math.round(dps * 100) / 100)]));
    expect(at75).toEqual({ mage: [2.35, 2.09], archer: [2.62, 2.27], rogue: [2.77, 2.57], warrior: [2.41, 2.2] });
  });

  test("PRs 2 to 6: at every level the table is the best build with the top rank's 10% and every class's layer 3 over the best of the tree before any, held to the plan's final curve, and never below a lower level's", () => {
    let highest = 1;
    for (let level = 1; level <= HIGHEST; level++) {
      const points = jobPoints(level);
      const power = points === 0 ? 1 : averageOver((job) => bestDps(job, points, JOB_SKILL_MAX, undefined, true, level) / bestDps(job, points, JOB_SKILL_MAX, WITHOUT_TOP_BONUS, false));
      // The model dips where a class can first afford a layer 3 and not yet much else (Lv. 21 to 23 with the Warrior's):
      // a monster never gets lighter as the levels rise (Fable on #1023).
      highest = Math.max(highest, Math.min(Math.round(power * 100) / 100, Math.floor(finalCurve(level) * 100) / 100));
      expect(treePower(level), `Lv. ${level}`).toBe(highest);
    }
  });

  test("the Mage's fourth skill (PR 7) adds about 10.5% for the Mage at Lv. 75, from Lv. 20: 1.26 there goes to 1.3", () => {
    const points = jobPoints(75);
    const withOrb = bestDps("mage", points, JOB_SKILL_MAX, undefined, true, 75);
    expect(Math.round((withOrb / bestDps("mage", points, JOB_SKILL_MAX)) * 1000) / 1000).toBe(1.105);
    expect(Math.round(withOrb * 100) / 100).toBe(2.97);
    // Not before Lv. 20: at Lv. 19 the Mage's best is its layer 3 build alone.
    expect(bestDps("mage", jobPoints(19), JOB_SKILL_MAX, undefined, true, 19)).toBe(bestDps("mage", jobPoints(19), JOB_SKILL_MAX));
    // 1.3 then; PR 8's Hawk Companion takes it on to 1.34 (below).
    expect(treePower(75)).toBeGreaterThanOrEqual(1.3);
  });

  test("the Archer's fourth skill (PR 8) adds about 15% for the Archer at Lv. 75, from Lv. 20: the plan's 3.36", () => {
    const points = jobPoints(75);
    const withHawk = bestDps("archer", points, JOB_SKILL_MAX, undefined, true, 75);
    // The mark counted on all the Archer's damage on its monster for its real hold (Fable on #1026), that damage being
    // their best three-skill build, layer 3s in (`topThreeDps`, PR 9; PR 8 counted the three skills alone, 12%).
    expect(Math.round((withHawk / bestDps("archer", points, JOB_SKILL_MAX)) * 1000) / 1000).toBe(1.153);
    expect(Math.round(withHawk * 100) / 100).toBe(3.37);
    expect(bestDps("archer", jobPoints(19), JOB_SKILL_MAX, undefined, true, 19)).toBe(bestDps("archer", jobPoints(19), JOB_SKILL_MAX));
    expect(treePower(75)).toBeGreaterThanOrEqual(1.34);
  });

  test("the Rogue's fourth skill (PR 9) adds about 14% for the Rogue at Lv. 75, from Lv. 20: the plan's 3.52; 1.39 at the top", () => {
    const points = jobPoints(75);
    const withShadows = bestDps("rogue", points, JOB_SKILL_MAX, undefined, true, 75);
    expect(Math.round((withShadows / bestDps("rogue", points, JOB_SKILL_MAX)) * 1000) / 1000).toBe(1.138);
    expect(Math.round(withShadows * 100) / 100).toBe(3.61);
    expect(bestDps("rogue", jobPoints(19), JOB_SKILL_MAX, undefined, true, 19)).toBe(bestDps("rogue", jobPoints(19), JOB_SKILL_MAX));
    // 1.39 then; PR 10's Leap takes it on to 1.42 (below).
    expect(treePower(75)).toBeGreaterThanOrEqual(1.39);
  });

  test("the Warrior's fourth skill (PR 10) adds about 12% for the Warrior at Lv. 75, from Lv. 20: the plan's 3.09; 1.42 at the top", () => {
    const points = jobPoints(75);
    const withLeap = bestDps("warrior", points, JOB_SKILL_MAX, undefined, true, 75);
    // Aftershock's two rings on the one monster its landing holds there, at its cooldown with the hold.
    expect(Math.round((withLeap / bestDps("warrior", points, JOB_SKILL_MAX)) * 1000) / 1000).toBe(1.117);
    expect(Math.round(withLeap * 100) / 100).toBe(3.05);
    expect(bestDps("warrior", jobPoints(19), JOB_SKILL_MAX, undefined, true, 19)).toBe(bestDps("warrior", jobPoints(19), JOB_SKILL_MAX));
    expect([treePower(60), treePower(61), treePower(75), treePower(90)]).toEqual([1.4, 1.41, 1.42, 1.42]);
  });

  test("monster HP never falls from one level to the next", () => {
    for (let level = 2; level <= HIGHEST + 1; level++) expect(treePower(level), `Lv. ${level}`).toBeGreaterThanOrEqual(treePower(level - 1));
  });

  test("no level's monsters grow past the plan's curve for all ten PRs, at any level (Fable on #1003: Lv. 12 to 19 were over it)", () => {
    for (let level = 1; level <= HIGHEST + 1; level++) expect(treePower(level), `Lv. ${level}`).toBeLessThanOrEqual(finalCurve(level));
    expect(MONSTERS.lobster.hp, "the plan's lobster with all ten PRs in").toBeLessThanOrEqual(PLAN_LOBSTER);
  });

  test("the Mage's layer 3 (PR 3) adds a quarter of the Mage's gain: about 14% for the Mage at Lv. 75, so 1.11 there goes to 1.15", () => {
    const points = jobPoints(75);
    const mageGain = bestDps("mage", points, JOB_SKILL_MAX) / bestDps("mage", points, JOB_SKILL_MAX, undefined, false);
    expect(Math.round(mageGain * 100) / 100).toBe(1.14);
    const before = averageOver((job) => bestDps(job, points, JOB_SKILL_MAX, undefined, false) / bestDps(job, points, JOB_SKILL_MAX, WITHOUT_TOP_BONUS, false));
    expect(Math.round(before * 100) / 100).toBe(1.11);
  });

  test("the Archer's layer 3 (PR 4) adds about 11.5% for the Archer at Lv. 75", () => {
    const points = jobPoints(75);
    const archerGain = bestDps("archer", points, JOB_SKILL_MAX) / bestDps("archer", points, JOB_SKILL_MAX, undefined, false);
    expect(Math.round(archerGain * 1000) / 1000).toBe(1.115);
  });

  test("the Rogue's layer 3 (PR 5) adds about 14.5% for the Rogue at Lv. 75 (the plan's 2.78 to 3.17 is 14%)", () => {
    const points = jobPoints(75);
    const rogueGain = bestDps("rogue", points, JOB_SKILL_MAX) / bestDps("rogue", points, JOB_SKILL_MAX, undefined, false);
    expect(Math.round(rogueGain * 1000) / 1000).toBe(1.145);
    expect(Math.round(bestDps("rogue", points, JOB_SKILL_MAX) * 100) / 100).toBe(3.18);
  });

  test("the Warrior's layer 3 (PR 6) adds about 13.7% for the Warrior at Lv. 75 (the plan's 2.41 to 2.76 is 15%), so 1.23 there goes to 1.26", () => {
    const points = jobPoints(75);
    const warrior = bestDps("warrior", points, JOB_SKILL_MAX);
    expect(Math.round((warrior / bestDps("warrior", points, JOB_SKILL_MAX, undefined, false)) * 1000) / 1000).toBe(1.137);
    expect(Math.round(warrior * 100) / 100).toBe(2.74);
    // 1.26 then; PR 7's Arcane Orb takes it on to 1.3 (below).
    expect(treePower(75)).toBeGreaterThanOrEqual(1.26);
  });

  // The plan's section 7 asks each build PR to keep every class's best full build within 15% of the strongest after PR 1
  // (section 5, "The 15% rule"). One monster here; the plan's pack figures (Mage 5.30, the cap 5.60) come from its own
  // crowd-of-three model, which the code doesn't carry (Fable on #1013).
  test("the 15% rule: at every level, no class's best build with its layer 3 is over 15% past the strongest build without any", () => {
    for (let level = 10; level <= HIGHEST; level++) {
      const points = jobPoints(level);
      const strongest = Math.max(...JOB_IDS.map((job) => bestDps(job, points, JOB_SKILL_MAX, undefined, false)));
      for (const job of JOB_IDS) expect(bestDps(job, points, JOB_SKILL_MAX) / strongest, `${job} at Lv. ${level}`).toBeLessThanOrEqual(1.15);
    }
    // At Lv. 75 the Rogue's 3.18 with its layer 3 is the strongest, 14.5% past its own 2.77 without, the strongest
    // without any. The Archer's 2.93 is 8% under it and the Mage's 2.69 15%. Twin Shadows' two primed stabs count (what
    // they add over a rank-5 Shadow Step's one), so the Rogue's three damage lines share the 15%: each of its layer 3s
    // adds about 0.17 weapon hits a second over its upgrade at rank 5 (Fable on #1020; plainsRogueLayer3.test.ts).
    const points = jobPoints(75);
    const rogue = bestDps("rogue", points, JOB_SKILL_MAX);
    const strongestWithout = Math.max(...JOB_IDS.map((job) => bestDps(job, points, JOB_SKILL_MAX, undefined, false)));
    expect(strongestWithout).toBe(bestDps("rogue", points, JOB_SKILL_MAX, undefined, false));
    expect(Math.round((rogue / strongestWithout) * 1000) / 1000).toBe(1.145);
    expect(Math.round(bestDps("mage", points, JOB_SKILL_MAX) * 100) / 100).toBe(2.69);
    expect(Math.round(bestDps("archer", points, JOB_SKILL_MAX) * 100) / 100).toBe(2.93);
  });

  test("the plan's curve goes through its own figures, and the cap bites only where the top rank's 10% runs ahead", () => {
    for (const [level, power] of FINAL_FIGURES) expect(finalCurve(level), `Lv. ${level}`).toBeCloseTo(power, 6);
    expect(finalCurve(MONSTERS_BEFORE.lobster.level)).toBeCloseTo(PLAN_LOBSTER / (MONSTERS_BEFORE.lobster.hp * hitGrowth(MONSTERS_BEFORE.lobster.level)), 6);
    expect([12, 13, 14, 15, 16, 17].map(treePower)).toEqual([1.01, 1.02, 1.03, 1.04, 1.05, 1.07]);
  });
});


import { describe, expect, test } from "vitest";
import { MONSTERS, treePower, type MonsterKind } from "./plains";
import { basicDpsOf, JOB_IDS, JOB_SKILL_MAX, jobPoints, jobSkillRow, OLD_JOB_SKILL_MAX, skillLineDps, skillsOfJob, upgradesOf, type Job, type JobSkillId, type RankReader } from "./plainsJobs";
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

const bestDps = (job: Job, points: number, top: number, read?: RankReader) => {
  const basic = basicDpsOf(job);
  // What a skill adds: its own damage, less the swings it costs.
  const adds = (id: JobSkillId, rank: number) => {
    const line = skillLineDps(job, id, rank, read);
    return line.dps - basic * line.busy;
  };
  let best = new Map<number, number>([[0, 0]]);
  for (const skill of skillsOfJob(job)) {
    const choices: [number, number][] = [[0, 0]];
    for (let rank = 1; rank <= top; rank++) choices.push([rank, adds(skill, rank)]);
    for (const upgrade of upgradesOf(skill)) for (let rank = 1; rank <= top; rank++) choices.push([top + rank, adds(upgrade, rank)]);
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
const averageOver = (ratio: (job: Job) => number) => JOB_IDS.reduce((sum, job) => sum + ratio(job), 0) / JOB_IDS.length;

describe("the tree's power", () => {
  test("the model gives section 5's rank-5 column at Lv. 75, today's tree with every skill at the new rank 5 over the old rank 10", () => {
    const at75 = Object.fromEntries(JOB_IDS.map((job) => [job, [bestDps(job, jobPoints(75), JOB_SKILL_MAX), bestDps(job, jobPoints(75), OLD_JOB_SKILL_MAX, RANKS_TO_10)].map((dps) => Math.round(dps * 100) / 100)]));
    expect(at75).toEqual({ mage: [2.35, 2.09], archer: [2.62, 2.27], rogue: [2.77, 2.57], warrior: [2.41, 2.2] });
  });

  test("PR 2 counts the top rank's 10% alone: at every level the table is the best build with it over the best without it", () => {
    const highest = Math.max(...(Object.keys(MONSTERS) as MonsterKind[]).map((kind) => MONSTERS[kind].level));
    for (let level = 1; level <= highest; level++) {
      const points = jobPoints(level);
      const power = points === 0 ? 1 : averageOver((job) => bestDps(job, points, JOB_SKILL_MAX) / bestDps(job, points, JOB_SKILL_MAX, WITHOUT_TOP_BONUS));
      expect(treePower(level), `Lv. ${level}`).toBe(Math.round(power * 100) / 100);
    }
  });

  test("no level's monsters grow past the doc's figures for all ten PRs (1.15 at Lv. 20, 1.30 at 30, 1.40 at 45, 1.42 at 75)", () => {
    for (const [level, most] of [[20, 1.15], [30, 1.3], [45, 1.4], [75, 1.42]]) expect(treePower(level)).toBeLessThanOrEqual(most);
  });
});

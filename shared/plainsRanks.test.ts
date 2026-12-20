import { describe, expect, test } from "vitest";
import {
  classLearnedOf,
  guardOf,
  JOB_SKILL_MAX,
  jobCooldownOf,
  jobDamageShare,
  jobDistance,
  jobSkillsWaiting,
  OLD_JOB_SKILL_MAX,
  oldRankOf,
  oldUnits,
  rankFromOld,
  ranksBackOf,
} from "./plainsJobs";

// Class skills top out at rank 5 (Daniel, 17 Dec 2026, round 1 Q1 of docs/plains/plans/skills-layer3.md): rank r is
// the old rank 2r, and rank 5 also does 10% more with a 10% shorter cooldown than the old rank 10.

describe("ranks 1 to 5", () => {
  test("the top rank is 5, and each rank reads the old rank twice it", () => {
    expect(JOB_SKILL_MAX).toBe(5);
    expect(OLD_JOB_SKILL_MAX).toBe(10);
    // Blink: 2.45 units at old rank 1, 0.105 more a rank (70% of 3.5 and 0.15 since 20 Dec 2026); nothing but damage,
    // heals, guards and cooldowns gets the bonus.
    expect([1, 2, 3, 4, 5].map((rank) => jobDistance("blink", rank))).toEqual([2.555, 2.765, 2.975, 3.185, 3.395]);
    // Past the top reads as the top.
    expect(jobDistance("blink", 10)).toBe(3.395);
  });

  // Q1 rounded the cooldowns from today's: 10% off the old rank 10's before `longerCooldown` gives 4.9 s and 18.1 s.
  test("Q1's examples at rank 5: Twin Claw 2 x 160% every 4.9 s, Triple Stab 3 x 185% every 5.9 s, Iron Wall 43% for 9.6 s every 18.1 s", () => {
    expect(Math.round(jobDamageShare("twinclaw", 5) * 100)).toBe(160);
    expect(jobCooldownOf("twinclaw", 5)).toBe(4900);
    expect(Math.round(jobDamageShare("triplestab", 5) * 100)).toBe(185);
    expect(jobCooldownOf("triplestab", 5)).toBe(5900);
    expect(Math.round(guardOf("ironwall", 5).cut * 100)).toBe(43);
    expect(guardOf("ironwall", 5).ms).toBe(9570);
    expect(jobCooldownOf("ironwall", 5)).toBe(18100);
  });

  test("below the top no bonus: rank 4 is the old rank 8 exactly", () => {
    expect(jobDamageShare("twinclaw", 4)).toBeCloseTo(1.35, 9);
    expect(jobCooldownOf("twinclaw", 4)).toBe(6000);
  });
});

describe("what a class learned, saved two ways", () => {
  const OLD_SKILLS = [{ id: "twinclaw", level: 10 }, { id: "blink", level: 7 }, { id: "groupheal", level: 3 }];
  const OLD_UPGRADES = [{ id: "tripleclaw", level: 6 }];

  test("old lists in ranks 1 to 10 cap each rank at 5; the ranks above 5 come back", () => {
    expect(classLearnedOf(OLD_SKILLS, OLD_UPGRADES, "mage", undefined)).toEqual([
      { id: "twinclaw", level: 5 },
      { id: "blink", level: 5 },
      { id: "groupheal", level: 3 },
      { id: "tripleclaw", level: 5 },
    ]);
    expect(ranksBackOf(OLD_SKILLS, OLD_UPGRADES, "mage")).toBe(8);
  });

  test("in the old lists an upgrade counts only with its skill at the old top, 10", () => {
    expect(classLearnedOf([{ id: "twinclaw", level: 9 }], [{ id: "tripleclaw", level: 3 }], "mage", undefined)).toEqual([{ id: "twinclaw", level: 5 }]);
  });

  test("classRanks, once saved, wins over the old lists: ranks 1 to 5, an upgrade only with its skill at 5, no points back", () => {
    const ranks = [{ id: "twinclaw", level: 5 }, { id: "tripleclaw", level: 2 }, { id: "blink", level: 9 }, { id: "warp", level: 1 }];
    expect(classLearnedOf(OLD_SKILLS, OLD_UPGRADES, "mage", ranks)).toEqual([{ id: "twinclaw", level: 5 }, { id: "blink", level: 5 }, { id: "tripleclaw", level: 2 }, { id: "warp", level: 1 }]);
    expect(classLearnedOf([], [], "mage", [{ id: "twinclaw", level: 4 }, { id: "tripleclaw", level: 2 }])).toEqual([{ id: "twinclaw", level: 4 }]);
    expect(ranksBackOf(OLD_SKILLS, OLD_UPGRADES, "mage", ranks)).toBe(0);
    expect(classLearnedOf(OLD_SKILLS, OLD_UPGRADES, undefined, ranks)).toEqual([]);
  });

  test("older apps read rank r as 2r, and a rank they send halves back up", () => {
    expect(oldUnits([{ id: "twinclaw", level: 5 }, { id: "groupheal", level: 3 }, { id: "tripleclaw", level: 1 }])).toEqual({
      jobSkills: [{ id: "twinclaw", level: 10 }, { id: "groupheal", level: 6 }],
      jobUpgrades: [{ id: "tripleclaw", level: 2 }],
    });
    expect([1, 2, 3, 4, 5].map(oldRankOf)).toEqual([2, 4, 6, 8, 10]);
    expect([1, 2, 3, 9, 10].map(rankFromOld)).toEqual([1, 1, 2, 5, 5]);
  });

  test("a saved profile counts its points from classRanks: its old lists alone would read Cleave 2 as old rank 4 (the World's badge, Fable on #994)", () => {
    const classRanks = [{ id: "cleave", level: 2 }, { id: "rush", level: 1 }];
    const { jobSkills, jobUpgrades } = oldUnits(classRanks);
    // Lv. 12 has 5 class points; 3 are spent.
    expect(jobSkillsWaiting(12, "warrior", classLearnedOf(jobSkills, jobUpgrades, "warrior", classRanks))).toBe(2);
    expect(jobSkillsWaiting(12, "warrior", classLearnedOf(jobSkills, jobUpgrades, "warrior", undefined))).toBe(0);
  });
});

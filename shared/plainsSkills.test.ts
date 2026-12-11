import { describe, expect, test } from "vitest";
import { allMaxed, beginnerPoints, canRaise, cooldownOf, damageShare, isSkillId, learnedOf, pointsLeft, pointsSpent, raised, SKILL_IDS, SKILL_MAX, skillLevel, skillNumbers, slotsOf, type Learned } from "./plainsSkills";

describe("skill points", () => {
  test("a player has one beginner point a level from Lv. 1 up to Lv. 10", () => {
    expect(beginnerPoints(1)).toBe(1);
    expect(beginnerPoints(9)).toBe(9);
    expect(beginnerPoints(10)).toBe(10);
    expect(beginnerPoints(15)).toBe(10);
    expect(beginnerPoints(0)).toBe(1);
    expect(beginnerPoints(4.7)).toBe(4);
  });

  test("points spent are the levels learned, and what's left never goes below none", () => {
    const learned: Learned = [{ id: "dash", level: 2 }, { id: "heavy", level: 1 }];
    expect(pointsSpent(learned)).toBe(3);
    expect(pointsLeft(5, learned)).toBe(2);
    expect(pointsLeft(1, learned)).toBe(0);
  });

  test("every beginner skill is maxed at Lv. 9, and Lv. 10 caps beginner points at 10", () => {
    let learned: Learned = [];
    for (let level = 1; level <= 9; level++) {
      const id = SKILL_IDS.find((skill) => canRaise(level, learned, skill));
      expect(id).toBeDefined();
      learned = raised(learned, id ?? "heavy");
    }
    expect(allMaxed(learned)).toBe(true);
    expect(SKILL_IDS.every((id) => !canRaise(15, learned, id))).toBe(true);
    expect(pointsLeft(15, learned)).toBe(1);
  });

  test("a skill can't go past its top level, or be raised with no points", () => {
    const top: Learned = [{ id: "dash", level: SKILL_MAX }];
    expect(canRaise(15, top, "dash")).toBe(false);
    expect(raised(top, "dash")).toEqual(top);
    expect(canRaise(1, [{ id: "heavy", level: 1 }], "dash")).toBe(false);
    expect(canRaise(2, [{ id: "heavy", level: 1 }], "dash")).toBe(true);
  });
});

describe("learned skills", () => {
  test("learning keeps the order skills were first learned, and that order fills the slots", () => {
    let learned: Learned = [];
    learned = raised(learned, "pierce");
    learned = raised(learned, "dash");
    learned = raised(learned, "pierce");
    expect(learned).toEqual([{ id: "pierce", level: 2 }, { id: "dash", level: 1 }]);
    expect(slotsOf(learned)).toEqual(["pierce", "dash"]);
    expect(skillLevel(learned, "pierce")).toBe(2);
    expect(skillLevel(learned, "heavy")).toBe(0);
  });

  test("a saved list is cleaned: unknown ids, repeats, bad levels and non-arrays are dropped", () => {
    expect(learnedOf(undefined)).toEqual([]);
    expect(learnedOf({ heavy: 1 })).toEqual([]);
    expect(
      learnedOf([null, "dash", { id: "fly", level: 1 }, { id: "dash", level: 2.6 }, { id: "dash", level: 3 }, { id: "heavy", level: 9 }, { id: "pierce", level: 0 }, { id: "pierce", level: Number.NaN }, { id: "pierce" }]),
    ).toEqual([{ id: "dash", level: 2 }, { id: "heavy", level: SKILL_MAX }]);
    expect(isSkillId("dash")).toBe(true);
    expect(isSkillId(3)).toBe(false);
  });
});

describe("skill numbers", () => {
  test("Daniel's numbers (rounds 9 and 10, 4 Dec 2026)", () => {
    expect([1, 2, 3].map((level) => damageShare("heavy", level))).toEqual([1.2, 1.3, 1.4]);
    expect([1, 2, 3].map((level) => cooldownOf("heavy", level))).toEqual([10400, 9100, 7800]);
    expect([1, 2, 3].map((level) => cooldownOf("dash", level))).toEqual([13000, 10400, 7800]);
    expect([1, 2, 3].map((level) => damageShare("pierce", level))).toEqual([1.4, 1.6, 1.8]);
    expect([1, 2, 3].map((level) => cooldownOf("pierce", level))).toEqual([15600, 14300, 13000]);
    expect(damageShare("dash", 2)).toBe(0);
    expect(cooldownOf("dash", 0)).toBe(13000);
    expect(cooldownOf("dash", 7)).toBe(7800);
  });

  test("each level's numbers read as a line", () => {
    expect(skillNumbers("heavy", 2)).toBe("130% damage, 9.1 s cooldown");
    expect(skillNumbers("dash", 1)).toBe("2.5 units, 13 s cooldown");
    expect(skillNumbers("pierce", 3)).toBe("180% damage, 13 s cooldown");
  });
});

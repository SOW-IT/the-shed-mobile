import { describe, expect, test } from "vitest";
import { CLASS_TRAINERS, classNoticeDue, classNoticeLabel, classNoticeTitle, trainerColumns } from "./plainsClassNotice";
import { JOB_IDS, JOBS } from "./plainsJobs";

describe("the class advancement notice (Daniel, 7 Dec)", () => {
  test("shows from Lv. 10 for a beginner who hasn't taken a class quest", () => {
    expect(classNoticeDue({ level: 10 })).toBe(true);
    expect(classNoticeDue({ level: 30, classQuest: {} })).toBe(true);
    expect(classNoticeDue({ level: 12, classQuest: { accepted: {} } })).toBe(true);
    expect(classNoticeDue({ level: 12, classQuest: { killedAt: 5 } })).toBe(true);
  });

  test("not below Lv. 10, nor before the profile has loaded", () => {
    expect(classNoticeDue({ level: 9 })).toBe(false);
    expect(classNoticeDue({})).toBe(false);
    expect(classNoticeDue(null)).toBe(false);
    expect(classNoticeDue(undefined)).toBe(false);
  });

  test("goes once any class quest is accepted, or with a class", () => {
    for (const job of JOB_IDS) {
      expect(classNoticeDue({ level: 10, classQuest: { accepted: { [job]: 1 } } })).toBe(false);
      expect(classNoticeDue({ level: 10, job, classQuest: { doneAt: 1 } })).toBe(false);
    }
  });

  test("not after a class reset, which can choose again at any trainer", () => {
    expect(classNoticeDue({ level: 14, classQuest: { doneAt: 1 } })).toBe(false);
  });

  test("an unknown job counts as none", () => {
    expect(classNoticeDue({ level: 10, job: "bard" })).toBe(true);
  });

  test("one trainer per class: Josh Kim and Wilfred Teh in the Garden, Josh Quek and Sijin Yang in the Café", () => {
    expect(Object.fromEntries(JOB_IDS.map((job) => [job, [CLASS_TRAINERS[job].name, CLASS_TRAINERS[job].place]]))).toEqual({
      archer: ["Josh Kim", "garden"],
      rogue: ["Wilfred Teh", "garden"],
      warrior: ["Josh Quek", "cafe"],
      mage: ["Sijin Yang", "cafe"],
    });
    for (const job of JOB_IDS) expect(CLASS_TRAINERS[job].id).toBe(JOBS[job].npc);
  });

  test("the text names who to talk to for each class", () => {
    expect(classNoticeTitle("plains")).toBe("Lv. 10: go back to the Garden for class advancement");
    expect(classNoticeTitle("world")).toBe("Lv. 10: class advancement");
    expect(trainerColumns()).toEqual([
      { place: "Garden", trainers: ["Archer: Josh Kim", "Rogue: Wilfred Teh"] },
      { place: "Café", trainers: ["Warrior: Josh Quek", "Mage: Sijin Yang"] },
    ]);
    expect(classNoticeLabel("plains")).toBe(
      "Lv. 10: go back to the Garden for class advancement. Talk to Josh Kim to be an Archer, Wilfred Teh to be a Rogue, Josh Quek to be a Warrior or Sijin Yang to be a Mage. Josh Quek and Sijin Yang are in the Café."
    );
  });
});

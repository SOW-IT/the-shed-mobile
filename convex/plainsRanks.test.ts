import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";

// Class skills top out at rank 5 (17 Dec 2026, docs/plains/plans/skills-layer3.md): a profile saved in the old ranks
// 1 to 10 plays at the new ranks from the first read, and gives every rank above 5 back as a class point.

const ANNA = "anna@sow.org.au";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

type Row = Partial<Doc<"plainsProfiles">>;
const withProfile = async (fields: Row) => {
  const t = newConvex();
  await t.run(async (ctx) => {
    await ctx.db.insert("plainsProfiles", { email: ANNA, level: 30, exp: 0, kills: 0, deaths: 0, spoils: {}, batch: 0, credit: 30, creditAt: Date.now(), savedAt: 0, ...fields });
  });
  return { t, anna: asUser(t, ANNA) };
};
const rowOf = (t: T) => t.run(async (ctx) => ctx.db.query("plainsProfiles").unique());

// Lv. 30: 23 class points. Saved in the old ranks: Twin Claw 10, Blink 7, Group Heal 3, Triple Claw 6.
const OLD = { job: "mage" as const, jobSkills: [{ id: "twinclaw", level: 10 }, { id: "blink", level: 7 }, { id: "groupheal", level: 3 }], jobUpgrades: [{ id: "tripleclaw", level: 6 }] };

describe("ranks to 5", () => {
  test("a profile saved in old ranks reads capped at 5, with the ranks above 5 back as points, and nothing is written by reading", async () => {
    const { t, anna } = await withProfile(OLD);
    const mine = await anna.query(api.plains.mine, {});
    expect(mine).toMatchObject({
      classRanks: [{ id: "twinclaw", level: 5 }, { id: "blink", level: 5 }, { id: "groupheal", level: 3 }, { id: "tripleclaw", level: 5 }],
      // Older apps read these: rank r as 2r, so Twin Claw shows at its top and Triple Claw stays taken.
      jobSkills: [{ id: "twinclaw", level: 10 }, { id: "blink", level: 10 }, { id: "groupheal", level: 6 }],
      jobUpgrades: [{ id: "tripleclaw", level: 10 }],
      // 5 from Twin Claw, 2 from Blink, 1 from Triple Claw.
      ranksBack: 8,
    });
    expect(await rowOf(t)).toMatchObject(OLD);
    expect((await rowOf(t))?.classRanks).toBeUndefined();
  });

  test("the first raise saves the new ranks, keeps the old lists in ranksBefore once, and spends the points that came back", async () => {
    const { t, anna } = await withProfile(OLD);
    // 18 points spent at the new ranks of 23: 5 to spend.
    expect(await anna.mutation(api.plains.learnJobSkill, { skill: "groupheal" })).toEqual([{ id: "twinclaw", level: 10 }, { id: "blink", level: 10 }, { id: "groupheal", level: 8 }]);
    expect(await rowOf(t)).toMatchObject({
      classRanks: [{ id: "twinclaw", level: 5 }, { id: "blink", level: 5 }, { id: "groupheal", level: 4 }, { id: "tripleclaw", level: 5 }],
      jobSkills: [{ id: "twinclaw", level: 10 }, { id: "blink", level: 10 }, { id: "groupheal", level: 8 }],
      jobUpgrades: [{ id: "tripleclaw", level: 10 }],
      ranksBefore: { jobSkills: OLD.jobSkills, jobUpgrades: OLD.jobUpgrades },
      ranksBack: 8,
    });
    await anna.mutation(api.plains.learnJobSkill, { skill: "groupheal" });
    expect((await rowOf(t))?.ranksBefore).toEqual({ jobSkills: OLD.jobSkills, jobUpgrades: OLD.jobUpgrades });
    await anna.mutation(api.plains.learnJobSkill, { skill: "sanctuary" });
    await anna.mutation(api.plains.learnJobSkill, { skill: "sanctuary" });
    await anna.mutation(api.plains.learnJobSkill, { skill: "sanctuary" });
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "sanctuary" })).rejects.toThrow("You have no class points left");
  });

  test("rank 5 is the top: no raise past it, and an upgrade opens at it", async () => {
    const { anna } = await withProfile({ job: "mage", classRanks: [{ id: "twinclaw", level: 4 }] });
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "tripleclaw" })).rejects.toThrow("Triple Claw unlocks when Twin Claw reaches rank 5.");
    await anna.mutation(api.plains.learnJobSkill, { skill: "twinclaw" });
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "twinclaw" })).rejects.toThrow("Twin Claw is already at its top rank.");
    await anna.mutation(api.plains.learnJobSkill, { skill: "tripleclaw" });
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ classRanks: [{ id: "twinclaw", level: 5 }, { id: "tripleclaw", level: 1 }], jobUpgrades: [{ id: "tripleclaw", level: 2 }] });
  });

  test("the notice comes once: sawRanksBack saves the new ranks of a profile not yet saved, and clears the points it showed", async () => {
    const { t, anna } = await withProfile(OLD);
    await anna.mutation(api.plains.sawRanksBack, {});
    const row = await rowOf(t);
    expect(row).toMatchObject({ classRanks: [{ id: "twinclaw", level: 5 }, { id: "blink", level: 5 }, { id: "groupheal", level: 3 }, { id: "tripleclaw", level: 5 }], ranksBefore: { jobSkills: OLD.jobSkills, jobUpgrades: OLD.jobUpgrades } });
    expect(row?.ranksBack).toBeUndefined();
    expect(await anna.query(api.plains.mine, {})).not.toHaveProperty("ranksBack");
    // Again: nothing more to show, and the snapshot stays as it was.
    await anna.mutation(api.plains.sawRanksBack, {});
    expect((await rowOf(t))?.ranksBefore).toEqual({ jobSkills: OLD.jobSkills, jobUpgrades: OLD.jobUpgrades });
  });

  test("a profile with nothing above rank 5 gets no notice", async () => {
    const { anna } = await withProfile({ job: "mage", jobSkills: [{ id: "twinclaw", level: 5 }] });
    expect(await anna.query(api.plains.mine, {})).not.toHaveProperty("ranksBack");
  });
});

// The Mage's fourth skill (PR 7, docs/plains/plans/skills-layer3.md, section 4): Arcane Orb opens at Lv. 20.
describe("a fourth class skill", () => {
  // 11 of a Lv. 20's 13 points: one or two left.
  const MAXED = { job: "mage" as const, classRanks: [{ id: "twinclaw", level: 5 }, { id: "blink", level: 3 }, { id: "groupheal", level: 3 }] };

  test("Arcane Orb can't be learned before Lv. 20, and says so", async () => {
    const { t, anna } = await withProfile({ ...MAXED, level: 19 });
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "arcaneorb" })).rejects.toThrow("Arcane Orb opens at Lv. 20.");
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "meteororb" })).rejects.toThrow();
    expect((await rowOf(t))?.classRanks).toEqual(MAXED.classRanks);
  });

  test("from Lv. 20 it is learned as a class skill, and saved with the others", async () => {
    const { t, anna } = await withProfile({ ...MAXED, level: 20 });
    await anna.mutation(api.plains.learnJobSkill, { skill: "arcaneorb" });
    expect((await rowOf(t))?.classRanks).toEqual([...MAXED.classRanks, { id: "arcaneorb", level: 1 }]);
    // Older apps read it in their old ranks too, and leave out an id they don't know.
    expect((await rowOf(t))?.jobSkills).toContainEqual({ id: "arcaneorb", level: 2 });
  });

  test("the Archer's Hawk Companion opens at Lv. 20 the same way (PR 8)", async () => {
    const ARCHER = { job: "archer" as const, classRanks: [{ id: "doubleshot", level: 5 }, { id: "rollshot", level: 3 }, { id: "arrowrain", level: 3 }] };
    const early = await withProfile({ ...ARCHER, level: 19 });
    await expect(early.anna.mutation(api.plains.learnJobSkill, { skill: "hawkcompanion" })).rejects.toThrow("Hawk Companion opens at Lv. 20.");
    const { t, anna } = await withProfile({ ...ARCHER, level: 20 });
    await anna.mutation(api.plains.learnJobSkill, { skill: "hawkcompanion" });
    expect((await rowOf(t))?.classRanks).toEqual([...ARCHER.classRanks, { id: "hawkcompanion", level: 1 }]);
  });

  test("the Rogue's Shadow Clone opens at Lv. 20 the same way (PR 9)", async () => {
    const ROGUE = { job: "rogue" as const, classRanks: [{ id: "twinstab", level: 5 }, { id: "dodge", level: 3 }, { id: "fanofknives", level: 3 }] };
    const early = await withProfile({ ...ROGUE, level: 19 });
    await expect(early.anna.mutation(api.plains.learnJobSkill, { skill: "shadowclone" })).rejects.toThrow("Shadow Clone opens at Lv. 20.");
    const { t, anna } = await withProfile({ ...ROGUE, level: 20 });
    await anna.mutation(api.plains.learnJobSkill, { skill: "shadowclone" });
    expect((await rowOf(t))?.classRanks).toEqual([...ROGUE.classRanks, { id: "shadowclone", level: 1 }]);
  });

  test("the Warrior's Leap opens at Lv. 20 the same way (PR 10)", async () => {
    const WARRIOR = { job: "warrior" as const, classRanks: [{ id: "cleave", level: 5 }, { id: "rush", level: 3 }, { id: "ironwall", level: 3 }] };
    const early = await withProfile({ ...WARRIOR, level: 19 });
    await expect(early.anna.mutation(api.plains.learnJobSkill, { skill: "leap" })).rejects.toThrow("Leap opens at Lv. 20.");
    const { t, anna } = await withProfile({ ...WARRIOR, level: 20 });
    await anna.mutation(api.plains.learnJobSkill, { skill: "leap" });
    expect((await rowOf(t))?.classRanks).toEqual([...WARRIOR.classRanks, { id: "leap", level: 1 }]);
  });
});

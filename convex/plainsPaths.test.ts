import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { classLearnedOf, jobPointsLeft, PATH_RESET_COINS, pathReset } from "../shared/plainsJobs";

// Switching paths at Wilfred (docs/plains/plans/skills-layer3.md, Q7): 50 coins a layer.

const ANNA = "anna@sow.org.au";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Twin Claw at its top rank, the Triple Claw path with Claw Barrage under it, and Blink. */
const RANKS = [
  { id: "twinclaw", level: 5 },
  { id: "blink", level: 2 },
  { id: "tripleclaw", level: 5 },
  { id: "clawbarrage", level: 3 },
];

const profileRow = (t: T) => t.run(async (ctx) => await ctx.db.query("plainsProfiles").unique());

/** Anna, a Lv. 40 Mage with RANKS, holding `coins`, at Wilfred in the Garden (or in The Plains 1 when `away`). */
const aMage = async (coins: number, away = false) => {
  const t = newConvex();
  const anna = asUser(t, ANNA);
  await anna.mutation(api.world.join, {});
  await anna.mutation(api.world.travel, { to: "plains1" });
  vi.setSystemTime(Date.now() + 60_000);
  // A save makes the profile, as a first fight in The Plains does.
  const userId = await t.run(async (ctx) => await ctx.db.insert("users", { email: ANNA }));
  await t.mutation(internal.plains.saveFor, { userId, map: "plains1", batch: 1, exp: 2, kills: 1, spoils: {}, died: false });
  if (!away) await anna.mutation(api.world.travel, { to: "garden" });
  await t.run(async (ctx) => {
    const row = await ctx.db.query("plainsProfiles").unique();
    if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 40, exp: 0 });
  });
  await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "mage" });
  await t.run(async (ctx) => {
    const row = await ctx.db.query("plainsProfiles").unique();
    if (row) await ctx.db.patch("plainsProfiles", row._id, { classRanks: RANKS });
    const wallet = await ctx.db.query("worldWallets").withIndex("by_email", (q) => q.eq("email", ANNA)).unique();
    if (wallet) await ctx.db.patch("worldWallets", wallet._id, { balance: coins });
    else await ctx.db.insert("worldWallets", { email: ANNA, balance: coins, earnedDay: "2026-12-18", earnedToday: 0, items: {}, wallpapers: [] });
  });
  return { t, anna };
};

const pathLedger = (t: T) => t.run(async (ctx) => (await ctx.db.query("coinLedger").collect()).filter((r) => r.kind === "path-reset").map(({ delta, item }) => ({ delta, item })));

describe("pathReset", () => {
  test("a layer 3 alone is 50 coins; an upgrade takes its layer 3 with it, 100; the points come back", () => {
    expect(pathReset(RANKS, "clawbarrage")).toEqual({ learned: RANKS.filter((r) => r.id !== "clawbarrage"), coins: PATH_RESET_COINS, points: 3, gone: ["clawbarrage"] });
    expect(pathReset(RANKS, "tripleclaw")).toEqual({ learned: RANKS.filter((r) => r.id !== "tripleclaw" && r.id !== "clawbarrage"), coins: 2 * PATH_RESET_COINS, points: 8, gone: ["tripleclaw", "clawbarrage"] });
  });

  test("an upgrade without its layer 3 is one layer, 50", () => {
    const noThird = RANKS.filter((r) => r.id !== "clawbarrage");
    expect(pathReset(noThird, "tripleclaw")?.coins).toBe(PATH_RESET_COINS);
  });

  test("nothing to reset: a class skill, or a path not taken", () => {
    expect(pathReset(RANKS, "twinclaw")).toBeNull();
    expect(pathReset(RANKS, "fireball")).toBeNull();
    expect(pathReset(RANKS, "pyroblast")).toBeNull();
  });
});

describe("resetPath", () => {
  test("resets a layer 3 for 50 coins, gives its ranks back, logs it, and leaves the rest", async () => {
    const { t, anna } = await aMage(120);
    const before = jobPointsLeft(40, RANKS);
    expect(await anna.mutation(api.plains.resetPath, { skill: "clawbarrage" })).toEqual({ balance: 70, coins: -PATH_RESET_COINS });
    const row = await profileRow(t);
    const learned = classLearnedOf(row?.jobSkills, row?.jobUpgrades, "mage", row?.classRanks);
    expect(learned).toEqual(RANKS.filter((r) => r.id !== "clawbarrage"));
    expect(jobPointsLeft(40, learned)).toBe(before + 3);
    expect(row?.job).toBe("mage");
    expect(await pathLedger(t)).toEqual([{ delta: -PATH_RESET_COINS, item: "clawbarrage" }]);
  });

  test("an upgrade goes with its layer 3 for 100, and the other path opens", async () => {
    const { t, anna } = await aMage(120);
    expect(await anna.mutation(api.plains.resetPath, { skill: "tripleclaw" })).toEqual({ balance: 20, coins: -2 * PATH_RESET_COINS });
    const row = await profileRow(t);
    expect(row?.jobUpgrades).toBeUndefined();
    expect(row?.classRanks).toEqual(RANKS.filter((r) => r.id !== "tripleclaw" && r.id !== "clawbarrage"));
    // The other path from Twin Claw is open again.
    await anna.mutation(api.plains.learnJobSkill, { skill: "fireball" });
    expect((await profileRow(t))?.classRanks).toContainEqual({ id: "fireball", level: 1 });
    expect(await pathLedger(t)).toEqual([{ delta: -2 * PATH_RESET_COINS, item: "tripleclaw" }]);
  });

  test("refuses away from Wilfred, short of coins, a class skill, a path not taken, or another class's skill", async () => {
    const away = await aMage(500, true);
    await expect(away.anna.mutation(api.plains.resetPath, { skill: "clawbarrage" })).rejects.toThrow(/Wilfred/);
    const { t, anna } = await aMage(PATH_RESET_COINS + 49);
    await expect(anna.mutation(api.plains.resetPath, { skill: "tripleclaw" })).rejects.toThrow("You need 1 more SOW coin.");
    await expect(anna.mutation(api.plains.resetPath, { skill: "twinclaw" })).rejects.toThrow(/isn't a path/);
    await expect(anna.mutation(api.plains.resetPath, { skill: "pyroblast" })).rejects.toThrow(/haven't learned Pyroblast/);
    await expect(anna.mutation(api.plains.resetPath, { skill: "piercingarrow" })).rejects.toThrow(/an Archer skill/);
    await expect(anna.mutation(api.plains.resetPath, { skill: "nope" })).rejects.toThrow(/no such class skill/);
    expect(await pathLedger(t)).toEqual([]);
  });
});

describe("the masteries", () => {
  const READY = [
    { id: "twinclaw", level: 5 },
    { id: "blink", level: 5 },
    { id: "tripleclaw", level: 5 },
    { id: "warp", level: 5 },
    { id: "clawbarrage", level: 5 },
    { id: "singularity", level: 4 },
  ];
  const aMaster = async (level: number, ranks: { id: string; level: number }[] = READY, coins = 500) => {
    const { t, anna } = await aMage(coins);
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level, classRanks: ranks });
    });
    const learn = (skill: string) => anna.mutation(api.plains.learnJobSkill, { skill });
    return { t, anna, learn };
  };
  const learnedNow = async (t: T) => {
    const row = await profileRow(t);
    return classLearnedOf(row?.jobSkills, row?.jobUpgrades, "mage", row?.classRanks);
  };

  test("one is learned well before Lv. 70 over a layer 3 at its top rank, for a class point", async () => {
    const { t, learn } = await aMaster(38);
    const before = jobPointsLeft(38, READY);
    await learn("emberclaws");
    await learn("emberclaws");
    const learned = await learnedNow(t);
    expect(learned).toContainEqual({ id: "emberclaws", level: 2 });
    expect(jobPointsLeft(38, learned)).toBe(before - 2);
  });

  test("it is refused, saying why", async () => {
    const { learn } = await aMaster(70);
    await expect(learn("heartseeker")).rejects.toThrow("Heartseeker is an Archer skill.");
    await expect(learn("wildfire")).rejects.toThrow("Wildfire is on the path you didn't take.");
    await expect(learn("eventhorizon")).rejects.toThrow("Event Horizon unlocks when Singularity reaches rank 5.");
    const top = await aMaster(75, [...READY, { id: "emberclaws", level: 5 }]);
    await expect(top.learn("emberclaws")).rejects.toThrow("Ember Claws is already at its top rank.");
    await expect(top.learn("rendingclaws")).rejects.toThrow("Rending Claws is on the path you didn't take.");
    await expect(top.learn("endlessclaws")).rejects.toThrow("There's no such class skill.");
  });

  test("it is refused with no class points left", async () => {
    const SPENT = ["twinclaw", "blink", "groupheal", "arcaneorb", "tripleclaw", "clawbarrage", "warp", "singularity", "guardianlight", "lifeward", "meteororb", "meteorshower"].map((id) => ({ id, level: 5 }));
    const { learn } = await aMaster(75, [...SPENT, { id: "emberclaws", level: 5 }, { id: "eventhorizon", level: jobPointsLeft(75, SPENT) - 5 }]);
    await expect(learn("secondbreath")).rejects.toThrow("You have no class points left. You get one each level.");
  });

  test("Wilfred takes back a mastery alone, or with the layer 3 above it", async () => {
    const MASTER = [...READY, { id: "emberclaws", level: 3 }];
    const alone = await aMaster(75, MASTER);
    expect(await alone.anna.mutation(api.plains.resetPath, { skill: "emberclaws", showsChoices: true })).toEqual({ balance: 450, coins: -PATH_RESET_COINS });
    expect(await learnedNow(alone.t)).toEqual(READY);
    const both = await aMaster(75, MASTER);
    expect(await both.anna.mutation(api.plains.resetPath, { skill: "clawbarrage", showsChoices: true })).toEqual({ balance: 400, coins: -2 * PATH_RESET_COINS });
    expect(await learnedNow(both.t)).toEqual(READY.filter((r) => r.id !== "clawbarrage"));
    const all = await aMaster(75, MASTER);
    expect(await all.anna.mutation(api.plains.resetPath, { skill: "tripleclaw", showsChoices: true })).toEqual({ balance: 350, coins: -3 * PATH_RESET_COINS });
  });

  test("ranks in the masteries before the choice come back as class points", async () => {
    const { t, learn } = await aMaster(38, [...READY, { id: "endlessclaws", level: 4 }]);
    expect(await learnedNow(t)).toEqual(READY);
    await learn("rendingclaws");
    expect((await profileRow(t))?.classRanks).toEqual([...READY, { id: "rendingclaws", level: 1 }]);
  });

  test("a phone too old to show the two choices pays the price it showed, and the mastery goes too", async () => {
    const { t, anna } = await aMaster(75, [...READY, { id: "emberclaws", level: 3 }], PATH_RESET_COINS);
    expect(await anna.mutation(api.plains.resetPath, { skill: "clawbarrage" })).toEqual({ balance: 0, coins: -PATH_RESET_COINS });
    expect(await learnedNow(t)).toEqual(READY.filter((r) => r.id !== "clawbarrage"));
  });
});

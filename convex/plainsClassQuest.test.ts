import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { classQuestExp, expToNext, GIANT_SNAIL_KIND } from "../shared/plains";
import { classWeaponOf, GEAR } from "../shared/plainsGear";
import { CLASS_MIN_APP_VERSION, CLASS_QUEST_COINS, CLASS_QUEST_LEDGER_ITEM, JOB_RESET_COINS } from "../shared/plainsJobs";

const ANNA = "anna@sow.org.au";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

const seedLevel = async (t: T, email: string, level: number, coins = 0) => {
  const now = Date.now();
  await t.run(async (ctx) => {
    await ctx.db.insert("plainsProfiles", {
      email,
      level,
      exp: 0,
      kills: 0,
      deaths: 0,
      spoils: {},
      batch: 0,
      credit: 300,
      creditAt: now,
      savedAt: now,
    });
    if (coins > 0) {
      await ctx.db.insert("worldWallets", {
        email,
        balance: coins,
        earnedDay: "2026-12-05",
        earnedToday: 0,
        items: {},
        wallpapers: [],
      });
    }
  });
};

const userFor = (t: T, email: string) => t.run(async (ctx) => await ctx.db.insert("users", { email }));

const recordGiantSnailKill = async (t: T, userId: string, batch: number, killedAt: number) => {
  return await t.mutation(internal.plains.saveFor, {
    userId,
    map: "plains3",
    batch,
    exp: 15,
    kills: 1,
    killsBy: { [GIANT_SNAIL_KIND]: 1 },
    killedAt: { [GIANT_SNAIL_KIND]: [killedAt] },
    spoils: {},
    died: false,
  });
};

describe("class quest mutations", () => {
  test("accept at wrong place is refused for both Garden and Cafe NPCs", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 10);
    await anna.mutation(api.world.join, {});

    await expect(anna.mutation(api.plains.acceptClassQuest, { job: "mage" })).rejects.toThrow(/Sijin Yang in The Café/);
    await expect(anna.mutation(api.plains.acceptClassQuest, { job: "warrior" })).rejects.toThrow(/Josh Quek in The Café/);

    later(10_000);
    await anna.mutation(api.world.travel, { to: "cafe" });
    await expect(anna.mutation(api.plains.acceptClassQuest, { job: "archer" })).rejects.toThrow(/Josh Kim in The Garden/);
    await expect(anna.mutation(api.plains.acceptClassQuest, { job: "rogue" })).rejects.toThrow(/Wilfred Teh in The Garden/);

    later(10_000);
    await anna.mutation(api.world.travel, { to: "garden" });
    later(10_000);
    await anna.mutation(api.world.travel, { to: "plains1" });
    await expect(anna.mutation(api.plains.acceptClassQuest, { job: "archer" })).rejects.toThrow(/Josh Kim in The Garden/);
  });

  test("a signed-out caller can't accept the class quest or choose a class", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 10);
    await anna.mutation(api.world.join, {});

    await expect(t.mutation(api.plains.acceptClassQuest, { job: "archer" })).rejects.toThrow(/sign in/);
    await expect(t.mutation(api.plains.chooseClass, { job: "archer", appVersion: CLASS_MIN_APP_VERSION })).rejects.toThrow(/sign in/);
    const row = await t.run((ctx) => ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", ANNA)).unique());
    expect(row?.job).toBeUndefined();
    expect(row?.classQuest).toBeUndefined();
  });

  test("accept below level 10 is refused", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 9);
    await anna.mutation(api.world.join, {});

    await expect(anna.mutation(api.plains.acceptClassQuest, { job: "archer" })).rejects.toThrow(/Lv\. 10/);
  });

  test("turn-in without kill or without accepting at that NPC is refused", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 10);
    await anna.mutation(api.world.join, {});

    await expect(anna.mutation(api.plains.chooseClass, { job: "archer", appVersion: CLASS_MIN_APP_VERSION })).rejects.toThrow(/Accept the class quest here first/);

    await anna.mutation(api.plains.acceptClassQuest, { job: "archer" });
    await expect(anna.mutation(api.plains.chooseClass, { job: "archer", appVersion: CLASS_MIN_APP_VERSION })).rejects.toThrow(/Giant Snail/);

    const userId = await userFor(t, ANNA);
    later(1000);
    await recordGiantSnailKill(t, userId, 1, Date.now());
    await expect(anna.mutation(api.plains.chooseClass, { job: "rogue", appVersion: CLASS_MIN_APP_VERSION })).rejects.toThrow(/Accept the class quest here first/);
  });

  test("kill before accepting does not count toward turn-in", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 10);
    const userId = await userFor(t, ANNA);
    await anna.mutation(api.world.join, {});

    await recordGiantSnailKill(t, userId, 1, Date.now());
    later(5000);
    await anna.mutation(api.plains.acceptClassQuest, { job: "archer" });

    await expect(anna.mutation(api.plains.chooseClass, { job: "archer", appVersion: CLASS_MIN_APP_VERSION })).rejects.toThrow(/Giant Snail/);

    later(5000);
    await recordGiantSnailKill(t, userId, 2, Date.now());
    const chosen = await anna.mutation(api.plains.chooseClass, { job: "archer", appVersion: CLASS_MIN_APP_VERSION });
    expect(chosen.job).toBe("archer");
  });

  test("a Giant Snail kill still counts for the class quest when kill credit has run out, with no EXP for it", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 10);
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", ANNA)).unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { credit: 0, creditAt: Date.now() });
    });
    const userId = await userFor(t, ANNA);
    await anna.mutation(api.world.join, {});
    await anna.mutation(api.plains.acceptClassQuest, { job: "archer" });
    later(1000);
    await recordGiantSnailKill(t, userId, 1, Date.now());
    const row = await t.run(async (ctx) => await ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", ANNA)).unique());
    expect(row).toMatchObject({ exp: 0, kills: 0, classQuest: { killedAt: Date.now() } });
    const chosen = await anna.mutation(api.plains.chooseClass, { job: "archer", appVersion: CLASS_MIN_APP_VERSION });
    expect(chosen.job).toBe("archer");
  });

  test("app version gate refuses older or missing versions with friendly message", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 10);
    const userId = await userFor(t, ANNA);
    await anna.mutation(api.world.join, {});
    await anna.mutation(api.plains.acceptClassQuest, { job: "archer" });
    later(1000);
    await recordGiantSnailKill(t, userId, 1, Date.now());

    await expect(anna.mutation(api.plains.chooseClass, { job: "archer" })).rejects.toThrow("Update the app to choose a class");
    await expect(anna.mutation(api.plains.chooseClass, { job: "archer", appVersion: "2.15.6" })).rejects.toThrow("Update the app to choose a class");
    await expect(anna.mutation(api.plains.chooseClass, { job: "archer", appVersion: "not-a-version" })).rejects.toThrow("Update the app to choose a class");
    await expect(anna.mutation(api.plains.chooseClass, { job: "archer", appVersion: "2.16.0" })).resolves.toMatchObject({ job: "archer", firstTime: true });
  });

  test("success grants class, EXP, 25 coins, class weapon, clears other copies, and updates world roster", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 10, 50);
    const userId = await userFor(t, ANNA);
    const joined = await anna.mutation(api.world.join, {});

    await anna.mutation(api.plains.acceptClassQuest, { job: "archer" });
    await anna.mutation(api.plains.acceptClassQuest, { job: "rogue" });
    later(10_000);
    await anna.mutation(api.world.travel, { to: "cafe" });
    await anna.mutation(api.plains.acceptClassQuest, { job: "warrior" });
    await anna.mutation(api.plains.acceptClassQuest, { job: "mage" });

    later(5000);
    await recordGiantSnailKill(t, userId, 1, Date.now());

    const res = await anna.mutation(api.plains.chooseClass, { job: "warrior", appVersion: CLASS_MIN_APP_VERSION });
    const expectedExp = Math.round(expToNext(10) / 2);
    expect(classQuestExp()).toBe(expectedExp);
    expect(res).toMatchObject({
      job: "warrior",
      level: 10,
      exp: 15 + expectedExp,
      expGained: expectedExp,
      coins: CLASS_QUEST_COINS,
      weapon: classWeaponOf("warrior"),
      firstTime: true,
    });

    const mine = await anna.query(api.plains.mine, {});
    expect(mine?.job).toBe("warrior");
    expect(mine?.gear?.[classWeaponOf("warrior")]).toBe(1);
    expect(mine?.classQuest?.doneAt).toBeDefined();
    expect(mine?.classQuest?.accepted).toBeUndefined();

    const ledger = await t.run(async (ctx) => await ctx.db.query("coinLedger").collect());
    expect(ledger).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ email: ANNA, delta: CLASS_QUEST_COINS, kind: "quest", item: CLASS_QUEST_LEDGER_ITEM }),
      ]),
    );
    const wallet = await t.run(async (ctx) => await ctx.db.query("worldWallets").unique());
    expect(wallet?.balance).toBe(50 + CLASS_QUEST_COINS);

    const memberRow = await t.run(async (ctx) => await ctx.db.query("worldMembers").unique());
    if (!memberRow) throw new Error("expected worldMembers row");
    const cafeRoster = await anna.query(api.world.roster, { roomId: memberRow.roomId });
    expect(cafeRoster?.members.find((m) => m.isMe)?.job).toBe("warrior");
    expect(joined.roomId).toBeDefined();
  });

  test("reset at Wilfred keeps quest done so another class can be chosen straight away without double rewards", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 10, JOB_RESET_COINS);
    const userId = await userFor(t, ANNA);
    await anna.mutation(api.world.join, {});
    await anna.mutation(api.plains.acceptClassQuest, { job: "archer" });
    later(1000);
    await recordGiantSnailKill(t, userId, 1, Date.now());
    await anna.mutation(api.plains.chooseClass, { job: "archer", appVersion: CLASS_MIN_APP_VERSION });
    await anna.mutation(api.plains.equip, { slot: "sword", item: "apprentice-bow" });

    const beforeReset = await anna.query(api.plains.mine, {});
    expect(beforeReset?.equipped?.sword).toBe("apprentice-bow");

    await anna.mutation(api.plains.resetJob, {});
    const afterReset = await anna.query(api.plains.mine, {});
    expect(afterReset?.job).toBeUndefined();
    expect(afterReset?.equipped?.sword).toBe("starter-sword");
    expect(afterReset?.classQuest?.doneAt).toBeDefined();

    const memberAfterReset = await t.run(async (ctx) => await ctx.db.query("worldMembers").unique());
    expect(memberAfterReset?.job).toBeUndefined();

    const expBeforeRechoose = afterReset?.exp ?? 0;
    const balanceBeforeRechoose = (await t.run(async (ctx) => (await ctx.db.query("worldWallets").unique())?.balance)) ?? 0;

    const second = await anna.mutation(api.plains.chooseClass, { job: "rogue", appVersion: CLASS_MIN_APP_VERSION });
    expect(second).toMatchObject({ job: "rogue", expGained: 0, coins: 0, weapon: null, firstTime: false, exp: expBeforeRechoose });

    const afterSecond = await anna.query(api.plains.mine, {});
    expect(afterSecond?.job).toBe("rogue");
    expect(afterSecond?.gear?.["apprentice-dagger"]).toBeUndefined();
    const balanceAfterSecond = (await t.run(async (ctx) => (await ctx.db.query("worldWallets").unique())?.balance)) ?? 0;
    expect(balanceAfterSecond).toBe(balanceBeforeRechoose);
  });

  test("choosing a class drops a stale Ultimate meter but keeps cooldowns, on the first choice and after a reset", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 10, JOB_RESET_COINS);
    const userId = await userFor(t, ANNA);
    await anna.mutation(api.world.join, {});
    await anna.mutation(api.plains.acceptClassQuest, { job: "archer" });
    later(1000);
    await recordGiantSnailKill(t, userId, 1, Date.now());
    const readyAt = { dash: Date.now() + 60_000 };
    const staleMeter = async () => {
      await t.run(async (ctx) => {
        const row = await ctx.db.query("plainsProfiles").unique();
        if (row) await ctx.db.patch("plainsProfiles", row._id, { combat: { readyAt, ult: 0.8 } });
      });
    };
    const combat = () => t.run(async (ctx) => (await ctx.db.query("plainsProfiles").unique())?.combat);

    await staleMeter();
    await anna.mutation(api.plains.chooseClass, { job: "archer", appVersion: CLASS_MIN_APP_VERSION });
    expect(await combat()).toEqual({ readyAt });

    await anna.mutation(api.plains.resetJob, {});
    await staleMeter();
    await anna.mutation(api.plains.chooseClass, { job: "rogue", appVersion: CLASS_MIN_APP_VERSION });
    expect(await combat()).toEqual({ readyAt });
  });

  test("Wilfred sells a class weapon to its own class only, and that class can equip it", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 10, 200);
    await anna.mutation(api.world.join, {});

    expect(GEAR["apprentice-staff"].price).toBe(80);
    await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "mage" });
    await anna.mutation(api.plains.buyGear, { item: "apprentice-staff" });
    const worn = await anna.mutation(api.plains.equip, { slot: "sword", item: "apprentice-staff" });
    expect(worn.sword).toBe("apprentice-staff");
  });
});

describe("class weapons for another class (Daniel, 7 Dec: \"don't allow buying class weapons that you are not of\")", () => {
  const balanceOf = (t: T) => t.run(async (ctx) => (await ctx.db.query("worldWallets").unique())?.balance);
  const gearBuys = (t: T) => t.run(async (ctx) => (await ctx.db.query("coinLedger").collect()).filter((r) => r.kind === "gear-buy").map((r) => r.item));

  test("a beginner can buy no class weapon, and is charged nothing", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 30, 1000);
    await anna.mutation(api.world.join, {});
    for (const [item, only] of [["apprentice-bow", "Archers"], ["sage-staff", "Mages"], ["phantom-dagger", "Rogues"], ["champion-greatsword", "Warriors"]] as const) {
      await expect(anna.mutation(api.plains.buyGear, { item })).rejects.toThrow(new RegExp(`Only ${only} can buy the ${GEAR[item].name.toLowerCase()}`));
    }
    expect(await balanceOf(t)).toBe(1000);
    expect(await gearBuys(t)).toEqual([]);
    expect((await anna.query(api.plains.mine, {}))?.gear).toEqual({});
    await anna.mutation(api.plains.buyGear, { item: "steel-sword" });
    expect(await gearBuys(t)).toEqual(["steel-sword"]);
  });

  test("a Rogue can buy Rogue weapons but not another class's", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 20, 1000);
    await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "rogue" });
    await anna.mutation(api.world.join, {});
    await expect(anna.mutation(api.plains.buyGear, { item: "hunter-bow" })).rejects.toThrow(/Only Archers can buy the hunter bow/);
    await expect(anna.mutation(api.plains.buyGear, { item: "knight-greatsword" })).rejects.toThrow(/Only Warriors/);
    expect(await balanceOf(t)).toBe(1000);
    await anna.mutation(api.plains.buyGear, { item: "shadow-dagger" });
    expect(await gearBuys(t)).toEqual(["shadow-dagger"]);
  });

  test("an off-class weapon already owned stays in the Bag, can't be equipped, and can still be sold", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await seedLevel(t, ANNA, 12, 0);
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { gear: { "apprentice-staff": 1, "apprentice-bow": 1 }, equipped: { sword: "apprentice-staff" } });
    });
    await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "archer" });
    await anna.mutation(api.world.join, {});

    const mine = await anna.query(api.plains.mine, {});
    expect(mine?.gear).toEqual({ "apprentice-staff": 1, "apprentice-bow": 1 });
    expect(mine?.equipped?.sword).toBe("starter-sword");
    await expect(anna.mutation(api.plains.equip, { slot: "sword", item: "apprentice-staff" })).rejects.toThrow(/Only Mages can equip that/);
    expect((await anna.mutation(api.plains.equip, { slot: "sword", item: "apprentice-bow" })).sword).toBe("apprentice-bow");
    expect(await anna.mutation(api.plains.sellGear, { item: "apprentice-staff" })).toMatchObject({ coins: 40 });
    expect((await anna.query(api.plains.mine, {}))?.gear).toEqual({ "apprentice-bow": 1 });
  });
});

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { coinDay, START_COINS } from "../shared/coins";
import { ensureWallet } from "./coins";
import { GIFT_50, GIFT_COINS, GIFT_RUN_ID } from "./coinsGift";

const ANNA = "anna@sow.org.au";
const BEN = "ben@sow.org.au";
const CARA = "cara@sow.org.au";

const PRODUCTION_URL = "https://giant-bloodhound-191.ap-southeast-2.convex.cloud";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
  vi.stubEnv("CONVEX_CLOUD_URL", PRODUCTION_URL);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/**
 * A wallet made before the deploy: started with `start` coins (50 or 100),
 * then earned or spent `since`, with ledger rows to match, as ensureWallet
 * and the shops write them.
 */
const oldWallet = (t: T, email: string, start = 100, since = 0, earnedToday = 0) =>
  t.run(async (ctx) => {
    const at = Date.now() - 86_400_000;
    await ctx.db.insert("worldWallets", { email, balance: start + since, earnedDay: coinDay(Date.now()), earnedToday, items: {}, wallpapers: [] });
    await ctx.db.insert("coinLedger", { email, delta: start, kind: "start", at });
    if (since !== 0) await ctx.db.insert("coinLedger", { email, delta: since, kind: since > 0 ? "game" : "buy", at: at + 1000 });
  });

/** A wallet made now, after the deploy, the way every coin path makes one. */
const newWallet = (t: T, email: string) => t.run((ctx) => ensureWallet(ctx, email, Date.now()));

const wallet = (t: T, email: string) =>
  t.run((ctx) => ctx.db.query("worldWallets").withIndex("by_email", (q) => q.eq("email", email)).unique());

const ledger = (t: T, email: string) =>
  t.run((ctx) => ctx.db.query("coinLedger").withIndex("by_email_and_at", (q) => q.eq("email", email)).take(100));

const ledgerSum = async (t: T, email: string) => (await ledger(t, email)).reduce((sum, row) => sum + row.delta, 0);

const giftRows = async (t: T, email: string) => (await ledger(t, email)).filter((row) => row.runId === GIFT_RUN_ID);

const doneRow = (t: T) => t.run((ctx) => ctx.db.query("oneOffRuns").withIndex("by_name", (q) => q.eq("name", GIFT_50)).first());

/** The cron's run, and every batch it schedules. */
const runCron = async (t: T) => {
  await t.mutation(internal.coinsGift.giveEveryone50, {});
  await t.finishAllScheduledFunctions(() => vi.runAllTimers());
};

describe("new wallets", () => {
  test("start with 150", async () => {
    expect(START_COINS).toBe(150);
    const t = newConvex();
    await newWallet(t, ANNA);
    const rows = await ledger(t, ANNA);
    expect(rows.find((row) => row.kind === "start")?.delta).toBe(150);
  });
});

describe("giving every wallet 50 once", () => {
  test("adds 50 to each wallet with a gift row, so the ledger still adds up, and leaves earnedToday alone", async () => {
    const t = newConvex();
    await oldWallet(t, ANNA, 100, 30, 30);
    await oldWallet(t, BEN, 100, -40);
    await oldWallet(t, CARA, 50);
    await runCron(t);
    expect((await wallet(t, ANNA))?.balance).toBe(100 + 30 + GIFT_COINS);
    expect((await wallet(t, ANNA))?.earnedToday).toBe(30);
    expect((await wallet(t, BEN))?.balance).toBe(100 - 40 + GIFT_COINS);
    expect((await wallet(t, CARA))?.balance).toBe(50 + GIFT_COINS);
    for (const email of [ANNA, BEN, CARA]) {
      expect(await ledgerSum(t, email)).toBe((await wallet(t, email))?.balance);
      expect(await giftRows(t, email)).toEqual([expect.objectContaining({ delta: GIFT_COINS, kind: "gift" })]);
    }
    expect(await doneRow(t)).not.toBeNull();
    expect(await asUser(t, ANNA).query(api.coins.mine, {})).toMatchObject({ balance: 180, earnedToday: 30 });
  });

  test("run twice, gives nobody 100", async () => {
    const t = newConvex();
    await oldWallet(t, ANNA);
    await runCron(t);
    await runCron(t);
    expect((await wallet(t, ANNA))?.balance).toBe(150);
    expect(await giftRows(t, ANNA)).toHaveLength(1);
  });

  test("a batch run again without the done row still gives nobody twice", async () => {
    const t = newConvex();
    await oldWallet(t, ANNA);
    await t.mutation(internal.coinsGift.giftBatch, {});
    await t.run(async (ctx) => {
      const done = await ctx.db.query("oneOffRuns").withIndex("by_name", (q) => q.eq("name", GIFT_50)).first();
      if (done) await ctx.db.delete("oneOffRuns", done._id);
    });
    await t.mutation(internal.coinsGift.giftBatch, {});
    expect((await wallet(t, ANNA))?.balance).toBe(150);
    expect(await giftRows(t, ANNA)).toHaveLength(1);
  });

  test("stopped halfway, a new run gives only the wallets still waiting, and skips nobody", async () => {
    const t = newConvex();
    const emails = Array.from({ length: 150 }, (_, i) => `person${i}@sow.org.au`);
    for (const email of emails) await oldWallet(t, email);
    // The first batch, then the run stops: its continuation never runs.
    await t.mutation(internal.coinsGift.giftBatch, {});
    const given = (await t.run((ctx) => ctx.db.query("coinLedger").take(1000))).filter((row) => row.kind === "gift").length;
    expect(given).toBeGreaterThan(0);
    expect(given).toBeLessThan(emails.length);
    // The next hour's cron starts it again from the top.
    await t.run(async (ctx) => {
      for (const job of await ctx.db.system.query("_scheduled_functions").take(10)) await ctx.scheduler.cancel(job._id);
    });
    await runCron(t);
    for (const email of emails) {
      expect((await wallet(t, email))?.balance).toBe(150);
      expect(await giftRows(t, email)).toHaveLength(1);
    }
    expect(await doneRow(t)).not.toBeNull();
  });

  test("a wallet made after the deploy starts at 150 and gets no gift", async () => {
    const t = newConvex();
    await oldWallet(t, ANNA);
    await newWallet(t, BEN);
    await runCron(t);
    expect((await wallet(t, ANNA))?.balance).toBe(150);
    expect((await wallet(t, BEN))?.balance).toBe(150);
    expect(await giftRows(t, BEN)).toEqual([]);
    expect(await ledgerSum(t, BEN)).toBe(150);
  });

  test("a wallet made after the deploy by selling spoils, whose start row isn't its first, gets no gift", async () => {
    const t = newConvex();
    // plains.sellSpoils writes its rows, then ensureWallet writes the start row, at the same time.
    await t.run(async (ctx) => {
      const now = Date.now();
      await ctx.db.insert("coinLedger", { email: BEN, delta: 4, kind: "spoil-sell", item: "slime", at: now });
      const wallet = await ensureWallet(ctx, BEN, now);
      await ctx.db.patch("worldWallets", wallet._id, { balance: wallet.balance + 4 });
    });
    await runCron(t);
    expect((await wallet(t, BEN))?.balance).toBe(154);
    expect(await giftRows(t, BEN)).toEqual([]);
  });

  test("someone with no wallet yet gets theirs at 150 after the run, with no gift", async () => {
    const t = newConvex();
    await runCron(t);
    expect(await asUser(t, CARA).query(api.coins.mine, {})).toMatchObject({ balance: 150 });
    await newWallet(t, CARA);
    await runCron(t);
    expect((await wallet(t, CARA))?.balance).toBe(150);
    expect(await giftRows(t, CARA)).toEqual([]);
  });

  test("does nothing off production", async () => {
    vi.stubEnv("CONVEX_CLOUD_URL", "https://successful-lynx-56.convex.cloud");
    const t = newConvex();
    await oldWallet(t, ANNA);
    await runCron(t);
    expect((await wallet(t, ANNA))?.balance).toBe(100);
    expect(await doneRow(t)).toBeNull();
  });
});

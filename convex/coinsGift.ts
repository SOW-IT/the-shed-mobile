import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { START_COINS } from "../shared/coins";
import { onProduction } from "./coinsBackfill";

/** The `oneOffRuns` name that marks the gift done. */
export const GIFT_50 = "coins-gift-50";

/** What everyone who already had a wallet is given, once. */
export const GIFT_COINS = 50;

/** The gift's ledger row carries this runId: the mark that a wallet has had it. */
export const GIFT_RUN_ID = `gift:${GIFT_50}`;

/** Wallets a batch gives to: each costs three small reads and two writes. */
const GIFT_BATCH = 100;

/**
 * Whether a wallet already started with today's START_COINS: one made after
 * the deploy that raised it to 150, which is the gift already. Wallets from
 * before the raise started with 50 or 100. The "start" row is found by its
 * kind, not taken as the wallet's first row: `plains.sellSpoils` writes its
 * rows before `ensureWallet` writes the start row, at the same time. A start
 * row has no board, so the board-and-kind index finds it.
 */
const startedAtCurrent = async (ctx: MutationCtx, wallet: Doc<"worldWallets">) => {
  const start = await ctx.db
    .query("coinLedger")
    .withIndex("by_email_and_board_and_kind", (q) => q.eq("email", wallet.email).eq("board", undefined).eq("kind", "start"))
    .first();
  return start !== null && start.delta >= START_COINS;
};

/**
 * Gives one wallet the 50, unless it has had it or started at 150. The
 * balance and the ledger row go in one transaction, so the row is the mark:
 * found, the wallet is skipped. It leaves `earnedToday` alone, so the gift
 * doesn't use up the day's earning limit, and its kind, "gift", is one no
 * leaderboard or quest reads.
 */
const giftWallet = async (ctx: MutationCtx, wallet: Doc<"worldWallets">, now: number): Promise<boolean> => {
  const had = await ctx.db
    .query("coinLedger")
    .withIndex("by_email_and_runId", (q) => q.eq("email", wallet.email).eq("runId", GIFT_RUN_ID))
    .first();
  if (had || (await startedAtCurrent(ctx, wallet))) return false;
  await ctx.db.patch("worldWallets", wallet._id, { balance: wallet.balance + GIFT_COINS });
  await ctx.db.insert("coinLedger", { email: wallet.email, delta: GIFT_COINS, kind: "gift", runId: GIFT_RUN_ID, at: now });
  return true;
};

/**
 * One batch of the gift: the next GIFT_BATCH wallets, then the next batch is
 * scheduled, until the last one writes the `oneOffRuns` row. Each batch is
 * its own transaction, so a run that stops halfway has given whole batches,
 * each marked by its ledger rows, and a run started again gives only the
 * wallets still without a row. Run by hand on a dev or local backend:
 * `npx convex run coinsGift:giftBatch '{}'`.
 */
export const giftBatch = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  returns: v.null(),
  handler: async (ctx, { cursor }) => {
    const done = await ctx.db
      .query("oneOffRuns")
      .withIndex("by_name", (q) => q.eq("name", GIFT_50))
      .first();
    if (done) return null;
    const now = Date.now();
    const page = await ctx.db.query("worldWallets").paginate({ cursor: cursor ?? null, numItems: GIFT_BATCH });
    let given = 0;
    for (const wallet of page.page) if (await giftWallet(ctx, wallet, now)) given++;
    console.log(`${GIFT_50}: gave ${GIFT_COINS} coins to ${given} of ${page.page.length} wallets`);
    if (page.isDone) await ctx.db.insert("oneOffRuns", { name: GIFT_50, at: now });
    else await ctx.scheduler.runAfter(0, internal.coinsGift.giftBatch, { cursor: page.continueCursor });
    return null;
  },
});

/**
 * Starts the gift on production, from the hourly cron in crons.ts, so it runs
 * within an hour of the deploy without anyone running a command there. Once
 * the last batch has written its `oneOffRuns` row, every run reads that row
 * and stops. A second chain started before the first finished gives nobody
 * twice: each wallet's ledger row is checked in the transaction that pays it.
 */
export const giveEveryone50 = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (!onProduction()) return null;
    const done = await ctx.db
      .query("oneOffRuns")
      .withIndex("by_name", (q) => q.eq("name", GIFT_50))
      .first();
    if (done) return null;
    await ctx.scheduler.runAfter(0, internal.coinsGift.giftBatch, {});
    return null;
  },
});

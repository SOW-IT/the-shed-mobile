import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { query, type MutationCtx } from "./_generated/server";
import { boardOf, coinDay, GOLF_DAY_COINS, PLACE_COINS, placePayout, rewinPayout, START_COINS } from "../shared/coins";
import type { ScoreGameId, GameVersion } from "../shared/games";
import { Ctx, optionalEmail } from "./model";

export const walletOf = (ctx: Ctx, email: string) =>
  ctx.db
    .query("worldWallets")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

export const ensureWallet = async (ctx: MutationCtx, email: string, now: number): Promise<Doc<"worldWallets">> => {
  const found = await walletOf(ctx, email);
  if (found) return found;
  const id = await ctx.db.insert("worldWallets", { email, balance: START_COINS, earnedDay: coinDay(now), earnedToday: 0, items: {}, wallpapers: [] });
  await ctx.db.insert("coinLedger", { email, delta: START_COINS, kind: "start", at: now });
  return (await ctx.db.get("worldWallets", id))!;
};

/**
 * What a run paid, and for which place, when it paid anything. `again` marks
 * a payout for winning 1st back after someone else took it.
 */
export type RunPayout = { coins: number; place?: number; again?: true };

/** What a run already paid, so a resent run gets the same answer and no more coins. */
export const paidForRun = async (ctx: MutationCtx, email: string, runId: string): Promise<RunPayout | null> => {
  const row = await ctx.db
    .query("coinLedger")
    .withIndex("by_email_and_runId", (q) => q.eq("email", email).eq("runId", runId))
    .first();
  if (!row) return null;
  if (row.place === undefined) return { coins: row.delta };
  return row.kind === "rewin" ? { coins: row.delta, place: row.place, again: true } : { coins: row.delta, place: row.place };
};

/** A board's place payouts to someone. Each climbs, so there is at most one per place. */
const placePayouts = (ctx: MutationCtx, email: string, board: string) =>
  ctx.db
    .query("coinLedger")
    .withIndex("by_email_and_board_and_kind", (q) => q.eq("email", email).eq("board", board).eq("kind", "game"))
    .take(PLACE_COINS.length);

const credit = async (ctx: MutationCtx, email: string, coins: number, now: number) => {
  const wallet = await ensureWallet(ctx, email, now);
  const day = coinDay(now);
  const today = wallet.earnedDay === day ? wallet.earnedToday : 0;
  await ctx.db.patch("worldWallets", wallet._id, { balance: wallet.balance + coins, earnedDay: day, earnedToday: today + coins });
};

/**
 * Pays a run that just became someone's best for the place it reached on its
 * game's board: 1st 30, 2nd 20, 3rd 10, less what that board has already paid
 * them. Returns null when it pays nothing: below 3rd, or a place no better
 * than one they've already been paid for.
 */
export const awardPlace = async (
  ctx: MutationCtx,
  email: string,
  run: { runId: string; game: ScoreGameId; version?: GameVersion },
  place: number,
  now: number
): Promise<RunPayout | null> => {
  const board = boardOf(run.game, run.version);
  const paid = await placePayouts(ctx, email, board);
  const paidOnBoard = paid.reduce((sum, row) => sum + row.delta, 0);
  const coins = placePayout(place, paidOnBoard);
  if (coins === 0) return null;
  await credit(ctx, email, coins, now);
  await ctx.db.insert("coinLedger", { email, delta: coins, kind: "game", runId: run.runId, game: run.game, place, board, at: now });
  return { coins, place };
};

/**
 * Pays a run that took 1st back, outright, from someone who had passed this
 * person: 25 the first time on a board, 10 every time after. Returns null
 * when the board never paid them for 1st, so a first 1st pays only its 30.
 */
export const awardRewin = async (
  ctx: MutationCtx,
  email: string,
  run: { runId: string; game: ScoreGameId; version?: GameVersion },
  now: number
): Promise<RunPayout | null> => {
  const board = boardOf(run.game, run.version);
  const paid = await placePayouts(ctx, email, board);
  if (!paid.some((row) => row.place === 1)) return null;
  const before = await ctx.db
    .query("coinLedger")
    .withIndex("by_email_and_board_and_kind", (q) => q.eq("email", email).eq("board", board).eq("kind", "rewin"))
    .first();
  const coins = rewinPayout(before !== null);
  await credit(ctx, email, coins, now);
  await ctx.db.insert("coinLedger", { email, delta: coins, kind: "rewin", runId: run.runId, game: run.game, place: 1, board, at: now });
  return { coins, place: 1, again: true };
};

export const awardQuest = async (ctx: MutationCtx, email: string, quest: string, coins: number, now: number) => {
  if (coins === 0) return;
  await credit(ctx, email, coins, now);
  await ctx.db.insert("coinLedger", { email, delta: coins, kind: "quest", item: quest, at: now });
};

export const awardGolfDay = async (ctx: MutationCtx, email: string, day: string, now: number) => {
  await credit(ctx, email, GOLF_DAY_COINS, now);
  await ctx.db.insert("coinLedger", { email, delta: GOLF_DAY_COINS, kind: "golf-day", item: day, at: now });
};

export const mine = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({ balance: v.number(), items: v.record(v.string(), v.number()), wallpapers: v.array(v.string()), earnedToday: v.number() })
  ),
  handler: async (ctx) => {
    const email = await optionalEmail(ctx);
    if (!email) return null;
    const wallet = await walletOf(ctx, email);
    if (!wallet) return { balance: START_COINS, items: {}, wallpapers: [], earnedToday: 0 };
    const earnedToday = wallet.earnedDay === coinDay(Date.now()) ? wallet.earnedToday : 0;
    return { balance: wallet.balance, items: wallet.items, wallpapers: wallet.wallpapers, earnedToday };
  },
});

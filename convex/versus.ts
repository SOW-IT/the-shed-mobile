import { v } from "convex/values";
import { query, type MutationCtx } from "./_generated/server";
import { Ctx, optionalEmail } from "./model";
import { blockedEither, personArgs, personEmail } from "./world";

/** How a head-to-head game ended for one pair: one of them won, it was drawn, or someone else won (mahjong). */
export type PairOutcome = { winner: string } | "draw" | "neither";

/** The most game rows one pair can have: the Café's kinds and mahjong, with room to spare. */
const PAIR_GAMES_MAX = 20;

const ordered = (one: string, two: string) => (one < two ? [one, two] : [two, one]);

const pairRows = (ctx: Ctx, one: string, two: string) => {
  const [a, b] = ordered(one, two);
  return ctx.db
    .query("worldVersus")
    .withIndex("by_a_and_b_and_game", (q) => q.eq("a", a).eq("b", b))
    .take(PAIR_GAMES_MAX);
};

/** Counts one finished game (or mahjong hand) between two people. */
export const countVersus = async (ctx: MutationCtx, one: string, two: string, game: string, outcome: PairOutcome) => {
  if (one === two) return;
  const [a, b] = ordered(one, two);
  const row = await ctx.db
    .query("worldVersus")
    .withIndex("by_a_and_b_and_game", (q) => q.eq("a", a).eq("b", b).eq("game", game))
    .unique();
  const won = outcome === "draw" || outcome === "neither" ? null : outcome.winner === a ? "aWins" : outcome.winner === b ? "bWins" : null;
  const counts = row ?? { played: 0, aWins: 0, bWins: 0, draws: 0 };
  const next = {
    played: counts.played + 1,
    aWins: counts.aWins + (won === "aWins" ? 1 : 0),
    bWins: counts.bWins + (won === "bWins" ? 1 : 0),
    draws: counts.draws + (outcome === "draw" ? 1 : 0),
  };
  if (row) await ctx.db.patch("worldVersus", row._id, next);
  else await ctx.db.insert("worldVersus", { a, b, game, ...next });
};

const tally = v.object({ played: v.number(), mine: v.number(), theirs: v.number(), draws: v.number() });

/**
 * Your games against one person: a row per game the two of you have played
 * since games were counted by kind, and the Café games from before then as
 * one total. By member id (in the World) or staff profile (not). Reads the
 * other member or profile, the two block rows, at most
 * PAIR_GAMES_MAX worldVersus rows by the pair's index, and the pair's one
 * cafeVersus row: no scan of games.
 */
export const headToHead = query({
  args: personArgs,
  returns: v.union(v.null(), v.object({ games: v.array(v.object({ game: v.string(), ...tally.fields })), earlierCafe: v.union(v.null(), tally) })),
  handler: async (ctx, args) => {
    const email = await optionalEmail(ctx);
    const other = await personEmail(ctx, args);
    if (!email || !other || other === email || (await blockedEither(ctx, email, other))) return null;
    const mineIsA = email < other;
    const rows = await pairRows(ctx, email, other);
    const games = rows
      .filter((row) => row.played > 0)
      .map((row) => ({
        game: row.game,
        played: row.played,
        mine: mineIsA ? row.aWins : row.bWins,
        theirs: mineIsA ? row.bWins : row.aWins,
        draws: row.draws,
      }));
    const [a, b] = ordered(email, other);
    const cafe = await ctx.db
      .query("cafeVersus")
      .withIndex("by_a_and_b", (q) => q.eq("a", a).eq("b", b))
      .unique();
    if (!cafe) return { games, earlierCafe: null };
    // Café games are counted in both tables from 2 Dec 2026; what cafeVersus has beyond the kinds is older.
    const counted = games.filter((g) => g.game !== "mahjong");
    const sum = (pick: (g: (typeof counted)[number]) => number) => counted.reduce((n, g) => n + pick(g), 0);
    const mine = (mineIsA ? cafe.aWins : cafe.bWins) - sum((g) => g.mine);
    const theirs = (mineIsA ? cafe.bWins : cafe.aWins) - sum((g) => g.theirs);
    const draws = cafe.draws - sum((g) => g.draws);
    const earlier = { mine: Math.max(0, mine), theirs: Math.max(0, theirs), draws: Math.max(0, draws) };
    const played = earlier.mine + earlier.theirs + earlier.draws;
    return { games, earlierCafe: played > 0 ? { played, ...earlier } : null };
  },
});

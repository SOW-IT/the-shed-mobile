import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { sydneyToday } from "../shared/forms";
import { courseFor, GOLF_RULES, isGolfDay, isLong } from "../shared/golf/course";
import { readRound, scoreRound, totalHits } from "../shared/golf/round";
import { sydneyMidnight } from "../shared/farm";
import { addDays } from "../shared/twigAbsence";
import { internalMutation, mutation, query } from "./_generated/server";
import { awardGolfDay } from "./coins";
import { MAX_PAGE_SIZE, nameFor, RANK_LIMIT } from "./gameScores";
import { Ctx, optionalEmail, requireEmail } from "./model";

const AFTER_DAYS = ":";

const roundOf = (ctx: Ctx, email: string, course: string) =>
  ctx.db
    .query("golfRounds")
    .withIndex("by_email_and_course", (q) => q.eq("email", email).eq("course", course))
    .unique();

const courseProblem = (course: string, today: string): string | null => {
  if (isLong(course) || course === today || course === addDays(today, -1)) return null;
  return isGolfDay(course) && course < today ? "That course has closed." : "That course isn't open yet.";
};

export const submitRound = mutation({
  args: { course: v.string(), rules: v.number(), shots: v.array(v.array(v.array(v.number()))) },
  returns: v.union(
    v.object({ status: v.literal("counted"), hits: v.number() }),
    v.object({ status: v.literal("kept"), hits: v.number() }),
    v.object({ status: v.literal("refused"), reason: v.string() })
  ),
  handler: async (ctx, { course, rules, shots }) => {
    const email = await requireEmail(ctx);
    const refused = (reason: string) => ({ status: "refused" as const, reason });
    const now = Date.now();
    const early = courseProblem(course, sydneyToday(new Date(now)));
    if (early) return refused(early);
    if (rules !== GOLF_RULES) return refused("Update the app to play Mini Golf.");
    const existing = await roundOf(ctx, email, course);
    if (existing && !isLong(course)) return { status: "kept" as const, hits: existing.hits };
    const played = courseFor(course);
    const round = readRound(played, shots);
    const holes = round && scoreRound(played, round);
    if (!holes) return refused("That round doesn't finish the course.");
    const hits = totalHits(holes);
    if (existing && existing.hits <= hits) return { status: "kept" as const, hits: existing.hits };
    if (existing) await ctx.db.patch("golfRounds", existing._id, { hits, holes, playedAt: now });
    else await ctx.db.insert("golfRounds", { email, course, rules, hits, holes, playedAt: now });
    return { status: "counted" as const, hits };
  },
});

export const myRound = query({
  args: { course: v.string() },
  returns: v.union(
    v.null(),
    v.object({ hits: v.number(), holes: v.array(v.number()), rank: v.union(v.number(), v.null()) })
  ),
  handler: async (ctx, { course }) => {
    const email = await optionalEmail(ctx);
    const mine = email ? await roundOf(ctx, email, course) : null;
    if (!mine) return null;
    const ahead = await ctx.db
      .query("golfRounds")
      .withIndex("by_course_and_hits", (q) => q.eq("course", course).lt("hits", mine.hits))
      .take(RANK_LIMIT);
    return { hits: mine.hits, holes: mine.holes, rank: ahead.length < RANK_LIMIT ? ahead.length + 1 : null };
  },
});

export const board = query({
  args: { course: v.string(), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(v.object({ id: v.id("golfRounds"), name: v.string(), score: v.number(), isMe: v.boolean() })),
  handler: async (ctx, { course, paginationOpts }) => {
    if (paginationOpts.numItems > MAX_PAGE_SIZE) throw new ConvexError(`Ask for at most ${MAX_PAGE_SIZE} rounds at a time.`);
    const email = await optionalEmail(ctx);
    if (!email) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db
      .query("golfRounds")
      .withIndex("by_course_and_hits", (q) => q.eq("course", course))
      .paginate(paginationOpts);
    const page = [];
    for (const row of result.page) {
      page.push({ id: row._id, name: await nameFor(ctx, row.email), score: row.hits, isMe: row.email === email });
    }
    return { ...result, page };
  },
});

export const daysAround = query({
  args: { day: v.string() },
  returns: v.object({ earlier: v.union(v.string(), v.null()), later: v.union(v.string(), v.null()) }),
  handler: async (ctx, { day }) => {
    if (!(await optionalEmail(ctx))) return { earlier: null, later: null };
    const rounds = ctx.db.query("golfRounds");
    const earlier = await rounds.withIndex("by_course_and_hits", (q) => q.lt("course", day)).order("desc").first();
    const later = await ctx.db.query("golfRounds").withIndex("by_course_and_hits", (q) => q.gt("course", day).lt("course", AFTER_DAYS)).first();
    return { earlier: earlier?.course ?? null, later: later?.course ?? null };
  },
});

const inTime = async (ctx: Ctx, day: string, end: number) => {
  for await (const round of ctx.db.query("golfRounds").withIndex("by_course_and_hits", (q) => q.eq("course", day))) {
    if (round.playedAt < end) return round;
  }
  return null;
};

export const payDayWinner = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const today = sydneyToday(new Date(now));
    const day = addDays(today, -1);
    const name = `golf-day:${day}`;
    const paid = await ctx.db
      .query("oneOffRuns")
      .withIndex("by_name", (q) => q.eq("name", name))
      .first();
    if (paid) return null;
    const winner = await inTime(ctx, day, sydneyMidnight(today));
    if (!winner) return null;
    await awardGolfDay(ctx, winner.email, day, now);
    await ctx.db.insert("oneOffRuns", { name, at: now });
    return null;
  },
});

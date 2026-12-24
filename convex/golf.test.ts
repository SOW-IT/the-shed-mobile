import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { solveHole } from "../src/lib/golf/testSolver";
import { sydneyToday } from "../shared/forms";
import { courseFor, EIGHTEEN, GOLF_RULES, MAX_HITS, NINE } from "../shared/golf/course";
import { mostHitsOn } from "../shared/golf/round";
import type { Shot } from "../shared/golf/physics";
import { GOLF_DAY_COINS, START_COINS } from "../shared/coins";
import { sydneyMidnight } from "../shared/farm";
import { addDays } from "../shared/twigAbsence";
import { asUser, newConvex, type T } from "../test/convexFixture";
import { api, internal } from "./_generated/api";
import { MAX_PAGE_SIZE } from "./gameScores";

const ANNA = "anna@sow.org.au";
const BEN = "ben@sow.org.au";
const CARA = "cara@sow.org.au";
const NOW = Date.now();
const today = sydneyToday(new Date(NOW));
const yesterday = addDays(today, -1);
const FEEBLE: Shot = [0, -1000, 1, 0];

const sendable = (shots: readonly (readonly Shot[])[]) => shots.map((hole) => hole.map((shot) => [...shot]));
const worst = (course: string) => sendable(courseFor(course).holes.map(() => Array.from({ length: MAX_HITS }, () => FEEBLE)));
const best = (course: string) => sendable(courseFor(course).holes.map((hole) => solveHole(hole, MAX_HITS) ?? []));
const hitsIn = (shots: number[][][]) => shots.reduce((sum, hole) => sum + hole.length, 0);
const page = { numItems: 25, cursor: null };

const seed = (t: T, email: string, course: string, hits: number, playedAt = Date.now()) =>
  t.run((ctx) => ctx.db.insert("golfRounds", { email, course, rules: GOLF_RULES, hits, holes: [hits], playedAt }));

describe("sending a round", () => {
  test("the server plays the shots itself and keeps the first round of the day", async () => {
    const t = newConvex();
    const shots = best(today);
    const anna = asUser(t, ANNA);
    expect(await anna.mutation(api.golf.submitRound, { course: today, rules: GOLF_RULES, shots: worst(today) })).toEqual({ status: "counted", hits: MAX_HITS });
    expect(await anna.mutation(api.golf.submitRound, { course: today, rules: GOLF_RULES, shots })).toEqual({ status: "kept", hits: MAX_HITS });
    expect(await asUser(t, BEN).mutation(api.golf.submitRound, { course: today, rules: GOLF_RULES, shots })).toEqual({ status: "counted", hits: hitsIn(shots) });
    expect(await asUser(t, BEN).query(api.golf.myRound, { course: today })).toEqual({ hits: hitsIn(shots), holes: shots.map((hole) => hole.length), rank: 1 });
    expect(await anna.query(api.golf.myRound, { course: today })).toMatchObject({ rank: 2 });
  });

  test("yesterday's round still counts, and older or later days don't", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    const send = (course: string, shots = worst(today), rules = GOLF_RULES) => anna.mutation(api.golf.submitRound, { course, rules, shots });
    expect(await send(yesterday)).toMatchObject({ status: "counted" });
    expect(await send(addDays(today, -2))).toEqual({ status: "refused", reason: "That course has closed." });
    expect(await send(addDays(today, 1))).toEqual({ status: "refused", reason: "That course isn't open yet." });
    expect(await send("nonsense")).toMatchObject({ status: "refused" });
    expect(await send(today, worst(today), GOLF_RULES + 1)).toMatchObject({ status: "refused", reason: "Update the app to play Mini Golf." });
    expect(await send(today, [])).toMatchObject({ status: "refused" });
    expect(await send(today, [[[...FEEBLE]]])).toMatchObject({ status: "refused" });
  });

  test("a date that isn't on the calendar is never open, even between yesterday and today", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T02:00:00Z"));
    try {
      const t = newConvex();
      const send = (course: string) => asUser(t, ANNA).mutation(api.golf.submitRound, { course, rules: GOLF_RULES, shots: worst(course) });
      expect(await send("2026-11-31")).toEqual({ status: "refused", reason: "That course has closed." });
      expect(await send("2026-11-99")).toMatchObject({ status: "refused" });
      expect(await send("2026-11-30")).toMatchObject({ status: "counted" });
      expect(await send("2026-12-01")).toMatchObject({ status: "counted" });
      expect(await asUser(t, ANNA).query(api.golf.daysAround, { day: "2026-12-01" })).toEqual({ earlier: "2026-11-30", later: null });
    } finally {
      vi.useRealTimers();
    }
  });

  test("the nine holes keep your best round, however often you play", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    const shots = best(NINE);
    const send = (played: number[][][]) => anna.mutation(api.golf.submitRound, { course: NINE, rules: GOLF_RULES, shots: played });
    expect(await send(worst(NINE))).toEqual({ status: "counted", hits: 9 * MAX_HITS });
    expect(await send(shots)).toEqual({ status: "counted", hits: hitsIn(shots) });
    expect(await send(worst(NINE))).toEqual({ status: "kept", hits: hitsIn(shots) });
    expect(await send(shots.slice(1))).toMatchObject({ status: "refused" });
    const board = await anna.query(api.golf.board, { course: NINE, paginationOpts: page });
    expect(board.page.map(({ score, isMe }) => [score, isMe])).toEqual([[hitsIn(shots), true]]);
    expect(await anna.query(api.golf.myRound, { course: today })).toBeNull();
  });

  test("the eighteen keep your best round on a board of their own", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    const worse = courseFor(EIGHTEEN).holes.map((hole) => Array.from({ length: mostHitsOn(hole) }, () => [...FEEBLE]));
    const better = worse.map((shots, i) => (i === 0 ? (solveHole(courseFor(EIGHTEEN).holes[0], MAX_HITS) ?? []).map((shot) => [...shot]) : shots));
    const send = (shots: number[][][]) => anna.mutation(api.golf.submitRound, { course: EIGHTEEN, rules: GOLF_RULES, shots });
    expect(await send(better)).toEqual({ status: "counted", hits: hitsIn(better) });
    expect(await send(worse)).toEqual({ status: "kept", hits: hitsIn(better) });
    expect(await anna.query(api.golf.myRound, { course: NINE })).toBeNull();
    expect((await anna.query(api.golf.board, { course: EIGHTEEN, paginationOpts: page })).page.map(({ score }) => score)).toEqual([hitsIn(better)]);
  });

  test("it needs an account", async () => {
    await expect(newConvex().mutation(api.golf.submitRound, { course: today, rules: GOLF_RULES, shots: worst(today) })).rejects.toThrow();
  });
});

describe("a day's results", () => {
  test("go from the fewest hits up, for that day only", async () => {
    const t = newConvex();
    await seed(t, ANNA, today, 24);
    await seed(t, BEN, today, 19);
    await seed(t, CARA, yesterday, 12);
    const board = await asUser(t, ANNA).query(api.golf.board, { course: today, paginationOpts: page });
    expect(board.page.map(({ score, isMe }) => [score, isMe])).toEqual([[19, false], [24, true]]);
    expect(await asUser(t, CARA).query(api.golf.myRound, { course: today })).toBeNull();
  });

  test("equal hits share a place", async () => {
    const t = newConvex();
    for (const email of [ANNA, BEN]) await seed(t, email, today, 20);
    await seed(t, CARA, today, 21);
    expect((await asUser(t, BEN).query(api.golf.myRound, { course: today }))?.rank).toBe(1);
    expect((await asUser(t, CARA).query(api.golf.myRound, { course: today }))?.rank).toBe(3);
  });

  test("the day buttons skip days nobody played", async () => {
    const t = newConvex();
    const old = addDays(today, -9);
    await seed(t, ANNA, old, 20);
    await seed(t, ANNA, today, 20);
    await seed(t, ANNA, NINE, 30);
    await seed(t, ANNA, EIGHTEEN, 80);
    const anna = asUser(t, ANNA);
    expect(await anna.query(api.golf.daysAround, { day: today })).toEqual({ earlier: old, later: null });
    expect(await anna.query(api.golf.daysAround, { day: yesterday })).toEqual({ earlier: old, later: today });
    expect(await anna.query(api.golf.daysAround, { day: old })).toEqual({ earlier: null, later: today });
  });

  test("are only for people who signed in, and come in small pages", async () => {
    const t = newConvex();
    await seed(t, ANNA, today, 20);
    expect((await t.query(api.golf.board, { course: today, paginationOpts: page })).page).toEqual([]);
    expect(await t.query(api.golf.myRound, { course: today })).toBeNull();
    expect(await t.query(api.golf.daysAround, { day: yesterday })).toEqual({ earlier: null, later: null });
    const greedy = { numItems: MAX_PAGE_SIZE + 1, cursor: null };
    await expect(asUser(t, ANNA).query(api.golf.board, { course: today, paginationOpts: greedy })).rejects.toThrow(/at most/);
  });
});

describe("the day's prize", () => {
  const midnight = sydneyMidnight(today);
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const prizes = (t: T) =>
    t.run(async (ctx) => (await ctx.db.query("coinLedger").take(50)).filter(({ kind }) => kind === "golf-day").map(({ email, delta, item }) => ({ email, delta, item })));

  test("goes once to the fewest hits, and to whoever finished first on a tie", async () => {
    const t = newConvex();
    await seed(t, ANNA, yesterday, 4, midnight - 3_000);
    await seed(t, BEN, yesterday, 3, midnight - 2_000);
    await seed(t, CARA, yesterday, 3, midnight - 1_000);
    await t.mutation(internal.golf.payDayWinner, {});
    await t.mutation(internal.golf.payDayWinner, {});
    expect(await prizes(t)).toEqual([{ email: BEN, delta: GOLF_DAY_COINS, item: yesterday }]);
    expect((await asUser(t, BEN).query(api.coins.mine, {}))?.balance).toBe(START_COINS + GOLF_DAY_COINS);
  });

  test("a round that arrives after midnight can't win it", async () => {
    const t = newConvex();
    await seed(t, ANNA, yesterday, 2, midnight);
    await t.mutation(internal.golf.payDayWinner, {});
    expect(await prizes(t)).toEqual([]);
    await seed(t, BEN, yesterday, 5, midnight - 1);
    await t.mutation(internal.golf.payDayWinner, {});
    expect(await prizes(t)).toEqual([{ email: BEN, delta: GOLF_DAY_COINS, item: yesterday }]);
  });

  test("today's hole and Nine Holes pay nobody", async () => {
    const t = newConvex();
    await seed(t, ANNA, today, 1);
    await seed(t, ANNA, NINE, 20, midnight - 1);
    await seed(t, ANNA, EIGHTEEN, 60, midnight - 1);
    await t.mutation(internal.golf.payDayWinner, {});
    expect(await prizes(t)).toEqual([]);
  });
});

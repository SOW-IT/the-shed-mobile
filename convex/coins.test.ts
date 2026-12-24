import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { boardOf, coinDay, START_COINS } from "../shared/coins";
import type { ScoreGameId } from "../shared/games";

const ANNA = "anna@sow.org.au";
const BEN = "ben@sow.org.au";
const CARA = "cara@sow.org.au";
const DAN = "dan@sow.org.au";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

let n = 0;
const run = (game: ScoreGameId, score: number, runId = `run-coin-${n++}`) => ({ runId, game, score, durationMs: 600_000, playedAt: Date.now() - 1000 });

const balanceOf = async (t: T, email = ANNA) => (await asUser(t, email).query(api.coins.mine, {}))?.balance;

const submit = (t: T, scores: ReturnType<typeof run>[], email = ANNA) => asUser(t, email).mutation(api.gameScores.submitScores, { scores });

/** Ben, Cara and Dan on Flap with 900, 800 and 700. */
const podium = async (t: T) => {
  await submit(t, [run("flappy", 900)], BEN);
  await submit(t, [run("flappy", 800)], CARA);
  await submit(t, [run("flappy", 700)], DAN);
};

const ledger = (t: T, email = ANNA) =>
  t.run((ctx) =>
    ctx.db
      .query("coinLedger")
      .withIndex("by_email_and_at", (q) => q.eq("email", email))
      .take(50)
  );

describe("coins", () => {
  test(`everyone starts with ${START_COINS}`, async () => {
    const t = newConvex();
    expect(await balanceOf(t)).toBe(START_COINS);
    expect(await t.query(api.coins.mine, {})).toBeNull();
  });

  test("1st on an empty board pays 30, and the ledger says for which place and board", async () => {
    const t = newConvex();
    expect((await submit(t, [run("flappy", 10, "run-first-1")])).coins).toEqual([{ runId: "run-first-1", coins: 30, place: 1 }]);
    expect(await balanceOf(t)).toBe(START_COINS + 30);
    expect(await ledger(t)).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: "game", delta: 30, runId: "run-first-1", game: "flappy", place: 1, board: boardOf("flappy") })])
    );
  });

  test.each([
    [950, 1, 30],
    [850, 2, 20],
    [750, 3, 10],
    [650, 4, 0],
  ])("a best of %i comes %i and pays %i", async (score, place, coins) => {
    const t = newConvex();
    await podium(t);
    const result = await submit(t, [run("flappy", score, "run-place-1")]);
    expect(result.coins).toEqual(coins > 0 ? [{ runId: "run-place-1", coins, place }] : []);
    expect(await balanceOf(t)).toBe(START_COINS + coins);
  });

  test("on a new board, climbing pays the difference: 3rd, then 2nd, then 1st pay 10, 10 and 10, 30 in all", async () => {
    const t = newConvex();
    await podium(t);
    expect((await submit(t, [run("flappy", 750, "run-climb-3")])).coins).toEqual([{ runId: "run-climb-3", coins: 10, place: 3 }]);
    expect((await submit(t, [run("flappy", 850, "run-climb-2")])).coins).toEqual([{ runId: "run-climb-2", coins: 10, place: 2 }]);
    expect((await submit(t, [run("flappy", 950, "run-climb-1")])).coins).toEqual([{ runId: "run-climb-1", coins: 10, place: 1 }]);
    expect(await balanceOf(t)).toBe(START_COINS + 30);
  });

  test("jumping from 3rd straight to 1st pays 20", async () => {
    const t = newConvex();
    await podium(t);
    await submit(t, [run("flappy", 750)]);
    expect((await submit(t, [run("flappy", 950, "run-jump-1")])).coins).toEqual([{ runId: "run-jump-1", coins: 20, place: 1 }]);
    expect(await balanceOf(t)).toBe(START_COINS + 30);
  });

  test("a place pays once: knocked off 1st and climbing back to 2nd pays nothing", async () => {
    const t = newConvex();
    await submit(t, [run("flappy", 500)]);
    await submit(t, [run("flappy", 600)], BEN);
    await submit(t, [run("flappy", 700)], CARA);
    await submit(t, [run("flappy", 800)], DAN);
    expect(await asUser(t, ANNA).query(api.gameScores.myLeaderboardPlace, { game: "flappy" })).toEqual({ score: 500, rank: 4 });
    expect((await submit(t, [run("flappy", 750)])).coins).toEqual([]);
    expect(await balanceOf(t)).toBe(START_COINS + 30);
  });

  test("a lower place than one already paid pays nothing", async () => {
    const t = newConvex();
    await podium(t);
    await submit(t, [run("flappy", 850)]);
    await submit(t, [run("flappy", 950)], CARA);
    await submit(t, [run("flappy", 960)], DAN);
    expect((await submit(t, [run("flappy", 870)])).coins).toEqual([]);
    expect(await balanceOf(t)).toBe(START_COINS + 20);
  });

  test("a tie shares the place, as the leaderboard shows it", async () => {
    const t = newConvex();
    await podium(t);
    expect((await submit(t, [run("flappy", 900, "run-tie-1")])).coins).toEqual([{ runId: "run-tie-1", coins: 30, place: 1 }]);
    const board = await asUser(t, "reader@sow.org.au").query(api.gameScores.leaderboard, { game: "flappy" });
    expect(board.top.slice(0, 2).map((row) => row.rank)).toEqual([1, 1]);
  });

  test("a run that isn't a new best pays nothing, even in the top 3", async () => {
    const t = newConvex();
    await podium(t);
    await submit(t, [run("flappy", 950)]);
    expect((await submit(t, [run("flappy", 950, "run-same-1")])).coins).toEqual([]);
    expect((await submit(t, [run("flappy", 920, "run-lower-1")])).coins).toEqual([]);
    expect(await balanceOf(t)).toBe(START_COINS + 30);
  });

  test("a run pays once, however often it's sent", async () => {
    const t = newConvex();
    const once = run("flappy", 800, "run-once-1");
    await submit(t, [once]);
    expect((await submit(t, [once])).coins).toEqual([{ runId: "run-once-1", coins: 30, place: 1 }]);
    expect((await submit(t, [once, once])).coins).toEqual([{ runId: "run-once-1", coins: 30, place: 1 }]);
    expect(await balanceOf(t)).toBe(START_COINS + 30);
  });

  test("a run sent twice in its first batch pays once", async () => {
    const t = newConvex();
    const twice = run("flappy", 800, "run-twice-1");
    expect((await submit(t, [twice, twice])).coins).toEqual([{ runId: "run-twice-1", coins: 30, place: 1 }]);
    expect(await balanceOf(t)).toBe(START_COINS + 30);
  });

  test("a batch climbing the board pays each step", async () => {
    const t = newConvex();
    await podium(t);
    const result = await submit(t, [run("flappy", 750, "run-batch-3"), run("flappy", 950, "run-batch-1")]);
    expect(result.coins).toEqual([
      { runId: "run-batch-3", coins: 10, place: 3 },
      { runId: "run-batch-1", coins: 20, place: 1 },
    ]);
  });

  test("each game has its own board, Swoop's too", async () => {
    const t = newConvex();
    const result = await submit(t, [run("flappy", 800), run("shooter", 5000), run("runner", 3000), run("glider", 3000, "run-glider-1")]);
    expect(result.coins).toContainEqual({ runId: "run-glider-1", coins: 30, place: 1 });
    expect(await balanceOf(t)).toBe(START_COINS + 120);
    expect(await ledger(t)).toContainEqual(expect.objectContaining({ runId: "run-glider-1", board: boardOf("glider") }));
  });

  test("there's no daily cap: every board can pay its 30 on one day", async () => {
    const t = newConvex();
    await submit(t, [run("flappy", 800), run("shooter", 5000), run("runner", 3000), run("glider", 3000)]);
    expect(await asUser(t, ANNA).query(api.coins.mine, {})).toMatchObject({ balance: START_COINS + 120, earnedToday: 120 });
  });

  test("a place still pays after 200 coins earned today", async () => {
    const t = newConvex();
    await t.run(async (ctx) => {
      await ctx.db.insert("worldWallets", { email: ANNA, balance: START_COINS + 200, earnedDay: coinDay(Date.now()), earnedToday: 200, items: {}, wallpapers: [] });
    });
    expect((await submit(t, [run("flappy", 800, "run-past-200")])).coins).toEqual([{ runId: "run-past-200", coins: 30, place: 1 }]);
    expect(await asUser(t, ANNA).query(api.coins.mine, {})).toMatchObject({ balance: START_COINS + 230, earnedToday: 230 });
  });

  test("score-band payouts from before keep their answer and don't count against a board", async () => {
    const t = newConvex();
    const old = run("flappy", 800, "run-old-band");
    await t.run(async (ctx) => {
      await ctx.db.insert("worldWallets", { email: ANNA, balance: START_COINS + 20, earnedDay: "2000-01-01", earnedToday: 0, items: {}, wallpapers: [] });
      await ctx.db.insert("coinLedger", { email: ANNA, delta: 20, kind: "game", runId: old.runId, game: "flappy", at: 0 });
    });
    expect((await submit(t, [old])).coins).toEqual([{ runId: "run-old-band", coins: 20 }]);
    expect(await balanceOf(t)).toBe(START_COINS + 20);
    expect((await submit(t, [run("flappy", 900, "run-new-best")])).coins).toEqual([{ runId: "run-new-best", coins: 30, place: 1 }]);
    expect(await balanceOf(t)).toBe(START_COINS + 50);
  });

  test("a rejected run pays nothing", async () => {
    const t = newConvex();
    const result = await submit(t, [{ ...run("flappy", 800, "run-too-fast"), durationMs: 1000 }]);
    expect(result.coins).toEqual([]);
    expect(await balanceOf(t)).toBe(START_COINS);
  });
});

describe("people paid under the old amounts (50, 25, 10)", () => {
  /** Anna on Flap with `score`, paid `delta` for `place` before 1st, 2nd and 3rd paid 30, 20 and 10. */
  const paidBefore = (t: T, place: number, delta: number, score: number) =>
    t.run(async (ctx) => {
      const runId = `run-old-${place}`;
      await ctx.db.insert("worldWallets", { email: ANNA, balance: START_COINS + delta, earnedDay: "2000-01-01", earnedToday: 0, items: {}, wallpapers: [] });
      await ctx.db.insert("coinLedger", { email: ANNA, delta, kind: "game", runId, game: "flappy", place, board: boardOf("flappy"), at: 0 });
      await ctx.db.insert("gameScores", { email: ANNA, game: "flappy", score, runId, durationMs: 600_000, playedAt: 0, updatedAt: 0 });
    });

  test("paid 50 for 1st: a new best pays nothing more, and nothing is taken back", async () => {
    const t = newConvex();
    await podium(t);
    await paidBefore(t, 1, 50, 1000);
    expect((await submit(t, [run("flappy", 1100)])).coins).toEqual([]);
    expect(await balanceOf(t)).toBe(START_COINS + 50);
    expect(await ledger(t)).toEqual([expect.objectContaining({ kind: "game", delta: 50, place: 1, runId: "run-old-1" })]);
  });

  test("paid 25 for 2nd: reaching 1st pays 30 less 25, so 5", async () => {
    const t = newConvex();
    await podium(t);
    await paidBefore(t, 2, 25, 850);
    expect((await submit(t, [run("flappy", 870)])).coins).toEqual([]);
    expect((await submit(t, [run("flappy", 950, "run-old-2-to-1")])).coins).toEqual([{ runId: "run-old-2-to-1", coins: 5, place: 1 }]);
    expect(await balanceOf(t)).toBe(START_COINS + 30);
    expect(await ledger(t)).toContainEqual(expect.objectContaining({ delta: 25, place: 2, runId: "run-old-2" }));
  });

  test("paid 10 for 3rd: 2nd pays 10 more, then 1st 10 more", async () => {
    const t = newConvex();
    await podium(t);
    await paidBefore(t, 3, 10, 750);
    expect((await submit(t, [run("flappy", 850, "run-old-3-to-2")])).coins).toEqual([{ runId: "run-old-3-to-2", coins: 10, place: 2 }]);
    expect((await submit(t, [run("flappy", 950, "run-old-2-to-1")])).coins).toEqual([{ runId: "run-old-2-to-1", coins: 10, place: 1 }]);
    expect(await balanceOf(t)).toBe(START_COINS + 30);
  });
});

describe("winning 1st back", () => {
  /** Anna takes 1st (30), then Ben passes her. */
  const knockedOff = async (t: T) => {
    expect((await submit(t, [run("flappy", 500, "run-anna-first")])).coins).toEqual([{ runId: "run-anna-first", coins: 30, place: 1 }]);
    await submit(t, [run("flappy", 600)], BEN);
  };

  test("pays 25 the first time, then 10 every time after, with no cap", async () => {
    const t = newConvex();
    await knockedOff(t);
    expect((await submit(t, [run("flappy", 700, "run-back-1")])).coins).toEqual([{ runId: "run-back-1", coins: 25, place: 1, again: true }]);
    await submit(t, [run("flappy", 800)], BEN);
    expect((await submit(t, [run("flappy", 900, "run-back-2")])).coins).toEqual([{ runId: "run-back-2", coins: 10, place: 1, again: true }]);
    await submit(t, [run("flappy", 1000)], CARA);
    expect((await submit(t, [run("flappy", 1100, "run-back-3")])).coins).toEqual([{ runId: "run-back-3", coins: 10, place: 1, again: true }]);
    expect(await balanceOf(t)).toBe(START_COINS + 30 + 25 + 10 + 10);
    expect(await asUser(t, ANNA).query(api.coins.mine, {})).toMatchObject({ earnedToday: 75 });
    expect(await ledger(t)).toContainEqual(
      expect.objectContaining({ kind: "rewin", delta: 25, runId: "run-back-1", game: "flappy", place: 1, board: boardOf("flappy") })
    );
  });

  test("four re-wins on a board all pay, and 2nd and 3rd on it still pay as before", async () => {
    const t = newConvex();
    await knockedOff(t);
    for (let i = 0; i < 4; i++) {
      await submit(t, [run("flappy", 1000 + i * 200)], BEN);
      await submit(t, [run("flappy", 1100 + i * 200)]);
    }
    expect(await balanceOf(t)).toBe(START_COINS + 30 + 25 + 10 * 3);
    expect((await submit(t, [run("flappy", 100, "run-cara-3")], CARA)).coins).toEqual([{ runId: "run-cara-3", coins: 10, place: 3 }]);
    expect((await submit(t, [run("flappy", 1650, "run-cara-2")], CARA)).coins).toEqual([{ runId: "run-cara-2", coins: 10, place: 2 }]);
  });

  test("beating your own best while still 1st pays nothing", async () => {
    const t = newConvex();
    await submit(t, [run("flappy", 500)]);
    await submit(t, [run("flappy", 400)], BEN);
    expect((await submit(t, [run("flappy", 600)])).coins).toEqual([]);
    expect(await balanceOf(t)).toBe(START_COINS + 30);
  });

  test("tying whoever passed you for 1st beats nobody and pays nothing", async () => {
    const t = newConvex();
    await knockedOff(t);
    expect((await submit(t, [run("flappy", 600)])).coins).toEqual([]);
    expect(await balanceOf(t)).toBe(START_COINS + 30);
  });

  test("sharing 1st and then going clear of the other person isn't winning it back", async () => {
    const t = newConvex();
    await submit(t, [run("flappy", 500)]);
    await submit(t, [run("flappy", 500)], BEN);
    expect((await submit(t, [run("flappy", 600)])).coins).toEqual([]);
  });

  test("taking 1st for the first time after being passed pays its 30, not a re-win", async () => {
    const t = newConvex();
    await podium(t);
    await submit(t, [run("flappy", 850)]);
    expect((await submit(t, [run("flappy", 950, "run-first-time")])).coins).toEqual([{ runId: "run-first-time", coins: 10, place: 1 }]);
    expect(await balanceOf(t)).toBe(START_COINS + 30);
  });

  test("a resent re-win pays once and gets the same answer", async () => {
    const t = newConvex();
    await knockedOff(t);
    const back = run("flappy", 700, "run-back-resent");
    await submit(t, [back]);
    expect((await submit(t, [back])).coins).toEqual([{ runId: "run-back-resent", coins: 25, place: 1, again: true }]);
    expect((await submit(t, [back, back])).coins).toEqual([{ runId: "run-back-resent", coins: 25, place: 1, again: true }]);
    expect(await balanceOf(t)).toBe(START_COINS + 55);
  });

  test("each board counts its own re-wins", async () => {
    const t = newConvex();
    await knockedOff(t);
    await submit(t, [run("flappy", 700)]);
    await submit(t, [run("runner", 500)]);
    await submit(t, [run("runner", 600)], BEN);
    expect((await submit(t, [run("runner", 700, "run-runner-back")])).coins).toEqual([{ runId: "run-runner-back", coins: 25, place: 1, again: true }]);
  });
});

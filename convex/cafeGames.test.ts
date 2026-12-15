import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { packStack, packStoneMove, stackOf, type StoneDirection, type StoneKind } from "../shared/cafeStones";
import { SEATS } from "../shared/world";
import { alikeOwner, alikePlace } from "../shared/cafeAlike";
import { CAFE_AWAY_GRACE_MS, CAFE_CHALLENGE_MS, CAFE_GAME_ORDER, CAFE_KEEP_MS, CAFE_QUIET_MS, CAFE_TURN_MS, CAFE_WATCH_TOUCH_MS, CAFE_WATCH_TTL_MS, CAFE_WATCH_WRITE_MS, newBoard } from "../shared/cafeGames";

const ANNA = "anna@sow.org.au";
const BEN = "ben@sow.org.au";
const CARA = "cara@sow.org.au";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
const REFILL = 13_000;
const near = (ms: number) => expect.closeTo(ms, -2);
const EMOTE_GAP = 5_000;

const rows = (t: T) =>
  t.run(async (ctx) => ({
    challenges: await ctx.db.query("cafeChallenges").collect(),
    games: await ctx.db.query("cafeGames").collect(),
    boards: await ctx.db.query("cafeBoards").collect(),
    records: await ctx.db.query("cafeRecords").collect(),
    quiet: await ctx.db.query("cafeQuiet").collect(),
  }));

const inCafe = async (t: T, email: string) => {
  const who = asUser(t, email);
  await who.mutation(api.world.join, {});
  const moved = await who.mutation(api.world.travel, { to: "cafe" });
  if (!moved.ok) throw new Error("travel refused");
  const member = (await t.run((ctx) => ctx.db.query("worldMembers").withIndex("by_email", (q) => q.eq("email", email)).unique()))!;
  return { who, memberId: member._id, roomId: moved.roomId };
};

const trio = async () => {
  const t = newConvex();
  const anna = await inCafe(t, ANNA);
  const ben = await inCafe(t, BEN);
  const cara = await inCafe(t, CARA);
  later(REFILL);
  return { t, anna, ben, cara };
};

const startGame = async (kind = "fourInARow") => {
  const set = await trio();
  const { t, anna, ben } = set;
  expect(await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind })).toEqual({ ok: true });
  const [sent] = (await rows(t)).challenges;
  expect(await ben.who.mutation(api.cafeGames.respond, { challengeId: sent._id, accept: true, plays: [...CAFE_GAME_ORDER] })).toEqual({ ok: true });
  const game = (await rows(t)).games[0];
  return { ...set, gameId: game._id };
};

const boardOf = async (t: T, gameId: Id<"cafeGames">) =>
  (await t.run((ctx) => ctx.db.query("cafeBoards").withIndex("by_gameId", (q) => q.eq("gameId", gameId)).unique()))!;

describe("the same-table prompt", () => {
  test("sitting at the same table prompts both people, with no game picked yet", async () => {
    const { t, anna, ben, cara } = await trio();
    await anna.who.mutation(api.world.sit, { seat: "table-a-left" });
    expect((await rows(t)).challenges).toHaveLength(0);
    await ben.who.mutation(api.world.sit, { seat: "table-a-right" });
    const { challenges, quiet } = await rows(t);
    expect(challenges).toMatchObject([{ from: BEN, to: ANNA, table: "table-a", expiresAt: near(Date.now() + CAFE_CHALLENGE_MS) }]);
    expect(challenges[0].kind).toBeUndefined();
    expect(quiet).toHaveLength(1);
    expect((await anna.who.query(api.cafeGames.mine, {}))?.challenges).toMatchObject([{ other: ben.memberId, picked: "nobody", table: "table-a" }]);
    expect((await ben.who.query(api.cafeGames.mine, {}))?.challenges).toMatchObject([{ other: anna.memberId, picked: "nobody" }]);
    expect((await cara.who.query(api.cafeGames.mine, {}))?.challenges).toEqual([]);
  });

  test("other tables, the couch and other places don't prompt", async () => {
    const { t, anna, ben, cara } = await trio();
    await anna.who.mutation(api.world.sit, { seat: "table-a-left" });
    await ben.who.mutation(api.world.sit, { seat: "table-b-right" });
    await cara.who.mutation(api.world.sit, { seat: "couch-0" });
    expect((await rows(t)).challenges).toHaveLength(0);
    const elsewhere = newConvex();
    const dana = asUser(elsewhere, "dana@sow.org.au");
    await dana.mutation(api.world.join, {});
    await dana.mutation(api.world.travel, { to: "chapel" });
    await dana.mutation(api.world.sit, { seat: SEATS.chapel[0].id });
    expect((await rows(elsewhere)).challenges).toHaveLength(0);
  });

  test("standing and sitting again doesn't prompt the same pair for a few minutes", async () => {
    const { t, anna, ben } = await trio();
    await anna.who.mutation(api.world.sit, { seat: "table-a-left" });
    await ben.who.mutation(api.world.sit, { seat: "table-a-right" });
    const [first] = (await rows(t)).challenges;
    await anna.who.mutation(api.cafeGames.respond, { challengeId: first._id, accept: false });
    later(2000);
    await ben.who.mutation(api.world.move, { toX: 0, toZ: 2 });
    await ben.who.mutation(api.world.sit, { seat: "table-a-right" });
    expect((await rows(t)).challenges).toHaveLength(0);
    later(CAFE_QUIET_MS);
    await t.mutation(internal.cafeGames.forget, { pair: `${ANNA} ${BEN}` });
    expect((await rows(t)).quiet).toHaveLength(0);
    await ben.who.mutation(api.world.move, { toX: 0, toZ: 2 });
    await ben.who.mutation(api.world.sit, { seat: "table-a-right" });
    expect((await rows(t)).challenges).toHaveLength(1);
  });

  test("a quiet mark refreshed since isn't forgotten early", async () => {
    const { t } = await trio();
    await t.run((ctx) => ctx.db.insert("cafeQuiet", { pair: "x y", at: Date.now() }));
    await t.mutation(internal.cafeGames.forget, { pair: "x y" });
    await t.mutation(internal.cafeGames.forget, { pair: "nobody" });
    expect((await rows(t)).quiet).toHaveLength(1);
  });

  test("no prompt between blocked people, people already asked, or someone playing", async () => {
    const { t, anna, ben, cara } = await trio();
    await t.run((ctx) => ctx.db.insert("worldBlocks", { email: ANNA, blockedEmail: BEN, blockedName: "ben" }));
    await anna.who.mutation(api.world.sit, { seat: "table-a-left" });
    await ben.who.mutation(api.world.sit, { seat: "table-a-right" });
    expect((await rows(t)).challenges).toHaveLength(0);
    await cara.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "ticTacToe" });
    await ben.who.mutation(api.world.move, { toX: 0, toZ: 2 });
    await cara.who.mutation(api.world.sit, { seat: "table-b-left" });
    await ben.who.mutation(api.world.sit, { seat: "table-b-right" });
    expect((await rows(t)).challenges).toHaveLength(1);
    const [asked] = (await rows(t)).challenges;
    await ben.who.mutation(api.cafeGames.respond, { challengeId: asked._id, accept: true });
    later(REFILL);
    const dana = await inCafe(t, "dana@sow.org.au");
    await dana.who.mutation(api.world.sit, { seat: "table-c-left" });
    await cara.who.mutation(api.world.move, { toX: 0, toZ: 2 });
    await cara.who.mutation(api.world.sit, { seat: "table-c-right" });
    expect((await rows(t)).challenges).toHaveLength(0);
  });

  test("either person picks a game and the other accepts", async () => {
    const { t, anna, ben } = await trio();
    await anna.who.mutation(api.world.sit, { seat: "table-a-left" });
    await ben.who.mutation(api.world.sit, { seat: "table-a-right" });
    const [prompt] = (await rows(t)).challenges;
    expect(await anna.who.mutation(api.cafeGames.respond, { challengeId: prompt._id, accept: true })).toEqual({ ok: false, reason: "Pick a game first." });
    await expect(anna.who.mutation(api.cafeGames.pick, { challengeId: prompt._id, kind: "chess" })).rejects.toThrow(/Pick a game/);
    expect(await anna.who.mutation(api.cafeGames.pick, { challengeId: prompt._id, kind: "dotsAndBoxes" })).toEqual({ ok: true });
    expect(await ben.who.mutation(api.cafeGames.pick, { challengeId: prompt._id, kind: "ticTacToe" })).toEqual({ ok: false, reason: "They've picked one already." });
    expect((await ben.who.query(api.cafeGames.mine, {}))?.challenges).toMatchObject([{ kind: "dotsAndBoxes", picked: "them" }]);
    expect(await anna.who.mutation(api.cafeGames.respond, { challengeId: prompt._id, accept: true })).toEqual({ ok: false, reason: "Waiting for them to answer." });
    expect(await ben.who.mutation(api.cafeGames.respond, { challengeId: prompt._id, accept: true })).toEqual({ ok: true });
    const { games, challenges } = await rows(t);
    expect(challenges).toEqual([]);
    expect(games).toMatchObject([{ kind: "dotsAndBoxes", a: ANNA, b: BEN }]);
  });
});

describe("tap to challenge", () => {
  test("a challenge goes to them; accepting starts a game with the challenger first", async () => {
    const { t, anna, ben, gameId } = await startGame("ticTacToe");
    const mine = await anna.who.query(api.cafeGames.mine, {});
    expect(mine?.game).toMatchObject({ id: gameId, kind: "ticTacToe", side: "a", opponent: ben.memberId, away: false, board: { turn: "a" } });
    expect((await ben.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ side: "b", opponent: anna.memberId });
    expect((await boardOf(t, gameId)).turnEndsAt).toEqual(near(Date.now() + CAFE_TURN_MS));
  });

  test("a new challenge replaces your last one", async () => {
    const { t, anna, ben, cara } = await trio();
    await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "fourInARow" });
    await anna.who.mutation(api.cafeGames.challenge, { to: cara.memberId, kind: "fiveInARow" });
    expect((await rows(t)).challenges).toMatchObject([{ to: CARA, kind: "fiveInARow", pickedBy: ANNA }]);
    expect((await anna.who.query(api.cafeGames.mine, {}))?.challenges).toMatchObject([{ picked: "me", otherName: "cara" }]);
  });

  test("refused outside the Café, to yourself, to someone gone or blocked, and too often", async () => {
    const { t, anna, ben, cara } = await trio();
    await expect(anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "go" })).rejects.toThrow(/Pick a game/);
    expect(await anna.who.mutation(api.cafeGames.challenge, { to: anna.memberId, kind: "fourInARow" })).toEqual({ ok: false, reason: "That's you." });
    await t.run((ctx) => ctx.db.insert("worldBlocks", { email: CARA, blockedEmail: ANNA, blockedName: "anna" }));
    expect(await anna.who.mutation(api.cafeGames.challenge, { to: cara.memberId, kind: "fourInARow" })).toEqual({ ok: false, reason: "They've left the Café." });
    await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "fourInARow" });
    await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "fourInARow" });
    await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "fourInARow" });
    expect(await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "fourInARow" })).toMatchObject({ ok: false, retryInMs: expect.any(Number) });
    later(REFILL);
    await ben.who.mutation(api.world.travel, { to: "garden" });
    expect(await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "fourInARow" })).toEqual({ ok: false, reason: "They've left the Café." });
    expect(await ben.who.mutation(api.cafeGames.challenge, { to: anna.memberId, kind: "fourInARow" })).toEqual({ ok: false, reason: "Games are played in the Café." });
  });

  test("a challenge runs out after about 30 seconds", async () => {
    const { t, anna, ben } = await trio();
    await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "fourInARow" });
    const [sent] = (await rows(t)).challenges;
    await t.mutation(internal.cafeGames.expire, { challengeId: sent._id });
    expect((await rows(t)).challenges).toHaveLength(1);
    later(CAFE_CHALLENGE_MS);
    expect(await ben.who.mutation(api.cafeGames.respond, { challengeId: sent._id, accept: true })).toEqual({ ok: false, reason: "That's gone. Ask them again." });
    expect(await ben.who.mutation(api.cafeGames.pick, { challengeId: sent._id, kind: "ticTacToe" })).toEqual({ ok: false, reason: "That's gone." });
    await t.mutation(internal.cafeGames.expire, { challengeId: sent._id });
    expect((await rows(t)).challenges).toHaveLength(0);
  });

  test("declining removes it and keeps the pair quiet", async () => {
    const { t, anna, ben } = await trio();
    await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "fourInARow" });
    const [sent] = (await rows(t)).challenges;
    expect(await ben.who.mutation(api.cafeGames.respond, { challengeId: sent._id, accept: false })).toEqual({ ok: true });
    const { challenges, quiet } = await rows(t);
    expect(challenges).toEqual([]);
    expect(quiet).toMatchObject([{ pair: `${ANNA} ${BEN}` }]);
  });

  test("accepting after the challenger left, or once someone's playing, is refused", async () => {
    const { t, anna, ben, cara } = await trio();
    await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "fourInARow" });
    await cara.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "ticTacToe" });
    const sent = (await rows(t)).challenges;
    await t.run((ctx) =>
      ctx.db.insert("cafeGames", { roomId: anna.roomId, kind: "fourInARow", a: ANNA, b: "x@sow.org.au", aName: "anna", bName: "x", startedAt: Date.now() })
    );
    expect(await ben.who.mutation(api.cafeGames.respond, { challengeId: sent[0]._id, accept: true })).toEqual({ ok: false, reason: "One of you is already playing." });
    await cara.who.mutation(api.world.travel, { to: "garden" });
    expect(await ben.who.mutation(api.cafeGames.respond, { challengeId: sent[1]._id, accept: true })).toEqual({ ok: false, reason: "They've left the Café." });
  });
});

describe("one game at a time", () => {
  test("nobody playing can challenge or be challenged", async () => {
    const { anna, ben, cara } = await startGame();
    expect(await cara.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "fourInARow" })).toEqual({ ok: false, reason: "They're playing a game already." });
    expect(await anna.who.mutation(api.cafeGames.challenge, { to: cara.memberId, kind: "fourInARow" })).toEqual({ ok: false, reason: "Finish your game first." });
  });
});

describe("moves", () => {
  test("the server turns away moves out of turn, illegal moves and strangers", async () => {
    const { anna, ben, cara, gameId } = await startGame();
    expect(await ben.who.mutation(api.cafeGames.move, { gameId, move: 0 })).toEqual({ ok: false, reason: "It's not your turn." });
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 9 })).toEqual({ ok: false, reason: "You can't go there." });
    expect(await cara.who.mutation(api.cafeGames.move, { gameId, move: 0 })).toEqual({ ok: false, reason: "That isn't your game." });
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 3 })).toEqual({ ok: true });
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 3 })).toEqual({ ok: false, reason: "It's not your turn." });
  });

  test("a win ends the game, records it for both, and shows to spectators until then", async () => {
    const { anna, ben, cara, gameId } = await startGame();
    expect(await cara.who.query(api.cafeGames.playing, { roomId: cara.roomId })).toEqual([{ id: gameId, a: anna.memberId, b: ben.memberId, kind: "fourInARow" }]);
    for (const [who, column] of [[anna, 0], [ben, 1], [anna, 0], [ben, 1], [anna, 0], [ben, 1]] as const) {
      expect(await who.who.mutation(api.cafeGames.move, { gameId, move: column })).toEqual({ ok: true });
    }
    await anna.who.mutation(api.cafeGames.move, { gameId, move: 0 });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ result: { winner: "a", why: "played" }, board: { line: [14, 21, 28, 35] } });
    expect(await ben.who.mutation(api.cafeGames.move, { gameId, move: 2 })).toEqual({ ok: false, reason: "That game's over." });
    expect(await cara.who.query(api.cafeGames.playing, { roomId: cara.roomId })).toEqual([]);
    expect(await cara.who.query(api.cafeGames.record, { memberId: anna.memberId })).toEqual([{ kind: "fourInARow", wins: 1, losses: 0, draws: 0 }]);
    expect(await cara.who.query(api.cafeGames.record, { memberId: ben.memberId })).toEqual([{ kind: "fourInARow", wins: 0, losses: 1, draws: 0 }]);
  });

  test("records add up across games, draws included", async () => {
    const { t, anna, ben, gameId } = await startGame("ticTacToe");
    const game = (await t.run((ctx) => ctx.db.get("cafeGames", gameId)))!;
    await t.run(async (ctx) => {
      await ctx.db.insert("cafeRecords", { email: ANNA, kind: "ticTacToe", wins: 2, losses: 1, draws: 0 });
    });
    const board = await boardOf(t, gameId);
    await t.run((ctx) => ctx.db.patch("cafeBoards", board._id, { board: { ...board.board, cells: [1, 2, 1, 1, 2, 2, 2, 1, 0], turn: "a" } }));
    await anna.who.mutation(api.cafeGames.move, { gameId, move: 8 });
    expect(game.kind).toBe("ticTacToe");
    expect(await ben.who.query(api.cafeGames.record, { memberId: anna.memberId })).toEqual([{ kind: "ticTacToe", wins: 2, losses: 1, draws: 1 }]);
    expect(await anna.who.query(api.cafeGames.record, { memberId: ben.memberId })).toEqual([{ kind: "ticTacToe", wins: 0, losses: 0, draws: 1 }]);
  });

  test("giving up loses the game", async () => {
    const { anna, ben, cara, gameId } = await startGame();
    expect(await cara.who.mutation(api.cafeGames.giveUp, { gameId })).toEqual({ ok: false, reason: "That game's over." });
    expect(await ben.who.mutation(api.cafeGames.giveUp, { gameId })).toEqual({ ok: true });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.result).toEqual({ winner: "a", why: "gaveUp" });
    expect(await ben.who.mutation(api.cafeGames.giveUp, { gameId })).toEqual({ ok: false, reason: "That game's over." });
  });
});

describe("the turn timer", () => {
  test("a missed turn passes; a second miss in a row loses; old timers do nothing", async () => {
    const { t, anna, ben, gameId } = await startGame();
    later(CAFE_TURN_MS);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: 0 });
    expect((await boardOf(t, gameId))).toMatchObject({ moves: 1, board: { turn: "b", missed: { a: 1, b: 0 } } });
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: 0 });
    expect((await boardOf(t, gameId)).moves).toBe(1);
    await ben.who.mutation(api.cafeGames.move, { gameId, move: 0 });
    later(CAFE_TURN_MS);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: 2 });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.result).toEqual({ winner: "b", why: "timeout" });
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: 2 });
  });

  test("in Dots and Boxes the server draws a random free line, resets the clock, and the game plays on", async () => {
    const { t, anna, ben, gameId } = await startGame("dotsAndBoxes");
    const timers = () => t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    const pending = async () => (await timers()).filter((job) => job.name.endsWith("timeout") && job.state.kind === "pending");
    later(CAFE_TURN_MS);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: 0 });
    const first = await boardOf(t, gameId);
    expect(first).toMatchObject({ moves: 1, turnEndsAt: near(Date.now() + CAFE_TURN_MS), board: { turn: "b", missed: { a: 1, b: 0 } } });
    expect(first.board.cells.filter((cell) => cell !== 0)).toEqual([1]);
    expect(first.board.cells[first.board.last!]).toBe(1);
    expect((await pending()).map((job) => job.args[0])).toContainEqual({ gameId, moves: 1 });
    const taken = first.board.last!;
    expect(await ben.who.mutation(api.cafeGames.move, { gameId, move: taken })).toEqual({ ok: false, reason: "You can't go there." });
    expect(await ben.who.mutation(api.cafeGames.move, { gameId, move: taken === 0 ? 1 : 0 })).toEqual({ ok: true });
    for (let moves = 2; moves < 6; moves++) {
      later(CAFE_TURN_MS);
      await t.mutation(internal.cafeGames.timeout, { gameId, moves });
    }
    const after = await boardOf(t, gameId);
    expect(after.moves).toBe(6);
    expect(after.board.cells.filter((cell) => cell !== 0)).toHaveLength(6);
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.result).toBeUndefined();
  });

  test("in Dots and Boxes a timed-out last line finishes the game on boxes", async () => {
    const { t, anna, gameId } = await startGame("dotsAndBoxes");
    const board = newBoard("dotsAndBoxes");
    const nearlyFull = { ...board, cells: board.cells.map((_, i) => (i === 0 ? 0 : 2)), boxes: board.boxes.map((_, i) => (i < 3 ? 1 : 2)) };
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("cafeBoards").withIndex("by_gameId", (q) => q.eq("gameId", gameId)).unique())!;
      await ctx.db.patch("cafeBoards", row._id, { board: nearlyFull });
    });
    later(CAFE_TURN_MS);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: 0 });
    expect((await boardOf(t, gameId)).board.cells.every((cell) => cell !== 0)).toBe(true);
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.result).toEqual({ winner: "b", why: "played" });
  });
});

describe("leaving forfeits after a grace period", () => {
  test("stepping out and back in time keeps the game going", async () => {
    const { t, anna, gameId } = await startGame();
    await anna.who.mutation(api.world.travel, { to: "garden" });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.away).toBe(true);
    later(REFILL / 2);
    await anna.who.mutation(api.world.travel, { to: "chapel" });
    later(REFILL / 2);
    await anna.who.mutation(api.world.travel, { to: "campfire" });
    await anna.who.mutation(api.world.travel, { to: "cafe" });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.away).toBe(false);
    later(CAFE_AWAY_GRACE_MS);
    await t.mutation(internal.cafeGames.checkAway, { gameId });
    expect((await rows(t)).games[0].endedAt).toBeUndefined();
  });

  test("leaving the World for longer than the grace period loses", async () => {
    const { t, anna, ben, gameId } = await startGame();
    await ben.who.mutation(api.world.leave, {});
    later(CAFE_AWAY_GRACE_MS - 1000);
    await t.mutation(internal.cafeGames.checkAway, { gameId });
    expect((await rows(t)).games[0].endedAt).toBeUndefined();
    later(1000);
    await t.mutation(internal.cafeGames.checkAway, { gameId });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.result).toEqual({ winner: "a", why: "left" });
    await t.mutation(internal.cafeGames.checkAway, { gameId });
  });

  test("leaving and coming back to the World in time keeps it", async () => {
    const { t, ben } = await startGame();
    await ben.who.mutation(api.world.leave, {});
    later(5000);
    await ben.who.mutation(api.world.join, {});
    expect((await rows(t)).games[0].awayB).toBeUndefined();
  });

  test("player a leaving loses too, and both gone ends it with no record", async () => {
    const first = await startGame();
    await first.anna.who.mutation(api.world.travel, { to: "garden" });
    later(CAFE_AWAY_GRACE_MS);
    await first.t.mutation(internal.cafeGames.checkAway, { gameId: first.gameId });
    expect((await rows(first.t)).games[0].result).toEqual({ winner: "b", why: "left" });
    const second = await startGame();
    await second.anna.who.mutation(api.world.leave, {});
    await second.ben.who.mutation(api.world.leave, {});
    later(CAFE_AWAY_GRACE_MS);
    await second.t.mutation(internal.cafeGames.checkAway, { gameId: second.gameId });
    const { games, records } = await rows(second.t);
    expect(games[0].result).toEqual({ winner: "draw", why: "abandoned" });
    expect(records).toEqual([]);
  });
});

describe("rematch and clean-up", () => {
  test("both asking for a rematch starts a new game with the other player first", async () => {
    const { t, anna, ben, gameId } = await startGame();
    expect(await anna.who.mutation(api.cafeGames.rematch, { gameId })).toEqual({ ok: false, reason: "That game's gone." });
    await anna.who.mutation(api.cafeGames.giveUp, { gameId });
    expect(await anna.who.mutation(api.cafeGames.rematch, { gameId })).toEqual({ ok: true });
    expect(await anna.who.mutation(api.cafeGames.rematch, { gameId })).toEqual({ ok: true });
    expect((await ben.who.query(api.cafeGames.mine, {}))?.game?.rematch).toBe("a");
    expect(await ben.who.mutation(api.cafeGames.rematch, { gameId })).toEqual({ ok: true });
    const games = (await rows(t)).games;
    expect(games).toHaveLength(2);
    expect(games[1]).toMatchObject({ a: BEN, b: ANNA });
    expect(games[0].next).toBe(games[1]._id);
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ id: games[1]._id, side: "b" });
    expect(await ben.who.mutation(api.cafeGames.rematch, { gameId })).toEqual({ ok: true });
  });

  test("a rematch needs both still in the Café and free", async () => {
    const { t, anna, ben, cara, gameId } = await startGame();
    await anna.who.mutation(api.cafeGames.giveUp, { gameId });
    await anna.who.mutation(api.cafeGames.rematch, { gameId });
    await t.run((ctx) =>
      ctx.db.insert("cafeGames", { roomId: cara.roomId, kind: "fourInARow", a: ANNA, b: CARA, aName: "anna", bName: "cara", startedAt: Date.now() })
    );
    expect(await ben.who.mutation(api.cafeGames.rematch, { gameId })).toEqual({ ok: false, reason: "One of you is already playing." });
    await anna.who.mutation(api.world.travel, { to: "garden" });
    const { aName } = (await rows(t)).games[0];
    expect(await ben.who.mutation(api.cafeGames.rematch, { gameId })).toEqual({ ok: false, reason: `${aName} left.` });
  });

  const stateOf = (t: T, memberId: Id<"worldMembers">) =>
    t.run(async (ctx) => (await ctx.db.query("worldState").withIndex("by_memberId", (q) => q.eq("memberId", memberId)).unique())!);

  test("asking for a rematch then the other player closing shows they left, and their offer goes with them", async () => {
    const { t, anna, ben, gameId } = await startGame();
    await ben.who.mutation(api.cafeGames.giveUp, { gameId });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ left: false });
    await anna.who.mutation(api.cafeGames.rematch, { gameId });
    await ben.who.mutation(api.cafeGames.close, { gameId });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ id: gameId, rematch: "a", left: true });
    expect(await anna.who.mutation(api.cafeGames.rematch, { gameId })).toEqual({ ok: true });
    await anna.who.mutation(api.cafeGames.close, { gameId });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toBeNull();
    expect((await rows(t)).games).toHaveLength(1);
  });

  test("the other player leaving first turns a rematch down, and leaving the World counts too", async () => {
    const { t, anna, ben, gameId } = await startGame();
    await ben.who.mutation(api.cafeGames.giveUp, { gameId });
    await ben.who.mutation(api.cafeGames.rematch, { gameId });
    await ben.who.mutation(api.cafeGames.close, { gameId });
    expect((await rows(t)).games[0].rematch).toBeUndefined();
    const { bName } = (await rows(t)).games[0];
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ left: true });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.rematch).toBeUndefined();
    expect(await anna.who.mutation(api.cafeGames.rematch, { gameId })).toEqual({ ok: false, reason: `${bName} left.` });
    expect((await rows(t)).games[0].rematch).toBeUndefined();

    const second = await startGame();
    await second.anna.who.mutation(api.cafeGames.giveUp, { gameId: second.gameId });
    await second.anna.who.mutation(api.cafeGames.rematch, { gameId: second.gameId });
    await second.ben.who.mutation(api.world.leave, {});
    expect((await second.anna.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ rematch: "a", left: true });

    // Walking out of the Café and coming straight back still counts as having left the finished game.
    const third = await startGame();
    await third.anna.who.mutation(api.cafeGames.giveUp, { gameId: third.gameId });
    await third.anna.who.mutation(api.cafeGames.rematch, { gameId: third.gameId });
    await third.ben.who.mutation(api.world.travel, { to: "garden" });
    later(5000);
    await third.ben.who.mutation(api.world.travel, { to: "cafe" });
    expect((await third.anna.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ rematch: "a", left: true });
    expect((await third.ben.who.query(api.cafeGames.mine, {}))?.game).toBeNull();
  });

  test("both closing clears the game for both, and an offer from someone who closed is gone", async () => {
    const { t, anna, ben, gameId } = await startGame();
    await anna.who.mutation(api.cafeGames.giveUp, { gameId });
    await anna.who.mutation(api.cafeGames.rematch, { gameId });
    await anna.who.mutation(api.cafeGames.close, { gameId });
    expect((await ben.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ left: true });
    expect((await ben.who.query(api.cafeGames.mine, {}))?.game?.rematch).toBeUndefined();
    await ben.who.mutation(api.cafeGames.close, { gameId });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toBeNull();
    expect((await ben.who.query(api.cafeGames.mine, {}))?.game).toBeNull();
    expect((await rows(t)).games[0]).toMatchObject({ closedA: true, closedB: true });
  });

  test("a live game never reads as left", async () => {
    const { anna, ben } = await startGame();
    await ben.who.mutation(api.world.travel, { to: "garden" });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ left: false });
  });

  test("the winner cheers and the loser cries, the same as scissors paper rock; a draw does neither", async () => {
    const { t, anna, ben, gameId } = await startGame();
    expect((await stateOf(t, anna.memberId)).act).toBeUndefined();
    await ben.who.mutation(api.cafeGames.giveUp, { gameId });
    expect((await stateOf(t, anna.memberId)).act).toEqual({ emote: "cheer", at: near(Date.now()) });
    expect((await stateOf(t, ben.memberId)).act).toEqual({ emote: "cry", at: near(Date.now()) });
    await anna.who.mutation(api.cafeGames.rematch, { gameId });
    await ben.who.mutation(api.cafeGames.rematch, { gameId });
    later(EMOTE_GAP);
    const next = (await rows(t)).games[1];
    const board = await boardOf(t, next._id);
    await t.run((ctx) => ctx.db.patch("cafeGames", next._id, { kind: "ticTacToe" }));
    await t.run((ctx) => ctx.db.patch("cafeBoards", board._id, { board: { ...newBoard("ticTacToe"), cells: [1, 2, 1, 1, 2, 2, 2, 1, 0], turn: "a" } }));
    await ben.who.mutation(api.cafeGames.move, { gameId: next._id, move: 8 });
    expect((await rows(t)).games[1].result).toEqual({ winner: "draw", why: "played" });
    expect((await stateOf(t, anna.memberId)).act?.emote).toBe("cheer");
    expect((await stateOf(t, anna.memberId)).act?.at).toBeLessThan(Date.now() - EMOTE_GAP / 2);
  });

  test("only someone still in the World gets an emote", async () => {
    const { t, anna, ben, gameId } = await startGame();
    await ben.who.mutation(api.world.leave, {});
    await anna.who.mutation(api.cafeGames.giveUp, { gameId });
    expect((await rows(t)).games[0].result).toEqual({ winner: "b", why: "gaveUp" });
    expect((await stateOf(t, anna.memberId)).act?.emote).toBe("cry");
    expect(await t.run((ctx) => ctx.db.query("worldState").withIndex("by_memberId", (q) => q.eq("memberId", ben.memberId)).unique())).toBeNull();
  });

  test("an abandoned game can't be replayed", async () => {
    const { t, anna, gameId } = await startGame();
    await t.run((ctx) => ctx.db.patch("cafeGames", gameId, { endedAt: Date.now(), result: { winner: "draw", why: "abandoned" } }));
    expect(await anna.who.mutation(api.cafeGames.rematch, { gameId })).toEqual({ ok: false, reason: "That game's gone." });
  });

  test("a finished game and its board go a couple of minutes after the end", async () => {
    const { t, anna, gameId } = await startGame();
    await t.mutation(internal.cafeGames.clear, { gameId });
    expect((await rows(t)).games).toHaveLength(1);
    await anna.who.mutation(api.cafeGames.giveUp, { gameId });
    later(CAFE_KEEP_MS);
    await t.mutation(internal.cafeGames.clear, { gameId });
    const { games, boards, records } = await rows(t);
    expect(games).toEqual([]);
    expect(boards).toEqual([]);
    expect(records).toHaveLength(2);
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toBeNull();
    await t.mutation(internal.cafeGames.clear, { gameId });
  });
});

describe("closing a finished game", () => {
  test("a closed result stays closed for that player only, across fresh loads", async () => {
    const { t, anna, ben, cara, gameId } = await startGame();
    expect(await anna.who.mutation(api.cafeGames.close, { gameId })).toEqual({ ok: false, reason: "Finish your game first." });
    expect(await cara.who.mutation(api.cafeGames.close, { gameId })).toEqual({ ok: false, reason: "That isn't your game." });
    await ben.who.mutation(api.cafeGames.giveUp, { gameId });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ id: gameId, result: { winner: "a", why: "gaveUp" } });
    expect(await anna.who.mutation(api.cafeGames.close, { gameId })).toEqual({ ok: true });
    expect(await anna.who.mutation(api.cafeGames.close, { gameId })).toEqual({ ok: true });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toBeNull();
    expect((await ben.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ id: gameId });
    expect(await ben.who.mutation(api.cafeGames.close, { gameId })).toEqual({ ok: true });
    expect((await ben.who.query(api.cafeGames.mine, {}))?.game).toBeNull();
    expect((await rows(t)).games[0]).toMatchObject({ closedA: true, closedB: true });
    later(CAFE_KEEP_MS);
    await t.mutation(internal.cafeGames.clear, { gameId });
    expect(await anna.who.mutation(api.cafeGames.close, { gameId })).toEqual({ ok: true });
  });

  test("a closed game doesn't hide the next one, and an older result never comes back", async () => {
    const { t, anna, ben, gameId } = await startGame();
    await ben.who.mutation(api.cafeGames.giveUp, { gameId });
    await anna.who.mutation(api.cafeGames.rematch, { gameId });
    await ben.who.mutation(api.cafeGames.rematch, { gameId });
    const next = (await rows(t)).games[1]._id;
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ id: next });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.result).toBeUndefined();
    await anna.who.mutation(api.cafeGames.giveUp, { gameId: next });
    await anna.who.mutation(api.cafeGames.close, { gameId: next });
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game).toBeNull();
  });
});

describe("head-to-head", () => {
  test("wins and draws between two people, from each side, and nothing for yourself, strangers or a block", async () => {
    const { t, anna, ben, cara, gameId } = await startGame();
    expect(await anna.who.query(api.cafeGames.versus, { memberId: ben.memberId })).toBeNull();
    await ben.who.mutation(api.cafeGames.giveUp, { gameId });
    expect(await anna.who.query(api.cafeGames.versus, { memberId: ben.memberId })).toEqual({ mine: 1, theirs: 0, draws: 0 });
    expect(await ben.who.query(api.cafeGames.versus, { memberId: anna.memberId })).toEqual({ mine: 0, theirs: 1, draws: 0 });
    await anna.who.mutation(api.cafeGames.rematch, { gameId });
    await ben.who.mutation(api.cafeGames.rematch, { gameId });
    const second = (await rows(t)).games[1]._id;
    await anna.who.mutation(api.cafeGames.giveUp, { gameId: second });
    expect(await anna.who.query(api.cafeGames.versus, { memberId: ben.memberId })).toEqual({ mine: 1, theirs: 1, draws: 0 });
    await ben.who.mutation(api.cafeGames.rematch, { gameId: second });
    await anna.who.mutation(api.cafeGames.rematch, { gameId: second });
    const third = (await rows(t)).games[2];
    const board = await boardOf(t, third._id);
    await t.run((ctx) => ctx.db.patch("cafeGames", third._id, { kind: "ticTacToe" }));
    await t.run((ctx) => ctx.db.patch("cafeBoards", board._id, { board: { ...newBoard("ticTacToe"), cells: [1, 2, 1, 1, 2, 2, 2, 1, 0], turn: "a" } }));
    await anna.who.mutation(api.cafeGames.move, { gameId: third._id, move: 8 });
    expect(await ben.who.query(api.cafeGames.versus, { memberId: anna.memberId })).toEqual({ mine: 1, theirs: 1, draws: 1 });
    expect((await t.run((ctx) => ctx.db.query("cafeVersus").collect())).length).toBe(1);
    // The profile's head to head splits them by game; nothing is older than the split.
    const split = await ben.who.query(api.versus.headToHead, { memberId: anna.memberId });
    expect(split?.earlierCafe).toBeNull();
    expect(split?.games).toEqual(
      expect.arrayContaining([
        { game: (await rows(t)).games[0].kind, played: 2, mine: 1, theirs: 1, draws: 0 },
        { game: "ticTacToe", played: 1, mine: 0, theirs: 0, draws: 1 },
      ])
    );
    expect(await anna.who.query(api.cafeGames.versus, { memberId: anna.memberId })).toBeNull();
    expect(await cara.who.query(api.cafeGames.versus, { memberId: anna.memberId })).toBeNull();
    expect(await t.query(api.cafeGames.versus, { memberId: anna.memberId })).toBeNull();
    await t.run((ctx) => ctx.db.insert("worldBlocks", { email: BEN, blockedEmail: ANNA, blockedName: "anna" }));
    expect(await anna.who.query(api.cafeGames.versus, { memberId: ben.memberId })).toBeNull();
  });

  test("an abandoned game doesn't count", async () => {
    const { t, anna, ben, gameId } = await startGame();
    await anna.who.mutation(api.world.leave, {});
    await ben.who.mutation(api.world.leave, {});
    later(CAFE_AWAY_GRACE_MS);
    await t.mutation(internal.cafeGames.checkAway, { gameId });
    expect(await t.run((ctx) => ctx.db.query("cafeVersus").collect())).toEqual([]);
    expect(await t.run((ctx) => ctx.db.query("worldVersus").collect())).toEqual([]);
  });
});

describe("who can see what", () => {
  test("nothing for people outside the World or the room, and no records across a block", async () => {
    const { t, anna, ben, cara } = await startGame();
    const stranger = asUser(t, "dana@sow.org.au");
    expect(await stranger.query(api.cafeGames.mine, {})).toBeNull();
    expect(await stranger.query(api.cafeGames.playing, { roomId: anna.roomId })).toBeNull();
    expect(await t.query(api.cafeGames.record, { memberId: anna.memberId })).toEqual([]);
    await t.run((ctx) => ctx.db.insert("worldBlocks", { email: CARA, blockedEmail: ANNA, blockedName: "anna" }));
    expect(await cara.who.query(api.cafeGames.record, { memberId: anna.memberId })).toEqual([]);
    expect(await cara.who.query(api.cafeGames.playing, { roomId: cara.roomId })).toEqual([]);
    await ben.who.mutation(api.world.travel, { to: "garden" });
    expect(await anna.who.query(api.cafeGames.playing, { roomId: anna.roomId })).toEqual([]);
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.opponent).toBeNull();
  });
});

describe("spectating", () => {
  const watchers = async (t: T) => t.run((ctx) => ctx.db.query("cafeWatchers").collect());
  const countFor = async (who: { query: T["query"] }) => (await who.query(api.cafeGames.mine, {}))?.game?.watchers;

  test("a spectator sees the live board but can't move, give up, ask for a rematch or close it", async () => {
    const { t, anna, ben, cara, gameId } = await startGame();
    expect(await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" })).toEqual({ ok: true });
    expect(await cara.who.query(api.cafeGames.watching, { gameId })).toEqual({
      id: gameId,
      kind: "fourInARow",
      a: { member: anna.memberId, name: expect.any(String) },
      b: { member: ben.memberId, name: expect.any(String) },
      board: newBoard("fourInARow"),
      turnEndsAt: expect.any(Number),
    });
    expect(await cara.who.mutation(api.cafeGames.move, { gameId, move: 0 })).toEqual({ ok: false, reason: "That isn't your game." });
    expect(await cara.who.mutation(api.cafeGames.giveUp, { gameId })).toEqual({ ok: false, reason: "That game's over." });
    expect(await cara.who.mutation(api.cafeGames.rematch, { gameId })).toEqual({ ok: false, reason: "That game's gone." });
    expect(await cara.who.mutation(api.cafeGames.close, { gameId })).toEqual({ ok: false, reason: "That isn't your game." });
    expect((await boardOf(t, gameId)).moves).toBe(0);
    expect((await rows(t)).games[0].endedAt).toBeUndefined();
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 3 })).toEqual({ ok: true });
    expect((await cara.who.query(api.cafeGames.watching, { gameId }))?.board.cells[38]).toBe(1);
    expect(await cara.who.query(api.cafeGames.mine, {})).toEqual({ challenges: [], game: null });
  });

  test("players can't watch their own game, and strangers, other rooms and blocks can't watch at all", async () => {
    const { t, anna, cara, gameId } = await startGame();
    expect(await anna.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" })).toEqual({ ok: false, reason: "That's your game." });
    expect(await anna.who.query(api.cafeGames.watching, { gameId })).toBeNull();
    const stranger = asUser(t, "dana@sow.org.au");
    expect(await stranger.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" })).toEqual({ ok: false, reason: "That game isn't here." });
    expect(await stranger.query(api.cafeGames.watching, { gameId })).toBeNull();
    const elsewhere = asUser(t, "eve@sow.org.au");
    await elsewhere.mutation(api.world.join, {});
    expect(await elsewhere.mutation(api.world.travel, { to: "garden" })).toMatchObject({ ok: true });
    expect(await elsewhere.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" })).toEqual({ ok: false, reason: "That game isn't here." });
    expect(await elsewhere.query(api.cafeGames.watching, { gameId })).toBeNull();
    await t.run((ctx) => ctx.db.insert("worldBlocks", { email: ANNA, blockedEmail: CARA, blockedName: "cara" }));
    expect(await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" })).toEqual({ ok: false, reason: "That game isn't here." });
    expect(await cara.who.query(api.cafeGames.watching, { gameId })).toBeNull();
    expect(await watchers(t)).toEqual([]);
  });

  test("the watch count goes up and down, and a heartbeat doesn't count twice", async () => {
    const { t, anna, ben, cara, gameId } = await startGame();
    const dana = await inCafe(t, "dana@sow.org.au");
    expect(await countFor(anna.who)).toBe(0);
    await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" });
    expect(await countFor(anna.who)).toBe(1);
    await dana.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" });
    await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" });
    expect(await countFor(anna.who)).toBe(2);
    expect(await countFor(ben.who)).toBe(2);
    await cara.who.mutation(api.cafeGames.unwatch, { gameId, visit: "tab-1" });
    await cara.who.mutation(api.cafeGames.unwatch, { gameId, visit: "tab-1" });
    expect(await countFor(ben.who)).toBe(1);
    expect(await cara.who.query(api.cafeGames.watching, { gameId })).not.toBeNull();
  });

  test("one account watching from two tabs counts once, and closing one tab leaves the other watching", async () => {
    const { t, anna, cara, gameId } = await startGame();
    await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" });
    await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-2" });
    expect(await watchers(t)).toHaveLength(2);
    expect(await countFor(anna.who)).toBe(1);
    await anna.who.mutation(api.cafeGames.giveUp, { gameId });
    expect(await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-3" })).toEqual({ ok: true });
    await cara.who.mutation(api.cafeGames.unwatch, { gameId, visit: "tab-1" });
    await cara.who.mutation(api.cafeGames.unwatch, { gameId, visit: "tab-3" });
    expect((await watchers(t)).map((row) => row.visit)).toEqual(["tab-2"]);
    expect(await cara.who.query(api.cafeGames.watching, { gameId })).toMatchObject({ result: { why: "gaveUp" } });
    await cara.who.mutation(api.cafeGames.unwatch, { gameId, visit: "tab-2" });
    expect(await cara.who.query(api.cafeGames.watching, { gameId })).toBeNull();
  });

  test("leaving the Café for another place stops watching at once", async () => {
    const { t, anna, cara, gameId } = await startGame();
    await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" });
    expect(await countFor(anna.who)).toBe(1);
    expect(await cara.who.mutation(api.world.travel, { to: "garden" })).toMatchObject({ ok: true });
    expect(await watchers(t)).toEqual([]);
    expect(await countFor(anna.who)).toBe(0);
  });

  test("a spectator who stops sending heartbeats is swept, and one who leaves the World goes at once", async () => {
    const { t, anna, cara, gameId } = await startGame();
    const dana = await inCafe(t, "dana@sow.org.au");
    await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" });
    await dana.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" });
    const firstAt = (await watchers(t))[0].at;
    later(CAFE_WATCH_WRITE_MS - 1000);
    await dana.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" });
    expect((await watchers(t)).map((row) => row.at)).toEqual([firstAt, firstAt]);
    later(CAFE_WATCH_TOUCH_MS - CAFE_WATCH_WRITE_MS - 1000);
    await dana.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" });
    expect((await watchers(t)).find((row) => row.email === "dana@sow.org.au")?.at).toBe(Date.now());
    later(CAFE_WATCH_TTL_MS - CAFE_WATCH_TOUCH_MS + 4000);
    await t.mutation(internal.world.sweep, {});
    expect((await watchers(t)).map((row) => row.email)).toEqual(["dana@sow.org.au"]);
    expect(await countFor(anna.who)).toBe(1);
    await dana.who.mutation(api.world.leave, {});
    expect(await watchers(t)).toEqual([]);
    expect(await countFor(anna.who)).toBe(0);
  });

  test("a finished game stops being watchable, except for the result its spectators already had open", async () => {
    const { t, anna, cara, gameId } = await startGame();
    const dana = await inCafe(t, "dana@sow.org.au");
    await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" });
    await anna.who.mutation(api.cafeGames.giveUp, { gameId });
    expect(await cara.who.query(api.cafeGames.watching, { gameId })).toMatchObject({ result: { winner: "b", why: "gaveUp" } });
    later(CAFE_WATCH_TOUCH_MS);
    expect(await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" })).toEqual({ ok: true });
    expect(await dana.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" })).toEqual({ ok: false, reason: "That game's over." });
    expect(await dana.who.query(api.cafeGames.watching, { gameId })).toBeNull();
    await cara.who.mutation(api.cafeGames.unwatch, { gameId, visit: "tab-1" });
    expect(await cara.who.query(api.cafeGames.watching, { gameId })).toBeNull();
    expect(await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" })).toEqual({ ok: false, reason: "That game's over." });
    await dana.who.mutation(api.world.leave, {});
    const eve = await inCafe(t, "eve@sow.org.au");
    await t.run((ctx) => ctx.db.insert("cafeWatchers", { gameId, email: "eve@sow.org.au", at: Date.now() }));
    later(CAFE_KEEP_MS);
    await t.mutation(internal.cafeGames.clear, { gameId });
    expect(await watchers(t)).toEqual([]);
    expect(await eve.who.query(api.cafeGames.watching, { gameId })).toBeNull();
    expect(await eve.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" })).toEqual({ ok: false, reason: "That game's over." });
  });
});

describe("Reversi", () => {
  // A real game where the tenth move leaves the second player with nowhere to go.
  const PASSING = [26, 18, 44, 25, 24, 45, 46, 32, 9, 16];

  test("starts on the usual four, flips on the server, and turns away moves that flip nothing", async () => {
    const { t, anna, ben, cara, gameId } = await startGame("reversi");
    expect((await boardOf(t, gameId)).board.cells).toEqual(newBoard("reversi").cells);
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 0 })).toEqual({ ok: false, reason: "That doesn't turn any over." });
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 27 })).toEqual({ ok: false, reason: "You can't go there." });
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 64 })).toEqual({ ok: false, reason: "You can't go there." });
    expect(await ben.who.mutation(api.cafeGames.move, { gameId, move: 19 })).toEqual({ ok: false, reason: "It's not your turn." });
    expect(await cara.who.mutation(api.cafeGames.move, { gameId, move: 19 })).toEqual({ ok: false, reason: "That isn't your game." });
    expect((await boardOf(t, gameId)).moves).toBe(0);
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 19 })).toEqual({ ok: true });
    const { board } = (await anna.who.query(api.cafeGames.mine, {}))!.game!;
    expect(board).toMatchObject({ turn: "b", last: 19, flipped: [27] });
    expect(board.cells[27]).toBe(1);
  });

  test("a player with no move is passed over, and both see the note", async () => {
    const { t, anna, ben, gameId } = await startGame("reversi");
    for (const move of PASSING) {
      const { board } = await boardOf(t, gameId);
      const who = board.turn === "a" ? anna : ben;
      expect(await who.who.mutation(api.cafeGames.move, { gameId, move })).toEqual({ ok: true });
    }
    const { board } = await boardOf(t, gameId);
    expect(board.passed).toBeDefined();
    expect(board.turn).not.toBe(board.passed);
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.board.passed).toBe(board.passed);
    expect((await ben.who.query(api.cafeGames.mine, {}))?.game?.result).toBeUndefined();
  });

  test("the clock plays a legal square for whoever's turn it is, and the game goes on", async () => {
    const { t, anna, gameId } = await startGame("reversi");
    later(CAFE_TURN_MS);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: 0 });
    const row = await boardOf(t, gameId);
    expect(row.moves).toBe(1);
    expect([19, 26, 37, 44]).toContain(row.board.last);
    expect(row.board).toMatchObject({ turn: "b", missed: { a: 1, b: 0 } });
    expect(row.board.cells.filter((cell) => cell === 1)).toHaveLength(4);
    expect(row.turnEndsAt).toEqual(near(Date.now() + CAFE_TURN_MS));
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.result).toBeUndefined();
  });
});

describe("Mancala", () => {
  const setCells = async (t: T, gameId: Id<"cafeGames">, cells: number[], turn: "a" | "b" = "a") =>
    t.run(async (ctx) => {
      const row = (await ctx.db.query("cafeBoards").withIndex("by_gameId", (q) => q.eq("gameId", gameId)).unique())!;
      await ctx.db.patch("cafeBoards", row._id, { board: { ...newBoard("mancala"), cells, turn } });
    });

  test("starts with four in every pit, sows on the server, and turns away pits that aren't the mover's or are empty", async () => {
    const { t, anna, ben, cara, gameId } = await startGame("mancala");
    expect((await boardOf(t, gameId)).board.cells).toEqual(newBoard("mancala").cells);
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 9 })).toEqual({ ok: false, reason: "That isn't your pit." });
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 6 })).toEqual({ ok: false, reason: "That isn't your pit." });
    expect(await ben.who.mutation(api.cafeGames.move, { gameId, move: 9 })).toEqual({ ok: false, reason: "It's not your turn." });
    expect(await cara.who.mutation(api.cafeGames.move, { gameId, move: 2 })).toEqual({ ok: false, reason: "That isn't your game." });
    expect((await boardOf(t, gameId)).moves).toBe(0);
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 3 })).toEqual({ ok: true });
    const { board } = (await ben.who.query(api.cafeGames.mine, {}))!.game!;
    expect(board).toMatchObject({ turn: "b", last: 3, before: newBoard("mancala").cells });
    expect(board.cells).toEqual([4, 4, 4, 0, 5, 5, 1, 5, 4, 4, 4, 4, 4, 0]);
    expect(await ben.who.mutation(api.cafeGames.move, { gameId, move: 9 })).toEqual({ ok: true });
    expect((await boardOf(t, gameId)).board.turn).toBe("b");
    await setCells(t, gameId, [4, 0, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 1 })).toEqual({ ok: false, reason: "That pit's empty." });
  });

  test("a last stone in the store keeps the turn, with a fresh clock", async () => {
    const { t, anna, gameId } = await startGame("mancala");
    later(10_000);
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 2 })).toEqual({ ok: true });
    const row = await boardOf(t, gameId);
    expect(row.board.turn).toBe("a");
    expect(row.turnEndsAt).toEqual(near(Date.now() + CAFE_TURN_MS));
  });

  test("the clock sows a pit for whoever's turn it is, and the game goes on", async () => {
    const { t, anna, gameId } = await startGame("mancala");
    later(CAFE_TURN_MS);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: 0 });
    const row = await boardOf(t, gameId);
    expect(row.moves).toBe(1);
    expect([0, 1, 2, 3, 4, 5]).toContain(row.board.last);
    expect(row.board.missed).toEqual({ a: 1, b: 0 });
    expect(row.board.cells.reduce((sum, n) => sum + n, 0)).toBe(48);
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.result).toBeUndefined();
  });

  test("emptying a side ends the game, the rest goes to its owner, and most in the store wins", async () => {
    const { t, anna, gameId } = await startGame("mancala");
    await setCells(t, gameId, [0, 0, 0, 0, 0, 1, 20, 3, 0, 0, 0, 2, 0, 22]);
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 5 })).toEqual({ ok: true });
    expect((await boardOf(t, gameId)).board.cells).toEqual([0, 0, 0, 0, 0, 0, 21, 0, 0, 0, 0, 0, 0, 27]);
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.result).toEqual({ winner: "b", why: "played" });
  });
});

describe("Memory Match", () => {
  // Pairs side by side: cards 0 and 1 are picture 1, 2 and 3 picture 2, and so on.
  const PAIRED = Array.from({ length: 24 }, (_, i) => Math.floor(i / 2) + 1);
  const dealPaired = (t: T, gameId: Id<"cafeGames">) =>
    t.run(async (ctx) => {
      const row = (await ctx.db.query("cafeBoards").withIndex("by_gameId", (q) => q.eq("gameId", gameId)).unique())!;
      await ctx.db.patch("cafeBoards", row._id, { layout: PAIRED });
    });
  const flip = async (who: { who: ReturnType<typeof asUser> }, gameId: Id<"cafeGames">, move: number) =>
    expect(await who.who.mutation(api.cafeGames.move, { gameId, move })).toEqual({ ok: true });

  test("the server deals and keeps the layout; players and watchers only ever get the cards face up", async () => {
    const { t, anna, ben, cara, gameId } = await startGame("memoryMatch");
    const row = await boardOf(t, gameId);
    expect(row.layout).toHaveLength(24);
    expect([...row.layout!].sort((p, q) => p - q)).toEqual([...PAIRED]);
    expect(row.board.cells).toEqual(newBoard("memoryMatch").cells);
    await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "tab-1" });
    const seen = async () => [
      (await anna.who.query(api.cafeGames.mine, {}))!.game!,
      (await ben.who.query(api.cafeGames.mine, {}))!.game!,
      (await cara.who.query(api.cafeGames.watching, { gameId }))!,
    ];
    for (const view of await seen()) {
      expect(view).not.toHaveProperty("layout");
      expect(view.board.cells.every((card) => card === 0)).toBe(true);
    }
    await flip(anna, gameId, 7);
    for (const view of await seen()) {
      expect(view).not.toHaveProperty("layout");
      expect(view.board.cells.flatMap((card, i) => (card === 0 ? [] : [i]))).toEqual([7]);
      expect(view.board.cells[7]).toBe(row.layout![7]);
    }
  });

  test("turns away a face-up card, the other player and someone else", async () => {
    const { t, anna, ben, cara, gameId } = await startGame("memoryMatch");
    await dealPaired(t, gameId);
    await flip(anna, gameId, 0);
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 0 })).toEqual({ ok: false, reason: "That card's face up already." });
    expect(await anna.who.mutation(api.cafeGames.move, { gameId, move: 24 })).toEqual({ ok: false, reason: "You can't go there." });
    expect(await ben.who.mutation(api.cafeGames.move, { gameId, move: 1 })).toEqual({ ok: false, reason: "It's not your turn." });
    expect(await cara.who.mutation(api.cafeGames.move, { gameId, move: 1 })).toEqual({ ok: false, reason: "That isn't your game." });
    expect((await boardOf(t, gameId)).moves).toBe(1);
  });

  test("one clock covers both cards; a match keeps the turn with a fresh clock, a mismatch passes it", async () => {
    const { t, anna, ben, gameId } = await startGame("memoryMatch");
    await dealPaired(t, gameId);
    const started = (await boardOf(t, gameId)).turnEndsAt;
    later(10_000);
    await flip(anna, gameId, 0);
    expect((await boardOf(t, gameId)).turnEndsAt).toBe(started);
    later(10_000);
    await flip(anna, gameId, 1);
    let row = await boardOf(t, gameId);
    expect(row.board).toMatchObject({ turn: "a", flipped: [0, 1], faces: [1, 1] });
    expect(row.turnEndsAt).toEqual(near(Date.now() + CAFE_TURN_MS));
    await flip(anna, gameId, 2);
    await flip(anna, gameId, 4);
    row = await boardOf(t, gameId);
    expect(row.board).toMatchObject({ turn: "b", flipped: [2, 4], faces: [2, 3] });
    expect(row.board.cells[2]).toBe(0);
    expect(row.board.cells[4]).toBe(0);
    const { board } = (await ben.who.query(api.cafeGames.mine, {}))!.game!;
    expect(board.faces).toEqual([2, 3]);
  });

  test("a card sent after the turn's clock has run out is turned away, and the timeout plays the turn", async () => {
    const { t, anna, ben, gameId } = await startGame("memoryMatch");
    await dealPaired(t, gameId);
    await flip(anna, gameId, 0);
    const row = await boardOf(t, gameId);
    vi.setSystemTime(row.turnEndsAt);
    await flip(anna, gameId, 2);
    const onTime = await boardOf(t, gameId);
    expect(onTime.board).toMatchObject({ turn: "b", flipped: [0, 2] });
    const late = ben;
    await flip(late, gameId, 4);
    vi.setSystemTime((await boardOf(t, gameId)).turnEndsAt + 1);
    expect(await late.who.mutation(api.cafeGames.move, { gameId, move: 6 })).toEqual({ ok: false, reason: "Time's up." });
    const held = await boardOf(t, gameId);
    expect(held.board.cells[6]).toBe(0);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: held.moves });
    expect((await boardOf(t, gameId)).board.flipped?.[0]).toBe(4);
  });

  test("the clock turns over random cards for whoever's turn it is: two, or the second", async () => {
    const { t, anna, ben, gameId } = await startGame("memoryMatch");
    later(CAFE_TURN_MS);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: 0 });
    let row = await boardOf(t, gameId);
    expect(row.moves).toBe(1);
    expect(row.board.flipped).toHaveLength(2);
    expect(row.board.missed.a).toBe(1);
    expect(row.turnEndsAt).toEqual(near(Date.now() + CAFE_TURN_MS));
    const turn = row.board.turn;
    const mover = turn === "a" ? anna : ben;
    const first = row.board.cells.findIndex((card) => card === 0);
    await flip(mover, gameId, first);
    row = await boardOf(t, gameId);
    later(CAFE_TURN_MS);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: row.moves });
    row = await boardOf(t, gameId);
    expect(row.board.flipped?.[0]).toBe(first);
    expect(row.board.missed[turn]).toBe(1);
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.result).toBeUndefined();
  });

  test("the last pair ends the game on pairs, and six each is a draw", async () => {
    const { t, anna, ben, gameId } = await startGame("memoryMatch");
    await dealPaired(t, gameId);
    for (let pair = 0; pair < 6; pair++) {
      await flip(anna, gameId, pair * 2);
      await flip(anna, gameId, pair * 2 + 1);
    }
    await flip(anna, gameId, 12);
    await flip(anna, gameId, 23);
    for (let pair = 6; pair < 12; pair++) {
      await flip(ben, gameId, pair * 2);
      await flip(ben, gameId, pair * 2 + 1);
    }
    expect((await anna.who.query(api.cafeGames.mine, {}))?.game?.result).toEqual({ winner: "draw", why: "played" });
    const records = (await rows(t)).records.filter((row) => row.kind === "memoryMatch");
    expect(records.map((row) => row.draws)).toEqual([1, 1]);
  });

  test("a rematch deals again", async () => {
    const { t, anna, ben, gameId } = await startGame("memoryMatch");
    await anna.who.mutation(api.cafeGames.giveUp, { gameId });
    await anna.who.mutation(api.cafeGames.rematch, { gameId });
    await ben.who.mutation(api.cafeGames.rematch, { gameId });
    const next = (await rows(t)).games.find((game) => game._id !== gameId)!;
    expect(next.kind).toBe("memoryMatch");
    expect((await boardOf(t, next._id)).layout).toHaveLength(24);
  });
});

describe("Quarti", () => {
  const play = async (who: { who: ReturnType<typeof asUser> }, gameId: Id<"cafeGames">, move: number) => await who.who.mutation(api.cafeGames.move, { gameId, move });

  test("an older app can't accept or watch it, and can still decline; a new one can", async () => {
    const { t, anna, ben, cara } = await trio();
    await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "alike" });
    const [sent] = (await rows(t)).challenges;
    const old = { challengeId: sent._id, accept: true };
    expect(await ben.who.mutation(api.cafeGames.respond, old)).toEqual({ ok: false, reason: "Update your app to play that one." });
    expect(await ben.who.mutation(api.cafeGames.respond, { ...old, plays: ["memoryMatch"] })).toEqual({ ok: false, reason: "Update your app to play that one." });
    expect((await rows(t)).games).toHaveLength(0);
    expect(await ben.who.mutation(api.cafeGames.respond, { ...old, plays: [...CAFE_GAME_ORDER] })).toEqual({ ok: true });
    const gameId = (await rows(t)).games[0]._id;
    expect(await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "old" })).toEqual({ ok: false, reason: "Update your app to watch that one." });
    expect(await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "new", plays: [...CAFE_GAME_ORDER] })).toEqual({ ok: true });
  });

  test("an older app can decline it", async () => {
    const { t, anna, ben } = await trio();
    await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "alike" });
    const [sent] = (await rows(t)).challenges;
    expect(await ben.who.mutation(api.cafeGames.respond, { challengeId: sent._id, accept: false })).toEqual({ ok: true });
    expect((await rows(t)).challenges).toHaveLength(0);
  });

  test("turns away the other player's piece, a used one, a taken square, the other player and someone else", async () => {
    const { t, anna, ben, cara, gameId } = await startGame("alike");
    const refused = { ok: false, reason: "That piece can't go there." };
    expect(await play(anna, gameId, alikePlace(2, 5))).toEqual(refused);
    expect(await play(ben, gameId, alikePlace(2, 5))).toEqual({ ok: false, reason: "It's not your turn." });
    expect(await play(cara, gameId, alikePlace(1, 5))).toEqual({ ok: false, reason: "That isn't your game." });
    expect(await play(anna, gameId, alikePlace(1, 5))).toEqual({ ok: true });
    expect(await play(anna, gameId, alikePlace(3, 6))).toEqual({ ok: false, reason: "It's not your turn." });
    expect(await play(ben, gameId, alikePlace(3, 6))).toEqual(refused);
    expect(await play(ben, gameId, alikePlace(2, 5))).toEqual(refused);
    expect(await play(ben, gameId, alikePlace(2, 6))).toEqual({ ok: true });
    expect(await play(anna, gameId, alikePlace(1, 7))).toEqual(refused);
    expect((await boardOf(t, gameId)).moves).toBe(2);
  });

  test("every move starts the next player's clock, and the timeout places one of their own pieces", async () => {
    const { t, anna, gameId } = await startGame("alike");
    later(10_000);
    await play(anna, gameId, alikePlace(1, 0));
    expect((await boardOf(t, gameId)).turnEndsAt).toEqual(near(Date.now() + CAFE_TURN_MS));
    later(CAFE_TURN_MS);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: 1 });
    const { board, turnEndsAt } = await boardOf(t, gameId);
    expect(board).toMatchObject({ turn: "a", missed: { a: 0, b: 1 } });
    expect(board.cells.filter((piece) => piece !== 0).map(alikeOwner).sort()).toEqual(["a", "b"]);
    expect(turnEndsAt).toEqual(near(Date.now() + CAFE_TURN_MS));
  });

  test("a late move is left to the timeout, and one right on time counts", async () => {
    const { t, anna, ben, gameId } = await startGame("alike");
    vi.setSystemTime((await boardOf(t, gameId)).turnEndsAt);
    expect(await play(anna, gameId, alikePlace(1, 0))).toEqual({ ok: true });
    const row = await boardOf(t, gameId);
    vi.setSystemTime(row.turnEndsAt + 1);
    expect(await play(ben, gameId, alikePlace(2, 1))).toEqual({ ok: false, reason: "Time's up." });
    expect(await boardOf(t, gameId)).toEqual(row);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: row.moves });
    expect((await boardOf(t, gameId)).board).toMatchObject({ turn: "a", missed: { a: 0, b: 1 } });
  });

  test("a board the first build left on dev, with a piece in hand, can still be played", async () => {
    const { t, anna, ben, gameId } = await startGame("alike");
    const row = await boardOf(t, gameId);
    await t.run((ctx) => ctx.db.patch("cafeBoards", row._id, { board: { ...row.board, cells: [2, 4, ...Array.from({ length: 14 }, () => 0)], hand: 6 } }));
    expect((await ben.who.query(api.cafeGames.mine, {}))?.game).toMatchObject({ kind: "alike" });
    expect(await play(anna, gameId, alikePlace(1, 15))).toEqual({ ok: true });
    expect((await boardOf(t, gameId)).board.hand).toBeUndefined();
    expect(await play(ben, gameId, alikePlace(6, 8))).toEqual({ ok: true });
  });

  test("the player who completes the line wins, and both see it and the line", async () => {
    const { t, anna, ben, gameId } = await startGame("alike");
    // Four short pieces along the back row but for a dark one out of the way, the last placed by the first player.
    const game = [alikePlace(1, 0), alikePlace(2, 1), alikePlace(5, 2), alikePlace(4, 12), alikePlace(13, 3)];
    for (const [i, move] of game.entries()) expect(await play(i % 2 === 0 ? anna : ben, gameId, move)).toEqual({ ok: true });
    for (const who of [anna, ben]) {
      const seen = await who.who.query(api.cafeGames.mine, {});
      expect(seen?.game).toMatchObject({ result: { winner: "a", why: "played" }, board: { line: [0, 1, 2, 3] } });
    }
    expect((await rows(t)).records.filter((row) => row.kind === "alike").map(({ wins, losses }) => [wins, losses])).toEqual(expect.arrayContaining([[1, 0], [0, 1]]));
  });
});

describe("Tac", () => {
  const place = (square: number, kind: StoneKind = "flat") => packStoneMove({ type: "place", square, kind });
  const slide = (from: number, direction: StoneDirection, ...drops: number[]) => packStoneMove({ type: "slide", from, direction, drops });
  const play = async (who: { who: ReturnType<typeof asUser> }, gameId: Id<"cafeGames">, move: number) => await who.who.mutation(api.cafeGames.move, { gameId, move });
  const refused = (reason: string) => ({ ok: false, reason });

  test("an older app can't accept or watch it, even one that has Quarti; a new one can", async () => {
    const { t, anna, ben, cara } = await trio();
    const older = CAFE_GAME_ORDER.filter((kind) => kind !== "stones");
    await anna.who.mutation(api.cafeGames.challenge, { to: ben.memberId, kind: "stones" });
    const answer = { challengeId: (await rows(t)).challenges[0]._id, accept: true };
    expect(await ben.who.mutation(api.cafeGames.respond, answer)).toEqual(refused("Update your app to play that one."));
    expect(await ben.who.mutation(api.cafeGames.respond, { ...answer, plays: older })).toEqual(refused("Update your app to play that one."));
    expect(await ben.who.mutation(api.cafeGames.respond, { ...answer, plays: [...CAFE_GAME_ORDER] })).toEqual({ ok: true });
    const gameId = (await rows(t)).games[0]._id;
    expect(await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "old", plays: older })).toEqual(refused("Update your app to watch that one."));
    expect(await cara.who.mutation(api.cafeGames.watch, { gameId, visit: "new", plays: [...CAFE_GAME_ORDER] })).toEqual({ ok: true });
  });

  test("turns away every kind of illegal move, and the board stays as it was", async () => {
    const { t, anna, ben, cara, gameId } = await startGame("stones");
    // The opening: each first go puts down a flat stone of the other player's.
    expect(await play(anna, gameId, slide(3, 1, 1))).toEqual(refused("First, place a flat stone for the other player."));
    expect(await play(anna, gameId, place(3, "standing"))).toEqual(refused("Your first stone is the other player's, and it lies flat."));
    expect(await play(anna, gameId, place(3, "cap"))).toEqual(refused("Your first stone is the other player's, and it lies flat."));
    expect(await play(ben, gameId, place(3))).toEqual(refused("It's not your turn."));
    expect(await play(cara, gameId, place(3))).toEqual(refused("That isn't your game."));
    expect(await play(anna, gameId, place(3))).toEqual({ ok: true });
    expect(await play(ben, gameId, place(3))).toEqual(refused("You can't go there."));
    expect(await play(ben, gameId, slide(3, 1, 1))).toEqual(refused("First, place a flat stone for the other player."));
    expect(await play(ben, gameId, place(10))).toEqual({ ok: true });
    // Anna's stone is on 10 and Ben's on 3.
    expect(await play(anna, gameId, place(3))).toEqual(refused("You can't go there."));
    expect(await play(anna, gameId, slide(3, 1, 1))).toEqual(refused("That stack isn't yours."));
    expect(await play(anna, gameId, slide(10, 3, 1))).toEqual(refused("That stack can't go there."));
    expect(await play(anna, gameId, slide(10, 1, 2))).toEqual(refused("That stack can't go there."));
    for (const nonsense of [75, -1, 1.5, 1e12]) expect(await play(anna, gameId, nonsense)).toEqual(refused("You can't go there."));
    expect(await play(anna, gameId, place(11, "cap"))).toEqual({ ok: true });
    expect(await play(ben, gameId, place(12, "standing"))).toEqual({ ok: true });
    expect(await play(anna, gameId, place(0, "cap"))).toEqual(refused("You have none of those left."));
    expect(await play(anna, gameId, slide(10, 1, 1))).toEqual(refused("That stack can't go there."));
    expect((await boardOf(t, gameId)).moves).toBe(4);
    expect(await play(anna, gameId, slide(11, 1, 1))).toEqual({ ok: true });
    const { board } = await boardOf(t, gameId);
    expect(stackOf(board.cells[12])).toEqual({ owners: [2, 1], top: "cap" });
    expect(board.quiet).toBe(1);
  });

  test("the timeout makes a legal move for whoever ran out, and the other player gets a whole clock", async () => {
    const { t, anna, gameId } = await startGame("stones");
    await play(anna, gameId, place(0));
    later(CAFE_TURN_MS);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: 1 });
    const row = await boardOf(t, gameId);
    expect(row.board).toMatchObject({ turn: "a", missed: { a: 0, b: 1 } });
    expect(row.board.cells.filter((cell) => cell !== 0).map((cell) => stackOf(cell))).toHaveLength(2);
    expect(row.turnEndsAt).toEqual(near(Date.now() + CAFE_TURN_MS));
    // The move it timed out on has gone, so a late one for it is out of turn.
    expect((await rows(t)).games[0].endedAt).toBeUndefined();
  });

  test("a late move is left to the timeout, and one right on time counts", async () => {
    const { t, anna, ben, gameId } = await startGame("stones");
    vi.setSystemTime((await boardOf(t, gameId)).turnEndsAt);
    expect(await play(anna, gameId, place(0))).toEqual({ ok: true });
    const row = await boardOf(t, gameId);
    vi.setSystemTime(row.turnEndsAt + 1);
    expect(await play(ben, gameId, place(24))).toEqual(refused("Time's up."));
    expect(await boardOf(t, gameId)).toEqual(row);
    await t.mutation(internal.cafeGames.timeout, { gameId, moves: row.moves });
    expect((await boardOf(t, gameId)).board).toMatchObject({ turn: "a", missed: { a: 0, b: 1 } });
  });

  test("a path wins for both to see, and a rematch starts empty", async () => {
    const { t, anna, ben, gameId } = await startGame("stones");
    // A corner each; then Anna lays the middle row and Ben the one behind it.
    const game = [place(0), place(24), place(10), place(20, "standing"), place(11), place(21), place(12), place(22), place(13), place(23), place(14)];
    for (const [i, move] of game.entries()) expect(await play(i % 2 === 0 ? anna : ben, gameId, move)).toEqual({ ok: true });
    for (const who of [anna, ben]) {
      const seen = await who.who.query(api.cafeGames.mine, {});
      expect(seen?.game).toMatchObject({ kind: "stones", result: { winner: "a", why: "played" }, board: { line: [10, 11, 12, 13, 14] } });
    }
    expect(await play(ben, gameId, place(1))).toEqual(refused("That game's over."));
    await anna.who.mutation(api.cafeGames.rematch, { gameId });
    await ben.who.mutation(api.cafeGames.rematch, { gameId });
    const next = (await rows(t)).games.find((each) => each._id !== gameId);
    // Ben went second, so now he goes first.
    expect(next).toMatchObject({ kind: "stones", a: BEN, b: ANNA });
    if (next) expect((await boardOf(t, next._id)).board).toMatchObject({ turn: "a", cells: newBoard("stones").cells });
  });

  test("the first two goes place each other's stones, and every go after is your own", async () => {
    const { t, anna, ben, gameId } = await startGame("stones");
    expect(await play(anna, gameId, place(3))).toEqual({ ok: true });
    expect(await play(ben, gameId, place(4))).toEqual({ ok: true });
    expect(await play(anna, gameId, place(8))).toEqual({ ok: true });
    expect((await boardOf(t, gameId)).board.cells.slice(3, 9).map((cell) => stackOf(cell).owners)).toEqual([[2], [1], [], [], [], [1]]);
  });

  test("a game begun before the opening, whose first go placed its own stone, carries on as it was", async () => {
    const { t, anna, ben, gameId } = await startGame("stones");
    await play(anna, gameId, place(3));
    const row = await boardOf(t, gameId);
    // As an app before the opening left it: Anna's first go put down her own stone.
    await t.run((ctx) => ctx.db.patch("cafeBoards", row._id, { board: { ...row.board, cells: row.board.cells.map((cell, square) => (square === 3 ? packStack({ owners: [1], top: "flat" }) : cell)) } }));
    expect(await play(ben, gameId, place(4, "standing"))).toEqual({ ok: true });
    expect(await play(anna, gameId, place(8))).toEqual({ ok: true });
    expect((await boardOf(t, gameId)).board.cells.slice(3, 9).map((cell) => stackOf(cell))).toEqual([
      { owners: [1], top: "flat" },
      { owners: [2], top: "standing" },
      { owners: [], top: "flat" },
      { owners: [], top: "flat" },
      { owners: [], top: "flat" },
      { owners: [1], top: "flat" },
    ]);
  });
});

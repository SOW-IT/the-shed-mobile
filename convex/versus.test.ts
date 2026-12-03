import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { countVersus } from "./versus";
import { currentStaffYear } from "./model";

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

const join = async (t: T, email: string) => (await asUser(t, email).mutation(api.world.join, {})).memberId;

describe("head to head", () => {
  test("no games yet is an empty list, not null", async () => {
    const t = newConvex();
    await join(t, ANNA);
    const ben = await join(t, BEN);
    expect(await asUser(t, ANNA).query(api.versus.headToHead, { memberId: ben })).toEqual({ games: [], earlierCafe: null });
  });

  test("mahjong counts hands both sat: wins each, draws, and hands someone else won", async () => {
    const t = newConvex();
    const anna = await join(t, ANNA);
    const ben = await join(t, BEN);
    await t.run(async (ctx) => {
      await countVersus(ctx, ANNA, BEN, "mahjong", { winner: ANNA });
      await countVersus(ctx, BEN, ANNA, "mahjong", { winner: ANNA });
      await countVersus(ctx, ANNA, BEN, "mahjong", { winner: BEN });
      await countVersus(ctx, ANNA, BEN, "mahjong", "draw");
      await countVersus(ctx, ANNA, BEN, "mahjong", "neither");
      await countVersus(ctx, ANNA, ANNA, "mahjong", "draw");
    });
    expect(await asUser(t, ANNA).query(api.versus.headToHead, { memberId: ben })).toEqual({
      games: [{ game: "mahjong", played: 5, mine: 2, theirs: 1, draws: 1 }],
      earlierCafe: null,
    });
    expect(await asUser(t, BEN).query(api.versus.headToHead, { memberId: anna })).toEqual({
      games: [{ game: "mahjong", played: 5, mine: 1, theirs: 2, draws: 1 }],
      earlierCafe: null,
    });
    // Nothing was stored for playing yourself.
    expect(await t.run((ctx) => ctx.db.query("worldVersus").collect())).toHaveLength(1);
  });

  test("Café games from before the split show as one earlier total", async () => {
    const t = newConvex();
    await join(t, ANNA);
    const ben = await join(t, BEN);
    const [a, b] = [ANNA, BEN].sort();
    await t.run(async (ctx) => {
      // Six games in all (Anna 3, Ben 2, a draw), one of them since the split.
      await ctx.db.insert("cafeVersus", { a, b, aWins: a === ANNA ? 3 : 2, bWins: a === ANNA ? 2 : 3, draws: 1 });
      await countVersus(ctx, ANNA, BEN, "reversi", { winner: ANNA });
    });
    expect(await asUser(t, ANNA).query(api.versus.headToHead, { memberId: ben })).toEqual({
      games: [{ game: "reversi", played: 1, mine: 1, theirs: 0, draws: 0 }],
      earlierCafe: { played: 5, mine: 2, theirs: 2, draws: 1 },
    });
  });

  test("nothing for yourself, signed out, someone not in the World, or a blocked pair", async () => {
    const t = newConvex();
    const anna = await join(t, ANNA);
    const ben = await join(t, BEN);
    await join(t, CARA);
    await t.run((ctx) => countVersus(ctx, ANNA, BEN, "mahjong", { winner: ANNA }));
    expect(await asUser(t, ANNA).query(api.versus.headToHead, { memberId: anna })).toBeNull();
    expect(await t.query(api.versus.headToHead, { memberId: ben })).toBeNull();
    // Cara sees her own (empty) head to head with Ben, never Anna's.
    expect(await asUser(t, CARA).query(api.versus.headToHead, { memberId: ben })).toEqual({ games: [], earlierCafe: null });
    await asUser(t, BEN).mutation(api.world.block, { memberId: anna });
    expect(await asUser(t, ANNA).query(api.versus.headToHead, { memberId: ben })).toBeNull();
    await asUser(t, BEN).mutation(api.world.leave, {});
    expect(await asUser(t, ANNA).query(api.versus.headToHead, { memberId: ben })).toBeNull();
  });

  test("by staff profile for someone not in the World, their Café record too; nothing when blocked or no one is named", async () => {
    const t = newConvex();
    const anna = await join(t, ANNA);
    const ben = await t.run((ctx) => ctx.db.insert("staffProfiles", { email: BEN, name: "Ben", year: currentStaffYear() }));
    await t.run(async (ctx) => {
      await countVersus(ctx, ANNA, BEN, "mahjong", { winner: BEN });
      await ctx.db.insert("cafeRecords", { email: BEN, kind: "ticTacToe", wins: 3, losses: 1, draws: 0 });
    });
    expect(await asUser(t, ANNA).query(api.versus.headToHead, { profileId: ben })).toEqual({
      games: [{ game: "mahjong", played: 1, mine: 0, theirs: 1, draws: 0 }],
      earlierCafe: null,
    });
    expect(await asUser(t, ANNA).query(api.cafeGames.record, { profileId: ben })).toEqual([{ kind: "ticTacToe", wins: 3, losses: 1, draws: 0 }]);
    expect(await asUser(t, ANNA).query(api.versus.headToHead, {})).toBeNull();
    expect(await asUser(t, ANNA).query(api.cafeGames.record, {})).toEqual([]);
    // Ben, back in the World, blocks Anna; his profile shows her nothing either.
    await join(t, BEN);
    await asUser(t, BEN).mutation(api.world.block, { memberId: anna });
    expect(await asUser(t, ANNA).query(api.versus.headToHead, { profileId: ben })).toBeNull();
    expect(await asUser(t, ANNA).query(api.cafeGames.record, { profileId: ben })).toEqual([]);
  });
});

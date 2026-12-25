import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import { linkUserProfiles } from "./userLink";
import { ensureWallet } from "./coins";
import { ensureFarm } from "./farmData";
import { freshRow } from "./plains";
import { newConvex, PINNED_NOW, type T } from "../test/convexFixture";

const OLD = "anna.old@sow.org.au";
const ANNA = "anna@sow.org.au";
const BEN = "ben@sow.org.au";
const LOOK = { skin: 2, hair: 3, hairColour: 1, shirt: 4 };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(PINNED_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

const signInAs = async (t: T, before: string, after: string) => {
  await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", { email: after, name: "Anna" });
    await ctx.db.insert("staffProfiles", { email: before, name: "Anna", year: 2026, userId });
    await linkUserProfiles(ctx, userId);
  });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
};

const WORLD_TABLES = [
  "worldWallets", "coinLedger", "worldHomes", "worldFarms", "worldBuildings", "worldAnimals", "worldPlants", "worldFeeders", "worldWaterers",
  "worldLooks", "worldBlocks", "plainsProfiles", "gameScores", "golfRounds", "cafeRecords",
] as const;

const everything = (t: T) =>
  t.run(async (ctx) => {
    const rows: Record<string, unknown[]> = {};
    for (const table of WORLD_TABLES) rows[table] = await ctx.db.query(table).take(2000);
    return rows;
  });

const score = (email: string, points: number) => ({ email, game: "snakes" as const, score: points, runId: `run-${points}`, durationMs: 1000, playedAt: 1, updatedAt: 1 });
const fed = (email: string) => ({ at: 1, email, name: "Someone" });

describe("the World and games when someone's email changes", () => {
  test("their coins, home, farm, fighter, look, scores and blocks come with them", async () => {
    const t = newConvex();
    await t.run(async (ctx) => {
      const wallet = await ensureWallet(ctx, OLD, 1);
      await ctx.db.patch("worldWallets", wallet._id, { balance: 777 });
      for (let i = 0; i < 1100; i++) await ctx.db.insert("coinLedger", { email: OLD, delta: 1, kind: "game", at: i });
      for (let i = 0; i < 3; i++) await ctx.db.insert("golfRounds", { email: OLD, course: "pines", rules: 1, hits: 20, holes: [2], playedAt: i });
      await ensureFarm(ctx, OLD);
      await ensureFarm(ctx, BEN);
      await ctx.db.insert("worldHomes", { owner: OLD, wallpaper: "plain", items: [], bucket: { tokens: 1, at: 1 } });
      await ctx.db.insert("worldBuildings", { owner: OLD, kind: "coop", boughtAt: 1 });
      await ctx.db.insert("worldAnimals", { owner: OLD, kind: "chicken", name: "Peck", boughtAt: 1, feedings: [fed(OLD), fed(BEN)] });
      await ctx.db.insert("worldAnimals", { owner: BEN, kind: "chicken", name: "Bob", boughtAt: 1, feedings: [fed(OLD)] });
      await ctx.db.insert("worldPlants", { owner: BEN, plot: 0, crop: "carrot", plantedAt: 1, waterings: [fed(OLD), fed(BEN)] });
      await ctx.db.insert("worldPlants", { owner: OLD, plot: 0, crop: "carrot", plantedAt: 1, waterings: [] });
      for (const [email, owner] of [[OLD, OLD], [OLD, BEN], [BEN, OLD]]) await ctx.db.insert("worldFeeders", { email, owner });
      for (const [email, owner] of [[OLD, BEN], [BEN, OLD]]) await ctx.db.insert("worldWaterers", { email, owner });
      await ctx.db.insert("worldLooks", { email: OLD, look: LOOK, updatedAt: 1 });
      await ctx.db.insert("worldBlocks", { email: OLD, blockedEmail: BEN, blockedName: "Ben" });
      await ctx.db.insert("worldBlocks", { email: BEN, blockedEmail: OLD, blockedName: "Anna" });
      await ctx.db.insert("plainsProfiles", { ...freshRow(OLD, 1), level: 42 });
      await ctx.db.insert("gameScores", score(OLD, 90));
      await ctx.db.insert("cafeRecords", { email: OLD, kind: "chess", wins: 3, losses: 1, draws: 0 });
    });
    const before = await everything(t);

    await signInAs(t, OLD, ANNA);

    const after = await everything(t);
    expect(after).toEqual(JSON.parse(JSON.stringify(before).replaceAll(OLD, ANNA)));
  });

  test("nothing in the World is mixed where they already have one under the new address", async () => {
    const t = newConvex();
    await t.run(async (ctx) => {
      await ensureWallet(ctx, OLD, 1);
      await ctx.db.insert("plainsProfiles", { ...freshRow(OLD, 1), level: 42 });
      await ctx.db.insert("gameScores", score(OLD, 90));
      await ctx.db.insert("cafeRecords", { email: OLD, kind: "chess", wins: 3, losses: 1, draws: 0 });
      await ctx.db.insert("worldLooks", { email: OLD, look: LOOK, updatedAt: 1 });
      await ctx.db.insert("worldBlocks", { email: OLD, blockedEmail: BEN, blockedName: "Ben" });
      await ctx.db.insert("worldBlocks", { email: BEN, blockedEmail: OLD, blockedName: "Anna" });
      await ensureWallet(ctx, ANNA, 2);
      await ctx.db.insert("gameScores", score(ANNA, 50));
      await ctx.db.insert("cafeRecords", { email: ANNA, kind: "chess", wins: 0, losses: 1, draws: 0 });
      await ctx.db.insert("worldLooks", { email: ANNA, look: LOOK, updatedAt: 2 });
      await ctx.db.insert("worldBlocks", { email: ANNA, blockedEmail: BEN, blockedName: "Ben" });
      await ctx.db.insert("worldBlocks", { email: BEN, blockedEmail: ANNA, blockedName: "Anna" });
    });
    const before = await everything(t);

    await signInAs(t, OLD, ANNA);

    expect(await everything(t)).toEqual(before);
  });

  test("someone who still has an account under the old address keeps their World", async () => {
    const t = newConvex();
    await t.run(async (ctx) => {
      await ctx.db.insert("users", { email: OLD, name: "Anna" });
      await ctx.db.insert("users", { email: ANNA, name: "Another Anna" });
      await ensureWallet(ctx, OLD, 1);
    });
    const before = await everything(t);

    await t.mutation(internal.userLink.moveWorldToEmail, { from: OLD, to: ANNA });

    expect(await everything(t)).toEqual(before);
  });

  test("a block holds from the moment they sign in with the new address", async () => {
    const t = newConvex();
    await t.run(async (ctx) => {
      await ctx.db.insert("worldBlocks", { email: BEN, blockedEmail: OLD, blockedName: "Anna" });
      const userId = await ctx.db.insert("users", { email: ANNA, name: "Anna" });
      await ctx.db.insert("staffProfiles", { email: OLD, name: "Anna", year: 2026, userId });
      await linkUserProfiles(ctx, userId);
      expect(await ctx.db.query("worldBlocks").take(10)).toMatchObject([{ email: BEN, blockedEmail: ANNA }]);
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  });
});

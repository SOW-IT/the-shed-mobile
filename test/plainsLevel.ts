import { freshRow } from "../convex/plains";
import { profileOf } from "../convex/plainsRest";
import type { T } from "./convexFixture";

/** Puts `email` at `level` (a fresh profile when they have none), so travel lets them into that level's maps. */
export const reachLevel = (t: T, email: string, level: number) =>
  t.run(async (ctx) => {
    const row = await profileOf(ctx, email);
    if (row) await ctx.db.patch("plainsProfiles", row._id, { level, exp: 0 });
    else await ctx.db.insert("plainsProfiles", { ...freshRow(email, Date.now()), level });
  });

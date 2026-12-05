import type { MutationCtx } from "./_generated/server";
import { maxHp } from "../shared/plains";
import { jobOf } from "../shared/plainsJobs";
import { restAfter } from "../shared/plainsFountain";
import type { Ctx } from "./model";

export const profileOf = (ctx: Ctx, email: string) =>
  ctx.db
    .query("plainsProfiles")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

export const restAt = async (ctx: MutationCtx, email: string, resting: boolean, now: number, arrivesAt = now, stays = false) => {
  const row = await profileOf(ctx, email);
  if (!row) return;
  const next = restAfter(row, maxHp(row.level, jobOf(row.job)), resting, now, arrivesAt, stays);
  if (next) await ctx.db.patch("plainsProfiles", row._id, next);
};

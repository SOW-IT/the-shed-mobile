import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { acceptClaim, isPlainsMap, PLAINS, PLAINS_MAPS, START_CREDIT_MINUTES, type Claim } from "../shared/plains";
import { Ctx, optionalEmail, requireEmail } from "./model";

const profileOf = (ctx: Ctx, email: string) =>
  ctx.db
    .query("plainsProfiles")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

const shown = v.object({ level: v.number(), exp: v.number(), batch: v.number(), spoils: v.record(v.string(), v.number()) });

const FRESH = { level: 1, exp: 0, batch: 0, spoils: {} };

const plainsMap = v.union(...PLAINS_MAPS.map((map) => v.literal(map)));

const claimIsValid = (claim: Claim) =>
  Number.isSafeInteger(claim.batch) && claim.batch > 0 && [claim.exp, claim.kills, ...Object.values(claim.spoils)].every((n) => n === undefined || Number.isFinite(n));

export const mine = query({
  args: {},
  returns: v.union(shown, v.null()),
  handler: async (ctx) => {
    const email = await optionalEmail(ctx);
    if (!email) return null;
    const row = await profileOf(ctx, email);
    return row ? { level: row.level, exp: row.exp, batch: row.batch, spoils: row.spoils } : FRESH;
  },
});

const freshRow = (email: string, now: number): Omit<Doc<"plainsProfiles">, "_id" | "_creationTime"> => ({
  email,
  ...FRESH,
  kills: 0,
  deaths: 0,
  credit: PLAINS.plains1.maxKillsPerMinute * START_CREDIT_MINUTES,
  creditAt: now,
  savedAt: now,
});

const saveMilestone = async (ctx: MutationCtx, email: string, map: string, claim: Claim, now: number) => {
  if (!isPlainsMap(map)) throw new ConvexError("That isn't a map in the fields.");
  if (!claimIsValid(claim)) throw new ConvexError("That save doesn't add up.");
  const row = await profileOf(ctx, email);
  const saved = row ?? freshRow(email, now);
  if (claim.batch <= saved.batch) return { level: saved.level, exp: saved.exp, batch: saved.batch, lost: 0, spoils: saved.spoils };
  const after = acceptClaim(map, saved, claim, now);
  const spoils = { ...saved.spoils };
  for (const [id, count] of Object.entries(after.spoils)) spoils[id] = (spoils[id] ?? 0) + (count ?? 0);
  const next = {
    level: after.level,
    exp: after.exp,
    kills: saved.kills + after.kills,
    deaths: saved.deaths + (claim.died ? 1 : 0),
    spoils,
    batch: claim.batch,
    credit: after.credit,
    creditAt: after.creditAt,
    savedAt: now,
  };
  if (row) await ctx.db.patch("plainsProfiles", row._id, next);
  else await ctx.db.insert("plainsProfiles", { email, ...next });
  return { level: next.level, exp: next.exp, batch: next.batch, lost: after.lost, spoils };
};

export const save = mutation({
  args: {
    map: plainsMap,
    batch: v.number(),
    exp: v.number(),
    kills: v.number(),
    spoils: v.record(v.string(), v.number()),
    died: v.boolean(),
    fled: v.optional(v.boolean()),
  },
  returns: v.object({ level: v.number(), exp: v.number(), batch: v.number(), lost: v.number(), spoils: v.record(v.string(), v.number()) }),
  handler: async (ctx, { map, ...claim }) => {
    const email = await requireEmail(ctx);
    return await saveMilestone(ctx, email, map, claim, Date.now());
  },
});

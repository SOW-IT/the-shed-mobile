import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, query, type MutationCtx } from "./_generated/server";
import { acceptClaim, isPlainsMap, isQuestId, PLAINS, plainsOpenOn, QUESTS, questsAfterKills, START_CREDIT_MINUTES, type Claim, type QuestState } from "../shared/plains";
import { env } from "./environment";
import { shortName } from "../shared/names";
import { awardQuest } from "./coins";
import { Ctx, optionalEmail, requireEmail } from "./model";
import { memberByEmail } from "./world";
import { worldLookValidator } from "./worldData";

const profileOf = (ctx: Ctx, email: string) =>
  ctx.db
    .query("plainsProfiles")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

const questShown = v.object({ kills: v.number(), acceptedAt: v.number(), doneAt: v.optional(v.number()) });
const shown = v.object({ level: v.number(), exp: v.number(), batch: v.number(), spoils: v.record(v.string(), v.number()), quests: v.optional(v.record(v.string(), questShown)) });

const FRESH = { level: 1, exp: 0, batch: 0, spoils: {} };

const claimIsValid = (claim: Claim) =>
  Number.isSafeInteger(claim.batch) && claim.batch > 0 && [claim.exp, claim.kills, ...Object.values(claim.spoils)].every((n) => n === undefined || Number.isFinite(n));

export const mine = query({
  args: {},
  returns: v.union(shown, v.null()),
  handler: async (ctx) => {
    const email = await optionalEmail(ctx);
    if (!email) return null;
    const row = await profileOf(ctx, email);
    const quests: Record<string, QuestState> = row?.quests ?? {};
    return row ? { level: row.level, exp: row.exp, batch: row.batch, spoils: row.spoils, quests } : { ...FRESH, quests };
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
  const progressed = questsAfterKills(saved.quests ?? {}, after.kills, now);
  for (const id of progressed.finished) await awardQuest(ctx, email, id, QUESTS[id].coins, now);
  const next = {
    level: after.level,
    exp: after.exp,
    kills: saved.kills + after.kills,
    deaths: saved.deaths + (claim.died ? 1 : 0),
    spoils,
    batch: claim.batch,
    quests: progressed.quests,
    credit: after.credit,
    creditAt: after.creditAt,
    savedAt: now,
  };
  if (row) await ctx.db.patch("plainsProfiles", row._id, next);
  else await ctx.db.insert("plainsProfiles", { email, ...next });
  return { level: next.level, exp: next.exp, batch: next.batch, lost: after.lost, spoils };
};

const claimArgs = {
  batch: v.number(),
  exp: v.number(),
  kills: v.number(),
  spoils: v.record(v.string(), v.number()),
  died: v.boolean(),
  fled: v.optional(v.boolean()),
};

const savedResult = v.object({ level: v.number(), exp: v.number(), batch: v.number(), lost: v.number(), spoils: v.record(v.string(), v.number()) });

const emailOfUser = async (ctx: Ctx, userId: string) => {
  const id = ctx.db.normalizeId("users", userId);
  const user = id ? await ctx.db.get("users", id) : null;
  return user?.email?.toLowerCase() ?? null;
};

export const saveFor = internalMutation({
  args: { userId: v.string(), map: v.string(), ...claimArgs },
  returns: v.union(savedResult, v.null()),
  handler: async (ctx, { userId, map, ...claim }) => {
    const email = await emailOfUser(ctx, userId);
    if (!email) return null;
    return await saveMilestone(ctx, email, map, claim, Date.now());
  },
});

export const joinFor = internalQuery({
  args: { userId: v.string(), map: v.string() },
  returns: v.union(v.object({ name: v.string(), look: worldLookValidator, level: v.number(), exp: v.number(), batch: v.number(), spoils: v.record(v.string(), v.number()) }), v.null()),
  handler: async (ctx, { userId, map }) => {
    if (!isPlainsMap(map) || !plainsOpenOn(env("CONVEX_CLOUD_URL"))) return null;
    const email = await emailOfUser(ctx, userId);
    if (!email) return null;
    const member = await memberByEmail(ctx, email);
    if (!member || member.place !== map) return null;
    const row = await profileOf(ctx, email);
    const progress = row ? { level: row.level, exp: row.exp, batch: row.batch, spoils: row.spoils } : FRESH;
    return { name: shortName(member.name), look: member.look, ...progress };
  },
});

export const acceptQuest = mutation({
  args: { quest: v.string() },
  returns: v.union(questShown, v.null()),
  handler: async (ctx, { quest }) => {
    const email = await requireEmail(ctx);
    if (!isQuestId(quest)) throw new ConvexError("There's no such quest.");
    const now = Date.now();
    const row = await profileOf(ctx, email);
    const quests: Record<string, QuestState> = { ...(row?.quests ?? {}) };
    const had = quests[quest];
    if (had) return had;
    quests[quest] = { kills: 0, acceptedAt: now };
    if (row) await ctx.db.patch("plainsProfiles", row._id, { quests });
    else await ctx.db.insert("plainsProfiles", { ...freshRow(email, now), quests });
    return quests[quest];
  },
});

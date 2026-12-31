import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import {
  action,
  internalMutation,
  internalQuery,
  MutationCtx,
  query,
  QueryCtx,
} from "./_generated/server";
import { APPLE_FALLBACK_NAME } from "./appleIdentity";
import { revokeAppleTokens } from "./appleRevoke";
import { deleteGroupData } from "./devotionalGroups";
import { deleteStudyNotesBy } from "./studyNoteData";
import { accountsWith, isOrgEmail } from "./model";
import { dropPhoto } from "./photo";
import { forgetReportsOf, leaveRunOf, removeFromWorld } from "./world";
import { leavePartyOf } from "./plainsParty";
import { forgetFeeder, forgetWaterer } from "./farmData";
import { endLiveGameOf } from "./cafeGames";
import { forgetGrievancesOf } from "./grievances";
import { forgetDecksOf } from "./guessDecks";
import { giveUpSeatOf } from "./mahjong";
import { typedMatches } from "../shared/typedConfirm";

const accountKind = v.union(v.literal("sow"), v.literal("apple"));

const REFRESH_TOKEN_BATCH = 500;

export const WIPE_BATCH = 500;

export const sameName = typedMatches;

async function describe(ctx: QueryCtx, userId: Id<"users">) {
  const user = await ctx.db.get("users", userId);
  if (!user) return null;
  const accounts = await ctx.db
    .query("authAccounts")
    .withIndex("userIdAndProvider", (q) => q.eq("userId", userId))
    .take(20);
  const apple = accounts.find((a) => a.provider === "apple");
  return {
    name: user.name?.trim() || user.email || "DELETE",
    kind: apple ? ("apple" as const) : ("sow" as const),
    personal: !isOrgEmail(user.email),
    appleSubject: apple?.providerAccountId ?? null,
  };
}

export const get = query({
  args: {},
  returns: v.union(v.null(), v.object({ name: v.string(), kind: accountKind, personal: v.boolean() })),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    const account = userId === null ? null : await describe(ctx, userId);
    return account && { name: account.name, kind: account.kind, personal: account.personal };
  },
});

export const forDeletion = internalQuery({
  args: { userId: v.id("users") },
  returns: v.union(
    v.null(),
    v.object({ name: v.string(), kind: accountKind, personal: v.boolean(), appleSubject: v.union(v.string(), v.null()) })
  ),
  handler: async (ctx, { userId }) => await describe(ctx, userId),
});

async function deleteBatch<T extends { _id: string }>(
  rows: T[],
  remove: (row: T) => Promise<void>
): Promise<boolean> {
  for (const row of rows) await remove(row);
  return rows.length === WIPE_BATCH;
}

/**
 * Deletes what is kept by the account's email. While another account has the same one, nothing on these rows says whose
 * they are, so they stay until the last account on it goes. Two are cleared even then: push tokens, as a phone still
 * signed in registers again when the app next starts, and a place in a dungeon run, which records its account.
 */
async function deleteByEmail(
  ctx: MutationCtx,
  userId: Id<"users">,
  email: string,
  includeGuestData: boolean,
  tag: string
): Promise<boolean> {
  const moreTokens = await deleteBatch(
    await ctx.db.query("pushTokens").withIndex("by_email", (q) => q.eq("email", email)).take(WIPE_BATCH),
    (row) => ctx.db.delete("pushTokens", row._id)
  );
  if ((await accountsWith(ctx, email)) > 1) {
    await leaveRunOf(ctx, email, userId);
    await leavePartyOf(ctx, userId);
    return moreTokens;
  }
  // First out of the Garden, so a later sweep can't keep rate limits under this email.
  await endLiveGameOf(ctx, email, Date.now());
  await giveUpSeatOf(ctx, email, Date.now());
  await removeFromWorld(ctx, email);
  const more = [
    moreTokens,
    await deleteBatch(
      await ctx.db.query("lastSeen").withIndex("by_email", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("lastSeen", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("appPresence").withIndex("by_email", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("appPresence", row._id)
    ),
    await deleteBatch(
      await ctx.db
        .query("appInstalls")
        .withIndex("by_email_and_platform", (q) => q.eq("email", email))
        .take(WIPE_BATCH),
      (row) => ctx.db.delete("appInstalls", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("actingAs").withIndex("by_email", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("actingAs", row._id)
    ),
    await deleteBatch(
      await ctx.db
        .query("savedBankAccounts")
        .withIndex("by_email", (q) => q.eq("email", email))
        .take(WIPE_BATCH),
      (row) => ctx.db.delete("savedBankAccounts", row._id)
    ),
    await deleteBatch(
      await ctx.db
        .query("gameScores")
        .withIndex("by_email_and_game_and_version", (q) => q.eq("email", email))
        .take(WIPE_BATCH),
      (row) => ctx.db.delete("gameScores", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("golfRounds").withIndex("by_email_and_course", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("golfRounds", row._id)
    ),
    // Whether they're in a game right now (it holds their name).
    await deleteBatch(
      await ctx.db.query("gamePlayers").withIndex("by_email", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("gamePlayers", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("gamePlayerBeats").withIndex("by_email", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("gamePlayerBeats", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("cafeRecords").withIndex("by_email_and_kind", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("cafeRecords", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("cafeVersus").withIndex("by_a_and_b", (q) => q.eq("a", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("cafeVersus", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("cafeVersus").withIndex("by_b", (q) => q.eq("b", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("cafeVersus", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldVersus").withIndex("by_a_and_b_and_game", (q) => q.eq("a", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldVersus", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldVersus").withIndex("by_b", (q) => q.eq("b", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldVersus", row._id)
    ),
    // The World: their saved look, kept rate limits, when they were last
    // poked, the people they blocked and the blocks others made of them
    // (which hold their name).
    await deleteBatch(
      await ctx.db.query("worldLooks").withIndex("by_email", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldLooks", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldThrottle").withIndex("by_email", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldThrottle", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldVisitors").withIndex("by_email", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldVisitors", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldPoked").withIndex("by_email", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldPoked", row._id)
    ),
    await deleteBatch(
      await ctx.db
        .query("worldBlocks")
        .withIndex("by_email_and_blockedEmail", (q) => q.eq("email", email))
        .take(WIPE_BATCH),
      (row) => ctx.db.delete("worldBlocks", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldBlocks").withIndex("by_blockedEmail", (q) => q.eq("blockedEmail", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldBlocks", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldWallets").withIndex("by_email", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldWallets", row._id)
    ),
    // Their fighter in the fields: level, gear, skills and quests.
    await deleteBatch(
      await ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("plainsProfiles", row._id)
    ),
    // Guess! decks they shared (with their name on them) and reported.
    await forgetDecksOf(ctx, email, includeGuestData, WIPE_BATCH),
    // World reports they made or were named in keep their lines for leaders, with the account's tag for the email.
    await forgetReportsOf(ctx, email, tag, WIPE_BATCH),
    await deleteBatch(
      await ctx.db.query("coinLedger").withIndex("by_email_and_at", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("coinLedger", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldHomes").withIndex("by_owner", (q) => q.eq("owner", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldHomes", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldFarms").withIndex("by_owner", (q) => q.eq("owner", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldFarms", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldPlants").withIndex("by_owner_and_plot", (q) => q.eq("owner", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldPlants", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldWaterers").withIndex("by_email_and_owner", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => forgetWaterer(ctx, row)
    ),
    await deleteBatch(
      await ctx.db.query("worldBuildings").withIndex("by_owner_and_kind", (q) => q.eq("owner", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldBuildings", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldAnimals").withIndex("by_owner_and_kind", (q) => q.eq("owner", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldAnimals", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldFeeders").withIndex("by_email_and_owner", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => forgetFeeder(ctx, row)
    ),
    await deleteBatch(
      await ctx.db.query("worldFeeders").withIndex("by_owner", (q) => q.eq("owner", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldFeeders", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldWaterers").withIndex("by_owner", (q) => q.eq("owner", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldWaterers", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldInvites").withIndex("by_owner_and_guest", (q) => q.eq("owner", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldInvites", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldInvites").withIndex("by_guest_and_at", (q) => q.eq("guest", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldInvites", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldKnocks").withIndex("by_owner_and_guest", (q) => q.eq("owner", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldKnocks", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldKnocks").withIndex("by_guest", (q) => q.eq("guest", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldKnocks", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldPokes").withIndex("by_from", (q) => q.eq("from", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldPokes", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("worldPokes").withIndex("by_to", (q) => q.eq("to", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("worldPokes", row._id)
    ),
    await deleteBatch(
      await ctx.db.query("devotionals").withIndex("by_email_and_date", (q) => q.eq("email", email)).take(WIPE_BATCH),
      (row) => ctx.db.delete("devotionals", row._id)
    ),
    await deleteBatch(
      await ctx.db
        .query("devotionalSharingSettings")
        .withIndex("by_email", (q) => q.eq("email", email))
        .take(WIPE_BATCH),
      (row) => ctx.db.delete("devotionalSharingSettings", row._id)
    ),
    await deleteBatch(
      await ctx.db
        .query("devotionalReminderLogs")
        .withIndex("by_email_and_date", (q) => q.eq("email", email))
        .take(WIPE_BATCH),
      (row) => ctx.db.delete("devotionalReminderLogs", row._id)
    ),
    await deleteBatch(
      await ctx.db
        .query("devotionalGroups")
        .withIndex("by_ownerEmail", (q) => q.eq("ownerEmail", email))
        .take(WIPE_BATCH),
      (group) => deleteGroupData(ctx, group, "later")
    ),
    await deleteBatch(
      await ctx.db
        .query("devotionalGroupMembers")
        .withIndex("by_email_and_status_and_groupEndDate", (q) => q.eq("email", email))
        .take(WIPE_BATCH),
      async (row) => {
        if (row.status === "member") {
          const group = await ctx.db.get("devotionalGroups", row.groupId);
          if (group) {
            await ctx.db.patch("devotionalGroups", group._id, {
              memberCount: Math.max(1, group.memberCount - 1),
            });
          }
        }
        await ctx.db.delete("devotionalGroupMembers", row._id);
      }
    ),
  ];
  if (includeGuestData) {
    more.push(
      await deleteBatch(
        await ctx.db
          .query("notifications")
          .withIndex("by_user", (q) => q.eq("userEmail", email))
          .take(WIPE_BATCH),
        (row) => ctx.db.delete("notifications", row._id)
      )
    );
  }
  return more.some(Boolean);
}

export const wipe = internalMutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get("users", userId);
    if (!user) return null;
    // What stands in for the email on World reports: random, so it leads back to no one, and kept on the user until
    // the last pass, so one person's reports share it even when two wipes of theirs overlap.
    const tag = user.deletionTag ?? `deleted-${crypto.randomUUID()}`;
    if (user.deletionTag === undefined) await ctx.db.patch("users", userId, { deletionTag: tag });

    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("userId", (q) => q.eq("userId", userId))
      .take(WIPE_BATCH);
    for (const session of sessions) await ctx.db.delete("authSessions", session._id);
    if (sessions.length > 0) {
      await ctx.scheduler.runAfter(0, internal.account.purgeRefreshTokens, {
        sessionIds: sessions.map((s) => s._id),
      });
    }

    const email = user.email?.toLowerCase();
    const moreByEmail = email ? await deleteByEmail(ctx, userId, email, !isOrgEmail(email), tag) : false;
    const moreGrievances = await forgetGrievancesOf(ctx, userId, email, WIPE_BATCH);
    const moreNotes = await deleteStudyNotesBy(ctx, userId, WIPE_BATCH);
    if (sessions.length === WIPE_BATCH || moreByEmail || moreGrievances || moreNotes) {
      await ctx.scheduler.runAfter(0, internal.account.wipe, { userId });
      return null;
    }

    const accounts = await ctx.db
      .query("authAccounts")
      .withIndex("userIdAndProvider", (q) => q.eq("userId", userId))
      .take(20);
    for (const account of accounts) {
      const codes = await ctx.db
        .query("authVerificationCodes")
        .withIndex("accountId", (q) => q.eq("accountId", account._id))
        .take(100);
      for (const code of codes) await ctx.db.delete("authVerificationCodes", code._id);
      await ctx.db.delete("authAccounts", account._id);
    }

    const spotify = await ctx.db
      .query("spotifyConnections")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .take(20);
    for (const connection of spotify) await ctx.db.delete("spotifyConnections", connection._id);
    const searchUsage = await ctx.db
      .query("spotifySearchUsage")
      .withIndex("by_userKey", (q) => q.eq("userKey", userId))
      .take(20);
    for (const usage of searchUsage) await ctx.db.delete("spotifySearchUsage", usage._id);

    const profiles = await ctx.db
      .query("staffProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .take(100);
    for (const profile of profiles) {
      await ctx.db.patch("staffProfiles", profile._id, { userId: undefined });
    }

    if (user.avatarId) await dropPhoto(ctx, user.avatarId);
    await ctx.db.delete("users", userId);
    return null;
  },
});

export const fillFromApple = internalMutation({
  args: { userId: v.id("users"), email: v.union(v.string(), v.null()), name: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { userId, email, name }) => {
    const user = await ctx.db.get("users", userId);
    if (!user) return null;
    const patch: { email?: string; emailVerificationTime?: number; name?: string } = {};
    if (email && !user.email) {
      const taken = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", email))
        .first();
      if (!taken) {
        patch.email = email;
        patch.emailVerificationTime = Date.now();
      }
    }
    if (email && user.email?.toLowerCase() === email.toLowerCase() && user.emailVerificationTime === undefined) {
      patch.emailVerificationTime = Date.now();
    }
    if (name && (!user.name || user.name === APPLE_FALLBACK_NAME)) patch.name = name;
    if (Object.keys(patch).length > 0) {
      await ctx.db.patch("users", userId, patch);
    }
    return null;
  },
});

export const purgeRefreshTokens = internalMutation({
  args: { sessionIds: v.array(v.id("authSessions")) },
  returns: v.null(),
  handler: async (ctx, { sessionIds }) => {
    let budget = REFRESH_TOKEN_BATCH;
    const remaining = [...sessionIds];
    while (remaining.length > 0 && budget > 0) {
      const tokens = await ctx.db
        .query("authRefreshTokens")
        .withIndex("sessionId", (q) => q.eq("sessionId", remaining[0]))
        .take(budget);
      for (const token of tokens) await ctx.db.delete("authRefreshTokens", token._id);
      budget -= tokens.length;
      if (budget > 0) remaining.shift();
    }
    if (remaining.length > 0) {
      await ctx.scheduler.runAfter(0, internal.account.purgeRefreshTokens, {
        sessionIds: remaining,
      });
    }
    return null;
  },
});

export const deleteMine = action({
  args: {
    confirmName: v.string(),
    apple: v.optional(v.object({ authorizationCode: v.string(), clientId: v.string() })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    const account =
      userId === null ? null : await ctx.runQuery(internal.account.forDeletion, { userId });
    if (userId === null || !account) throw new ConvexError("Please sign in to do this.");
    if (!sameName(args.confirmName, account.name)) {
      throw new ConvexError("That name doesn't match. Type your name exactly as shown.");
    }
    if (account.appleSubject && args.apple) {
      await revokeAppleTokens({ ...args.apple, subject: account.appleSubject });
    }
    await ctx.runMutation(internal.account.wipe, { userId });
    return null;
  },
});

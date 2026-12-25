import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  mutation,
  MutationCtx,
  query,
  QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import { assignmentsOf, departmentsOf, divisionsOf } from "../shared/flow";
import {
  currentStaffYear,
  emailOfLinkId,
  isOrgEmail,
  nameWithoutEmail,
  optionalEmail,
  optionalProfile,
  optionalUser,
  roleTitlesForYear,
  rolesOf,
} from "./model";
import { hasSignedIn, lastOnlineAt } from "./presence";
import { canonicalEmailKey } from "../shared/rollcallImport";
import { viewOf } from "./churches";
import { isAssigned } from "./staffMembers";
import { AVATAR_SMALL_ENOUGH_BYTES, photoUrl, dropPhoto } from "./photo";

export const get = query({
  args: { email: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const callerEmail = await optionalEmail(ctx);
    if (!callerEmail && !args.email) {
      const user = await optionalUser(ctx);
      return user ? await ownProfileWithoutEmail(ctx, user) : null;
    }
    // Someone without a staff profile opens a person by id, not email (staffLinkId).
    const asked = (args.email ?? callerEmail ?? "").trim();
    const byId = asked !== "" && !asked.includes("@");
    const linked = byId ? await emailOfLinkId(ctx, asked) : null;
    const email = linked ?? asked.toLowerCase();
    const isMe =
      callerEmail !== null && canonicalEmailKey(email) === canonicalEmailKey(callerEmail);
    const seesPrivate = isMe || (await optionalProfile(ctx)) !== null;
    // By email, someone else's profile opens for staff. Null shows the screen's sign-in prompt.
    if (!byId && !seesPrivate) return null;

    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .first();
    const dirUser = await ctx.db
      .query("directoryUsers")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();

    const byEmail = await ctx.db
      .query("staffProfiles")
      .withIndex("by_email_and_year", (q) => q.eq("email", email))
      .take(50);
    const history = new Map(byEmail.map((h) => [h._id, h]));
    const userIds = new Set(byEmail.flatMap((h) => (h.userId ? [h.userId] : [])));
    if (user) userIds.add(user._id);
    for (const userId of userIds) {
      const bound = await ctx.db
        .query("staffProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .take(50);
      for (const h of bound) history.set(h._id, h);
    }
    const importIds = new Set(
      [...history.values()].flatMap((h) => (h.importId ? [h.importId] : []))
    );
    for (const importId of importIds) {
      const imported = await ctx.db
        .query("staffProfiles")
        .withIndex("by_importId", (q) => q.eq("importId", importId))
        .take(50);
      for (const h of imported) history.set(h._id, h);
    }
    const serviceHistory = [...history.values()]
      .filter((h) => h.year <= currentStaffYear())
      .sort((a, b) => b.year - a.year);

    const anyProfile = serviceHistory.find((h) => h.name) ?? null;
    const onStaff = serviceHistory.some((h) => h.year === currentStaffYear() && isAssigned(h));
    const church =
      user?.churchId && (onStaff || seesPrivate) ? await ctx.db.get("churches", user.churchId) : null;
    const directorySync = isMe && dirUser
      ? await ctx.db
          .query("syncState")
          .withIndex("by_key", (q) => q.eq("key", "directory"))
          .unique()
      : null;
    const directorySyncedAt =
      directorySync?.lastSuccessAt ??
      (directorySync?.detail?.startsWith("synced") ? directorySync.at : null);
    const titlesByYear = new Map<number, Awaited<ReturnType<typeof roleTitlesForYear>>>();
    for (const h of serviceHistory) {
      if (!titlesByYear.has(h.year)) titlesByYear.set(h.year, await roleTitlesForYear(ctx, h.year));
    }
    const googleSignInAt = isOrgEmail(email) ? (user?.emailVerificationTime ?? null) : null;
    const googleSyncTimes = [googleSignInAt, directorySyncedAt].filter(
      (at): at is number => at !== null
    );
    const name = user?.name ?? dirUser?.name ?? anyProfile?.name ?? null;
    const hidesEmail = byId && !(linked && seesPrivate);
    return {
      email: hidesEmail ? "" : email,
      isMe,
      reminderEmails: isMe ? user?.reminderEmails !== false : null,
      devotionalReminders: isMe ? user?.devotionalReminders !== false : null,
      googleSyncedAt: isMe && googleSyncTimes.length ? Math.max(...googleSyncTimes) : null,
      name: hidesEmail ? nameWithoutEmail(name) : name,
      photo: await photoUrl(ctx, user, dirUser),
      church: church ? viewOf(church) : null,
      // Your own profile shows "Synced from Google" in this place, never "Last online".
      // Reading it anyway made each of your own heartbeats and token refreshes rerun
      // this query, reading up to 20 sessions and their refresh tokens each time.
      lastOnlineAt: seesPrivate && !isMe ? await lastOnlineAt(ctx, email) : null,
      hasSignedIn: seesPrivate ? await hasSignedIn(ctx, email) : null,
      serviceHistory: serviceHistory.map((h) => ({
        year: h.year,
        roles: rolesOf(h),
        assignments: assignmentsOf(h),
        department: departmentsOf(h)[0] ?? null,
        division: divisionsOf(h)[0] ?? null,
        university: assignmentsOf(h).find((a) => a.university)?.university ?? null,
        roleTitles: titlesByYear.get(h.year) ?? {},
      })),
    };
  },
});

async function ownProfileWithoutEmail(ctx: QueryCtx, user: Doc<"users">) {
  const church = user.churchId ? await ctx.db.get("churches", user.churchId) : null;
  return {
    email: "",
    isMe: true,
    reminderEmails: user.reminderEmails !== false,
    devotionalReminders: user.devotionalReminders !== false,
    googleSyncedAt: null,
    name: user.name ?? null,
    photo: await photoUrl(ctx, user, null),
    church: church ? viewOf(church) : null,
    lastOnlineAt: null,
    hasSignedIn: true,
    serviceHistory: [],
  };
}

async function requireOwnUser(ctx: MutationCtx): Promise<Doc<"users">> {
  const userId = await getAuthUserId(ctx);
  const user = userId === null ? null : await ctx.db.get("users", userId);
  if (!user) throw new ConvexError("Please sign in to do this.");
  return user;
}

export const setChurch = mutation({
  args: { churchId: v.union(v.id("churches"), v.null()) },
  returns: v.null(),
  handler: async (ctx, { churchId }) => {
    const user = await requireOwnUser(ctx);
    if (churchId && !(await ctx.db.get("churches", churchId))) {
      throw new ConvexError("That church isn't in the list any more. Pick another.");
    }
    await ctx.db.patch("users", user._id, { churchId: churchId ?? undefined });
    return null;
  },
});

export const setReminderEmails = mutation({
  args: { enabled: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { enabled }) => {
    const user = await requireOwnUser(ctx);
    await ctx.db.patch("users", user._id, { reminderEmails: enabled ? undefined : false });
    return null;
  },
});

export const setDevotionalReminders = mutation({
  args: { enabled: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { enabled }) => {
    const user = await requireOwnUser(ctx);
    await ctx.db.patch("users", user._id, { devotionalReminders: enabled ? undefined : false });
    return null;
  },
});

export const generateAvatarUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireOwnUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

const UPLOAD_GOOD_FOR_MS = 10 * 60 * 1000;

/** A photo is one just uploaded for this: an image that nobody else's profile already uses. */
const isFreshPhoto = async (ctx: MutationCtx, storageId: Id<"_storage">, userId: Id<"users">) => {
  const file = await ctx.db.system.get("_storage", storageId);
  if (!file || Date.now() - file._creationTime > UPLOAD_GOOD_FOR_MS) return false;
  if (file.contentType && !file.contentType.startsWith("image/")) return false;
  const usedBy = await ctx.db
    .query("users")
    .withIndex("by_avatarId", (q) => q.eq("avatarId", storageId))
    .take(2);
  return usedBy.every((user) => user._id === userId);
};

export const setAvatar = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    const user = await requireOwnUser(ctx);
    // Sent twice, the second changes nothing.
    if (user.avatarId === args.storageId) return null;
    if (!(await isFreshPhoto(ctx, args.storageId, user._id))) {
      throw new ConvexError("We couldn't use that photo. Please choose it again.");
    }
    if (user.avatarId) await dropPhoto(ctx, user.avatarId);
    await ctx.db.patch("users", user._id, { avatarId: args.storageId });
    const file = await ctx.db.system.get("_storage", args.storageId);
    if (file && file.size > AVATAR_SMALL_ENOUGH_BYTES) {
      await ctx.scheduler.runAfter(0, internal.avatars.shrink, {
        userId: user._id,
        storageId: args.storageId,
      });
    }
    return null;
  },
});

export const replaceAvatar = internalMutation({
  args: { userId: v.id("users"), from: v.id("_storage"), to: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, { userId, from, to }) => {
    const user = await ctx.db.get("users", userId);
    if (user?.avatarId !== from) {
      await ctx.storage.delete(to);
      return null;
    }
    await ctx.db.patch("users", userId, { avatarId: to });
    await ctx.storage.delete(from);
    return null;
  },
});

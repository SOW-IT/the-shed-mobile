import { ConvexError, type Infer, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, mutation, query } from "./_generated/server";
import {
  appStoreLookupVersion,
  compareVersions,
  IOS_APP_ID,
  isAppVersion,
  storeTargetFor,
  updateStatusFor,
} from "../shared/appLinks";
import { Ctx, optionalEmail } from "./model";

const platformValidator = v.union(v.literal("ios"), v.literal("android"));

export const report = mutation({
  args: { platform: platformValidator, version: v.string() },
  handler: async (ctx, args) => {
    const email = await optionalEmail(ctx);
    if (!email) return null;
    if (!isAppVersion(args.version)) throw new ConvexError("That isn't an app version.");
    const existing = await ctx.db
      .query("appInstalls")
      .withIndex("by_email_and_platform", (q) =>
        q.eq("email", email).eq("platform", args.platform)
      )
      .unique();
    const seenAt = Date.now();
    if (existing) {
      await ctx.db.patch("appInstalls", existing._id, { version: args.version, seenAt });
    } else {
      await ctx.db.insert("appInstalls", { email, ...args, seenAt });
    }
    return null;
  },
});

const policyFor = (ctx: Ctx, platform: Infer<typeof platformValidator>) =>
  ctx.db
    .query("appUpdatePolicy")
    .withIndex("by_platform", (q) => q.eq("platform", platform))
    .unique();

const newestOf = (...versions: (string | undefined)[]): string | null =>
  versions
    .filter((version): version is string => !!version)
    .reduce<string | null>(
      (newest, version) => (newest && compareVersions(newest, version) >= 0 ? newest : version),
      null
    );

// The store prompt (status "recommended") follows the store alone: the
// version it really has live where that's looked up, else the hand-set
// recommended one. The latest over-the-air version never raises it, because a
// phone whose build can't fetch that update would be sent to a store with
// nothing new (2 Dec 2026, build 64 while build 65 waited for review). Apps
// that ask with `ota: true` hear `latestOta` apart, to check for the update
// sooner; apps released before it never read it, and get their restart button
// from the update itself.
export const updateStatus = query({
  args: { platform: platformValidator, version: v.string(), ota: v.optional(v.literal(true)) },
  returns: v.object({
    status: v.union(v.literal("ok"), v.literal("recommended"), v.literal("required")),
    latest: v.union(v.string(), v.null()),
    message: v.union(v.string(), v.null()),
    storeVersion: v.optional(v.union(v.string(), v.null())),
    storeLive: v.optional(v.union(v.string(), v.null())),
    latestOta: v.optional(v.union(v.string(), v.null())),
  }),
  handler: async (ctx, { platform, version, ota }) => {
    const policy = await policyFor(ctx, platform);
    const recommended = storeTargetFor(policy);
    const status = updateStatusFor(version, policy && { minimum: policy.minimum, recommended });
    const latest = newestOf(recommended, policy?.minimum);
    const message = policy?.message ?? null;
    if (!ota) return { status, latest, message };
    return {
      status,
      latest,
      message,
      storeVersion: latest,
      storeLive: policy?.storeLive ?? null,
      latestOta: policy?.latestOta ?? null,
    };
  },
});

export const setUpdatePolicy = internalMutation({
  args: {
    platform: platformValidator,
    minimum: v.optional(v.union(v.string(), v.null())),
    recommended: v.optional(v.union(v.string(), v.null())),
    latestOta: v.optional(v.union(v.string(), v.null())),
    message: v.optional(v.union(v.string(), v.null())),
  },
  returns: v.object({
    minimum: v.union(v.string(), v.null()),
    recommended: v.union(v.string(), v.null()),
    latestOta: v.union(v.string(), v.null()),
    message: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, { platform, minimum, recommended, latestOta, message }) => {
    for (const value of [minimum, recommended, latestOta]) {
      if (value && !isAppVersion(value)) throw new ConvexError(`"${value}" isn't an app version like 2.9.0.`);
    }
    const existing = await policyFor(ctx, platform);
    const next = {
      storeLive: existing?.storeLive,
      minimum: (minimum === undefined ? existing?.minimum : minimum) ?? undefined,
      recommended: (recommended === undefined ? existing?.recommended : recommended) ?? undefined,
      latestOta: (latestOta === undefined ? existing?.latestOta : latestOta) ?? undefined,
      message: (message === undefined ? existing?.message : message?.trim() || null) ?? undefined,
    };
    if (existing) await ctx.db.replace("appUpdatePolicy", existing._id, { platform, ...next });
    else await ctx.db.insert("appUpdatePolicy", { platform, ...next });
    return {
      minimum: next.minimum ?? null,
      recommended: next.recommended ?? null,
      latestOta: next.latestOta ?? null,
      message: next.message ?? null,
    };
  },
});

export const raiseLatestOta = internalMutation({
  args: { platform: platformValidator, version: v.string() },
  returns: v.object({
    raised: v.boolean(),
    previous: v.union(v.string(), v.null()),
    latestOta: v.string(),
  }),
  handler: async (ctx, { platform, version }) => {
    if (!isAppVersion(version)) throw new ConvexError(`"${version}" isn't an app version like 2.9.0.`);
    const existing = await policyFor(ctx, platform);
    const previous = existing?.latestOta ?? null;
    if (previous && compareVersions(version, previous) <= 0) return { raised: false, previous, latestOta: previous };
    if (existing) await ctx.db.patch("appUpdatePolicy", existing._id, { latestOta: version });
    else await ctx.db.insert("appUpdatePolicy", { platform, latestOta: version });
    return { raised: true, previous, latestOta: version };
  },
});

const APP_STORE_LOOKUP = `https://itunes.apple.com/lookup?id=${IOS_APP_ID}&country=au`;

/**
 * Asks Apple's public lookup which version of the app is live on the App
 * Store, hourly, so the store prompt follows the store with nothing to set
 * when a build is released. Google Play has no dependable public lookup, so
 * Android keeps the recommended version set by hand. A failed lookup keeps the
 * last answer.
 */
export const checkStoreVersions = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    let version: string | null = null;
    try {
      const reply = await fetch(APP_STORE_LOOKUP, { signal: AbortSignal.timeout(15_000) });
      if (reply.ok) version = appStoreLookupVersion(await reply.json());
      else console.warn(`App Store lookup answered ${reply.status}`);
    } catch (error) {
      console.warn("App Store lookup failed", error);
    }
    if (!version) {
      console.warn("App Store lookup gave no version; keeping the last one");
      return null;
    }
    await ctx.runMutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version });
    return null;
  },
});

// Writes only when the version changes: every phone's updateStatus reads this
// row, so an hourly write would rerun all of them for nothing.
export const recordStoreVersion = internalMutation({
  args: { platform: platformValidator, version: v.string() },
  returns: v.object({ changed: v.boolean(), previous: v.union(v.string(), v.null()) }),
  handler: async (ctx, { platform, version }) => {
    if (!isAppVersion(version)) throw new ConvexError(`"${version}" isn't an app version like 2.9.0.`);
    const existing = await policyFor(ctx, platform);
    const previous = existing?.storeLive ?? null;
    if (previous === version) return { changed: false, previous };
    if (existing) await ctx.db.patch("appUpdatePolicy", existing._id, { storeLive: version });
    else await ctx.db.insert("appUpdatePolicy", { platform, storeLive: version });
    console.log(`App Store live version for ${platform}: ${previous ?? "none"} -> ${version}`);
    return { changed: true, previous };
  },
});

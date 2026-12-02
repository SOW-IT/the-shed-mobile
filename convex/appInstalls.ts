import { ConvexError, type Infer, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import {
  appStoreLookupVersion,
  belowMinimumBuild,
  compareVersions,
  IOS_APP_ID,
  IOS_STORE_BUILDS,
  isAppVersion,
  isStoreBuild,
  newestKnownAndroidBuild,
  storeTargetFor,
  updateStatusFor,
} from "../shared/appLinks";
import { Ctx, optionalEmail } from "./model";

const platformValidator = v.union(v.literal("ios"), v.literal("android"));

// `build` is the store build, from apps that can tell it (since the minimum
// store build); an install that reports without one has its last build cleared.
export const report = mutation({
  args: { platform: platformValidator, version: v.string(), build: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const email = await optionalEmail(ctx);
    if (!email) return null;
    if (!isAppVersion(args.version)) throw new ConvexError("That isn't an app version.");
    if (args.build !== undefined && !isStoreBuild(args.build)) throw new ConvexError("That isn't a store build.");
    const existing = await ctx.db
      .query("appInstalls")
      .withIndex("by_email_and_platform", (q) =>
        q.eq("email", email).eq("platform", args.platform)
      )
      .unique();
    const seenAt = Date.now();
    if (existing) {
      await ctx.db.patch("appInstalls", existing._id, { version: args.version, build: args.build, seenAt });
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
//
// Apps that send their store `build` are also held to the minimum store
// build: one below it is "required" with `belowMinimumBuild`, which sends
// it to the store whatever its over-the-air version (an update raises the
// version an old build reports, so `minimum` can't catch it). Apps that send
// no build are answered as before.
export const updateStatus = query({
  args: {
    platform: platformValidator,
    version: v.string(),
    ota: v.optional(v.literal(true)),
    build: v.optional(v.number()),
  },
  returns: v.object({
    status: v.union(v.literal("ok"), v.literal("recommended"), v.literal("required")),
    latest: v.union(v.string(), v.null()),
    message: v.union(v.string(), v.null()),
    storeVersion: v.optional(v.union(v.string(), v.null())),
    storeLive: v.optional(v.union(v.string(), v.null())),
    latestOta: v.optional(v.union(v.string(), v.null())),
    belowMinimumBuild: v.optional(v.literal(true)),
  }),
  handler: async (ctx, { platform, version, ota, build }) => {
    const policy = await policyFor(ctx, platform);
    const recommended = storeTargetFor(policy);
    const tooOld = belowMinimumBuild(platform, build, policy);
    const status = tooOld ? "required" : updateStatusFor(version, policy && { minimum: policy.minimum, recommended });
    const latest = newestOf(recommended, policy?.minimum);
    const message = policy?.message ?? null;
    // Left out (undefined) unless it's true, so older apps see no new field.
    const tooOldFlag = tooOld ? (true as const) : undefined;
    if (!ota) return { status, latest, message, belowMinimumBuild: tooOldFlag };
    return {
      status,
      latest,
      message,
      belowMinimumBuild: tooOldFlag,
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
    // The oldest store build allowed (null lifts it). Typed loosely so a
    // wrong value gets a plain refusal rather than a validator error.
    minimumBuild: v.optional(v.union(v.number(), v.null())),
    // iOS: the version that build shipped with, when IOS_STORE_BUILDS doesn't list it.
    minimumBuildVersion: v.optional(v.string()),
  },
  returns: v.object({
    minimum: v.union(v.string(), v.null()),
    recommended: v.union(v.string(), v.null()),
    latestOta: v.union(v.string(), v.null()),
    message: v.union(v.string(), v.null()),
    minimumBuild: v.union(v.number(), v.null()),
    minimumBuildVersion: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, { platform, minimum, recommended, latestOta, message, minimumBuild, minimumBuildVersion }) => {
    for (const value of [minimum, recommended, latestOta]) {
      if (value && !isAppVersion(value)) throw new ConvexError(`"${value}" isn't an app version like 2.9.0.`);
    }
    const existing = await policyFor(ctx, platform);
    const build =
      minimumBuild === undefined
        ? { minimumBuild: existing?.minimumBuild, minimumBuildVersion: existing?.minimumBuildVersion }
        : minimumBuild === null
          ? { minimumBuild: undefined, minimumBuildVersion: undefined }
          : checkedMinimumBuild(platform, minimumBuild, minimumBuildVersion);
    const next = {
      ...build,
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
      minimumBuild: next.minimumBuild ?? null,
      minimumBuildVersion: next.minimumBuildVersion ?? null,
    };
  },
});

// The guards on a minimum store build that would otherwise lock people out:
// a whole positive number; on iOS, the version the build shipped with (from
// IOS_STORE_BUILDS, or given and agreeing with it), so the App Store lookup can
// hold it back until that build is live; on Android, no newer than the newest
// build the app can recognise (ANDROID_BUILDS_BY_RUNTIME), since a phone on a
// build it can't recognise would be taken for an older one.
const checkedMinimumBuild = (
  platform: Infer<typeof platformValidator>,
  minimumBuild: number,
  minimumBuildVersion: string | undefined
): { minimumBuild: number; minimumBuildVersion: string | undefined } => {
  if (!isStoreBuild(minimumBuild)) {
    throw new ConvexError(`minimumBuild must be a whole number above 0, like 65 (got ${minimumBuild}).`);
  }
  if (platform === "android") {
    if (minimumBuildVersion !== undefined) {
      throw new ConvexError("Android has no store lookup to wait for: leave minimumBuildVersion out.");
    }
    const newest = newestKnownAndroidBuild();
    if (minimumBuild > newest) {
      throw new ConvexError(
        `The app can't recognise Android builds after ${newest}, so a minimum of ${minimumBuild} would block every phone. Add the build's runtime to ANDROID_BUILDS_BY_RUNTIME (shared/appLinks.ts) and release it first.`
      );
    }
    return { minimumBuild, minimumBuildVersion: undefined };
  }
  const listed = IOS_STORE_BUILDS[minimumBuild];
  const shipped = minimumBuildVersion ?? listed;
  if (!shipped) {
    throw new ConvexError(
      `iOS build ${minimumBuild} isn't in IOS_STORE_BUILDS: pass minimumBuildVersion, the version it shipped with (like 2.14.90).`
    );
  }
  if (!isAppVersion(shipped)) throw new ConvexError(`"${shipped}" isn't an app version like 2.9.0.`);
  if (listed && listed !== shipped) {
    throw new ConvexError(`iOS build ${minimumBuild} shipped with ${listed}, not ${shipped}.`);
  }
  return { minimumBuild, minimumBuildVersion: shipped };
};

const INSTALLS_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * How many installs seen in the last 30 days are on each store build, per
 * platform (build null: an app too old to say, or one that never reports a
 * build), so the count a minimum store build would block is known before
 * it's set. Run by hand: `npx convex run --prod appInstalls:installsByBuild`.
 * It reads only installs seen in the window (one row per person per
 * platform, a few hundred).
 */
export const installsByBuild = internalQuery({
  args: {},
  returns: v.array(
    v.object({ platform: platformValidator, build: v.union(v.number(), v.null()), installs: v.number() })
  ),
  handler: async (ctx) => {
    const since = Date.now() - INSTALLS_WINDOW_MS;
    const counts = new Map<string, { platform: Infer<typeof platformValidator>; build: number | null; installs: number }>();
    const recent = ctx.db.query("appInstalls").withIndex("by_seenAt", (q) => q.gte("seenAt", since));
    for await (const install of recent) {
      const build = install.build ?? null;
      const key = `${install.platform}:${build}`;
      const row = counts.get(key) ?? { platform: install.platform, build, installs: 0 };
      row.installs += 1;
      counts.set(key, row);
    }
    return [...counts.values()].sort(
      (a, b) => a.platform.localeCompare(b.platform) || (a.build ?? -1) - (b.build ?? -1)
    );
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
 * The lookup URL with a parameter that changes on every ask. Apple serves a
 * cached reply for a URL it has seen: on 2 Dec 2026 the bare URL still
 * answered 2.11.10 an hour after 2.14.90 went live, while any other query
 * string answered 2.14.90.
 */
export const appStoreLookupUrl = (now: number): string => `${APP_STORE_LOOKUP}&t=${now}`;

/**
 * Asks Apple's public lookup which version of the app is live on the App
 * Store, hourly, so the store prompt follows the store with nothing to set
 * when a build is released. Google Play has no dependable public lookup, so
 * Android keeps the recommended version set by hand. A failed lookup keeps the
 * last answer, and so does an older one (a stale cached reply): see
 * recordStoreVersion's `onlyRaise`.
 */
export const checkStoreVersions = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    let version: string | null = null;
    try {
      const reply = await fetch(appStoreLookupUrl(Date.now()), {
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      if (reply.ok) version = appStoreLookupVersion(await reply.json());
      else console.warn(`App Store lookup answered ${reply.status}`);
    } catch (error) {
      console.warn("App Store lookup failed", error);
    }
    if (!version) {
      console.warn("App Store lookup gave no version; keeping the last one");
      return null;
    }
    await ctx.runMutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version, onlyRaise: true });
    return null;
  },
});

// Writes only when the version changes: every phone's updateStatus reads this
// row, so an hourly write would rerun all of them for nothing. The hourly
// lookup passes `onlyRaise`, so a stale reply older than the recorded version
// is logged and ignored (it would lift a minimum store build in force). Run by
// hand without it, it sets any version: that's how a release pulled from the
// store is put back
// (`npx convex run --prod appInstalls:recordStoreVersion '{"platform":"ios","version":"2.11.10"}'`).
export const recordStoreVersion = internalMutation({
  args: { platform: platformValidator, version: v.string(), onlyRaise: v.optional(v.boolean()) },
  returns: v.object({ changed: v.boolean(), previous: v.union(v.string(), v.null()) }),
  handler: async (ctx, { platform, version, onlyRaise }) => {
    if (!isAppVersion(version)) throw new ConvexError(`"${version}" isn't an app version like 2.9.0.`);
    const existing = await policyFor(ctx, platform);
    const previous = existing?.storeLive ?? null;
    if (previous === version) return { changed: false, previous };
    if (onlyRaise && previous && compareVersions(version, previous) < 0) {
      console.warn(`App Store lookup for ${platform} answered ${version}, older than ${previous}; keeping ${previous}`);
      return { changed: false, previous };
    }
    if (existing) await ctx.db.patch("appUpdatePolicy", existing._id, { storeLive: version });
    else await ctx.db.insert("appUpdatePolicy", { platform, storeLive: version });
    console.log(`App Store live version for ${platform}: ${previous ?? "none"} -> ${version}`);
    return { changed: true, previous };
  },
});

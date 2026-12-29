type AppVariant = "production" | "staging";

type AppLink = {
  scheme: string;
  web: string;
  iosStore: string | null;
  androidStore: string | null;
};

/** The production app's App Store id. */
export const IOS_APP_ID = "6781592871";

export const APP_LINKS: Record<AppVariant, AppLink> = {
  production: {
    scheme: "theshedmobile",
    web: "https://theshed.sow.org.au",
    iosStore: `https://apps.apple.com/app/id${IOS_APP_ID}`,
    androidStore: "https://play.google.com/store/apps/details?id=au.org.sow.theshed",
  },
  staging: {
    scheme: "theshedmobilestaging",
    web: "https://the-shed-web-dev.vercel.app",
    iosStore: null,
    androidStore: null,
  },
};

export const appVariantFrom = (value: string | undefined): AppVariant =>
  value?.trim().toLowerCase() === "staging" ? "staging" : "production";

export const appLinkFor = (value: string | undefined): AppLink =>
  APP_LINKS[appVariantFrom(value)];

export const appLinkForScheme = (scheme: string | undefined): AppLink =>
  Object.values(APP_LINKS).find((link) => link.scheme === scheme) ?? APP_LINKS.production;

export const WEB_ONLY_MARKER = "#noapp";

const parts = (version: string) => version.split(".").map((n) => Number.parseInt(n, 10) || 0);

export const compareVersions = (a: string, b: string): number => {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
};

export const isAppVersion = (value: string): boolean => /^\d+\.\d+\.\d+$/.test(value);

type UpdateStatus = "ok" | "recommended" | "required";

type UpdatePolicy = { minimum?: string; recommended?: string };

/**
 * The version the store prompt aims at: what the store really has live, where
 * that's looked up (iOS), otherwise the recommended version set by hand
 * (Android, or iOS before its first lookup). A hand-set version can't push the
 * prompt past what the store has, since that sends people to a store page
 * with nothing new on it.
 */
export const storeTargetFor = (policy: { recommended?: string; storeLive?: string } | null): string | undefined =>
  policy?.storeLive ?? policy?.recommended;

/**
 * Whether the store has something newer than this version. Unknown (no
 * lookup for this platform) counts as yes, so the hand-set versions decide.
 */
export const storeHasNewer = (version: string | undefined, storeLive: string | null | undefined): boolean =>
  !storeLive || !version || !isAppVersion(version) || compareVersions(version, storeLive) < 0;

/** The live version in an App Store lookup reply (itunes.apple.com/lookup), or null. */
export const appStoreLookupVersion = (reply: unknown): string | null => {
  const results = (reply as { results?: unknown } | null)?.results;
  const first: unknown = Array.isArray(results) ? results[0] : undefined;
  const version = (first as { version?: unknown } | undefined)?.version;
  return typeof version === "string" && isAppVersion(version) ? version : null;
};

export const updateStatusArgs = (
  platform: "ios" | "android",
  version: string,
  otaEnabled: boolean,
  build?: number
) => ({
  platform,
  version,
  ...(otaEnabled ? { ota: true as const } : {}),
  ...(build === undefined ? {} : { build }),
});

/**
 * Production iOS store builds and the version each shipped with, from
 * `eas build:list --platform ios --profile production`. A minimum store build
 * is enforced on iOS only once the App Store has that version live, so a
 * build named here can't block anyone while it waits for review. Add each new
 * store build when it's made, before setting it as a minimum.
 */
export const IOS_STORE_BUILDS: Readonly<Record<number, string>> = {
  64: "2.11.10",
  65: "2.14.90",
  66: "2.17.374",
};

/**
 * Production Android builds by runtime version (the native fingerprint),
 * from `eas build:list --platform android --profile production`. Android's
 * version code isn't readable from the native modules builds 55 and 59 have
 * (expo-constants gives it on iOS only, and expo-application isn't in them),
 * but expo-updates gives the runtime. Builds that share a runtime have the
 * same native code; each runtime maps to its newest build, so a phone is never
 * taken for older than it is. A runtime not listed (a newer build, a preview
 * build) is unknown, and unknown is never blocked. Add each new store build's
 * runtime when it's made, before setting it as a minimum.
 */
export const ANDROID_BUILDS_BY_RUNTIME: Readonly<Record<string, number>> = {
  "4f94dbc2d3d5f80a1b70b69ceaf259df590ebd0e": 54,
  ff959e96ad34947a1d94fc4014d4d61227cb222b: 55,
  ee1e99f527486634ce7ba97de9ccd9877f5f23bf: 59,
  cb4a45a5f2f968fb95bb3d779a1cb1067fc434dc: 60,
};

/** The newest Android build the table above knows. */
export const newestKnownAndroidBuild = (): number => Math.max(...Object.values(ANDROID_BUILDS_BY_RUNTIME));

export const isStoreBuild = (value: number): boolean => Number.isSafeInteger(value) && value > 0;

/**
 * This install's store build number, or undefined when it can't tell or
 * mustn't say: the web app, a development build, and any build that doesn't
 * take production updates (staging, preview, updates switched off) never
 * report one, so a minimum store build can never block them.
 */
export const storeBuildFor = ({
  platform,
  dev,
  channel,
  iosBuildNumber,
  runtimeVersion,
}: {
  platform: string;
  dev: boolean;
  channel: string | null | undefined;
  iosBuildNumber: string | null | undefined;
  runtimeVersion: string | null | undefined;
}): number | undefined => {
  if (dev || channel !== "production") return undefined;
  if (platform === "ios") {
    const build = /^\d+$/.test(iosBuildNumber ?? "") ? Number(iosBuildNumber) : 0;
    return isStoreBuild(build) ? build : undefined;
  }
  if (platform === "android") return runtimeVersion ? ANDROID_BUILDS_BY_RUNTIME[runtimeVersion] : undefined;
  return undefined;
};

type BuildPolicy = { minimumBuild?: number; minimumBuildVersion?: string; storeLive?: string };

/**
 * Whether this policy's minimum store build is in force. iOS waits until the
 * App Store's live version (looked up hourly) reaches the version that build
 * shipped with; Android has no lookup, so its minimum counts from when it's
 * set.
 */
export const minimumBuildInForce = (platform: "ios" | "android", policy: BuildPolicy | null): boolean => {
  if (!policy?.minimumBuild) return false;
  if (platform === "android") return true;
  const { minimumBuildVersion: shipped, storeLive } = policy;
  return !!shipped && !!storeLive && compareVersions(storeLive, shipped) >= 0;
};

/** Whether an install on `build` is older than the minimum store build in force. Unknown builds never are. */
export const belowMinimumBuild = (
  platform: "ios" | "android",
  build: number | undefined,
  policy: BuildPolicy | null
): boolean =>
  build !== undefined &&
  isStoreBuild(build) &&
  minimumBuildInForce(platform, policy) &&
  build < (policy?.minimumBuild ?? 0);

export const updateStatusFor = (version: string, policy: UpdatePolicy | null): UpdateStatus => {
  if (!isAppVersion(version) || !policy) return "ok";
  if (policy.minimum && compareVersions(version, policy.minimum) < 0) return "required";
  if (policy.recommended && compareVersions(version, policy.recommended) < 0) return "recommended";
  return "ok";
};

/** What this phone knows about an over-the-air update for its build. */
export type OtaState = {
  /** An update is on the server for this build, downloaded or not. */
  available: boolean;
  /** The update's version, when its manifest says. */
  version?: string;
  /** The phone has heard back from the update server since it started, with an answer or an error. */
  checked: boolean;
  /** When the last check to finish got an answer from the server (ms), or null if it ended in an error. */
  answeredAt: number | null;
  /** What's running now: a check, or a download (the startup procedure counts, since it may download). */
  inFlight: "check" | "download" | null;
};

/**
 * How a phone behind the version it should be on gets there: restarting into
 * an over-the-air update when there's one for its build that reaches the
 * target, or the store when only a new build will. A build without
 * over-the-air updates (`ota` null) can only use the store.
 *
 * "wait" means don't offer the store yet, because a check may still find an
 * update a restart would apply. It waits while the phone hasn't heard back
 * from the update server, while a download is running, while a check is
 * running after the last one failed, and while the last answer is older than
 * `targetSeenAt`, when the phone first saw it was behind this target (an
 * update published just now raises the target before the phone's next
 * check). A check running after a fresh answer doesn't wait: that answer
 * stands until the new one arrives, so the regular checks don't hide the
 * store. A last check that failed with nothing running falls back to the
 * store.
 */
export const updateRouteFor = (
  target: string | null,
  ota: OtaState | null,
  targetSeenAt: number | null
): "restart" | "store" | "wait" => {
  if (!ota) return "store";
  if (ota.available) {
    const reaches = !target || !ota.version || !isAppVersion(ota.version) || compareVersions(ota.version, target) >= 0;
    if (reaches) return "restart";
  }
  if (!ota.checked || ota.inFlight === "download") return "wait";
  if (ota.answeredAt === null) return ota.inFlight === "check" ? "wait" : "store";
  if (targetSeenAt === null || ota.answeredAt < targetSeenAt) return "wait";
  return "store";
};

const SIGN_IN_RETURN_PARAMS = [
  "code",
  "state",
  "scope",
  "authuser",
  "prompt",
  "hd",
  "error",
  "error_description",
] as const;

export const searchWithoutSignInParams = (search: string): string => {
  const params = new URLSearchParams(search);
  for (const key of SIGN_IN_RETURN_PARAMS) params.delete(key);
  const rest = params.toString();
  return rest ? `?${rest}` : "";
};

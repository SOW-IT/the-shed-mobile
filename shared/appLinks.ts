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

export const updateStatusArgs = (platform: "ios" | "android", version: string, otaEnabled: boolean) =>
  otaEnabled ? { platform, version, ota: true as const } : { platform, version };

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

import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  ANDROID_BUILDS_BY_RUNTIME,
  APP_LINKS,
  appLinkFor,
  appLinkForScheme,
  appStoreLookupVersion,
  appVariantFrom,
  belowMinimumBuild,
  compareVersions,
  isAppVersion,
  minimumBuildInForce,
  newestKnownAndroidBuild,
  searchWithoutSignInParams,
  storeBuildFor,
  storeHasNewer,
  storeTargetFor,
  updateRouteFor,
  updateStatusArgs,
  updateStatusFor,
  WEB_ONLY_MARKER,
} from "./appLinks";

describe("appLinks", () => {
  test("the dev web hands over to the staging app, with no store to fall back to", () => {
    expect(appVariantFrom("staging")).toBe("staging");
    expect(appVariantFrom(" Staging ")).toBe("staging");
    expect(appLinkFor("staging")).toEqual({
      scheme: "theshedmobilestaging",
      web: "https://the-shed-web-dev.vercel.app",
      iosStore: null,
      androidStore: null,
    });
  });

  test("anything else is the production app and its store listings", () => {
    expect(appVariantFrom(undefined)).toBe("production");
    expect(appVariantFrom("production")).toBe("production");
    expect(appVariantFrom("preview")).toBe("production");
    expect(appLinkFor(undefined)).toBe(APP_LINKS.production);
    expect(APP_LINKS.production.scheme).toBe("theshedmobile");
  });
});

describe("the app's own links and web-only pages", () => {
  test("the app finds its links by its scheme", () => {
    expect(appLinkForScheme("theshedmobilestaging")).toBe(APP_LINKS.staging);
    expect(appLinkForScheme("theshedmobile")).toBe(APP_LINKS.production);
    expect(appLinkForScheme(undefined)).toBe(APP_LINKS.production);
  });

  test("versions", () => {
    expect(compareVersions("2.3.0", "2.3.0")).toBe(0);
    expect(compareVersions("2.3.1", "2.3.0")).toBeGreaterThan(0);
    expect(compareVersions("2.9.0", "2.10.0")).toBeLessThan(0);
    expect(compareVersions("3", "2.99.99")).toBeGreaterThan(0);
    expect(compareVersions("2.3", "2.3.0")).toBe(0);
    expect(isAppVersion("2.3.1")).toBe(true);
    expect(isAppVersion("2.3")).toBe(false);
    expect(isAppVersion("v2.3.1")).toBe(false);
  });

  test("an app below the minimum must update; below the recommended one is nudged", () => {
    const policy = { minimum: "2.8.0", recommended: "2.9.0" };
    expect(updateStatusFor("2.7.9", policy)).toBe("required");
    expect(updateStatusFor("2.8.0", policy)).toBe("recommended");
    expect(updateStatusFor("2.9.0", policy)).toBe("ok");
    expect(updateStatusFor("2.7.0", { recommended: "2.9.0" })).toBe("recommended");
    expect(updateStatusFor("2.7.0", {})).toBe("ok");
    expect(updateStatusFor("2.7.0", null)).toBe("ok");
    expect(updateStatusFor("dev", policy)).toBe("ok");
  });
});

describe("links surviving a web sign-in", () => {
  test("keeps the link's own query and drops what the sign-in hands back", () => {
    expect(searchWithoutSignInParams("?tab=review&focus=abc&thread=1&code=123")).toBe(
      "?tab=review&focus=abc&thread=1"
    );
    expect(searchWithoutSignInParams("?code=123&state=x&scope=email&authuser=0&prompt=none&hd=sow.org.au")).toBe("");
    expect(searchWithoutSignInParams("?error=access_denied&error_description=no&id=7")).toBe("?id=7");
    expect(searchWithoutSignInParams("")).toBe("");
  });
});

const associationFile = (folder: string, name: string) =>
  JSON.parse(readFileSync(new URL(`../${folder}/.well-known/${name}`, import.meta.url), "utf8"));

const webOnly = [
  { "#": WEB_ONLY_MARKER.slice(1), exclude: true },
  { "?": { code: "?*" }, exclude: true },
];

describe.each([
  [
    "web",
    "au.org.sow.theshed",
    [
      "BC:05:F0:8B:5E:67:29:0C:62:83:C7:30:7D:F9:90:E1:83:3A:9D:CB:B7:AE:BA:3B:9A:64:86:BA:3C:80:0E:62",
      "35:E8:D8:3F:E5:31:7B:39:B8:A7:B9:1D:38:11:83:AD:41:A7:CA:6C:4C:DA:06:22:A9:8B:98:BE:38:86:E6:43",
      "6A:BC:70:E5:BD:A2:D5:2C:11:5F:1B:93:45:7E:89:A0:83:49:06:40:C7:84:EA:81:25:B8:81:A0:99:EC:99:94",
    ],
  ],
  [
    "web-dev",
    "au.org.sow.theshed.staging",
    [
      "1B:05:5E:47:99:77:2A:F9:C9:B4:82:AC:52:20:23:FC:DE:E4:5B:65:53:10:08:E3:12:CE:D7:80:B3:43:94:C8",
      "B5:96:8D:48:C6:BE:BA:1F:3C:DF:3A:8D:26:F2:A5:CA:98:3E:22:BD:28:5F:62:D9:5A:A8:63:97:AF:54:80:B9",
    ],
  ],
])("association files served by %s", (folder, appId, playThenEasSigningKeys) => {
  test("iOS hands every page to the app except no-app links and web sign-in returns", () => {
    const [details] = associationFile(folder, "apple-app-site-association").applinks.details;
    expect(details.appIDs).toEqual([`4FH642K7X2.${appId}`]);
    expect(details.components).toEqual([...webOnly, { "/": "/*" }]);
  });

  test("Android trusts real signing keys and skips the same links from Android 15", () => {
    const [statement] = associationFile(folder, "assetlinks.json");
    expect(statement.target.package_name).toBe(appId);
    expect(statement.target.sha256_cert_fingerprints).toEqual(playThenEasSigningKeys);
    for (const fingerprint of statement.target.sha256_cert_fingerprints) {
      expect(fingerprint).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    }
    expect(
      statement.relation_extensions["delegate_permission/common.handle_all_urls"].dynamic_app_link_components
    ).toEqual([...webOnly, { "/": "*" }]);
  });

  const SEEN = 5_000;
  const idle = { available: false, checked: true, answeredAt: SEEN + 1, inFlight: null };

  test("only a build that takes over-the-air updates asks about them", () => {
    expect(updateStatusArgs("ios", "2.12.40", true)).toEqual({ platform: "ios", version: "2.12.40", ota: true });
    expect(updateStatusArgs("android", "2.12.40", false)).toEqual({ platform: "android", version: "2.12.40" });
  });

  test("a phone on the newest store build restarts into the over-the-air version it was told about", () => {
    const answeredBefore = { ...idle, answeredAt: SEEN - 1 };
    expect(updateRouteFor("2.12.40", answeredBefore, SEEN)).toBe("wait");
    expect(updateRouteFor("2.12.40", { ...answeredBefore, inFlight: "check" }, SEEN)).toBe("wait");
    expect(updateRouteFor("2.12.40", { ...idle, available: true, version: "2.12.40" }, SEEN)).toBe("restart");
    expect(updateRouteFor("2.12.40", { ...idle, available: true, version: "2.12.30" }, SEEN)).toBe("store");
  });

  test("an over-the-air update is a restart; only a new build sends you to the store", () => {
    // An update for this build that reaches the target: restart, never the store.
    expect(updateRouteFor("2.12.17", { ...idle, available: true, version: "2.12.17" }, SEEN)).toBe("restart");
    expect(updateRouteFor("2.12.17", { ...idle, available: true, version: "2.13.0" }, SEEN)).toBe("restart");
    expect(updateRouteFor(null, { ...idle, available: true, version: "garbage" }, SEEN)).toBe("restart");
    // Still asking the update server: don't send anyone to the store yet.
    expect(updateRouteFor("2.12.17", { ...idle, checked: false, answeredAt: null }, SEEN)).toBe("wait");
    expect(
      updateRouteFor("2.12.17", { ...idle, available: true, version: "2.12.16", checked: false, answeredAt: null }, SEEN)
    ).toBe("wait");
    // Nothing over the air for this build, or nothing new enough: the store.
    expect(updateRouteFor("2.12.17", idle, SEEN)).toBe("store");
    expect(updateRouteFor("2.13.0", { ...idle, available: true, version: "2.12.17" }, SEEN)).toBe("store");
    expect(updateRouteFor("2.12.17", null, null)).toBe("store");
  });

  test("waits while a retry is running after the first check failed", () => {
    const failed = { available: false, checked: true, answeredAt: null, inFlight: null };
    expect(updateRouteFor("2.12.17", failed, SEEN)).toBe("store");
    expect(updateRouteFor("2.12.17", { ...failed, inFlight: "check" }, SEEN)).toBe("wait");
    expect(updateRouteFor("2.12.17", { ...failed, inFlight: "check", available: true, version: "2.12.16" }, SEEN)).toBe(
      "wait"
    );
    expect(updateRouteFor("2.12.17", { ...failed, inFlight: "check", available: true, version: "2.12.17" }, SEEN)).toBe(
      "restart"
    );
  });

  test("a regular check after a fresh answer keeps that answer until the new one arrives", () => {
    const noUpdate = { ...idle, inFlight: "check" as const };
    expect(updateRouteFor("2.12.17", noUpdate, SEEN)).toBe("store");
    const tooOld = { ...noUpdate, available: true, version: "2.12.16" };
    expect(updateRouteFor("2.12.17", tooOld, SEEN)).toBe("store");
    expect(updateRouteFor("2.12.16", tooOld, SEEN)).toBe("restart");
  });

  test("waits while a download or the startup procedure is running", () => {
    const downloading = { ...idle, available: true, version: "2.12.16", inFlight: "download" as const };
    expect(updateRouteFor("2.12.17", downloading, SEEN)).toBe("wait");
    expect(updateRouteFor("2.12.17", { ...downloading, available: false, version: undefined }, SEEN)).toBe("wait");
    expect(updateRouteFor("2.12.17", { ...downloading, checked: false, answeredAt: null }, SEEN)).toBe("wait");
    expect(updateRouteFor("2.12.16", downloading, SEEN)).toBe("restart");
  });

  test("a target raised after the last answer waits for a fresh check", () => {
    const stale = { ...idle, answeredAt: SEEN - 1 };
    // Just published: the target moved past the phone's last answer.
    expect(updateRouteFor("2.12.18", stale, SEEN)).toBe("wait");
    expect(updateRouteFor("2.12.18", { ...stale, inFlight: "check" }, SEEN)).toBe("wait");
    // Not yet noted when the phone saw the target: wait too.
    expect(updateRouteFor("2.12.18", idle, null)).toBe("wait");
    // The fresh check finds the update: restart. Finds nothing: the store.
    expect(updateRouteFor("2.12.18", { ...idle, available: true, version: "2.12.18" }, SEEN)).toBe("restart");
    expect(updateRouteFor("2.12.18", idle, SEEN)).toBe("store");
    // The fresh check fails: the store, as for any failed check.
    expect(updateRouteFor("2.12.18", { ...stale, answeredAt: null }, SEEN)).toBe("store");
  });
});

describe("the store's live version", () => {
  test("the prompt aims at what the store has live, else the hand-set version", () => {
    expect(storeTargetFor({ recommended: "2.14.90", storeLive: "2.11.10" })).toBe("2.11.10");
    expect(storeTargetFor({ recommended: "2.9.0", storeLive: "2.14.90" })).toBe("2.14.90");
    expect(storeTargetFor({ recommended: "2.14.90" })).toBe("2.14.90");
    expect(storeTargetFor({})).toBeUndefined();
    expect(storeTargetFor(null)).toBeUndefined();
  });

  test("the store has something newer only when its live version is above this one, or isn't known", () => {
    expect(storeHasNewer("2.11.10", "2.11.10")).toBe(false);
    expect(storeHasNewer("2.14.94", "2.11.10")).toBe(false);
    expect(storeHasNewer("2.11.10", "2.14.90")).toBe(true);
    expect(storeHasNewer("2.11.10", null)).toBe(true);
    expect(storeHasNewer("2.11.10", undefined)).toBe(true);
    expect(storeHasNewer(undefined, "2.11.10")).toBe(true);
    expect(storeHasNewer("dev", "2.11.10")).toBe(true);
  });

  test("reads the version out of an App Store lookup reply", () => {
    expect(appStoreLookupVersion({ resultCount: 1, results: [{ version: "2.11.10" }] })).toBe("2.11.10");
    expect(appStoreLookupVersion({ resultCount: 0, results: [] })).toBeNull();
    expect(appStoreLookupVersion({ results: [{ version: "2.11" }] })).toBeNull();
    expect(appStoreLookupVersion({ results: [{ version: 2 }] })).toBeNull();
    expect(appStoreLookupVersion({ results: "nope" })).toBeNull();
    expect(appStoreLookupVersion(null)).toBeNull();
  });
});

describe("the store build", () => {
  const ios = { platform: "ios", dev: false, channel: "production", iosBuildNumber: "64", runtimeVersion: "d1da5791" };
  const android = {
    platform: "android",
    dev: false,
    channel: "production",
    iosBuildNumber: null,
    runtimeVersion: "ff959e96ad34947a1d94fc4014d4d61227cb222b",
  };

  test("iOS reads the binary's build number; Android looks its runtime up", () => {
    expect(storeBuildFor(ios)).toBe(64);
    expect(storeBuildFor(android)).toBe(55);
    expect(storeBuildFor({ ...android, runtimeVersion: "ee1e99f527486634ce7ba97de9ccd9877f5f23bf" })).toBe(59);
    expect(storeBuildFor({ ...android, runtimeVersion: "cb4a45a5f2f968fb95bb3d779a1cb1067fc434dc" })).toBe(60);
  });

  test("builds 58 and 59 share a runtime, which counts as 59 so a phone is never taken for older than it is", () => {
    expect(ANDROID_BUILDS_BY_RUNTIME.ee1e99f527486634ce7ba97de9ccd9877f5f23bf).toBe(59);
    expect(newestKnownAndroidBuild()).toBe(60);
  });

  test("unknown when it can't tell, and never for web, dev, staging or preview builds", () => {
    expect(storeBuildFor({ ...ios, iosBuildNumber: null })).toBeUndefined();
    expect(storeBuildFor({ ...ios, iosBuildNumber: "64.1" })).toBeUndefined();
    expect(storeBuildFor({ ...ios, iosBuildNumber: "0" })).toBeUndefined();
    expect(storeBuildFor({ ...android, runtimeVersion: "a-newer-build" })).toBeUndefined();
    expect(storeBuildFor({ ...android, runtimeVersion: null })).toBeUndefined();
    expect(storeBuildFor({ ...ios, platform: "web" })).toBeUndefined();
    expect(storeBuildFor({ ...ios, dev: true })).toBeUndefined();
    for (const channel of ["staging", "preview", "development", "", null, undefined]) {
      expect(storeBuildFor({ ...ios, channel })).toBeUndefined();
      expect(storeBuildFor({ ...android, channel })).toBeUndefined();
    }
  });

  test("the staging app has no store to send anyone to, so it never asks", () => {
    const staging = appLinkForScheme(APP_LINKS.staging.scheme);
    expect([staging.iosStore, staging.androidStore]).toEqual([null, null]);
  });

  test("the build goes with the update check only when the app knows it", () => {
    expect(updateStatusArgs("ios", "2.14.106", true, 64)).toEqual({
      platform: "ios",
      version: "2.14.106",
      ota: true,
      build: 64,
    });
    expect(updateStatusArgs("ios", "2.14.106", true, undefined)).not.toHaveProperty("build");
  });
});

describe("the minimum store build", () => {
  const policy = { minimumBuild: 65, minimumBuildVersion: "2.14.90", storeLive: "2.14.90" };

  test("iOS waits for the App Store to have that build's version live", () => {
    expect(minimumBuildInForce("ios", { ...policy, storeLive: undefined })).toBe(false);
    expect(minimumBuildInForce("ios", { ...policy, storeLive: "2.11.10" })).toBe(false);
    expect(minimumBuildInForce("ios", policy)).toBe(true);
    expect(minimumBuildInForce("ios", { ...policy, storeLive: "2.15.0" })).toBe(true);
    expect(minimumBuildInForce("ios", { ...policy, minimumBuildVersion: undefined })).toBe(false);
  });

  test("Android has no lookup, so it counts from when it's set", () => {
    expect(minimumBuildInForce("android", { minimumBuild: 59 })).toBe(true);
    expect(minimumBuildInForce("android", {})).toBe(false);
    expect(minimumBuildInForce("android", null)).toBe(false);
  });

  test("only a known build below the minimum is blocked", () => {
    expect(belowMinimumBuild("ios", 64, policy)).toBe(true);
    expect(belowMinimumBuild("ios", 65, policy)).toBe(false);
    expect(belowMinimumBuild("ios", 66, policy)).toBe(false);
    expect(belowMinimumBuild("ios", undefined, policy)).toBe(false);
    expect(belowMinimumBuild("ios", 0, policy)).toBe(false);
    expect(belowMinimumBuild("ios", 64, null)).toBe(false);
    expect(belowMinimumBuild("android", 55, { minimumBuild: 59 })).toBe(true);
    expect(belowMinimumBuild("android", 59, { minimumBuild: 59 })).toBe(false);
  });
});

import { describe, expect, test } from "vitest";
import {
  gateMatrix,
  legacyTargets,
  nativeDiff,
  nativeInventory,
  parseRuntimeList,
  planMarkdown,
  publishPlan,
  smokeMatrix,
  testChannel,
  unguardedImports,
  wrongRuntime,
} from "./easLegacyUpdate.mjs";

const OLD_IOS = "97d51fa1726cbffc1241f67839f8c9319e9b5117";
const OLD_ANDROID = "d99ab8f9d602e086142ac3a6d852cdd7fb3585e0";
const OLD_STAGING_IOS = "2385bd58171d7c20b2197160dea4753cd7f7c3a7";
const CURRENT_IOS = "d1da5791a67cef4d58e462cffe8ce268bbbe7bc3";
const COMMIT = "16fbeff802abb69ff46b2cfcc01fc77bc4754a89";

const build = (platform, buildProfile, runtime, gitCommitHash = COMMIT) => ({
  platform,
  buildProfile,
  runtime: { version: runtime },
  gitCommitHash,
  appVersion: "2.10.25",
  appBuildVersion: "63",
});

describe("parseRuntimeList", () => {
  test("an empty or unset variable names no runtime, so nothing extra is published", () => {
    expect(parseRuntimeList("")).toEqual([]);
    expect(parseRuntimeList(undefined)).toEqual([]);
    expect(parseRuntimeList(" , \n")).toEqual([]);
  });

  test("takes commas or spaces and drops repeats", () => {
    expect(parseRuntimeList(`${OLD_IOS}, ${OLD_ANDROID}\n${OLD_IOS}`)).toEqual([OLD_IOS, OLD_ANDROID]);
  });

  test("refuses something that isn't a runtime version", () => {
    expect(() => parseRuntimeList("abc;rm -rf")).toThrow(/isn't a runtime version/);
  });
});

describe("testChannel", () => {
  test("never production or staging", () => {
    expect(() => testChannel("production")).toThrow(/can't publish to the production/);
    expect(() => testChannel("staging")).toThrow(/can't publish to the staging/);
  });

  test("a channel no build listens to, or none", () => {
    expect(testChannel("legacy-test")).toBe("legacy-test");
    expect(testChannel("")).toBeNull();
    expect(() => testChannel("Legacy Test")).toThrow(/isn't a channel name/);
  });
});

describe("legacyTargets", () => {
  const builds = {
    [OLD_IOS]: build("IOS", "production", OLD_IOS),
    [OLD_ANDROID]: build("ANDROID", "staging", OLD_ANDROID),
    [CURRENT_IOS]: build("IOS", "production", CURRENT_IOS),
  };

  test("each runtime gets its build's platform, channel and commit", () => {
    const [ios, android] = legacyTargets({ runtimes: [OLD_IOS, OLD_ANDROID], builds });
    expect(ios).toMatchObject({ runtime: OLD_IOS, platform: "ios", profile: "production", channel: "production", commit: COMMIT, buildLabel: "2.10.25 (build 63)" });
    expect(android).toMatchObject({ runtime: OLD_ANDROID, platform: "android", profile: "staging", channel: "staging" });
  });

  test("skips a runtime no build has, and main's own runtime", () => {
    const targets = legacyTargets({
      runtimes: ["0000000", CURRENT_IOS],
      builds,
      current: { "ios:production": CURRENT_IOS },
    });
    expect(targets.map((target) => target.skip)).toEqual(["no-build", "current"]);
    expect(publishPlan(targets)).toEqual([]);
  });

  test("skips a build of another profile or without a commit", () => {
    const targets = legacyTargets({
      runtimes: ["a1", "b2"],
      builds: { a1: build("IOS", "development", "a1"), b2: build("IOS", "production", "b2", null) },
    });
    expect(targets.map((target) => target.skip)).toEqual(["profile", "no-commit"]);
  });
});

describe("publishPlan", () => {
  const targets = legacyTargets({
    runtimes: [OLD_IOS, OLD_STAGING_IOS, OLD_ANDROID],
    builds: {
      [OLD_IOS]: build("IOS", "production", OLD_IOS),
      [OLD_STAGING_IOS]: build("IOS", "staging", OLD_STAGING_IOS, "285e07c0"),
      [OLD_ANDROID]: build("ANDROID", "staging", OLD_ANDROID),
    },
  });

  test("publishes each runtime on its platform and channel, with the override app.config.js reads", () => {
    const [prod, staging, android] = publishPlan(targets);
    expect(prod.args).toEqual(["update", "--channel", "production", "--environment", "production", "--platform", "ios", "--auto", "--non-interactive", "--json"]);
    expect(prod.env).toEqual({
      EXPO_PUBLIC_CONVEX_URL: "https://giant-bloodhound-191.ap-southeast-2.convex.cloud",
      EAS_UPDATE_IOS_RUNTIME_VERSION: OLD_IOS,
    });
    expect(staging.env).toMatchObject({ APP_VARIANT: "staging", EAS_UPDATE_IOS_RUNTIME_VERSION: OLD_STAGING_IOS });
    expect(staging.args).toContain("preview");
    expect(android.env).toMatchObject({ EAS_UPDATE_ANDROID_RUNTIME_VERSION: OLD_ANDROID });
    expect(android.args).toContain("android");
  });

  test("a test run sends every publish to the test channel instead", () => {
    const steps = publishPlan(targets, { channel: "legacy-test" });
    expect(steps.map((step) => step.channel)).toEqual(["legacy-test", "legacy-test", "legacy-test"]);
    expect(steps.every((step) => step.args[2] === "legacy-test")).toBe(true);
  });

  test("the gate checks each platform and commit once, and smoke runs the iOS ones", () => {
    expect(gateMatrix(targets)).toEqual([
      { platform: "ios", commit: COMMIT, profile: "production" },
      { platform: "ios", commit: "285e07c0", profile: "staging" },
      { platform: "android", commit: COMMIT, profile: "staging" },
    ]);
    expect(smokeMatrix(targets).map((entry) => entry.commit)).toEqual([COMMIT, "285e07c0"]);
  });

  test("staging is checked as its own app even when built from production's commit", () => {
    const same = legacyTargets({
      runtimes: [OLD_IOS, OLD_STAGING_IOS],
      builds: { [OLD_IOS]: build("IOS", "production", OLD_IOS), [OLD_STAGING_IOS]: build("IOS", "staging", OLD_STAGING_IOS) },
    });
    expect(smokeMatrix(same).map((entry) => entry.profile)).toEqual(["production", "staging"]);
  });

  test("catches an update published for the wrong runtime", () => {
    const [prod] = publishPlan(targets);
    expect(wrongRuntime(prod, [{ platform: "ios", runtimeVersion: CURRENT_IOS }])).toHaveLength(1);
    expect(wrongRuntime(prod, [{ platform: "ios", runtimeVersion: OLD_IOS }])).toEqual([]);
  });
});

describe("planMarkdown", () => {
  test("says nothing extra is published while the variable is empty", () => {
    expect(planMarkdown({ targets: [] })).toMatch(/LEGACY_RUNTIME_VERSIONS` is empty/);
  });

  test("lists each runtime and whether it was published", () => {
    const targets = legacyTargets({
      runtimes: [OLD_IOS, "0000000"],
      builds: { [OLD_IOS]: build("IOS", "production", OLD_IOS) },
    });
    expect(planMarkdown({ targets, gate: false })).toMatchSnapshot();
    expect(planMarkdown({ targets, channel: "legacy-test", gate: true })).toMatch(/Test run: publishing to the `legacy-test` channel only/);
  });
});

const fingerprint = (expoModules, rnModules) => ({
  sources: [
    { type: "contents", id: "expoAutolinkingConfig:ios", contents: JSON.stringify({ modules: expoModules }) },
    { type: "contents", id: "rncoreAutolinkingConfig:ios", contents: JSON.stringify(rnModules) },
    { type: "file", filePath: ".gitignore" },
  ],
});

describe("nativeInventory and nativeDiff", () => {
  const before = fingerprint(
    [{ packageName: "expo-haptics", packageVersion: "58.0.7", modules: [{ name: null }], swiftModuleNames: ["ExpoHaptics"] }],
    [{ name: "expo", platforms: { ios: { version: "58.0.21" } } }]
  );
  const after = fingerprint(
    [
      { packageName: "expo-haptics", packageVersion: "58.0.7", modules: [], swiftModuleNames: ["ExpoHaptics"] },
      { packageName: "expo-screen-orientation", packageVersion: "58.0.3", modules: [{ name: "ExpoScreenOrientation" }], swiftModuleNames: [] },
      { packageName: "game-edges", packageVersion: "0.0.0", modules: [{ name: "GameEdges" }] },
    ],
    [
      { name: "expo", platforms: { ios: { version: "58.0.23" } } },
      { name: "@shopify/react-native-skia", platforms: { ios: { version: "2.3.0" } } },
    ]
  );

  test("lists what the new build links that the old one doesn't, and moved versions", () => {
    const { added, changed } = nativeDiff(nativeInventory(before), nativeInventory(after));
    expect(added.map((pkg) => pkg.name)).toEqual(["expo-screen-orientation", "game-edges", "@shopify/react-native-skia"]);
    expect(added[0].modules).toEqual(["ExpoScreenOrientation"]);
    expect(changed).toEqual([{ name: "expo", from: "58.0.21", to: "58.0.23" }]);
  });

  test("the same build has nothing new", () => {
    expect(nativeDiff(nativeInventory(after), nativeInventory(after))).toEqual({ added: [], changed: [] });
  });
});

describe("unguardedImports", () => {
  const added = [
    { name: "expo-screen-orientation", modules: ["ExpoScreenOrientation"] },
    { name: "game-edges", modules: ["GameEdges"] },
    { name: "@shopify/react-native-skia", modules: [] },
  ];
  const file = (text) => [{ path: "src/a.ts", text }];

  test("the guard, type imports and other packages pass", () => {
    const text = [
      'import { requireOptionalNativeModule } from "expo";',
      'import type { Orientation } from "expo-screen-orientation";',
      'const orientation = requireOptionalNativeModule<O>("ExpoScreenOrientation");',
      'import { q } from "expo-screen-orientation-extra";',
      '// import x from "expo-screen-orientation";',
    ].join("\n");
    expect(unguardedImports(file(text), added)).toEqual([]);
  });

  test("a static import, a require and an enforcing lookup fail with the file and line", () => {
    const text = [
      'import * as ScreenOrientation from "expo-screen-orientation";',
      "import {",
      "  Canvas,",
      '} from "@shopify/react-native-skia";',
      'const edges = requireNativeModule<E>("GameEdges");',
      'const skia = require("@shopify/react-native-skia/lib/module/web");',
      'export { lock } from "../../modules/game-edges";',
      'import "expo-screen-orientation";',
    ].join("\n");
    expect(unguardedImports(file(text), added).map((finding) => finding.line)).toEqual([1, 2, 5, 6, 7, 8]);
  });

  test("a call split over lines is still caught", () => {
    const text = [
      "const edges = requireNativeModule<E>(",
      '  "GameEdges"',
      ");",
      "const skia = require(",
      '  "@shopify/react-native-skia"',
      ");",
      "const later = await import(",
      '  "expo-screen-orientation"',
      ");",
      "const fine = requireOptionalNativeModule(",
      '  "GameEdges"',
      ");",
    ].join("\n");
    expect(unguardedImports(file(text), added).map((finding) => finding.line)).toEqual([1, 4, 7]);
  });

  test("a line said to be guarded another way passes", () => {
    const text = ['// native-guarded: only required once requireOptionalNativeModule("JsiSkApi") is set', 'const skia = require("@shopify/react-native-skia");'].join("\n");
    expect(unguardedImports(file(text), added)).toEqual([]);
  });

  test("nothing new, nothing to check", () => {
    expect(unguardedImports(file('import x from "expo-screen-orientation";'), [])).toEqual([]);
  });
});

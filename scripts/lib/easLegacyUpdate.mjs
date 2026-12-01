// Over-the-air updates for phones still on an older store build
// (.github/workflows/eas-update-legacy.yml, scripts/eas-update-legacy.mjs).
//
// The repository variable LEGACY_RUNTIME_VERSIONS names the older builds'
// runtime versions. Each one is looked up among the finished EAS builds,
// which says its platform, its build profile (so its channel) and the commit
// it was built from. The same bundle EAS Update just published for main's own
// runtime is then published for each of them, once the compatibility gate
// (the native import check and the smoke run on the old build) has passed.

import { buildFingerprint, platformName } from "./easFingerprintGate.mjs";

const RUNTIME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

/** The variable's runtimes: comma or space separated, duplicates dropped. Empty means none. */
export const parseRuntimeList = (value) => {
  const runtimes = [];
  for (const token of String(value ?? "").split(/[\s,]+/)) {
    if (!token) continue;
    if (!RUNTIME.test(token)) throw new Error(`"${token}" isn't a runtime version (LEGACY_RUNTIME_VERSIONS).`);
    if (!runtimes.includes(token)) runtimes.push(token);
  }
  return runtimes;
};

// The settings EAS Update publishes each channel with (eas-update.yml).
export const PROFILES = {
  production: {
    channel: "production",
    environment: "production",
    convexUrl: "https://giant-bloodhound-191.ap-southeast-2.convex.cloud",
    appVariant: null,
  },
  staging: {
    channel: "staging",
    environment: "preview",
    convexUrl: "https://successful-lynx-56.ap-southeast-2.convex.cloud",
    appVariant: "staging",
  },
};

const REAL_CHANNELS = new Set(Object.values(PROFILES).map((profile) => profile.channel));

/** A test run's channel: one no installed build listens to. */
export const testChannel = (value) => {
  const channel = String(value ?? "").trim();
  if (!channel) return null;
  if (REAL_CHANNELS.has(channel)) throw new Error(`A test run can't publish to the ${channel} channel; name a channel no build listens to.`);
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(channel)) throw new Error(`"${channel}" isn't a channel name (lowercase letters, digits and dashes).`);
  return channel;
};

const label = (build) => `${build.appVersion ?? "?"} (build ${build.appBuildVersion ?? "?"})`;

/**
 * Each runtime's build: its platform, profile, channel and commit.
 * `builds` maps a runtime to the newest finished build EAS has with it (or
 * null); `current` maps `${platform}:${profile}` to main's own runtime there,
 * which EAS Update already publishes for.
 */
export const legacyTargets = ({ runtimes, builds, current = {} }) =>
  runtimes.map((runtime) => {
    const build = builds[runtime];
    if (!build) return { runtime, skip: "no-build" };
    const platform = String(build.platform ?? "").toLowerCase();
    const profile = build.buildProfile;
    const settings = PROFILES[profile];
    const base = { runtime, platform, profile, commit: build.gitCommitHash ?? null, buildLabel: label(build) };
    if (platform !== "ios" && platform !== "android") return { ...base, skip: "platform" };
    if (!settings) return { ...base, skip: "profile" };
    if (buildFingerprint(build) !== runtime) return { ...base, skip: "no-build" };
    if (current[`${platform}:${profile}`] === runtime) return { ...base, skip: "current" };
    if (!base.commit) return { ...base, skip: "no-commit" };
    return { ...base, channel: settings.channel };
  });

const SKIPS = {
  "no-build": "no finished EAS build has this runtime version, so no phone runs it",
  platform: "its build isn't for iOS or Android",
  profile: "its build profile isn't production or staging",
  current: "it is main's own runtime, which EAS Update already publishes for",
  "no-commit": "EAS didn't record the commit its build was made from",
};

export const skipReason = (target) => SKIPS[target.skip] ?? target.skip;

const publishable = (targets) => targets.filter((target) => !target.skip);

/**
 * The old builds the gate checks and smoke runs: one per platform, profile
 * and commit. Staging is its own app (APP_VARIANT: bundle id, scheme, config
 * plugins), so it is never covered by production's run of the same commit.
 */
export const gateMatrix = (targets) => {
  const seen = new Map();
  for (const target of publishable(targets)) {
    const key = `${target.platform}:${target.profile}:${target.commit}`;
    if (!seen.has(key)) seen.set(key, { platform: target.platform, commit: target.commit, profile: target.profile });
  }
  return [...seen.values()];
};

/** The iOS commits to smoke run the new bundle on. */
export const smokeMatrix = (targets) => gateMatrix(targets).filter((entry) => entry.platform === "ios");

/**
 * The `eas update` runs: one per target, with its channel's settings, the
 * runtime override app.config.js reads, and the test channel (when given) in
 * place of the real one.
 */
export const publishPlan = (targets, { channel: override = null } = {}) =>
  publishable(targets).map((target) => {
    const settings = PROFILES[target.profile];
    const channel = override ?? settings.channel;
    const env = {
      EXPO_PUBLIC_CONVEX_URL: settings.convexUrl,
      [`EAS_UPDATE_${target.platform.toUpperCase()}_RUNTIME_VERSION`]: target.runtime,
      ...(settings.appVariant ? { APP_VARIANT: settings.appVariant } : {}),
    };
    return {
      ...target,
      channel,
      environment: settings.environment,
      env,
      args: [
        "update",
        "--channel",
        channel,
        "--environment",
        settings.environment,
        "--platform",
        target.platform,
        "--auto",
        "--non-interactive",
        "--json",
      ],
    };
  });

/**
 * Whether a published update is for the runtime it was meant for: a typo in
 * app.config.js's override would publish for main's runtime instead.
 */
export const wrongRuntime = (step, updates) =>
  updates.filter((update) => update.platform === step.platform && update.runtimeVersion !== step.runtime);

const short = (hash) => (hash ? `\`${hash.slice(0, 7)}\`` : "none");

export const planMarkdown = ({ targets, channel = null, gate = null }) => {
  if (targets.length === 0) {
    return "### Older builds\n\n`LEGACY_RUNTIME_VERSIONS` is empty, so only main's own runtime is published (by EAS Update).";
  }
  const lines = [
    "### Older builds",
    "",
    channel ? `Test run: publishing to the \`${channel}\` channel only, never production or staging.` : "",
    "",
    "| Runtime | Build | Channel | Published |",
    "| --- | --- | --- | --- |",
    ...targets.map((target) => {
      const build = target.platform ? `${platformName(target.platform)} ${target.profile ?? "?"} ${target.buildLabel ?? ""}`.trim() : "none";
      const where = target.skip ? "" : channel ?? target.channel;
      const result = target.skip ? `No: ${skipReason(target)}` : gate === false ? "No: the compatibility check failed" : gate === true ? "Yes" : "After the compatibility check";
      return `| ${short(target.runtime)} | ${build} | ${where ? `\`${where}\`` : ""} | ${result} |`;
    }),
  ];
  return lines.filter((line, index) => line !== "" || lines[index - 1] !== "").join("\n");
};

// ---- Native inventory: what a build's native code has -------------------

/**
 * The native packages a fingerprint (`npx expo-updates fingerprint:generate`)
 * says the build links, with their versions and the native module names they
 * register (what `requireOptionalNativeModule` asks for).
 */
export const nativeInventory = (fingerprint) => {
  const packages = new Map();
  const add = (name, version, modules = []) => {
    const entry = packages.get(name) ?? { version: null, modules: [] };
    entry.version = entry.version ?? version ?? null;
    for (const module of modules) if (module && !entry.modules.includes(module)) entry.modules.push(module);
    packages.set(name, entry);
  };
  for (const source of fingerprint?.sources ?? []) {
    if (source.type !== "contents" || typeof source.contents !== "string") continue;
    if (/^expoAutolinkingConfig:/.test(source.id)) {
      const config = JSON.parse(source.contents);
      for (const module of config.modules ?? []) {
        add(
          module.packageName,
          module.packageVersion,
          (module.modules ?? []).map((entry) => entry.name).concat(module.swiftModuleNames ?? [])
        );
      }
    } else if (/^rncoreAutolinkingConfig:/.test(source.id)) {
      const config = JSON.parse(source.contents);
      for (const entry of Array.isArray(config) ? config : Object.values(config)) {
        const platform = entry?.platforms && Object.values(entry.platforms).find(Boolean);
        if (entry?.name) add(entry.name, platform?.version ?? null);
      }
    }
  }
  return packages;
};

/** Packages the new build links that the old one doesn't, and ones whose version moved. */
export const nativeDiff = (oldInventory, newInventory) => {
  const added = [];
  const changed = [];
  for (const [name, entry] of newInventory) {
    const before = oldInventory.get(name);
    if (!before) added.push({ name, ...entry });
    else if (before.version !== entry.version) changed.push({ name, from: before.version, to: entry.version });
  }
  return { added, changed };
};

// ---- The import check ----------------------------------------------------

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const GUARD_NOTE = /native-guarded:\s*\S/;

/**
 * Lines that load a native package the old build doesn't have, in a way that
 * throws there: a static import (not `import type`), a require or import()
 * of it, or `requireNativeModule` / `TurboModuleRegistry.getEnforcing` of one
 * of its module names. `requireOptionalNativeModule` is the guard: it returns
 * null on a build without the module. A line that is guarded some other way
 * says so with a `native-guarded: <reason>` comment.
 */
export const unguardedImports = (files, added) => {
  if (added.length === 0) return [];
  const names = added.map((pkg) => escape(pkg.name)).join("|");
  const local = added.map((pkg) => escape(pkg.name.split("/").pop())).join("|");
  // "pkg", "pkg/sub", or a path into the repo's own modules/<name>.
  const target = `["'](?:(?:${names})(?:/[^"'\\n]*)?|[^"'\\n]*/modules/(?:${local})(?:/[^"'\\n]*)?)["']`;
  const modules = added.flatMap((pkg) => pkg.modules).filter(Boolean);
  const patterns = [
    // import x from "pkg" / export { x } from "pkg", over any number of lines
    new RegExp(`^[ \\t]*(?:import|export)\\b(?![ \\t]+type\\b)[^;"']*?\\bfrom[ \\t]*${target}`, "gm"),
    // import "pkg"
    new RegExp(`^[ \\t]*import[ \\t]*${target}`, "gm"),
    // require("pkg") / import("pkg"), the argument on the same line or the next
    new RegExp(`\\b(?:require|import)\\s*\\(\\s*${target}`, "g"),
  ];
  if (modules.length > 0) {
    patterns.push(
      new RegExp(
        `\\b(?:requireNativeModule|requireNativeView|requireNativeComponent|getEnforcing)\\s*(?:<[^>()]*>)?\\(\\s*["'](?:${modules.map(escape).join("|")})["']`,
        "g"
      )
    );
  }
  const findings = [];
  for (const { path, text } of files) {
    const lines = text.split("\n");
    const lineOf = (index) => text.slice(0, index).split("\n").length;
    const seen = new Set();
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) {
        const first = lineOf(match.index + (match[0].length - match[0].trimStart().length));
        const last = lineOf(match.index + match[0].length);
        const statement = lines.slice(first - 1, last).join("\n");
        const comment = lines[first - 2] ?? "";
        if (GUARD_NOTE.test(statement) || GUARD_NOTE.test(comment)) continue;
        if (/^\s*(?:\/\/|\*)/.test(lines[first - 1])) continue;
        if (seen.has(first)) continue;
        seen.add(first);
        findings.push({ path, line: first, text: lines[first - 1].trim() });
      }
    }
  }
  return findings.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line);
};

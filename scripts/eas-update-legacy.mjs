#!/usr/bin/env node
// Over-the-air updates for phones still on an older store build
// (.github/workflows/eas-update-legacy.yml; README, "Publishing to the older
// build as well").
//
//   plan                 look up LEGACY_RUNTIME_VERSIONS' builds, write the
//                        targets and the gate's matrices to GITHUB_OUTPUT
//   check-imports DIR    fail on an unguarded import of a native package
//                        the build checked out at DIR doesn't have
//   publish              publish this commit for each target, then report
//
// Environment: LEGACY_RUNTIME_VERSIONS, TEST_CHANNEL (a channel no build
// listens to, for a test run), TARGETS (plan's output, for publish),
// GATE_RESULT (success when the compatibility gate passed), PLATFORM and
// PROFILE (check-imports). --dry-run prints what it would publish.
import { execFileSync } from "node:child_process";
import { appendFileSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { platformName } from "./lib/easFingerprintGate.mjs";
import {
  gateMatrix,
  legacyTargets,
  nativeDiff,
  nativeInventory,
  parseRuntimeList,
  planMarkdown,
  PROFILES,
  publishPlan,
  skipReason,
  smokeMatrix,
  testChannel,
  unguardedImports,
  wrongRuntime,
} from "./lib/easLegacyUpdate.mjs";
import { publishedUpdates } from "./lib/easUpdateReport.mjs";

const dryRun = process.argv.includes("--dry-run");
const [command, ...rest] = process.argv.slice(2).filter((arg) => arg !== "--dry-run");

const eas = (args, env = {}) =>
  JSON.parse(
    execFileSync(process.env.EAS_BIN || "eas", [...args, "--json"], {
      encoding: "utf8",
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "inherit"],
      maxBuffer: 64 * 1024 * 1024,
    })
  );

const summary = (text) => {
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
};

const output = (name, value) => {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  else console.log(`${name}=${value}`);
};

const fingerprint = (dir, platform, profile) =>
  JSON.parse(
    execFileSync("npx", ["expo-updates", "fingerprint:generate", "--platform", platform], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, ...(PROFILES[profile]?.appVariant ? { APP_VARIANT: PROFILES[profile].appVariant } : {}) },
      stdio: ["ignore", "pipe", "inherit"],
      maxBuffer: 64 * 1024 * 1024,
    })
  );

const plan = () => {
  const runtimes = parseRuntimeList(process.env.LEGACY_RUNTIME_VERSIONS);
  const channel = testChannel(process.env.TEST_CHANNEL);
  const builds = {};
  for (const runtime of runtimes) {
    const [build] = eas(["build:list", "--runtime-version", runtime, "--status", "finished", "--limit", "1", "--non-interactive"]);
    builds[runtime] = build ?? null;
  }
  // main's own runtimes, which EAS Update already publishes for.
  const current = {};
  for (const build of Object.values(builds).filter(Boolean)) {
    const platform = String(build.platform).toLowerCase();
    const key = `${platform}:${build.buildProfile}`;
    if (!(key in current) && PROFILES[build.buildProfile]) current[key] = fingerprint(".", platform, build.buildProfile).hash;
  }
  const targets = legacyTargets({ runtimes, builds, current });
  for (const target of targets.filter((entry) => entry.skip)) {
    console.log(`::warning title=Older build skipped::${target.runtime}: ${skipReason(target)}.`);
  }
  const gate = gateMatrix(targets);
  output("targets", JSON.stringify(targets));
  output("gate", JSON.stringify(gate));
  output("smoke", JSON.stringify(smokeMatrix(targets)));
  output("any", gate.length > 0 ? "true" : "false");
  summary(planMarkdown({ targets, channel }));
};

const SOURCE_DIRS = ["src", "shared", "modules"];
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/;

const sourceFiles = (root) => {
  const files = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      if (name === "node_modules" || name.startsWith(".")) continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (SOURCE_FILE.test(name) && !/\.test\.[jt]sx?$/.test(name)) files.push(path);
    }
  };
  for (const dir of SOURCE_DIRS) walk(join(root, dir));
  return files.map((path) => ({ path: relative(root, path), text: readFileSync(path, "utf8") }));
};

const checkImports = () => {
  const oldDir = rest[0];
  const platform = process.env.PLATFORM;
  const profile = process.env.PROFILE || "production";
  if (!oldDir || !platform) throw new Error("Usage: PLATFORM=ios node scripts/eas-update-legacy.mjs check-imports <old checkout>");
  const before = nativeInventory(fingerprint(oldDir, platform, profile));
  const after = nativeInventory(fingerprint(".", platform, profile));
  const { added, changed } = nativeDiff(before, after);
  const findings = unguardedImports(sourceFiles("."), added);
  const lines = [`### Native code the older ${platformName(platform)} build doesn't have`, ""];
  lines.push(
    added.length === 0
      ? "No native package is new since that build."
      : `New since that build: ${added.map((pkg) => `\`${pkg.name}\`${pkg.modules.length ? ` (${pkg.modules.join(", ")})` : ""}`).join(", ")}.`
  );
  if (changed.length > 0) {
    lines.push(
      "",
      "Changed versions (the JavaScript runs against the old native version there; the smoke run covers these):",
      "",
      ...changed.map((pkg) => `- \`${pkg.name}\` ${pkg.from ?? "?"} on the old build, ${pkg.to ?? "?"} now`)
    );
  }
  lines.push("");
  if (findings.length === 0) {
    lines.push("Every use of a new native package goes through `requireOptionalNativeModule` (or says `native-guarded:`).");
  } else {
    lines.push(
      `**${findings.length} unguarded use${findings.length === 1 ? "" : "s"}**: on the old build these throw. Load the module with \`requireOptionalNativeModule\` and fall back when it's null.`,
      "",
      ...findings.map((finding) => `- \`${finding.path}:${finding.line}\` ${finding.text}`)
    );
    for (const finding of findings) {
      console.log(
        `::error file=${finding.path},line=${finding.line},title=Native module the older build doesn't have::${finding.text} loads a native package the older ${platformName(platform)} build doesn't link, so it throws there. Use requireOptionalNativeModule and fall back.`
      );
    }
    process.exitCode = 1;
  }
  summary(lines.join("\n"));
};

const publish = () => {
  const targets = JSON.parse(process.env.TARGETS || "[]");
  const channel = testChannel(process.env.TEST_CHANNEL);
  const steps = publishPlan(targets, { channel });
  if (steps.length === 0) {
    summary(planMarkdown({ targets, channel }));
    return;
  }
  if (process.env.GATE_RESULT !== "success") {
    console.log(
      `::warning title=Older builds not updated::The compatibility check didn't pass (${process.env.GATE_RESULT || "not run"}), so this commit isn't published for the older builds. EAS Update publishes main's own runtime as usual; phones on the older build stay on the last update that passed.`
    );
    summary(planMarkdown({ targets, channel, gate: false }));
    return;
  }
  summary(planMarkdown({ targets, channel, gate: true }));
  const temp = process.env.RUNNER_TEMP || ".";
  steps.forEach((step, index) => {
    console.log(`\n${platformName(step.platform)} ${step.profile} build ${step.buildLabel}: runtime ${step.runtime} to the ${step.channel} channel`);
    if (dryRun) {
      console.log(`  (dry run) ${Object.entries(step.env).map(([key, value]) => `${key}=${value}`).join(" ")} eas ${step.args.join(" ")}`);
      return;
    }
    const file = join(temp, `eas-update-legacy-${index}.json`);
    let outcome = "success";
    try {
      const updates = eas(step.args.filter((arg) => arg !== "--json"), step.env);
      writeFileSync(file, JSON.stringify(updates));
      const wrong = wrongRuntime(step, publishedUpdates(JSON.stringify(updates)));
      if (wrong.length > 0) {
        throw new Error(`EAS published runtime ${wrong[0].runtimeVersion}, not ${step.runtime}: app.config.js didn't apply the override.`);
      }
    } catch (error) {
      outcome = "failure";
      process.exitCode = 1;
      console.log(`::error title=Older build not updated::${platformName(step.platform)} ${step.runtime.slice(0, 7)}: ${error instanceof Error ? error.message : String(error)}`);
    }
    // The report (and the latest over-the-air version) is production's, as
    // for main's own runtime; a test run reports without raising or posting.
    if (step.profile !== "production") return;
    try {
      execFileSync("node", ["scripts/eas-update-report.mjs", ...(channel ? ["--dry-run"] : [])], {
        stdio: "inherit",
        env: {
          ...process.env,
          UPDATES_FILE: file,
          CHANNEL: step.channel,
          BUILD_PROFILE: step.profile,
          RUNTIME_VERSION: step.runtime,
          PUBLISH_OUTCOME: outcome,
        },
      });
    } catch {
      process.exitCode = 1;
    }
  });
};

const commands = { plan, "check-imports": checkImports, publish };

try {
  if (!commands[command]) throw new Error(`Usage: node scripts/eas-update-legacy.mjs ${Object.keys(commands).join("|")} [--dry-run]`);
  commands[command]();
} catch (error) {
  console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

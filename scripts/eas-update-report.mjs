#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { postToChat } from "./lib/chatCards.mjs";
import { platformName } from "./lib/easFingerprintGate.mjs";
import {
  chatMessage,
  checkUpdate,
  olderBuildsWaiting,
  publishedUpdates,
  raisedOutcome,
  recommendationFailed,
  recommendationPlan,
  stranded,
  summaryMarkdown,
} from "./lib/easUpdateReport.mjs";
import { parseRuntimeList } from "./lib/easLegacyUpdate.mjs";

const eas = (args) =>
  JSON.parse(
    execFileSync(process.env.EAS_BIN || "eas", [...args, "--json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
      maxBuffer: 64 * 1024 * 1024,
    })
  );

const git = (args) => {
  try {
    return execFileSync("git", args, { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
};

// For an update to an older build (RUNTIME_VERSION, scripts/eas-update-legacy.mjs),
// the build to reach is the newest one with that runtime, not the newest one.
const newestStoreBuild = (platform, profile, runtime) => {
  const [build] = eas([
    "build:list",
    "--platform",
    platform,
    "--build-profile",
    profile,
    ...(runtime ? ["--runtime-version", runtime] : []),
    "--status",
    "finished",
    "--limit",
    "1",
    "--non-interactive",
  ]);
  return build ?? null;
};

const raiseLatestOta = (platform, version) => {
  try {
    const output = execFileSync(
      "npx",
      ["convex", "run", "appInstalls:raiseLatestOta", JSON.stringify({ platform, version })],
      { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }
    );
    return raisedOutcome(platform, output);
  } catch (error) {
    return { platform, action: "failed", error: error instanceof Error ? error.message : String(error) };
  }
};

// A dry run plans the raise but doesn't change the production policy.
const dryRun = process.argv.includes("--dry-run");

// For main's own runtime: the platforms that still have an older store build
// of this profile in LEGACY_RUNTIME_VERSIONS. Its phones get this update only
// from the older-build publish, which raises the latest over-the-air version
// itself once it has gone out.
const waitingFor = (checks, profile) => {
  const runtimes = parseRuntimeList(process.env.LEGACY_RUNTIME_VERSIONS);
  if (runtimes.length === 0) return [];
  return olderBuildsWaiting({
    checks,
    runtimes,
    hasBuild: (platform, runtime) => newestStoreBuild(platform, profile, runtime) !== null,
  });
};

const recommend = (checks, version, waiting) =>
  recommendationPlan({
    checks,
    published: process.env.PUBLISH_OUTCOME === "success",
    deployKey: process.env.CONVEX_DEPLOY_KEY,
    waiting,
  }).map((step) => {
    if (step.action !== "raise") return step;
    return dryRun ? { platform: step.platform, action: "dry-run" } : raiseLatestOta(step.platform, version);
  });

const run = async () => {
  const updatesFile = process.env.UPDATES_FILE;
  const channel = process.env.CHANNEL || "production";
  const profile = process.env.BUILD_PROFILE || channel;
  const commit = process.env.DEPLOYED_SHA || git(["rev-parse", "HEAD"]);
  const expo = JSON.parse(readFileSync("app.json", "utf8")).expo;
  const project = { owner: expo.owner, slug: expo.slug };

  const updates = updatesFile && existsSync(updatesFile) ? publishedUpdates(readFileSync(updatesFile, "utf8")) : [];
  const olderBuild = process.env.RUNTIME_VERSION || null;
  const checks = updates.map((update) => checkUpdate(update, newestStoreBuild(update.platform, profile, olderBuild)));

  const waiting = olderBuild ? [] : waitingFor(checks, profile);
  const recommendations = recommend(checks, expo.version, waiting);

  const details = { version: expo.version, channel, commit, project, checks, recommendations, olderBuild };
  const summary = summaryMarkdown(details);
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);

  await postToChat({
    post: chatMessage({ ...details, commitUrl: process.env.COMMIT_URL ?? "", runUrl: process.env.RUN_URL ?? "" }),
    dryRun,
    what: "the EAS Update result",
  });

  const missing = stranded(checks);
  if (checks.length > 0 && missing.length > 0) {
    for (const check of missing) {
      console.log(
        `::error title=Over-the-air update stranded::${platformName(check.platform)} update runtime ${check.runtime.slice(0, 7)} doesn't match the newest ${profile} store build, ${
          check.buildLabel ?? "none"
        }, so no phone on that build gets it.`
      );
    }
    process.exitCode = 1;
  }

  for (const outcome of recommendationFailed(recommendations)) {
    console.log(
      `::error title=Latest over-the-air version not raised::${platformName(outcome.platform)} latest over-the-air version wasn't raised to ${expo.version}: ${outcome.error}`
    );
    process.exitCode = 1;
  }
};

run().catch((error) => {
  console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});

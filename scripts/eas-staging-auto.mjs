#!/usr/bin/env node
// The nightly staging build's decision (eas-staging-auto.yml). Reads the iOS
// entry of eas-fingerprint-check.mjs's `decisions` output (DECISIONS), checks
// for a staging iOS build already under way and counts this month's EAS
// builds, then writes `build`, `needed` and `outcome` to GITHUB_OUTPUT.
//
//   DECISIONS        the fingerprint step's `decisions` output (JSON)
//   DRY_RUN          "true": decide and report, never build
//   PRETEND_CHANGED  "true": treat iOS as changed (only with DRY_RUN)
//   IOS_BUILD_CAP    iOS builds a month (every profile) past which it stops
//   ON_MAIN          "false" when run from another branch: never builds
//   RESULT_FILE      where to write the decision for chat-notify.mjs
import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import {
  DEFAULT_IOS_BUILD_CAP,
  IN_FLIGHT_STATUSES,
  autoDecision,
  buildsThisMonth,
  inFlightBuilds,
  reachesMonthStart,
  summaryMarkdown,
} from "./lib/easStagingAuto.mjs";

const env = process.env;
const PAGE = 50;
const MAX_PAGES = 10;

const eas = (args) =>
  JSON.parse(
    execFileSync(env.EAS_BIN || "eas", [...args, "--json", "--non-interactive"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
      maxBuffer: 64 * 1024 * 1024,
    })
  );

const appendLine = (path, line) => {
  if (path) appendFileSync(path, `${line}\n`);
};

const countBuilds = (now) => {
  try {
    const builds = [];
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const batch = eas(["build:list", "--platform", "all", "--limit", String(PAGE), "--offset", String(page * PAGE)]);
      builds.push(...batch);
      if (batch.length < PAGE || reachesMonthStart(builds, now)) {
        return { ...buildsThisMonth(builds, now), complete: true };
      }
    }
    return { ...buildsThisMonth(builds, now), complete: false };
  } catch (error) {
    console.log(`::warning::Couldn't count this month's EAS builds: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
};

const run = () => {
  const decisions = JSON.parse(env.DECISIONS || "[]");
  const decision = decisions.find((entry) => entry.platform === "ios");
  const dryRun = env.DRY_RUN === "true";
  const pretendChanged = env.PRETEND_CHANGED === "true";
  if (pretendChanged && !dryRun) throw new Error("pretend_changed only works with dry_run ticked.");
  const cap = Number.parseInt(env.IOS_BUILD_CAP || "", 10) || DEFAULT_IOS_BUILD_CAP;
  const now = new Date();

  const count = countBuilds(now);
  if (!count) throw new Error("Not building without knowing this month's EAS build count.");
  const inFlight = inFlightBuilds(
    IN_FLIGHT_STATUSES.flatMap((status) =>
      eas(["build:list", "--platform", "ios", "--build-profile", "staging", "--status", status, "--limit", "1"])
    )
  );
  const result = autoDecision({ decision, inFlight, count, cap, dryRun, pretendChanged, onMain: env.ON_MAIN !== "false" });

  const summary = summaryMarkdown({ result, count, cap });
  console.log(summary);
  appendLine(env.GITHUB_STEP_SUMMARY, summary);
  console.log(`::notice title=Nightly staging build: ${result.outcome}::${result.message}`);
  appendLine(env.GITHUB_OUTPUT, `build=${result.build}`);
  appendLine(env.GITHUB_OUTPUT, `needed=${result.needed}`);
  appendLine(env.GITHUB_OUTPUT, `outcome=${result.outcome}`);
  if (env.RESULT_FILE) writeFileSync(env.RESULT_FILE, JSON.stringify({ ...result, count, cap, dryRun, pretendChanged }));
};

try {
  run();
} catch (error) {
  console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

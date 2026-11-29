#!/usr/bin/env node
// CI's "Verify web" check (.github/workflows/ci.yml, scripts/lib/verifyCi.mjs):
//
//   node scripts/verify-ci.mjs plan [--base <ref>]
//     Which verify shards the commit needs, as the jobs' matrix.
//   node scripts/verify-ci.mjs summary --dir <downloaded artifacts> --out <dir>
//     Merges each shard's report.json into one report and a job summary;
//     exits 1 unless every planned shard passed.
//
// Node built-ins only: both run without `npm ci`.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { changedAgainst, resolveDiffBase } from "./lib/diffFiles.mjs";
import { ciSummaryMarkdown, formatCiPlan, mergeReports, planCiVerify } from "./lib/verifyCi.mjs";

const [command, ...rest] = process.argv.slice(2);
const arg = (name, fallback) => {
  const index = rest.indexOf(`--${name}`);
  return index === -1 ? fallback : rest[index + 1];
};
const stepSummary = process.env.GITHUB_STEP_SUMMARY || null;
const say = (markdown) => {
  console.log(markdown);
  if (stepSummary) appendFileSync(stepSummary, `${markdown}\n`);
};

const plan = () => {
  const base = arg("base", "origin/main");
  const map = JSON.parse(readFileSync(new URL("./verify/feature-map.json", import.meta.url), "utf8"));
  const webChecks = readdirSync(new URL("./verify/checks/", import.meta.url))
    .filter((file) => file.endsWith(".web.mjs"))
    .map((file) => file.replace(/\.web\.mjs$/, ""));
  const diffBase = resolveDiffBase(base);
  if (!diffBase) throw new Error(`could not resolve the diff base (${base})`);
  const { files, bumped } = changedAgainst(diffBase, map);
  const result = planCiVerify({ changed: files, map, webChecks });
  say(formatCiPlan(result, { bumped, base: `${base} @ ${diffBase.slice(0, 7)}` }));
  const output = arg("github-output", process.env.GITHUB_OUTPUT || null);
  if (output) appendFileSync(output, `run=${result.run}\nshards=${JSON.stringify(result.shards)}\n`);
  return 0;
};

const summary = () => {
  const dir = arg("dir", "verify-shards");
  const out = arg("out", "verify-report");
  // Set by the job from the plan job's outputs and the shard jobs' result.
  const planResult = process.env.VERIFY_PLAN_RESULT ?? "success";
  if (planResult !== "success") {
    say(`# Verify web: failed\n\nThe plan job ended as \`${planResult}\`, so nothing ran.`);
    return 1;
  }
  if (process.env.VERIFY_RUN !== "true") {
    say("# Verify web: nothing to verify\n\nThe diff opens no screens and changes no check.");
    return 0;
  }
  const shards = JSON.parse(process.env.VERIFY_SHARDS ?? "[]");
  const reports = Object.fromEntries(
    shards.map(({ id }) => {
      const file = join(dir, `verify-web-${id}`, "report.json");
      return [id, existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null];
    }),
  );
  const report = mergeReports({ shards, reports, head: process.env.VERIFY_HEAD_SHA || null, runUrl: process.env.VERIFY_RUN_URL || null });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  const markdown = ciSummaryMarkdown(report);
  writeFileSync(join(out, "summary.md"), markdown);
  say(markdown);
  // A shard job that failed after writing a passing report (its upload, say) still fails the check.
  const jobs = process.env.VERIFY_SHARD_RESULT ?? "success";
  if (jobs !== "success") console.log(`The shard jobs ended as "${jobs}".`);
  return report.verdict === "pass" && jobs === "success" ? 0 : 1;
};

const commands = { plan, summary };
if (!commands[command]) {
  console.error("usage: node scripts/verify-ci.mjs plan [--base <ref>] | summary --dir <artifacts> --out <dir>");
  process.exit(2);
}
process.exit(commands[command]());

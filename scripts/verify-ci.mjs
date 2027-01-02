#!/usr/bin/env node
// CI's "Verify web" check (.github/workflows/ci.yml, scripts/lib/verifyCi.mjs):
//
//   node scripts/verify-ci.mjs plan [--base <ref>]
//     Which verify shards the commit needs, as the jobs' matrix.
//   node scripts/verify-ci.mjs summary --dir <downloaded artifacts> --out <dir>
//     Merges each shard's report.json into one report and a job summary;
//     exits 1 unless every planned shard passed.
//   node scripts/verify-ci.mjs sweep --dir <downloaded artifacts>
//     The Web sweep's verdict on a PR whose screen shards stood in for its
//     jobs: exits 1 unless each screen shard's after pass passed (only the
//     every-screen shards', when the plan has them).
//
// Node built-ins only: both run without `npm ci`.
import { appendFileSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { changedAgainst, planFiles, resolveDiffBase, seedGrowth } from "./lib/diffFiles.mjs";
import { ciSummaryMarkdown, formatCiPlan, mergeReports, planCiVerify, planEveryCheck, readShardReports, sweepVerdict } from "./lib/verifyCi.mjs";
import { passedOnSecondTry } from "./lib/verifyChecks.mjs";
import { planSweep, readFeatureMap } from "./lib/verifyPlan.mjs";

const [command, ...rest] = process.argv.slice(2);
const arg = (name, fallback) => {
  const index = rest.indexOf(`--${name}`);
  return index === -1 ? fallback : rest[index + 1];
};
const oneLine = (text) => String(text).replace(/\s+/g, " ").slice(0, 300);
const stepSummary = process.env.GITHUB_STEP_SUMMARY || null;
const say = (markdown) => {
  console.log(markdown);
  if (stepSummary) appendFileSync(stepSummary, `${markdown}\n`);
};

const writePlan = (result) => {
  const output = arg("github-output", process.env.GITHUB_OUTPUT || null);
  if (output) appendFileSync(output, `run=${result.run}\nshards=${JSON.stringify(result.shards)}\ncovers-sweep=${result.coversSweep}\n`);
  return 0;
};

const plan = async () => {
  const base = arg("base", "origin/main");
  const webChecks = readdirSync(new URL("./verify/checks/", import.meta.url))
    .filter((file) => file.endsWith(".web.mjs"))
    .map((file) => file.replace(/\.web\.mjs$/, ""));
  if (rest.includes("--every-check")) {
    const result = planEveryCheck({ map: readFeatureMap(), webChecks });
    say(formatCiPlan(result));
    return writePlan(result);
  }
  const diffBase = resolveDiffBase(base);
  if (!diffBase) throw new Error(`could not resolve the diff base (${base})`);
  const { files: diff, bumped, map } = changedAgainst(diffBase, readFeatureMap());
  const { files, note } = planFiles(diffBase, diff, map);
  // What the Web sweep would open for this diff (scripts/sweep-plan.mjs plans the same).
  const { seedOnlyAdds, why } = await seedGrowth(diffBase, files);
  if (why) console.log(`The seed counts as verify tooling: ${why}.`);
  const sweep = planSweep({ changed: files, map, seedOnlyAdds });
  const result = planCiVerify({ changed: files, map, webChecks, sweepRoutes: sweep.run ? sweep.routes : [], seedOnlyAdds });
  say(`${formatCiPlan(result, { bumped, base: `${base} @ ${diffBase.slice(0, 7)}` })}${note ? `\n\n${note}` : ""}`);
  return writePlan(result);
};

const sweepCommand = () => {
  const shards = JSON.parse(process.env.VERIFY_SHARDS ?? "[]");
  // The sweep job downloads only the screen shards' artifacts, so only they
  // are looked for: one alone is unpacked straight into the folder.
  const screens = shards.filter((shard) => shard.id.startsWith("screens-"));
  const verdict = sweepVerdict({ shards, reports: readShardReports(arg("dir", "verify-shards"), screens) });
  say(
    verdict.pass
      ? `# Web sweep: passed\n\nVerify web's ${verdict.screens} screen shard(s) opened this PR's screens as all four roles (scripts/sweep.mjs), so the sweep's own jobs didn't run.`
      : `# Web sweep: failed\n\nVerify web's screen shards stood in for the sweep's jobs, and their after pass didn't pass:\n\n${verdict.problems.map((line) => `- ${line}`).join("\n") || "- no screen shard ran"}`,
  );
  return verdict.pass ? 0 : 1;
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
  const reports = readShardReports(dir, shards);
  // GitHub's result for the shard jobs together: one that failed after
  // writing a passing report (its upload, say) still fails the check.
  const jobs = process.env.VERIFY_SHARD_RESULT ?? "success";
  const report = mergeReports({ shards, reports, jobs, head: process.env.VERIFY_HEAD_SHA || null, runUrl: process.env.VERIFY_RUN_URL || null });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  const markdown = ciSummaryMarkdown(report);
  writeFileSync(join(out, "summary.md"), markdown);
  say(markdown);
  for (const check of report.checks.filter(passedOnSecondTry)) console.log(`::warning title=Flaky check::${check.name} failed and then passed on a second try: ${oneLine(check.runs.find((run) => !run.ok).why)}`);
  return report.verdict === "pass" ? 0 : 1;
};

const commands = { plan, summary, sweep: sweepCommand };
if (!commands[command]) {
  console.error("usage: node scripts/verify-ci.mjs plan [--base <ref> | --every-check] | summary --dir <artifacts> --out <dir> | sweep --dir <artifacts>");
  process.exit(2);
}
process.exit(await commands[command]());

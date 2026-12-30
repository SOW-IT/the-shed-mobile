#!/usr/bin/env node
// The CI half of the review retro (.claude/skills/review-retro/SKILL.md):
// what the "Lint, Typecheck & Test" runs since a date cost, which checks
// failed on a commit that also passed them, how long reruns took, and which
// files conflict when `main` is merged into a pull request.
//
//   node scripts/ci-retro.mjs --days 7 --out "${TMPDIR:-/tmp}/ci-retro.md" --json "${TMPDIR:-/tmp}/ci-retro.json"
//
// Read-only: it lists runs, jobs and failed jobs' logs with `gh`, and fetches
// merged PRs' heads into refs/ci-retro/ to replay their merges of `main`
// (deleted again at the end). A week is about 800 run attempts and takes
// about 4 minutes.
import { execFile, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { attemptsOf, daysSince, failureOf, jobKind, minutesBetween, oncePerRun, renderCiReport } from "./lib/ciRetro.mjs";
import { retrying } from "./lib/reviewRetro.mjs";

const usage = "usage: node scripts/ci-retro.mjs [--since YYYY-MM-DD | --days N] [--out report.md] [--json data.json] [--no-merges]";
const arg = (name) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? null : process.argv[index + 1];
};
const days = Number(arg("--days") ?? 7);
const since = arg("--since") ?? new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(since) || Number.isNaN(days)) {
  console.error(usage);
  process.exit(2);
}

const WORKFLOW = "ci.yml";
const run = (command, args) => execFileSync(command, args, { encoding: "utf8", maxBuffer: 1 << 28 });
const gh = (args) => retrying(() => run("gh", args));
const git = (...args) => run("git", args);
const lines = (text) => text.split("\n").filter(Boolean).map((line) => JSON.parse(line));
const execFileAsync = promisify(execFile);
/** `gh` for many calls at once: eight side by side, each tried again once. A call that fails twice gives null; the others keep their results. */
const ghAll = async (calls) => {
  const results = new Array(calls.length);
  let next = 0;
  const worker = async () => {
    while (next < calls.length) {
      const index = next++;
      const call = () => execFileAsync("gh", calls[index], { encoding: "utf8", maxBuffer: 1 << 28 }).then((result) => result.stdout);
      results[index] = await call().catch(call).catch(() => null);
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return results;
};

const repo = gh(["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]).trim();
// GitHub lists at most 1,000 runs for one query, and drops the oldest past that without saying so.
const LIMIT = 1000;
const listed = daysSince(since).flatMap((day) => {
  const ofDay = lines(
    gh(["api", "-X", "GET", "--paginate", `repos/${repo}/actions/workflows/${WORKFLOW}/runs`, "-f", `created=${day}`, "-f", "per_page=100",
      "--jq", ".workflow_runs[] | {id, status, event, branch: .head_branch, sha: .head_sha, attempts: .run_attempt, created: .created_at}"]),
  );
  if (ofDay.length >= LIMIT) {
    console.error(`${LIMIT} or more runs on ${day}: GitHub lists no more than that, so the report would leave some out.`);
    process.exit(2);
  }
  return ofDay;
});
const runs = listed.filter((ciRun) => ciRun.status === "completed");
console.error(`${runs.length} finished runs since ${since}; reading their jobs...`);

const attempts = runs.flatMap((ciRun) => Array.from({ length: ciRun.attempts }, (_, index) => ({ id: ciRun.id, attempt: index + 1 })));
const jobLists = await ghAll(
  attempts.map(({ id, attempt }) => ["api", "-X", "GET", "--paginate", `repos/${repo}/actions/runs/${id}/attempts/${attempt}/jobs`, "-f", "per_page=100",
    "--jq", `.jobs[] | {run: ${id}, attempt: ${attempt}, id, name, conclusion, created: .created_at, started: .started_at, completed: .completed_at}`]),
);
const missing = jobLists.filter((list) => list === null).length;
if (missing > 0) {
  console.error(`${missing} of ${attempts.length} job lists could not be read; the totals would be short. Run it again.`);
  process.exit(1);
}
const jobs = oncePerRun(jobLists.flatMap(lines));
const jobsOf = Map.groupBy(jobs, (job) => job.run);
const eventOf = new Map(runs.map((ciRun) => [ciRun.id, ciRun.event]));
const branchOf = new Map(runs.map((ciRun) => [ciRun.id, ciRun.branch]));

const minutes = {};
for (const job of jobs) {
  const spent = minutesBetween(job.started, job.completed);
  if (job.conclusion === "skipped" || spent === null) continue;
  const key = `${eventOf.get(job.run)} ${jobKind(job.name)}`;
  minutes[key] ??= { event: eventOf.get(job.run), kind: jobKind(job.name), jobs: 0, minutes: 0 };
  minutes[key].jobs += 1;
  minutes[key].minutes += spent;
}

// The jobs that carry a verdict of their own; `ci`'s failures are unit tests or lint, read on the PR.
const failed = jobs.filter((job) => job.conclusion === "failure" && /^(Verify shard|Sweep screens) \(/.test(job.name));
console.error(`${failed.length} failed verify and sweep jobs; reading their logs...`);
const logs = await ghAll(failed.map((job) => ["api", "--allow-escape-sequences", `repos/${repo}/actions/jobs/${job.id}/logs`]));
const unread = logs.filter((log) => log === null).length;
if (unread > 0) console.error(`${unread} of ${failed.length} logs could not be read (a lost runner, or a log past its retention); the report says so.`);
const failures = failed.map((job, index) => ({
  job: job.id,
  run: job.run,
  attempt: job.attempt,
  name: job.name,
  branch: branchOf.get(job.run),
  day: (job.started ?? job.created).slice(0, 10),
  rerunPassed: (jobsOf.get(job.run) ?? []).some((other) => other.name === job.name && other.attempt > job.attempt && other.conclusion === "success"),
  ...failureOf(logs[index]),
}));

// Which pull-request runs were on a head that only merged main in, and what those merges conflicted on.
// A run's own `pull_requests` is empty once the branch is deleted, so the merged PRs are listed, not read off the runs.
const mergeShas = new Set();
let merges = null;
if (!process.argv.includes("--no-merges")) {
  git("fetch", "-q", "origin", "main");
  const mine = lines(gh(["pr", "list", "--state", "merged", "--base", "main", "--limit", "1000", "--search", `merged:>=${since}`, "--json", "number", "--jq", ".[]"])).map((pr) => pr.number);
  console.error(`replaying merges of main on ${mine.length} merged PRs...`);
  merges = [];
  if (mine.length > 0) {
    git("fetch", "-q", "origin", ...mine.map((number) => `+refs/pull/${number}/head:refs/ci-retro/${number}`));
    for (const number of mine) {
      const shas = git("rev-list", "--merges", "--first-parent", `refs/ci-retro/${number}`, "--not", "origin/main").split("\n").filter(Boolean);
      for (const sha of shas) {
        // A merge of main: what came in is on main. A merge of another feature branch isn't counted.
        try {
          git("merge-base", "--is-ancestor", `${sha}^2`, "origin/main");
        } catch (error) {
          if (error.status === 1) continue;
          throw error;
        }
        mergeShas.add(sha);
        let conflicts = [];
        try {
          git("merge-tree", "--write-tree", "--name-only", "--no-messages", `${sha}^1`, `${sha}^2`);
        } catch (error) {
          // Exit 1 is a conflict: the tree's id, then the conflicted files. Anything else (a git before 2.38 has
          // no --write-tree) is an error, not a clean merge.
          if (error.status !== 1) throw error;
          conflicts = String(error.stdout ?? "").split("\n").slice(1).filter(Boolean);
        }
        merges.push({ pr: number, sha, conflicts });
      }
      git("update-ref", "-d", `refs/ci-retro/${number}`);
    }
  }
}

const report = {
  since,
  runs: runs.map((ciRun) => ({ ...ciRun, mergeOfMain: merges ? mergeShas.has(ciRun.sha) : null, tries: attemptsOf(ciRun, jobsOf.get(ciRun.id) ?? []) })),
  minutes,
  failures,
  merges,
};
const markdown = renderCiReport(report);
const out = arg("--out");
if (out) writeFileSync(out, markdown);
else process.stdout.write(markdown);
const json = arg("--json");
if (json) writeFileSync(json, `${JSON.stringify(report, null, 1)}\n`);

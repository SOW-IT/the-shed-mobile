#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { GATE_CONTEXT, isRabbit, loadCoverage, overrideFromLabels, plain } from "./lib/coderabbitCoverage.mjs";
import { checksAtMerge, NOT_CODE, prNumberOf, removedRanges, renderReport, retrying, reviewSummary } from "./lib/reviewRetro.mjs";

const usage = "usage: node scripts/review-retro.mjs [--since YYYY-MM-DD | --days N] [--out report.md] [--json data.json]";
const arg = (name) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? null : process.argv[index + 1];
};
const days = Number(arg("--days") ?? 1);
const since = arg("--since") ?? new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(since) || Number.isNaN(days)) {
  console.error(usage);
  process.exit(2);
}

const run = (command, args) => execFileSync(command, args, { encoding: "utf8", maxBuffer: 1 << 28 });
const gh = (args) => retrying(() => run("gh", args));
const git = (...args) => run("git", ["-c", "core.quotepath=false", ...args]);
const paged = (path, jq) => JSON.parse(gh(["api", "--paginate", path, "--jq", jq]).replace(/\]\s*\[/g, ","));
const isReviewer = (login) => isRabbit(login) || /greptile/i.test(login ?? "");

const [owner, repo] = gh(["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]).trim().split("/");
git("fetch", "-q", "origin", "main");
const LIMIT = 1000;
const listed = JSON.parse(
  gh(["pr", "list", "--state", "merged", "--base", "main", "--limit", String(LIMIT), "--search", `merged:>=${since}`, "--json", "number,title,mergeCommit,mergedAt,headRefOid,labels"]),
).sort((a, b) => a.number - b.number);
if (listed.length >= LIMIT) {
  console.error(`${LIMIT} or more PRs merged since ${since}; the report would leave some out. Use a later --since.`);
  process.exit(2);
}

const historyStart = new Date(Date.parse(since) - 60 * 86_400_000).toISOString().slice(0, 10);
const prOfCommit = new Map(
  git("log", "origin/main", `--since=${historyStart}`, "--format=%H%x09%s")
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"))
    .map(([sha, subject]) => [sha, prNumberOf(subject)])
    .filter(([, number]) => number !== null),
);

const originsOf = (number, merge) => {
  const counts = {};
  for (const range of removedRanges(git("diff", "--no-renames", "-U0", `${merge}^`, merge), (path) => NOT_CODE.test(path))) {
    let blame = "";
    try {
      blame = git("blame", "--porcelain", "-L", `${range.start},${range.end}`, `${merge}^`, "--", range.path);
    } catch {
      continue;
    }
    for (const line of blame.split("\n")) {
      const origin = prOfCommit.get(line.match(/^([0-9a-f]{40}) \d+ \d+/)?.[1]);
      if (origin && origin !== number) counts[origin] = (counts[origin] ?? 0) + 1;
    }
  }
  return counts;
};

const prs = [];
for (const { number, title, mergeCommit, mergedAt, headRefOid: head, labels } of listed) {
  process.stderr.write(`#${number} `);
  const merge = mergeCommit.oid;
  // The gate's own reading of the head as it merged: its size, and whether a review made by then covered it.
  const { comments, reviews, reviewedShas, greptileShas, size, covered, nearest } = loadCoverage({ gh, owner, repo, number: String(number), head, base: "main", override: overrideFromLabels(labels), until: mergedAt });
  const inline = paged(
    `repos/${owner}/${repo}/pulls/${number}/comments?per_page=100`,
    "[.[] | {id, replyTo: .in_reply_to_id, login: .user.login, path, url: .html_url, body}]",
  );
  const review = reviewSummary({ comments, reviews, inline, isReviewer, isRabbit, reviewedShas: [...reviewedShas, ...greptileShas] });
  review.unanswered = review.unanswered.map((t) => ({
    path: t.path,
    url: t.url,
    summary: plain(t.body).split(/(?<=[.!?])\s/).find((s) => s.trim().length > 20)?.trim() ?? "",
  }));
  // The status the Review gate had left on the head when it merged (newest first; none before #668).
  const atMerge = size.big
    ? gh(["api", "--paginate", `repos/${owner}/${repo}/commits/${head}/statuses?per_page=100`, "--jq", `.[] | select(.context == "${GATE_CONTEXT}" and .created_at <= "${mergedAt}") | .state`]).split("\n")[0].trim() || null
    : null;
  const gate = { atMerge, covered: covered && { commit: covered.commit, how: covered.how, by: covered.by }, nearest, reviewedCommits: reviewedShas.length + greptileShas.length };
  const checks = checksAtMerge(paged(`repos/${owner}/${repo}/commits/${head}/check-runs?per_page=100&filter=all`, "[.check_runs[] | {name, conclusion, started: .started_at, completed: .completed_at}]"), mergedAt);
  prs.push({ number, title, merge, head, review, size: { big: size.big, lines: size.lines, reasons: size.reasons, headOnly: size.headOnly }, gate, checks, origins: originsOf(number, merge) });
}
process.stderr.write("\n");

const report = renderReport({ since, prs });
const out = arg("--out");
if (out) writeFileSync(out, `${report}\n`);
else console.log(report);
const json = arg("--json");
if (json) writeFileSync(json, JSON.stringify({ since, prs }, null, 2));

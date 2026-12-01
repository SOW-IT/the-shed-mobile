#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { greptileCommits, isRabbit, plain } from "./lib/coderabbitCoverage.mjs";
import { assessSize, reviewedCommits } from "./lib/coderabbitGate.mjs";
import { backendFirstFindings, describeFinding, parseDiff } from "./lib/deployOrder.mjs";
import { NOT_CODE, prNumberOf, removedRanges, renderReport, reviewSummary } from "./lib/reviewRetro.mjs";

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
const gh = (args) => run("gh", args);
const git = (...args) => run("git", ["-c", "core.quotepath=false", ...args]);
const paged = (path, jq) => JSON.parse(gh(["api", "--paginate", path, "--jq", jq]).replace(/\]\s*\[/g, ","));
const isReviewer = (login) => isRabbit(login) || /greptile/i.test(login ?? "");

const [owner, repo] = gh(["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]).trim().split("/");
git("fetch", "-q", "origin", "main");
const LIMIT = 1000;
const listed = JSON.parse(
  gh(["pr", "list", "--state", "merged", "--base", "main", "--limit", String(LIMIT), "--search", `merged:>=${since}`, "--json", "number,title,mergeCommit"]),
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
const backendFirst = [];
for (const { number, title, mergeCommit } of listed) {
  process.stderr.write(`#${number} `);
  const merge = mergeCommit.oid;
  const comments = paged(`repos/${owner}/${repo}/issues/${number}/comments?per_page=100`, "[.[] | {login: .user.login, body}]");
  const reviews = paged(`repos/${owner}/${repo}/pulls/${number}/reviews?per_page=100`, "[.[] | {login: .user.login, commit: .commit_id, at: .submitted_at}]");
  const inline = paged(
    `repos/${owner}/${repo}/pulls/${number}/comments?per_page=100`,
    "[.[] | {id, replyTo: .in_reply_to_id, login: .user.login, path, url: .html_url, body}]",
  );
  const files = paged(`repos/${owner}/${repo}/pulls/${number}/files?per_page=100`, "[.[] | {filename, status, changes, patch}]");
  const rabbitComments = comments.filter((c) => isRabbit(c.login)).map((c) => ({ text: plain(c.body), body: c.body }));
  // A big PR's review is CodeRabbit's or, when its slot was taken, Greptile's (AGENTS.md).
  const reviewedShas = [...reviewedCommits({ reviews: reviews.filter((r) => isRabbit(r.login)), comments: rabbitComments }), ...greptileCommits({ reviews, comments })];
  const review = reviewSummary({ comments, reviews, inline, isReviewer, isRabbit, reviewedShas });
  review.unanswered = review.unanswered.map((t) => ({
    path: t.path,
    url: t.url,
    summary: plain(t.body).split(/(?<=[.!?])\s/).find((s) => s.trim().length > 20)?.trim() ?? "",
  }));
  const size = assessSize(files);
  const findings = backendFirstFindings(parseDiff(git("diff", "--no-renames", "-U0", `${merge}^`, merge))).map(describeFinding);
  if (findings.length > 0) backendFirst.push({ number, title, findings });
  prs.push({ number, title, merge, review, size: { big: size.big, lines: size.lines, reasons: size.reasons }, origins: originsOf(number, merge) });
}
process.stderr.write("\n");

const report = renderReport({ since, prs, backendFirst });
const out = arg("--out");
if (out) writeFileSync(out, `${report}\n`);
else console.log(report);
const json = arg("--json");
if (json) writeFileSync(json, JSON.stringify({ since, prs, backendFirst }, null, 2));

import { tailReason } from "./coderabbitCoverage.mjs";

export const prNumberOf = (subject) => {
  const match = subject.match(/\(#(\d+)\)\s*$/);
  return match ? Number(match[1]) : null;
};

export const removedRanges = (patch, skip = () => false) => {
  const ranges = [];
  let path = null;
  for (const line of patch.split("\n")) {
    if (line.startsWith("--- ")) {
      path = line === "--- /dev/null" ? null : line.slice(4).replace(/^a\//, "");
    } else if (line.startsWith("@@") && path && !skip(path)) {
      const match = line.match(/^@@ -(\d+)(?:,(\d+))?/);
      const count = Number(match?.[2] ?? 1);
      if (match && count > 0) ranges.push({ path, start: Number(match[1]), end: Number(match[1]) + count - 1 });
    }
  }
  return ranges;
};

/** GitHub's passing failures: a 5xx, or "this diff is temporarily unavailable". A 404 or a 422 is an answer, not one of these. */
export const isTransient = (error) => /HTTP 5\d\d|temporarily unavailable|timed? ?out|ECONNRESET|EAI_AGAIN/i.test(`${error?.stderr ?? ""} ${error?.message ?? ""}`);

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Run a GitHub call again when it fails in passing, so one 500 doesn't
 * throw away a run that reads every PR of a window: on 8 Dec 2026 the
 * retro died 24 PRs in on "this diff is temporarily unavailable".
 */
export const retrying = (call, { tries = 4, waitMs = 5000, wait = pause } = {}) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return call();
    } catch (error) {
      if (attempt >= tries || !isTransient(error)) throw error;
      wait(waitMs * attempt);
    }
  }
};

const CHECK_PASSED = new Set(["success", "neutral", "skipped"]);

/**
 * The checks of a merged head that hadn't passed when it merged: for each
 * check name, its latest run started by then, kept when that run failed or
 * was still going. A rerun that started after the merge says nothing about
 * what the merger saw.
 * @param {{ name: string, conclusion: string | null, started: string | null, completed: string | null }[]} runs
 * @param {string} mergedAt
 * @returns {{ failed: string[], running: string[] }}
 */
export const checksAtMerge = (runs, mergedAt) => {
  const latest = new Map();
  for (const run of [...runs].sort((a, b) => (a.started ?? "").localeCompare(b.started ?? ""))) {
    if (run.started && run.started <= mergedAt) latest.set(run.name, run);
  }
  const seen = [...latest.values()];
  const done = (run) => Boolean(run.completed && run.completed <= mergedAt);
  return {
    failed: seen.filter((run) => done(run) && !CHECK_PASSED.has(run.conclusion ?? "")).map((run) => run.name),
    running: seen.filter((run) => !done(run)).map((run) => run.name),
  };
};

export const NOT_CODE = /(^|\/)(package(-lock)?\.json|app\.json|CHANGELOG\.md)$|^changelog\.d\/|^convex\/_generated\/|\.(png|jpe?g|webp|gif|mp4|snap)$/;

export const isFixTitle = (title) => /^(fix|revert)\b|\bfix(es|ed)?\b|regression|follow-?up/i.test(title);

// The whole heading, so a reply headed "## Fable review: fixes" isn't one: "## Fable review" alone on its line,
// "**Fable review**", "**Fable code review**", "**agy review**" or "**Review by Claude Fable**".
const OWNER_REVIEW = /^\s*(?:## (Fable|agy) (?:code )?review[ \t]*(?:\r?\n|$)|\*\*(Fable|agy) (?:code )?review\*\*|\*\*Review by Claude (Fable)\*\*)/i;

/**
 * Reviews a Fable or Gemini (agy) sub-agent posted from the owner's account,
 * as a review or a comment under one of those headings. The review gate
 * doesn't count them (scripts/lib/coderabbitCoverage.mjs), so the retro
 * lists them beside it: on 8 and 9 Dec 2026 they were the only review 19
 * merged PRs had, and from 15 Dec every PR gets one. A reply ("Thanks,
 * Fable", "Re the agy review") isn't a review. The script passes the posts
 * made by the merge, as for every other review, so one that landed later
 * (#840's) isn't counted.
 * @param {{ comments: { login: string, body: string }[], reviews: { login: string, body?: string, commit?: string }[], isReviewer: (login: string) => boolean }} input
 */
export const ownerReviews = ({ comments, reviews, isReviewer }) =>
  [...reviews, ...comments].flatMap((post) => {
    const heading = isReviewer(post.login) ? null : OWNER_REVIEW.exec(post.body ?? "");
    if (!heading) return [];
    const by = heading[1] ?? heading[2] ?? heading[3];
    return [{ by: /agy/i.test(by) ? "agy" : "Fable", commit: post.commit ?? /\b[0-9a-f]{7,40}\b/.exec((post.body ?? "").slice(0, 300))?.[0] ?? null }];
  });

const tallyOwner = (posts) => ["Fable", "agy"].map((by) => [by, posts.filter((post) => post.by === by).length]).filter(([, count]) => count > 0).map(([by, count]) => `${by} ${count}`).join(", ") || "none";

export const reviewSummary = ({ comments, reviews, inline, isReviewer, isRabbit, reviewedShas }) => {
  const reviewerRoots = inline.filter((c) => isReviewer(c.login) && !c.replyTo);
  const unanswered = reviewerRoots.filter((root) => !inline.some((c) => c.replyTo === root.id));
  const triggered = comments.some((c) => !isReviewer(c.login) && /@coderabbitai review/.test(c.body));
  const finished = comments.some((c) => isRabbit(c.login) && /review finished|no actionable comments/i.test(c.body));
  const reviewed = reviewedShas.length > 0 || reviews.some((r) => isRabbit(r.login)) || finished;
  return { reviewed, triggered, findings: reviewerRoots.length, unanswered, owner: ownerReviews({ comments, reviews, isReviewer }) };
};

export const escapeCandidates = (prs) => {
  const byNumber = new Map(prs.map((pr) => [pr.number, pr]));
  const candidates = [];
  for (const pr of prs) {
    for (const [origin, lines] of Object.entries(pr.origins)) {
      const source = byNumber.get(Number(origin));
      if (!source || source.number === pr.number) continue;
      if (!isFixTitle(pr.title)) continue;
      candidates.push({ fix: pr.number, fixTitle: pr.title, origin: source.number, originTitle: source.title, lines, originReviewed: source.review.reviewed, originBig: source.size.big });
    }
  }
  return candidates.sort((a, b) => b.lines - a.lines);
};

/** What a merged head had changed since its nearest review. A reviewed commit can be gone (a force-push), and then nothing compares. */
const sinceReview = ({ nearest, reviewedCommits = 0 }, headOnly = false) => {
  // A revert or a Plains netcode PR needs its head reviewed, however little changed since: "(over 100)" would be the wrong reason.
  if (nearest && headOnly) return `the head itself needs a review: ${tailReason(nearest).replace(/ \(over \d+\)$/, "")}`;
  if (nearest) return tailReason(nearest);
  return reviewedCommits > 0 ? "reviewed, but no reviewed commit could be compared with the head" : "no review of any commit";
};

const row = (cells) => `| ${cells.join(" | ")} |`;
const clip = (text, length = 70) => (text.length > length ? `${text.slice(0, length - 3)}...` : text);

export const renderReport = ({ since, prs }) => {
  const reviewed = prs.filter((pr) => pr.review.reviewed);
  const unreviewedBig = prs.filter((pr) => pr.size.big && !pr.review.reviewed);
  const unanswered = prs.flatMap((pr) => pr.review.unanswered.map((thread) => ({ pr: pr.number, ...thread })));
  // Big PRs whose merged head no review covers: never reviewed, or changed too much since.
  const uncovered = prs.filter((pr) => pr.size.big && pr.gate && !pr.gate.covered);
  const pendingAtMerge = prs.filter((pr) => pr.gate?.atMerge === "pending");
  const candidates = escapeCandidates(prs);
  const redAtMerge = prs.filter((pr) => pr.checks && pr.checks.failed.length + pr.checks.running.length > 0);
  const findings = prs.reduce((sum, pr) => sum + pr.review.findings, 0);
  const out = [];
  out.push(`# Review retro: ${prs.length} PRs merged since ${since}`, "");
  out.push(`- Reviewed by CodeRabbit or Greptile: ${reviewed.length} of ${prs.length}; ${findings} inline findings from CodeRabbit and Greptile, ${unanswered.length} with no reply.`);
  const ownerRead = prs.filter((pr) => (pr.review.owner ?? []).length > 0);
  out.push(`- Read by a Fable or agy review posted from the owner's account by the time it merged, which the gate doesn't count: ${ownerRead.length}; ${ownerRead.filter((pr) => !pr.review.reviewed).length} of them had no other review.`);
  out.push(`- Big under AGENTS.md's rule but never reviewed by CodeRabbit or Greptile: ${unreviewedBig.length}; ${unreviewedBig.filter((pr) => (pr.review.owner ?? []).length === 0).length} of them with no Fable or agy review either.`);
  out.push(`- Big PRs whose merged head no review covers: ${uncovered.length}. Merged while the review gate was pending: ${pendingAtMerge.length}.`);
  out.push(`- Merged with a check failed or still running: ${redAtMerge.length}.`);
  out.push(`- Fix PRs that changed lines another PR in the window wrote: ${candidates.length}.`, "");

  out.push("## Big PRs with no CodeRabbit or Greptile review", "");
  if (unreviewedBig.length === 0) out.push("None.", "");
  else {
    out.push(row(["PR", "Why big", "Fable or agy reviews by the merge", "Title"]), row(["---", "---", "---", "---"]));
    for (const pr of unreviewedBig) out.push(row([`#${pr.number}`, clip(pr.size.reasons.join("; "), 60), tallyOwner(pr.review.owner ?? []), clip(pr.title)]));
    out.push("");
  }

  out.push("## Big PRs merged with changes no review covers", "");
  out.push("Counting the reviews made by the time each PR merged. The gate passes a push of review fixes that is small and outside the sensitive areas; these went further. Check each against the fixes below.", "");
  if (uncovered.length === 0) out.push("None.", "");
  else {
    out.push(row(["PR", "Gate at merge", "Since the nearest review", "Title"]), row(["---", "---", "---", "---"]));
    for (const pr of uncovered) out.push(row([`#${pr.number}`, pr.gate.atMerge ?? "none", sinceReview(pr.gate, pr.size.headOnly), clip(pr.title, 60)]));
    out.push("");
  }
  const waved = pendingAtMerge.filter((pr) => !uncovered.includes(pr));
  if (waved.length > 0) out.push(`Pending at merge, but covered under today's rule: ${waved.map((pr) => `#${pr.number}`).join(", ")}.`, "");

  out.push("## Merged with a check failed or still running", "");
  out.push("`ci` and the web sweep are required, so a row here is usually Verify web, which isn't. Read the failing check's log: a PR's own check, or one that is red on `main` for everyone.", "");
  if (redAtMerge.length === 0) out.push("None.", "");
  else {
    out.push(row(["PR", "Failed", "Still running", "Title"]), row(["---", "---", "---", "---"]));
    for (const pr of redAtMerge) out.push(row([`#${pr.number}`, pr.checks.failed.map((name) => clip(name, 90)).join("; ") || "none", pr.checks.running.map((name) => clip(name, 90)).join("; ") || "none", clip(pr.title, 60)]));
    out.push("");
  }

  out.push("## Escape candidates: a fix PR changed another PR's lines", "");
  out.push("Read each fix PR's description before calling it an escape: many are follow-ups that were planned, or a rule (like the 44pt sweep) catching old code.", "");
  if (candidates.length === 0) out.push("None.", "");
  else {
    out.push(row(["Fix", "Changed lines from", "Lines", "Origin reviewed", "Fix title"]), row(["---", "---", "---", "---", "---"]));
    for (const c of candidates) out.push(row([`#${c.fix}`, `#${c.origin}`, String(c.lines), c.originReviewed ? "yes" : c.originBig ? "**no (big)**" : "no", clip(c.fixTitle)]));
    out.push("");
  }

  out.push("## Review threads with no reply", "");
  if (unanswered.length === 0) out.push("None.", "");
  else for (const t of unanswered) out.push(`- #${t.pr} ${t.path}: ${clip(t.summary, 100)} (${t.url})`);
  return out.join("\n");
};

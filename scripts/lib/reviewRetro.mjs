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

export const NOT_CODE = /(^|\/)(package(-lock)?\.json|app\.json|CHANGELOG\.md)$|^changelog\.d\/|^convex\/_generated\/|\.(png|jpe?g|webp|gif|mp4|snap)$/;

export const isFixTitle = (title) => /^(fix|revert)\b|\bfix(es|ed)?\b|regression|follow-?up/i.test(title);

export const reviewSummary = ({ comments, reviews, inline, isReviewer, isRabbit, reviewedShas }) => {
  const reviewerRoots = inline.filter((c) => isReviewer(c.login) && !c.replyTo);
  const unanswered = reviewerRoots.filter((root) => !inline.some((c) => c.replyTo === root.id));
  const triggered = comments.some((c) => !isReviewer(c.login) && /@coderabbitai review/.test(c.body));
  const finished = comments.some((c) => isRabbit(c.login) && /review finished|no actionable comments/i.test(c.body));
  const reviewed = reviewedShas.length > 0 || reviews.some((r) => isRabbit(r.login)) || finished;
  return { reviewed, triggered, findings: reviewerRoots.length, unanswered };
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
const sinceReview = ({ nearest, reviewedCommits = 0 }) => {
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
  const findings = prs.reduce((sum, pr) => sum + pr.review.findings, 0);
  const out = [];
  out.push(`# Review retro: ${prs.length} PRs merged since ${since}`, "");
  out.push(`- Reviewed by CodeRabbit or Greptile: ${reviewed.length} of ${prs.length}; ${findings} inline findings from CodeRabbit and Greptile, ${unanswered.length} with no reply.`);
  out.push(`- Big under AGENTS.md's rule but never reviewed: ${unreviewedBig.length}.`);
  out.push(`- Big PRs whose merged head no review covers: ${uncovered.length}. Merged while the review gate was pending: ${pendingAtMerge.length}.`);
  out.push(`- Fix PRs that changed lines another PR in the window wrote: ${candidates.length}.`, "");

  out.push("## Big PRs with no CodeRabbit or Greptile review", "");
  if (unreviewedBig.length === 0) out.push("None.", "");
  else {
    out.push(row(["PR", "Why big", "Title"]), row(["---", "---", "---"]));
    for (const pr of unreviewedBig) out.push(row([`#${pr.number}`, clip(pr.size.reasons.join("; "), 60), clip(pr.title)]));
    out.push("");
  }

  out.push("## Big PRs merged with changes no review covers", "");
  out.push("Counting the reviews made by the time each PR merged. The gate passes a push of review fixes that is small and outside the sensitive areas; these went further. Check each against the fixes below.", "");
  if (uncovered.length === 0) out.push("None.", "");
  else {
    out.push(row(["PR", "Gate at merge", "Since the nearest review", "Title"]), row(["---", "---", "---", "---"]));
    for (const pr of uncovered) out.push(row([`#${pr.number}`, pr.gate.atMerge ?? "none", sinceReview(pr.gate), clip(pr.title, 60)]));
    out.push("");
  }
  const waved = pendingAtMerge.filter((pr) => !uncovered.includes(pr));
  if (waved.length > 0) out.push(`Pending at merge, but covered under today's rule: ${waved.map((pr) => `#${pr.number}`).join(", ")}.`, "");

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

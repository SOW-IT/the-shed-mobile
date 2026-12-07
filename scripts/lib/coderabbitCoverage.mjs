import { FIX_TAIL_LINES, assessSize, coveringReview, isRevert, nearestReview, reviewedCommits } from "./coderabbitGate.mjs";

/** The commit status the Review gate workflow posts on every PR head. */
export const GATE_CONTEXT = "CodeRabbit review (big PRs)";

const CODERABBIT_LOGINS = new Set(["coderabbitai", "coderabbitai[bot]"]);

export const isRabbit = (login) => CODERABBIT_LOGINS.has(login ?? "");

const GREPTILE_LOGINS = new Set(["greptile-apps", "greptile-apps[bot]"]);

export const isGreptile = (login) => GREPTILE_LOGINS.has(login ?? "");

/**
 * Commits Greptile reviewed: those of its submitted reviews, and the "Last
 * reviewed commit" link in its summary comment, which it edits in place after
 * each review. Since 30 Nov 2026 a Greptile review covers a big PR when
 * CodeRabbit's hourly slot is taken (AGENTS.md, "CodeRabbit reviews").
 * @param {{ reviews: { login: string, at?: string, commit?: string }[], comments: { login: string, body: string }[] }} input
 */
export const greptileCommits = ({ reviews, comments }) => [
  ...reviews
    .filter((r) => isGreptile(r.login) && r.commit)
    .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""))
    .map((r) => /** @type {string} */ (r.commit)),
  ...comments
    .filter((c) => isGreptile(c.login))
    .flatMap((c) => [...c.body.matchAll(/Last reviewed commit:[^\n]*?\/commit\/([0-9a-f]{40})/g)].map((m) => m[1])),
];

/**
 * The reviewed commits of both reviewers, newest review first, so the cap on
 * compares keeps the latest reviews whoever made them. A commit's time is its
 * latest review, or the latest comment of either reviewer that names it.
 * @param {{ shas: string[], reviews: { login: string, at?: string, commit?: string }[], comments: { login: string, at?: string, body: string }[] }} input
 */
export const newestFirst = ({ shas, reviews, comments }) => {
  const latest = new Map();
  const note = (sha, at) => {
    if (sha && at && (latest.get(sha) ?? "") < at) latest.set(sha, at);
  };
  const byReviewer = (login) => isRabbit(login) || isGreptile(login);
  for (const r of reviews) if (byReviewer(r.login)) note(r.commit, r.at);
  for (const c of comments) if (byReviewer(c.login)) for (const sha of c.body.match(/\b[0-9a-f]{40}\b/g) ?? []) note(sha, c.at);
  return [...new Set(shas)].sort((a, b) => (latest.get(b) ?? "").localeCompare(latest.get(a) ?? ""));
};

export const plain = (body) => body.replace(/<[^>]+>/g, " ").replace(/[>#*]/g, " ").replace(/\s+/g, " ");

const FILE_FIELDS = "{filename, status, sha, changes, patch, previous_filename}";

/**
 * `until` (an ISO time) leaves out reviews submitted and comments made after
 * it: the retro passes a PR's merge time, so a review that came later doesn't
 * cover the head that merged.
 */
export const loadCoverage = ({ gh, owner, repo, number, head, base, override = null, until = null }) => {
  const by = (at) => !until || !at || at <= until;
  const paged = (path, jq) => JSON.parse(gh(["api", "--paginate", path, "--jq", jq]).replace(/\]\s*\[/g, ","));
  const comments = paged(`repos/${owner}/${repo}/issues/${number}/comments?per_page=100`, "[.[] | {login: .user.login, at: .updated_at, created: .created_at, body}]").filter((c) => by(c.created));
  const reviews = paged(`repos/${owner}/${repo}/pulls/${number}/reviews?per_page=100`, "[.[] | {id, login: .user.login, at: .submitted_at, commit: .commit_id, body}]").filter((r) => by(r.at));
  const rabbitComments = comments.filter((c) => isRabbit(c.login)).map((c) => ({ at: c.at, text: plain(c.body), body: c.body }));
  const reviewedShas = reviewedCommits({ reviews: reviews.filter((r) => isRabbit(r.login)), comments: rabbitComments });
  const greptileShas = greptileCommits({ reviews, comments });
  const reviewer = (sha) => (reviewedShas.includes(sha) ? "CodeRabbit" : "Greptile");
  const headFiles = paged(`repos/${owner}/${repo}/pulls/${number}/files?per_page=100`, `[.[] | ${FILE_FIELDS}]`);
  const messages = (() => {
    try {
      return paged(`repos/${owner}/${repo}/pulls/${number}/commits?per_page=100`, "[.[] | .commit.message]");
    } catch {
      return [];
    }
  })();
  const size = assessSize(headFiles, override, { revert: isRevert(messages) });
  const filesAt = (sha) => {
    try {
      return JSON.parse(gh(["api", `repos/${owner}/${repo}/compare/${base}...${sha}`, "--jq", `[.files[] | ${FILE_FIELDS}]`]));
    } catch {
      return null;
    }
  };
  // A review of the head always counts; only older commits are capped at ten compares.
  const reviewed = size.big
    ? newestFirst({ shas: [...reviewedShas, ...greptileShas], reviews, comments })
        .filter((sha, i) => sha === head || i < 10)
        .map((sha) => ({ sha, files: sha === head ? headFiles : filesAt(sha) }))
    : [];
  const anyFound = size.big ? coveringReview({ head, headFiles, reviewed }) : null;
  const found = size.headOnly && anyFound?.how !== "reviewed head" ? null : anyFound;
  const covered = found && { ...found, by: reviewer(found.commit) };
  // What an uncovered head has changed since its nearest review, for the status and the retro.
  const near = size.big && !covered ? nearestReview({ headFiles, reviewed }) : null;
  const nearest = near && { ...near, by: reviewer(near.commit) };
  return { comments, reviews, rabbitComments, reviewedShas, greptileShas, headFiles, size, covered, nearest, reviewOwed: size.big && !covered };
};

/** Why a head that has had a review still needs one: "628 lines changed since CodeRabbit's review of 63fa900 (over 100)". */
export const tailReason = ({ commit, by, tail }) => {
  const since = `${tail.lines} line${tail.lines === 1 ? "" : "s"} changed since ${by}'s review of ${commit.slice(0, 7)}`;
  if (tail.sensitive.length > 0) return `${since}, in ${tail.sensitive[0]}`;
  return `${since} (over ${FIX_TAIL_LINES})`;
};

export const overrideFromLabels = (labels) => {
  const names = new Set(labels.map((label) => (typeof label === "string" ? label : label.name)));
  if (names.has("big")) return true;
  if (names.has("not-big")) return false;
  return null;
};

export const gateStatus = ({ size, covered, nearest = null }) => {
  const why = size.reasons.length > 0 ? size.reasons.join("; ") : `${size.lines} changed lines of app or Convex code`;
  const clip = (text) => (text.length > 140 ? `${text.slice(0, 137)}...` : text);
  if (!size.big) return { state: "success", description: clip(`Not a big PR, no review needed (${why})`) };
  const by = covered?.by ?? "CodeRabbit";
  if (covered?.how === "reviewed head") return { state: "success", description: clip(`Big PR, ${by} reviewed this head (${why})`) };
  if (covered?.how === "small change since") {
    return { state: "success", description: clip(`Big PR, covered by ${by}'s review of ${covered.commit.slice(0, 7)} (${covered.lines} lines changed since, nothing sensitive)`) };
  }
  if (covered) return { state: "success", description: clip(`Big PR, covered by ${by}'s review of ${covered.commit.slice(0, 7)} (same app and Convex changes)`) };
  if (size.headOnly && nearest) return { state: "pending", description: clip(`Needs a review of this head, not ${nearest.commit.slice(0, 7)}: ${why}`) };
  if (nearest) return { state: "pending", description: clip(`Big PR, needs a new review: ${tailReason(nearest)}`) };
  return { state: "pending", description: clip(`Big PR, waiting for a CodeRabbit or Greptile review of this head (${why})`) };
};

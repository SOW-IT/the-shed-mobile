import { assessSize, coveringReview, reviewedCommits } from "./coderabbitGate.mjs";

const CODERABBIT_LOGINS = new Set(["coderabbitai", "coderabbitai[bot]"]);

export const isRabbit = (login) => CODERABBIT_LOGINS.has(login ?? "");

export const plain = (body) => body.replace(/<[^>]+>/g, " ").replace(/[>#*]/g, " ").replace(/\s+/g, " ");

const FILE_FIELDS = "{filename, status, sha, changes, patch, previous_filename}";

export const loadCoverage = ({ gh, owner, repo, number, head, base, override = null }) => {
  const paged = (path, jq) => JSON.parse(gh(["api", "--paginate", path, "--jq", jq]).replace(/\]\s*\[/g, ","));
  const comments = paged(`repos/${owner}/${repo}/issues/${number}/comments?per_page=100`, "[.[] | {login: .user.login, at: .updated_at, body}]");
  const reviews = paged(`repos/${owner}/${repo}/pulls/${number}/reviews?per_page=100`, "[.[] | {id, login: .user.login, at: .submitted_at, commit: .commit_id, body}]");
  const rabbitComments = comments.filter((c) => isRabbit(c.login)).map((c) => ({ at: c.at, text: plain(c.body), body: c.body }));
  const reviewedShas = reviewedCommits({ reviews: reviews.filter((r) => isRabbit(r.login)), comments: rabbitComments });
  const headFiles = paged(`repos/${owner}/${repo}/pulls/${number}/files?per_page=100`, `[.[] | ${FILE_FIELDS}]`);
  const size = assessSize(headFiles, override);
  const filesAt = (sha) => {
    try {
      return JSON.parse(gh(["api", `repos/${owner}/${repo}/compare/${base}...${sha}`, "--jq", `[.files[] | ${FILE_FIELDS}]`]));
    } catch {
      return null;
    }
  };
  const covered = size.big
    ? coveringReview({
        head,
        headFiles,
        reviewed: [...new Set(reviewedShas)].slice(0, 10).map((sha) => ({ sha, files: sha === head ? headFiles : filesAt(sha) })),
      })
    : null;
  return { comments, reviews, rabbitComments, reviewedShas, headFiles, size, covered, reviewOwed: size.big && !covered };
};

export const overrideFromLabels = (labels) => {
  const names = new Set(labels.map((label) => (typeof label === "string" ? label : label.name)));
  if (names.has("big")) return true;
  if (names.has("not-big")) return false;
  return null;
};

export const gateStatus = ({ size, covered }) => {
  const why = size.reasons.length > 0 ? size.reasons.join("; ") : `${size.lines} changed lines of app or Convex code`;
  const clip = (text) => (text.length > 140 ? `${text.slice(0, 137)}...` : text);
  if (!size.big) return { state: "success", description: clip(`Not a big PR, no review needed (${why})`) };
  if (covered?.how === "reviewed head") return { state: "success", description: clip(`Big PR, CodeRabbit reviewed this head (${why})`) };
  if (covered) return { state: "success", description: clip(`Big PR, covered by the review of ${covered.commit.slice(0, 7)} (same app and Convex changes)`) };
  return { state: "pending", description: clip(`Big PR, waiting for a CodeRabbit review of this head (${why})`) };
};

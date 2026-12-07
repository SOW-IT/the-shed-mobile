// The big-PR CodeRabbit rule from AGENTS.md, as pure functions for
// scripts/pr-status.mjs. A PR needs a CodeRabbit review only when it is big:
// more than 300 changed lines of app or Convex code (not tests, scripts,
// docs, config or pure moves), or it touches the schema, data deletion or
// migration, auth or permissions, or push or email notifications. A review
// of an earlier commit still covers the head when the head's app and Convex
// changes are the same, as after a clean merge of main, or differ from it
// by a small push of review fixes outside the sensitive areas.

/**
 * A changed file as GitHub's compare API lists it.
 * @typedef {{ filename: string, status: string, sha?: string, additions?: number, deletions?: number, changes?: number, patch?: string, previous_filename?: string }} ChangedFile
 * @typedef {{ big: boolean, lines: number, reasons: string[], overridden: boolean, headOnly: boolean }} Size
 */

const BIG_LINES = 300;

const TEST = /(^|\/)(__tests__|test|tests)\/|\.test\.[cm]?[jt]sx?$/;

/** App or Convex source: what the line count and the sensitive areas look at. */
export const isAppCode = (path) =>
  /^(src|shared|convex)\//.test(path) && !path.startsWith("convex/_generated/") && /\.[cm]?[jt]sx?$/.test(path) && !TEST.test(path);

const AREAS = [
  { reason: "the Convex schema", path: /^convex\/schema\.ts$/ },
  { reason: "data deletion or migration", path: /delet|purge|cleanup|migrat|backfill/i, patch: /^[+-].*\b(?:db|storage)\.delete\(/m },
  { reason: "auth or permissions", path: /auth|permission|identity|acting-?as|roles?\b|access(?!ib)/i },
  { reason: "push or email notifications", path: /notif|push|mail|reminder/i },
];

/** The sensitive areas one file touches, as "<area> (<file>)". */
const DEPLOY_CHAIN =
  /^(\.github\/workflows\/(release-version|convex-deploy(-dev)?|eas-[\w-]+|deploy-web[\w-]*)\.yml|\.github\/scripts\/.+|scripts\/(release-version|deploy-web(-dev)?|eas-[\w-]+|chat-notify)\.mjs|scripts\/lib\/(releaseVersion|eas\w+|chat\w+)\.mjs)$/;

export const isDeployChain = (path) => DEPLOY_CHAIN.test(path) && !TEST.test(path);

const NETCODE = /^(src\/world\/plains\/usePlainsRoom\.ts|shared\/plains[^/]*\.ts|plains-server\/.+)$/;

export const isPlainsNetcode = (path) => NETCODE.test(path) && !TEST.test(path);

export const sensitiveReasons = (file) => {
  if (isDeployChain(file.filename)) return [`the deploy chain (${file.filename})`];
  if (isPlainsNetcode(file.filename)) return [`the Plains netcode (${file.filename})`];
  return isAppCode(file.filename)
    ? AREAS.filter((area) => area.path.test(file.filename) || (area.patch && file.patch && area.patch.test(file.patch))).map(
        (area) => `${area.reason} (${file.filename})`,
      )
    : [];
};

const lineCount = (file) => file.changes ?? (file.additions ?? 0) + (file.deletions ?? 0);

/**
 * Is the PR big? `override` is true (--big) or false (--not-big) when the
 * agent has judged it differently from these path rules.
 * @param {ChangedFile[]} files
 * @param {boolean | null} [override]
 * @returns {Size}
 */
export const assessSize = (files, override = null, { revert = false } = {}) => {
  const lines = files.filter((f) => isAppCode(f.filename) || Boolean(f.previous_filename && isAppCode(f.previous_filename))).reduce((sum, f) => sum + lineCount(f), 0);
  const reasons = [
    ...(revert ? ["a revert"] : []),
    ...(lines > BIG_LINES ? [`${lines} changed lines of app or Convex code (over ${BIG_LINES})`] : []),
    ...new Set(files.flatMap(reasonsOf)),
  ];
  const headOnly = revert || files.some((f) => isPlainsNetcode(f.filename) || (f.previous_filename !== undefined && isPlainsNetcode(f.previous_filename)));
  if (override !== null) return { big: override, lines, reasons: [override ? "--big" : "--not-big", ...reasons], overridden: true, headOnly: override && headOnly };
  return { big: reasons.length > 0, lines, reasons, overridden: false, headOnly };
};

export const isRevert = (messages) => messages.some((message) => /^Revert "|This reverts commit [0-9a-f]{7,40}/m.test(message));

/**
 * What the PR does to app and Convex code: each such file's path, status
 * and resulting blob. A merge of main that doesn't touch those files leaves
 * it unchanged; a new commit to them, or a conflict resolved in them,
 * changes it. A PR with no app or Convex code (made big with --big) is
 * compared on every file instead.
 * @param {ChangedFile[]} files
 */
export const codeFingerprint = (files) => {
  const reviewed = (path) => isAppCode(path) || isDeployChain(path);
  const code = files.filter((f) => reviewed(f.filename) || (f.previous_filename && reviewed(f.previous_filename)));
  return (code.length > 0 ? code : files)
    .map((f) => `${f.status} ${f.previous_filename ? `${f.previous_filename} -> ` : ""}${f.filename} ${f.sha ?? ""}`)
    .sort()
    .join("\n");
};

/**
 * The most diff lines a PR may change after its last review and stay covered.
 * The usual round of review fixes fits: of the 11 big PRs merged from 30 Nov
 * to 4 Dec 2026 on a push of fixes nobody re-reviewed, the largest was 94
 * lines (#670). The two unreviewed tails that needed a follow-up don't:
 * #696 took on 628 lines after its last review (#721), and #716's 67 were
 * in the deploy chain (#742).
 */
export const FIX_TAIL_LINES = 100;

const underReview = (path) => isAppCode(path) || isDeployChain(path);

/** A file counts when either of its names is under review: a rename out of `src/` is still a change to it. */
const fileUnderReview = (file) => underReview(file.filename) || Boolean(file.previous_filename && underReview(file.previous_filename));

/** The sensitive areas of a file under either of its names. */
const reasonsOf = (file) => [...sensitiveReasons(file), ...(file.previous_filename ? sensitiveReasons({ ...file, filename: file.previous_filename }) : [])];

const diffLines = (file) => (file?.patch ?? "").split("\n").filter((line) => /^[+-]/.test(line));

// Past this many cell comparisons the ordered diff gives way to counting lines, which is linear.
const ORDERED_DIFF_CELLS = 4_000_000;

/** Diff lines in one list and not the other, keeping order: both lists' lengths less twice their longest common subsequence. */
const orderedDifference = (a, b) => {
  let row = new Array(b.length + 1).fill(0);
  for (const line of a) {
    const next = [0];
    for (let j = 1; j <= b.length; j++) next.push(line === b[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]));
    row = next;
  }
  return a.length + b.length - 2 * row[b.length];
};

/** The same count without order, for patches too long to line up. */
const unorderedDifference = (a, b) => {
  const left = new Map();
  for (const line of a) left.set(line, (left.get(line) ?? 0) + 1);
  let added = 0;
  for (const line of b) {
    const count = left.get(line) ?? 0;
    if (count > 0) left.set(line, count - 1);
    else added += 1;
  }
  return added + [...left.values()].reduce((sum, count) => sum + count, 0);
};

/**
 * How many diff lines of one file differ between the PR as reviewed and the
 * PR now, in order, so two swapped lines count. Only the same blob with the
 * same status is no change: any other file counts at least one line, and so
 * reaches the sensitive-file check. GitHub leaves `patch` out of a large
 * diff: then the whole file counts.
 */
const fileTail = (now, then) => {
  if (now && then && now.sha === then.sha && now.status === then.status) return 0;
  if ((now && !now.patch) || (then && !then.patch)) return Math.max(lineCount(now ?? {}), lineCount(then ?? {}), 1);
  const [a, b] = [diffLines(then), diffLines(now)];
  return Math.max(1, a.length * b.length <= ORDERED_DIFF_CELLS ? orderedDifference(a, b) : unorderedDifference(a, b));
};

/**
 * What changed in app, Convex and deploy-chain code since a reviewed commit:
 * the diff lines that differ, the files they are in, and the sensitive areas
 * those files touch, as reviewed or as they are now.
 * @param {{ headFiles: ChangedFile[], reviewedFiles: ChangedFile[] }} input
 * @returns {{ lines: number, files: string[], sensitive: string[] }}
 */
export const tailSince = ({ headFiles, reviewedFiles }) => {
  const now = new Map(headFiles.filter(fileUnderReview).map((f) => [f.filename, f]));
  const then = new Map(reviewedFiles.filter(fileUnderReview).map((f) => [f.filename, f]));
  const tail = { lines: 0, files: [], sensitive: [] };
  for (const path of [...new Set([...now.keys(), ...then.keys()])].sort()) {
    const lines = fileTail(now.get(path), then.get(path));
    if (lines === 0) continue;
    tail.lines += lines;
    tail.files.push(path);
    // A file that was sensitive when reviewed stays so: a fix can take out the very `db.delete` that made it one.
    tail.sensitive.push(...new Set([now.get(path), then.get(path)].filter(Boolean).flatMap(reasonsOf)));
  }
  return tail;
};

const tailsOf = ({ headFiles, reviewed }) =>
  reviewed.filter((r) => r.files).map((r) => ({ commit: r.sha, tail: tailSince({ headFiles, reviewedFiles: /** @type {ChangedFile[]} */ (r.files) }) }));

const fewestLines = (tails) => tails.reduce((best, next) => (!best || next.tail.lines < best.tail.lines ? next : best), null);

/**
 * The reviewed commit the head has moved least from, with what changed
 * since: what a status says about a head no review covers. Null when no
 * reviewed commit could be compared.
 * @param {{ headFiles: ChangedFile[], reviewed: { sha: string, files: ChangedFile[] | null }[] }} input
 * @returns {{ commit: string, tail: { lines: number, files: string[], sensitive: string[] } } | null}
 */
export const nearestReview = (input) => fewestLines(tailsOf(input));

/**
 * Which reviewed commit covers the head, if any.
 * @param {{ head: string, headFiles: ChangedFile[], reviewed: { sha: string, files: ChangedFile[] | null }[] }} input
 *   `reviewed` lists commits CodeRabbit reviewed, newest first; `files` is
 *   null when GitHub couldn't compare that commit.
 * @returns {{ commit: string, how: "reviewed head" | "same app and Convex changes" } | { commit: string, how: "small change since", lines: number } | null}
 */
export const coveringReview = ({ head, headFiles, reviewed }) => {
  if (reviewed.some((r) => r.sha === head)) return { commit: head, how: "reviewed head" };
  const fingerprint = codeFingerprint(headFiles);
  const match = reviewed.find((r) => r.files && codeFingerprint(r.files) === fingerprint);
  if (match) return { commit: match.sha, how: "same app and Convex changes" };
  // A push of review fixes: small, and outside the areas a review is asked for by name.
  // Any reviewed commit may qualify, not only the nearest: an older one can differ by more lines and none of them sensitive.
  const fixes = fewestLines(tailsOf({ headFiles, reviewed }).filter(({ tail }) => tail.lines <= FIX_TAIL_LINES && tail.sensitive.length === 0));
  return fixes ? { commit: fixes.commit, how: "small change since", lines: fixes.tail.lines } : null;
};

export const skipReason = (text) => text.match(/Review skipped:?\s*(.{0,100})/i)?.[1]?.trim() || "review skipped";

const RESTRICTED = /rate limited|review limit reached|review skipped/i;

export const reviewedCommits = ({ reviews, comments }) => [
  ...reviews
    .filter((r) => r.commit)
    .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""))
    .map((r) => /** @type {string} */ (r.commit)),
  ...comments
    .filter((c) => /no actionable comments/i.test(c.text) && !RESTRICTED.test(c.text))
    .flatMap((c) => [...c.body.matchAll(/\band ([0-9a-f]{40})\b/g)].map((m) => m[1])),
];

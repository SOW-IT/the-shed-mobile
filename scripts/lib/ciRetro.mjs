// The CI half of the review retro (scripts/ci-retro.mjs): what a week of
// "Lint, Typecheck & Test" runs cost and which checks failed with nothing
// changed. Everything here works on data the script has already fetched, so
// the tests need no network.

/** Verify shards and sweep shards carry their contents in their names; the rest are one job each. */
export const jobKind = (name) =>
  name.startsWith("Verify shard (screens") ? "Verify web: screens"
  : name.startsWith("Verify shard (checks ×") ? "Verify web: changed checks, three times"
  : name.startsWith("Verify shard (") ? "Verify web: checks"
  : name.startsWith("Sweep screens") ? "Web sweep: screens"
  : name;

export const isDay = (day) => {
  const at = Date.parse(`${day}T00:00:00Z`);
  return !Number.isNaN(at) && new Date(at).toISOString().slice(0, 10) === day;
};

export const daysSince = (since, now = Date.now()) => {
  const days = [];
  for (let at = Date.parse(since); at <= now; at += 86_400_000) days.push(new Date(at).toISOString().slice(0, 10));
  return days;
};

/** Minutes between two ISO times, or null when either is missing. */
export const minutesBetween = (from, to) => (from && to ? (Date.parse(to) - Date.parse(from)) / 60_000 : null);

/** @param {number[]} values */
export const spread = (values) => {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  const at = (share) => (sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]);
  return { count: sorted.length, median: at(0.5), p90: at(0.9), max: sorted.at(-1) ?? 0, sum: sorted.reduce((total, value) => total + value, 0) };
};

/**
 * Each job once. A rerun's job list repeats the jobs that weren't run again,
 * under new ids with their first start and end times (run 49422525261's
 * second attempt lists all 21 jobs and ran 3), so summing every attempt's
 * list counted those minutes twice. The earliest attempt keeps the job.
 * @template {{ run: number, attempt: number, name: string, started: string | null }} Job
 * @param {Job[]} jobs
 * @returns {Job[]}
 */
export const oncePerRun = (jobs) => {
  const seen = new Set();
  return [...jobs].sort((a, b) => a.attempt - b.attempt).filter((job) => {
    const key = `${job.run} ${job.name} ${job.started}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const plainLog = (text) => text.replace(/\x1b\[[0-9;]*m/g, "").replace(/^\S+Z /gm, "");

/**
 * Why a failed job failed, from its log.
 *
 * A verify job prints one `[verify] ✘ after: web: ...` line naming each check
 * that didn't pass (scripts/lib/verifyChecks.mjs, describeChecks) and, for a
 * check run once, a row in the summary table. A check run three times says
 * how many passed: some but not all is the same commit giving both verdicts.
 * @param {string | null} text the job's log, or null when it couldn't be fetched
 * @returns {{ cause: "checks" | "screens" | "chromium" | "other" | "log not read", checks: { name: string, passed: number | null, of: number | null, why: string }[] }}
 */
export const failureOf = (text) => {
  if (text === null) return { cause: "log not read", checks: [] };
  const log = plainLog(text);
  if (/Chromium could not be installed/.test(log)) return { cause: "chromium", checks: [] };
  const lines = log.split("\n");
  const verdict = lines.find((line) => line.includes("[verify] ✘")) ?? "";
  const checks = new Map();
  // The table has a row a check; a quarantined one's verdict cell says so, and it isn't a failure of the job.
  for (const line of lines) {
    const row = /^\| ([\w-]+) \| (?:web|ios) \| (?:before|after) \| (?:fail|flaky) \| ([^|]*) \|/.exec(line);
    if (!row) continue;
    const marks = [...row[2].trim()];
    checks.set(row[1], { name: row[1], passed: marks.length > 1 ? marks.filter((mark) => mark === "✔").length : null, of: marks.length > 1 ? marks.length : null, why: "" });
  }
  // The same from the verdict line, for a log with no table: only the list of checks that failed, which ends
  // where the quarantined ones ("name flaky (1 of 3 runs passed), owner ...") or the slow ones begin.
  const failedList = /\d+ of \d+ checks (?:failed|flaky): (.*?)(?:; quarantined, not counted:|; near the |$)/.exec(verdict)?.[1] ?? "";
  for (const match of failedList.matchAll(/([a-z][\w-]*)(?: \(flaky\))? \((\d+) of (\d+) runs passed\)/g)) {
    if (!checks.has(match[1])) checks.set(match[1], { name: match[1], passed: Number(match[2]), of: Number(match[3]), why: "" });
  }
  for (const check of checks.values()) {
    // Up to the next ✘, less the name of the check that one belongs to.
    check.why = (new RegExp(`${check.name}(?: #1)?: ✘ ([^✘]{0,140})`).exec(verdict)?.[1] ?? "").replace(/\s+[a-z][\w-]*(?: #\d+)?:\s*$/, "").trim();
  }
  if (checks.size > 0) return { cause: "checks", checks: [...checks.values()] };
  return { cause: /\d+ screens?, \d+ broken|tap target/.test(verdict) ? "screens" : "other", checks: [] };
};

/**
 * Per check: how often it failed, on how many branches, and how often the
 * same commit also passed it (a later attempt of the same job went green, or
 * some of its three runs in a row passed). That last number is the flake
 * count: docs/verification.md, "Same commit, same verdict".
 * @param {{ branch: string, day: string, rerunPassed: boolean, checks: { name: string, passed: number | null, why: string }[] }[]} failures one per failed job
 */
export const flakeTable = (failures) => {
  const rows = new Map();
  for (const failure of failures) {
    for (const check of failure.checks) {
      const row = rows.get(check.name) ?? { name: check.name, failed: 0, bothVerdicts: 0, branches: new Set(), days: new Set(), why: new Map() };
      row.failed += 1;
      if (failure.rerunPassed || (check.passed ?? 0) > 0) row.bothVerdicts += 1;
      row.branches.add(failure.branch);
      row.days.add(failure.day);
      if (check.why) row.why.set(check.why, (row.why.get(check.why) ?? 0) + 1);
      rows.set(check.name, row);
    }
  }
  return [...rows.values()]
    .map((row) => ({
      name: row.name,
      failed: row.failed,
      bothVerdicts: row.bothVerdicts,
      branches: row.branches.size,
      days: [...row.days].sort(),
      why: [...row.why].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "",
    }))
    .sort((a, b) => b.bothVerdicts - a.bothVerdicts || b.failed - a.failed || a.name.localeCompare(b.name));
};

/** A check with both verdicts on this many branches gets a fix job of its own (the orchestrator's lessons, 7 Dec 2026). */
export const FIX_JOB_BRANCHES = 3;

/**
 * One line per run attempt: how it ended, what it cost, and its slowest job.
 * @param {{ id: number, event: string, branch: string, sha: string, attempts: number }} run
 * @param {{ attempt: number, name: string, conclusion: string | null, created: string, started: string | null, completed: string | null }[]} jobs
 */
export const attemptsOf = (run, jobs) =>
  Array.from({ length: run.attempts }, (_, index) => index + 1).map((attempt) => {
    const mine = jobs.filter((job) => job.attempt === attempt && job.conclusion !== "skipped");
    const ran = mine.filter((job) => job.started && job.completed);
    const slowest = ran.map((job) => ({ kind: jobKind(job.name), minutes: minutesBetween(job.started, job.completed) })).sort((a, b) => b.minutes - a.minutes)[0] ?? null;
    return {
      attempt,
      verdict: mine.some((job) => job.conclusion === "cancelled") ? "cancelled" : mine.some((job) => job.conclusion === "failure") ? "failure" : mine.length > 0 && mine.every((job) => job.conclusion === "success") ? "success" : "unfinished",
      runnerMinutes: ran.reduce((total, job) => total + minutesBetween(job.started, job.completed), 0),
      ended: ran.map((job) => job.completed).sort().at(-1) ?? null,
      longestWait: Math.max(0, ...mine.filter((job) => job.started).map((job) => minutesBetween(job.created, job.started))),
      slowest,
    };
  });

const row = (cells) => `| ${cells.join(" | ")} |`;
const whole = (value) => Math.round(value).toLocaleString("en-AU");
const one = (value) => value.toFixed(1);

/**
 * @param {{
 *   since: string,
 *   runs: { id: number, event: string, branch: string, sha: string, attempts: number, mergeOfMain: boolean | null, tries: ReturnType<typeof attemptsOf> }[],
 *   minutes: Record<string, { event: string, kind: string, jobs: number, minutes: number }>,
 *   failures: { cause: string, branch: string, day: string, rerunPassed: boolean, checks: object[] }[],
 *   merges: { pr: number, sha: string, conflicts: string[] }[] | null,
 * }} input
 */
export const renderCiReport = ({ since, runs, minutes, failures, merges }) => {
  const prRuns = runs.filter((run) => run.event === "pull_request");
  const first = prRuns.map((run) => run.tries[0]).filter(Boolean);
  const red = first.filter((attempt) => attempt.verdict === "failure");
  const rerun = prRuns.filter((run) => run.attempts > 1);
  const cameGood = rerun.filter((run) => run.tries.at(-1)?.verdict === "success");
  const waited = spread(rerun.map((run) => minutesBetween(run.tries[0]?.ended, run.tries.at(-1)?.ended)));
  const total = Object.values(minutes).reduce((sum, entry) => sum + entry.minutes, 0);
  const flakes = flakeTable(failures.filter((failure) => failure.cause === "checks"));
  const causes = failures.reduce((count, failure) => ({ ...count, [failure.cause]: (count[failure.cause] ?? 0) + 1 }), {});
  const green = first.filter((attempt) => attempt.verdict === "success");
  const slowestKinds = green.reduce((count, attempt) => (attempt.slowest ? { ...count, [attempt.slowest.kind]: (count[attempt.slowest.kind] ?? 0) + 1 } : count), {});
  const slow = spread(green.map((attempt) => attempt.slowest?.minutes));
  const waits = spread(first.map((attempt) => attempt.longestWait));
  const onMerge = prRuns.filter((run) => run.mergeOfMain);

  const out = [
    `# CI retro: ${runs.length} runs of "Lint, Typecheck & Test" since ${since}`,
    "",
    `- ${prRuns.length} runs on pull requests, ${runs.length - prRuns.length} on \`main\`; ${whole(total)} runner-minutes in all.`,
    `- ${red.length} of ${first.length} pull-request runs went red on their first attempt; ${first.filter((attempt) => attempt.verdict === "cancelled").length} were cancelled by a newer push.`,
    `- ${rerun.length} runs were rerun, and ${cameGood.length} of them passed with no new commit. From the first red to the last verdict: median ${one(waited.median)} min, 9 in 10 within ${one(waited.p90)}, ${whole(waited.sum)} min in all.`,
    `- A green run's slowest job: median ${one(slow.median)} min, 9 in 10 within ${one(slow.p90)}. The longest any job of a run waited for a runner: median ${one(waits.median)} min, 9 in 10 within ${one(waits.p90)}.`,
    ...(onMerge.length > 0
      ? [`- ${onMerge.length} pull-request runs were on a head that is a merge of \`main\`: ${whole(onMerge.reduce((sum, run) => sum + run.tries.reduce((all, attempt) => all + attempt.runnerMinutes, 0), 0))} runner-minutes.`]
      : []),
    "",
    "## Runner-minutes",
    "",
    row(["On", "Job", "Jobs", "Minutes", "Share"]),
    row(["---", "---", "---", "---", "---"]),
    ...Object.values(minutes)
      .sort((a, b) => b.minutes - a.minutes)
      .filter((entry) => entry.minutes >= 1)
      .map((entry) => row([entry.event === "pull_request" ? "PRs" : "main", entry.kind, whole(entry.jobs), whole(entry.minutes), `${Math.round((100 * entry.minutes) / total)}%`])),
    "",
    "## Checks that failed",
    "",
    `Failed jobs by cause: ${Object.entries(causes).map(([cause, count]) => `${cause} ${count}`).join(", ") || "none"}.${causes["log not read"] ? ` **${causes["log not read"]} failed job(s) had no log to read, so the table below is short by up to that many.**` : ""} "Both verdicts" counts the failures where the same commit also passed the check: a rerun of the job went green, or some of its three runs in a row did. A check with both verdicts on ${FIX_JOB_BRANCHES} or more branches is marked: fix it or quarantine it by name (docs/verification.md, "Same commit, same verdict").`,
    "",
  ];
  if (flakes.length === 0) out.push("None.");
  else {
    out.push(row(["Check", "Failed", "Both verdicts", "Branches", "Days", "Most often"]), row(["---", "---", "---", "---", "---", "---"]));
    for (const flake of flakes) {
      const marked = flake.bothVerdicts > 0 && flake.branches >= FIX_JOB_BRANCHES;
      out.push(row([marked ? `**${flake.name}**` : flake.name, flake.failed, flake.bothVerdicts, flake.branches, flake.days.map((day) => day.slice(5)).join(", "), flake.why.replace(/\|/g, "\\|") || "-"]));
    }
  }
  out.push("", "## A green run's slowest job", "", Object.entries(slowestKinds).sort((a, b) => b[1] - a[1]).map(([kind, count]) => `${kind}: ${count}`).join("; ") || "No green runs.");
  if (merges) {
    const conflicted = merges.filter((merge) => merge.conflicts.length > 0);
    const files = new Map();
    for (const merge of conflicted) for (const file of merge.conflicts) files.set(file, (files.get(file) ?? 0) + 1);
    out.push(
      "",
      "## Merges of `main` into a pull request",
      "",
      `${merges.length} on ${new Set(merges.map((merge) => merge.pr)).size} merged PRs: ${merges.length - conflicted.length} merged cleanly (nothing made them necessary: \`main\` doesn't require an up-to-date branch) and ${conflicted.length} had conflicts. Each one starts a run.`,
    );
    if (conflicted.length > 0) {
      out.push("", row(["File", "Merges it conflicted in"]), row(["---", "---"]), ...[...files].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([file, count]) => row([`\`${file}\``, count])));
    }
  }
  return `${out.join("\n")}\n`;
};

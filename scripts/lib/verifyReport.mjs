// The machine-readable record of one verify run (report.json), the summary
// a person reads (summary.md), and the history of check results across runs.
import { blocking, describeChecks } from "./verifyChecks.mjs";

export const REPORT_SCHEMA = 1;

/** A run passes when no step failed and no check that counts fell short of a pass. */
export const runVerdict = ({ steps, checks }) => (steps.some((s) => s.status === "fail") || blocking(checks).length > 0 ? "fail" : "pass");

const MARK = { pass: "✔ pass", fail: "✘ fail", warn: "⚠ warning", skip: "– not run" };
const cell = (text) => String(text ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");

export const summaryMarkdown = (report) => {
  const { plan, steps, checks } = report;
  const lines = [
    `# verify: ${plan.tier}, ${report.verdict === "pass" ? "passed" : "failed"}`,
    "",
    `Commit ${report.commit.slice(0, 10)}${report.dirty ? " plus uncommitted changes" : ""} on ${report.branch}, against ${report.base} at ${report.mergeBase.slice(0, 7)}.`,
    ...(report.repeat > 1 ? [`Each check ran ${report.repeat} times in a row; a check that passed only some of them counts as failed (flaky).`] : []),
    "",
    ...plan.reasons.map((reason) => `- because ${reason}`),
    ...(plan.unmapped.length ? ["", "Unmapped files (add them to scripts/verify/feature-map.json):", ...plan.unmapped.map((f) => `- \`${f}\``)] : []),
    "",
    "| Step | Result | Time | Detail |",
    "| --- | --- | --- | --- |",
    ...steps.map((s) => `| ${s.name} | ${MARK[s.status]} | ${s.seconds ?? "-"}s | ${cell(s.detail)} |`),
  ];
  if (checks.length > 0) {
    lines.push(
      "",
      "| Check | Platform | Phase | Verdict | Runs | Slowest |",
      "| --- | --- | --- | --- | --- | --- |",
      ...checks.map((c) => `| ${c.name} | ${c.platform} | ${c.phase} | ${c.quarantine ? `${c.verdict}, quarantined (${cell(c.quarantine.owner)})` : c.verdict} | ${c.runs.map((run) => (run.ok ? "✔" : "✘")).join("")} | ${c.slowestSeconds}s${c.nearLimit ? " ⚠ near limit" : ""} |`)
    );
    const detail = describeChecks(checks).split("\n").slice(1);
    if (detail.length > 0) lines.push("", "Why checks failed:", "", ...detail.map((line) => `- ${line}`));
  }
  const screens = report.screens ?? [];
  const notSame = screens.filter((r) => r.verdict !== "same");
  if (screens.length > 0) {
    lines.push("", `Before and after compared pixel by pixel: ${screens.length - notSame.length} of ${screens.length} screens the same.`);
    if (notSame.length > 0) {
      lines.push(
        "",
        "| Screen | Verdict | Pixels changed | Diff |",
        "| --- | --- | --- | --- |",
        ...notSame.map((r) => `| ${r.platform} \`${r.name}\` | ${VISUAL[r.verdict]}${r.reason ? ` (${cell(r.reason)})` : ""} | ${r.ratio === null ? "-" : `${(r.ratio * 100).toFixed(2)}%`} | ${r.diff ? `\`${r.diff}\`` : "-"} |`)
      );
    }
  }
  const cleanup = report.cleanup ?? [];
  if (cleanup.length > 0) lines.push("", "Disk given back:", "", ...cleanup.map((line) => `- ${line}`));
  return `${lines.join("\n")}\n`;
};

const VISUAL = {
  changed: "changed (the diff reaches it)",
  unexpected: "✘ changed (the diff doesn't reach it)",
  noisy: "noisy",
  new: "new",
  gone: "gone",
};

/** What history keeps of a run: enough to tell a flaky check from a broken one. */
export const historyEntry = (report) => ({
  schema: REPORT_SCHEMA,
  commit: report.commit,
  dirty: report.dirty,
  branch: report.branch,
  finishedAt: report.finishedAt,
  verdict: report.verdict,
  checks: report.checks.map(({ name, platform, phase, runs }) => ({ name, platform, phase, runs: runs.map(({ ok, seconds }) => ({ ok, seconds })) })),
});

/**
 * Per check and platform across runs: how many times it ran and passed, and
 * on how many commits it both passed and failed. Only runs of a clean tree
 * count towards that: the same commit with different results is flakiness,
 * not a change.
 */
export const summarizeHistory = (entries) => {
  const rows = new Map();
  for (const entry of [...entries].sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))) {
    for (const check of entry.checks) {
      const key = `${check.name}\t${check.platform}`;
      const row = rows.get(key) ?? { name: check.name, platform: check.platform, runs: 0, passed: 0, slowestSeconds: 0, lastFailure: null, commits: new Map() };
      for (const run of check.runs) {
        row.runs++;
        if (run.ok) row.passed++;
        else row.lastFailure = { at: entry.finishedAt, commit: entry.commit };
        row.slowestSeconds = Math.max(row.slowestSeconds, run.seconds);
        if (!entry.dirty) {
          const seen = row.commits.get(entry.commit) ?? new Set();
          seen.add(run.ok);
          row.commits.set(entry.commit, seen);
        }
      }
      rows.set(key, row);
    }
  }
  return [...rows.values()]
    .map(({ commits, ...row }) => ({ ...row, flakyCommits: [...commits.values()].filter((seen) => seen.size === 2).length, commits: commits.size }))
    .sort((a, b) => b.runs - b.passed - (a.runs - a.passed) || a.name.localeCompare(b.name) || a.platform.localeCompare(b.platform));
};

export const formatHistory = (rows) => {
  if (rows.length === 0) return "No check results recorded yet.";
  const table = [
    ["check", "platform", "runs", "failed", "flaky on", "slowest", "last failure"],
    ...rows.map((r) => [
      r.name,
      r.platform,
      String(r.runs),
      `${r.runs - r.passed} (${Math.round((100 * (r.runs - r.passed)) / r.runs)}%)`,
      `${r.flakyCommits} of ${r.commits} commits`,
      `${r.slowestSeconds}s`,
      r.lastFailure ? `${r.lastFailure.at.slice(0, 16)} ${r.lastFailure.commit.slice(0, 7)}` : "-",
    ]),
  ];
  const widths = table[0].map((_, i) => Math.max(...table.map((row) => row[i].length)));
  return table.map((row) => row.map((value, i) => value.padEnd(widths[i])).join("  ").trimEnd()).join("\n");
};

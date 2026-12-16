#!/usr/bin/env node
// Measures how long each Verify web check takes on CI, from the "verify-web-report" artifact of recent pull-request
// runs, and prints a fresh CHECK_SECONDS table for scripts/lib/verifyCi.mjs (or writes it there with --write).
// Refresh it when the slowest check shard keeps running minutes past the others, or after a batch of new checks.
//
//   node scripts/check-seconds.mjs --days 3 [--write]
//
// Read-only on GitHub: it lists runs and downloads one small artifact (about 8 KB) from each.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkMedians, formatTable, replaceTable, shardError, tableEntries } from "./lib/checkSeconds.mjs";
import { CHECK_SECONDS, USUAL_CHECK_SECONDS } from "./lib/verifyCi.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? null : process.argv[index + 1];
};
const days = Number(arg("--days") ?? 3);
if (!Number.isFinite(days) || days <= 0) {
  console.error("usage: node scripts/check-seconds.mjs [--days N] [--write]");
  process.exit(2);
}
const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
const gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] });

const ids = gh(["run", "list", "--workflow", "ci.yml", "--event", "pull_request", "--created", `>=${since}`, "--limit", "1000", "--json", "databaseId,conclusion", "--jq", '.[] | select(.conclusion == "success" or .conclusion == "failure") | .databaseId'])
  .split("\n")
  .filter(Boolean);
console.error(`${ids.length} finished pull-request runs since ${since}; reading their Verify web reports...`);
const dir = mkdtempSync(join(tmpdir(), "check-seconds-"));
const reports = [];
try {
  for (const id of ids) {
    try {
      gh(["run", "download", id, "-n", "verify-web-report", "-D", join(dir, id)]);
      reports.push(JSON.parse(readFileSync(join(dir, id, "report.json"), "utf8")));
    } catch {
      // A run with no screens or checks uploads no report.
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// `gh run list` gives the newest run first, so the reports are newest first, as checkMedians wants.
const medians = checkMedians(reports);
// Only checks that still have a file: a deleted or renamed one leaves the table.
const exists = new Set(readdirSync(new URL("./verify/checks/", import.meta.url)).filter((file) => file.endsWith(".web.mjs")).map((file) => file.replace(/\.web\.mjs$/, "")));
const fresh = Object.fromEntries(tableEntries(medians, { usual: USUAL_CHECK_SECONDS }).filter(([name]) => exists.has(name)));
// A check with too few rows here keeps its old number rather than falling back to the usual.
const kept = Object.fromEntries(Object.entries(CHECK_SECONDS).filter(([name]) => !(name in medians) && exists.has(name)));
const table = { ...kept, ...fresh };
const rows = reports.reduce((sum, report) => sum + (report.checks ?? []).length, 0);
const block = formatTable(tableEntries(table, { usual: USUAL_CHECK_SECONDS, off: 0 }), { measured: `each check's median of its newest 10 passing runs in ${reports.length} PR runs since ${since} (${rows} rows), node scripts/check-seconds.mjs` });
console.log(block);
console.error(`a shard's checks against the table's sum, median: ${shardError(reports, CHECK_SECONDS, USUAL_CHECK_SECONDS)} s off now, ${shardError(reports, table, USUAL_CHECK_SECONDS)} s with this table`);
if (process.argv.includes("--write")) {
  const url = new URL("./lib/verifyCi.mjs", import.meta.url);
  writeFileSync(url, replaceTable(readFileSync(url, "utf8"), block));
  console.error("written to scripts/lib/verifyCi.mjs");
}

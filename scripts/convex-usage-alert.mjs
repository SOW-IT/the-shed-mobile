#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { postToChat } from "./lib/chatCards.mjs";
import { usageMessage } from "./lib/chatMessages.mjs";
import { databaseBandwidthByDeployment, databaseIoFromCurrentUsage, deploymentFromDeployKey } from "./lib/usageRows.mjs";

const GB = 1024 ** 3;
const PLAN_DATABASE_BANDWIDTH_GB = Number(process.env.CONVEX_PLAN_DB_BANDWIDTH_GB || 1);
const PLAN_FILE_STORAGE_GB = Number(process.env.CONVEX_PLAN_FILE_STORAGE_GB || 1);
const WARN_AT = Number(process.env.CONVEX_USAGE_WARN_RATIO || 0.7);
const BILLING_DAY = Number(process.env.CONVEX_BILLING_DAY || 4);
const TEAM_ID = process.env.CONVEX_TEAM_ID || "519695";
const PROJECT_ID = process.env.CONVEX_PROJECT_ID || "2236890";
const FUNCTION_USAGE_QUERY_ID =
  process.env.CONVEX_FUNCTION_USAGE_QUERY_ID || "76c86baa-418e-4d7f-ac21-46f397030595";

const token = process.env.CONVEX_ACCESS_TOKEN;
const deployKeys = [process.env.CONVEX_DEPLOY_KEY, process.env.CONVEX_DEPLOY_KEY_DEV]
  .map((key) => key?.trim())
  .filter(Boolean);
const dryRun = process.argv.includes("--dry-run");
const repoSecretsUrl = `${process.env.GITHUB_SERVER_URL || "https://github.com"}/${
  process.env.GITHUB_REPOSITORY || "SOW-IT/the-shed-mobile"
}/settings/secrets/actions`;

// The job summary is what someone opening the failed run sees first.
const summary = (markdown) => {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
};

const fail = (message, details = []) => {
  console.error(`::error::${message}`);
  for (const line of details) console.error(line);
  summary([`## Convex usage check failed`, "", message, "", ...details].join("\n"));
  process.exit(1);
};

if (!token && deployKeys.length === 0) {
  fail("Neither CONVEX_DEPLOY_KEY nor CONVEX_ACCESS_TOKEN is set, so there is no way to read Convex usage.", [
    `Add one of these repository secrets at ${repoSecretsUrl}:`,
    "- `CONVEX_DEPLOY_KEY`: the production deploy key (Convex dashboard → production deployment → Settings → URL & Deploy Key). It reads this calendar month's database I/O.",
    "- `CONVEX_ACCESS_TOKEN`: a team access token (https://dashboard.convex.dev/team/settings/access-tokens). It reads the whole team's usage for the billing period.",
  ]);
}

const isoDate = (date) => date.toISOString().slice(0, 10);

const billingWindow = (now) => {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), BILLING_DAY));
  if (start > now) start.setUTCMonth(start.getUTCMonth() - 1);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { start, end };
};

const fetchFunctionUsage = async (from, to) => {
  const url = new URL(`https://api.convex.dev/api/dashboard/teams/${TEAM_ID}/usage/query`);
  url.searchParams.set("queryId", FUNCTION_USAGE_QUERY_ID);
  url.searchParams.set("projectId", PROJECT_ID);
  url.searchParams.set("from", from);
  url.searchParams.set("to", to);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Origin: "https://dashboard.convex.dev" },
  });
  if (!response.ok) {
    throw new Error(`Usage query failed: HTTP ${response.status} ${await response.text()}`);
  }
  const rows = await response.json();
  if (!Array.isArray(rows) || (rows.length > 0 && !Array.isArray(rows[0]))) {
    throw new Error("Usage query returned an unexpected shape; the dashboard API may have changed.");
  }
  return rows;
};


// Convex Deployment API, beta: GET {deployment}/api/v1/get_current_usage
// (https://docs.convex.dev/deployment-api/get-current-usage). Takes a deploy
// key and reports the UTC calendar month, one deployment per key.
const fetchCurrentUsage = async (deployKey) => {
  const deployment = deploymentFromDeployKey(deployKey);
  if (!deployment) throw new Error("A deploy key isn't in the <type>:<deployment>|<secret> form, so its deployment is unknown.");
  const response = await fetch(`https://${deployment}.convex.cloud/api/v1/get_current_usage`, {
    headers: { Authorization: `Convex ${deployKey}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(
      `get_current_usage on ${deployment} failed: HTTP ${[response.status, (await response.text()).slice(0, 300)].join(" ").trim()}.` +
        (response.status === 401 || response.status === 403 || response.status === 404
          ? ` The deploy key may lack the deployment:usage:view permission, or the beta endpoint isn't on this deployment. A team access token as CONVEX_ACCESS_TOKEN (${repoSecretsUrl}) reads the billing-period usage instead.`
          : "")
    );
  }
  return { deployment, ...databaseIoFromCurrentUsage(await response.json(), GB) };
};

const calendarMonth = (now) => ({
  start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
  end: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
});

// With a team token: the whole team, over the billing period. Without one:
// each deployment we hold a deploy key for, over the calendar month.
const readBandwidth = async (now) => {
  if (token) {
    const window = billingWindow(now);
    const rows = await fetchFunctionUsage(isoDate(window.start), isoDate(now));
    return { ...window, label: "Billing period", bandwidth: databaseBandwidthByDeployment(rows), notes: [] };
  }
  const window = calendarMonth(now);
  const bandwidth = new Map();
  const notes = [];
  for (const key of deployKeys) {
    const usage = await fetchCurrentUsage(key);
    bandwidth.set(usage.deployment, usage.bytes);
    if (!usage.complete) notes.push(`${usage.deployment}'s usage history is still loading (${usage.seedStatus}), so its figure may be low.`);
  }
  notes.push(
    "Read with deploy keys, so this covers only " +
      [...bandwidth.keys()].join(" and ") +
      " over the UTC calendar month. Add CONVEX_ACCESS_TOKEN for the whole team over the billing period."
  );
  return { ...window, label: "Calendar month (UTC)", bandwidth, notes };
};

const FILE_LIST_LIMIT = 8000;

const productionFileStorage = () => {
  if (!process.env.CONVEX_DEPLOY_KEY) return null;
  const out = execFileSync(
    "npx",
    ["convex", "data", "_storage", "--prod", "--limit", String(FILE_LIST_LIMIT), "--format", "jsonl"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
  );
  let bytes = 0;
  let files = 0;
  for (const line of out.split("\n")) {
    if (!line.trim()) continue;
    bytes += Number(JSON.parse(line).size) || 0;
    files++;
  }
  return { bytes, files, truncated: files >= FILE_LIST_LIMIT };
};

const gb = (bytes) => (bytes / GB).toFixed(2);

const run = async () => {
  const now = new Date();
  const { start, end, label, bandwidth, notes } = await readBandwidth(now);
  const bandwidthTotal = [...bandwidth.values()].reduce((a, b) => a + b, 0);
  const storage = productionFileStorage();
  const daysIn = Math.max(1, Math.round((now - start) / 86_400_000));
  const daysTotal = Math.round((end - start) / 86_400_000);
  const projectedBandwidth = (bandwidthTotal / daysIn) * daysTotal;

  const lines = [
    `${label} ${isoDate(start)} to ${isoDate(end)}, day ${daysIn} of ${daysTotal}.`,
    `Database bandwidth: ${gb(bandwidthTotal)} GB of ${PLAN_DATABASE_BANDWIDTH_GB} GB` +
      ` (${[...bandwidth.entries()].map(([d, b]) => `${d} ${gb(b)}`).join(", ")}),` +
      ` on track for ${gb(projectedBandwidth)} GB.`,
    storage === null
      ? "Production files: not measured (no CONVEX_DEPLOY_KEY)."
      : `Production files: ${storage.truncated ? "at least " : ""}${gb(storage.bytes)} GB in ${storage.files} file(s). The plan's ${PLAN_FILE_STORAGE_GB} GB file storage is team-wide and also counts dev and backups, so treat this as a lower bound.`,
    ...notes,
  ];
  const warnings = [];
  if (bandwidthTotal >= WARN_AT * PLAN_DATABASE_BANDWIDTH_GB * GB) warnings.push("database bandwidth used");
  if (projectedBandwidth >= PLAN_DATABASE_BANDWIDTH_GB * GB) warnings.push("database bandwidth projected over the plan");
  if (storage !== null && storage.bytes >= WARN_AT * PLAN_FILE_STORAGE_GB * GB) {
    warnings.push("production files alone near the team file storage allowance");
  }

  const text = lines.join("\n");
  console.log(text);
  if (warnings.length > 0) console.log(`::warning::Convex usage: ${warnings.join("; ")}`);
  summary(
    [
      warnings.length > 0 ? `## Convex usage warning: ${warnings.join("; ")}` : "## Convex usage",
      "",
      ...lines.map((line) => `- ${line}`),
    ].join("\n")
  );

  const always = process.env.CONVEX_USAGE_ALWAYS_POST === "true";
  if (warnings.length > 0 || always) {
    const result = await postToChat({
      post: usageMessage({
        period: { label, start: isoDate(start), end: isoDate(end), day: daysIn, days: daysTotal },
        bandwidth,
        bandwidthTotal,
        projectedBandwidth,
        planBandwidthGb: PLAN_DATABASE_BANDWIDTH_GB,
        storage,
        planStorageGb: PLAN_FILE_STORAGE_GB,
        warnings,
        usageUrl: "https://dashboard.convex.dev",
      }),
      dryRun,
      what: "the Convex usage report",
    });
    if (result === "failed") throw new Error("Google Chat post failed.");
    // A warning nobody hears is the silent green this check exists to avoid.
    if (result === "skipped" && warnings.length > 0) {
      fail(`Convex usage warning (${warnings.join("; ")}), and GOOGLE_CHAT_WEBHOOK_URL isn't set, so nobody was told.`, [
        `Add GOOGLE_CHAT_WEBHOOK_URL at ${repoSecretsUrl}.`,
      ]);
    }
  }
  if (warnings.length > 0 && process.env.CONVEX_USAGE_FAIL_ON_WARNING === "true") process.exit(2);
};

run().catch((error) => fail(error instanceof Error ? error.message : String(error)));

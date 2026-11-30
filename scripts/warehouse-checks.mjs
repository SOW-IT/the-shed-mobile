#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { postToChat } from "./lib/chatCards.mjs";
import { warehouseMessage } from "./lib/chatMessages.mjs";
import { jsonPayload } from "./lib/convexExportToBigQuery.mjs";
import { REPORT_VIEWS } from "./lib/convexWarehouseReports.mjs";
import { compareWarehouse } from "./lib/warehouseChecks.mjs";

const arg = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1];
};

const project = arg("project", process.env.GCP_PROJECT || "theshedsow");
const dataset = arg("dataset", process.env.BQ_DATASET || "convex_production");
const warehouse = arg("warehouse", process.env.BQ_WAREHOUSE_DATASET || "convex_warehouse");
const location = arg("location", process.env.BQ_LOCATION || "australia-southeast1");
const bucket = arg("bucket", process.env.GCS_BACKUP_BUCKET || "");
const statePath = arg("state", "warehouse-checks-latest.json");
const DROP_RATIO = Number(process.env.WAREHOUSE_DROP_RATIO || 0.2);
const stateObject = bucket ? `gs://${bucket}/convex/production/checks/latest.json` : null;

const sh = (cmd, args, allowFail = false) => {
  try {
    return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    if (allowFail) return null;
    throw error;
  }
};

const bqJson = (sql) => {
  const output = sh("bq", ["--project_id", project, "--location", location, "query", "--use_legacy_sql=false", "--format=json", "--max_rows=10000", sql]);
  try {
    return JSON.parse(jsonPayload(output) || "[]");
  } catch (error) {
    throw new Error(`bq query printed something that is not JSON (${error.message}):\n${output}`);
  }
};

const rowCounts = () => {
  const rows = bqJson(`SELECT table_id, row_count FROM \`${project}.${dataset}.__TABLES__\``);
  return Object.fromEntries(rows.map((r) => [r.table_id, Number(r.row_count)]));
};

const viewsPresent = () => {
  const rows = bqJson(`SELECT table_name FROM \`${project}.${warehouse}.INFORMATION_SCHEMA.VIEWS\``);
  return new Set(rows.map((r) => r.table_name));
};

const previousState = () => {
  if (stateObject) sh("gcloud", ["storage", "cp", stateObject, statePath], true);
  return existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : null;
};

const saveState = (state) => {
  writeFileSync(statePath, JSON.stringify(state, null, 2));
  if (stateObject) sh("gcloud", ["storage", "cp", statePath, stateObject]);
};

const run = async () => {
  const counts = rowCounts();
  const views = viewsPresent();
  const previous = previousState();
  const { problems, notes } = compareWarehouse({
    counts,
    previousCounts: previous?.counts,
    views,
    reportViews: REPORT_VIEWS,
    dataset,
    warehouse,
    dropRatio: DROP_RATIO,
  });

  const summary = [
    `${Object.keys(counts).length} tables in ${dataset}, ${views.size} views in ${warehouse}.`,
    ...Object.entries(counts)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([table, n]) => `${table}: ${n}${previous?.counts?.[table] !== undefined ? ` (was ${previous.counts[table]})` : ""}`),
  ].join("\n");
  console.log(summary);

  for (const note of notes) console.log(`Note (not a problem): ${note.text}`);
  // A passing run moves the baseline on, so a log that shrank is compared
  // with this week next time, not with the week before it shrank.
  if (problems.length === 0) saveState({ checkedAt: new Date().toISOString(), counts });
  if (problems.length > 0) {
    console.log(`Warehouse checks found ${problems.length} problem(s):\n${problems.map((p) => `- ${p.text}`).join("\n")}`);
  } else {
    console.log("Warehouse checks passed.");
  }
  if (problems.length > 0 || notes.length > 0) {
    await postToChat({
      post: warehouseMessage({ problems, notes, dataset, runUrl: process.env.RUN_URL }),
      dryRun: process.argv.includes("--dry-run"),
      what: problems.length > 0 ? "the warehouse check problems" : "the warehouse check notes",
    });
  }
  if (problems.length > 0) process.exit(2);
};

run().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

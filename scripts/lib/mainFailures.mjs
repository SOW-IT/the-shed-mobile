import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { brokenLine } from "./sweepVerdict.mjs";
import { blocking } from "./verifyChecks.mjs";

const resultsIn = (file) => {
  try {
    const results = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(results) ? results : null;
  } catch {
    return null;
  }
};

export const brokenScreens = (dir) => {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .sort()
    .flatMap((shard) => {
      const results = resultsIn(join(dir, shard, "sweep/results.json"));
      return results ? results.filter((result) => result.bad).map(brokenLine) : [`${shard}: it stopped before it finished its screens`];
    });
};

const firstWhy = (check) => String(check.runs.findLast((run) => !run.ok)?.why ?? "no reason given").replace(/\s+/g, " ").trim();

export const failedChecks = (report) => {
  if (!report) return [];
  const failed = blocking(report.checks ?? []).map((check) => `${check.name}: ${firstWhy(check)}`);
  const silent = (report.shards ?? []).filter((shard) => shard.verdict === "missing").map((shard) => `${shard.id}: it left no report`);
  return [...failed, ...silent];
};

const DATABASE_BANDWIDTH_COLUMN = 5;
const DEPLOYMENT_COLUMN = 12;

const bytesOf = (raw) => {
  if (typeof raw === "number") return raw;
  if (typeof raw === "string" && raw.trim() !== "") return Number(raw);
  return Number.NaN;
};

export const databaseBandwidthByDeployment = (rows) => {
  const totals = new Map();
  rows.forEach((row, index) => {
    const deployment = Array.isArray(row) ? row[DEPLOYMENT_COLUMN] : undefined;
    const bytes = Array.isArray(row) ? bytesOf(row[DATABASE_BANDWIDTH_COLUMN]) : Number.NaN;
    if (typeof deployment !== "string" || deployment.trim() === "" || !Number.isFinite(bytes) || bytes < 0) {
      throw new Error(
        `Usage row ${index} has no usable deployment or bandwidth (${JSON.stringify(row).slice(0, 200)}); the dashboard API may have changed.`
      );
    }
    const key = deployment.trim();
    totals.set(key, (totals.get(key) ?? 0) + bytes);
  });
  return totals;
};

// A deploy key is "<type>:<deployment name>|<secret>", e.g. "prod:happy-animal-123|...".
// Returns the deployment name, or null when the key doesn't have that shape.
export const deploymentFromDeployKey = (key) => {
  const match = /^(?:prod|dev|preview):([a-z0-9-]+)\|/.exec(String(key ?? "").trim());
  return match ? match[1] : null;
};

// GET {deployment}/api/v1/get_current_usage (Convex Deployment API, beta).
// "databaseIoGb" is the Database I/O metric, the plan's database bandwidth;
// "current_month" is the UTC calendar month so far, in GB. Returns bytes.
export const databaseIoFromCurrentUsage = (body, gbInBytes = 1024 ** 3) => {
  const metric = body?.metrics?.databaseIoGb;
  const gigabytes = metric?.usage?.current_month;
  if (metric?.unit !== "GB" || typeof gigabytes !== "number" || !Number.isFinite(gigabytes) || gigabytes < 0) {
    throw new Error(
      `get_current_usage has no usable databaseIoGb (${JSON.stringify(body).slice(0, 200)}); the beta API may have changed.`
    );
  }
  return { bytes: gigabytes * gbInBytes, complete: body.seedStatus === "complete", seedStatus: String(body.seedStatus) };
};

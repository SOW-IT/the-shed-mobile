// One row of the dashboard's usage query: [team, function, project, calls, database bytes written, database bytes read,
// …, deployment, …] (docs/convex-reads-2026-10-21.md, "How this was measured"). Convex bills database I/O as both.
const FUNCTION_COLUMN = 1;
const CALLS_COLUMN = 3;
const WRITE_COLUMN = 4;
const READ_COLUMN = 5;
const DEPLOYMENT_COLUMN = 12;

const numberOf = (raw) => {
  if (typeof raw === "number") return raw;
  if (typeof raw === "string" && raw.trim() !== "") return Number(raw);
  return Number.NaN;
};
const isCount = (value) => Number.isFinite(value) && value >= 0;

const readRow = (row, index) => {
  const cells = Array.isArray(row) ? row : [];
  const deployment = cells[DEPLOYMENT_COLUMN];
  const read = numberOf(cells[READ_COLUMN]);
  const written = numberOf(cells[WRITE_COLUMN]);
  // A number where the deployment's name should be means a column was added or taken out before it.
  const named = typeof deployment === "string" && deployment.trim() !== "" && Number.isNaN(Number(deployment));
  if (!named || !isCount(read) || !isCount(written)) {
    throw new Error(
      `Usage row ${index} has no usable deployment or bandwidth (${JSON.stringify(row).slice(0, 200)}); the dashboard API may have changed.`
    );
  }
  // Only the list of functions shows these two, so a row without them still counts.
  const calls = numberOf(cells[CALLS_COLUMN]);
  return { deployment: deployment.trim(), name: String(cells[FUNCTION_COLUMN] || "(no name)"), calls: isCount(calls) ? calls : 0, read, written };
};

/** Database bytes read and written, by deployment. */
export const databaseBandwidthByDeployment = (rows) => {
  const totals = new Map();
  rows.forEach((row, index) => {
    const { deployment, read, written } = readRow(row, index);
    totals.set(deployment, (totals.get(deployment) ?? 0) + read + written);
  });
  return totals;
};

/** Left out of the list, which is public with this repo's logs: how often grievances are used is nobody else's business. */
const UNLISTED = /^grievances\b/;

/** The functions that moved the most database bytes, most first: what to look at when the total is too high. */
export const topFunctions = (rows, limit) => {
  const byName = new Map();
  rows.forEach((row, index) => {
    const { deployment, name, calls, read, written } = readRow(row, index);
    const key = `${deployment} ${name}`;
    const sum = byName.get(key) ?? { deployment, name, calls: 0, read: 0, written: 0 };
    byName.set(key, { ...sum, calls: sum.calls + calls, read: sum.read + read, written: sum.written + written });
  });
  return [...byName.values()].filter(({ name }) => !UNLISTED.test(name)).sort((a, b) => b.read + b.written - (a.read + a.written)).slice(0, limit);
};

/** A name as it can stand in the job's log and in a table cell: a line break could start a workflow command, and | a new cell. */
const plain = (name) => name.replace(/[^\w./:$ -]/g, "?");

const mb = (bytes) => (bytes / 1024 ** 2).toFixed(1);

/** topFunctions as a markdown table, with each one's share of `total` bytes. */
export const topFunctionsTable = (functions, total) => [
  "| Function | Deployment | Calls | MB read | MB written | Share | KB a call |",
  "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
  ...functions.map(({ deployment, name, calls, read, written }) => {
    const bytes = read + written;
    const share = total > 0 ? `${((100 * bytes) / total).toFixed(1)}%` : "-";
    return `| ${plain(name)} | ${plain(deployment)} | ${calls} | ${mb(read)} | ${mb(written)} | ${share} | ${calls > 0 ? (bytes / calls / 1024).toFixed(1) : "-"} |`;
  }),
];

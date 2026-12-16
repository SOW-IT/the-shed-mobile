// Refreshes verifyCi.mjs's CHECK_SECONDS from Verify web's own reports (scripts/check-seconds.mjs). The split deals
// checks into shards by those seconds, and they drift as checks are added and changed: on 14-17 Dec 2026 the table
// still said 30 s for plains-map-layouts (it took 173-189) and 220 for plains-crystal-spider (137), and its sum for a
// shard was a median 62 s off what the shard's checks took.

/** The middle value (the upper one of an even count). */
export const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

/**
 * Each check's median seconds in Verify web reports (report.json's `checks`), `reports` newest first: passing rows of a
 * check run once, so a failure's timeout or a changed check's three runs don't count. Only its newest `recent` rows
 * count, so a check that got slower moves within a day: over a 3-day window spot-on still read 60 s on 17 Dec, a day
 * after it went to 133-181 (Fable on #987). Only checks with at least `minRows` rows.
 */
export const checkMedians = (reports, { minRows = 3, recent = 10 } = {}) => {
  const rows = new Map();
  for (const report of reports) {
    for (const check of report.checks ?? []) {
      if (check.verdict !== "pass" || check.runs?.length !== 1 || !Number.isFinite(check.slowestSeconds)) continue;
      const seen = rows.get(check.name) ?? [];
      if (seen.length < recent) rows.set(check.name, [...seen, check.slowestSeconds]);
    }
  }
  return Object.fromEntries([...rows].filter(([, seconds]) => seconds.length >= minRows).map(([name, seconds]) => [name, median(seconds)]));
};

/** The checks worth listing: those `off` seconds or more from the usual, slowest first (ties by name). */
export const tableEntries = (medians, { usual, off = 15 }) =>
  Object.entries(medians)
    .filter(([, seconds]) => Math.abs(seconds - usual) >= off)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

const key = (name) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name));

/** The table as verifyCi.mjs writes it: a line saying where the numbers came from, then the object, lines under `width`. */
export const formatTable = (entries, { measured, width = 120 }) => {
  const lines = [];
  let line = "";
  for (const [name, seconds] of entries) {
    const item = `${key(name)}: ${seconds},`;
    if (line && 2 + line.length + 1 + item.length > width) {
      lines.push(`  ${line}`);
      line = item;
    } else line = line ? `${line} ${item}` : item;
  }
  if (line) lines.push(`  ${line}`);
  return [`// Measured: ${measured}.`, "export const CHECK_SECONDS = {", ...lines, "};"].join("\n");
};

const TABLE = /(?:\/\/ Measured: [^\n]*\n)?(?:export )?const CHECK_SECONDS = \{\n[\s\S]*?\n\};/g;

/** verifyCi.mjs's source with its table replaced by `block`. Throws unless the table is there exactly once. */
export const replaceTable = (source, block) => {
  const found = source.match(TABLE) ?? [];
  if (found.length !== 1) throw new Error(`expected one CHECK_SECONDS table in verifyCi.mjs, found ${found.length}`);
  return source.replace(TABLE, () => block);
};

/** How far a table's sum for each passing check shard is from what its checks took: the median, in seconds. */
export const shardError = (reports, table, usual) => {
  const errors = [];
  for (const report of reports) {
    const took = new Map((report.checks ?? []).map((check) => [check.name, check.slowestSeconds]));
    for (const shard of report.shards ?? []) {
      if (!/^checks-\d+$/.test(shard.id) || shard.verdict !== "pass") continue;
      const names = shard.name.replace(/^checks: /, "").split(", ");
      if (!names.every((name) => took.has(name))) continue;
      const guess = names.reduce((sum, name) => sum + (table[name] ?? usual), 0);
      errors.push(Math.abs(guess - names.reduce((sum, name) => sum + took.get(name), 0)));
    }
  }
  return errors.length === 0 ? null : median(errors);
};

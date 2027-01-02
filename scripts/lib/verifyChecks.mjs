// Runs every check of a platform, even after one fails, so one broken check
// doesn't hide the rest (a failing iOS outfits check once left five World
// checks unrun). With `repeat`, each check runs that many times in a row: a
// check that passes some runs and fails others is flaky, and blocks the run
// like a failure. A second run straight after the first also shows a check
// that leaves state behind it (mahjong once left the admin seated at the
// table, and the World checks after it opened into the game).
//
// runOne(check, attempt) resolves to null when the check passes, or to why
// it failed.

/** verify.mjs stops a check after this long. */
export const CHECK_LIMIT_SECONDS = 300;
/** The most times `--repeat` runs each check. A check whose runs leave state behind seeds enough for this many (plains-flyers). */
export const MAX_REPEAT = 20;
/** A pass slower than this share of the limit is named in the summary: the next slow run times out. */
const NEAR_LIMIT_SHARE = 0.8;

/** @param {{ ok: boolean }[]} runs */
export const verdictOf = (runs) => (runs.every((run) => run.ok) ? "pass" : runs.some((run) => run.ok) ? "flaky" : "fail");

const SECOND_TRIES = 3;

const timedRun = async (check, attempt, runOne, now) => {
  const started = now();
  const why = await runOne(check, attempt);
  return { ok: why === null, seconds: Math.round((now() - started) / 1000), why };
};

const trySecond = async (checks, allRuns, runOne, { repeat, now }) => {
  const failed = checks.filter((check) => allRuns.get(check).every((run) => !run.ok));
  if (failed.length > SECOND_TRIES) return;
  for (const check of failed) allRuns.get(check).push({ ...(await timedRun(check, repeat + 1, runOne, now)), secondTry: true });
};

export const passedOnSecondTry = (result) => result.runs.some((run) => run.secondTry && run.ok);

export const runChecks = async (checks, runOne, { platform, repeat = 1, secondTry = false, quarantine = [], limitSeconds = CHECK_LIMIT_SECONDS, now = Date.now } = {}) => {
  const allRuns = new Map();
  for (const check of checks) {
    const runs = [];
    for (let attempt = 1; attempt <= repeat; attempt++) runs.push(await timedRun(check, attempt, runOne, now));
    allRuns.set(check, runs);
  }
  if (secondTry) await trySecond(checks, allRuns, runOne, { repeat, now });
  const results = [];
  for (const check of checks) {
    const runs = allRuns.get(check);
    const slowestSeconds = Math.max(...runs.map((run) => run.seconds));
    results.push({
      name: check.name,
      platform,
      runs,
      verdict: verdictOf(runs),
      quarantine: quarantine.find((entry) => entry.check === check.name && entry.platform === platform) ?? null,
      slowestSeconds,
      nearLimit: runs.some((run) => run.ok) && slowestSeconds >= limitSeconds * NEAR_LIMIT_SHARE,
    });
  }
  return results;
};

/**
 * The results that fail the run: anything short of a pass, unless the check is quarantined. A quarantine with
 * `firstRunCounts` covers only the runs after the first: coins-rewin's runs 2 and 3 on one backend replay run 1's
 * payouts, and with all three let off it failed every run for 9 runs, unseen, when #968 moved Swoop's board (Fable on #988).
 */
export const blocking = (results) => results.filter((result) => result.verdict !== "pass" && !passedOnSecondTry(result) && (!result.quarantine || (result.quarantine.firstRunCounts === true && result.runs[0]?.ok === false)));

const tally = (result) => (result.runs.length > 1 ? ` (${result.runs.filter((run) => run.ok).length} of ${result.runs.length} runs passed)` : "");

/** One line for the step's detail, then one line per check that didn't pass. */
export const describeChecks = (results, limitSeconds = CHECK_LIMIT_SECONDS) => {
  if (results.length === 0) return "";
  const passed = results.filter((result) => result.verdict === "pass").map((result) => result.name);
  const bad = blocking(results);
  const saved = results.filter((result) => passedOnSecondTry(result) && !result.quarantine);
  const quarantined = results.filter((result) => result.quarantine && !bad.includes(result));
  const slow = results.filter((result) => result.nearLimit);
  const parts = [
    passed.length > 0 && `checks passed: ${passed.join(", ")}`,
    bad.length > 0 && `${bad.length} of ${results.length} checks ${bad.every((r) => r.verdict === "flaky") ? "flaky" : "failed"}: ${bad.map((r) => `${r.name}${r.verdict === "flaky" ? " (flaky)" : ""}${tally(r)}`).join(", ")}`,
    saved.length > 0 && `flaky, failed and then passed on a second try: ${saved.map((r) => r.name).join(", ")}`,
    quarantined.length > 0 && `quarantined, not counted: ${quarantined.map((r) => `${r.name} ${r.verdict}${tally(r)}, owner ${r.quarantine.owner}`).join("; ")}`,
    slow.length > 0 && `near the ${limitSeconds} s limit: ${slow.map((r) => `${r.name} ${r.slowestSeconds} s`).join(", ")}`,
  ].filter(Boolean);
  const reasons = [...bad, ...saved, ...quarantined.filter((r) => r.verdict !== "pass")].flatMap((r) =>
    r.runs.filter((run) => !run.ok).map((run, i, failed) => `${r.name}${failed.length > 1 ? ` #${i + 1}` : ""}: ${run.why}`)
  );
  return [parts.join("; "), ...reasons].join("\n");
};

const PLATFORMS = ["web", "ios"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reads scripts/verify/quarantine.json. A quarantined check still runs and
 * is reported, but its result doesn't fail the run. Each entry names the
 * check and platform, who owns the fix, why, and since when, so a quarantine
 * can't be a silent rerun. An entry for a check that doesn't exist is an
 * error, so a renamed check can't leave a stale exemption behind.
 */
export const parseQuarantine = (json, checkExists) => {
  const entries = JSON.parse(json);
  if (!Array.isArray(entries)) throw new Error("quarantine.json must be an array");
  const seen = new Set();
  return entries.map((entry, i) => {
    const where = `quarantine.json entry ${i + 1}`;
    for (const key of ["check", "platform", "owner", "reason", "since"]) {
      if (typeof entry?.[key] !== "string" || entry[key].trim() === "") throw new Error(`${where} needs a "${key}"`);
    }
    if (!PLATFORMS.includes(entry.platform)) throw new Error(`${where}: platform is "web" or "ios"`);
    if (!DAY.test(entry.since)) throw new Error(`${where}: since is a YYYY-MM-DD date`);
    if (!checkExists(entry.check, entry.platform)) throw new Error(`${where}: no ${entry.platform} check named "${entry.check}"`);
    if (entry.firstRunCounts !== undefined && typeof entry.firstRunCounts !== "boolean") throw new Error(`${where}: firstRunCounts is true or false`);
    const key = `${entry.check}.${entry.platform}`;
    if (seen.has(key)) throw new Error(`${where}: ${key} is quarantined twice`);
    seen.add(key);
    return { check: entry.check, platform: entry.platform, owner: entry.owner, reason: entry.reason, since: entry.since, ...(entry.firstRunCounts === undefined ? {} : { firstRunCounts: entry.firstRunCounts }) };
  });
};

const opensWorld = (route) => route === "/world" || route.startsWith("/world?");

/**
 * What verify opens, and as whom, before the web checks when it skips the
 * route screens (CI's check jobs do): Metro builds each screen's code the
 * first time it's asked for, and the checks' 60 s waits counted that build.
 * Signed out, `/` builds the app. When a check's area opens the World, a
 * signed-in `/world` too: its chunk and its server render took 76 and 82 s
 * on a busy Mac, and arcade-podium failed 2 of 3 runs on that (page.goto,
 * then the Games list stuck on the splash). The sweep builds the World with
 * no clock running when a signed-in role opens it (scripts/sweep.mjs).
 */
export const warmUpFor = (checks, map) => {
  const names = new Set(checks.map(({ name }) => name));
  const world = Object.values(map.areas).some((area) => (area.checks ?? []).some((name) => names.has(name)) && (area.routes ?? []).some(opensWorld));
  return world ? { routes: [map.smoke[0], "/world"], roles: ["out", "admin"] } : { routes: [map.smoke[0]], roles: ["out"] };
};

// Whether a change to the seed (scripts/lib/sweepSeedData.mjs) only adds test people. Most do: a new Plains check seeds
// its own fighter, and nothing any other check signs in as moves. Such a change used to count as sweep and verify tooling,
// so it opened every screen and ran every web check (133 on 21 Dec 2026): 12 of the 14 PRs that changed the seed on
// 17-21 Dec 2026 only added to it, and in the 45 CI runs of all 14 no check outside their own areas failed.
//
// It is judged by what the two seeds load, not by the diff's lines: a line added in the middle of a list moves everyone
// after it. Node built-ins only: the plan jobs run before `npm ci`.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

export const SEED_FILE = "scripts/lib/sweepSeedData.mjs";
/** The seed and what it imports. */
const SEED_MODULES = [SEED_FILE, "scripts/lib/verifyChecks.mjs"];
const NOW = Date.UTC(2026, 0, 15, 2);
const DAY = 24 * 60 * 60 * 1000;

/**
 * Tables that may gain rows: a fighter, a last place in the World and a wallet are only read by their owner's email, so
 * a new person's show on no screen but theirs. A score, a notice, someone in a game or on staff shows on everybody's.
 */
const MAY_GROW = ["plainsProfiles", "worldVisitors", "worldWallets"];

const values = (seed) => Object.fromEntries(Object.entries(seed).filter(([, value]) => typeof value !== "function"));
const functions = (seed) => Object.keys(seed).filter((name) => typeof seed[name] === "function" && name !== "bulkRows");

/**
 * What each function the seed exports gives, besides bulkRows: its lines alone don't tell, as chatHistoryRows writes
 * from a list the module keeps to itself. One with no entry here counts as changed, so add it when you add the function.
 */
const GIVES = {
  person: (seed) => Array.from({ length: 41 }, (_, i) => seed.person(i)),
  sydneyDay: (seed) => [-1, 0, 7].map((days) => seed.sydneyDay(NOW, days)),
  monthsBefore: (seed) => ["2025-12-31", "2026-01-15"].map((day) => seed.monthsBefore(day, "2026-01-15")),
  staffYearAt: (seed) => [NOW, NOW - 120 * DAY].map((at) => seed.staffYearAt(at)),
  devotionalGroupRows: (seed) => seed.devotionalGroupRows(NOW, "group"),
  seededHome: (seed) => seed.seededHome("owner", NOW),
  chatHistoryRows: (seed) => seed.chatHistoryRows(NOW, { roomId: "room", memberId: "member" }),
};

/** The rows of `head` that `base` doesn't have, or null when a base row is gone, changed or out of order. */
export const addedRows = (base, head) => {
  const added = [];
  let next = 0;
  for (const row of head) {
    if (next < base.length && isDeepStrictEqual(base[next], row)) next++;
    else added.push(row);
  }
  return next === base.length ? added : null;
};

/**
 * Why a change from the seed module `base` to `head` can touch other checks; null when it only adds people.
 * @returns {string | null}
 */
export const seedChange = (base, head) => {
  const [was, is] = [values(base), values(head)];
  for (const name of Object.keys(was)) if (!isDeepStrictEqual(was[name], is[name])) return `${name} changed`;
  for (const name of new Set([...functions(base), ...functions(head)])) {
    if (!GIVES[name]) return `${name}() is new to seedDiff.mjs (GIVES)`;
    if (typeof base[name] !== "function" || typeof head[name] !== "function" || !isDeepStrictEqual(GIVES[name](base), GIVES[name](head))) return `${name}() changed`;
  }
  for (const options of [{}, { classRanks: false }, { versionedBoards: false }]) {
    const [before, after] = [base, head].map((seed) => seed.bulkRows({ now: NOW, year: 2026, ...options }));
    for (const table of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const added = addedRows(before[table] ?? [], after[table] ?? []);
      if (added === null) return `a row of ${table} changed`;
      if (added.length > 0 && !MAY_GROW.includes(table)) return `${table} gained ${added.length} row(s)`;
      const known = new Set((before[table] ?? []).map((row) => row.email));
      const again = added.find((row) => known.has(row.email));
      if (again) return `${table} gained a second row for ${again.email}`;
    }
  }
  return null;
};

/** The seed module as it stood at `ref`, loaded from a folder of its own; null when it can't be. */
const seedAt = async (ref, dir) => {
  for (const file of SEED_MODULES) {
    const to = join(dir, file);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, execFileSync("git", ["show", `${ref}:${file}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 26 }));
  }
  return import(pathToFileURL(join(dir, SEED_FILE)).href);
};

/** seedChange between two commits. A seed that can't be read or run counts as changed. */
export const seedChangeBetween = async (baseRef, headRef = "HEAD") => {
  const dir = mkdtempSync(join(tmpdir(), "seed-diff-"));
  try {
    return seedChange(await seedAt(baseRef, join(dir, "base")), await seedAt(headRef, join(dir, "head")));
  } catch (error) {
    return `the two seeds could not be compared (${String(error?.message ?? error).split("\n")[0]})`;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

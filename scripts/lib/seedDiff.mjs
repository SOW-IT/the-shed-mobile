// Whether a change to the seed (scripts/lib/sweepSeedData.mjs) only adds test people. Most do: a new Plains check seeds
// its own fighter, and nothing any other check signs in as moves. Such a change used to count as sweep and verify tooling,
// so it opened every screen and ran every web check (133 on 21 Dec 2026): 12 of the 14 PRs that changed the seed on
// 17-21 Dec 2026 only added to it, and in the 45 CI runs of all 14 no check outside their own areas failed.
//
// It is judged by what the two seeds load, not by the diff's lines: a line added in the middle of a list moves everyone
// after it. No packages: the plan jobs run before `npm ci`.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { seedInstant } from "./stableFrames.mjs";

export const SEED_FILE = "scripts/lib/sweepSeedData.mjs";
/** The seed and what it imports. */
const SEED_MODULES = [SEED_FILE, "scripts/lib/verifyChecks.mjs"];
const NOW = Date.UTC(2026, 0, 15, 2);
const DAY = 24 * 60 * 60 * 1000;

/**
 * Tables that may gain rows. A wallet is read by its owner's email alone. A fighter is read by email too, for its owner
 * and for whoever opens their person card, whose check (person-card) runs with the Plains'. Everything else can show on
 * somebody else's screen: a score, a notice, someone on staff, and a visitor, whom world.offline lists to everyone.
 */
const MAY_GROW = ["plainsProfiles", "worldWallets"];

const numbersIn = (value) =>
  typeof value === "number" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(numbersIn) : [];

/**
 * Everyone the seed `base` already uses: any email in the rows it loads or the constants it exports, and the person of
 * every whole number among those constants, since checks sign in as person(SOME_PERSON). A number that is no person
 * (a level, some HP) only makes the plan run everything once in a while.
 */
const peopleIn = (base, tables) => {
  const constants = values(base);
  const emails = JSON.stringify([constants, ...tables]).match(/[\w.+-]+@[\w.-]+/g) ?? [];
  return new Set([...emails, ...numbersIn(constants).filter((n) => Number.isInteger(n) && n >= 0).map((n) => base.person(n).email)]);
};

const values = (seed) => Object.fromEntries(Object.entries(seed).filter(([, value]) => typeof value !== "function"));
const functions = (seed) => Object.keys(seed).filter((name) => typeof seed[name] === "function" && name !== "bulkRows");

/** Fixed indexes for person(), with those the seed's own constants name (most real people are 46 and up). */
const personIndexes = (seed) => [...Array(41).keys(), ...numbersIn(values(seed)).filter((n) => Number.isInteger(n) && n >= 0 && n < 100_000)];

/**
 * What each function the seed exports gives, besides bulkRows. Its own lines must not change either (a few samples miss
 * a change that only bites in December), but they alone don't tell: chatHistoryRows writes from a list the module keeps
 * to itself. One with no entry here counts as changed, so add it when you add the function.
 * `base` is the seed the two are compared from, so both are asked the same.
 */
const GIVES = {
  person: (seed, base) => personIndexes(base).map((i) => seed.person(i)),
  sydneyDay: (seed) => [-1, 0, 7].map((days) => seed.sydneyDay(NOW, days)),
  monthsBefore: (seed) => ["2025-12-31", "2026-01-15"].map((day) => seed.monthsBefore(day, "2026-01-15")),
  staffYearAt: (seed) => [NOW, NOW - 120 * DAY].map((at) => seed.staffYearAt(at)),
  devotionalGroupRows: (seed) => seed.devotionalGroupRows(NOW, "group"),
  seededHome: (seed) => seed.seededHome("owner", NOW),
  chatHistoryRows: (seed) => seed.chatHistoryRows(NOW, { roomId: "room", memberId: "member" }),
};

/**
 * What bulkRows is asked for: the clock and staff year sweep-seed.mjs would load now, and a fixed pair (in January, so
 * the staff year is another one than December's), each with every mix of the schema changes a base can be older than.
 */
const loadInputs = (base) =>
  [
    { now: seedInstant(Date.now()), year: base.staffYearAt(Date.now()) },
    { now: NOW, year: 2026 },
  ].flatMap((when) => [true, false].flatMap((classRanks) => [true, false].map((versionedBoards) => ({ ...when, classRanks, versionedBoards }))));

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
 * Why a change from the seed module `base` to `head` can touch other checks; null when it only adds new people.
 * @param {string[]} [signedIn] emails the checks of `base` name themselves
 * @returns {string | null}
 */
export const seedChange = (base, head, signedIn = []) => {
  const [was, is] = [values(base), values(head)];
  for (const name of Object.keys(was)) if (!isDeepStrictEqual(was[name], is[name])) return `${name} changed`;
  for (const name of new Set([...functions(base), ...functions(head)])) {
    if (!GIVES[name]) return `${name}() is new to seedDiff.mjs (GIVES)`;
    if (typeof base[name] !== "function" || typeof head[name] !== "function" || String(base[name]) !== String(head[name]) || !isDeepStrictEqual(GIVES[name](base, base), GIVES[name](head, base))) return `${name}() changed`;
  }
  const loads = loadInputs(base).map((input) => [base, head].map((seed) => seed.bulkRows(input)));
  const known = peopleIn(base, loads.map(([before]) => before));
  for (const email of signedIn) known.add(email);
  for (const [before, after] of loads) {
    for (const table of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const added = addedRows(before[table] ?? [], after[table] ?? []);
      if (added === null) return `a row of ${table} changed`;
      if (added.length > 0 && !MAY_GROW.includes(table)) return `${table} gained ${added.length} row(s)`;
      const again = added.find((row) => !row.email || known.has(row.email));
      if (again) return `${table} gained a row for ${again.email ?? "nobody"}, whom another check may use`;
    }
  }
  return null;
};

/** The emails that the checks and seeding scripts at `ref` write out, or reach as person(<number>). */
const emailsInChecks = (ref, person) => {
  let found = "";
  try {
    found = execFileSync("git", ["grep", "-hoE", "person\\([0-9]+\\)|[A-Za-z0-9_.+-]+@[A-Za-z0-9.-]+", ref, "--", "scripts"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 26 });
  } catch (error) {
    if (error.status !== 1) throw error; // 1 is "nothing found"
  }
  return found.split("\n").filter(Boolean).map((hit) => (/^person\(/.test(hit) ? person(Number(hit.slice(7, -1))).email : hit));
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
  let dir = null;
  try {
    dir = mkdtempSync(join(tmpdir(), "seed-diff-"));
    const base = await seedAt(baseRef, join(dir, "base"));
    return seedChange(base, await seedAt(headRef, join(dir, "head")), emailsInChecks(baseRef, base.person));
  } catch (error) {
    return `the two seeds could not be compared (${String(error?.message ?? error).split("\n")[0]})`;
  } finally {
    try {
      if (dir) rmSync(dir, { recursive: true, force: true });
    } catch {
      // A folder left behind on the runner changes no plan.
    }
  }
};

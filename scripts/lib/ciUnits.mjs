// Which unit tests and lint CI's `ci` job runs for a pull request (scripts/ci-units.mjs, .github/workflows/ci.yml).
// A push to main, and a merge group, run everything.

/** Folders whose files no code in convex/ or shared/ depends on. A few of the tests there do: BACKEND_TEST_HELPERS. */
const OUTSIDE_BACKEND = /^((src|scripts|assets|docs|changelog\.d|plains-server|\.claude|\.github)\/|[^/]+\.md$)/;
const BACKEND = /^(convex|shared)\//;

/** Files in src/ that tests in convex/ and shared/ import. A change to one can change how much of the backend those tests cover. */
export const BACKEND_TEST_HELPERS = ["src/lib/attendanceCsv.ts", "src/lib/golf/testSolver.ts", "src/lib/otaUpdateButton.ts", "src/world/plains/predict.ts"];

/**
 * What a test uses to read files it doesn't import, or to run a command: `--changed` can't tell when those change.
 * require.extensions is how a test loads the code that requires pictures, which `--changed` doesn't follow either.
 */
export const READS_FILES = /["']node:(fs|fs\/promises|child_process)["']|import\.meta\.glob|["'](fs|child_process)["']|require\.extensions/;

/**
 * @param {string[] | null} changed the files a pull request changes, or null for everything
 * @returns {{ backend: boolean, all: boolean }} `all`: run every test. `backend`: a change can reach convex/ and shared/,
 *   so they are linted, and tested with the coverage thresholds.
 */
export const planUnits = (changed) => {
  // A file in none of the folders above (a config, the lockfile, a file at the root) can reach anything.
  const all = !changed || changed.length === 0 || changed.some((file) => !OUTSIDE_BACKEND.test(file) && !BACKEND.test(file));
  return { all, backend: all || changed.some((file) => BACKEND.test(file) || BACKEND_TEST_HELPERS.includes(file)) };
};

const TESTS = ["vitest", "run", "--tagsFilter=!simulation"];

/**
 * The commands for the tests that need no coverage, for one plan. Every test in convex/ and shared/ is in the coverage
 * step when that runs, so then it is in none of these.
 * @param {{ all: boolean, backend: boolean }} plan
 * @param {string[]} readers the tests outside scripts/ that read files
 * @param {string} base
 */
export const unitCommands = ({ all, backend }, readers, base) => {
  if (all) return [[...TESTS, "--exclude", "convex/**", "--exclude", "shared/**"]];
  const mine = readers.filter((file) => !backend || !BACKEND.test(file));
  return [
    // The tests of the scripts read the whole repo, so they always run.
    [...TESTS, "scripts/", ...mine],
    [...TESTS, `--changed=${base}`, "--exclude", "scripts/**", ...(backend ? ["--exclude", "convex/**", "--exclude", "shared/**"] : [])],
  ];
};

const LINT = ["--max-warnings", "0", "--concurrency", "off"];

/** The lint commands: the whole repo, less convex/ and shared/ when nothing changed can reach them. */
export const lintCommands = ({ backend }) => [
  ["eslint", "src", ...LINT],
  ["eslint", ".", ...LINT, ...["src/**", ...(backend ? [] : ["convex/**", "shared/**"])].flatMap((folder) => ["--ignore-pattern", folder])],
];

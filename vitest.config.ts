import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, "**/.claude/worktrees/**"],
    testTimeout: 20_000,
    // `--changed` runs every test when one of these changes. Dependabot's PRs change only the lockfile.
    forceRerunTriggers: [...configDefaults.forceRerunTriggers, "**/package-lock.json"],
    tags: [{ name: "simulation", description: "Plays whole games out, slowly. CI runs these without coverage and, on a PR, only the ones whose imports it changes" }],
    environment: "edge-runtime",
    server: { deps: { inline: ["convex-test"] } },
    // Tests write their logs straight out. Sent through Vitest, a log from an email a test scheduled can arrive as the
    // file closes, and that fails the whole run with every test passing (contact, 12 Dec 2026; assignments after it).
    disableConsoleIntercept: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "html"],
      include: ["convex/**/*.ts", "shared/**/*.ts"],
      exclude: [
        "**/_generated/**",
        "**/*.test.ts",
        "convex/env.d.ts",
        "convex/auth.ts",
        "convex/auth.config.ts",
        "convex/http.ts",
        "convex/crons.ts",
      ],
      // A run of part of the suite (a --shard) covers part of the code, so it
      // can turn the thresholds off. CI's `ci` job runs the whole suite and
      // checks them, all but the tests in src/ and scripts/, which it runs
      // without coverage.
      thresholds:
        process.env.COVERAGE_THRESHOLDS === "off"
          ? undefined
          : {
              functions: 100,
              lines: 100,
              statements: 98,
              branches: 92,
            },
    },
  },
});

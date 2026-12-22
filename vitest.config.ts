import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, "**/.claude/worktrees/**"],
    testTimeout: 20_000,
    environment: "edge-runtime",
    server: { deps: { inline: ["convex-test"] } },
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
      // checks them, all but the game simulations (src/lib/games), which it
      // runs without coverage: they cover none of what is measured here.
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

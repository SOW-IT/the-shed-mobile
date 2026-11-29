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
      // CI's test shards each cover part of the code, so they turn the
      // thresholds off and the `ci` job checks them on the merged coverage.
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

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { ciSummaryMarkdown, formatCiPlan, mergeReports, packChecks, planCiVerify, VERIFY_TOOLING } from "./verifyCi.mjs";

const realMap = JSON.parse(readFileSync(new URL("../verify/feature-map.json", import.meta.url), "utf8"));
const realChecks = readdirSync(new URL("../verify/checks/", import.meta.url))
  .filter((file) => file.endsWith(".web.mjs"))
  .map((file) => file.replace(/\.web\.mjs$/, ""));

const map = {
  static: ["**/*.md", "scripts/**", ".github/**"],
  core: ["src/theme.ts"],
  smoke: ["/", "/org"],
  fullOnlyRoutes: ["/no-such-page"],
  areas: {
    home: { files: ["src/home/**"], routes: ["/home"] },
    games: { files: ["src/games/**"], routes: Array.from({ length: 40 }, (_, i) => `/games/${i}`), checks: ["hop", "coins", "ios-only"] },
    world: { files: ["src/world/**"], routes: ["/world"], checks: ["mahjong", "pews", "hop"] },
    billing: { files: ["src/billing/**"], routes: [], unitOnly: true },
  },
};
const webChecks = ["hop", "coins", "mahjong", "pews"];
const plan = (changed) => planCiVerify({ changed, map, webChecks });
const argsOf = (result, id) => result.shards.find((shard) => shard.id === id)?.args;

describe("packChecks", () => {
  test("no checks, no shards", () => {
    expect(packChecks([])).toEqual([]);
  });

  test("the long checks land in different shards and every check lands once", () => {
    const names = ["a", "mahjong", "b", "hop", "c", "d"];
    const shards = packChecks(names);
    expect(shards.flat().sort()).toEqual([...names].sort());
    expect(shards.find((shard) => shard.includes("mahjong"))).not.toContain("hop");
  });

  test("never more shards than the cap or than there are checks", () => {
    expect(packChecks(["mahjong"], { repeat: 3 })).toEqual([["mahjong"]]);
    expect(packChecks(Array.from({ length: 30 }, (_, i) => `check-${i}`)).length).toBe(6);
  });

  test("the real map's checks split into at most six shards of about equal length", () => {
    const shards = packChecks(realChecks);
    expect(shards.length).toBeLessThanOrEqual(6);
    expect(shards.flat().sort()).toEqual([...realChecks].sort());
  });
});

describe("planCiVerify", () => {
  test("docs only: nothing runs", () => {
    const result = plan(["README.md"]);
    expect(result).toMatchObject({ run: false, tier: "static", shards: [], checks: [] });
  });

  test("an area with no checks: its screens before and after, in one job", () => {
    const result = plan(["src/home/Home.tsx"]);
    expect(result.shards).toEqual([{ id: "screens-1", name: "screens", args: "--no-ios --before --skip static,checks" }]);
    expect(result.routes).toEqual(["/", "/org", "/home"]);
  });

  test("an area with checks: screen jobs sliced by route, and its web checks", () => {
    const result = plan(["src/games/Hop.tsx"]);
    // 42 routes as two roles is 84 screens: four slices.
    expect(result.shards.filter((shard) => shard.id.startsWith("screens-")).map((shard) => shard.args)).toEqual([
      "--no-ios --before --skip static,checks --route-shard 1/4",
      "--no-ios --before --skip static,checks,fingerprint --route-shard 2/4",
      "--no-ios --before --skip static,checks,fingerprint --route-shard 3/4",
      "--no-ios --before --skip static,checks,fingerprint --route-shard 4/4",
    ]);
    // ios-only has no web check file.
    expect(result.checks).toEqual([{ name: "hop", repeat: 1 }, { name: "coins", repeat: 1 }]);
    expect(argsOf(result, "checks-1")).toBe("--no-ios --full --no-before --skip static,fingerprint,routes --check hop");
    expect(argsOf(result, "checks-2")).toBe("--no-ios --full --no-before --skip static,fingerprint,routes --check coins");
  });

  test("a check two touched areas share runs once", () => {
    const result = plan(["src/games/Hop.tsx", "src/world/World.tsx"]);
    expect(result.checks.map((check) => check.name)).toEqual(["hop", "coins", "mahjong", "pews"]);
  });

  test("a unit-only area opens nothing", () => {
    expect(plan(["src/billing/plan.ts"]).run).toBe(false);
  });

  test("a core change: every check, and every route as four roles", () => {
    const result = plan(["src/theme.ts"]);
    expect(result.tier).toBe("full");
    expect(result.checks.map((check) => check.name)).toEqual(["hop", "coins", "mahjong", "pews"]);
    // Capped at 8 (MAX_SCREEN_SHARDS): at 4 a core change ran past the job's 30 minutes (#662).
    expect(result.shards.filter((shard) => shard.id.startsWith("screens-")).length).toBe(8);
  });

  test("a changed check runs three times in a job of its own, with no screens", () => {
    const result = plan(["scripts/verify/checks/pews.web.mjs"]);
    expect(result.shards).toEqual([
      { id: "checks-x3-1", name: "checks ×3: pews", args: "--no-ios --full --no-before --skip static,fingerprint,routes --check pews --repeat 3" },
    ]);
  });

  test("a changed check in a touched area runs three times, not four", () => {
    const result = plan(["src/world/World.tsx", "scripts/verify/checks/mahjong.web.mjs"]);
    expect(result.checks).toEqual([{ name: "pews", repeat: 1 }, { name: "hop", repeat: 1 }, { name: "mahjong", repeat: 3 }]);
  });

  test("a deleted check, or one no area lists, is not run", () => {
    expect(plan(["scripts/verify/checks/gone.web.mjs"]).run).toBe(false);
    expect(planCiVerify({ changed: ["scripts/verify/checks/orphan.web.mjs"], map, webChecks: [...webChecks, "orphan"] }).run).toBe(false);
  });

  test("a change to verify itself: every check, and one small area before and after", () => {
    const result = plan(["scripts/verify.mjs"]);
    expect(result.tier).toBe("static");
    expect(result.checks.map((check) => check.name)).toEqual(["hop", "coins", "mahjong", "pews"]);
    expect(argsOf(result, "screens-1")).toBe("--no-ios --only home --before --skip static,checks");
    expect(result.reasons[0]).toBe("verify tooling: scripts/verify.mjs");
  });

  test("a check name that could break the job's command line is refused", () => {
    const bad = { ...map, areas: { ...map.areas, world: { ...map.areas.world, checks: ["a;b"] } } };
    expect(() => planCiVerify({ changed: ["src/world/World.tsx"], map: bad, webChecks: ["a;b"] })).toThrow(/letters, digits/);
  });

  test("shard ids are unique and safe in an artifact name", () => {
    const result = planCiVerify({ changed: ["package.json", ...realChecks.map((name) => `scripts/verify/checks/${name}.web.mjs`).slice(0, 3)], map: realMap, webChecks: realChecks });
    const ids = result.shards.map((shard) => shard.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[\w-]+$/);
    expect(result.checks.map((check) => check.name).sort()).toEqual([...realChecks].sort());
  });

  test("every tooling file exists", () => {
    for (const file of VERIFY_TOOLING) expect(`${file}: ${existsSync(new URL(`../../${file}`, import.meta.url))}`).toBe(`${file}: true`);
  });

  test("the plan's summary lists each job and its arguments", () => {
    const text = formatCiPlan(plan(["src/home/Home.tsx"]), { base: "HEAD^1 @ abc1234" });
    expect(text).toContain("### Verify web plan: `scoped` (against `HEAD^1 @ abc1234`)");
    expect(text).toContain("| screens | `--no-ios --before --skip static,checks` |");
    expect(formatCiPlan(plan(["README.md"]))).toContain("Nothing to verify on the web");
  });
});

const run = (ok, seconds = 10, why = null) => ({ ok, seconds, why: ok ? null : why });
const check = (name, runs) => ({ name, platform: "web", phase: "after", runs, verdict: runs.every((r) => r.ok) ? "pass" : runs.some((r) => r.ok) ? "flaky" : "fail", quarantine: null, slowestSeconds: Math.max(...runs.map((r) => r.seconds)), nearLimit: false });
const shards = [{ id: "screens-1", name: "screens" }, { id: "checks-1", name: "checks: hop" }];
const screensReport = {
  verdict: "pass", seconds: 200, commit: "c".repeat(40), checks: [],
  steps: [{ name: "after: web", status: "pass", seconds: 60, detail: "10 screens, 0 broken." }],
  screens: [
    { platform: "web", name: "admin-home", verdict: "same", ratio: 0, diff: null },
    { platform: "web", name: "admin-org", verdict: "changed", ratio: 0.0123, diff: "diff/web/admin-org.png" },
  ],
};
const checksReport = (runs) => ({
  verdict: runs.every((r) => r.ok) ? "pass" : "fail", seconds: 95, commit: "c".repeat(40), screens: [],
  steps: [{ name: "after: web", status: runs.every((r) => r.ok) ? "pass" : "fail", seconds: 80, detail: "1 of 1 checks failed: hop" }],
  checks: [check("hop", runs)],
});

describe("mergeReports", () => {
  test("every shard passed: one passing report with each shard's checks and screens", () => {
    const report = mergeReports({ shards, reports: { "screens-1": screensReport, "checks-1": checksReport([run(true)]) }, head: "a".repeat(40) });
    expect(report.verdict).toBe("pass");
    expect(report.checks).toMatchObject([{ name: "hop", shard: "checks-1" }]);
    expect(report.screens.map((screen) => screen.shard)).toEqual(["screens-1", "screens-1"]);
    expect(report.shards.map((shard) => shard.verdict)).toEqual(["pass", "pass"]);
  });

  test("a failing shard fails it, and so does a shard with no report", () => {
    expect(mergeReports({ shards, reports: { "screens-1": screensReport, "checks-1": checksReport([run(false, 30, "✘ fell off")]) } }).verdict).toBe("fail");
    const missing = mergeReports({ shards, reports: { "screens-1": screensReport } });
    expect(missing.verdict).toBe("fail");
    expect(missing.shards[1]).toMatchObject({ verdict: "missing", seconds: null });
  });

  test("shard jobs that didn't succeed fail it even when every report passed, and the summary says so", () => {
    const report = mergeReports({ shards, reports: { "screens-1": screensReport, "checks-1": checksReport([run(true)]) }, jobs: "failure" });
    expect(report.verdict).toBe("fail");
    const text = ciSummaryMarkdown(report);
    expect(text).toContain("# Verify web: failed");
    expect(text).toContain("The shard jobs ended as `failure`");
  });

  test("no shards is not a pass", () => {
    expect(mergeReports({ shards: [], reports: {} }).verdict).toBe("fail");
  });
});

describe("ciSummaryMarkdown", () => {
  test("lists each job, each check with why it failed, and the screens that changed", () => {
    const text = ciSummaryMarkdown(mergeReports({ shards, reports: { "screens-1": screensReport, "checks-1": checksReport([run(false, 30, "✘ fell off")]) }, head: "a".repeat(40) }));
    expect(text).toContain("# Verify web: failed");
    expect(text).toContain("PR head `aaaaaaaaaa`");
    expect(text).toContain("| screens | ✔ pass | 3m 20s | - |");
    expect(text).toContain("| checks: hop | ✘ fail | 1m 35s | after: web: 1 of 1 checks failed: hop |");
    expect(text).toContain("| hop | ✘ fail | ✘ | 30s |");
    expect(text).toContain("- hop: ✘ fell off");
    expect(text).toContain("1 of 2 screens the same");
    expect(text).toContain("| web `admin-org` | changed (the diff reaches it) | 1.23% | `verify-web-screens-1/diff/web/admin-org.png` |");
  });

  test("a missing report shows as such", () => {
    const text = ciSummaryMarkdown(mergeReports({ shards, reports: { "screens-1": screensReport } }));
    expect(text).toContain("| checks: hop | ✘ no report | - | - |");
  });
});

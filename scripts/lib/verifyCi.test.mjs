import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { planSweep, readFeatureMap } from "./verifyPlan.mjs";
import { CHECK_SECONDS, ciSummaryMarkdown, CORE_PLAINS_CHECKS, formatCiPlan, mergeReports, packChecks, planCiVerify, planEveryCheck, readShardReports, runOrder, splitLanes, sweepVerdict, USUAL_CHECK_SECONDS, VERIFY_TOOLING } from "./verifyCi.mjs";

const realMap = readFeatureMap();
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

describe("runOrder", () => {
  test("person-card runs first, before any game check could give its people games (#989); the rest keep their order", () => {
    const names = ["backyard-chat", "chapel-pews", "mahjong", "person-card", "steps-drag"];
    expect(runOrder(names)).toEqual(["person-card", "backyard-chat", "chapel-pews", "mahjong", "steps-drag"]);
    expect(runOrder(names.map((name) => ({ name })))).toEqual(["person-card", "backyard-chat", "chapel-pews", "mahjong", "steps-drag"].map((name) => ({ name })));
    expect(runOrder(["mahjong", "steps-drag"])).toEqual(["mahjong", "steps-drag"]);
  });
});

describe("packChecks", () => {
  test("no checks, no shards", () => {
    expect(packChecks([])).toEqual([]);
  });

  test("the long checks land in different shards and every check lands once", () => {
    const names = ["a", "mahjong", "b", "spot-on", "c", "d"];
    const shards = packChecks(names, { target: 330 });
    expect(shards.flat().sort()).toEqual([...names].sort());
    expect(shards.find((shard) => shard.includes("mahjong"))).not.toContain("spot-on");
  });

  test("never more shards than the cap or than there are checks", () => {
    expect(packChecks(["mahjong"], { repeat: 3 })).toEqual([["mahjong"]]);
    // 30 usual checks are 900 s: three shards of two lanes of about 170 s, and a short target hits the cap of eight.
    expect(packChecks(Array.from({ length: 30 }, (_, i) => `check-${i}`)).length).toBe(3);
    expect(packChecks(Array.from({ length: 30 }, (_, i) => `check-${i}`), { target: 100 }).length).toBe(8);
  });

  test("the real map's checks split into eight shards, no lane much longer than the rest", () => {
    const shards = packChecks(realChecks);
    expect(shards.length).toBe(8);
    const seconds = (names) => names.reduce((sum, name) => sum + (CHECK_SECONDS[name] ?? USUAL_CHECK_SECONDS), 0);
    const lanes = shards.flatMap((shard) => splitLanes(shard.map((name) => ({ name })), 2)).map((lane) => seconds(lane.map(({ name }) => name)));
    expect(Math.max(...lanes) - Math.min(...lanes)).toBeLessThan(60);
    expect(shards.flat().sort()).toEqual([...realChecks].sort());
  });
});

describe("splitLanes", () => {
  const checks = ["person-card", "a", "mahjong", "spot-on", "b"].map((name) => ({ name, file: `${name}.web.mjs` }));

  test("two lanes of about the same length, each in the order given, every check once", () => {
    const lanes = splitLanes(checks, 2);
    const seconds = lanes.map((lane) => lane.reduce((sum, { name }) => sum + (CHECK_SECONDS[name] ?? USUAL_CHECK_SECONDS), 0));
    expect(Math.abs(seconds[0] - seconds[1])).toBeLessThan(60);
    expect(lanes).toHaveLength(2);
    for (const lane of lanes) expect(lane).toEqual(checks.filter((check) => lane.includes(check)));
    expect(lanes.flat()).toHaveLength(checks.length);
    expect(lanes.flat()).toEqual(expect.arrayContaining(checks));
  });

  test("one lane is the checks as they are, and no lane is empty", () => {
    expect(splitLanes(checks, 1)).toEqual([checks]);
    expect(splitLanes(checks.slice(0, 1), 2)).toEqual([checks.slice(0, 1)]);
    expect(splitLanes([], 2)).toEqual([]);
  });
});

describe("planCiVerify", () => {
  test("docs only: nothing runs", () => {
    const result = plan(["README.md"]);
    expect(result).toMatchObject({ run: false, tier: "static", shards: [], checks: [] });
  });

  test("an area with no checks: its screens before and after, in one job", () => {
    const result = plan(["src/home/Home.tsx"]);
    expect(result.shards).toEqual([{ id: "screens-1", name: "screens", args: "--no-ios --built --before --skip static,checks" }]);
    expect(result.routes).toEqual(["/", "/org", "/home"]);
  });

  test("an area with checks: screen jobs sliced by route, and its web checks", () => {
    const result = plan(["src/games/Hop.tsx"]);
    // 42 routes, each one signed-in screen before and one after (signed out
    // opens beside them), at 3 s a screen is 252 s: two slices of 150 s.
    expect(result.shards.filter((shard) => shard.id.startsWith("screens-")).map((shard) => shard.args)).toEqual([
      "--no-ios --built --before --skip static,checks --route-shard 1/2",
      "--no-ios --built --before --skip static,checks,fingerprint --route-shard 2/2",
    ]);
    // ios-only has no web check file.
    expect(result.checks).toEqual([{ name: "hop", repeat: 1 }, { name: "coins", repeat: 1 }]);
    // Two checks, so two lanes side by side.
    expect(argsOf(result, "checks-1")).toBe("--no-ios --built --full --no-before --lanes 2 --skip static,fingerprint,routes --check hop,coins");
    expect(argsOf(result, "checks-2")).toBeUndefined();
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
    // 45 routes after only, the four roles side by side, at 3 s a screen: 135 s, one job.
    const screens = result.shards.filter((shard) => shard.id.startsWith("screens-"));
    expect(screens.map((shard) => shard.args)).toEqual(["--no-ios --built --no-before --skip static,checks"]);
  });

  test("a core change on the real map: at most eight screen jobs, none with a before pass that could never fail one", () => {
    // From Metro, before and after, it was nine jobs of about 30 min (24 Dec 2026).
    const result = planCiVerify({ changed: ["src/theme.ts"], map: { ...realMap, core: [...realMap.core, "src/theme.ts"] }, webChecks: realChecks });
    expect(result.tier).toBe("full");
    const screens = result.shards.filter((shard) => shard.id.startsWith("screens-"));
    expect(screens.length).toBeGreaterThan(1);
    expect(screens.length).toBeLessThanOrEqual(8);
    expect(screens.every((shard) => shard.args.includes("--no-before"))).toBe(true);
  });

  describe("which Plains checks a core change runs", () => {
    const planned = (changed, map = realMap) => planCiVerify({ changed, map, webChecks: realChecks });
    const names = (result) => result.checks.map((check) => check.name);
    const isPlains = (name) => name.startsWith("plains-");
    const allPlains = realChecks.filter(isPlains).sort();

    test("on its own: a few of them, every other check, and a line saying main runs the rest", () => {
      const result = planned(["src/theme.ts"]);
      expect(names(result).filter(isPlains).sort()).toEqual([...CORE_PLAINS_CHECKS].sort());
      expect(names(result).filter((name) => !isPlains(name)).sort()).toEqual(realChecks.filter((name) => !isPlains(name)).sort());
      expect(result.reasons).toContain(`a core change runs a few of the Plains' checks: main's twice-daily run covers the other ${allPlains.length - CORE_PLAINS_CHECKS.length}`);
    });

    test("each of the few exists", () => {
      expect(CORE_PLAINS_CHECKS.filter((name) => !realChecks.includes(name))).toEqual([]);
    });

    test.each([
      ["a Plains file", ["src/theme.ts", "src/world/plains/PlainsScreen.tsx"]],
      ["a World file", ["src/theme.ts", "src/world/garden.ts"]],
      ["verify's own code", ["src/theme.ts", "scripts/verify.mjs"]],
      ["a file no rule matches", ["src/theme.ts", "somewhere/new.ts"]],
      ["a schema change that does more than add", ["src/theme.ts", "convex/schema.ts"]],
    ])("beside %s: all of them", (_, changed) => {
      expect(names(planned(changed)).filter(isPlains).sort()).toEqual(allPlains);
    });

    test("a deleted Convex file, whose callers may name it in a string: all of them", () => {
      const gone = "convex/gone.ts";
      const result = planned([gone], { ...realMap, core: [...realMap.core, gone], everyCheck: [gone] });
      expect(names(result).sort()).toEqual([...realChecks].sort());
    });

    test("a Plains check it leaves out still runs three times when its own file changed", () => {
      const result = planned(["src/theme.ts", "scripts/verify/checks/plains-minis.web.mjs"]);
      expect(result.checks).toContainEqual({ name: "plains-minis", repeat: 3 });
      expect(result.reasons).toContain(`a core change runs a few of the Plains' checks: main's twice-daily run covers the other ${allPlains.length - CORE_PLAINS_CHECKS.length - 1}`);
    });
  });

  test("Convex's schedule opens the smoke screens, on a backend its functions were pushed to, and no checks", () => {
    const result = planCiVerify({ changed: ["convex/crons.ts"], map: realMap, webChecks: realChecks });
    expect(result.routes).toEqual(realMap.smoke);
    expect(result.checks).toEqual([]);
    expect(result.shards).toHaveLength(1);
  });

  test("main's twice-daily run: every check once and no screens, each time the schedule runs", () => {
    const result = planEveryCheck({ map: realMap, webChecks: realChecks });
    expect(result.checks.map((check) => check.name).sort()).toEqual([...realChecks].sort());
    expect(result.shards.every((shard) => shard.id.startsWith("checks-") && shard.args.endsWith(" --second-try"))).toBe(true);
    expect(plan(["src/theme.ts", "scripts/verify/checks/pews.web.mjs"]).shards.some((shard) => shard.args.includes("--second-try"))).toBe(false);
    const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
    expect([...ci.matchAll(/^ {4}- cron: "([^"]+)"$/gm)].map(([, cron]) => cron)).toEqual(["23 5,17 * * *"]);
    expect(ci).toContain("        id: verify\n        if: github.event_name == 'pull_request' || github.event_name == 'schedule'\n");
    const planStep = ci.slice(ci.indexOf("        id: verify\n"), ci.indexOf("\n  sweep:\n"));
    expect(planStep).toContain("          PLAN_ARGS: ${{ github.event_name == 'pull_request' && '--base HEAD^1' || '--every-check' }}\n");
    expect(planStep).toContain("          node scripts/verify-ci.mjs plan $PLAN_ARGS\n");
    expect(ci).toContain("    needs: [plan, verify-shard]\n    if: ${{ !cancelled() && (github.event_name == 'pull_request' || github.event_name == 'schedule') }}\n");
    const shardJob = ci.slice(ci.indexOf("\n  verify-shard:\n"), ci.indexOf("\n  verify-web:\n"));
    const detach = shardJob.indexOf("if: github.event_name == 'schedule'\n        run: git checkout --detach\n");
    expect(detach).toBeGreaterThan(0);
    expect(detach).toBeLessThan(shardJob.indexOf("node scripts/verify.mjs"));
    expect(shardJob).toContain("path: .verify/artifacts/HEAD/\n");
  });

  test("a changed check runs three times in a job of its own, with no screens", () => {
    const result = plan(["scripts/verify/checks/pews.web.mjs"]);
    expect(result.shards).toEqual([
      { id: "checks-x3-1", name: "checks ×3: pews", args: "--no-ios --built --full --no-before --skip static,fingerprint,routes --check pews --repeat 3" },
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
    expect(argsOf(result, "screens-1")).toBe("--no-ios --built --only home --before --skip static,checks");
    expect(result.reasons[0]).toBe("verify tooling: scripts/verify.mjs");
  });

  test("a seed that only gained people: the Plains' checks and the diff's own, not every check; otherwise it is verify's own code", () => {
    const seeded = "scripts/lib/sweepSeedData.mjs";
    const withPlains = { ...map, areas: { ...map.areas, plains: { files: ["src/plains/**"], routes: ["/plains"], checks: ["pews"] } } };
    const planned = (changed, seedOnlyAdds) => planCiVerify({ changed, map: withPlains, webChecks, seedOnlyAdds });
    const names = (result) => result.checks.map((check) => check.name);
    const grew = planned([seeded], true);
    expect(names(grew)).toEqual(["pews"]);
    expect(grew.routes).toEqual([]);
    expect(names(planned([seeded, "src/games/Hop.tsx"], true))).toEqual(["hop", "coins", "pews"]);
    // Any other tooling file, or a seed that changed what it had, still runs them all.
    expect(names(planned([seeded, "scripts/sweep-seed.mjs"], true))).toHaveLength(4);
    // And the plan only says "not every check" when that is so.
    expect(grew.reasons.join()).toContain("not every check");
    expect(planned([seeded, "scripts/sweep-seed.mjs"], true).reasons.join()).not.toContain("not every check");
    expect(names(planned([seeded], false))).toHaveLength(4);
    // The flag alone, with the seed not in the diff, changes nothing.
    expect(planned(["README.md"], true).run).toBe(false);
  });

  test("a check name that could break the job's command line is refused", () => {
    const bad = { ...map, areas: { ...map.areas, world: { ...map.areas.world, checks: ["a;b"] } } };
    expect(() => planCiVerify({ changed: ["src/world/World.tsx"], map: bad, webChecks: ["a;b"] })).toThrow(/letters, digits/);
  });

  test("shard ids are unique and safe in an artifact name", () => {
    const result = planCiVerify({ changed: ["scripts/verify.mjs", "package.json", ...realChecks.map((name) => `scripts/verify/checks/${name}.web.mjs`).slice(0, 3)], map: realMap, webChecks: realChecks });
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
    expect(text).toContain("| screens | `--no-ios --built --before --skip static,checks` |");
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

describe("the screens standing in for the Web sweep", () => {
  const withSweep = (changed) => {
    const sweep = planSweep({ changed, map });
    return planCiVerify({ changed, map, webChecks, sweepRoutes: sweep.run ? sweep.routes : [] });
  };

  test("an app change: the same routes as the sweep, so the after pass opens all four roles, in jobs sized for them", () => {
    const result = withSweep(["src/games/Hop.tsx"]);
    expect(result.coversSweep).toBe(true);
    // 42 routes, each one signed-in screen before and three after, at 3 s a
    // screen is 504 s: four jobs of about 150 s.
    expect(result.shards.filter((shard) => shard.id.startsWith("screens-")).map((shard) => shard.args)).toEqual(
      Array.from({ length: 4 }, (_, i) => `--no-ios --built --before --skip static,checks${i === 0 ? "" : ",fingerprint"} --all-roles --route-shard ${i + 1}/4`)
    );
    expect(result.reasons.some((reason) => /stand in for its jobs/.test(reason))).toBe(true);
  });

  test("a change the sweep opens more routes for (its own tooling) keeps the sweep's jobs", () => {
    const result = withSweep(["src/home/Home.tsx", "scripts/sweep.mjs"]);
    expect(result.coversSweep).toBe(false);
    expect(result.shards.every((shard) => !shard.args.includes("--all-roles"))).toBe(true);
  });

  const SEED = "scripts/lib/sweepSeedData.mjs";
  const every = "--no-ios --built --full --no-before --skip static,checks,fingerprint --all-roles";

  test("the seed's own rows changed: the diff's screens before and after, and every screen after only in place of the sweep's jobs", () => {
    const result = withSweep(["src/home/Home.tsx", SEED]);
    expect(result.coversSweep).toBe(true);
    // 45 routes at 3 s a screen fit one job.
    expect(result.shards.filter((shard) => shard.id.startsWith("screens-"))).toEqual([
      { id: "screens-1", name: "screens", args: "--no-ios --built --before --skip static,checks" },
      { id: "screens-all-1", name: "every screen, 1 of 1", args: every },
    ]);
    // With no screens in the diff, beside the small area that exercises verify.
    expect(withSweep([SEED]).shards.filter((shard) => shard.id.startsWith("screens-")).map((shard) => shard.id)).toEqual(["screens-1", "screens-all-1"]);
    // The Web sweep is theirs alone: the diff's own screens are Verify web's to judge.
    const passed = { steps: [{ name: "after: web", status: "pass" }] };
    expect(sweepVerdict({ shards: result.shards, reports: { "screens-1": passed } }).pass).toBe(false);
    expect(sweepVerdict({ shards: result.shards, reports: { "screens-all-1": passed } })).toEqual({ pass: true, screens: 1, problems: [] });
  });

  test("on the real map those jobs slice every route between them", () => {
    const changed = ["convex/plains.ts", SEED];
    const result = planCiVerify({ changed, map: realMap, webChecks: realChecks, sweepRoutes: planSweep({ changed, map: realMap }).routes });
    const slices = result.shards.filter((shard) => shard.id.startsWith("screens-all-"));
    expect(slices.length).toBeGreaterThan(1);
    expect(slices.length).toBeLessThanOrEqual(8);
    expect(slices.map((shard) => shard.args)).toEqual(slices.map((_, i) => `${every} --route-shard ${i + 1}/${slices.length}`));
  });

  test("a change to the sweep's own scripts keeps the sweep's jobs, beside the seed or a core change", () => {
    expect(withSweep(["src/home/Home.tsx", SEED, "scripts/sweep.mjs"]).coversSweep).toBe(false);
    // sweep-backend.sh is the sweep's alone; sweep.mjs is Verify web's too.
    expect(VERIFY_TOOLING).not.toContain("scripts/sweep-backend.sh");
    for (const script of ["scripts/sweep.mjs", "scripts/sweep-backend.sh"]) {
      const both = withSweep(["src/theme.ts", script]);
      expect(both.tier).toBe("full");
      expect(both.coversSweep).toBe(false);
    }
  });

  test("the seed beside a core change opens nothing twice", () => {
    const core = withSweep(["src/theme.ts", SEED]);
    expect(core.coversSweep).toBe(true);
    expect(core.shards.some((shard) => shard.id.startsWith("screens-all-"))).toBe(false);
  });

  test("a seed that only adds people opens no more screens", () => {
    const changed = ["src/home/Home.tsx", SEED];
    const sweep = planSweep({ changed, map, seedOnlyAdds: true });
    const result = planCiVerify({ changed, map, webChecks, sweepRoutes: sweep.routes, seedOnlyAdds: true });
    expect(result.shards.some((shard) => shard.id.startsWith("screens-all-"))).toBe(false);
  });

  test("nothing to sweep: nothing to stand in for", () => {
    expect(withSweep(["README.md"]).coversSweep).toBe(false);
    expect(plan(["src/home/Home.tsx"]).coversSweep).toBe(false);
  });
});

describe("sweepVerdict", () => {
  const shards = [
    { id: "screens-1", name: "screens 1 of 2" },
    { id: "screens-2", name: "screens 2 of 2" },
    { id: "checks-1", name: "checks: hop" },
  ];
  const report = (after) => ({ verdict: "pass", steps: [{ name: "before: web", status: "pass" }, ...(after ? [{ name: "after: web", ...after }] : [])] });

  test("passes when every screen shard's after pass passed, whatever the check shards did", () => {
    const verdict = sweepVerdict({ shards, reports: { "screens-1": report({ status: "pass" }), "screens-2": report({ status: "pass" }), "checks-1": null } });
    expect(verdict).toEqual({ pass: true, screens: 2, problems: [] });
  });

  test("fails on a broken screen, a missing report or an after pass that never ran", () => {
    const verdict = sweepVerdict({
      shards: [...shards, { id: "screens-3", name: "screens 3 of 3" }],
      reports: { "screens-1": report({ status: "fail", detail: "1 BROKEN /games" }), "screens-2": null, "screens-3": report(null) },
    });
    expect(verdict.pass).toBe(false);
    expect(verdict.problems).toEqual([
      "screens 1 of 2: 1 BROKEN /games",
      "screens 2 of 2: no report (the job crashed, was cancelled or timed out)",
      "screens 3 of 3: the after pass never ran (no step failed)",
    ]);
  });

  test("fails with no screen shards at all", () => {
    expect(sweepVerdict({ shards: [{ id: "checks-1", name: "checks" }], reports: {} }).pass).toBe(false);
  });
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

  test("a diff image is found in the artifact its report came from (a rerun's attempt)", () => {
    const text = ciSummaryMarkdown(mergeReports({ shards, reports: { "screens-1": { ...screensReport, artifact: "verify-web-screens-1-attempt-2" }, "checks-1": checksReport([run(true, 30)]) } }));
    expect(text).toContain("`verify-web-screens-1-attempt-2/diff/web/admin-org.png`");
  });

  test("a missing report shows as such", () => {
    const text = ciSummaryMarkdown(mergeReports({ shards, reports: { "screens-1": screensReport } }));
    expect(text).toContain("| checks: hop | ✘ no report | - | - |");
  });
});

describe("readShardReports", () => {
  const write = (dir, file, verdict) => {
    mkdirSync(join(dir, file, ".."), { recursive: true });
    writeFileSync(join(dir, file), JSON.stringify({ verdict }));
  };

  test("each shard's report from its own artifact folder", () => {
    const dir = mkdtempSync(join(tmpdir(), "verify-shards-"));
    write(dir, "verify-web-checks-1/report.json", "pass");
    write(dir, "verify-web-screens-1/report.json", "fail");
    expect(readShardReports(dir, [{ id: "checks-1" }, { id: "screens-1" }, { id: "screens-2" }])).toEqual({
      "checks-1": { verdict: "pass", artifact: "verify-web-checks-1" },
      "screens-1": { verdict: "fail", artifact: "verify-web-screens-1" },
      "screens-2": null,
    });
  });

  test("a shard rerun after a failure is read from its newest attempt, not the failed one (#894's run 48675247465)", () => {
    const dir = mkdtempSync(join(tmpdir(), "verify-shards-"));
    write(dir, "verify-web-screens-5-attempt-1/report.json", "fail");
    write(dir, "verify-web-screens-5-attempt-2/report.json", "pass");
    write(dir, "verify-web-checks-1-attempt-1/report.json", "pass");
    write(dir, "verify-web-checks-10-attempt-3/report.json", "fail");
    expect(readShardReports(dir, [{ id: "screens-5" }, { id: "checks-1" }])).toEqual({
      "screens-5": { verdict: "pass", artifact: "verify-web-screens-5-attempt-2" },
      "checks-1": { verdict: "pass", artifact: "verify-web-checks-1-attempt-1" },
    });
  });

  test("attempts are compared as numbers, and an old unnumbered folder is the oldest", () => {
    const dir = mkdtempSync(join(tmpdir(), "verify-shards-"));
    write(dir, "verify-web-checks-1/report.json", "fail");
    write(dir, "verify-web-checks-1-attempt-2/report.json", "fail");
    write(dir, "verify-web-checks-1-attempt-10/report.json", "pass");
    expect(readShardReports(dir, [{ id: "checks-1" }, { id: "screens-1" }])["checks-1"]).toEqual({ verdict: "pass", artifact: "verify-web-checks-1-attempt-10" });
  });

  test("a newest attempt with no report is missing, never an older attempt's report", () => {
    const dir = mkdtempSync(join(tmpdir(), "verify-shards-"));
    write(dir, "verify-web-checks-1-attempt-1/report.json", "pass");
    mkdirSync(join(dir, "verify-web-checks-1-attempt-2"), { recursive: true });
    expect(readShardReports(dir, [{ id: "checks-1" }, { id: "screens-1" }])).toEqual({ "checks-1": null, "screens-1": null });
  });

  test("one shard's artifact, unpacked straight into the folder, is still its report (#711)", () => {
    const dir = mkdtempSync(join(tmpdir(), "verify-shards-"));
    write(dir, "report.json", "pass");
    expect(readShardReports(dir, [{ id: "checks-x3-1" }])).toEqual({ "checks-x3-1": { verdict: "pass", artifact: null } });
  });

  test("a loose report keeps its artifact's name, so the diff image points at it", () => {
    const dir = mkdtempSync(join(tmpdir(), "verify-shards-"));
    write(dir, "report.json", "pass");
    writeFileSync(join(dir, "artifact-name.txt"), "verify-web-screens-1-attempt-1\n");
    const reports = readShardReports(dir, [{ id: "screens-1" }]);
    expect(reports["screens-1"].artifact).toBe("verify-web-screens-1-attempt-1");
    const text = ciSummaryMarkdown(mergeReports({ shards: [shards[0]], reports: { "screens-1": { ...screensReport, artifact: reports["screens-1"].artifact } } }));
    expect(text).toContain("`verify-web-screens-1-attempt-1/diff/web/admin-org.png`");
  });

  test("a report loose in the folder isn't given to one of several shards", () => {
    const dir = mkdtempSync(join(tmpdir(), "verify-shards-"));
    write(dir, "report.json", "pass");
    expect(readShardReports(dir, [{ id: "checks-1" }, { id: "screens-1" }])).toEqual({ "checks-1": null, "screens-1": null });
  });
});

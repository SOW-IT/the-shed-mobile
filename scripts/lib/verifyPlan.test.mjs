import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { matchesGlob } from "node:path";
import { describe, expect, test } from "vitest";
import {
  allRoutes,
  classify,
  formatSweepSummary,
  isVersionOnlyDiff,
  planSweep,
  planRun,
  planVerification,
  readFeatureMap,
  resolveRoutes,
  routeSlug,
  splitGlob,
  SWEEP_TOOLING,
  touchesNativeCode,
  withPrefixedChecks,
} from "./verifyPlan.mjs";

// As written, and as verify reads it: each area's checkPrefixes filled in from the check files.
const writtenMap = JSON.parse(readFileSync(new URL("../verify/feature-map.json", import.meta.url), "utf8"));
const realMap = readFeatureMap();

const map = {
  static: ["**/*.md", "**/*.test.ts"],
  core: ["package.json", "src/components/ui/**"],
  smoke: ["/", "/home"],
  areas: {
    calendar: { files: ["src/components/calendar/**", "convex/calendar.ts"], routes: ["/calendar"] },
    home: { files: ["src/app/(tabs)/home.tsx"], routes: ["/home", "/edit-home"] },
    billing: { files: ["convex/billing.ts"], routes: ["/plans"], unitOnly: true },
  },
  fullOnlyRoutes: ["/no-such-page"],
};

describe("planVerification", () => {
  test("docs and tests only run the static tier", () => {
    const plan = planVerification({ changed: ["README.md", "convex/calendar.test.ts"], map });
    expect(plan.tier).toBe("static");
    expect(plan.routes).toEqual([]);
    expect(plan.unit).toEqual({ kind: "all" });
  });

  test("no changes is static", () => {
    expect(planVerification({ changed: [], map }).reasons).toEqual(["no changes against the base"]);
  });

  test("an area file opens the smoke routes plus that area's routes", () => {
    const plan = planVerification({ changed: ["convex/calendar.ts", "README.md"], map });
    expect(plan.tier).toBe("scoped");
    expect(plan.areas).toEqual(["calendar"]);
    expect(plan.routes).toEqual(["/", "/home", "/calendar"]);
    expect(plan.unit).toEqual({ kind: "related", files: ["convex/calendar.ts"] });
  });

  test("changed tests and static scripts go to vitest related too", () => {
    const plan = planVerification({ changed: ["convex/calendar.ts", "convex/calendar.test.ts", "README.md"], map });
    expect(plan.unit).toEqual({ kind: "related", files: ["convex/calendar.ts", "convex/calendar.test.ts"] });
  });

  test("routes shared with smoke are not repeated", () => {
    expect(planVerification({ changed: ["src/app/(tabs)/home.tsx"], map }).routes).toEqual(["/", "/home", "/edit-home"]);
  });

  test("a core file runs everything", () => {
    const plan = planVerification({ changed: ["convex/calendar.ts", "src/components/ui/buttons.tsx"], map });
    expect(plan.tier).toBe("full");
    expect(plan.reasons).toEqual(["core: src/components/ui/buttons.tsx"]);
    expect(plan.routes).toEqual(["/", "/home", "/calendar", "/edit-home", "/plans", "/no-such-page"]);
  });

  test("an unmapped file stops the run and names the file", () => {
    const plan = planVerification({ changed: ["convex/calendar.ts", "convex/newThing.ts"], map });
    expect(plan.tier).toBe("blocked");
    expect(plan.unmapped).toEqual(["convex/newThing.ts"]);
    expect(plan.routes).toEqual([]);
  });

  test("unattended, an unmapped file runs everything and still reports it", () => {
    const plan = planVerification({ changed: ["convex/newThing.ts"], map, unattended: true });
    expect(plan.tier).toBe("full");
    expect(plan.unmapped).toEqual(["convex/newThing.ts"]);
  });

  test("a unit-only area opens no screens and says so", () => {
    const plan = planVerification({ changed: ["convex/billing.ts"], map });
    expect(plan.tier).toBe("scoped");
    expect(plan.routes).toEqual([]);
    expect(plan.reasons).toContain("billing: unit tests only, no screens open for it");
  });

  test("--full wins over the diff", () => {
    expect(planVerification({ changed: ["README.md"], map, full: true }).tier).toBe("full");
  });

  test("--only takes an area or a route", () => {
    expect(planVerification({ changed: [], map, only: "calendar" }).routes).toEqual(["/", "/home", "/calendar"]);
    expect(planVerification({ changed: [], map, only: "/admin" }).routes).toEqual(["/", "/home", "/admin"]);
    expect(() => planVerification({ changed: [], map, only: "nope" })).toThrow(/no such area/);
  });
});

describe("helpers", () => {
  test("static wins over an area match", () => {
    expect(classify("src/components/calendar/x.test.ts", { ...map, static: ["**/*.test.ts"] })).toEqual({ kind: "static" });
  });

  test("an area that narrows a wider one takes its files from it", () => {
    const games = {
      ...map,
      areas: {
        games: { files: ["src/games/**"], routes: ["/games"] },
        "games-hop": { narrows: ["games"], files: ["src/games/Hop.tsx", "src/world/HopStage.tsx"], routes: ["/games/hop"] },
        world: { files: ["src/world/**"], routes: ["/world"] },
      },
    };
    expect(classify("src/games/Hop.tsx", games)).toEqual({ kind: "area", areas: ["games-hop"] });
    expect(classify("src/games/Frame.tsx", games)).toEqual({ kind: "area", areas: ["games"] });
    expect(classify("src/world/HopStage.tsx", games)).toEqual({ kind: "area", areas: ["games-hop", "world"] });
    expect(planVerification({ changed: ["src/games/Hop.tsx"], map: games }).routes).toEqual(["/", "/home", "/games/hop"]);
  });

  test("resolveRoutes fills holes and drops routes it can't fill", () => {
    expect(resolveRoutes(["/a/{eventId}", "/b/{checkInToken}", "/c"], { eventId: "e1", checkInToken: null })).toEqual([
      { template: "/a/{eventId}", route: "/a/e1" },
      { template: "/c", route: "/c" },
    ]);
  });

  test("routeSlug", () => {
    expect(routeSlug("/")).toBe("root");
    expect(routeSlug("/calendar?view=week")).toBe("calendar_view_week");
  });
});

describe("splitGlob", () => {
  test("a brace list of plain names becomes exact paths", () => {
    expect(splitGlob("shared/{world,plains}.ts")).toEqual({ exact: new Set(["shared/world.ts", "shared/plains.ts"]), patterns: [] });
  });

  test("wildcards stay patterns, item by item", () => {
    expect(splitGlob("convex/{attendance*,events}.ts")).toEqual({ exact: new Set(["convex/events.ts"]), patterns: ["convex/attendance*.ts"] });
    expect(splitGlob("src/world/**")).toEqual({ exact: new Set(), patterns: ["src/world/**"] });
  });

  test("anything it doesn't expand is passed on as written", () => {
    for (const glob of ["a/{b}.ts", "a/{b,{c,d}}.ts", "a/{b,c}/{d,e}.ts", "a/!(b).ts"]) expect(splitGlob(glob)).toEqual({ exact: new Set(), patterns: [glob] });
    expect(splitGlob("LICENSE")).toEqual({ exact: new Set(["LICENSE"]), patterns: [] });
  });

  test("gives matchesGlob's answer for every glob in the map, on every tracked file it could name", () => {
    const tracked = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);
    const globs = [...realMap.static, ...realMap.core, ...Object.values(realMap.areas).flatMap((area) => area.files)];
    const differ = globs.flatMap((glob) => {
      const { exact, patterns } = splitGlob(glob);
      // A file outside the folder before the glob's first special character can't match it either way.
      const folder = glob.slice(0, glob.search(/[*?[{]|$/)).replace(/[^/]*$/, "");
      const named = tracked.filter((file) => file.startsWith(folder));
      const wanted = named.filter((file) => matchesGlob(file, glob));
      const got = named.filter((file) => exact.has(file) || patterns.some((pattern) => matchesGlob(file, pattern)));
      return wanted.length === got.length && wanted.every((file, i) => file === got[i]) ? [] : [glob];
    });
    expect(differ).toEqual([]);
  });
});

describe("checks an area takes by name", () => {
  const areas = {
    games: { files: [], routes: [], checks: ["hop"] },
    plains: { files: [], routes: [], checks: ["person-card"], checkPrefixes: ["plains-"] },
    world: { files: [], routes: [], checkPrefixes: ["plains-", "world-"] },
  };
  const resolved = withPrefixedChecks({ ...map, areas }, ["plains-ruins", "hop", "world-nap", "plains-beach", "person-card", "plainsong", "plains-beach"]);

  test("come after the ones it lists, by name, once each", () => {
    expect(resolved.areas.plains.checks).toEqual(["person-card", "plains-beach", "plains-ruins"]);
    expect(resolved.areas.world.checks).toEqual(["plains-beach", "plains-ruins", "world-nap"]);
  });

  test("an area with no prefix keeps exactly its list", () => {
    expect(resolved.areas.games).toBe(areas.games);
  });

  test("a check an area lists stays where the list has it", () => {
    const listed = withPrefixedChecks({ ...map, areas: { plains: { ...areas.plains, checks: ["plains-ruins", "person-card"] } } }, ["plains-beach", "plains-ruins"]);
    expect(listed.areas.plains.checks).toEqual(["plains-ruins", "person-card", "plains-beach"]);
  });

  test("the checked-in map: a new plains-* check joins the Plains and the World with no edit to the map", () => {
    const files = readdirSync(new URL("../verify/checks/", import.meta.url));
    const before = withPrefixedChecks(writtenMap, files.map((file) => file.split(".")[0]));
    const after = withPrefixedChecks(writtenMap, [...files, "plains-not-written-yet.web.mjs"].map((file) => file.split(".")[0]));
    for (const area of ["plains", "world"]) {
      expect(before.areas[area].checks, area).not.toContain("plains-not-written-yet");
      expect(after.areas[area].checks, area).toContain("plains-not-written-yet");
    }
    expect(before).toEqual(realMap);
  });

  test("the checked-in map lists no check that one of its area's prefixes already takes", () => {
    // Listed too, the next PR copies the line and the two lists conflict again.
    const twice = Object.entries(writtenMap.areas).flatMap(([name, area]) =>
      (area.checks ?? []).filter((check) => (area.checkPrefixes ?? []).some((prefix) => check.startsWith(prefix))).map((check) => `${name}: ${check}`),
    );
    expect(twice).toEqual([]);
  });

  test("every check file is in some area of the map verify reads", () => {
    const names = [...new Set(readdirSync(new URL("../verify/checks/", import.meta.url), { withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => entry.name.split(".")[0]))];
    const placed = new Set(Object.values(realMap.areas).flatMap((area) => area.checks ?? []));
    expect(names.length).toBeGreaterThan(100);
    expect(names.filter((name) => !placed.has(name))).toEqual([]);
  });
});

describe("the checked-in feature map", () => {
  test("an area narrows only areas that exist, and every game's check stays in some area", () => {
    for (const [name, area] of Object.entries(realMap.areas)) {
      for (const wider of area.narrows ?? []) expect(realMap.areas[wider], `${name} narrows ${wider}`).toBeDefined();
    }
    const listed = new Set(Object.values(realMap.areas).flatMap((area) => area.checks ?? []));
    for (const name of ["hop", "chase", "crossing", "slicer", "snakes", "swoop-letterbox", "cafe-memory", "arcade-podium"]) expect(listed.has(name), name).toBe(true);
  });

  test("a Plains file or Plains art opens the Plains, not every World check or the whole app", () => {
    for (const file of ["shared/plainsJobs.ts", "src/world/plains/PlainsView.tsx", "convex/plainsParty.ts", "plains-server/src/index.ts", "assets/images/plains/boar.png"]) {
      expect(classify(file, realMap), file).toEqual({ kind: "area", areas: ["plains"] });
    }
    // The World still runs the Plains checks: a World change can break the way in.
    const plains = realMap.areas.plains.checks;
    expect(plains.filter((name) => name.startsWith("plains-")).length).toBeGreaterThanOrEqual(60);
    expect(plains.filter((name) => !realMap.areas.world.checks.includes(name))).toEqual([]);
    expect(planVerification({ changed: ["src/world/Garden.tsx"], map: realMap }).areas).toEqual(["world"]);
    // The app's own images, fonts and sounds are still core.
    for (const file of ["assets/images/icon.png", "assets/fonts/Inter.ttf", "assets/sounds/coin.mp3"]) expect(classify(file, realMap).kind, file).toBe("core");
  });

  test("Convex's list of functions, only types, opens nothing: the file that was added decides", () => {
    expect(classify("convex/_generated/api.d.ts", realMap).kind).toBe("static");
    expect(planVerification({ changed: ["convex/_generated/api.d.ts", "convex/plainsDungeon.ts"], map: realMap }).areas).toEqual(["plains"]);
  });

  test.each(["api.js", "server.js", "server.d.ts", "dataModel.d.ts", "component.js", "somethingNew.ts"])("any other generated file runs everything: %s", (name) => {
    expect(classify(`convex/_generated/${name}`, realMap).kind).toBe("core");
    expect(planVerification({ changed: [`convex/_generated/${name}`, "convex/_generated/api.d.ts"], map: realMap }).tier).toBe("full");
  });

  test("covers every tracked file", () => {
    const tracked = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);
    expect(tracked.filter((file) => classify(file, realMap).kind === "unmapped")).toEqual([]);
  });

  test("full runs keep every route the CI sweep opened before the map existed", () => {
    expect(allRoutes(realMap)).toEqual(expect.arrayContaining(["/", "/home", "/admin?tab=system", "/no-such-page"]));
  });

  test("no route contains a comma (safe for --routes CSV)", () => {
    expect(allRoutes(realMap).filter((route) => route.includes(","))).toEqual([]);
  });

  test("every SWEEP_TOOLING path exists in the repo", () => {
    const root = new URL("../..", import.meta.url);
    expect(SWEEP_TOOLING.filter((file) => !existsSync(new URL(file, root)))).toEqual([]);
  });
});

describe("isVersionOnlyDiff", () => {
  test("accepts diffs that only change version lines", () => {
    const diff = [
      "@@ -3 +3 @@",
      '-  "version": "2.13.50",',
      '+  "version": "2.13.51",',
      "@@ -9 +9 @@",
      '-      "version": "2.13.50",',
      '+      "version": "2.13.51",',
    ].join("\n");
    expect(isVersionOnlyDiff(diff)).toBe(true);
  });

  test("rejects empty diffs or diffs touching anything besides version", () => {
    expect(isVersionOnlyDiff("")).toBe(false);
    expect(isVersionOnlyDiff('-  "version": "2.13.50",\n+  "version": "2.13.51",\n+  "private": true')).toBe(false);
  });
});

describe("planSweep", () => {
  test("skips the browser run for static-only changes", () => {
    const plan = planSweep({ changed: ["README.md", "convex/calendar.test.ts"], map });
    expect(plan.run).toBe(false);
    expect(plan.tier).toBe("static");
    expect(plan.routes).toEqual([]);
  });

  test("a seed that only gained people opens no screen of its own; one that changed opens them all", () => {
    const changed = ["scripts/lib/sweepSeedData.mjs"];
    const real = readFeatureMap();
    expect(planSweep({ changed, map: real, seedOnlyAdds: true }).run).toBe(false);
    expect(planSweep({ changed, map: real }).tier).toBe("full");
    expect(planSweep({ changed: [...changed, "scripts/sweep.mjs"], map: real, seedOnlyAdds: true }).tier).toBe("full");
  });

  test("skips the browser run for unit-only areas", () => {
    const plan = planSweep({ changed: ["convex/billing.ts"], map });
    expect(plan.run).toBe(false);
    expect(plan.tier).toBe("scoped");
    expect(plan.routes).toEqual([]);
  });

  test("scopes PR runs to smoke plus affected areas", () => {
    const plan = planSweep({ changed: ["convex/calendar.ts", "README.md"], map });
    expect(plan.run).toBe(true);
    expect(plan.tier).toBe("scoped");
    expect(plan.areas).toEqual(["calendar"]);
    expect(plan.routes).toEqual(["/", "/home", "/calendar"]);
  });

  test("runs every screen on core or unmapped files", () => {
    const core = planSweep({ changed: ["src/components/ui/button.tsx"], map });
    expect(core.run).toBe(true);
    expect(core.tier).toBe("full");
    expect(core.routes).toEqual(allRoutes(map));

    const unmapped = planSweep({ changed: ["convex/newThing.ts"], map });
    expect(unmapped.run).toBe(true);
    expect(unmapped.tier).toBe("full");
    expect(unmapped.unmapped).toEqual(["convex/newThing.ts"]);
  });

  test("runs every screen when sweep or CI tooling itself changed", () => {
    const plan = planSweep({ changed: ["scripts/sweep.mjs", "README.md"], map: realMap });
    expect(plan.run).toBe(true);
    expect(plan.tier).toBe("full");
    expect(plan.reasons).toEqual(["sweep tooling: scripts/sweep.mjs"]);
    expect(plan.routes).toEqual(allRoutes(realMap));
  });

  test("does not trigger a full sweep for tooling test files or feature-map updates alone", () => {
    const testOnly = planSweep({ changed: ["scripts/lib/verifyPlan.test.mjs"], map: realMap });
    expect(testOnly.run).toBe(false);
    expect(testOnly.tier).toBe("static");

    const featurePlusMap = planSweep({
      changed: ["src/world/Person.tsx", "scripts/verify/feature-map.json"],
      map: realMap,
    });
    expect(featurePlusMap.run).toBe(true);
    expect(featurePlusMap.tier).toBe("scoped");
    expect(featurePlusMap.areas).toEqual(["world"]);
  });

  test("runs every screen when full is requested (push to main)", () => {
    const plan = planSweep({ changed: ["README.md"], map, full: true });
    expect(plan.run).toBe(true);
    expect(plan.tier).toBe("full");
    expect(plan.routes).toEqual(allRoutes(map));
  });

  test("formatSweepSummary describes skipped, scoped and full runs", () => {
    const skipped = formatSweepSummary(planSweep({ changed: ["README.md"], map }), { bumped: ["app.json"], base: "HEAD^1 @ abc1234" });
    expect(skipped).toContain("`static`");
    expect(skipped).toContain("skipping Playwright");
    expect(skipped).toContain("`app.json`");

    const scoped = formatSweepSummary(planSweep({ changed: ["convex/calendar.ts"], map }));
    expect(scoped).toContain("`calendar`");
    expect(scoped).toContain("`/calendar`");

    const full = formatSweepSummary(planSweep({ changed: ["convex/newThing.ts"], map }));
    expect(full).toContain("Running **full** web sweep");
    expect(full).toContain("`convex/newThing.ts`");
  });
});

describe("planRun", () => {
  const runMap = {
    ...map,
    nativeFiles: ["**/*.native.tsx"],
    areas: {
      ...map.areas,
      calendar: { ...map.areas.calendar, checks: ["week-swipe"] },
      home: { ...map.areas.home, checks: ["small-targets"] },
    },
  };
  // week-swipe has an iOS flow, small-targets is web only.
  const hasIosCheck = (name) => name === "week-swipe";
  const unset = { before: null, web: null, ios: null };
  const run = (changed, { flags = unset, onMain = false, nativeFiles = [], only = null, full = false } = {}) => {
    const plan = planVerification({ changed, map: runMap, only, full });
    return planRun({ plan, map: runMap, changed, onMain, flags, hasIosCheck, nativeFiles });
  };

  test("a PR touching an area with an iOS check: after only, web and iOS", () => {
    const result = run(["convex/calendar.ts"]);
    expect(result).toMatchObject({ everything: false, before: false, web: true, ios: true });
    expect(result.reasons).toEqual(["iOS: calendar has iOS checks"]);
  });

  test("a PR touching an area with web checks only: web only, and says how to add iOS", () => {
    const result = run(["src/app/(tabs)/home.tsx"]);
    expect(result).toMatchObject({ before: false, web: true, ios: false });
    expect(result.reasons[0]).toMatch(/^web only: .*--ios/);
  });

  test("a native file or a touch line adds iOS", () => {
    expect(run(["src/app/(tabs)/home.tsx", "src/components/home/Pager.native.tsx"]).reasons).toEqual([
      "iOS: native or touch code in src/components/home/Pager.native.tsx",
    ]);
    expect(run(["src/app/(tabs)/home.tsx"], { nativeFiles: ["src/app/(tabs)/home.tsx"] }).ios).toBe(true);
  });

  test("a core change runs everything", () => {
    const result = run(["src/components/ui/buttons.tsx"]);
    expect(result).toMatchObject({ everything: true, before: true, web: true, ios: true });
  });

  test("--full runs everything", () => {
    expect(run(["src/app/(tabs)/home.tsx"], { full: true })).toMatchObject({ everything: true, before: true, ios: true });
  });

  test("on main, everything", () => {
    expect(run(["src/app/(tabs)/home.tsx"], { onMain: true })).toMatchObject({ everything: true, before: true, web: true, ios: true });
  });

  test("flags override the defaults both ways", () => {
    expect(run(["src/app/(tabs)/home.tsx"], { flags: { before: true, web: false, ios: true } })).toMatchObject({ before: true, web: false, ios: true });
    expect(run(["src/components/ui/buttons.tsx"], { flags: { before: false, web: null, ios: false } })).toMatchObject({ before: false, web: true, ios: false });
  });

  test("--only <area> uses that area's checks", () => {
    expect(run([], { only: "calendar" }).ios).toBe(true);
    expect(run([], { only: "home" }).ios).toBe(false);
  });

  test("--only /route uses the checks of the areas that list it, not the smoke routes'", () => {
    expect(run([], { only: "/calendar" }).ios).toBe(true);
    expect(run([], { only: "/edit-home" }).ios).toBe(false);
  });

  test("the real map: a game, a devotionals screen and the theme", () => {
    const real = (changed) => {
      const plan = planVerification({ changed, map: realMap });
      const checks = new Set(readdirSync(new URL("../verify/checks", import.meta.url)).filter((f) => f.endsWith(".ios.yaml")).map((f) => f.replace(/\.ios\.yaml$/, "")));
      return { plan, run: planRun({ plan, map: realMap, changed, onMain: false, flags: unset, hasIosCheck: (name) => checks.has(name) }) };
    };
    const game = real(["src/components/games/HopGame.tsx"]);
    expect(game.plan.areas).toEqual(["games-hop"]);
    expect(game.plan.routes.every((route) => ["/", "/org"].includes(route) || route.startsWith("/games/hop"))).toBe(true);
    expect(game.run).toMatchObject({ before: false, web: true, ios: true });
    const devotionals = real(["src/components/devotionals/DevotionalEditor.tsx"]);
    expect(devotionals.plan.areas).toEqual(["devotionals"]);
    expect(devotionals.run).toMatchObject({ before: false, web: true, ios: true });
    const calendar = real(["src/components/calendar/EventBar.tsx"]);
    expect(calendar.run).toMatchObject({ before: false, web: true, ios: true });
    const music = real(["src/components/music/ToReviewTab.tsx"]);
    expect(music.run).toMatchObject({ before: false, web: true, ios: false });
    const theme = real(["src/theme.ts"]);
    expect(theme.plan.tier).toBe("full");
    expect(theme.run).toMatchObject({ everything: true, before: true, web: true, ios: true });
  });
});

describe("touchesNativeCode", () => {
  test("finds gesture, touch, iOS-only and haptics lines among the changed lines", () => {
    for (const line of [
      '+import { Gesture } from "react-native-gesture-handler";',
      "-  const pan = Gesture.Pan();",
      "+  const responder = PanResponder.create({});",
      "+  <View onTouchStart={start} />",
      '+  if (Platform.OS === "ios") return;',
      "+  void Haptics.selectionAsync();",
    ]) expect(touchesNativeCode(`--- a/x.tsx\n+++ b/x.tsx\n@@ -1 +1 @@\n${line}`)).toBe(true);
  });

  test("ignores unchanged context and plain lines", () => {
    expect(touchesNativeCode('--- a/x.tsx\n+++ b/x.tsx\n@@ -1,2 +1,2 @@\n import { Gesture } from "react-native-gesture-handler";\n-const a = 1;\n+const a = 2;')).toBe(false);
    expect(touchesNativeCode("")).toBe(false);
  });
});

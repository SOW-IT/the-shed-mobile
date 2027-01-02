import { readdirSync, readFileSync } from "node:fs";
import { matchesGlob } from "node:path";
import { SEED_FILE } from "./seedDiff.mjs";

/**
 * @typedef {{ files: string[], routes: string[], unitOnly?: boolean, checks?: string[], checkPrefixes?: string[], narrows?: string[] }} Area
 * @typedef {{
 *   static: string[], core: string[], smoke: string[],
 *   areas: Record<string, Area>, fullOnlyRoutes: string[], nativeFiles?: string[], everyCheck?: string[]
 * }} FeatureMap
 * @typedef {{ kind: "all" } | { kind: "related", files: string[] } | { kind: "none" }} UnitRun
 * @typedef {{
 *   tier: "static" | "scoped" | "full" | "blocked",
 *   reasons: string[], unmapped: string[], areas: string[], routes: string[], unit: UnitRun
 * }} Plan
 */

/**
 * A glob split once into the exact paths it names and the patterns left to
 * match. matchesGlob parses its glob on every call, and the map's brace
 * lists name dozens of files each: classifying every tracked file took 14 s
 * in the test that does it (over its 20 s limit on CI, #834). A brace list
 * of plain names becomes a set lookup; anything with a wildcard, nested
 * braces or other glob syntax still goes to matchesGlob as written.
 * @param {string} glob
 */
export const splitGlob = (glob) => {
  const group = /^([^{}]*)\{([^{}]*,[^{}]*)\}([^{}]*)$/.exec(glob);
  const expanded = group ? group[2].split(",").map((item) => `${group[1]}${item}${group[3]}`) : [glob];
  const plain = (path) => !/[*?[\]{}()!+@\\]/.test(path);
  return { exact: new Set(expanded.filter(plain)), patterns: expanded.filter((path) => !plain(path)) };
};

const split = new Map();
const matches = (file, glob) => {
  if (!split.has(glob)) split.set(glob, splitGlob(glob));
  const { exact, patterns } = split.get(glob);
  return exact.has(file) || patterns.some((pattern) => matchesGlob(file, pattern));
};

const matchesAny = (file, globs) => globs.some((glob) => matches(file, glob));

const unique = (items) => [...new Set(items)];

/**
 * The map with each area's checks filled in: the ones it lists, in that
 * order, then every check in `checkNames` that starts with one of the area's
 * `checkPrefixes`, by name. So a new `plains-*.web.mjs` joins the Plains and
 * the World by being there, and its PR doesn't edit the map.
 *
 * Until 15 Dec 2026 both areas listed every Plains check on one line each
 * (1,436 and 1,952 characters), and each PR with a new check added to both
 * lines: 28 of the 41 merges that changed the map from 8 to 15 Dec changed
 * nothing else in it, and 33 of the week's 67 conflicting merges of `main`
 * into a PR conflicted in the map, 28 of them only there because of those
 * names. The two lists had also drifted apart:
 * plains-kill-quest (#832) and plains-skills-hud (#830) were in the World's
 * and not the Plains', so no Plains PR ran them.
 * @param {FeatureMap} map
 * @param {string[]} checkNames every check there is a file for, on any platform
 * @returns {FeatureMap}
 */
export const withPrefixedChecks = (map, checkNames) => ({
  ...map,
  areas: Object.fromEntries(
    Object.entries(map.areas).map(([name, area]) => {
      const prefixes = area.checkPrefixes ?? [];
      if (prefixes.length === 0) return [name, area];
      const listed = area.checks ?? [];
      const named = unique(checkNames).filter((check) => prefixes.some((prefix) => check.startsWith(prefix)) && !listed.includes(check));
      return [name, { ...area, checks: [...listed, ...named.sort()] }];
    }),
  ),
});

const VERIFY_DIR = new URL("../verify/", import.meta.url);

/** A check's name is its file's, up to the first dot: `hop.web.mjs` and `hop.ios.yaml` are both `hop`. */
const checkNamesIn = (files) => unique(files.map((file) => file.split(".")[0]));

/**
 * scripts/verify/feature-map.json as verify reads it, with each area's
 * `checkPrefixes` filled in from the files in scripts/verify/checks.
 * @returns {FeatureMap}
 */
export const readFeatureMap = () => {
  const map = JSON.parse(readFileSync(new URL("feature-map.json", VERIFY_DIR), "utf8"));
  const files = readdirSync(new URL("checks/", VERIFY_DIR), { withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => entry.name);
  return withPrefixedChecks(map, checkNamesIn(files));
};

/**
 * Every PR bumps `"version"` in these three files, which would make each one a
 * full run. A change to nothing but `"version"` lines doesn't count.
 */
export const VERSION_FILES = ["package.json", "package-lock.json", "app.json"];

/** Whether a unified-0 git diff touches nothing but JSON `"version"` lines. */
export const isVersionOnlyDiff = (diff) => {
  const lines = diff.split("\n").filter((l) => /^[+-](?![+-])/.test(l));
  return lines.length > 0 && lines.every((l) => /^[+-]\s*"version": "[^"]*",?$/.test(l));
};

/**
 * Sweep and CI files that live under `static` in the feature map, but should
 * still trigger a full CI web sweep whenever a PR changes them.
 * `scripts/verify/feature-map.json` is deliberately excluded because feature
 * PRs routinely add new files or checks there and should stay scoped.
 */
export const SWEEP_TOOLING = [
  ".github/workflows/ci.yml",
  "scripts/sweep.mjs",
  "scripts/ci-install-chromium.sh",
  "scripts/ci-chromium-starts.mjs",
  "scripts/sweep-backend.sh",
  "scripts/sweep-seed.mjs",
  "scripts/sweep-plan.mjs",
  "scripts/lib/diffFiles.mjs",
  "scripts/lib/schemaDiff.mjs",
  "scripts/lib/seedDiff.mjs",
  "scripts/lib/seedTarget.mjs",
  "scripts/lib/sweepSeedData.mjs",
  "scripts/lib/verifyPlan.mjs",
  "scripts/lib/stableFrames.mjs",
  "scripts/lib/sweepShards.mjs",
  "scripts/lib/sweepScreen.mjs",
  "scripts/lib/sweepSettle.mjs",
  "scripts/lib/sweepVerdict.mjs",
  "scripts/lib/tapTargets.mjs",
  "scripts/verify/tap-targets-allow.json",
];

/** Every route a full run opens, in map order. */
export const allRoutes = (map) =>
  unique([...map.smoke, ...Object.values(map.areas).flatMap((area) => area.routes), ...map.fullOnlyRoutes]);

/**
 * Which rule each changed file falls under: static wins, then core, then every
 * matching area. An area that `narrows` a wider one takes its files from it: a
 * file in Hop's own area (which narrows "games") opens Hop's screens, not every
 * game's, while a games file no game claims still opens the games area.
 */
export const classify = (file, map) => {
  if (matchesAny(file, map.static)) return { kind: "static" };
  if (matchesAny(file, map.core)) return { kind: "core" };
  const matched = Object.entries(map.areas)
    .filter(([, area]) => matchesAny(file, area.files))
    .map(([name]) => name);
  const narrowed = new Set(matched.flatMap((name) => map.areas[name].narrows ?? []));
  const areas = matched.filter((name) => !narrowed.has(name));
  return areas.length > 0 ? { kind: "area", areas } : { kind: "unmapped" };
};

/**
 * A deleted file whose map rule went with it is left out of the plan: the files that imported it changed too, and they
 * decide. Not one of Convex's: a caller that names its function in a string (some web checks do) needn't change, so
 * callers add these to the map's core and everything runs.
 */
export const deletedUnmapped = (deleted, map) => {
  const unmapped = deleted.filter((file) => classify(file, map).kind === "unmapped");
  const convex = unmapped.filter((file) => /^convex\/.+\.[jt]s$/.test(file));
  return { left: unmapped.filter((file) => !convex.includes(file)), convex };
};

// Changed tests run too, and so do the tests of changed static code (scripts).
const isCodeOrTest = (file) => /\.(ts|tsx|mjs|js)$/.test(file);

/**
 * Pick what to run for a diff.
 * @param {{ changed: string[], map: FeatureMap, full?: boolean, only?: string | null, unattended?: boolean }} input
 * @returns {Plan}
 */
export const planVerification = ({ changed, map, full = false, only = null, unattended = false }) => {
  const fullPlan = (reasons, unmapped = []) => ({
    tier: "full",
    reasons,
    unmapped,
    areas: Object.keys(map.areas),
    routes: allRoutes(map),
    unit: { kind: "all" },
  });

  if (full) return fullPlan(["--full"]);

  if (only) {
    if (only.startsWith("/")) {
      return { tier: "scoped", reasons: [`--only ${only}`], unmapped: [], areas: [], routes: unique([...map.smoke, only]), unit: { kind: "none" } };
    }
    const area = map.areas[only];
    if (!area) throw new Error(`--only ${only}: no such area. Areas: ${Object.keys(map.areas).join(", ")}`);
    return { tier: "scoped", reasons: [`--only ${only}`], unmapped: [], areas: [only], routes: unique([...map.smoke, ...area.routes]), unit: { kind: "none" } };
  }

  const classified = changed.map((file) => ({ file, ...classify(file, map) }));
  const unmapped = classified.filter((c) => c.kind === "unmapped").map((c) => c.file);
  if (unmapped.length > 0) {
    if (unattended) return fullPlan([`${unmapped.length} file(s) match no rule in the feature map; unattended, so running everything`], unmapped);
    return {
      tier: "blocked",
      reasons: [`${unmapped.length} file(s) match no rule in the feature map`],
      unmapped,
      areas: [],
      routes: [],
      unit: { kind: "none" },
    };
  }

  const core = classified.filter((c) => c.kind === "core").map((c) => c.file);
  if (core.length > 0) return fullPlan(core.map((file) => `core: ${file}`));

  const touched = classified.filter((c) => c.kind === "area");
  if (touched.length === 0) {
    return {
      tier: "static",
      reasons: changed.length === 0 ? ["no changes against the base"] : ["every changed file is static"],
      unmapped: [],
      areas: [],
      routes: [],
      unit: { kind: "all" },
    };
  }

  const areaNames = unique(touched.flatMap((c) => c.areas));
  const reasons = touched.map((c) => `${c.areas.join(", ")}: ${c.file}`);
  const unitOnly = areaNames.filter((name) => map.areas[name].unitOnly);
  for (const name of unitOnly) reasons.push(`${name}: unit tests only, no screens open for it`);
  const screenAreas = areaNames.filter((name) => !map.areas[name].unitOnly);
  return {
    tier: "scoped",
    reasons,
    unmapped: [],
    areas: areaNames,
    routes: screenAreas.length > 0 ? unique([...map.smoke, ...screenAreas.flatMap((name) => map.areas[name].routes)]) : [],
    unit: { kind: "related", files: classified.filter((c) => c.kind !== "core").map((c) => c.file).filter(isCodeOrTest) },
  };
};

/**
 * Plan the CI web sweep for a diff. On `push` to main (`full: true`) or when
 * sweep/CI tooling itself changed, runs every screen. Otherwise reuses the
 * feature map in unattended mode: static-only and unit-only PRs skip the
 * browser run, area PRs check smoke + affected routes, and core/unmapped files
 * run every screen.
 * @param {{ changed: string[], map: FeatureMap, full?: boolean, tooling?: readonly string[], seedOnlyAdds?: boolean }} input seedOnlyAdds: the seed changed by added people alone (seedDiff.mjs), which show on no screen the sweep opens
 */
export const planSweep = ({ changed, map, full = false, tooling = SWEEP_TOOLING, seedOnlyAdds = false }) => {
  if (full) {
    return {
      run: true,
      tier: "full",
      reasons: ["full sweep requested"],
      unmapped: [],
      areas: Object.keys(map.areas),
      routes: allRoutes(map),
    };
  }

  const plan = planVerification({ changed, map, unattended: true });
  const touchedTooling = changed.filter((file) => matchesAny(file, tooling) && !(seedOnlyAdds && file === SEED_FILE));
  if (touchedTooling.length > 0) {
    return {
      run: true,
      tier: "full",
      reasons: [...touchedTooling.map((file) => `sweep tooling: ${file}`), ...plan.reasons.filter((r) => plan.tier === "full")],
      unmapped: plan.unmapped,
      areas: Object.keys(map.areas),
      routes: allRoutes(map),
    };
  }

  return {
    run: plan.routes.length > 0,
    tier: plan.tier,
    reasons: plan.reasons,
    unmapped: plan.unmapped,
    areas: plan.areas,
    routes: plan.routes,
  };
};

/** Plain markdown summary for logs and GitHub step summaries. */
export const formatSweepSummary = (plan, { bumped = [], base = null } = {}) => {
  const lines = [
    `### Web sweep plan: \`${plan.tier}\`${base ? ` (against \`${base}\`)` : ""}`,
    "",
  ];
  if (!plan.run) {
    lines.push("No screens affected — skipping Playwright, local Convex, and Expo web.");
  } else if (plan.tier === "full") {
    lines.push(`Running **full** web sweep (${plan.routes.length} routes, 4 roles).`);
  } else {
    lines.push(`Running **scoped** web sweep for ${plan.areas.map((a) => `\`${a}\``).join(", ")} (${plan.routes.length} routes, 4 roles).`);
  }
  if (plan.reasons.length > 0) {
    lines.push("", "**Reasons:**", ...plan.reasons.map((r) => `- ${r}`));
  }
  if (bumped.length > 0) {
    lines.push("", `Ignored version-only bump(s): ${bumped.map((f) => `\`${f}\``).join(", ")}`);
  }
  if (plan.unmapped.length > 0) {
    lines.push("", "**Unmapped files (add to `scripts/verify/feature-map.json`):**", ...plan.unmapped.map((f) => `- \`${f}\``));
  }
  if (plan.run && plan.tier === "scoped") {
    lines.push("", "**Routes:**", ...plan.routes.map((r) => `- \`${r}\``));
  }
  return lines.join("\n");
};

/**
 * Fill `{eventId}`-style holes from the sweep seed and drop routes whose value
 * is missing. Each keeps its template, which names its screenshots so a
 * before and an after run (with different ids) pair up.
 */
export const resolveRoutes = (templates, seed) =>
  templates.flatMap((template) => {
    let missing = false;
    const route = template.replace(/\{(\w+)\}/g, (_, key) => {
      const value = seed?.[key];
      if (value === undefined || value === null) missing = true;
      return String(value ?? "");
    });
    return missing ? [] : [{ template, route }];
  });

/** A filename-safe name for a route, shared by the web and iOS screenshots. */
export const routeSlug = (route) =>
  route.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "root";

/**
 * Changed lines that only mean something on a phone: gestures, touch
 * handlers, iOS-only branches, haptics. A diff with one of these runs iOS
 * even when its area has no iOS check.
 */
const NATIVE_LINE = /react-native-gesture-handler|\bGesture\.|PanResponder|onTouch(Start|Move|End)|Platform\.OS\s*[!=]==?\s*["']ios["']|expo-haptics|\bHaptics\./;

/** Whether a unified git diff adds or removes a native or touch line. */
export const touchesNativeCode = (diff) =>
  diff.split("\n").some((line) => /^[+-](?![+-])/.test(line) && NATIVE_LINE.test(line));

/**
 * Which passes and platforms a run covers, given the plan and the flags.
 *
 * On `main`, and for a full plan (`--full`, a core change, unmapped files run
 * unattended), it's everything: a before pass on the base, web and iOS. On a
 * PR branch a scoped run is the after pass only, on web, plus iOS when one of
 * its areas has an iOS check or the diff touches native or touch code.
 * `--before`/`--no-before`, `--web`/`--no-web` and `--ios`/`--no-ios`
 * override the defaults either way.
 * @param {{
 *   plan: Plan, map: FeatureMap, changed: string[], onMain: boolean,
 *   flags: { before: boolean | null, web: boolean | null, ios: boolean | null },
 *   hasIosCheck: (name: string) => boolean, nativeFiles?: string[],
 * }} input
 * @returns {{ everything: boolean, before: boolean, web: boolean, ios: boolean, reasons: string[] }}
 */
export const planRun = ({ plan, map, changed, onMain, flags, hasIosCheck, nativeFiles = [] }) => {
  const everything = onMain || plan.tier === "full";
  const reasons = [];
  if (onMain) reasons.push("on main: before and after, web and iOS");
  else if (everything) reasons.push("full plan: before and after, web and iOS");
  let ios = flags.ios;
  if (ios === null && everything) ios = true;
  if (ios === null) {
    // `--only /route`: the areas that list that route decide.
    const areas = plan.areas.length > 0
      ? plan.areas
      : Object.keys(map.areas).filter((name) => map.areas[name].routes.some((route) => plan.routes.includes(route) && !map.smoke.includes(route)));
    const checked = areas.filter((name) => (map.areas[name].checks ?? []).some(hasIosCheck));
    const native = unique([...changed.filter((file) => matchesAny(file, map.nativeFiles ?? [])), ...nativeFiles]);
    for (const name of checked) reasons.push(`iOS: ${name} has iOS checks`);
    for (const file of native) reasons.push(`iOS: native or touch code in ${file}`);
    ios = checked.length > 0 || native.length > 0;
    if (!ios) reasons.push("web only: no area here has an iOS check and the diff has no native or touch code (--ios to add it)");
  }
  return {
    everything,
    before: flags.before ?? everything,
    web: flags.web ?? true,
    ios,
    reasons,
  };
};

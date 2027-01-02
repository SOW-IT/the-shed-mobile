// CI's "Verify web" check: the web half of scripts/verify.mjs, run on
// GitHub's runners for every PR. One job would run a PR's area checks one
// after another (the World's twelve take about 11 min), so the plan splits
// the work into shards that run side by side, and a last job merges their
// report.json files into one report (docs/verification.md, "Verify web in
// CI"). Node built-ins only: the plan job runs before `npm ci`.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, matchesGlob } from "node:path";
import { blocking, describeChecks, passedOnSecondTry } from "./verifyChecks.mjs";
import { SCHEMA_FILE } from "./schemaDiff.mjs";
import { SEED_FILE } from "./seedDiff.mjs";
import { classify, planVerification, SWEEP_TOOLING } from "./verifyPlan.mjs";

/**
 * Verify's own code. A PR that changes any of it runs every web check, and
 * the before and after pass on one small area, so a broken verify shows on
 * the PR that broke it. scripts/verify/feature-map.json isn't here, for the
 * reason it isn't in SWEEP_TOOLING: feature PRs add to it all the time.
 */
export const VERIFY_TOOLING = [
  ".github/workflows/ci.yml",
  "scripts/verify.mjs",
  "scripts/verify-ci.mjs",
  "scripts/serve-web.mjs",
  "scripts/sweep.mjs",
  "scripts/sweep-seed.mjs",
  "scripts/lib/diffFiles.mjs",
  "scripts/lib/imageDiff.mjs",
  "scripts/lib/schemaDiff.mjs",
  "scripts/lib/seedDiff.mjs",
  "scripts/lib/seedTarget.mjs",
  "scripts/lib/stableFrames.mjs",
  "scripts/lib/sweepSeedData.mjs",
  "scripts/lib/sweepShards.mjs",
  "scripts/lib/sweepScreen.mjs",
  "scripts/lib/sweepSettle.mjs",
  "scripts/lib/sweepVerdict.mjs",
  "scripts/lib/verifyChecks.mjs",
  "scripts/lib/verifyCi.mjs",
  "scripts/lib/verifyPhase.mjs",
  "scripts/lib/verifyPlan.mjs",
  "scripts/lib/verifyPorts.mjs",
  "scripts/lib/verifyReport.mjs",
  "scripts/lib/visualVerdict.mjs",
  "scripts/lib/webBuildCache.mjs",
];

/** The area whose checks sign in as the people the seed adds (SEED_FILE's fighters). */
const SEEDED_AREA = "plains";

/** The area whose screens a tooling-only PR renders before and after. */
const CANARY_AREA = "home";

/**
 * Seconds a check takes in a CI job: the median of its passing runs in
 * recent PR runs' Verify web reports. `node scripts/check-seconds.mjs --days 3
 * --write` measures them again and rewrites this table. Only the ones well
 * off the usual are listed. Only the split uses them: a wrong number makes
 * one shard slower, never skips a check. The first table (1-3 Dec) had 22
 * checks and no Plains ones; by 13 Dec half the Plains checks took 50-130 s,
 * so a full plan's slowest shard ran 15-19 min while the planner thought it
 * was about 10. By 17 Dec the 12-14 Dec table was a median 62 s off a
 * shard's checks (plains-map-layouts, at the usual 30, took 173-189). Checks
 * have run on a build, two sets side by side, since 25 Dec: the table from
 * Metro was a median 300 s off a job's checks, and this one is about 40 off
 * the jobs it was made from.
 */
// Measured: each check's median of its newest 10 passing runs in 102 PR runs since 2026-12-28 (10996 rows), node scripts/check-seconds.mjs.
export const CHECK_SECONDS = {
  beat: 240, "plains-giant-bull": 173, "plains-cloudtop": 152, "spot-on": 140, "plains-giant-monkey": 139,
  "plains-crystal-spider": 136, "plains-golem-king": 136, mahjong: 131, "plains-great-yeti": 129,
  "plains-terraces-monsters": 125, "plains-paper-dragon": 123, "plains-metro-4": 115, "game-over-back": 107,
  "plains-flyers": 103, "plains-minis": 102, "plains-map-layouts-far": 97, "mahjong-landscape": 93,
  "plains-map-layouts": 88, gnome: 86, chase: 83, "backyard-chat": 82, "plains-terraces": 82, "arcade-crowd": 78,
  golf: 77, "plains-light": 74, slicer: 66, "plains-outpost": 65, hop: 62, "plains-mountains": 62, "plains-metro-2": 60,
  "guest-games": 59, "plains-caverns-deep": 58, "plains-metro": 57, "garden-chairs": 54, "world-idle-commits": 54,
  "plains-ruins": 53, "plains-skill-tree": 53, "coins-rewin": 52, "plains-desert": 51, "twig-absence": 51, guess: 49,
  "plains-cave-camp": 45, "plains-cellar": 45, "plains-archer-upgrades": 44, crossing: 43, "plains-beach": 43,
  "plains-top-fence": 42, "world-nap": 42, "game-interrupts": 41, "farm-help-notices": 39, "home-furniture": 39,
  "plains-metro-3": 39, "shooter-guns": 37, "plains-party": 35, "plains-warrior-upgrades": 35, "person-card": 25,
  "plains-pierce-charge": 25, "world-map-gestures": 25, "arcade-podium": 24, "plains-reach-ring": 24,
  "plains-skill-ready": 24, "frame-rate": 23, "plains-arcane-beam": 23, stack: 23, "cafe-stones": 22, "game-pieces": 22,
  harvest: 22, "profile-staff-only": 22, "character-camera": 21, doubles: 21, "leaderboard-hub": 21,
  "plains-archer-layer3": 21, "plains-skills-hud": 21, "world-chat-paging": 21, "chapel-pews": 20, outfits: 20,
  "plains-bonfire": 20, "world-map-counts": 20, "cafe-alike": 19, "plains-class-moves": 19, "plains-highlands": 19,
  "plains-portal-level": 19, "plains-quarry": 19, "plains-chat-reactions": 18, "plains-dark": 18,
  "plains-group-heal": 17, "plains-map-changed": 17, "plains-masteries": 17, "cafe-bot": 16, "member-profile": 16,
  "plains-own-stats": 16, "plains-skill-cancel": 16, "arcade-cards": 15, "farm-chat-over-prices": 15,
  "plains-blink-walls": 15, "plains-quest-maps": 15, "plains-rogue-layer3": 15, "plains-warrior-layer3": 15,
  studies: 15, "games-keep-progress": 14, "plains-awakening": 14, "plains-charge": 14, "plains-class-notice": 14,
  "steps-drag": 14, "game-leaderboard-button": 13, "small-targets": 13, "cafe-back-confirm": 12, "eye-shapes": 12,
  "leaderboard-in-game": 12, "plains-player-hp": 12, "cafe-memory": 11, "director-stand-ins": 11, "plains-key-aim": 11,
  "plains-kill-quest": 11, "plains-layer3-tree": 11, "plains-ranged-creep": 11, "plains-top-gear": 11, "rps-ask": 11,
  "wilfred-potions": 11, "discard-changes": 10, "plains-bag-equip": 10, "cafe-mancala": 9, "dropped-connection": 9,
  "failed-token-refresh": 9, "world-sound": 8, "cafe-reversi": 7, "games-landscape": 7, "passage-multi": 7,
  "passage-picker-close": 7, "people-signed-out": 7, "plains-class-hud": 7, "plains-teleport": 7, "swoop-letterbox": 7,
  "world-map-zoom": 7, "nav-games": 6, "offline-back-online": 6, "plains-ranks-back": 6, "arcade-party-games": 5,
  "bank-edit-deleted": 5, "coins-podium": 5, "devotional-invite": 5, "finance-settings-delegate": 5, "hop-scroll": 4,
  "leaderboard-link-tab": 4, "merge-suggestions": 4, "plains-lit-turn": 3, "update-blocker": 3,
};
export const USUAL_CHECK_SECONDS = 30;
/**
 * Sets of checks a job runs side by side (verify --lanes). On four cores, 50
 * checks in pairs of sets passed as they do one at a time (25 Dec 2026).
 */
const LANES = 2;
/**
 * What one lane's checks should add up to, in those seconds. A full run (147
 * checks, about 5,300 s by the table, 25 Dec 2026) fills all eight jobs with
 * two lanes of about 330 s. More, shorter jobs would each spend another 3 to
 * 4 minutes on setup: twelve end a full run 1.6 minutes sooner for 15 more
 * machine minutes, while GitHub runs only 20 of our jobs at once.
 */
const LANE_SECONDS = 170;
const MAX_CHECK_SHARDS = 8;
/** A changed check runs this many times in a row (docs/verification.md, "Same commit, same verdict"). */
const CHANGED_CHECK_REPEAT = 3;

/**
 * Seconds a signed-in screen takes to open, settle and be photographed from a
 * build (verify --built): 2.4 measured on four cores, 25 Dec 2026. From Metro
 * it was 7 to 9.5.
 */
const SCREEN_SECONDS = 3;
/**
 * Seconds of screens one job opens. Before its first screen a job spends
 * about 2 min on setup, the backend and the build, so it ends within 5 min,
 * or 7 when it opens them before as well, on a backend and build of the base.
 */
const SCREEN_JOB_SECONDS = 150;
/**
 * At most this many screen shards. A core change needs five (204 routes, 25
 * Dec 2026). From Metro, before and after, it was nine of about 30 min each:
 * 42% of all of CI's machine time.
 */
const MAX_SCREEN_SHARDS = 8;

export const CORE_PLAINS_CHECKS = [
  "plains-bag-equip",
  "plains-chat-reactions",
  "plains-class-moves",
  "plains-dark",
  "plains-key-aim",
  "plains-kill-quest",
  "plains-own-stats",
  "plains-party",
  "plains-player-hp",
  "plains-portal-level",
  "plains-skill-tree",
  "plains-skills-hud",
  "plains-teleport",
];

const unique = (items) => [...new Set(items)];
const secondsOf = (name) => CHECK_SECONDS[name] ?? USUAL_CHECK_SECONDS;

/**
 * Checks that must run first in a verify run, on a backend nothing else has
 * used yet: person-card's profile says the seeded admin, staff and leader have
 * played no games against each other, and mahjong and the other game checks
 * play games among the same three. On #989 a full run's shard ran mahjong
 * just before it, twice, and "no games" never showed.
 */
const RUN_FIRST = ["person-card"];

/** Checks in the order verify runs them: RUN_FIRST first, the rest as given. */
export const runOrder = (checks) => {
  const rank = (check) => (RUN_FIRST.includes(check.name ?? check) ? 0 : 1);
  return checks.map((check, i) => ({ check, i })).sort((a, b) => rank(a.check) - rank(b.check) || a.i - b.i).map(({ check }) => check);
};

/**
 * Deals checks into shards of about `target` seconds each: the longest check
 * first, each into the shard with the least so far. Names keep their given
 * order inside a shard.
 */
export const packChecks = (names, { repeat = 1, target = LANE_SECONDS * LANES, max = MAX_CHECK_SHARDS } = {}) => {
  if (names.length === 0) return [];
  const cost = (name) => secondsOf(name) * repeat;
  const total = names.reduce((sum, name) => sum + cost(name), 0);
  const bins = Array.from({ length: Math.min(max, names.length, Math.ceil(total / target)) }, () => ({ names: [], seconds: 0 }));
  for (const name of [...names].sort((a, b) => cost(b) - cost(a) || names.indexOf(a) - names.indexOf(b))) {
    const bin = bins.reduce((least, next) => (next.seconds < least.seconds ? next : least));
    bin.names.push(name);
    bin.seconds += cost(name);
  }
  return bins.map((bin) => bin.names.sort((a, b) => names.indexOf(a) - names.indexOf(b)));
};

/**
 * Splits one job's checks between its lanes (verify --lanes), by the same
 * seconds. The same checks always split the same way, so what a check finds
 * on its backend doesn't change from run to run.
 * @template {{ name: string }} T
 * @param {T[]} checks
 * @param {number} lanes
 */
export const splitLanes = (checks, lanes) =>
  packChecks(checks.map(({ name }) => name), { target: 1, max: lanes }).map((names) => checks.filter(({ name }) => names.includes(name)));

const CHECK_FILE = /^scripts\/verify\/checks\/([^/]+)\.web\.mjs$/;
const SAFE_NAME = /^[\w-]+$/;
const PLAINS_CHECK_PREFIX = "plains-";

const assertSafeNames = (names) => {
  for (const name of names) {
    if (!SAFE_NAME.test(name)) throw new Error(`check "${name}": a check's name is letters, digits, - and _ only`);
  }
};

const shardOf = (id, name, args) => ({ id, name, args: ["--no-ios", "--built", ...args].join(" ") });

const checkArgs = (names, extra = []) => ["--full", "--no-before", ...(names.length > 1 ? ["--lanes", String(LANES)] : []), "--skip", "static,fingerprint,routes", "--check", names.join(","), ...extra];

const checkShards = (names, extra = []) =>
  packChecks(names).map((shard, i) => shardOf(`checks-${i + 1}`, `checks: ${shard.join(", ")}`, checkArgs(shard, extra)));

/** Whether a diff changes the sweep's own scripts or jobs: then those jobs run, whatever else opens the screens. The seed is data. */
const changesSweep = (changed) => changed.some((file) => file !== SEED_FILE && SWEEP_TOOLING.some((glob) => matchesGlob(file, glob)));

/**
 * What CI's Verify web check runs for a diff.
 *
 * - Checks: the web checks of the areas the diff touches (every area for a
 *   core change or a change to verify's own code), a few per shard. A check
 *   whose own file changed runs three times in a row in shards of its own.
 *   A change to the seed that only adds people (seedOnlyAdds, seedDiff.mjs)
 *   isn't a change to verify's code: it runs the Plains' checks, whose
 *   fighters it adds, and whatever else the diff touches.
 * - Screens: each route of those areas, before (the base) and after, as
 *   signed out and admin, with the visual verdict. A core change opens every
 *   route after only, as all four roles. A change to verify's code alone
 *   renders one small area.
 *
 * - The sweep: on a PR the Web sweep opens the same routes as these screens
 *   (planSweep plans from the same map), as all four roles, after only. When
 *   these screens open every route the sweep would, their after pass opens
 *   them as all four roles (verify --all-roles) and stands in for it
 *   (`coversSweep`): the Web sweep's jobs don't run, and the Web sweep check
 *   reads these shards' after pass (sweepVerdict). A route then opens 6
 *   times (2 roles before, 4 after) where it opened 8 (2 before, 2 after,
 *   4 in the sweep), in fewer jobs.
 *   A change to the seed's own rows can move any screen, so the sweep opens
 *   them all while the diff's areas may be few. Then jobs of their own open
 *   every route after only, as after a core change, and stand in for it: from
 *   a build that is about 20 machine minutes, where the sweep's six jobs on
 *   Metro take about 90 (#1104, 25 Dec 2026). A change to the sweep's own
 *   scripts still runs the sweep's jobs, which are what it changes, also
 *   beside a core change (CodeRabbit on #1145).
 *
 * Each shard is one `node scripts/verify.mjs` with `args`. The CI job has
 * already run lint, typecheck and the unit tests, so every shard skips them.
 * @param {{ changed: string[], map: import("./verifyPlan.mjs").FeatureMap, webChecks: string[], sweepRoutes?: string[], seedOnlyAdds?: boolean }} input webChecks: the names that have a checks/<name>.web.mjs; sweepRoutes: what the Web sweep would open
 */
export const planCiVerify = ({ changed, map, webChecks, sweepRoutes = [], seedOnlyAdds = false }) => {
  const plan = planVerification({ changed, map, unattended: true });
  const canCover = sweepRoutes.length > 0 && !changesSweep(changed);
  const screensCover = canCover && plan.routes.length > 0 && sweepRoutes.every((route) => plan.routes.includes(route));
  const everyScreen = canCover && !screensCover && changed.includes(SEED_FILE) && !seedOnlyAdds;
  const coversSweep = screensCover || everyScreen;
  const tooling = changed.filter((file) => VERIFY_TOOLING.some((glob) => matchesGlob(file, glob)) && !(seedOnlyAdds && file === SEED_FILE));
  const seedGrew = seedOnlyAdds && changed.includes(SEED_FILE);
  const classified = changed.map((file) => classify(file, map));
  const coreChange = classified.some(({ kind }) => kind === "core");
  const everything = tooling.length > 0 || plan.unmapped.length > 0 || changed.some((file) => file === SCHEMA_FILE || (map.everyCheck ?? []).includes(file));
  const fewerPlainsChecks = coreChange && !everything;
  const inMap = (name) => Object.values(map.areas).some((area) => (area.checks ?? []).includes(name));
  const runnable = (name) => webChecks.includes(name) && inMap(name);

  const changedChecks = unique(changed.map((file) => CHECK_FILE.exec(file)?.[1]).filter(Boolean)).filter(runnable);
  const checksOf = (areas) => unique(areas.flatMap((name) => map.areas[name].checks ?? []));
  const touchedAreas = unique([...classified.flatMap(({ areas = [] }) => areas), ...(seedGrew && map.areas[SEEDED_AREA] ? [SEEDED_AREA] : [])]);
  const touchedChecks = checksOf(touchedAreas);
  const runsAfterCore = (name) => !name.startsWith(PLAINS_CHECK_PREFIX) || CORE_PLAINS_CHECKS.includes(name) || touchedChecks.includes(name);
  const allChecks = checksOf(Object.keys(map.areas));
  const planned = (everything ? allChecks : coreChange ? allChecks.filter(runsAfterCore) : touchedChecks).filter(runnable);
  const leftToMain = fewerPlainsChecks ? allChecks.filter((name) => runnable(name) && !planned.includes(name) && !changedChecks.includes(name)).length : 0;
  const once = planned.filter((name) => !changedChecks.includes(name));
  assertSafeNames([...once, ...changedChecks]);

  const reasons = [
    ...tooling.map((file) => `verify tooling: ${file}`),
    ...(seedGrew && !everything && !coreChange ? [`${SEED_FILE} only adds people: the ${SEEDED_AREA} checks run, not every check`] : []),
    ...plan.reasons,
    ...(leftToMain > 0 ? [`a core change runs a few of the Plains' checks: main's twice-daily run covers the other ${leftToMain}`] : []),
    ...changedChecks.map((name) => `changed check: ${name} (runs ${CHANGED_CHECK_REPEAT} times in a row)`),
  ];
  const shards = [];
  const add = (id, name, args) => shards.push(shardOf(id, name, args));

  // Screens. The first shard also compares the native fingerprint.
  // After a core change every screen may differ, so the before pass could
  // never fail one (visualVerdict.mjs, judgeScreens): it is left out, and with
  // nothing to compare, the four roles open side by side
  // (sweep.mjs --roles-together) and a route takes one screen's time.
  // Otherwise a route takes its signed-in roles before, and after (all four
  // when it stands in for the sweep), one after another. The signed-out
  // screens open beside them, so they add next to nothing.
  const compared = plan.tier !== "full";
  const turns = compared ? 1 + (screensCover ? 3 : 1) : 1;
  const screenSeconds = plan.routes.length * turns * SCREEN_SECONDS;
  const screenShards = plan.routes.length > 0 ? Math.min(MAX_SCREEN_SHARDS, Math.ceil(screenSeconds / SCREEN_JOB_SECONDS)) : 0;
  for (let i = 1; i <= screenShards; i++) {
    const skip = i === 1 ? "static,checks" : "static,checks,fingerprint";
    add(`screens-${i}`, screenShards === 1 ? "screens" : `screens ${i} of ${screenShards}`, [
      compared ? "--before" : "--no-before", "--skip", skip, ...(screensCover ? ["--all-roles"] : []), ...(screenShards > 1 ? ["--route-shard", `${i}/${screenShards}`] : []),
    ]);
  }
  const canary = screenShards === 0 && tooling.length > 0 && map.areas[CANARY_AREA] ? CANARY_AREA : null;
  if (screensCover) reasons.push(`the screens open every route the Web sweep would, the after pass as all four roles, so they stand in for its jobs`);
  if (canary) {
    reasons.push(`no screens in the diff: rendering ${canary} before and after to exercise verify`);
    add("screens-1", `screens, ${canary}`, ["--only", canary, "--before", "--skip", "static,checks"]);
  }
  if (everyScreen) {
    reasons.push(`${SEED_FILE} can move any screen: jobs of their own open every route after only, as all four roles, and stand in for the Web sweep's jobs`);
    const count = Math.min(MAX_SCREEN_SHARDS, Math.ceil((sweepRoutes.length * SCREEN_SECONDS) / SCREEN_JOB_SECONDS));
    for (let i = 1; i <= count; i++) {
      add(`screens-all-${i}`, `every screen, ${i} of ${count}`, ["--full", "--no-before", "--skip", "static,checks,fingerprint", "--all-roles", ...(count > 1 ? ["--route-shard", `${i}/${count}`] : [])]);
    }
  }

  // Checks. `--full` only makes every area's checks nameable by --check;
  // the routes are skipped and --no-before keeps it to one pass.
  shards.push(...checkShards(once));
  packChecks(changedChecks, { repeat: CHANGED_CHECK_REPEAT }).forEach((names, i) =>
    add(`checks-x${CHANGED_CHECK_REPEAT}-${i + 1}`, `checks ×${CHANGED_CHECK_REPEAT}: ${names.join(", ")}`, checkArgs(names, ["--repeat", String(CHANGED_CHECK_REPEAT)]))
  );

  return {
    run: shards.length > 0,
    tier: plan.tier,
    reasons,
    unmapped: plan.unmapped,
    areas: plan.areas,
    routes: canary ? unique([...map.smoke, ...map.areas[canary].routes]) : plan.routes,
    checks: [...once.map((name) => ({ name, repeat: 1 })), ...changedChecks.map((name) => ({ name, repeat: CHANGED_CHECK_REPEAT }))],
    shards,
    coversSweep,
  };
};

export const planEveryCheck = ({ map, webChecks }) => {
  const names = unique(Object.values(map.areas).flatMap((area) => area.checks ?? [])).filter((name) => webChecks.includes(name));
  assertSafeNames(names);
  return {
    run: names.length > 0,
    tier: "full",
    reasons: ["main's twice-daily run of every check; the Web sweep opens the screens"],
    unmapped: [],
    areas: Object.keys(map.areas),
    routes: [],
    checks: names.map((name) => ({ name, repeat: 1 })),
    shards: checkShards(names, ["--second-try"]),
    coversSweep: false,
  };
};

/**
 * The Web sweep's verdict on a PR whose verify screens stood in for it
 * (planCiVerify's coversSweep): every screen shard (only the every-screen
 * ones, when the plan has them, as they open all of it) left a report, and its
 * after pass over the route screens passed. That pass is scripts/sweep.mjs
 * on the PR's code as all four roles, the run the sweep's own jobs make:
 * a broken screen, a console error or a small tap target fails it. The
 * before pass and the visual verdict are Verify web's, not the sweep's.
 * @param {{ shards: { id: string, name: string }[], reports: Record<string, object | null> }} input reports: by shard id
 */
export const sweepVerdict = ({ shards, reports }) => {
  const every = shards.filter((shard) => shard.id.startsWith("screens-all-"));
  const screens = every.length > 0 ? every : shards.filter((shard) => shard.id.startsWith("screens-"));
  const problems = screens.flatMap((shard) => {
    const report = reports[shard.id] ?? null;
    if (!report) return [`${shard.name}: no report (the job crashed, was cancelled or timed out)`];
    const after = (report.steps ?? []).find((step) => step.name === "after: web");
    if (!after) return [`${shard.name}: the after pass never ran (${(report.steps ?? []).filter((step) => step.status === "fail").map((step) => step.name).join(", ") || "no step failed"})`];
    return after.status === "pass" ? [] : [`${shard.name}: ${after.detail || after.status}`];
  });
  return { pass: screens.length > 0 && problems.length === 0, screens: screens.length, problems };
};

/** Markdown for the plan job's summary and log. */
export const formatCiPlan = (plan, { bumped = [], base = null } = {}) => {
  const lines = [`### Verify web plan: \`${plan.tier}\`${base ? ` (against \`${base}\`)` : ""}`, ""];
  if (!plan.run) {
    lines.push("Nothing to verify on the web: the diff opens no screens and changes no check.");
  } else {
    const checks = plan.checks.map((check) => `\`${check.name}\`${check.repeat > 1 ? ` ×${check.repeat}` : ""}`);
    lines.push(
      `${plan.shards.length} job${plan.shards.length === 1 ? "" : "s"} side by side: ${plan.routes.length} route(s)${plan.tier === "full" ? "" : " before and after"}, ${checks.length} check(s)${checks.length > 0 ? ` (${checks.join(", ")})` : ""}.`,
      "",
      "| Job | `node scripts/verify.mjs --base <the base>` plus |",
      "| --- | --- |",
      ...plan.shards.map((shard) => `| ${shard.name} | \`${shard.args}\` |`),
    );
  }
  if (plan.reasons.length > 0) lines.push("", "**Reasons:**", ...plan.reasons.map((reason) => `- ${reason}`));
  if (bumped.length > 0) lines.push("", `Ignored version-only bump(s): ${bumped.map((file) => `\`${file}\``).join(", ")}`);
  if (plan.unmapped.length > 0) {
    lines.push("", "**Unmapped files (add to `scripts/verify/feature-map.json`):**", ...plan.unmapped.map((file) => `- \`${file}\``));
  }
  return lines.join("\n");
};

/**
 * Each shard's report.json, by shard id, from the downloaded artifacts in
 * `dir` (null for a shard with none), with `artifact`, the name of the
 * artifact it came from. Each artifact is unpacked into its own folder,
 * except when the download matches one artifact: actions/download-artifact
 * then unpacks it straight into `dir`, so a plan with one shard (a PR
 * changing only Slicer's check, #711) read as "no report". Unpacked there,
 * the artifact's name comes from the artifact-name.txt the shard job wrote.
 *
 * A shard's artifact is named for its run attempt, verify-web-<id>-attempt-<n>
 * (.github/workflows/ci.yml), and the newest attempt's is the one read. With
 * one name for every attempt, a shard rerun after a failure left two
 * artifacts of the same name in the run, unpacked into the same folder, and
 * the summary could read the failed attempt's report: Verify web stayed red
 * on 6 of 34 reruns whose shards all passed (8 to 11 Dec 2026, e.g. #894's
 * run 48675247465). A folder named verify-web-<id>, from before, counts as
 * attempt 0.
 * @param {string} dir
 * @param {{ id: string }[]} shards
 */
export const readShardReports = (dir, shards) => {
  const folders = existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name) : [];
  return Object.fromEntries(
    shards.map(({ id }) => {
      const named = new RegExp(`^verify-web-${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:-attempt-(\\d+))?$`);
      // The newest attempt's folder, even with no report in it: an older
      // attempt's report is never read in its place.
      const newest = folders
        .map((name) => ({ name, match: named.exec(name) }))
        .filter(({ match }) => match)
        .map(({ name, match }) => ({ name, attempt: Number(match[1] ?? 0) }))
        .sort((a, b) => b.attempt - a.attempt)[0];
      const alone = join(dir, "report.json");
      // A loose report's artifact names itself (artifact-name.txt, written by the shard job before its upload).
      const nameIn = (folder) => {
        const file = join(folder, "artifact-name.txt");
        return existsSync(file) ? readFileSync(file, "utf8").trim() || null : null;
      };
      const found = newest
        ? { file: join(dir, newest.name, "report.json"), artifact: newest.name }
        : shards.length === 1
          ? { file: alone, artifact: nameIn(dir) }
          : null;
      return [id, found && existsSync(found.file) ? { ...JSON.parse(readFileSync(found.file, "utf8")), artifact: found.artifact } : null];
    }),
  );
};

/**
 * One report for the whole check, from each shard's report.json. A shard
 * with no report (it crashed, was cancelled, or its upload failed) fails it,
 * and so does a shard job that didn't end as "success" after writing a
 * passing report (a failed upload step, say): `jobs` is GitHub's result for
 * the shard jobs together.
 * @param {{ shards: { id: string, name: string }[], reports: Record<string, object | null>, jobs?: string, head?: string | null, runUrl?: string | null }} input reports: by shard id
 */
export const mergeReports = ({ shards, reports, jobs = "success", head = null, runUrl = null }) => {
  const merged = shards.map((shard) => {
    const report = reports[shard.id] ?? null;
    return {
      id: shard.id,
      name: shard.name,
      verdict: report ? report.verdict : "missing",
      seconds: report?.seconds ?? null,
      commit: report?.commit ?? null,
      steps: report?.steps ?? [],
      checks: (report?.checks ?? []).map((check) => ({ ...check, shard: shard.id })),
      screens: (report?.screens ?? []).map((screen) => ({ ...screen, shard: shard.id, artifact: report?.artifact ?? `verify-web-${shard.id}` })),
    };
  });
  return {
    schema: 1,
    head,
    runUrl,
    commit: merged.find((shard) => shard.commit)?.commit ?? null,
    jobs,
    verdict: jobs === "success" && merged.length > 0 && merged.every((shard) => shard.verdict === "pass") ? "pass" : "fail",
    shards: merged.map(({ checks: _checks, screens: _screens, ...shard }) => shard),
    checks: merged.flatMap((shard) => shard.checks),
    screens: merged.flatMap((shard) => shard.screens),
  };
};

const cell = (text) => String(text ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const MARK = { pass: "✔ pass", fail: "✘ fail", flaky: "✘ flaky", missing: "✘ no report" };
const VISUAL = { changed: "changed (the diff reaches it)", unexpected: "✘ changed (the diff doesn't reach it)", noisy: "noisy", new: "new", gone: "gone" };
const minutes = (seconds) => (seconds === null ? "-" : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`);

/** The check's job summary: every shard, every check, the screens that changed. */
export const ciSummaryMarkdown = (report) => {
  const lines = [
    `# Verify web: ${report.verdict === "pass" ? "passed" : "failed"}`,
    "",
    `${report.head ? `PR head \`${report.head.slice(0, 10)}\`` : "This commit"}${report.commit ? ` (merged with its base as \`${report.commit.slice(0, 10)}\`)` : ""}. ` +
      "Screenshots, diff images, logs and each job's `report.json` are in this run's `verify-web-*` artifacts; `verify-web-report` has this report as data.",
    ...((report.jobs ?? "success") === "success" ? [] : ["", `The shard jobs ended as \`${report.jobs}\`, which fails the check whatever their reports say: open the job that isn't green.`]),
    "",
    "| Job | Result | Time | Steps that failed |",
    "| --- | --- | --- | --- |",
    ...report.shards.map((shard) => {
      const failed = shard.steps.filter((step) => step.status === "fail").map((step) => `${step.name}: ${step.detail}`);
      return `| ${cell(shard.name)} | ${MARK[shard.verdict] ?? shard.verdict} | ${minutes(shard.seconds)} | ${cell(failed.join("; ").slice(0, 600)) || "-"} |`;
    }),
  ];
  if (report.checks.length > 0) {
    lines.push(
      "",
      "| Check | Verdict | Runs | Slowest |",
      "| --- | --- | --- | --- |",
      ...report.checks.map((check) => `| ${check.name} | ${check.quarantine ? `${check.verdict}, quarantined (${cell(check.quarantine.owner)})` : (passedOnSecondTry(check) ? "⚠ flaky, passed on a second try" : (MARK[check.verdict] ?? check.verdict))} | ${check.runs.map((run) => (run.ok ? "✔" : "✘")).join("")} | ${check.slowestSeconds}s${check.nearLimit ? " ⚠ near limit" : ""} |`),
    );
    const why = describeChecks(report.checks).split("\n").slice(1);
    if (blocking(report.checks).length > 0 || why.length > 0) lines.push("", blocking(report.checks).length > 0 ? "Why checks failed:" : "Failures that weren't counted:", "", ...why.map((line) => `- ${line}`));
  }
  if (report.screens.length > 0) {
    const notSame = report.screens.filter((screen) => screen.verdict !== "same");
    lines.push("", `Before and after compared pixel by pixel: ${report.screens.length - notSame.length} of ${report.screens.length} screens the same.`);
    if (notSame.length > 0) {
      lines.push(
        "",
        "| Screen | Verdict | Pixels changed | Diff image (in the job's artifact) |",
        "| --- | --- | --- | --- |",
        ...notSame.map((screen) => `| ${screen.platform} \`${screen.name}\` | ${VISUAL[screen.verdict] ?? screen.verdict}${screen.reason ? ` (${cell(screen.reason)})` : ""} | ${screen.ratio === null ? "-" : `${(screen.ratio * 100).toFixed(2)}%`} | ${screen.diff ? `\`${screen.artifact ?? `verify-web-${screen.shard}`}/${screen.diff}\`` : "-"} |`),
      );
    }
  }
  return `${lines.join("\n")}\n`;
};

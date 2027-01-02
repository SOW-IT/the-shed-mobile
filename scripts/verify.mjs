#!/usr/bin/env node
// One entry point for checking a branch: node scripts/verify.mjs --help.
// docs/verification.md explains the tiers and the feature map.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { FRAME_GAP_MS, FRAME_TRIES, frameJudge, seedInstant } from "./lib/stableFrames.mjs";
import { clearTestAttachments } from "./lib/simAttachments.mjs";
import { startCuttable } from "./lib/cuttable.mjs";
import { DRIVER_BUNDLE_ID, formatBytes, maestroOpts, maestroTestFlags } from "./lib/maestroDriver.mjs";
import { maestroDrivers, strayMaestro } from "./lib/strayMaestro.mjs";
import { collectShots, findShot, SHOTS_FOLDER } from "./lib/maestroShots.mjs";
import { findJavaHome } from "./lib/javaHome.mjs";
import { DEFAULT_DEVICE, pickSimulator } from "./lib/simulatorPick.mjs";
import { CLOSE_PEOPLE, WARM_UP_TAP, relaunchFlow, relaunchTracker, resetSteps } from "./lib/iosRelaunch.mjs";
import { schemeApprovals } from "./lib/iosSchemeApproval.mjs";
import { planFiles } from "./lib/diffFiles.mjs";
import { acquire, currentHolder, ownRecord, release, tryAcquire } from "./lib/verifyLock.mjs";
import { blocking, CHECK_LIMIT_SECONDS, describeChecks, MAX_REPEAT, parseQuarantine, runChecks, warmUpFor } from "./lib/verifyChecks.mjs";
import { compareImages } from "./lib/imageDiff.mjs";
import { judgeShots, SHOT_CHECKS } from "./lib/iosShotChecks.mjs";
import { describeScreens, judgeScreens, parseNoise } from "./lib/visualVerdict.mjs";
import { formatHistory, historyEntry, REPORT_SCHEMA, runVerdict, summarizeHistory, summaryMarkdown } from "./lib/verifyReport.mjs";
import { parseShard } from "./lib/sweepShards.mjs";
import { runScreens } from "./lib/verifyPhase.mjs";
import { reservePorts } from "./lib/verifyPorts.mjs";
import { checkSwaps } from "./serve-web.mjs";
import { forgetAppConfig } from "./lib/webBuildCache.mjs";
import { runOrder, splitLanes } from "./lib/verifyCi.mjs";
import { deletedUnmapped, isVersionOnlyDiff, planRun, planVerification, readFeatureMap, resolveRoutes, routeSlug, touchesNativeCode, VERSION_FILES } from "./lib/verifyPlan.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const STATE = join(ROOT, ".verify");
// Outside the repo, so tsc, vitest and eslint never pick up a second copy.
// Named after the checkout, so two worktrees running verify can't remove
// each other's.
const TREE_HASH = createHash("sha256").update(ROOT).digest("hex").slice(0, 8);
const BASE_TREE = join(tmpdir(), `theshed-verify-base-${TREE_HASH}`);
// Metro keeps its cache under $TMPDIR, and `expo start --clear` empties all
// of it, so a run that shares $TMPDIR would wipe the bundle another worktree's
// run is building. Each checkout's Expo servers get a $TMPDIR of their own.
const EXPO_TMP = join(tmpdir(), `theshed-verify-tmp-${TREE_HASH}`);
// In CI each job starts on a fresh machine with no Metro cache to clear, so
// there the servers keep the default $TMPDIR.
const KEEP_METRO_CACHE = process.env.VERIFY_KEEP_METRO_CACHE === "1";
const CLEAR_METRO = KEEP_METRO_CACHE ? [] : ["--clear"];
// CI's builds start from main's cache (scripts/ci-web-cache.mjs), in a $TMPDIR of its own. One folder per checkout:
// worktrees that share node_modules would read each other's entries. A before pass builds another tree, where packages
// have other paths, so only the app's own files come from the cache there.
const WEB_BUILD_CACHE = process.env.WEB_BUILD_CACHE || null;
/** --built's export: 81 s from an empty cache on four cores (25 Dec 2026), so five times that. */
const BUILD_LIMIT_MS = 400_000;
const MAP = readFeatureMap();
// One for the whole Mac, outside every worktree and $TMPDIR (which a sandbox
// may move): iOS steps share the simulator (verifyLock.mjs). Ports are
// reserved one by one next to it (verifyPorts.mjs).
const LOCK_FILE = join(homedir(), ".cache/theshed-verify/verify.lock");
const PORTS_DIR = join(homedir(), ".cache/theshed-verify/ports");
// One file per run, so runs in different worktrees never write the same file.
const HISTORY_DIR = join(homedir(), ".cache/theshed-verify/history");

const HELP = `node scripts/verify.mjs [options]

On a PR branch a run covers only the areas the diff touches, after the
change only (no before pass), on web, plus iOS when one of those areas has an
iOS check or the diff touches native or touch code. A core change (theme,
navigation shell, shared UI, Convex schema or auth) runs everything, as does
any run on main.

  --dry-run            print the plan and stop
  --full               run everything, whatever the diff: every area, before and after, web and iOS
  --only <area|/route> one area of scripts/verify/feature-map.json, or one route
  --before             also take before screenshots from the base
  --repeat <n>         run each check n times in a row; one that passes only some of them fails the run (flaky)
  --second-try         run a check that failed once more at the end; one that then passes is listed as flaky and
                       doesn't fail the run. Main's twice-daily run uses it, a PR never does
  --check <a,b>        run only these checks of the planned areas (with --repeat, to measure one check's flake rate)
  --base <ref>         compare against this ref (default origin/main)
  --unattended         unmapped files run everything instead of stopping (default when CI is set)
  --no-before          skip the before screenshots from the base
  --no-web / --no-ios  skip a platform
  --skip <a,b>         leave out parts of the run: static (lint, knip, typecheck, unit tests), fingerprint,
                       routes (the route screens; the checks still run), checks. CI's Verify web jobs use it
  --route-shard <i/n>  open only the i-th of n slices of the route screens (web only)
  --all-roles          open the after pass's route screens as all four roles, as the Web
                       sweep does (web only); the before pass keeps to its roles. CI's
                       Verify web uses it when its screens stand in for the sweep's on a PR
                       (scripts/lib/verifyCi.mjs)
  --built              open the web app as the live site serves it (a build, scripts/serve-web.mjs), not from Metro:
                       about 2.5 s a screen instead of 7 to 9.5. CI's Verify web uses it. A build has no React
                       development warnings, which the Web sweep on main (Metro) still fails on
  --lanes <1|2>        run the web checks in two sets side by side, each on a backend, Plains room and web server of
                       its own (with --built and --no-before). CI's Verify web uses it
  --web / --ios        run a platform the plan left out
  --device <name>      simulator name (or VERIFY_DEVICE; default "${DEFAULT_DEVICE}" when booted,
                       else an iPhone simulator already booted, else "${DEFAULT_DEVICE}")
  --app <path.app>     install this dev-client build first
  --publish            push the screenshots to the verification-artifacts branch and print PR markdown
  --publish-only       publish the last run's screenshots without running anything
  --clean              stop anything a crashed run left behind, then exit
  --history            print each check's pass and flake rate over the runs on this Mac, then exit

iOS steps go one at a time on this Mac: a run waits while another worktree's
run has the simulator, then carries on by itself. Start it and let it wait;
don't poll for other runs. Web steps don't wait: each run picks free ports
(VERIFY_CONVEX_PORT, VERIFY_CONVEX_SITE_PORT, VERIFY_METRO_PORT,
VERIFY_MAESTRO_DRIVER_PORT and VERIFY_WEB_PORT fix them).`;

const choice = (flags, name) => {
  if (flags.has(name) && flags.has(`no-${name}`)) throw new Error(`--${name} and --no-${name} both given`);
  return flags.has(name) ? true : flags.has(`no-${name}`) ? false : null;
};

const repeatCount = (value) => {
  if (value === undefined) return 1;
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1 || count > MAX_REPEAT) throw new Error(`--repeat takes a whole number from 1 to ${MAX_REPEAT}`);
  return count;
};

const laneCount = (value) => {
  if (value === undefined || value === "1") return 1;
  if (value !== "2") throw new Error("--lanes takes 1 or 2");
  return 2;
};

// CI's Verify web check splits one run across jobs (scripts/lib/verifyCi.mjs):
// each job leaves out what another job, or the `ci` check, already covers.
const SKIPPABLE = ["static", "fingerprint", "routes", "checks"];
const skipSet = (value) => {
  const parts = value?.split(",").filter(Boolean) ?? [];
  const unknown = parts.filter((part) => !SKIPPABLE.includes(part));
  if (unknown.length > 0) throw new Error(`--skip ${unknown.join(", ")}: it takes ${SKIPPABLE.join(", ")}`);
  return new Set(parts);
};

const parseArgs = (argv) => {
  const flags = new Set();
  const values = {};
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i].replace(/^--/, "");
    if (["only", "base", "device", "app", "repeat", "check", "skip", "route-shard", "lanes"].includes(name)) {
      const value = argv[++i];
      if (!value || value.startsWith("--")) throw new Error(`--${name} needs a value`);
      values[name] = value;
    }
    else flags.add(name);
  }
  if (values.lanes === "2" && !(flags.has("built") && flags.has("no-before"))) throw new Error("--lanes 2 goes with --built and --no-before");
  return {
    help: flags.has("help") || flags.has("h"),
    dryRun: flags.has("dry-run"),
    full: flags.has("full"),
    clean: flags.has("clean"),
    only: values.only ?? null,
    base: values.base ?? "origin/main",
    unattended: flags.has("unattended") || Boolean(process.env.CI),
    // null: not given, so the plan decides (planRun in verifyPlan.mjs).
    before: choice(flags, "before"),
    web: choice(flags, "web"),
    ios: choice(flags, "ios"),
    device: values.device ?? process.env.VERIFY_DEVICE ?? null,
    app: values.app ?? null,
    publish: flags.has("publish"),
    publishOnly: flags.has("publish-only"),
    history: flags.has("history"),
    repeat: repeatCount(values.repeat),
    secondTry: flags.has("second-try"),
    checks: values.check?.split(",").filter(Boolean) ?? null,
    skip: skipSet(values.skip),
    // Checked here, passed to scripts/sweep.mjs as it came.
    routeShard: parseShard(values["route-shard"] ?? null) && values["route-shard"],
    allRoles: flags.has("all-roles"),
    built: flags.has("built"),
    lanes: laneCount(values.lanes),
  };
};

// Picked and reserved before the first screen step (verifyPorts.mjs): the
// first free port from each default up, unless VERIFY_*_PORT fixes it.
const PORT_ROLES = [
  { name: "convex", variable: "VERIFY_CONVEX_PORT", preferred: 3270 },
  { name: "convexSite", variable: "VERIFY_CONVEX_SITE_PORT", preferred: 3271 },
  { name: "plainsRoom", variable: "VERIFY_PLAINS_ROOM_PORT", preferred: 8794 },
  { name: "plainsInspector", variable: "VERIFY_PLAINS_INSPECTOR_PORT", preferred: 9329 },
  { name: "web", variable: "VERIFY_WEB_PORT", preferred: 8192, web: true },
  { name: "metro", variable: "VERIFY_METRO_PORT", preferred: 8092, ios: true },
  // Maestro's driver; a fixed port is how the next `maestro test` finds the
  // one already running (maestroDriver.mjs). Maestro's own default is 22087.
  { name: "maestroDriver", variable: "VERIFY_MAESTRO_DRIVER_PORT", preferred: 22187, ios: true },
];
/** The second lane's own ports (--lanes 2), named as the first's with a 2 after. */
const LANE_ROLES = ["convex", "convexSite", "plainsRoom", "plainsInspector", "web"].map((name) => {
  const { variable, preferred } = PORT_ROLES.find((role) => role.name === name);
  return { name: `${name}2`, variable: `${variable}_2`, preferred };
});
let PORTS = null;
/** A lane's ports, under the names the first lane has. */
const lanePorts = (lane) => (lane === 1 ? PORTS : Object.fromEntries(LANE_ROLES.map(({ name }) => [name.slice(0, -1), PORTS[name]])));
/** What a lane's processes and log files are called: the first lane's names are the ones a run has always had. */
const laneName = (name, lane) => (lane === 1 ? name : `${name}-${lane}`);
const BUNDLE_ID = "au.org.sow.theshed";
const APP_SCHEME = "theshedmobile";
const DEV_CLIENT_SCHEME = "exp+the-shed-mobile";
const E2E_SECRET = "verify-only-secret";
const PLAINS_SECRET = "verify-only-plains-secret";
// Both phases seed events at the same round hour, so before and after
// screenshots match, and so does a rerun within the hour.
const SEED_NOW = seedInstant(Date.now());
const INSTANCE = { name: "theshed-verify", secret: "0".repeat(64) };

const ENV = {
  ...process.env,
  PATH: `${homedir()}/.maestro/bin:${process.env.PATH}`,
  MAESTRO_CLI_NO_ANALYTICS: "1",
  MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true",
  MAESTRO_DRIVER_STARTUP_TIMEOUT: "180000",
  EXPO_NO_TELEMETRY: "1",
};

const log = (line) => console.log(`[verify] ${line}`);
const holderText = (holder) => holder
  ? `pid ${holder.pid}, ${holder.branch ?? "?"} in ${holder.root ?? "?"}, since ${holder.since ?? "?"}`
  : "a lock file nobody can read";
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: "utf8", env: ENV, cwd: ROOT, ...opts }).trim();
const git = (...args) => sh("git", args);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Processes this script started. Each pid file holds the pid and a marker
// from its command line, so a stale file never kills an unrelated process
// that reused the pid.
const PIDS = join(STATE, "pids");

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const commandOf = (pid) => spawnSync("ps", ["-o", "command=", "-p", String(pid)], { encoding: "utf8" }).stdout.trim();

const stopRecorded = async (name) => {
  const file = join(PIDS, `${name}.json`);
  if (!existsSync(file)) return;
  const { pid, marker } = JSON.parse(readFileSync(file, "utf8"));
  if (alive(pid) && commandOf(pid).includes(marker)) {
    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      process.kill(pid, "SIGTERM");
    }
    for (let i = 0; i < 50 && alive(pid); i++) await sleep(100);
    if (alive(pid)) process.kill(-pid, "SIGKILL");
    // Its files are copied, or its port taken again, right after.
    for (let i = 0; i < 50 && alive(pid); i++) await sleep(100);
  }
  rmSync(file, { force: true });
};

const stopAll = async () => {
  if (!existsSync(PIDS)) return;
  for (const file of readdirSync(PIDS)) await stopRecorded(file.replace(/\.json$/, ""));
};

const portOwner = (port) =>
  spawnSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"], { encoding: "utf8" }).stdout.trim();

const start = (name, cmd, args, { cwd = ROOT, env = {}, marker, logFile }) => {
  const out = openSync(logFile, "a");
  const child = spawn(cmd, args, { cwd, env: { ...ENV, ...env }, stdio: ["ignore", out, out], detached: true });
  mkdirSync(PIDS, { recursive: true });
  writeFileSync(join(PIDS, `${name}.json`), JSON.stringify({ pid: child.pid, marker }));
  child.unref();
  return child;
};

const waitFor = async (what, check, timeoutMs) => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await check().catch(() => false)) return;
    await sleep(1000);
  }
  throw new Error(`${what} not ready after ${Math.round(timeoutMs / 1000)}s`);
};

const httpOk = async (url) => (await fetch(url)).ok;

const requireFreePort = (port) => {
  const owner = portOwner(port);
  if (owner) throw new Error(`port ${port} is in use by pid ${owner}, which this script didn't start`);
};

// Every PR bumps the version in these three files, which would make each one a
// full run. A change to nothing but `"version"` lines doesn't count.
const versionOnly = (mergeBase, file) => isVersionOnlyDiff(git("diff", "-U0", mergeBase, "--", file));

const changedFiles = (base) => {
  const mergeBase = git("merge-base", base, "HEAD");
  // A deleted file still counts when a map rule covers its path (a deleted
  // route or screen). One whose rule went with it is left out: the files that
  // imported it changed too, and they decide the tier (Convex's own excepted:
  // deletedUnmapped, verifyPlan.mjs).
  // --no-renames, as CI's plans do (scripts/lib/diffFiles.mjs): a file moved
  // from one area to another counts under both paths, so both areas run.
  const { left: deleted, convex } = deletedUnmapped(git("diff", "--name-only", "--no-renames", "--diff-filter=D", mergeBase).split("\n").filter(Boolean), MAP);
  MAP.core.push(...convex);
  const all = [
    ...git("diff", "--name-only", "--no-renames", mergeBase).split("\n").filter((file) => !deleted.includes(file)),
    ...git("ls-files", "--others", "--exclude-standard").split("\n"),
  ];
  const unique = [...new Set(all.filter(Boolean))];
  const bumped = unique.filter((file) => VERSION_FILES.includes(file) && versionOnly(mergeBase, file));
  return { mergeBase, files: unique.filter((file) => !bumped.includes(file)), bumped, deleted };
};

// Changed code files whose changed lines look native or touch-only
// (touchesNativeCode); an untracked file counts all of its lines.
const nativeChanges = (mergeBase, files) =>
  files.filter((file) => /\.(ts|tsx)$/.test(file) && !/\.test\.tsx?$/.test(file) && existsSync(join(ROOT, file))).filter((file) => {
    const diff = git("diff", "-U0", mergeBase, "--", file) || readFileSync(join(ROOT, file), "utf8").replace(/^/gm, "+");
    return touchesNativeCode(diff);
  });

const onMain = () => git("rev-parse", "--abbrev-ref", "HEAD") === "main" || process.env.GITHUB_REF === "refs/heads/main";

const printPlan = (plan, mergeBase, args, coverage) => {
  log(`tier: ${plan.tier} (against ${args.base} at ${mergeBase.slice(0, 7)})`);
  for (const reason of plan.reasons) log(`  because ${reason}`);
  if (plan.reasons.some((reason) => reason.startsWith("core: "))) log("core change: use --full (running everything)");
  if (plan.unmapped.length > 0) {
    log("files no rule in scripts/verify/feature-map.json covers:");
    for (const file of plan.unmapped) log(`  ${file}`);
  }
  if (plan.tier === "blocked") return;
  log("steps:");
  log("  lint (eslint . --max-warnings 0), knip, typecheck");
  const unit = plan.unit.kind === "all" ? (plan.tier === "full" ? "all unit tests with coverage" : "all unit tests") : plan.unit.kind === "related" ? `unit tests related to ${plan.unit.files.length} file(s)` : "no unit tests";
  log(`  ${unit}`);
  if (plan.routes.length > 0) {
    for (const reason of coverage.reasons) log(`  ${reason}`);
    const where = [coverage.web && `web (${plan.tier === "full" ? "four roles" : args.allRoles ? "signed out and admin, and the after pass as four roles" : "signed out and admin"})`, coverage.ios && "iOS (signed out smoke, then admin)"].filter(Boolean).join(" and ") || "no platform";
    log(`  ${plan.routes.length} route(s) on ${where}, ${coverage.before ? "before and after" : "after only (--before adds the base)"}:`);
    for (const route of plan.routes) log(`    ${route}`);
  }
};

// Held for each phase's iOS steps only (verifyPhase.mjs). Given back on every
// way out: return, crash, Ctrl-C, SIGTERM, a closed terminal. A run killed
// outright leaves it behind, and the next run takes it over once the holder's
// pid is gone. The port reservations are given back the same way.
let lock = null;
let ports = null;
const releaseLock = () => {
  if (lock) release(LOCK_FILE, lock);
  lock = null;
};
const takeLock = async () => {
  const record = ownRecord({ root: ROOT, branch: git("rev-parse", "--abbrev-ref", "HEAD") });
  const started = Date.now();
  let waitedFor = null;
  await acquire(LOCK_FILE, record, {
    onWait: (holder) => {
      waitedFor = holder;
      log(`waiting for the run that has the simulator: ${holderText(holder)}`);
    },
  });
  lock = record;
  const waited = Math.round((Date.now() - started) / 1000);
  return waitedFor ? `took it after waiting ${waited}s for ${holderText(waitedFor)}` : "free, taken at once";
};
const releasePorts = () => {
  ports?.release();
  ports = null;
};
const takePorts = (args) => {
  const roles = [...PORT_ROLES.filter((role) => (role.web ? args.web : role.ios ? args.ios : true)), ...(args.lanes === 2 ? LANE_ROLES : [])];
  ports = reservePorts({
    roles,
    env: process.env,
    dir: PORTS_DIR,
    record: ownRecord({ root: ROOT, branch: git("rev-parse", "--abbrev-ref", "HEAD") }),
    listening: (port) => portOwner(port) !== "",
  });
  PORTS = ports.ports;
  return roles.map(({ name }) => `${name} :${PORTS[name]}`).join(", ");
};
// One run per checkout. A run starts by stopping whatever the last run here
// left behind (stopAll, from .verify/pids), and every run here shares
// .verify/run, so a second run started beside the first stopped its backend:
// the first's iOS route pass then showed "You're offline" on all 145 screens.
// A run from another worktree has its own of both, and doesn't wait on this.
const CHECKOUT_LOCK = join(STATE, "run.lock");
let checkoutLock = null;
const takeCheckout = () => {
  const record = ownRecord({ root: ROOT, branch: git("rev-parse", "--abbrev-ref", "HEAD") });
  const result = tryAcquire(CHECKOUT_LOCK, record);
  if (!result.ok) throw new Error(`another verify run is going in this checkout (${holderText(result.holder)}): wait for it to finish, or run from another worktree`);
  checkoutLock = record;
};
process.on("exit", () => {
  if (checkoutLock) release(CHECKOUT_LOCK, checkoutLock);
  releaseLock();
  releasePorts();
  for (const dir of maestroTmps) rmSync(dir, { recursive: true, force: true });
});

// Each step ends as pass, fail or warn (a soft step's failure). A failing
// step stops the run only when later steps need what it makes (the base
// tree, ports, a backend); lint, knip, typecheck and unit tests fail the run
// but let the screens run too (`keepGoing`), so one run reports everything.
const steps = [];
// Disk the run gave back, one line each, for the summary.
const cleanup = [];
const step = async (name, fn, { soft = false, keepGoing = false } = {}) => {
  const started = Date.now();
  log(`▶ ${name}`);
  try {
    const detail = await fn();
    steps.push({ name, status: "pass", seconds: Math.round((Date.now() - started) / 1000), detail: detail ?? "" });
    log(`✔ ${name}`);
    return true;
  } catch (error) {
    const lines = String(error?.message ?? error).split("\n");
    // A checks failure names every check on its later lines; keep them all.
    const detail = (/checks? (failed|flaky)/.test(lines[0]) ? lines : lines.slice(-8)).join(" ").slice(0, 1200);
    steps.push({ name, status: soft ? "warn" : "fail", seconds: Math.round((Date.now() - started) / 1000), detail });
    log(`${soft ? "⚠" : "✘"} ${name}: ${detail}`);
    if (!soft && !keepGoing) throw new StepFailed(name);
    return false;
  }
};
class StepFailed extends Error {}

// Every check result of the run, for report.json and the summary.
const checkResults = [];
// Every before and after pair's verdict, for report.json and the summary.
let screenResults = [];

// Compares each before screenshot with its after (imageDiff.mjs) and judges
// the pairs (visualVerdict.mjs). A changed pixel shows red in
// diff/<platform>/<screen>.png. Fails on a screen that changed where the
// diff can't reach.
const visualDiff = (artifacts, changed) => {
  const noise = parseNoise(readFileSync(join(ROOT, "scripts/verify/visual-noise.json"), "utf8"), MAP);
  const pngs = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".png") && !f.endsWith(".frame.png")) : []);
  const pairs = [];
  for (const platform of ["web", "ios"]) {
    const [beforeDir, afterDir] = ["before", "after"].map((label) => join(artifacts, label, platform));
    const before = pngs(beforeDir);
    const after = pngs(afterDir);
    for (const file of [...new Set([...before, ...after])].sort()) {
      const name = file.replace(/\.png$/, "");
      if (!before.includes(file) || !after.includes(file)) {
        pairs.push({ platform, name, ratio: null, side: before.includes(file) ? "before" : "after" });
        continue;
      }
      const result = compareImages(readFileSync(join(beforeDir, file)), readFileSync(join(afterDir, file)));
      let diff = null;
      if (result.diff) {
        diff = join("diff", platform, file);
        mkdirSync(join(artifacts, "diff", platform), { recursive: true });
        writeFileSync(join(artifacts, diff), result.diff);
      }
      pairs.push({ platform, name, ratio: result.ratio, box: result.box, diff });
    }
  }
  const judged = judgeScreens(pairs, { map: MAP, changed, noise });
  screenResults = judged.map((result, i) => ({ ...result, box: pairs[i].box ?? null, diff: pairs[i].diff ?? null }));
  const detail = describeScreens(screenResults);
  if (screenResults.some((r) => r.verdict === "unexpected")) throw new Error(detail);
  return detail;
};
const loadQuarantine = () =>
  parseQuarantine(readFileSync(join(ROOT, "scripts/verify/quarantine.json"), "utf8"), (name, platform) =>
    existsSync(join(CHECKS_DIR, `${name}.${platform === "web" ? "web.mjs" : "ios.yaml"}`))
  );
/**
 * The iOS route flow's time limit: 20 minutes, or 12 s a route once there are
 * more than 100. A flat 20 minutes cut a full run off at route 151 of 158 on
 * 4 Dec 2026 (about 8 s a route), after the list grew from 129 on 30 Nov.
 */
const routeFlowLimitMs = (routes) => Math.max(20 * 60_000, routes * 12_000);

const timedOutWhy = `timed out after ${CHECK_LIMIT_SECONDS} s (verify's limit for one check)`;

/**
 * Runs a check's script and resolves to what it said, killed at the limit. Not spawnSync, which would stop this
 * script, and so the other lane, until the check ends.
 */
const runCheck = (args, options) =>
  new Promise((resolve) => {
    const child = spawn("node", args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
    const said = { stdout: "", stderr: "" };
    let timedOut = false;
    for (const stream of ["stdout", "stderr"]) child[stream].setEncoding("utf8").on("data", (text) => void (said[stream] += text));
    const done = (status, signal) => {
      clearTimeout(timer);
      resolve({ ...said, status, signal, timedOut });
    };
    // A browser the check left open can hold the pipes, which keeps "close" from coming: past the limit nothing waits for them.
    const letGo = (status, signal) => {
      child.stdout.destroy();
      child.stderr.destroy();
      done(status, signal);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      if (child.exitCode !== null || child.signalCode !== null) letGo(child.exitCode, child.signalCode);
      else child.kill("SIGTERM");
    }, CHECK_LIMIT_SECONDS * 1000);
    child.on("error", (error) => {
      said.stderr += String(error);
      done(null, null);
    });
    child.on("close", done);
    child.on("exit", (status, signal) => {
      if (timedOut) letGo(status, signal);
    });
  });

// Runs a platform's checks and records them. Resolves to the step's detail,
// or throws naming every check that fell short, after all of them have run.
// `screens` is what the route pass said, and whether it failed: the checks
// run either way.
const recordChecks = async ({ label, platform, checks, repeat, runOne, screens, lanes = [checks], secondTry = false }) => {
  const options = { platform, repeat: label === "after" ? repeat : 1, secondTry, quarantine: loadQuarantine() };
  const results = (await Promise.all(lanes.map((set, i) => runChecks(set, (check, attempt) => runOne(check, attempt, i + 1), options)))).flat();
  checkResults.push(...results.map((result) => ({ ...result, phase: label })));
  const [first, ...why] = describeChecks(results).split("\n");
  const detail = [[screens.text, first].filter(Boolean).join("; "), ...why].join("\n");
  if (screens.failed || blocking(results).length > 0) throw new Error(detail);
  return detail;
};

const run = (cmd, args, logFile) => () => {
  const result = spawnSync(cmd, args, { cwd: ROOT, env: ENV, encoding: "utf8" });
  writeFileSync(logFile, `${result.stdout}\n${result.stderr}`);
  if (result.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed, see ${relative(ROOT, logFile)}\n${result.stdout.slice(-600)}`);
};
const npm = (script, logFile) => run("npm", ["run", "--silent", script], logFile);

const fingerprint = (dir, platform) =>
  JSON.parse(sh("npx", ["expo-updates", "fingerprint:generate", "--platform", platform], { cwd: dir })).hash;

const extractBase = (mergeBase, dir) => {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  execFileSync("sh", ["-c", `git archive ${mergeBase} | tar -x -C "${dir}"`], { cwd: ROOT });
  symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"));
};

const convexBinary = () => {
  const dir = join(homedir(), ".cache/convex/binaries");
  const builds = existsSync(dir) ? readdirSync(dir).filter((name) => name.startsWith("precompiled-")).sort() : [];
  if (builds.length === 0) throw new Error("no Convex local backend binary in ~/.cache/convex/binaries; run `npx convex dev --local --once` once to download it");
  return join(dir, builds.at(-1), "convex-local-backend");
};

/** A lane's backend, sign-in keys, sweep-seed.json and Plains room, in a folder of its own. */
const laneDir = (work, lane) => join(work, laneName("convex", lane));

/** Starts a lane's Convex backend on what its folder holds. */
const runBackend = async (work, lane) => {
  const ports = lanePorts(lane);
  const dir = laneDir(work, lane);
  requireFreePort(ports.convex);
  requireFreePort(ports.convexSite);
  start(laneName("convex", lane), convexBinary(), [
    "--port", String(ports.convex), "--site-proxy-port", String(ports.convexSite),
    "--instance-name", INSTANCE.name, "--instance-secret", INSTANCE.secret,
    "--local-storage", join(dir, "storage"), "--disable-beacon", join(dir, "db.sqlite3"),
  ], { marker: INSTANCE.name, logFile: join(work, `logs/${laneName("convex", lane)}.log`) });
  await waitFor("Convex backend", () => httpOk(`http://127.0.0.1:${ports.convex}/version`), 60_000);
};

/** The Convex CLI on a lane's backend; `file` is its env file. */
const laneConvex = (tree, work, lane) => {
  const file = join(laneDir(work, lane), "env");
  const adminKey = sh(convexBinary(), ["keygen", "admin-key", "--instance-name", INSTANCE.name, "--instance-secret", INSTANCE.secret]);
  writeFileSync(file, `CONVEX_SELF_HOSTED_URL=http://127.0.0.1:${lanePorts(lane).convex}\nCONVEX_SELF_HOSTED_ADMIN_KEY=${adminKey}\n`);
  return { file, run: (command, rest = []) => sh("npx", ["convex", ...command, "--env-file", file, ...rest], { cwd: tree }) };
};

/** The first lane's backend, with the tree's functions, sign-in keys and seed. */
const fillBackend = async (tree, work) => {
  const dir = laneDir(work, 1);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "storage"), { recursive: true });
  await runBackend(work, 1);
  const { file: envFile, run: convex } = laneConvex(tree, work, 1);
  // `convex dev` writes this backend's URLs into the tree's .env.local as
  // EXPO_PUBLIC_CONVEX_URL, which would point the checkout's own Metro at a
  // backend that's gone once verify stops. Put the file back as it was.
  const envLocal = join(tree, ".env.local");
  const envLocalBefore = existsSync(envLocal) ? readFileSync(envLocal) : null;
  try {
    convex(["dev"], ["--once", "--typecheck", "disable", "--codegen", "disable"]);
  } finally {
    if (envLocalBefore) writeFileSync(envLocal, envLocalBefore);
    else rmSync(envLocal, { force: true });
  }

  sh("node", [join(ROOT, "scripts/generate-auth-keys.mjs")], { cwd: dir });
  const settings = {
    JWT_PRIVATE_KEY: readFileSync(join(dir, "jwt_private_key.tmp"), "utf8").trim(),
    JWKS: readFileSync(join(dir, "jwks.tmp"), "utf8").trim(),
    SITE_URL: `http://127.0.0.1:${PORTS.convexSite}`,
    E2E_AUTH_ENABLED: "true",
    E2E_AUTH_SECRET: E2E_SECRET,
    // Mahjong deals the same hands every run (convex/mahjong.ts, dealRandom).
    VERIFY_RANDOM_SEED: "1",
    PLAINS_SERVER_SECRET: PLAINS_SECRET,
  };
  // All in one go: each `convex env set` is a fresh start of the CLI. No value has a single quote or a line break in it.
  const settingsFile = join(dir, "settings.env");
  writeFileSync(settingsFile, Object.entries(settings).map(([key, value]) => `${key}='${value}'\n`).join(""));
  convex(["env", "set"], ["--from-file", settingsFile]);
  sh("node", [join(ROOT, "scripts/sweep-seed.mjs")], {
    cwd: tree,
    env: { ...ENV, CONVEX_ENV_FILE: envFile, SWEEP_SEED_OUT: join(dir, "sweep-seed.json"), SWEEP_NOW: String(SEED_NOW) },
  });
};

/**
 * The second lane's backend, from a copy of the first's folder: deploying and
 * seeding again took each check job about a minute. The first is stopped for
 * the copy, so its database file is whole. Setting SITE_URL also has Convex
 * read convex/auth.config.ts again, for this backend's own address.
 */
const copyBackend = async (tree, work) => {
  await stopRecorded(laneName("convex", 1));
  rmSync(laneDir(work, 2), { recursive: true, force: true });
  cpSync(laneDir(work, 1), laneDir(work, 2), { recursive: true });
  await Promise.all([runBackend(work, 1), runBackend(work, 2)]);
  laneConvex(tree, work, 2).run(["env", "set"], ["SITE_URL", `http://127.0.0.1:${lanePorts(2).convexSite}`]);
};

const startRoom = async (tree, work, lane) => {
  const ports = lanePorts(lane);
  const dir = laneDir(work, lane);
  const room = join(tree, "plains-server");
  requireFreePort(ports.plainsRoom);
  requireFreePort(ports.plainsInspector);
  start(laneName("plains", lane), "npx", [
    "--yes", "wrangler@4.164.0", "dev", "--ip", "127.0.0.1", "--port", String(ports.plainsRoom), "--inspector-port", String(ports.plainsInspector),
    "--persist-to", join(dir, "plains"), "--var", `CONVEX_SITE_URL:http://127.0.0.1:${ports.convexSite}`, "--var", `PLAINS_SERVER_SECRET:${PLAINS_SECRET}`,
    // A map not open yet (shared/closedPlaces.ts) lets this room's seeded fighters in; the backend's E2E_AUTH_ENABLED does the same.
    "--var", "OPEN_CLOSED_MAPS:1",
  ], { cwd: room, marker: "wrangler", logFile: join(work, `logs/${laneName("plains", lane)}.log`) });
  await waitFor("Plains room", async () => Boolean(await fetch(`http://127.0.0.1:${ports.plainsRoom}/`)), 120_000);
};

const startBackend = async (label, tree, work, lanes = 1) => {
  await fillBackend(tree, work);
  if (lanes === 2) await copyBackend(tree, work);
  const running = lanes === 2 ? [1, 2] : [1];
  const rooms = existsSync(join(tree, "plains-server"));
  // One after the other: on a fresh runner the first installs wrangler, and two installs at once can break each other.
  if (rooms) for (const lane of running) await startRoom(tree, work, lane);
  return running.map((lane) => `${label} functions on :${lanePorts(lane).convex}${rooms ? `, Plains room on :${lanePorts(lane).plainsRoom}` : ""}`).join("; ");
};

const backendUrls = (ports) => ({
  EXPO_PUBLIC_CONVEX_URL: `http://127.0.0.1:${ports.convex}`,
  EXPO_PUBLIC_CONVEX_SITE_URL: `http://127.0.0.1:${ports.convexSite}`,
  EXPO_PUBLIC_PLAINS_ROOM_URL: `ws://127.0.0.1:${ports.plainsRoom}`,
});

const appEnv = () => ({
  ...backendUrls(PORTS),
  EXPO_PUBLIC_E2E: "1",
  CI: "1",
  ...(KEEP_METRO_CACHE ? {} : { TMPDIR: EXPO_TMP }),
});

const CHECKS_DIR = join(ROOT, "scripts/verify/checks");
const planChecks = (areas, extension, only = null) =>
  runOrder(
    [...new Set(areas.flatMap((name) => MAP.areas[name]?.checks ?? []))]
      .filter((name) => !only || only.includes(name))
      .map((name) => ({ name, file: join(CHECKS_DIR, `${name}.${extension}`) }))
      .filter(({ file }) => existsSync(file)),
  );
const seedVariables = (seed) =>
  Object.entries(seed)
    .filter(([, value]) => typeof value === "string" || typeof value === "number")
    .flatMap(([key, value]) => ["-e", `${key.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}=${value}`]);

/**
 * Builds the web app as the live site does (vercel.json), pointed at this
 * run's backend, and resolves to its folder. About 80 s with Metro's cache
 * empty and 8 s with it full (WEB_BUILD_CACHE), so it starts beside the backend.
 */
const buildWeb = (tree, work) => {
  const dir = join(work, "web-app");
  const logFile = join(work, "logs/web-build.log");
  if (WEB_BUILD_CACHE) {
    mkdirSync(WEB_BUILD_CACHE, { recursive: true });
    forgetAppConfig(WEB_BUILD_CACHE, JSON.parse(readFileSync(join(tree, "app.json"), "utf8")).expo.slug);
  }
  const child = start("web-build", "npx", ["expo", "export", "--platform", "web", "--output-dir", dir, ...(WEB_BUILD_CACHE ? [] : CLEAR_METRO)], {
    cwd: tree, env: { ...appEnv(), WEB_GRANULAR_CHUNKS: "1", ...(WEB_BUILD_CACHE ? { TMPDIR: WEB_BUILD_CACHE } : {}) }, marker: `--output-dir ${dir}`, logFile,
  });
  // start() lets this script end before what it started; the build is waited for.
  child.ref();
  const built = new Promise((resolve, reject) => {
    const fail = (why) => reject(new Error(`the web build ${why}: ${readFileSync(logFile, "utf8").slice(-600)}`));
    const timer = setTimeout(() => {
      fail(`took over ${BUILD_LIMIT_MS / 1000} s`);
      void stopRecorded("web-build");
    }, BUILD_LIMIT_MS);
    child.on("error", reject);
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (code === 0) resolve(dir);
      else fail(`failed (${signal ?? `exit ${code}`})`);
    });
  });
  // Awaited only once the backend is up: a build that fails before then isn't an unhandled rejection.
  built.catch(() => {});
  return built;
};

/** Serves a build on a lane's web port, pointed at that lane's backend. */
const serveBuild = async (app, work, lane) => {
  const { web } = lanePorts(lane);
  requireFreePort(web);
  const built = backendUrls(PORTS);
  const own = backendUrls(lanePorts(lane));
  const swaps = lane === 1 ? [] : Object.keys(built).map((name) => [built[name], own[name]]);
  // The app doesn't read the site address today (src/env.ts), so a build may not hold it.
  checkSwaps(app, swaps, [built.EXPO_PUBLIC_CONVEX_SITE_URL]);
  const swap = swaps.length > 0 ? ["--swap", swaps.map((pair) => pair.join("=")).join(",")] : [];
  start(laneName("web", lane), "node", [join(ROOT, "scripts/serve-web.mjs"), "--dir", app, "--port", String(web), ...swap], {
    marker: `--port ${web}`, logFile: join(work, `logs/${laneName("web", lane)}.log`),
  });
  await waitFor("web server", () => httpOk(`http://localhost:${web}/`), 180_000);
};

const runWeb = async (label, tree, work, routes, roles, out, checks = [], repeat = 1, { skipRoutes = false, shard = null, app = null, together = false, lanes = 1, secondTry = false } = {}) => {
  if (!app) {
    requireFreePort(PORTS.web);
    start("web", "npx", ["expo", "start", "--web", "--port", String(PORTS.web), ...CLEAR_METRO], {
      cwd: tree, env: appEnv(), marker: `--port ${PORTS.web}`, logFile: join(work, "logs/web.log"),
    });
  }
  try {
    if (app) for (let lane = 1; lane <= lanes; lane++) await serveBuild(await app, work, lane);
    else await waitFor("web server", () => httpOk(`http://localhost:${PORTS.web}/`), 180_000);
    const sweep = (sweepRoutes, sweepRoles, sweepOut, slice = null) => spawnSync("node", [
      join(ROOT, "scripts/sweep.mjs"), "--base", `http://localhost:${PORTS.web}`, "--out", sweepOut,
      "--seed", join(work, "convex/sweep-seed.json"), "--routes", sweepRoutes.join(","), "--roles", sweepRoles.join(","),
      ...(slice ? ["--shard", slice] : []), ...(app ? ["--built"] : []), ...(together ? ["--roles-together"] : []),
    ], { cwd: work, env: { ...ENV, SWEEP_E2E_SECRET: E2E_SECRET }, encoding: "utf8" });
    let screens;
    if (skipRoutes && app) {
      screens = { failed: false, text: "route screens not opened (--skip routes)" };
    } else if (skipRoutes) {
      // The checks don't wait for Metro's first bundle the way the sweep
      // does, so the screens they need built are opened first and the
      // results dropped (another job opens the routes): warmUpFor.
      const warmUp = warmUpFor(checks, MAP);
      const warm = sweep(warmUp.routes, warmUp.roles, join(work, "warm-up"));
      writeFileSync(join(work, "logs/warm-up.log"), `${warm.stdout}\n${warm.stderr}`);
      screens = { failed: false, text: "route screens not opened (--skip routes)" };
    } else {
      const result = sweep(routes, roles, out, shard);
      writeFileSync(join(work, "logs/sweep.log"), `${result.stdout}\n${result.stderr}`);
      const summary = result.stdout.trim().split("\n").at(-1);
      const broken = result.stdout.split("\n").filter((line) => /BROKEN|error/.test(line)).slice(0, 6).join(" ");
      screens = { failed: result.status !== 0, text: result.status === 0 ? summary : `${summary} ${broken}`.trim() };
    }
    return await recordChecks({
      label, platform: "web", checks, repeat, screens, secondTry, lanes: splitLanes(checks, lanes),
      runOne: async ({ name, file }, attempt, lane) => {
        const check = await runCheck([
          file, "--base", `http://localhost:${lanePorts(lane).web}`, "--out", join(out, "checks"),
          "--seed", join(laneDir(work, lane), "sweep-seed.json"),
        ], { cwd: work, env: { ...ENV, SWEEP_E2E_SECRET: E2E_SECRET } });
        const logFile = join(work, `logs/check-${name}-web${attempt > 1 ? `-${attempt}` : ""}.log`);
        writeFileSync(logFile, `${check.stdout}\n${check.stderr}`);
        if (check.status === 0) return null;
        if (check.timedOut) return timedOutWhy;
        return check.stdout.split("\n").filter((line) => line.startsWith("✘")).slice(0, 6).join(" ") || check.stderr.slice(-400) || `exited ${check.status ?? check.signal}`;
      },
    });
  } finally {
    for (let lane = 1; lane <= lanes; lane++) await stopRecorded(laneName("web", lane));
  }
};

const simulator = (requested) => {
  const { devices } = JSON.parse(sh("xcrun", ["simctl", "list", "devices", "available", "-j"]));
  const device = pickSimulator(Object.values(devices).flat(), requested);
  log(`simulator: ${device.name} (${device.udid}), ${device.why}`);
  return device.udid;
};

let javaHome = null;
const maestroJava = () => {
  if (!javaHome) {
    javaHome = findJavaHome();
    log(`Java for Maestro: ${javaHome.home} (${javaHome.from})`);
  }
  return { JAVA_HOME: javaHome.home, PATH: `${javaHome.home}/bin:${ENV.PATH}` };
};

// Same state every run: the app's data container is emptied and the dev menu
// is told it has already been seen. The flow signs out first, which clears
// the session the app keeps in the keychain. Writing preferences with
// `simctl spawn defaults`, resetting the keychain, or wiping the container while
// the simulator was shut down each left it unable to launch apps.
const DEV_MENU_PREFS = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>EXDevMenuIsOnboardingFinished</key><true/>
<key>EXDevMenuShowsAtLaunch</key><false/>
<key>EXDevMenuShowFloatingActionButton</key><false/>
</dict></plist>
`;

// bootstatus returns before apps can launch; an openurl sent then hangs. A
// throwaway launch of Settings shows when launching works.
const boot = async (udid) => {
  spawnSync("xcrun", ["simctl", "boot", udid], { encoding: "utf8" });
  sh("xcrun", ["simctl", "bootstatus", udid, "-b"], { timeout: 180_000 });
  for (let attempt = 0; attempt < 8; attempt++) {
    const probe = spawnSync("xcrun", ["simctl", "launch", udid, "com.apple.Preferences"], { encoding: "utf8", timeout: 20_000 });
    if (probe.status === 0) {
      spawnSync("xcrun", ["simctl", "terminate", udid, "com.apple.Preferences"], { timeout: 20_000 });
      return;
    }
    await sleep(5000);
  }
  throw new Error("the simulator booted but won't launch apps; shut it down and rerun");
};

const resetApp = async (udid, appPath) => {
  await boot(udid);
  // A new simulator asks "Open in “The SHED”?" before its first link of each scheme (iosSchemeApproval.mjs).
  for (const args of schemeApprovals({ udid, bundleId: BUNDLE_ID, schemes: [DEV_CLIENT_SCHEME, APP_SCHEME] })) sh("xcrun", args, { timeout: 20_000 });
  if (appPath) sh("xcrun", ["simctl", "install", udid, appPath]);
  const installed = spawnSync("xcrun", ["simctl", "get_app_container", udid, BUNDLE_ID, "data"], { encoding: "utf8" });
  if (installed.status !== 0) throw new Error(`${BUNDLE_ID} isn't on the simulator; build a dev client with \`npx expo run:ios --no-bundler\` and pass --app`);
  const data = installed.stdout.trim();
  spawnSync("xcrun", ["simctl", "terminate", udid, BUNDLE_ID], { timeout: 20_000 });
  const emptyDir = (dir, keepSubdirs) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (keepSubdirs && entry.isDirectory()) emptyDir(path, false);
      else rmSync(path, { recursive: true, force: true });
    }
  };
  emptyDir(join(data, "Documents"), false);
  emptyDir(join(data, "tmp"), false);
  emptyDir(join(data, "Library"), true);
  for (const dir of ["Documents", "tmp", "Library/Caches", "Library/Preferences"]) mkdirSync(join(data, dir), { recursive: true });
  writeFileSync(join(data, "Library/Preferences", `${BUNDLE_ID}.plist`), DEV_MENU_PREFS);
};

// Maestro's waitForAnimationToEnd allows a little movement, which left some
// screenshots mid-transition. So the flow takes frames and asks the frame
// server after each one whether the screen has settled (stableFrames.mjs).
const SETTLE_SCRIPT = `const answer = json(http.post(FRAMES_URL + "?name=" + encodeURIComponent(NAME), { body: "" }).body);
output.settled = answer.settled;
`;

const iosFlow = (routes, smoke, adminEmail) => {
  const link = (path) => `${APP_SCHEME}://${path.replace(/^\//, "")}`;
  const visit = (prefix, { template, route }, signedIn = false) => [
    `- openLink: "${link(route)}"`,
    "- waitForAnimationToEnd:",
    "    timeout: 8000",
    "- evalScript: ${output.settled = false}",
    "- repeat:",
    "    while:",
    "      true: ${!output.settled}",
    `    times: ${FRAME_TRIES}`,
    "    commands:",
    `      - takeScreenshot: "${SHOTS_FOLDER}/${prefix}-${routeSlug(template)}.frame"`,
    "      - runScript:",
    "          file: settle.js",
    "          env:",
    `            NAME: "${prefix}-${routeSlug(template)}"`,
    // Still moving: give it a moment before the next frame, so a screen that
    // is still loading (a lazy screen Metro builds on first open) can finish.
    "      - runFlow:",
    "          when:",
    "            true: ${!output.settled}",
    "          commands:",
    "            - waitForAnimationToEnd:",
    `                timeout: ${FRAME_GAP_MS}`,
    // "You're offline" is the app's screen for a backend it can't reach: the
    // whole route pass once showed it, and every screen passed.
    "- assertNotVisible:",
    '    text: "(?i).*(something went wrong|configuration error|unmatched route|you.re offline|\\\\(ESC\\\\)).*"',
    ...(signedIn ? ["- assertNotVisible:", '    text: "(?i).*sign in with your sow account.*"'] : []),
  ];
  const lines = [
    `appId: ${BUNDLE_ID}`,
    "---",
    `- openLink: "${link("e2e-auth?signout=1")}"`,
    "- waitForAnimationToEnd:",
    "    timeout: 8000",
    ...smoke.flatMap((route) => visit("out", { template: route, route })),
    `- openLink: "${link(`e2e-auth?email=${encodeURIComponent(adminEmail)}&secret=${E2E_SECRET}`)}"`,
    "- waitForAnimationToEnd:",
    "    timeout: 8000",
    `- openLink: "${link("org")}"`,
    "- extendedWaitUntil:",
    "    notVisible: \"Sign in\"",
    "    timeout: 15000",
    "- assertNotVisible: \"Sign in\"",
    // The driver's first tap, so no check's first tap is the one the simulator can lose (WARM_UP_TAP).
    ...WARM_UP_TAP,
    ...routes.filter(({ route }) => !route.startsWith("/checkin/not-") && route !== "/no-such-page").flatMap((r) => visit("admin", r, true)),
    ...CLOSE_PEOPLE,
  ];
  return `${lines.join("\n")}\n`;
};

// Answers the flow's "has it settled?" after each frame. The settled frame
// becomes the screenshot.
const startFrameServer = async (out, shotsRoot) => {
  const { judge, moving } = frameJudge();
  const server = createServer((req, res) => {
    const name = new URL(req.url, "http://localhost").searchParams.get("name") ?? "";
    let answer;
    try {
      const frame = /^[\w-]+$/.test(name) ? findShot(shotsRoot, `${name}.frame.png`) : null;
      if (!frame) throw new Error(`no frame named "${name}"`);
      answer = judge(name, readFileSync(frame));
      if (answer.settled) renameSync(frame, join(out, `${name}.png`));
    } catch (error) {
      res.writeHead(400).end(JSON.stringify({ error: String(error?.message ?? error) }));
      return;
    }
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(answer));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${server.address().port}/frame`, moving, close: () => server.close() };
};

// The status bar shows the same time, signal and battery in every screenshot.
const STATUS_BAR = ["--time", "9:41", "--dataNetwork", "wifi", "--wifiMode", "active", "--wifiBars", "3", "--cellularMode", "active", "--cellularBars", "4", "--batteryState", "charged", "--batteryLevel", "100"];

// A Maestro left on this simulator by a run that has gone fights this run's
// driver: screenshots hang, or Maestro quits without a word. This run holds
// the verify lock, so any such process is stale (strayMaestro.mjs).
const stopStrayMaestro = async (udid) => {
  const pids = strayMaestro(spawnSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" }).stdout ?? "", udid);
  if (pids.length === 0) return;
  log(`stopping ${pids.length} Maestro process(es) a finished run left on the simulator: ${pids.join(", ")}`);
  for (const pid of pids) {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      // Already gone.
    }
  }
  await sleep(5000);
  for (const pid of pids) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // Gone after SIGTERM.
    }
  }
};

// The phase's one Maestro driver (maestroDriver.mjs): stop its xcodebuild,
// then the runner app, the order Maestro uses itself. Before the attachments
// are cleared, so the driver's screen recording is closed and its space freed.
const stopDriver = async (udid) => {
  const pids = maestroDrivers(spawnSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" }).stdout ?? "", udid);
  for (const pid of pids) {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      // Already gone.
    }
  }
  // xcodebuild writes its .xcresult as it stops; wait for it before the
  // phase deletes Maestro's temp folder.
  for (let waited = 0; waited < 30_000 && pids.some(alive); waited += 500) await sleep(500);
  spawnSync("xcrun", ["simctl", "terminate", udid, DRIVER_BUNDLE_ID], { timeout: 20_000 });
};

// Maestro's temp files (each driver's xcodebuild output, up to 2.8 GB with its
// .xcresult, and the xctestrun it writes) go in a folder of this run's
// (maestroDriver.mjs), not $TMPDIR, where nothing removed them: 80 of them
// filled the disk on 30 Nov 2026. Removed when the phase ends, on exit, and
// by the next run's reset of .verify/run if this one is killed outright.
const maestroTmps = new Set();
const kilobytes = (dir) => Number(spawnSync("du", ["-sk", dir], { encoding: "utf8" }).stdout.split("\t")[0]) || 0;
const removeMaestroTmp = (dir) => {
  if (!existsSync(dir)) return 0;
  const size = kilobytes(dir) * 1024;
  rmSync(dir, { recursive: true, force: true });
  maestroTmps.delete(dir);
  return size;
};

// Async, because the frame server answers the flow from this process.
const runMaestro = (args, opts) => new Promise((resolve, reject) => {
  const child = spawn("maestro", args, { ...opts, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  let timedOut = false;
  child.stdout.on("data", (chunk) => { stdout += chunk; });
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill("SIGTERM");
  }, opts.timeout);
  child.on("error", (error) => {
    clearTimeout(timer);
    reject(error);
  });
  child.on("close", (status) => {
    clearTimeout(timer);
    resolve({ status, stdout, stderr, timedOut });
  });
});

/**
 * A flow run before each iOS check: the device to landscape and back, so
 * Maestro reads the screen size afresh, then a wait for the turn to settle (a
 * tap straight after it was lost). It doesn't open a screen: leaving one can
 * ask "Leave this game?", and that would block every check
 * after it. After a hung reset restarts the driver and the app, the reset also
 * takes the new driver's first tap (resetSteps).
 */
const orientationReset = (work, freshDriver = false) => {
  const file = join(work, "orientation-reset.yaml");
  writeFileSync(file, [`appId: ${BUNDLE_ID}`, "---", ...resetSteps(freshDriver), ""].join("\n"));
  return file;
};

const runIos = async (label, tree, work, routes, smoke, out, udid, checks = [], repeat = 1) => {
  requireFreePort(PORTS.metro);
  const maestroTmp = join(work, "maestro-tmp");
  mkdirSync(maestroTmp, { recursive: true });
  maestroTmps.add(maestroTmp);
  const maestroEnv = { ...ENV, ...maestroJava(), MAESTRO_OPTS: maestroOpts(ENV.MAESTRO_OPTS, maestroTmp) };
  const metroLog = join(work, "logs/metro.log");
  let frames;
  const line = await startCuttable(PORTS.convex);
  start("metro", "npx", ["expo", "start", "--dev-client", "--port", String(PORTS.metro), ...CLEAR_METRO], {
    cwd: tree, env: { ...appEnv(), EXPO_PUBLIC_CONVEX_URL: line.url }, marker: `--port ${PORTS.metro}`, logFile: metroLog,
  });
  try {
    await waitFor("Metro", async () => (await (await fetch(`http://localhost:${PORTS.metro}/status`)).text()).includes("running"), 180_000);
    const devClientUrl = `${DEV_CLIENT_SCHEME}://expo-development-client/?url=${encodeURIComponent(`http://localhost:${PORTS.metro}`)}`;
    sh("xcrun", ["simctl", "openurl", udid, devClientUrl], { timeout: 60_000 });
    await waitFor("iOS bundle", async () => /iOS Bundled/.test(readFileSync(metroLog, "utf8")), 300_000);
    await sleep(5000);
    mkdirSync(out, { recursive: true });
    const seed = JSON.parse(readFileSync(join(work, "convex/sweep-seed.json"), "utf8"));
    const flowFile = join(work, "ios-flow.yaml");
    writeFileSync(flowFile, iosFlow(routes, smoke, seed.people.admin));
    writeFileSync(join(work, "settle.js"), SETTLE_SCRIPT);
    const routeOutput = join(work, "maestro", "routes");
    frames = await startFrameServer(out, routeOutput);
    await stopStrayMaestro(udid);
    sh("xcrun", ["simctl", "status_bar", udid, "override", ...STATUS_BAR]);
    const result = await runMaestro(["--device", udid, "test", ...maestroTestFlags(PORTS.maestroDriver), flowFile, "--test-output-dir", routeOutput, "-e", `FRAMES_URL=${frames.url}`], {
      cwd: work, env: maestroEnv, timeout: routeFlowLimitMs(routes.length),
    });
    writeFileSync(join(work, "logs/maestro.log"), `${result.stdout}\n${result.stderr}`);
    const shots = readdirSync(out).filter((f) => f.endsWith(".png") && !f.endsWith(".frame.png")).length;
    const screens = result.status === 0
      ? { failed: false, text: frames.moving.length > 0 ? `${shots} screenshots; still moving after ${FRAME_TRIES} frames: ${frames.moving.join(", ")}` : `${shots} screenshots, every one settled` }
      : { failed: true, text: `maestro failed${result.timedOut ? " (timed out)" : ""}, see ${relative(ROOT, join(work, "logs/maestro.log"))} ${result.stdout.split("\n").filter((line) => /FAILED|Assertion|not visible|is visible/i.test(line)).slice(0, 4).join(" ")}`.trim() };
    // After a failed check the app is stopped and opened again, so the next
    // check doesn't start on the screen the failure left (iosRelaunch.mjs).
    const relaunch = relaunchTracker();
    const relaunchFile = join(work, "relaunch.yaml");
    writeFileSync(relaunchFile, relaunchFlow({ bundleId: BUNDLE_ID, scheme: APP_SCHEME, adminEmail: seed.people.admin, secret: E2E_SECRET }));
    if (screens.failed) relaunch.failed("the route pass");
    return await recordChecks({
      label, platform: "ios", checks, repeat, screens,
      runOne: async ({ name, file }, attempt) => {
        mkdirSync(join(out, "checks"), { recursive: true });
        line.mend();
        const after = relaunch.take();
        if (after) {
          log(`relaunching the app before ${name}: ${after} failed and may have left it on any screen`);
          spawnSync("xcrun", ["simctl", "terminate", udid, BUNDLE_ID]);
          sh("xcrun", ["simctl", "openurl", udid, devClientUrl], { timeout: 60_000 });
          const relaunchOnce = () => runMaestro(["--device", udid, "test", ...maestroTestFlags(PORTS.maestroDriver), relaunchFile], {
            cwd: work, env: maestroEnv, timeout: 180_000,
          });
          let fresh = await relaunchOnce();
          // The relaunch starts with the upright turn, and setOrientation can
          // hang on a driver that hung once (the reset below, 2 Dec 2026). As
          // there: once, a fresh driver and a fresh launch, then again, so a
          // hang can't fail every check after it (Fable on #956).
          if (fresh.timedOut) {
            log(`relaunching before ${name} hung; restarting Maestro's driver and the app, then relaunching again`);
            await stopDriver(udid);
            spawnSync("xcrun", ["simctl", "terminate", udid, BUNDLE_ID], { timeout: 20_000 });
            sh("xcrun", ["simctl", "openurl", udid, devClientUrl], { timeout: 60_000 });
            await sleep(15_000);
            fresh = await relaunchOnce();
          }
          if (fresh.status !== 0) {
            const relaunchLog = join(work, `logs/check-${name}-ios-relaunch${attempt > 1 ? `-${attempt}` : ""}.log`);
            writeFileSync(relaunchLog, `${fresh.stdout}\n${fresh.stderr}`);
            relaunch.failed(after);
            return `the app couldn't be opened again and signed in after ${after} failed${fresh.timedOut ? " (timed out)" : ""}, so it didn't run; see ${relative(ROOT, relaunchLog)}`;
          }
        }
        // Maestro's driver keeps the screen's size from when it last looked,
        // and a check that left a sideways game in landscape left it 874 wide
        // and 402 tall: every check after it called anything below 402 off
        // screen (#696). Turning the device to landscape and back makes it
        // look again, so each check starts from an upright screen. A reset
        // that fails fails the check, before it runs on a stale screen.
        const resetOnce = (freshDriver = false) => runMaestro(["--device", udid, "test", ...maestroTestFlags(PORTS.maestroDriver), orientationReset(work, freshDriver)], {
          cwd: work, env: maestroEnv, timeout: 60_000,
        });
        let reset = await resetOnce();
        // The reset's setOrientation PORTRAIT can hang after some checks end
        // on the World (arcade-podium after Mystic Man, backyard-chat), and
        // so did every reset after it in the phase: 8 of 11 World checks
        // didn't run (2 Dec 2026). The cause isn't known yet. So once: a
        // fresh driver and a fresh launch of the app from Metro, then the
        // reset again.
        if (reset.timedOut) {
          log(`${name}: the upright reset hung; restarting Maestro's driver and the app, then resetting again`);
          await stopDriver(udid);
          spawnSync("xcrun", ["simctl", "terminate", udid, BUNDLE_ID], { timeout: 20_000 });
          sh("xcrun", ["simctl", "openurl", udid, devClientUrl], { timeout: 60_000 });
          await sleep(15_000);
          reset = await resetOnce(true);
        }
        if (reset.status !== 0) {
          const resetLog = join(work, `logs/check-${name}-ios-reset${attempt > 1 ? `-${attempt}` : ""}.log`);
          writeFileSync(resetLog, `${reset.stdout}\n${reset.stderr}`);
          relaunch.failed(name);
          return `the upright reset before it failed${reset.timedOut ? " (timed out)" : ""}, so it didn't run; see ${relative(ROOT, resetLog)}`;
        }
        const checkOutput = join(work, "maestro", `check-${name}${attempt > 1 ? `-${attempt}` : ""}`);
        // The rerun after a lost tap shares the check's time limit with the first run (CodeRabbit on #1043).
        const budgetEnds = Date.now() + CHECK_LIMIT_SECONDS * 1000;
        const play = (output) => {
          rmSync(output, { recursive: true, force: true });
          return runMaestro(["--device", udid, "test", ...maestroTestFlags(PORTS.maestroDriver), file, "--test-output-dir", output, ...seedVariables(seed), "-e", `OUT=${SHOTS_FOLDER}`, "-e", `DEV_CLIENT_URL=${devClientUrl}`, "-e", `CONNECTION_URL=${line.control}`, "-e", `ATTEMPT=${String(attempt).padStart(2, "0")}`], {
            cwd: work, env: maestroEnv, timeout: Math.max(1000, budgetEnds - Date.now()),
          });
        };
        let check = await play(checkOutput);
        collectShots(checkOutput, join(out, "checks"));
        let logFile = join(work, `logs/check-${name}-ios${attempt > 1 ? `-${attempt}` : ""}.log`);
        writeFileSync(logFile, `${check.stdout}\n${check.stderr}`);
        // A flow that can only take screenshots (inside a Plains map) passes; its screenshots still have to show it.
        if (check.status === 0) {
          let shots = judgeShots(name, join(out, "checks"));
          // A tap by point can go nowhere (plains-map-visit.yaml, 14 Dec). When the screenshots show it did (the button
          // unchanged, nothing came), the flow runs once more, from signing in, if the time limit leaves a minute. The
          // first run's screenshots stay, renamed -tap-lost, beside the second's. A tap that landed is never rerun.
          if (shots.tapLost && budgetEnds - Date.now() >= 60_000) {
            log(`${name}: ${shots.problems.join("; ")}; running it once more, in the ${Math.round((budgetEnds - Date.now()) / 1000)} s left of its limit`);
            const { before, after } = SHOT_CHECKS[name];
            for (const shot of [before, ...after]) renameSync(join(out, "checks", `${shot}.png`), join(out, "checks", `${shot}-tap-lost.png`));
            check = await play(`${checkOutput}-again`);
            collectShots(`${checkOutput}-again`, join(out, "checks"));
            logFile = logFile.replace(/\.log$/, "-again.log");
            writeFileSync(logFile, `${check.stdout}\n${check.stderr}`);
            if (check.status === 0) shots = judgeShots(name, join(out, "checks"));
          }
          if (check.status === 0) return shots.problems.length === 0 ? null : `its screenshots don't show it: ${shots.problems.join("; ")} (lib/iosShotChecks.mjs)`;
        }
        relaunch.failed(name);
        if (check.timedOut) return `${timedOutWhy}, see ${relative(ROOT, logFile)}`;
        const failedLines = check.stdout.split("\n").filter((line) => /FAILED|Assertion|not visible|is visible/i.test(line)).slice(0, 4).join(" ");
        return `see ${relative(ROOT, logFile)}${failedLines ? ` (${failedLines})` : ""}`;
      },
    });
  } finally {
    frames?.close();
    line.close();
    spawnSync("xcrun", ["simctl", "status_bar", udid, "clear"]);
    spawnSync("xcrun", ["simctl", "terminate", udid, BUNDLE_ID]);
    await stopRecorded("metro");
    await stopDriver(udid);
    try {
      const freed = removeMaestroTmp(maestroTmp);
      cleanup.push(`${label}: removed ${formatBytes(freed)} of Maestro's temp files (xcodebuild output)`);
      log(cleanup.at(-1));
    } catch (error) {
      log(`couldn't remove Maestro's temp files in ${relative(ROOT, maestroTmp)}: ${error?.message ?? error}`);
    }
    // Still inside the simulator lock (simAttachments.mjs says why).
    try {
      const removed = clearTestAttachments(join(homedir(), "Library/Developer/CoreSimulator/Devices", udid, "data"));
      if (removed > 0) log(`removed ${removed} XCTest attachment folder(s) testmanagerd kept on the simulator`);
    } catch (error) {
      log(`couldn't clear the simulator's XCTest attachments: ${error?.message ?? error}`);
    }
  }
};

const branchSlug = () => git("rev-parse", "--abbrev-ref", "HEAD").replace(/[^a-z0-9._-]+/gi, "-");

const publish = (artifacts, slug) => {
  const branch = "verification-artifacts";
  const index = join(STATE, "publish.index");
  rmSync(index, { force: true });
  const env = { ...ENV, GIT_INDEX_FILE: index };
  spawnSync("git", ["fetch", "origin", branch], { cwd: ROOT, encoding: "utf8" });
  const parent = spawnSync("git", ["rev-parse", "--verify", `origin/${branch}`], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
  if (parent) sh("git", ["read-tree", parent], { env });
  const pngs = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith(".png")) pngs.push(path);
    }
  };
  walk(artifacts);
  for (const png of pngs) {
    const blob = sh("git", ["hash-object", "-w", png]);
    sh("git", ["update-index", "--add", "--cacheinfo", `100644,${blob},${slug}/${relative(artifacts, png)}`], { env });
  }
  const table = (url) => {
    const rows = [];
    for (const platform of ["web", "ios"]) {
      const afterDir = join(artifacts, "after", platform);
      if (!existsSync(afterDir)) continue;
      for (const file of readdirSync(afterDir).filter((f) => f.endsWith(".png")).sort()) {
        const before = existsSync(join(artifacts, "before", platform, file)) ? `<img src="${url(`before/${platform}/${file}`)}" width="260">` : "(none)";
        const diff = existsSync(join(artifacts, "diff", platform, file)) ? `<img src="${url(`diff/${platform}/${file}`)}" width="260">` : "";
        rows.push(`| ${platform} \`${file.replace(/\.png$/, "")}\` | ${before} | <img src="${url(`after/${platform}/${file}`)}" width="260"> | ${diff} |`);
      }
    }
    return ["| Screen | Before | After | Changed pixels |", "| --- | --- | --- | --- |", ...rows].join("\n");
  };
  // The branch keeps the whole table with relative links, since a PR body
  // can't hold every screen.
  const readme = `${readFileSync(join(artifacts, "summary.md"), "utf8")}\n## Screenshots\n\n${table((path) => path)}\n`;
  const readmeBlob = sh("git", ["hash-object", "-w", "--stdin"], { input: readme });
  sh("git", ["update-index", "--add", "--cacheinfo", `100644,${readmeBlob},${slug}/README.md`], { env });
  const tree = sh("git", ["write-tree"], { env });
  const commit = sh("git", ["commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", `screenshots for ${slug}`], { env });
  sh("git", ["push", "origin", `${commit}:refs/heads/${branch}`]);
  const repo = sh("gh", ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]);
  writeFileSync(join(artifacts, "screenshots.md"), `${table((path) => `https://raw.githubusercontent.com/${repo}/${commit}/${slug}/${path}`)}\n`);
  writeFileSync(join(artifacts, "screenshots-url.txt"), `https://github.com/${repo}/blob/${commit}/${slug}/README.md\n`);
  return `${pngs.length} images at ${commit.slice(0, 7)}; table in ${relative(ROOT, join(artifacts, "screenshots.md"))}, all of them at https://github.com/${repo}/blob/${commit}/${slug}/README.md`;
};

let started = false;

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(HELP);
    return 0;
  }
  mkdirSync(STATE, { recursive: true });
  writeFileSync(join(STATE, ".gitignore"), "*\n");
  if (args.clean) {
    takeCheckout();
    await stopAll();
    rmSync(BASE_TREE, { recursive: true, force: true });
    log("stopped anything left from an earlier run");
    return 0;
  }

  if (args.history) {
    const entries = existsSync(HISTORY_DIR)
      ? readdirSync(HISTORY_DIR).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(HISTORY_DIR, f), "utf8")))
      : [];
    console.log(`${entries.length} run(s) recorded in ${HISTORY_DIR}\n`);
    console.log(formatHistory(summarizeHistory(entries)));
    return 0;
  }

  if (args.publishOnly) {
    const artifacts = join(STATE, "artifacts", branchSlug());
    if (!existsSync(join(artifacts, "summary.md"))) throw new Error(`no finished run in ${relative(ROOT, artifacts)}`);
    log(publish(artifacts, branchSlug()));
    return 0;
  }
  const { mergeBase, files, bumped, deleted } = changedFiles(args.base);
  if (bumped.length > 0) log(`version bump only, not counted: ${bumped.join(", ")}`);
  if (deleted.length > 0) log(`deleted with no map rule left, not counted (their importers are): ${deleted.join(", ")}`);
  // The schemas are read from commits, so one with uncommitted changes near it stays core.
  const uncommitted = files.includes("convex/schema.ts") && git("status", "--porcelain", "--", "convex", "shared") !== "";
  const planned = uncommitted ? { files, note: "convex/schema.ts runs everything: convex/ or shared/ has uncommitted changes" } : planFiles(mergeBase, files, MAP);
  if (planned.note) log(planned.note);
  const plan = planVerification({ changed: planned.files, map: MAP, full: args.full, only: args.only, unattended: args.unattended });
  const coverage = planRun({
    plan, map: MAP, changed: files, onMain: onMain(), flags: args,
    hasIosCheck: (name) => existsSync(join(CHECKS_DIR, `${name}.ios.yaml`)),
    nativeFiles: plan.tier === "scoped" && args.ios === null ? nativeChanges(mergeBase, files) : [],
  });
  // The rest of the run reads the platforms and the before pass from here.
  Object.assign(args, { before: coverage.before, web: coverage.web, ios: coverage.ios });
  printPlan(plan, mergeBase, args, coverage);
  const holder = currentHolder(LOCK_FILE);
  if (plan.routes.length > 0 && args.ios) log(holder ? `simulator lock: held by ${holderText(holder)}; the iOS steps will wait for it` : "simulator lock: free");
  if (plan.tier === "blocked") {
    log("Classify each file above in scripts/verify/feature-map.json (an area, a new area with its routes, core, or static), then rerun.");
    return 3;
  }
  // A bad quarantine entry stops the run before anything starts.
  const quarantine = loadQuarantine();
  if (quarantine.length > 0) log(`quarantined (run and reported, not counted): ${quarantine.map((q) => `${q.check} on ${q.platform}, owner ${q.owner}`).join("; ")}`);
  if (args.checks) {
    const planned = new Set(plan.areas.flatMap((name) => MAP.areas[name]?.checks ?? []));
    const unknown = args.checks.filter((name) => !planned.has(name));
    if (unknown.length > 0) throw new Error(`--check ${unknown.join(", ")}: not a check of the planned areas (${[...planned].join(", ") || "none"})`);
    log(`checks: only ${args.checks.join(", ")}`);
  }
  if (args.ios && plan.routes.length > 0 && (args.skip.has("routes") || args.routeShard)) {
    throw new Error("--skip routes and --route-shard are for web runs: add --no-ios (the iOS checks start from the route flow's sign-in)");
  }
  if (args.skip.size > 0) log(`leaving out (--skip): ${[...args.skip].join(", ")}`);
  if (args.routeShard) log(`route screens: slice ${args.routeShard} only`);
  if (args.repeat > 1) log(`each check runs ${args.repeat} times in a row; one that passes only some of them fails the run`);
  if (args.dryRun) return 0;

  takeCheckout();
  started = true;
  const startedAt = new Date();
  const commit = git("rev-parse", "HEAD");
  const dirty = git("status", "--porcelain") !== "";
  await stopAll();
  rmSync(BASE_TREE, { recursive: true, force: true });
  const slug = branchSlug();
  const artifacts = join(STATE, "artifacts", slug);
  rmSync(artifacts, { recursive: true, force: true });
  mkdirSync(join(artifacts, "logs"), { recursive: true });
  writeFileSync(join(artifacts, "plan.json"), JSON.stringify({ base: args.base, mergeBase, changed: files, ...plan, coverage }, null, 2));

  const logs = join(artifacts, "logs");
  const baseTree = BASE_TREE;
  let failed = false;
  try {
    await step("base tree", () => extractBase(mergeBase, baseTree));
    if (!args.skip.has("fingerprint")) await step("native fingerprint", () => {
      const changed = ["ios", "android"].filter((platform) => fingerprint(baseTree, platform) !== fingerprint(ROOT, platform));
      if (changed.length === 0) return "unchanged on iOS and Android: over-the-air updates reach current builds";
      throw new Error(`changed on ${changed.join(" and ")}: phones there need a store build before they get this change`);
    }, { soft: true });
    if (!args.skip.has("static")) {
      await step("lint", run("npx", ["eslint", ".", "--max-warnings", "0"], join(logs, "lint.log")), { keepGoing: true });
      await step("unused code (knip)", run("npx", ["knip"], join(logs, "knip.log")), { keepGoing: true });
      await step("typecheck", npm("typecheck", join(logs, "typecheck.log")), { keepGoing: true });
      if (plan.unit.kind === "all") {
        await step(plan.tier === "full" ? "unit tests with coverage" : "unit tests", npm(plan.tier === "full" ? "test:coverage" : "test", join(logs, "unit.log")), { keepGoing: true });
      } else if (plan.unit.kind === "related" && plan.unit.files.length > 0) {
        await step("related unit tests", () => {
          const result = spawnSync("npx", ["vitest", "related", "--run", ...plan.unit.files], { cwd: ROOT, env: ENV, encoding: "utf8" });
          writeFileSync(join(logs, "unit.log"), `${result.stdout}\n${result.stderr}`);
          if (result.status !== 0) throw new Error(result.stdout.slice(-600));
          return result.stdout.match(/Tests\s+(.*)/)?.[1] ?? "";
        }, { keepGoing: true });
      }
    }

    if (plan.routes.length > 0 && (args.web || args.ios)) {
      await step("ports", () => takePorts(args));
      rmSync(EXPO_TMP, { recursive: true, force: true });
      mkdirSync(EXPO_TMP, { recursive: true });
      if (args.web) await step("Playwright Chromium", () => void sh("npx", ["playwright", "install", "chromium"]));
      const udid = args.ios ? simulator(args.device) : null;
      if (args.ios) maestroJava();
      const allRoles = ["out", "leader", "staff", "admin"];
      const roles = plan.tier === "full" ? allRoles : ["out", "admin"];
      // --all-roles: the after pass is also the PR's sweep, which opens every role.
      // The extra roles' screens have no before to compare with ("new").
      const rolesFor = (label) => (label === "after" && args.allRoles ? allRoles : roles);
      const checksOf = (extension) => (args.skip.has("checks") ? [] : planChecks(plan.areas, extension, args.checks));
      for (const label of args.before ? ["before", "after"] : ["after"]) {
        const tree = label === "before" ? baseTree : ROOT;
        const work = join(STATE, "run", label);
        rmSync(work, { recursive: true, force: true });
        mkdirSync(join(work, "logs"), { recursive: true });
        const soft = label === "before";
        const app = args.web && args.built ? buildWeb(tree, work) : null;
        try {
          await step(args.lanes === 2 ? `${label}: local backends` : `${label}: local backend`, () => startBackend(label, tree, work, args.lanes), { soft });
          if (steps.at(-1).status === "warn") continue;
          const seed = JSON.parse(readFileSync(join(work, "convex/sweep-seed.json"), "utf8"));
          const routes = resolveRoutes(plan.routes, seed);
          await runScreens({
            web: args.web && (() => step(`${label}: web`, () => runWeb(label, tree, work, plan.routes, rolesFor(label), join(artifacts, label, "web"), checksOf("web.mjs"), args.repeat, {
              skipRoutes: args.skip.has("routes"), shard: args.routeShard, app, together: args.built && !args.before, lanes: args.lanes, secondTry: args.secondTry,
            }), { soft })),
            ios: args.ios && (async () => {
              await step(`${label}: iOS reset`, () => resetApp(udid, args.app), { soft });
              await step(`${label}: iOS`, () => runIos(label, tree, work, routes, MAP.smoke, join(artifacts, label, "ios"), udid, checksOf("ios.yaml"), args.repeat), { soft });
            }),
            lockSimulator: () => step(`${label}: simulator lock`, takeLock),
            unlockSimulator: releaseLock,
          });
        } finally {
          for (const file of readdirSync(join(work, "logs"))) copyFileSync(join(work, "logs", file), join(logs, `${label}-${file}`));
          await stopRecorded("web-build");
          for (const name of ["plains-2", "convex-2", "plains", "convex"]) await stopRecorded(name);
        }
      }
    }
    if (args.before && plan.routes.length > 0 && (args.web || args.ios)) await step("visual diff", () => visualDiff(artifacts, planned.files), { keepGoing: true });
  } catch (error) {
    if (!(error instanceof StepFailed)) {
      steps.push({ name: "verify", status: "fail", detail: String(error?.stack ?? error).slice(0, 400) });
      log(`✘ ${error?.message ?? error}`);
    }
    steps.push({ name: "steps after it", status: "skip", detail: `not run: ${steps.at(-1).name} failed, and they need what it makes` });
    failed = true;
  } finally {
    await stopAll();
    releaseLock();
    releasePorts();
    rmSync(baseTree, { recursive: true, force: true });
    rmSync(EXPO_TMP, { recursive: true, force: true });
  }

  const finishedAt = new Date();
  const report = {
    schema: REPORT_SCHEMA,
    // A CI checkout is detached; GitHub names the PR's branch.
    commit, dirty, branch: process.env.GITHUB_HEAD_REF || git("rev-parse", "--abbrev-ref", "HEAD"), base: args.base, mergeBase,
    startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(), seconds: Math.round((finishedAt - startedAt) / 1000),
    repeat: args.repeat, changed: files, plan, coverage, steps, checks: checkResults, screens: screenResults, cleanup,
  };
  report.verdict = failed ? "fail" : runVerdict(report);
  writeFileSync(join(artifacts, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  try {
    mkdirSync(HISTORY_DIR, { recursive: true });
    writeFileSync(join(HISTORY_DIR, `${report.finishedAt.replace(/[:.]/g, "-")}-${process.pid}.json`), JSON.stringify(historyEntry(report)));
  } catch (error) {
    log(`couldn't record this run in ${HISTORY_DIR}: ${error?.message ?? error}`);
  }
  const summary = summaryMarkdown(report);
  writeFileSync(join(artifacts, "summary.md"), summary);
  console.log(`\n${summary}`);
  log(`artifacts: ${artifacts} (report.json is the machine-readable record)`);
  const passed = report.verdict === "pass";
  if (args.publish && passed) {
    try {
      log(`published ${publish(artifacts, slug)}`);
    } catch (error) {
      log(`✘ publish: ${error?.message ?? error}`);
      return 1;
    }
  } else if (args.publish) {
    log("not publishing: the run failed");
  }
  return passed ? 0 : 1;
};

const stopAndExit = (code) => (started ? stopAll() : Promise.resolve()).finally(() => process.exit(code));
process.on("SIGINT", () => stopAndExit(130));
process.on("SIGTERM", () => stopAndExit(143));
process.on("SIGHUP", () => stopAndExit(129));
main().then((code) => process.exit(code), (error) => {
  console.error(`[verify] ${error?.message ?? error}`);
  return stopAndExit(1);
});

#!/usr/bin/env node
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "./lib/pinnedBrowser.mjs";
import { frameJudge } from "./lib/stableFrames.mjs";
import { brokenLine, flakyScreens, secondLook } from "./lib/sweepVerdict.mjs";
import { LOOK_MS, OTHERS_IN_THE_WORLD, readScreen, READY_MS, settleWatch } from "./lib/sweepSettle.mjs";
import { screenOpener } from "./lib/sweepScreen.mjs";
import { evenLanes, parseShard, shardScreens, worldChunk } from "./lib/sweepShards.mjs";
import { AUDIT_VIEWPORT, checkAllowList, describeTarget, findSmallTargets, judgeTargets, MIN_TARGET } from "./lib/tapTargets.mjs";
import { allRoutes, resolveRoutes, routeSlug } from "./lib/verifyPlan.mjs";

const arg = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1];
};

const BASE = arg("base", "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out", "sweep");
const SECRET = process.env.SWEEP_E2E_SECRET || "sweep-only-secret";
const SEED = arg("seed", "sweep-seed.json");
const seed = existsSync(SEED) ? JSON.parse(readFileSync(SEED, "utf8")) : null;

// The app is a build served as files (scripts/serve-web.mjs), not Metro: every chunk is there from the start.
const BUILT = process.argv.includes("--built");
const roleArg = arg("roles", null)?.split(",");
const roles = [
  ["out", null],
  ["leader", process.env.SWEEP_LEADER ?? seed?.people.leader ?? null],
  ["staff", process.env.SWEEP_STAFF ?? seed?.people.staff ?? null],
  ["admin", process.env.SWEEP_ADMIN ?? seed?.people.admin ?? null],
].filter(([role]) => !roleArg || roleArg.includes(role));
const missingRoles = roles.filter(([role, email]) => role !== "out" && !email).map(([role]) => role);
if (missingRoles.length > 0) {
  console.error(
    `No identity for ${missingRoles.join(", ")}. Run scripts/sweep-seed.mjs first or set SWEEP_LEADER, SWEEP_STAFF and SWEEP_ADMIN.`
  );
  process.exit(2);
}

const map = JSON.parse(readFileSync(new URL("./verify/feature-map.json", import.meta.url), "utf8"));
const tapAllowList = JSON.parse(readFileSync(new URL("./verify/tap-targets-allow.json", import.meta.url), "utf8"));
const allowListProblems = checkAllowList(tapAllowList);
if (allowListProblems.length > 0) {
  for (const problem of allowListProblems) console.error(problem);
  process.exit(2);
}
const routeArg = arg("routes", null);
const routes = resolveRoutes(routeArg ? routeArg.split(",") : allRoutes(map), seed);
// CI splits a sweep across jobs: "--shard 2/4" opens every 4th screen of the
// role-by-route list, starting at the 2nd (scripts/lib/sweepShards.mjs).
const shard = parseShard(arg("shard", null));
const passes = shardScreens(roles, routes, shard);
if (shard) {
  const count = passes.reduce((sum, pass) => sum + pass.routes.length, 0);
  console.log(`Shard ${shard.index} of ${shard.total}: ${count} of ${roles.length * routes.length} screens`);
}

// "You're offline" is the app's screen for a backend it can't reach.
const BROKEN = /something went wrong|unmatched route|this screen doesn't exist|configuration error|you.re offline/i;
const SIGNED_OUT = /sign in with your sow account/i;
const EXPECTED_MISSING = new Set(["/no-such-page", "/checkin/not-a-real-link"]);
const HARMLESS_CONSOLE = [/expo-notifications/i, /useNativeDriver/i, /Failed to load resource.*favicon/i];

const sessionIn = () =>
  Object.keys(window.localStorage).some(
    (key) => key.startsWith("__convexAuthJWT_") && (window.localStorage.getItem(key) ?? "").length > 20
  );

const isBundle = (request) => new URL(request.url()).pathname.endsWith(".bundle");

// The text can be still while something still moves (a spinner, a sliding
// tab), so the screenshot waits for two identical frames as well.
const FRAME_GAP_MS = 150;
// Every tap target on the screen under 44×44, measured at phone size
// (scripts/lib/tapTargets.mjs). The layout reflows after the resize, so it
// takes the first of two readings in a row that agree.
const TAP_AUDIT_MS = 3_000;
const VIEWPORT = { width: 430, height: 900 };

// Where each screen's time goes (results.json `ms`, and a line at the end),
// so a slower sweep shows which part grew.
const stopwatch = () => {
  let last = Date.now();
  const laps = {};
  return {
    laps,
    lap: (name) => {
      laps[name] = Date.now() - last;
      last = Date.now();
    },
  };
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();

/**
 * A browser context of its own, with what a screen is judged by: the Metro
 * builds its page is waiting on, and the frames it has taken. The signed-out
 * pass and the signed-in ones each have one (see the passes below).
 */
const openSession = async () => {
  const context = await browser.newContext({ ...PINNED, viewport: VIEWPORT });
  const page = await context.newPage();
  const bundling = new Set();
  page.on("request", (request) => isBundle(request) && bundling.add(request));
  page.on("requestfinished", (request) => bundling.delete(request));
  page.on("requestfailed", (request) => bundling.delete(request));
  const frames = frameJudge();
  const session = {
    page,
    frames,
    close: () => context.close(),
    hasSession: () => page.evaluate(sessionIn),
    settle: (ms) => page.waitForTimeout(ms),
    openPage: (url, options) => {
      bundling.clear();
      return page.goto(url, options);
    },
    waitUntilSettled: async ({ world = false } = {}) => {
      const watch = settleWatch();
      for (;;) {
        await page.waitForTimeout(LOOK_MS);
        const building = bundling.size > 0;
        const seen = building ? {} : await page.evaluate(readScreen, { world, others: OTHERS_IN_THE_WORLD }).catch(() => ({}));
        const settled = watch.look({ building, ...seen });
        if (settled !== null) return { settled, why: settled ? null : watch.why(), spent: watch.spent };
      }
    },
    screenshot: async (name) => {
      for (;;) {
        const frame = await page.screenshot();
        if (frames.judge(name, frame).settled) return writeFileSync(`${OUT}/${name}.png`, frame);
        await page.waitForTimeout(FRAME_GAP_MS);
      }
    },
    auditTapTargets: async () => {
      await page.setViewportSize(AUDIT_VIEWPORT);
      try {
        const deadline = Date.now() + TAP_AUDIT_MS;
        let last = null;
        for (;;) {
          await page.waitForTimeout(200);
          const next = await page.evaluate(findSmallTargets, MIN_TARGET);
          if ((last && JSON.stringify(next) === JSON.stringify(last)) || Date.now() > deadline) return next;
          last = next;
        }
      } finally {
        await page.setViewportSize(VIEWPORT);
      }
    },
  };
  return session;
};

const WARM_UP_TIMEOUT_MS = 180_000;
{
  const warm = await openSession();
  await warm.openPage(`${BASE}/org`, { waitUntil: "domcontentloaded", timeout: WARM_UP_TIMEOUT_MS }).catch(() => {});
  await warm.page
    .waitForFunction(() => document.body.innerText.trim().length > 0, null, { timeout: WARM_UP_TIMEOUT_MS })
    .catch(() => {});
  await warm.waitUntilSettled();
  await warm.close();
}

const signInUrl = (email) => `${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`;

// The World's screen is its own chunk, and only a signed-in visit asks for
// it, so Metro first built it (13-17 s on CI) inside leader's /world and the
// screen's 15 s clock. Whether that fit depended on how much bundle allowance
// was left: about one CI sweep in ten failed there. When the sweep includes
// the World, build it now, with no clock running, in a context of its own
// that's closed after, so the signed-out pass still starts signed out. A
// failure here only leaves the World as it was.
const warmWorld = async (email) => {
  const warm = await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 } });
  const warmPage = await warm.newPage();
  try {
    const chunk = worldChunk(readFileSync(new URL("../src/app/world.tsx", import.meta.url), "utf8"));
    const built = warmPage.waitForResponse((response) => chunk.test(new URL(response.url()).pathname), {
      timeout: WARM_UP_TIMEOUT_MS,
    });
    built.catch(() => {});
    await warmPage.goto(signInUrl(email), { waitUntil: "domcontentloaded", timeout: WARM_UP_TIMEOUT_MS });
    await warmPage.waitForFunction(sessionIn, null, { timeout: WARM_UP_TIMEOUT_MS });
    await warmPage.goto(`${BASE}/world`, { waitUntil: "domcontentloaded", timeout: WARM_UP_TIMEOUT_MS });
    await (await built).finished();
    return true;
  } catch {
    return false;
  } finally {
    await warm.close();
  }
};
const opensWorld = ({ route }) => route === "/world" || route.startsWith("/world?");
const sweepsWorld = !BUILT && passes.some(({ role: [, email], routes: picked }) => email && picked.some(opensWorld));
const warmEmail = sweepsWorld ? roles.find(([, email]) => email)?.[1] : null;
if (warmEmail && !(await warmWorld(warmEmail))) {
  console.log("World warm-up failed; leader's /world may count the World's build");
}

const openScreen = screenOpener();

/** Opens one role's screens in `session`, signing it in first. */
const sweepPass = async (session, { role: [role, email], routes: passRoutes }) => {
  const { page } = session;
  const results = [];
  await session.openPage(`${BASE}/e2e-auth?signout=1`, { waitUntil: "domcontentloaded" });
  await session.settle(2500);
  if (email) {
    await session.openPage(signInUrl(email), { waitUntil: "domcontentloaded" });
    await session.waitUntilSettled();
    if (!(await session.hasSession())) {
      return [{ role, route: "(sign-in)", bad: true, errors: ["e2e sign-in did not take"], consoleErrors: [], text: "" }];
    }
  }
  for (const { template, route } of passRoutes) {
    const errors = [];
    const consoleErrors = [];
    const onError = (error) => errors.push(String(error).slice(0, 300));
    const onConsole = (message) => {
      if (message.type() === "error") consoleErrors.push(message.text().slice(0, 300));
    };
    page.on("pageerror", onError);
    page.on("console", onConsole);
    const clock = stopwatch();
    let tries = 1;
    let firstTry = null;
    let spent = null;
    try {
      const opened = await openScreen({
        open: async () => {
          await session.openPage(BASE + route, { waitUntil: "domcontentloaded" });
          clock.lap("load");
        },
        settled: () => session.waitUntilSettled({ world: email !== null && opensWorld({ route }) }),
      });
      tries = opened.tries;
      firstTry = opened.firstTry;
      spent = opened.spent;
      if (!opened.settled) errors.push(`not ready after ${READY_MS / 1000}s${tries > 1 ? ", opened twice" : ""}: ${opened.why}`);
    } catch (error) {
      errors.push(`navigation: ${String(error).slice(0, 200)}`);
    }
    const text = await page
      .evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 300))
      .catch(() => "");
    const expectedMissing = EXPECTED_MISSING.has(route);
    const lostSession = email !== null && (SIGNED_OUT.test(text) || !(await session.hasSession()));
    if (lostSession) errors.push("landed signed out");
    if (email === null && (await session.hasSession())) errors.push("signed in on the signed-out pass");
    clock.lap("settle");
    await session.screenshot(`${role}-${routeSlug(template)}`).catch(() => {});
    clock.lap("screenshot");
    let tapTargets = { failing: [], allowed: [] };
    if (!expectedMissing && !lostSession) {
      try {
        tapTargets = judgeTargets(await session.auditTapTargets(), template, tapAllowList);
      } catch (error) {
        errors.push(`tap-target audit: ${String(error).slice(0, 200)}`);
      }
    }
    clock.lap("tapAudit");
    // After the screenshot, so an error during the frame wait still counts.
    const unexpectedConsole = expectedMissing
      ? []
      : consoleErrors.filter((message) => !HARMLESS_CONSOLE.some((pattern) => pattern.test(message)));
    const bad =
      (BROKEN.test(text) && !expectedMissing) ||
      errors.length > 0 ||
      unexpectedConsole.length > 0 ||
      tapTargets.failing.length > 0;
    page.off("pageerror", onError);
    page.off("console", onConsole);
    results.push({ role, route, template, landed: page.url().replace(BASE, ""), bad, errors, consoleErrors, unexpectedConsole, tapTargets, text, tries, firstTry, spent, ms: clock.laps });
  }
  return results;
};

/** Opens `list`'s passes one after another in one session. */
const sweepPasses = async (list) => {
  if (list.length === 0) return { results: [], moving: [] };
  const session = await openSession();
  try {
    const results = [];
    for (const pass of list) results.push(...(await sweepPass(session, pass)));
    return { results, moving: session.frames.moving };
  } finally {
    await session.close();
  }
};

// The signed-out pass runs side by side with the signed-in ones, in a browser
// context of its own: about half of a sweep's time is screens waiting to hold
// still, so a second page costs the runner little. Signed out, the app shows
// nothing that depends on who else is on (presence, the World), so a screen
// looks the same whether or not a signed-in page is open beside it. The
// signed-in passes stay one after another: they see each other (presence, who
// is in the World). SWEEP_ONE_AT_A_TIME=1 runs every pass in turn, as before.
const signedOut = passes.filter(({ role: [, email] }) => !email);
const signedIn = passes.filter(({ role: [, email] }) => email);
// --roles-together opens those side by side too: for screens nothing is
// compared with, where who else is on may show.
const lanes =
  process.env.SWEEP_ONE_AT_A_TIME === "1"
    ? [[...signedOut, ...signedIn]]
    : process.argv.includes("--roles-together")
      ? passes.map((pass) => [pass])
      : process.argv.includes("--even-lanes")
        ? evenLanes(passes)
        : [signedOut, signedIn];
const runs = await Promise.all(lanes.map(sweepPasses));
const firstLook = runs.flatMap((run) => run.results);
const results = process.argv.includes("--second-look")
  ? await secondLook(firstLook, {
      passes,
      open: (list) => sweepPasses(list).then((run) => run.results),
      keep: ({ role, template }) => {
        const shot = `${OUT}/${role}-${routeSlug(template)}`;
        if (existsSync(`${shot}.png`)) renameSync(`${shot}.png`, `${shot}-first-look.png`);
      },
    })
  : firstLook;
const frames = { moving: runs.flatMap((run) => run.moving) };

await browser.close();

writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
const broken = results.filter((r) => r.bad);
for (const r of results) {
  const small = r.tapTargets?.failing ?? [];
  const flags = [
    r.bad ? "BROKEN" : "ok",
    r.consoleErrors.length ? `${r.consoleErrors.length} console error(s)` : "",
    small.length ? `${small.length} tap target(s) under ${MIN_TARGET}×${MIN_TARGET}` : "",
  ]
    .filter(Boolean)
    .join(", ");
  console.log(`${r.role.padEnd(7)} ${r.route.padEnd(52)} ${flags}`);
  for (const e of r.errors) console.log(`        page error: ${e}`);
  for (const target of small) console.log(`        small tap target: ${describeTarget(target)}`);
  for (const e of r.consoleErrors.slice(0, 2)) console.log(`        console: ${e}`);
}
const moving = frames.moving.length > 0 ? `, still moving: ${frames.moving.join(", ")}` : "";
const smallCount = results.reduce((sum, r) => sum + (r.tapTargets?.failing.length ?? 0), 0);
const smallNote =
  smallCount > 0
    ? `, ${smallCount} tap target(s) under ${MIN_TARGET}×${MIN_TARGET} (fix them, or list them with a reason in scripts/verify/tap-targets-allow.json)`
    : "";
const timed = results.filter((r) => r.ms);
if (timed.length > 0) {
  const parts = Object.keys(timed[0].ms).map((name) => {
    const total = timed.reduce((sum, r) => sum + (r.ms[name] ?? 0), 0);
    return `${name} ${(total / timed.length / 1000).toFixed(1)}s`;
  });
  console.log(`\nTime a screen, on average: ${parts.join(", ")}.`);
}
const slow = results.filter((r) => !r.bad && r.tries > 1).map((r) => `${r.role} ${r.route} (first ${r.firstTry})`);
const slowNote = slow.length > 0 ? `, settled only when opened again: ${slow.join(", ")}` : "";
const flaky = flakyScreens(results);
for (const r of flaky) console.log(`::warning title=Flaky screen::${brokenLine({ ...r, ...r.firstLook })}, and was fine on a second look`);
if (process.env.GITHUB_STEP_SUMMARY && broken.length + flaky.length > 0) {
  const listed = (title, lines) => (lines.length > 0 ? [`### ${title}`, "", ...lines.map((line) => `- ${line}`), ""] : []);
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `${[...listed("Broken screens", broken.map(brokenLine)), ...listed("Flaky screens: broken, then fine on a second look", flaky.map((r) => brokenLine({ ...r, ...r.firstLook })))].join("\n")}\n`
  );
}
console.log(`\n${results.length} screens, ${broken.length} broken${flaky.length > 0 ? `, ${flaky.length} flaky (fine on a second look)` : ""}${smallNote}${moving}${slowNote}.`);
if (broken.length > 0) process.exit(1);

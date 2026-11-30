#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "./lib/pinnedBrowser.mjs";
import { frameJudge } from "./lib/stableFrames.mjs";
import { parseShard, shardScreens } from "./lib/sweepShards.mjs";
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
const READY_TIMEOUT_MS = 15_000;
const STABLE_FOR_MS = 1_000;

const sessionIn = () =>
  Object.keys(window.localStorage).some(
    (key) => key.startsWith("__convexAuthJWT_") && (window.localStorage.getItem(key) ?? "").length > 20
  );
const hasSession = () => page.evaluate(sessionIn);

const bundling = new Map();
const BUNDLE_WAIT_MS = 60_000;
// Metro builds each chunk the first time a page asks for it. Signed out never
// loads the World's screen, so it's first built in the first signed-in pass
// (13s on CI). One budget for the whole run was spent by the signed-out pass,
// and that build then counted against the World's 15s. Each pass gets its own.
const BUNDLE_BUDGET_MS = 120_000;
let bundleBudgetMs = BUNDLE_BUDGET_MS;
const isBundle = (request) => new URL(request.url()).pathname.endsWith(".bundle");
const watchBundles = (page) => {
  page.on("request", (request) => isBundle(request) && bundling.set(request, Date.now()));
  page.on("requestfinished", (request) => bundling.delete(request));
  page.on("requestfailed", (request) => bundling.delete(request));
};
const openPage = (url, options) => {
  bundling.clear();
  return page.goto(url, options);
};

const waitUntilSettled = async () => {
  let started = Date.now();
  let last = "";
  let stableSince = Date.now();
  while (Date.now() - started < READY_TIMEOUT_MS) {
    for (const [request, since] of bundling) if (Date.now() - since > BUNDLE_WAIT_MS) bundling.delete(request);
    if (bundling.size > 0 && bundleBudgetMs > 0) {
      await page.waitForTimeout(200);
      bundleBudgetMs -= 200;
      started = Date.now();
      stableSince = Date.now();
      continue;
    }
    const text = await page
      .evaluate(() => document.body.innerText.replace(/\s+/g, " "))
      .catch(() => "");
    const loading = await page
      .evaluate(() => Boolean(document.querySelector('[aria-busy="true"], [role="progressbar"]')))
      .catch(() => false);
    if (text !== last || loading || text.trim().length === 0) {
      last = text;
      stableSince = Date.now();
    } else if (Date.now() - stableSince >= STABLE_FOR_MS) {
      return true;
    }
    await page.waitForTimeout(200);
  }
  return false;
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const VIEWPORT = { width: 430, height: 900 };
const context = await browser.newContext({ ...PINNED, viewport: VIEWPORT });
const page = await context.newPage();
watchBundles(page);
const results = [];

const settle = (ms) => page.waitForTimeout(ms);

// The text can be still while something still moves (a spinner, a sliding
// tab), so the screenshot waits for two identical frames as well.
const FRAME_GAP_MS = 150;
const frames = frameJudge();
const screenshot = async (name) => {
  for (;;) {
    const frame = await page.screenshot();
    if (frames.judge(name, frame).settled) return writeFileSync(`${OUT}/${name}.png`, frame);
    await page.waitForTimeout(FRAME_GAP_MS);
  }
};

// Every tap target on the screen under 44×44, measured at phone size
// (scripts/lib/tapTargets.mjs). The layout reflows after the resize, so it
// takes the first of two readings in a row that agree.
const TAP_AUDIT_MS = 3_000;
const auditTapTargets = async () => {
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
};

const WARM_UP_TIMEOUT_MS = 180_000;
await openPage(`${BASE}/org`, { waitUntil: "domcontentloaded", timeout: WARM_UP_TIMEOUT_MS }).catch(() => {});
await page
  .waitForFunction(() => document.body.innerText.trim().length > 0, null, { timeout: WARM_UP_TIMEOUT_MS })
  .catch(() => {});
await waitUntilSettled();

const signInUrl = (email) => `${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`;

// The World's screen is its own chunk, and only a signed-in visit asks for
// it, so Metro first built it (13-17 s on CI) inside leader's /world and the
// screen's 15 s clock. Whether that fit depended on how much bundle allowance
// was left: about one CI sweep in ten failed there. When the sweep includes
// the World, build it now, with no clock running, in a context of its own
// that's closed after, so the signed-out pass still starts signed out. A
// failure here only leaves the World as it was.
const WORLD_CHUNK = /\/WorldScreen\.bundle$/;
const warmWorld = async (email) => {
  const warm = await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 } });
  const warmPage = await warm.newPage();
  const built = warmPage.waitForResponse((response) => WORLD_CHUNK.test(new URL(response.url()).pathname), {
    timeout: WARM_UP_TIMEOUT_MS,
  });
  built.catch(() => {});
  try {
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
const sweepsWorld = passes.some(({ role: [, email], routes: picked }) => email && picked.some(opensWorld));
const warmEmail = sweepsWorld ? roles.find(([, email]) => email)?.[1] : null;
if (warmEmail && !(await warmWorld(warmEmail))) {
  console.log("World warm-up failed; leader's /world may count the World's build");
}

for (const { role: [role, email], routes: passRoutes } of passes) {
  bundleBudgetMs = BUNDLE_BUDGET_MS;
  await openPage(`${BASE}/e2e-auth?signout=1`, { waitUntil: "domcontentloaded" });
  await settle(2500);
  if (email) {
    await openPage(signInUrl(email), { waitUntil: "domcontentloaded" });
    await waitUntilSettled();
    if (!(await hasSession())) {
      results.push({ role, route: "(sign-in)", bad: true, errors: ["e2e sign-in did not take"], consoleErrors: [], text: "" });
      continue;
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
    try {
      await openPage(BASE + route, { waitUntil: "domcontentloaded" });
      if (!(await waitUntilSettled())) errors.push(`still changing after ${READY_TIMEOUT_MS / 1000}s`);
    } catch (error) {
      errors.push(`navigation: ${String(error).slice(0, 200)}`);
    }
    const text = await page
      .evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 300))
      .catch(() => "");
    const expectedMissing = EXPECTED_MISSING.has(route);
    const lostSession = email !== null && (SIGNED_OUT.test(text) || !(await hasSession()));
    if (lostSession) errors.push("landed signed out");
    if (email === null && (await hasSession())) errors.push("signed in on the signed-out pass");
    await screenshot(`${role}-${routeSlug(template)}`).catch(() => {});
    let tapTargets = { failing: [], allowed: [] };
    if (!expectedMissing && !lostSession) {
      try {
        tapTargets = judgeTargets(await auditTapTargets(), template, tapAllowList);
      } catch (error) {
        errors.push(`tap-target audit: ${String(error).slice(0, 200)}`);
      }
    }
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
    results.push({ role, route, template, landed: page.url().replace(BASE, ""), bad, errors, consoleErrors, tapTargets, text });
  }
}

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
console.log(`\n${results.length} screens, ${broken.length} broken${smallNote}${moving}.`);
if (broken.length > 0) process.exit(1);

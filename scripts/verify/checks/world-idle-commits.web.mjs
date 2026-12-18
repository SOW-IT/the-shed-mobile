#!/usr/bin/env node
// The World stays still in React while nothing changes. It measures the
// admin's page on the page's own clock, in five scenes:
//   alone     the Garden with nobody else there, nobody touching it;
//   crowd     three more people standing about in the Garden;
//   map       the World map open over the Garden, with those three walking
//             about behind it;
//   walking   those three walking about (only with --scenes);
//   mahjong   the admin seated at a Café table, playing with three bots
//             (only with --scenes).
// For each: React commits a second (counted through React's devtools hook),
// frames a second (requestAnimationFrame), long tasks, script time a second
// and the JS heap (allocated a second, and growth after a forced GC).
//
// It fails when the World commits more than IDLE_COMMITS_PER_S times a
// second in the alone, crowd or map scenes: people standing about breathe and
// sway on the UI thread, so React only renders when something changes, and
// the map covers the whole stage, so the Garden stands still under it and on
// web isn't drawn (it was 41 commits a second with six walking, #996). The map
// scene also sets off a walk of the admin's own as the map opens, and fails
// unless the Garden is hidden and the admin held where they were while it's
// open, and drawn and moved on once it closes. The other scenes are measured
// and printed, not judged (people walking still render).
//
// `--seconds <n>` measures each scene for longer (10 s by default),
// `--scenes alone,crowd` picks scenes, and `--profile` saves a CPU profile of
// the walking scene. Run through verify, they're the environment variables
// WORLD_IDLE_SECONDS, WORLD_IDLE_SCENES and WORLD_IDLE_PROFILE=1.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-world-idle-commits";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const SECONDS = Number(arg("seconds") ?? process.env.WORLD_IDLE_SECONDS ?? 10);
// Walking and mahjong are measured only when asked for: they aren't judged, a game left at Table 1 by an
// earlier run changes what sitting there opens, and the run has to fit verify's 5 minutes.
const SCENES = (arg("scenes") ?? process.env.WORLD_IDLE_SCENES ?? "alone,crowd,map").split(",");
const TIMEOUT_MS = 60_000;
const FIRST_LOAD_MS = 180_000;
/** The most React commits a second an idle World may make. */
const IDLE_COMMITS_PER_S = 2;
const VIEWPORT = { width: 430, height: 900 };

// Installed before the app loads: React finds a devtools hook and reports
// every commit to it. Nothing else of devtools is there.
const COUNT_COMMITS = () => {
  window.__commits = 0;
  window.__frames = 0;
  window.__longTasks = [];
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    isDisabled: false,
    supportsFiber: true,
    renderers: new Map(),
    inject(renderer) {
      const id = this.renderers.size + 1;
      this.renderers.set(id, renderer);
      return id;
    },
    onCommitFiberRoot() {
      window.__commits++;
    },
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    onScheduleFiberRoot() {},
    checkDCE() {},
  };
  const frame = () => {
    window.__frames++;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__longTasks.push(entry.duration);
    }).observe({ type: "longtask" });
  } catch {
    // No long-task timing in this browser: none are counted.
  }
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const results = [];

const person = async (email, name) => {
  const context = await browser.newContext({ ...PINNED, viewport: VIEWPORT });
  await context.addInitScript(COUNT_COMMITS);
  const page = await context.newPage();
  // Getting in can wait on Metro building the World's bundle (verify's warm-up opens only the landing page, and a
  // run here starts Metro with an empty cache), so it gets longer than the rest.
  page.setDefaultTimeout(FIRST_LOAD_MS);
  try {
    const who = await signIn(page, context, email, name);
    page.setDefaultTimeout(TIMEOUT_MS);
    return who;
  } catch (error) {
    await page.screenshot({ path: `${OUT}/world-idle-signin-${name}.png` }).catch(() => {});
    throw new Error(`${name} didn't get into the World (${failureLine(error)}, at ${page.url()})`);
  }
};
const signIn = async (page, context, email, name) => {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.waitForFunction(() => document.querySelector('[data-testid="world-title"], [data-testid="mahjong-table"], [data-testid="mahjong-lobby"]'));
  const who = { page, name, context };
  await standUp(who);
  await page.getByTestId("world-title").waitFor();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  return who;
};

const id = ({ page }, testId) => page.getByTestId(testId).first();
const shown = (who, testId) => id(who, testId).isVisible().catch(() => false);
const appears = (who, testId, timeout = 30_000) => id(who, testId).waitFor({ timeout }).then(() => true, () => false);
const LEAVE_BUTTONS = ["mahjong-give-up-confirm", "mahjong-leave", "mahjong-result-leave", "mahjong-lobby-leave"];
const standUp = async (who) => {
  for (let presses = 0; presses < 8; presses++) {
    let button = null;
    for (const candidate of LEAVE_BUTTONS) if (!button && (await shown(who, candidate))) button = candidate;
    if (!button) return;
    await id(who, button).click({ timeout: 5_000 }).catch(() => {});
    await id(who, button).waitFor({ state: "detached", timeout: 3_000 }).catch(() => {});
  }
};
const title = ({ page }) => page.getByTestId("world-title").textContent();
const titled = ({ page }, pattern) =>
  page.waitForFunction((source) => new RegExp(source).test(document.querySelector('[data-testid="world-title"]')?.textContent ?? ""), pattern.source, { timeout: 30_000 }).then(
    () => true,
    () => false
  );
const menu = async ({ page }, entry) => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  const item = page.getByTestId(`world-menu-${entry}`);
  if ((await item.count()) > 0) {
    await item.click();
    return true;
  }
  await page.getByTestId("world-menu-close").click();
  return false;
};
const clickMiddle = async ({ page }, locator) => {
  const box = await locator.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
const toGarden = async (who) => {
  if (/Garden/.test((await title(who)) ?? "")) return true;
  await menu(who, "garden");
  return titled(who, /Garden/);
};
/**
 * To the Café through its pad. Back from the Café (an earlier run of this
 * check) you stand on that pad, and a tap on the pad you're on goes nowhere,
 * so it steps off first, then taps the pad again if a tap didn't take.
 */
const toCafe = async (who) => {
  if (/Café/.test((await title(who)) ?? "")) return true;
  if (!(await toGarden(who))) return false;
  await toPathStone(who);
  await quiet(who);
  const pad = who.page.getByRole("button", { name: "Go to The Café", exact: true });
  await pad.first().waitFor({ state: "attached" });
  for (let tries = 0; tries < 2; tries++) {
    await clickMiddle(who, pad.first());
    if (await titled(who, /Café/)) return true;
  }
  return false;
};

/** Walks to a spot in the middle of the Garden, on dry land and away from its pads. */
const SPOTS = [
  [0.55, 0.57],
  [0.62, 0.66],
  [0.42, 0.72],
  [0.38, 0.84],
  [0.55, 0.8],
];
/** A path stone near the bottom, on dry land: nobody's walked there, so the tap walks rather than opening someone. */
const toPathStone = ({ page }) => page.mouse.click(VIEWPORT.width * 0.5, VIEWPORT.height * 0.88);
const walkTo = async ({ page }, n) => {
  const [fx, fy] = SPOTS[n % SPOTS.length];
  await page.mouse.click(VIEWPORT.width * fx, VIEWPORT.height * fy);
};
/** Grass up the Garden's left, away from everything: from the path stone it's a walk of a few seconds. */
const FAR_SPOT = [0.27, 0.42];
/** The others walk from spot to spot until `going.walking` goes false. */
const stroll = async (going) => {
  for (let step = 1; going.walking; step++) {
    for (const [n, who] of others.entries()) await walkTo(who, n + step).catch(() => {});
    await hold(1_500);
  }
};
/** Whether the stage is drawn, and where the admin is on it (laid out even while hidden). */
const stageNow = ({ page }) =>
  page.evaluate(() => {
    const stage = document.querySelector('[data-testid="world-stage"]');
    const me = document.querySelector('[data-testid="world-me"]')?.getBoundingClientRect();
    return { visibility: stage ? getComputedStyle(stage).visibility : null, me: me ? `${Math.round(me.x)},${Math.round(me.y)}` : null };
  });

/** Measures `who`'s page for `seconds` while `during` runs. */
const measure = async (who, scene, seconds, during = async () => {}) => {
  const cdp = await who.context.newCDPSession(who.page);
  await cdp.send("Performance.enable");
  await cdp.send("HeapProfiler.enable");
  await cdp.send("HeapProfiler.collectGarbage");
  const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const start = await metrics();
  const counters = () => who.page.evaluate(() => ({ commits: window.__commits, frames: window.__frames, longTasks: [...window.__longTasks] }));
  const before = await counters();
  // The window runs from the counters read here to the counters read at its end, and its length is measured the same.
  const started = Date.now();
  // The heap, every 250 ms: what it grows by between samples is what was
  // allocated (a garbage collection only ever takes it down).
  let allocated = 0;
  let last = start.JSHeapUsedSize;
  let sampling = true;
  const sampler = (async () => {
    while (sampling) {
      await hold(250);
      const now = (await metrics()).JSHeapUsedSize;
      if (now > last) allocated += now - last;
      last = now;
    }
  })();
  const busy = during();
  await hold(seconds * 1000);
  sampling = false;
  await sampler;
  await busy;
  const after = await counters();
  const end = await metrics();
  const elapsed = (Date.now() - started) / 1000;
  await cdp.send("HeapProfiler.collectGarbage");
  const settled = await metrics();
  await cdp.detach();
  const longTasks = after.longTasks.slice(before.longTasks.length);
  const result = {
    scene,
    seconds: Math.round(elapsed * 10) / 10,
    commitsPerS: round((after.commits - before.commits) / elapsed),
    fps: round((after.frames - before.frames) / elapsed),
    longTasks: longTasks.length,
    longestTaskMs: Math.round(Math.max(0, ...longTasks)),
    scriptMsPerS: round(((end.ScriptDuration - start.ScriptDuration) * 1000) / elapsed),
    taskMsPerS: round(((end.TaskDuration - start.TaskDuration) * 1000) / elapsed),
    allocatedMBPerS: round(allocated / 1e6 / elapsed),
    heapGrowthMBPerMin: round(((settled.JSHeapUsedSize - start.JSHeapUsedSize) / 1e6) * (60 / elapsed)),
  };
  results.push(result);
  console.log(`${scene}: ${JSON.stringify(result)}`);
  return result;
};
/** `--profile`: a CPU profile of the walking scene, for chrome://inspect or a script. */
const PROFILE = process.argv.includes("--profile") || process.env.WORLD_IDLE_PROFILE === "1";
let profiler = null;
const startProfile = async (who) => {
  profiler = await who.context.newCDPSession(who.page);
  await profiler.send("Profiler.enable");
  await profiler.send("Profiler.setSamplingInterval", { interval: 200 });
  await profiler.send("Profiler.start");
};
const stopProfile = async (_who, scene) => {
  const { profile } = await profiler.send("Profiler.stop");
  writeFileSync(`${OUT}/world-${scene}.cpuprofile`, JSON.stringify(profile));
  await profiler.detach();
};
/**
 * A measuring window, or the gap between one walk and the next while
 * measuring: time is what's being measured here, not a stand-in for waiting
 * on something to show.
 */
const hold = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/**
 * Waits for everyone to come to a stop: React hasn't committed for a second
 * (or 15 seconds pass; a World that never stops is what the alone and crowd
 * scenes then report).
 */
const quiet = ({ page }) =>
  page
    .waitForFunction(
      () => {
        const at = performance.now();
        if (window.__quietCommits !== window.__commits) {
          window.__quietCommits = window.__commits;
          window.__quietSince = at;
        }
        return at - window.__quietSince > 1_000;
      },
      null,
      { timeout: 15_000, polling: 100 }
    )
    .catch(() => {});
const round = (n) => Math.round(n * 10) / 10;

const others = [];
let admin = null;
try {
  admin = await person(seed.people.admin, "admin");
  if (!(await toGarden(admin))) throw new Error("the admin didn't reach the Garden");
  // Wherever an earlier run left the admin (in the pond, paddling, would be moving), they stand on dry land.
  await toPathStone(admin);
  await quiet(admin);

  if (SCENES.includes("alone")) {
    const alone = await measure(admin, "alone", SECONDS);
    await admin.page.screenshot({ path: `${OUT}/world-idle-alone.png` });
    if (alone.commitsPerS > IDLE_COMMITS_PER_S) failures.push(`alone in the Garden, the World commits ${alone.commitsPerS} times a second (at most ${IDLE_COMMITS_PER_S})`);
  }

  if (SCENES.some((s) => s === "crowd" || s === "walking" || s === "map")) {
    // The three come in at once: one after another takes most of verify's 5 minutes.
    const arrivals = await Promise.allSettled(
      ["staff", "leader", "finance"].map(async (name) => {
        const who = await person(seed.people[name], name);
        if (!(await toGarden(who))) throw new Error(`${name} didn't reach the Garden`);
        return who;
      })
    );
    for (const arrival of arrivals) if (arrival.status === "fulfilled") others.push(arrival.value);
    const missing = arrivals.find((arrival) => arrival.status === "rejected");
    if (missing) throw missing.reason;
    // Each stands somewhere in view, then everyone's still.
    for (const [n, who] of others.entries()) await walkTo(who, n);
    await quiet(admin);
  }

  if (SCENES.includes("crowd")) {
    const crowd = await measure(admin, "crowd", SECONDS);
    await admin.page.screenshot({ path: `${OUT}/world-idle-crowd.png` });
    if (crowd.commitsPerS > IDLE_COMMITS_PER_S) failures.push(`with three people standing about, the World commits ${crowd.commitsPerS} times a second (at most ${IDLE_COMMITS_PER_S})`);
  }

  if (SCENES.includes("map")) {
    // Off up the Garden, and the map opens on the way.
    await admin.page.mouse.click(VIEWPORT.width * FAR_SPOT[0], VIEWPORT.height * FAR_SPOT[1]);
    await hold(300);
    await admin.page.getByTestId("world-map-open").click();
    await admin.page.getByTestId("world-map").waitFor();
    const opened = await stageNow(admin);
    const going = { walking: true };
    const map = await measure(admin, "map", SECONDS, async () => {
      const strolling = stroll(going);
      await hold(SECONDS * 1000);
      going.walking = false;
      await strolling;
    });
    const held = await stageNow(admin);
    await admin.page.screenshot({ path: `${OUT}/world-idle-map.png` });
    if (map.commitsPerS > IDLE_COMMITS_PER_S) failures.push(`with the World map open and three people walking behind it, the World commits ${map.commitsPerS} times a second (at most ${IDLE_COMMITS_PER_S})`);
    if (opened.visibility !== "hidden" || held.visibility !== "hidden") failures.push(`under the World map the Garden is still drawn (visibility ${opened.visibility}, then ${held.visibility})`);
    if (opened.me === null || opened.me !== held.me) failures.push(`under the World map the Garden moved on: you went from ${opened.me} to ${held.me}`);
    await admin.page.getByTestId("world-map-close").click();
    await admin.page.getByTestId("world-map").waitFor({ state: "detached" });
    // Closed, the Garden is drawn again and the walk goes on from now: you're no longer where the map found you.
    const movedOn = await admin.page
      .waitForFunction(
        (was) => {
          const stage = document.querySelector('[data-testid="world-stage"]');
          const me = document.querySelector('[data-testid="world-me"]')?.getBoundingClientRect();
          return stage && getComputedStyle(stage).visibility === "visible" && me && `${Math.round(me.x)},${Math.round(me.y)}` !== was;
        },
        held.me,
        { timeout: 5_000 }
      )
      .then(
        () => true,
        () => false
      );
    const closed = await stageNow(admin);
    if (!movedOn) failures.push(`with the World map closed the Garden didn't come back to life (visibility ${closed.visibility}; you're at ${closed.me}, where the map found you at ${held.me})`);
    await toPathStone(admin);
    await quiet(admin);
  }

  if (SCENES.includes("walking")) {
    const going = { walking: true };
    if (PROFILE) await startProfile(admin);
    await measure(admin, "walking", SECONDS, async () => {
      const strolling = stroll(going);
      await hold(SECONDS * 1000);
      going.walking = false;
      await strolling;
    });
    if (PROFILE) await stopProfile(admin, "walking");
    await admin.page.screenshot({ path: `${OUT}/world-walking.png` });
  }
  for (const who of others) await who.context.close();
  others.length = 0;

  if (SCENES.includes("mahjong")) {
    if (!(await toCafe(admin))) throw new Error("the admin didn't reach the Café");
    const stool = admin.page.getByRole("button", { name: "Mahjong Table 1, East seat", exact: true }).first();
    await stool.waitFor({ state: "attached" });
    await clickMiddle(admin, stool);
    if (!(await appears(admin, "mahjong-lobby"))) throw new Error("sitting at Table 1 didn't open its lobby");
    for (const seat of [1, 2, 3]) if (await shown(admin, `mahjong-add-bot-${seat}`)) await id(admin, `mahjong-add-bot-${seat}`).click();
    await admin.page.waitForFunction(() => !document.querySelector('[data-testid="mahjong-not-ready"]'), null, { timeout: 15_000 }).catch(() => {});
    await id(admin, "mahjong-start").click();
    if (!(await appears(admin, "mahjong-table"))) throw new Error("the mahjong table didn't open");
    // Past the dice and the deal: the hand is dealt.
    await admin.page.waitForFunction(() => document.querySelectorAll('[data-testid="mahjong-hand"] [data-testid^="mahjong-tile-"]').length >= 13, null, { timeout: 30_000 });
    await measure(admin, "mahjong", SECONDS);
    await admin.page.screenshot({ path: `${OUT}/world-mahjong.png` });
    await standUp(admin);
  }
  // Back to the Garden: the checks after this one start from wherever you were left.
  await toGarden(admin).catch(() => {});
} catch (error) {
  failures.push(failureLine(error));
  await admin?.page.screenshot({ path: `${OUT}/world-idle-failed.png` }).catch(() => {});
} finally {
  for (const who of others) await who.context.close().catch(() => {});
  await browser.close();
}

writeFileSync(`${OUT}/world-idle-commits.json`, `${JSON.stringify(results, null, 2)}\n`);
for (const failure of failures) console.log(`✘ ${failure}`);
const line = (r) => `${r.scene} ${r.commitsPerS} commits/s, ${r.fps} fps`;
console.log(
  failures.length === 0
    ? `World idle commits: at most ${IDLE_COMMITS_PER_S} React commits a second while nobody moves (${results.map(line).join("; ")}).`
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

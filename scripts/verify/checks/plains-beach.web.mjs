#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { BEACH_PEOPLE, person } from "../../lib/sweepSeedData.mjs";
import { panInto } from "../../lib/plainsBossCheck.mjs";
import { arrowKeys, GATE_CLEAR, headFor, pathTo } from "../../lib/plainsWalk.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-beach";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const STEP_TIMEOUT_MS = 8_000;
// The gate walk (walkOntoPortal), on the room's clock. A step at walking speed covers about 0.3; a gate takes you
// within 0.8 of it (PORTAL_REACH in shared/plains.ts), so ON_GATE is well inside. Its timer shows on the room's next
// tick once you stand there, so TIMER_SHOWS_MS without one means a push put the Warrior there.
const WALK_MS = 40_000;
const STEP_MS = 150;
const SHORT_STEP_MS = 60;
const ON_GATE = 0.5;
const LAST_LEG = 0.5;
const TIMER_SHOWS_MS = 1_000;
const STUCK_MOVE = 0.03;
const SMALL_PHONE = { width: 667, height: 375 };
const ROOMY = { width: 900, height: 700 };

mkdirSync(OUT, { recursive: true });
// A fresh Warrior each run, at full HP (as plains-flyers does): the HP Forest 1's bumps take stays lost, and one Warrior
// was felled on the ninth of ten runs.
const RUNS = `${OUT}/.plains-beach-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= BEACH_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: the seed has ${BEACH_PEOPLE.length} Beach Warriors, one a run, and each has had its run now. Seed again for more runs.`);
  process.exit(1);
}
const email = person(BEACH_PEOPLE[run]).email;
console.log(`run ${run + 1}: signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const centreOf = (page, testId) =>
  page.evaluate((id) => {
    const box = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
    return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
  }, testId);

/** Keeps, from each frame the field draws (a dev build's `plainsTrace`), the room's clock, where the Warrior and the monsters stand and the map's ground. */
const traceFrames = () => {
  window.seen = { now: 0, me: null, monsters: [], ground: null };
  window.plainsTrace = (frame, ground) => {
    window.seen.now = frame.now;
    window.seen.me = { x: frame.me.x, z: frame.me.z, dead: frame.me.dead };
    window.seen.monsters = frame.monsters.map((m) => ({ x: m.x, z: m.z }));
    window.seen.ground = ground;
  };
};

const seen = (page) => page.evaluate(() => window.seen);
const roomTime = (page, at) => page.waitForFunction((at) => window.seen.now >= at, at, { timeout: STEP_TIMEOUT_MS });
const timerShows = async (page) => (await page.getByTestId("plains-portal-timer").count()) > 0;

const stepWith = async (page, keys, ms) => {
  for (const key of keys) await page.keyboard.down(key);
  try {
    await roomTime(page, (await seen(page)).now + ms);
  } finally {
    for (const key of keys) await page.keyboard.up(key);
  }
};

/** Which way ArrowUp walks on this camera: a short step tells. */
const upIsMinusZ = async (page) => {
  const before = (await seen(page)).me.z;
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction((z) => Math.abs(window.seen.me.z - z) > 0.2, before, { timeout: STEP_TIMEOUT_MS });
  await page.keyboard.up("ArrowUp");
  return (await seen(page)).me.z < before;
};

/**
 * Walks the Warrior onto this map's gate to `to` and stands there until it is taken through, judged on the room's own
 * spots (the frame trace). `onTimer` runs the first time the gate's timer shows.
 *
 * The room starts a gate's wait only for a fighter that moved onto it itself: one a monster's push left there waits
 * for ever until it moves (standOnPortal in shared/plains.ts; Daniel, 12 Dec 2026). Before, this walk steered by the
 * minimap, stopped once on the gate and waited 8 s for the timer, so a pig that bumped the Warrior onto the pad, or
 * onto it again after pushing it off, failed the check (#947's run 49242031540, #948). Now, standing on the pad with
 * no timer, it steps off and walks back on; pushed off, it walks back; and it walks round trees and walls to the gate
 * with scripts/lib/plainsWalk.mjs.
 */
const walkOntoPortal = async (page, to, onTimer = async () => {}) => {
  await page.waitForFunction(() => window.seen.me !== null && window.seen.ground !== null);
  const minusZ = await upIsMinusZ(page);
  const deadline = (await seen(page)).now + WALK_MS;
  let timed = false;
  const log = [];
  for (;;) {
    const { now, me, ground } = await seen(page);
    const gate = ground.gates.find((g) => g.to === to);
    // Taken through: this map has no gate to `to` (the map it leads to has a gate back, not one to itself).
    if (!gate) return true;
    if (now > deadline || me.dead) {
      console.log(`walk to the gate to ${to} ${me.dead ? "ended: the Warrior was felled" : "ran out"}: ${log.slice(-12).join("; ") || "nothing held it up"}`);
      return false;
    }
    const off = Math.hypot(me.x - gate.x, me.z - gate.z);
    if (await timerShows(page)) {
      if (!timed) await onTimer();
      timed = true;
      await roomTime(page, now + STEP_MS);
      continue;
    }
    if (off < ON_GATE) {
      // On the pad and still: the wait starts on the room's next tick unless a push put the Warrior here.
      await page.getByTestId("plains-portal-timer").waitFor({ timeout: TIMER_SHOWS_MS }).catch(() => {});
      if (await timerShows(page)) continue;
      log.push(`no timer at ${off.toFixed(2)} from the gate: stepped off`);
      await stepWith(page, arrowKeys(me.x - gate.x, me.z - gate.z, minusZ), STEP_MS);
      continue;
    }
    if (off > GATE_CLEAR + LAST_LEG) {
      const way = pathTo(ground, me, gate, { near: GATE_CLEAR + LAST_LEG });
      if (!way) {
        log.push(`no way from (${me.x.toFixed(1)}, ${me.z.toFixed(1)})`);
        await roomTime(page, now + STEP_MS);
        continue;
      }
      const head = headFor(ground, way);
      await stepWith(page, arrowKeys(head.x - me.x, head.z - me.z, minusZ), STEP_MS);
    } else {
      // The last leg, straight in, in short steps so the Warrior doesn't overshoot the pad.
      await stepWith(page, arrowKeys(gate.x - me.x, gate.z - me.z, minusZ), off < 1 ? SHORT_STEP_MS : STEP_MS);
    }
    const after = (await seen(page)).me;
    if (Math.hypot(after.x - me.x, after.z - me.z) < STUCK_MOVE) log.push(`held at (${me.x.toFixed(2)}, ${me.z.toFixed(2)}), ${off.toFixed(2)} from the gate`);
  }
};

/**
 * Waits for a monster on screen, walking up to the nearest while there is none. A map holds few for one person (#1060),
 * so from the way in they can all be off screen for over a minute: standing there failed about 1 run in 12.
 */
const meetMonster = async (page) => {
  const drawn = page.getByTestId("plains-monster").or(page.getByTestId("plains-monster-locked"));
  await page.waitForFunction(() => window.seen.me !== null && window.seen.monsters.length > 0);
  if ((await drawn.count()) > 0) return;
  const minusZ = await upIsMinusZ(page);
  // By the wall clock: the field's own stops if the room does.
  const deadline = Date.now() + TIMEOUT_MS;
  while ((await drawn.count()) === 0) {
    if (Date.now() > deadline) throw new Error("no monster came on screen, walking up to the nearest");
    const { me, monsters, ground } = await seen(page);
    const away = (m) => Math.hypot(m.x - me.x, m.z - me.z);
    const nearest = [...monsters].sort((a, b) => away(a) - away(b))[0];
    const way = nearest && pathTo(ground, me, nearest, { near: 1 });
    const head = way && headFor(ground, way);
    await stepWith(page, head ? arrowKeys(head.x - me.x, head.z - me.z, minusZ) : [], STEP_MS);
  }
};

const toGarden = async (page) => {
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
    await page.goto(`${BASE}/world`);
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }
};

const arriveIn = async (page, title) => {
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  // The World's veil fades in over the new map (FADE_IN_MS in src/world/trip.ts): a shot taken under it is all but black.
  await page.waitForFunction(() => {
    const veil = document.querySelector('[data-testid="world-veil"]');
    return !veil || Number(getComputedStyle(veil).opacity) === 0;
  });
};

const teleportFromGarden = async (page, map, title) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await panInto(page, `world-map-spot-${map}`);
  await page.getByTestId(`world-map-spot-${map}`).click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("world-me").waitFor({ state: "detached" });
  await arriveIn(page, title);
};

const insideWindow = (page) =>
  page.evaluate(({ width, height }) => {
    const box = document.querySelector('[data-testid="world-map-window"]')?.getBoundingClientRect();
    return !!box && box.top >= 0 && box.left >= 0 && box.bottom <= height && box.right <= width;
  }, SMALL_PHONE);

try {
  const context = await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await toGarden(page);

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await expect(page, "the World map's window fits a 667x375 phone held sideways", insideWindow(page));
  await panInto(page, "world-map-spot-beach2");
  await expect(page, 'the World map shows "The Beach" region', page.getByTestId("world-map-board").getByText("The Beach", { exact: true }).isVisible());
  await expect(page, "The Beach 1 and 2 are open to a Lv. 15 player", (await page.getByTestId("world-map-locked-beach1").count()) + (await page.getByTestId("world-map-locked-beach2").count()) === 0);
  await expect(page, "The Beach 1 reads Lv. 13-14", page.getByTestId("world-map-spot-beach1").getByText("Lv. 13-14", { exact: true }).isVisible());
  await expect(page, "The Beach 2 reads Lv. 15-16", page.getByTestId("world-map-spot-beach2").getByText("Lv. 15-16", { exact: true }).isVisible());
  await page.screenshot({ path: `${OUT}/plains-beach-world-map-667.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await page.setViewportSize(ROOMY);
  await teleportFromGarden(page, "plains3", "The Plains 3");
  await page.getByTestId("plains-minimap-portal-forest1").waitFor({ state: "attached" });
  await expect(page, "The Plains 3 has no gate to The Beach 1", (await page.getByTestId("plains-minimap-portal-beach1").count()) === 0);
  await toGarden(page);
  await teleportFromGarden(page, "forest1", "The Forest 1");
  await page.getByTestId("plains-minimap-portal-beach1").waitFor({ state: "attached" });
  await page.screenshot({ path: `${OUT}/plains-beach-forest1-gate.png` });
  await expect(page, "walked onto The Forest 1's branch gate to The Beach 1", walkOntoPortal(page, "beach1", () => page.screenshot({ path: `${OUT}/plains-beach-branch-gate.png` })));
  await arriveIn(page, "The Beach 1");
  await page.getByTestId("plains-minimap-portal-forest1").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap-portal-beach2").waitFor({ state: "attached" });
  await meetMonster(page);
  await page.screenshot({ path: `${OUT}/plains-beach-1.png` });

  await page.getByTestId("plains-minimap").click();
  await page.getByTestId("world-map").waitFor();
  await page.getByTestId("world-map-spot-beach1").getByText("You are here", { exact: true }).waitFor();
  await page.screenshot({ path: `${OUT}/plains-beach-world-map-here.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await expect(page, "walked onto The Beach 1's near gate back to The Forest 1", walkOntoPortal(page, "forest1"));
  await arriveIn(page, "The Forest 1");
  await page.getByTestId("plains-minimap-portal-beach1").waitFor({ state: "attached" });
  const cameOut = await centreOf(page, "plains-minimap-me");
  const branch = await centreOf(page, "plains-minimap-portal-beach1");
  const nearGate = await centreOf(page, "plains-minimap-portal-plains3");
  const gap = (a, b) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity);
  await expect(page, "came back out in The Forest 1 beside its branch gate", gap(cameOut, branch) < gap(cameOut, nearGate));
  await page.screenshot({ path: `${OUT}/plains-beach-back-in-forest1.png` });

  await toGarden(page);
  await teleportFromGarden(page, "beach2", "The Beach 2");
  await page.getByTestId("plains-minimap-portal-beach1").waitFor({ state: "attached" });
  await meetMonster(page);
  await page.screenshot({ path: `${OUT}/plains-beach-2.png` });
  // Back to the Garden, so The Beach 2 is empty again for world-map-counts, which expects nobody there (#828's shard ran it next).
  await toGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-beach-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains beach: the World map shows The Beach on the south coast, The Forest 1's branch gate walks into The Beach 1 and its near gate back beside it, and the World map teleports a Lv. 15 player to The Beach 2." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

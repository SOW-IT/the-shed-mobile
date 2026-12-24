#!/usr/bin/env node
// The Blossom Terraces 1 to 4 (docs/plains/plans/new-area.md, the build, PR 1): a Lv. 43 Warrior the World puts back in
// the area (no gate leads there yet, and it isn't on the World map). It stands in a stream, which carries it downhill
// and lets it walk out, then walks through every gate to the far end: from The Terraces 1 up to 4, or back down when the
// last run on this backend ended at the top.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysToward, plainsGround, traceWalker, walkToGate } from "../../lib/plainsWalkToGate.mjs";
import { person, TERRACES_PERSON } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-terraces";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const ARRIVE_MS = 15_000;
const PHONE = { width: 874, height: 402 };
const UP = ["terraces1", "terraces2", "terraces3", "terraces4"];
const STEP_MS = 100;
const WALK_STEPS = 200;
const DRIFT_MS = 2000;
/** 0.7 units a second for 2 s is 1.4: this much at least, and never as fast as a walk (4.4). */
const DRIFT = { least: 0.7, most: 3 };
/** Standing still on dry ground: no further than this. */
const STILL = 0.1;

mkdirSync(OUT, { recursive: true });
const email = person(TERRACES_PERSON).email;
console.log(`signed in as ${email}`);
const { PLAINS, wayRound } = await plainsGround();

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};
const me = (page) => page.evaluate(() => window.walkMe);

/** Walks round the map's walls until `there(me)`, then lets go of the keys. */
const walkUntil = async (page, map, to, there) => {
  for (let step = 0; step < WALK_STEPS; step++) {
    const at = await me(page);
    if (there(at)) return true;
    const keys = keysToward(at, wayRound(PLAINS[map].layout, at, to));
    for (const key of keys) await page.keyboard.down(key);
    await page.waitForTimeout(STEP_MS);
    for (const key of keys) await page.keyboard.up(key);
  }
  return false;
};
/** How far the fighter moves on its own, with no key held. */
const drift = async (page) => {
  const from = await me(page);
  await page.waitForTimeout(DRIFT_MS);
  const to = await me(page);
  return { x: to.x - from.x, z: to.z - from.z };
};
const arriveIn = async (page, map) => {
  const seen = await page.getByTestId("plains-minimap").getByText(PLAINS[map].title, { exact: true }).waitFor({ timeout: ARRIVE_MS }).then(() => true, () => false);
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.walkMe !== null);
  return seen;
};
const intoTheStream = async (page, map) => {
  const [stream] = PLAINS[map].streams;
  const middle = (stream.minX + stream.maxX) / 2;
  const at = await me(page);
  // Level with the walker, but far enough from the bottom edge to be carried.
  const to = { x: middle, z: Math.min(at.z, stream.maxZ - DRIFT.most) };
  const dry = await drift(page);
  await expect(page, `on dry ground in ${PLAINS[map].title} you stand still (moved ${Math.hypot(dry.x, dry.z).toFixed(2)})`, Math.hypot(dry.x, dry.z) <= STILL);
  await expect(page, `walked into the stream in ${PLAINS[map].title}`, walkUntil(page, map, to, (p) => Math.abs(p.x - middle) < 0.6 && p.z <= to.z + 0.4));
  const carried = await drift(page);
  await page.screenshot({ path: `${OUT}/plains-terraces-stream.png` });
  await expect(page, `the stream carried you downhill (${carried.z.toFixed(2)} in ${DRIFT_MS / 1000} s)`, carried.z >= DRIFT.least && carried.z <= DRIFT.most && Math.abs(carried.x) <= STILL * 3);
  const uphill = await me(page);
  await expect(page, "you can walk up the stream against it", walkUntil(page, map, { x: middle, z: uphill.z - 1.5 }, (p) => p.z <= uphill.z - 1));
  await expect(page, "you can step out of the stream", walkUntil(page, map, { x: stream.minX - 1.5, z: uphill.z }, (p) => p.x < stream.minX - 0.5));
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: PHONE, deviceScaleFactor: 2 });
  await context.addInitScript(traceWalker);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("plains-minimap").getByText(/^The Terraces [1-4]$/).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.walkMe !== null);
  const title = await page.getByTestId("plains-minimap").getByText(/^The Terraces [1-4]$/).innerText();
  const first = UP.findIndex((map) => PLAINS[map].title === title);
  const way = first === UP.length - 1 ? [...UP].reverse() : UP.slice(first);
  for (const [n, map] of way.entries()) {
    if (map === "terraces1") await intoTheStream(page, map);
    await page.screenshot({ path: `${OUT}/plains-${map}.png` });
    const next = way[n + 1];
    if (!next) break;
    if (!(await walkToGate(page, map, next, "plains-portal-timer"))) {
      await expect(page, `walked to ${PLAINS[map].title}'s gate to ${PLAINS[next].title}`, false);
      break;
    }
    const arrived = await arriveIn(page, next);
    await expect(page, `the gate led to ${PLAINS[next].title}`, arrived);
    if (!arrived) break;
  }
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-terraces-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains terraces: all four maps walked gate to gate; the stream carries you downhill, and you can walk up it and out of it." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

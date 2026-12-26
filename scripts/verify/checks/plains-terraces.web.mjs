#!/usr/bin/env node
// The Blossom Terraces 1 to 4 (docs/plains/plans/new-area.md, the build): a Lv. 43 Warrior the World puts back in
// the area. It stands in a stream, which carries it downhill and lets it walk out, and walks through every gate: in from
// The Outpost, up to The Terraces 4 and out to The Mountains 2, back down when the last run on this backend ended there,
// or down first and then up when it stopped part way.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysToward, plainsGround, traceWalker, walkToGate, wayThroughAll } from "../../lib/plainsWalkToGate.mjs";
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
const UP = ["outpost", "terraces1", "terraces2", "terraces3", "terraces4", "mountains2"];
const WALK_STEPS = 200;
/** One step of a walk is this far; held against something for BLOCKED_MS, the next step picks its way again. */
const STEP = 0.3;
const BLOCKED_MS = 1000;
/** Not moved sideways for this long, the fighter has stopped. */
const STILL_MS = 500;
/** On the way to a gate the Warrior drinks one of the seed's Grand elixirs under this much of their 588 HP. */
const DRINK_BELOW_HP = 400;
/** Walking into the stream, it may stop past the far bank: then it turns back, this many times at most. */
const WADES = 5;
/** How far the stream must carry someone holding no key: at 0.7 units a second, 1.5 s, and in no less than half that. */
const DRIFT = { far: 1, sideways: 0.3, leastMs: 750, roomBelow: 3 };

mkdirSync(OUT, { recursive: true });
const email = person(TERRACES_PERSON).email;
console.log(`signed in as ${email}`);
const { PLAINS, wayRound } = await plainsGround();
const ON_THE_WAY = new RegExp(`^(${UP.map((map) => PLAINS[map].title).join("|")})$`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};
/** Waits until the map's ground has loaded and is drawn. */
const waitForPicture = (page, id) =>
  page.waitForFunction((key) => {
    const nodes = [...document.querySelectorAll(`[data-testid="${key}"]`)];
    return nodes.length > 0 && nodes.every((node) => {
      const img = node.querySelector("img");
      if (!img?.complete || !img.naturalWidth) return false;
      return [...node.children].some((layer) => {
        const box = layer.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && layer.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(layer).backgroundImage !== "none";
      });
    });
  }, id);
const me = (page) => page.evaluate(() => window.walkMe);

/** Walks round the map's walls until `there(me)`, then lets go of the keys. */
const walkUntil = async (page, map, to, there) => {
  for (let step = 0; step < WALK_STEPS; step++) {
    const at = await me(page);
    if (there(at)) return true;
    const keys = keysToward(at, wayRound(PLAINS[map].layout, at, to));
    for (const key of keys) await page.keyboard.down(key);
    await page.waitForFunction(({ from, step }) => window.walkMe && Math.hypot(window.walkMe.x - from.x, window.walkMe.z - from.z) >= step, { from: at, step: STEP }, { timeout: BLOCKED_MS }).catch(() => {});
    for (const key of keys) await page.keyboard.up(key);
  }
  return false;
};
/** With no key held, waits until the fighter has stopped going sideways: on a slow machine a walk ends well after its keys are let go. */
const settled = async (page) => {
  await page.evaluate(() => { window.stoodAt = null; });
  await page.waitForFunction((ms) => {
    const now = performance.now();
    const { x } = window.walkMe;
    if (!window.stoodAt || Math.abs(window.stoodAt.x - x) > 0.01) window.stoodAt = { x, since: now };
    return now - window.stoodAt.since >= ms;
  }, STILL_MS);
  return me(page);
};
/** With no key held, waits until the stream has carried the fighter DRIFT.far downhill, and says how long that took. */
const carriedDown = async (page) => {
  const from = await me(page);
  const start = Date.now();
  const moved = await page.waitForFunction(({ z, far }) => window.walkMe && window.walkMe.z >= z + far, { z: from.z, far: DRIFT.far }, { timeout: ARRIVE_MS }).then(() => true, () => false);
  const to = await me(page);
  return { moved, ms: Date.now() - start, sideways: Math.abs(to.x - from.x) };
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
  const to = { x: middle, z: Math.min(at.z, stream.maxZ - DRIFT.roomBelow) };
  const wade = async () => {
    for (let go = 0; go < WADES; go++) {
      if (!(await walkUntil(page, map, to, (p) => Math.abs(p.x - middle) < 0.6 && p.z <= to.z + 0.4))) return false;
      const { x } = await settled(page);
      if (x > stream.minX && x < stream.maxX) return true;
    }
    return false;
  };
  let carried;
  for (let go = 0; go < WADES; go++) {
    await expect(page, `walked into the stream in ${PLAINS[map].title}`, wade());
    carried = await carriedDown(page);
    const { x } = await me(page);
    if (carried.moved || (x > stream.minX && x < stream.maxX)) break;
  }
  await page.screenshot({ path: `${OUT}/plains-terraces-stream.png` });
  await expect(page, `the stream carried you straight downhill, slower than a walk (${JSON.stringify(carried)})`, carried.moved && carried.ms >= DRIFT.leastMs && carried.sideways <= DRIFT.sideways);
  const uphill = await me(page);
  await expect(page, "you can walk up the stream against it", walkUntil(page, map, { x: middle, z: uphill.z - 1.5 }, (p) => p.z <= uphill.z - 1));
  await expect(page, "you can step out of the stream", walkUntil(page, map, { x: stream.minX - 1.5, z: uphill.z }, (p) => p.x < stream.minX - 0.5));
};
const onTheWorldMap = async (page) => {
  await page.getByTestId("plains-minimap").click();
  await page.getByTestId("world-map").waitFor();
  for (const map of UP) await expect(page, `the World map has ${PLAINS[map].title}`, (await page.getByTestId(`world-map-spot-${map}`).count()) === 1);
  await page.screenshot({ path: `${OUT}/plains-terraces-world-map.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: PHONE, deviceScaleFactor: 2 });
  await context.addInitScript(traceWalker);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("plains-minimap").getByText(ON_THE_WAY).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.walkMe !== null);
  const title = await page.getByTestId("plains-minimap").getByText(ON_THE_WAY).innerText();
  const way = wayThroughAll(UP, UP.findIndex((map) => PLAINS[map].title === title));
  for (const [n, map] of way.entries()) {
    if (n === way.indexOf("terraces1")) await intoTheStream(page, map);
    await waitForPicture(page, "plains-field-art");
    await page.screenshot({ path: `${OUT}/plains-${map}.png` });
    if (n === way.indexOf("terraces1")) await onTheWorldMap(page);
    const next = way[n + 1];
    if (!next) break;
    if (!(await walkToGate(page, map, next, "plains-portal-timer", { drinkBelow: DRINK_BELOW_HP }))) {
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
console.log(failures.length === 0 ? `Plains terraces: walked gate to gate through ${UP.map((map) => PLAINS[map].title).join(", ")}; the stream carries you downhill, and you can walk up it and out of it.` : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

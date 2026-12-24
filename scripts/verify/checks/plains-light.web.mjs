#!/usr/bin/env node
// The lit maps on the bench's test page (/e2e-plains-dark), each fight held at one moment: The Plains 1 to 3 are drawn
// lit as day, with names and levels dressed as on an unlit map, and The Mountains 3 as dusk, with a plate behind them.
// Spells light the ground on all four, and something drifts behind and in front of the fight.
// A phone that falls behind gives up the near air and then the spells' light, or that light first where nothing drifts.
// The scenes are scripted, so nothing here depends on a room.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-light";
const TIMEOUT_MS = 60_000;
const FIRST_LOAD_MS = 180_000;
/** A moment with a Fireball's light on the ground. */
const HELD_AT = 3700;
/** Slower than the 24 ms a frame that counts as falling behind (BEHIND_GAP_MS in moodLight.ts). */
const SLOW_FRAME_MS = 45;
const NO_PLATE = "rgba(0, 0, 0, 0)";
const MAPS = [
  { map: "plains1", field: "field-plains-1", dusk: false },
  { map: "plains2", field: "field-plains-2", dusk: false },
  { map: "plains3", field: "field-plains-3", dusk: false },
  { map: "mountains3", field: "field-mountains-3", dusk: true },
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};

const look = async ({ map, field, dusk }) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 844, height: 390 }, reducedMotion: "no-preference" });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-plains-dark?unlit=1&scene=bench-spells-${map}&at=${HELD_AT}`, { timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-me").waitFor({ state: "attached", timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-mood-pool").first().waitFor({ state: "attached" });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="plains-world"] img')].every((image) => image.complete && image.naturalWidth > 0));
  await page.screenshot({ path: `${OUT}/${map}.png` });
  const seen = await page.evaluate(() => ({
    field: document.querySelector('[data-testid="plains-field-art"] img').src,
    plates: [...document.querySelectorAll('[data-testid="plains-world"] *')].filter((node) => node.childElementCount === 0 && /^Lv\. \d+$/.test(node.textContent)).map((node) => getComputedStyle(node).backgroundColor),
    air: ["near", "far"].map((layer) => document.querySelectorAll(`[data-testid="plains-air-${layer}"]`).length),
  }));
  expect(`${map} is drawn on its lit ground (${seen.field})`, seen.field.includes(field) && seen.field.includes(".webp"));
  expect(`${map} shows its monsters' levels`, seen.plates.length > 0);
  expect(`${map}'s levels have ${dusk ? "a plate" : "no plate"} behind them (${[...new Set(seen.plates)]})`, seen.plates.every((plate) => (plate !== NO_PLATE) === dusk));
  expect(`${map} has something in its air behind and in front of the fight (${seen.air})`, seen.air.every((layers) => layers === 1));
  await context.close();
};

/**
 * A phone that draws a frame every `SLOW_FRAME_MS`, and what is left of The Plains 1's light at the first moment `gone`
 * is missing. Slowed by its frames alone, so a busy machine changes nothing.
 */
const afterFallingBehind = async (air, gone) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 844, height: 390 }, reducedMotion: "no-preference" });
  await context.addInitScript((every) => {
    window.requestAnimationFrame = (draw) => window.setTimeout(() => draw(performance.now()), every);
    window.cancelAnimationFrame = (id) => window.clearTimeout(id);
  }, SLOW_FRAME_MS);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-plains-dark?unlit=1&watch=1&air=${air}&scene=bench-spells-plains1&at=${HELD_AT}`, { timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-mood-pool").first().waitFor({ state: "attached", timeout: FIRST_LOAD_MS });
  const left = await page.waitForFunction((id) => {
    const count = (testId) => document.querySelectorAll(`[data-testid="${testId}"]`).length;
    return count(id) === 0 && { pools: count("plains-mood-pool"), near: count("plains-air-near"), far: count("plains-air-far") };
  }, gone, { polling: 50 });
  const seen = await left.jsonValue();
  await context.close();
  return seen;
};

try {
  for (const lit of MAPS) await look(lit);
  const airy = await afterFallingBehind("on", "plains-air-near");
  expect(`a slow phone gives up the near air before the spells' light (${JSON.stringify(airy)})`, airy.pools > 0 && airy.far === 1);
  const airless = await afterFallingBehind("off", "plains-mood-pool");
  expect(`where nothing drifts, a slow phone gives up the spells' light (${JSON.stringify(airless)})`, airless.near === 0 && airless.far === 0);
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}

if (failures.length > 0) {
  for (const failure of failures) console.log(`FAIL ${failure}`);
  process.exit(1);
}
console.log("PASS each lit map has its own ground, its air, its spells' light, and names dressed for day or dusk");

#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { MAP_COUNT_TRAVELLER, MAP_COUNT_VIEWER, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-world-map-counts";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const COUNT_MS = 15_000;
const MAP = "plains2";
const EMPTY_MAP = "beach2";

mkdirSync(OUT, { recursive: true });
const viewer = person(MAP_COUNT_VIEWER);
const traveller = person(MAP_COUNT_TRAVELLER);
console.log(`${viewer.email} watches the World map while ${traveller.email} goes to ${MAP}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const signIn = async (email) => {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  return page;
};

const PORTAL_CLEAR = 4;
const MAP_SPAN = 24;

const portalGap = ({ span }) => {
  const me = document.querySelector('[data-testid="plains-minimap-me"]');
  const dot = me?.getBoundingClientRect();
  const board = me?.parentElement?.getBoundingClientRect();
  if (!dot || !board) return null;
  const perUnit = board.width / span;
  let nearest = null;
  for (const node of document.querySelectorAll('[data-testid^="plains-minimap-portal-"]')) {
    const at = node.getBoundingClientRect();
    const dx = (dot.x + dot.width / 2 - (at.x + at.width / 2)) / perUnit;
    const dz = (dot.y + dot.height / 2 - (at.y + at.height / 2)) / perUnit;
    const distance = Math.hypot(dx, dz);
    if (!nearest || distance < nearest.distance) nearest = { dx, dz, distance };
  }
  return nearest;
};

const walkClearOfPortals = async (page) => {
  await page.getByTestId("plains-minimap-me").waitFor({ state: "attached" });
  const gap = await page.evaluate(portalGap, { span: MAP_SPAN });
  if (!gap || gap.distance >= PORTAL_CLEAR) return;
  const keys = Math.abs(gap.dx) >= Math.abs(gap.dz) ? [gap.dx >= 0 ? "ArrowRight" : "ArrowLeft"] : [gap.dz >= 0 ? "ArrowDown" : "ArrowUp"];
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction(({ span, clear }) => (window.__portalGap({ span })?.distance ?? 0) >= clear, { span: MAP_SPAN, clear: PORTAL_CLEAR }).finally(async () => {
    for (const key of keys) await page.keyboard.up(key);
  });
};

const toGarden = async (page) => {
  if ((await page.getByTestId("plains-me").count()) === 0) return;
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};

const openMapInGarden = async (page) => {
  if ((await page.getByTestId("world-map-open").count()) > 0) await page.getByTestId("world-map-open").click();
  else {
    await page.getByTestId("world-title").click();
    await page.getByTestId("world-menu").waitFor();
    await page.getByTestId("world-menu-world-map").click();
  }
  await page.getByTestId("world-map").waitFor();
};

const countOn = (page, map) => page.evaluate((map) => Number(document.querySelector(`[data-testid="world-map-count-${map}"]`)?.textContent?.match(/\d+/)?.[0] ?? 0), map);

const countBecomes = (page, map, want) =>
  page
    .waitForFunction(({ map, want }) => Number(document.querySelector(`[data-testid="world-map-count-${map}"]`)?.textContent?.match(/\d+/)?.[0] ?? 0) === want, { map, want }, { timeout: COUNT_MS })
    .then(
      () => true,
      () => false
    );

try {
  const watching = await signIn(viewer.email);
  await toGarden(watching);
  const going = await signIn(traveller.email);
  await toGarden(going);

  await openMapInGarden(watching);
  const garden = await watching
    .waitForFunction(() => Number(document.querySelector('[data-testid="world-map-count-garden"]')?.textContent?.match(/\d+/)?.[0] ?? 0) >= 2, null, { timeout: COUNT_MS })
    .then(
      () => true,
      () => false
    );
  await expect(watching, "the Garden's badge counts both players standing in it", garden);
  const inGarden = await countOn(watching, "garden");
  await watching.getByTestId("world-map-zoom-in").click();
  await watching.getByTestId("world-map-fit").waitFor();
  await watching.waitForFunction(() => !document.querySelector('[data-testid="world-map-fit"]')?.hasAttribute("disabled"));
  await expect(watching, `zoomed in, the Garden's badge still shows ${inGarden}`, (await countOn(watching, "garden")) === inGarden);
  await watching.screenshot({ path: `${OUT}/world-map-counts-0-zoomed-in.png` });
  await watching.getByTestId("world-map-fit").click();
  await watching.waitForFunction(() => document.querySelector('[data-testid="world-map-fit"]')?.hasAttribute("disabled"));
  await expect(watching, `no badge on ${EMPTY_MAP}, where nobody is`, (await watching.getByTestId(`world-map-count-${EMPTY_MAP}`).count()) === 0);
  const before = await countOn(watching, MAP);
  console.log(`${MAP} shows ${before} before the trip`);
  await watching.screenshot({ path: `${OUT}/world-map-counts-0-before.png` });

  await openMapInGarden(going);
  await going.getByTestId(`world-map-spot-${MAP}`).click();
  await going.getByTestId("teleport-yes").click();
  await going.getByTestId("plains-me").waitFor({ state: "attached" });
  await going.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await going.evaluate(`window.__portalGap = ${portalGap.toString()}`);
  await walkClearOfPortals(going);

  await expect(watching, `${MAP}'s badge goes from ${before} to ${before + 1} when someone arrives`, countBecomes(watching, MAP, before + 1));
  await watching.screenshot({ path: `${OUT}/world-map-counts-1-arrived.png` });

  // Let the HUD finish resizing before measuring the board and the actual chat gap.
  for (const [width, expected] of [[622, 184], [650, 212], [900, 220]]) {
    await going.setViewportSize({ width, height: 430 });
    // The right-anchored buttons move with CSS before React receives the new stage width.
    await going.waitForFunction((boardWidth) => {
      const board = document.querySelector('[data-testid="plains-minimap-board"]');
      return board && Math.abs(board.getBoundingClientRect().width - boardWidth) < 1;
    }, expected);
    const corner = await going.getByTestId("plains-minimap-board").evaluate((element) => {
      const board = element.getBoundingClientRect();
      const chat = document.querySelector('[data-testid="plains-chat"]').getBoundingClientRect();
      const buttons = document.querySelector('[data-testid="plains-chat-open"]').getBoundingClientRect();
      return { x: board.left, y: board.top, width: board.width, clear: board.right <= chat.left && chat.right <= buttons.left };
    });
    await expect(going, `at ${width} px the ${expected} px board meets both edges (got ${corner.width} at ${corner.x}, ${corner.y})`,
      Math.abs(corner.x) < 1 && Math.abs(corner.y) < 1 && Math.abs(corner.width - expected) < 1);
    await expect(going, `at ${width} px chat fits between the minimap and the buttons`, corner.clear);
  }
  await going.screenshot({ path: `${OUT}/world-map-counts-minimap.png` });
  // A tap here missed the old map, which started 8 px in and 14 px down.
  await going.mouse.click(4, 4);
  await going.getByTestId("world-map").waitFor();
  await expect(going, `the map opened from ${MAP}'s minimap counts its own player there`, countBecomes(going, MAP, before + 1));
  await going.screenshot({ path: `${OUT}/world-map-counts-2-from-the-plains.png` });
  await going.getByTestId("world-map-close").click();

  await toGarden(going);
  await expect(watching, `${MAP}'s badge goes back to ${before} when they leave`, countBecomes(watching, MAP, before));
  if (before === 0) await expect(watching, `${MAP} shows no badge once it's empty again`, (await watching.getByTestId(`world-map-count-${MAP}`).count()) === 0);
  await watching.screenshot({ path: `${OUT}/world-map-counts-3-left.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/world-map-counts-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "World map counts: each map shows how many are on it, follows someone arriving and leaving, and shows nothing for an empty map." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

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

// What was wrong with the minimap in 2.17.159 (Daniel, 16 Dec): the panel didn't start at the screen's corner, the
// picture's sky left a pale band at the top of the board and cut the path at the bottom, and the camera's rectangle
// and the dots ran off its edges. Lists each such fault; none is a pass. `turned`: the field is drawn a quarter turn
// clockwise (Sideways.tsx), as on Daniel's phone, so each box is read back into the field's own directions first.
const minimapDrawn = ({ turned, span }) => {
  const across = window.innerWidth;
  const own = (r) => (turned ? { left: r.top, right: r.bottom, top: across - r.right, bottom: across - r.left, width: r.height, height: r.width } : r);
  const rect = (id) => {
    const r = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
    return r && own(r);
  };
  const panel = rect("plains-minimap-panel");
  const board = rect("plains-minimap-board");
  const art = rect("plains-minimap-art");
  if (!panel || !board || !art) return [`missing ${[!panel && "panel", !board && "board", !art && "art"].filter(Boolean).join(", ")}`];
  const faults = [];
  const inside = (what, r) => {
    if (r.width === 0 && r.height === 0) return;
    if (r.left < board.left - 0.5 || r.top < board.top - 0.5 || r.right > board.right + 0.5 || r.bottom > board.bottom + 0.5)
      faults.push(`${what} runs off the board (${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)})`);
  };
  if (Math.abs(panel.left) > 0.5 || Math.abs(panel.top) > 0.5) faults.push(`the panel starts at ${panel.left},${panel.top}, not the corner`);
  if (board.right > panel.right + 0.5 || board.bottom > panel.bottom + 0.5) faults.push("the board runs past its panel");
  if (art.left > board.left + 0.5 || art.right < board.right - 0.5) faults.push("the picture leaves a band at a side of the board");
  if (art.top > board.top + 0.5) faults.push("the picture leaves a band at the top of the board");
  // The sky (about 2.6 units over the fence's strip, 1.6 down the screen) is above the board, not on it: at least half
  // a unit of picture is cut off the top. A picture laid level with the board's top would show it as a pale band again.
  // With MAP_SPAN (24) for The Plains 2's 31.2 units this asks a little more than half a unit; its sky is 2.5 times it.
  const half = board.width / span / 2;
  if (board.top - art.top < half) faults.push(`only ${Math.round(board.top - art.top)} px of the picture is above the board, so its sky shows (half a unit is ${Math.round(half)} px)`);
  if (Math.abs(art.bottom - board.bottom) > 0.5) faults.push(`the picture ends ${Math.round(art.bottom - board.bottom)} px off the board's bottom`);
  // The sky goes above the board, cut off: no more than the picture's own top strip.
  if (board.top - art.top > art.height * 0.2) faults.push(`${Math.round(board.top - art.top)} px of the picture is cut off the top`);
  inside("the camera's rectangle", rect("plains-minimap-sight"));
  for (const dot of document.querySelectorAll('[data-testid^="plains-minimap-portal-"], [data-testid="plains-minimap-me"]')) inside(dot.dataset.testid, own(dot.getBoundingClientRect()));
  return faults;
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
  for (const [width, expected] of [[622, 184], [650, 212], [900, 250]]) {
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
    const drawn = await going.evaluate(minimapDrawn, { turned: false, span: MAP_SPAN });
    await expect(going, `at ${width} px the minimap's drawing fills its board and everything on it stays inside: ${drawn.join("; ")}`, drawn.length === 0);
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

  // Daniel's phone (16 Dec): held sideways with the window still upright, so the field is drawn turned, the game's left
  // edge along the phone's top. A touch screen held upright draws it so on the web too. Same traveller, so the desktop
  // tab closes first (a second tab would replace it in the room), and the check ends with them in the Garden again.
  const signedIn = await going.context().storageState();
  await going.context().close();
  const phone = await (await browser.newContext({ ...PINNED, storageState: signedIn, viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage();
  phone.setDefaultTimeout(TIMEOUT_MS);
  await phone.goto(`${BASE}/world`);
  await phone.getByTestId("world-me").waitFor({ state: "attached" });
  await openMapInGarden(phone);
  await phone.getByTestId(`world-map-spot-${MAP}`).click();
  await phone.getByTestId("teleport-yes").click();
  await phone.getByTestId("plains-me").waitFor({ state: "attached" });
  await phone.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await phone.getByTestId("plains-minimap-board").waitFor();
  const turnedDrawn = await phone.evaluate(minimapDrawn, { turned: true, span: MAP_SPAN });
  // Turned, the panel's corner is the screen's top right.
  const corner = await phone.getByTestId("plains-minimap-panel").evaluate((element) => {
    const panel = element.getBoundingClientRect();
    return { right: window.innerWidth - panel.right, top: panel.top, tall: panel.height > panel.width };
  });
  await expect(phone, `on an upright phone the field is drawn turned, with the minimap's panel in the screen's top right (${JSON.stringify(corner)})`,
    Math.abs(corner.right) < 1 && Math.abs(corner.top) < 1 && corner.tall);
  await expect(phone, `drawn turned, the minimap's drawing fills its board and everything on it stays inside: ${turnedDrawn.join("; ")}`, turnedDrawn.length === 0);
  await phone.screenshot({ path: `${OUT}/world-map-counts-minimap-turned.png` });
  await toGarden(phone);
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

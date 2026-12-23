#!/usr/bin/env node
// What's in play in the painted games always shows, and Reduce Motion is kept:
// - With every game picture held back, Shooter's plane and first enemy, Mystic
//   Man, Hop's ledges, Slicer's tomatoes and Crossing's traffic are plain
//   shapes. Once the pictures come, the shapes go. On a slow connection they
//   were once invisible, and an enemy you can't see still hits you (#1064).
// - Shooter's stars and cloud move during a run, and hold still with Reduce
//   Motion on.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-game-pieces";
const TIMEOUT_MS = 60_000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

/** How many of these pieces are on the page, and how many have a coloured shape over most of them (Mystic Man's cape alone is always there). */
const pieces = (page, selector) => page.evaluate((query) => {
  const found = [...document.querySelectorAll(query)];
  const coloured = (piece, el) => {
    const { width, height } = el.getBoundingClientRect();
    const box = piece.getBoundingClientRect();
    const [, , , alpha = "1"] = getComputedStyle(el).backgroundColor.match(/[\d.]+/g) ?? [];
    return width * height > box.width * box.height * 0.4 && Number(alpha) > 0;
  };
  return { all: found.length, plain: found.filter((el) => [el, ...el.querySelectorAll("*")].some((part) => coloured(el, part))).length };
}, selector);

const GAMES = [
  { game: "shooter", start: "ArrowLeft", selectors: ['[data-testid="shooter-plane"]', '[data-testid="shooter-enemy"]'] },
  { game: "runner", selectors: ['[data-testid="runner-man"]'] },
  { game: "hop", selectors: ['[data-testid="hop-platform-normal"]'] },
  { game: "slicer", query: "?hang=1", start: " ", selectors: ['[data-testid="slicer-piece-tomato"]'] },
  { game: "crossing", selectors: ['[data-testid="crossing-plain"]'] },
];

const heldBack = async ({ game, query = "", start, selectors }) => {
  const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
  page.setDefaultTimeout(TIMEOUT_MS);
  let held = 0;
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  await page.route((url) => /arcade.*\.png/.test(decodeURIComponent(url.href)), async (route) => {
    held++;
    await gate;
    await route.continue().catch(() => {}); // The page may have closed.
  });
  try {
    await page.goto(`${BASE}/games/${game}${query}`);
    await page.getByText(/to start/i).first().waitFor();
    if (start) await page.keyboard.press(start);
    for (const selector of selectors) {
      if (!(await page.locator(selector).first().waitFor({ timeout: 20_000 }).then(() => true, () => false))) {
        failures.push(`${game}: no ${selector} came`);
        continue;
      }
      const { all, plain } = await pieces(page, selector);
      if (plain < all) failures.push(`${game}: ${all - plain} of ${all} ${selector} can't be seen before their pictures load`);
    }
    await page.screenshot({ path: `${OUT}/${game}-held.png` });
    if (held === 0) failures.push(`${game}: no picture was held back, so nothing was tested`);
    release();
    // Mystic Man, the plane and the tomatoes stay; what was plain is a picture now.
    const kept = selectors[0];
    const gone = await page.waitForFunction((query_) => {
      const shapes = [...document.querySelectorAll(query_)].flatMap((el) => [el, ...el.querySelectorAll("*")]);
      return shapes.every((el) => el.getAttribute("data-testid") !== "crossing-plain" && !(el.querySelector(":scope > img") && !/, 0\)$/.test(getComputedStyle(el).backgroundColor)));
    }, kept, { timeout: 15_000 }).then(() => true, () => false);
    if (!gone) failures.push(`${game}: ${kept} is still a plain shape after its picture came`);
    await page.screenshot({ path: `${OUT}/${game}-loaded.png` });
  } finally {
    release();
    await page.close();
  }
};

const skyMoves = async (reducedMotion) => {
  const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 }, reducedMotion });
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/games/shooter`);
  await page.getByText(/to start/i).first().waitFor();
  await page.keyboard.press("ArrowLeft");
  await page.getByText(/to start/i).first().waitFor({ state: "hidden" });
  const layers = ["shooter-stars", "shooter-wisps"];
  for (const layer of layers) await page.getByTestId(layer).waitFor({ state: "attached" });
  const where = () => page.evaluate((ids) => ids.map((id) => getComputedStyle(document.querySelector(`[data-testid="${id}"]`)).transform), layers);
  const from = await where();
  // The run has gone on a while once the first enemy is here.
  await page.getByTestId("shooter-enemy").first().waitFor({ state: "attached" });
  const to = await where();
  await page.close();
  return layers.map((_, i) => from[i] !== to[i]);
};

try {
  for (const game of GAMES) await heldBack(game);
  if ((await skyMoves("no-preference")).some((moved) => !moved)) failures.push("shooter: the stars or the cloud don't move");
  if ((await skyMoves("reduce")).some((moved) => moved)) failures.push("shooter: the sky moves with Reduce Motion on");
} catch (error) {
  failures.push(failureLine(error));
}
await browser.close();
if (failures.length > 0) {
  for (const failure of failures) console.error(`✘ ${failure}`);
  process.exit(1);
}
console.log("game-pieces: every piece shows before its picture does, and Shooter's sky keeps to Reduce Motion");

#!/usr/bin/env node
// What's in play in the painted games always shows, and Reduce Motion is kept:
// - With every game picture held back, Shooter's plane and first enemy, Mystic
//   Man, his hanging vines (all three stems, as far as they can hit him) and
//   Hop's ledges, Slicer's pieces and cut halves (hazards told apart from
//   produce) and Crossing's vehicles, planks and lily pads are plain shapes.
//   Once the pictures come, the shapes go. On a slow connection they were once
//   invisible, and an enemy you can't see still hits you (#1064).
//   Blocked pictures leave the shapes up, as the twin vines show.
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

/**
 * Runs in the page: how many of these pieces there are, and how many have a
 * coloured shape over most of them (Mystic Man's cape alone is always there).
 * With `stems`, that many thin shapes instead, each at least nine tenths as
 * long as the piece. With `gone`, whether none has a shape any more.
 */
const countPlain = ([query, stems, gone]) => {
  const found = [...document.querySelectorAll(query)];
  const plain = found.filter((piece) => {
    const box = piece.getBoundingClientRect();
    const coloured = [piece, ...piece.querySelectorAll("*")].filter((el) => {
      const [, , , alpha = "1"] = getComputedStyle(el).backgroundColor.match(/[\d.]+/g) ?? [];
      const { width, height } = el.getBoundingClientRect();
      return Number(alpha) > 0 && (stems > 0 ? el !== piece && height > box.height * 0.9 : width * height > box.width * box.height * 0.4);
    });
    return coloured.length >= Math.max(1, stems);
  }).length;
  return gone ? found.length > 0 && plain === 0 : { all: found.length, plain };
};

/** Runs in the page: Slicer's plain hazards are blocks and its plain produce is balls, all with an edge. */
const hazardsApart = () => {
  const shapes = (query) => [...document.querySelectorAll(query)].map((piece) => {
    const { borderRadius, borderWidth, width } = getComputedStyle(piece.firstElementChild);
    return { round: parseFloat(borderRadius) >= parseFloat(width) * 0.45, edged: parseFloat(borderWidth) >= 1 };
  });
  const hazards = shapes('[data-testid="slicer-piece-hive"], [data-testid="slicer-piece-gnome"]');
  const produce = shapes('[data-testid^="slicer-piece-"]:not([data-testid$="-hive"]):not([data-testid$="-gnome"])');
  return hazards.length > 1 && produce.length > 1 && hazards.every((s) => !s.round && s.edged) && produce.every((s) => s.round && s.edged);
};

const GAMES = [
  { game: "shooter", start: "ArrowLeft", selectors: ['[data-testid="shooter-plane"]', '[data-testid="shooter-enemy"]'] },
  { game: "runner", selectors: ['[data-testid="runner-man"]'] },
  { game: "hop", selectors: ['[data-testid="hop-platform-normal"]'] },
  { game: "slicer", query: "?preview=late", still: true, test: hazardsApart, selectors: ['[data-testid^="slicer-piece-"]', '[data-testid="slicer-piece-gnome"]', '[data-testid="slicer-half"]'] },
  { game: "slicer", query: "?preview=combo", still: true, selectors: ['[data-testid="slicer-piece-golden"]'] },
  { game: "crossing", query: "?preview=water", still: true, selectors: ['[data-testid="crossing-vehicle"]', '[data-testid="crossing-plank"]', '[data-testid="crossing-lily"]'] },
  { game: "runner", query: "?preview=hang", still: true, stems: 3, selectors: ['[data-testid="obstacle-hang"]'] },
  { game: "runner", query: "?preview=twin", still: true, stems: 3, blocked: true, selectors: ['[data-testid="obstacle-twin"]'] },
];

const heldBack = async ({ game, query = "", start, still = false, stems = 0, blocked = false, test, selectors }) => {
  const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
  page.setDefaultTimeout(TIMEOUT_MS);
  const name = `${game}${query.replace(/\W+/g, "-")}`;
  let held = 0;
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  await page.route((url) => /arcade.*\.png/.test(decodeURIComponent(url.href)), async (route) => {
    held++;
    if (blocked) return route.abort();
    await gate;
    await route.continue().catch(() => {}); // The page may have closed.
  });
  try {
    await page.goto(`${BASE}/games/${game}${query}`);
    if (!still) await page.getByText(/to start/i).first().waitFor();
    if (start) await page.keyboard.press(start);
    if (blocked) await page.waitForLoadState("networkidle").catch(() => {});
    for (const selector of selectors) {
      if (!(await page.locator(selector).first().waitFor({ timeout: 20_000 }).then(() => true, () => false))) {
        failures.push(`${game}: no ${selector} came`);
        continue;
      }
      const { all, plain } = await page.evaluate(countPlain, [selector, stems, false]);
      if (plain < all) failures.push(`${game}: ${all - plain} of ${all} ${selector} can't be seen before their pictures load`);
    }
    if (test && !(await page.evaluate(test))) failures.push(`${game}: ${test.name} fails before the pictures load`);
    await page.screenshot({ path: `${OUT}/${name}-held.png` });
    if (held === 0) failures.push(`${game}: no picture was held back, so nothing was tested`);
    if (blocked) return;
    release();
    // In a run only the first piece is sure to stay; a preview keeps them all.
    for (const kept of still ? selectors : selectors.slice(0, 1)) {
      const gone = await page.waitForFunction(countPlain, [kept, stems, true], { timeout: 15_000 }).then(() => true, () => false);
      if (!gone) failures.push(`${game}: ${kept} is still a plain shape after its picture came`);
    }
    await page.screenshot({ path: `${OUT}/${name}-loaded.png` });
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
  // Three pages at a time.
  for (let i = 0; i < GAMES.length; i += 3) await Promise.all(GAMES.slice(i, i + 3).map(heldBack));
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

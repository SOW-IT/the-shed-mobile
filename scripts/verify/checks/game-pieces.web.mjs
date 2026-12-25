#!/usr/bin/env node
// What's in play in the painted games always shows, and Reduce Motion is kept:
// - With every game picture held back, Shooter's plane, enemies, carrier's
//   mark, pickups and mini bosses, Mystic Man, his hanging vines (all three stems, as far as they can hit him),
//   Hop's platforms, Stack's bales, Slicer's pieces and cut halves (hazards told apart from
//   produce), Crossing's vehicles, planks and lily pads, and Snakes' head,
//   food, golden food, snail, obstacles and garden are plain shapes.
//   Once the pictures come, the shapes go, except Hop's and Stack's: those are
//   the pieces themselves, so they are only photographed again. On a slow
//   connection pieces were once invisible, and an enemy you can't see still
//   hits you (#1064).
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
 * long as the piece. With `layers`, one shape for each picture the piece is
 * made of. With `gone`, whether none has a shape any more.
 */
const countPlain = ([query, stems, layers, gone]) => {
  const found = [...document.querySelectorAll(query)];
  const plain = found.filter((piece) => {
    const box = piece.getBoundingClientRect();
    const coloured = [piece, ...piece.querySelectorAll("*")].filter((el) => {
      const [, , , alpha = "1"] = getComputedStyle(el).backgroundColor.match(/[\d.]+/g) ?? [];
      const { width, height } = el.getBoundingClientRect();
      return Number(alpha) > 0 && (stems > 0 ? el !== piece && height > box.height * 0.9 : width * height > box.width * box.height * 0.4);
    });
    return coloured.length >= Math.max(1, stems, gone ? 1 : layers);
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

/** What's good to eat in Snakes lies on a patch of soil, which has a shape of its own. */
const ON_SOIL = /snakes-(food|golden|snail)"/;

const GAMES = [
  { game: "shooter", start: "ArrowLeft", selectors: ['[data-testid="shooter-plane"]', '[data-testid="shooter-enemy"]'] },
  { game: "shooter", query: "?preview=carrier", still: true, selectors: ['[data-testid="shooter-enemy"]', '[data-testid="shooter-mark"]'] },
  { game: "shooter", query: "?preview=pickup", still: true, selectors: ['[data-testid="shooter-pickup"]'] },
  { game: "shooter", query: "?preview=gunship", still: true, selectors: ['[data-testid="shooter-enemy"]'] },
  { game: "shooter", query: "?preview=tempest", still: true, selectors: ['[data-testid="shooter-enemy"]'] },
  { game: "runner", selectors: ['[data-testid="runner-man"]'] },
  { game: "hop", query: "?preview=climb1k", still: true, own: true, selectors: ['[data-testid^="hop-platform-"]'] },
  { game: "stack", own: true, selectors: ['[data-testid="stack-top"]', '[data-testid="stack-moving"]'] },
  { game: "slicer", query: "?preview=late", still: true, test: hazardsApart, selectors: ['[data-testid^="slicer-piece-"]', '[data-testid="slicer-piece-gnome"]', '[data-testid="slicer-half"]'] },
  { game: "slicer", query: "?preview=combo", still: true, selectors: ['[data-testid="slicer-piece-golden"]'] },
  { game: "crossing", query: "?preview=water", still: true, selectors: ['[data-testid="crossing-vehicle"]', '[data-testid="crossing-plank"]', '[data-testid="crossing-lily"]'] },
  { game: "snakes", query: "?preview=obstacles", still: true, selectors: ['[data-testid="snakes-head"]', '[data-testid="snakes-food"]', '[data-testid^="snakes-obstacle-"]', '[data-testid="snakes-garden"]'] },
  { game: "snakes", query: "?preview=golden", still: true, selectors: ['[data-testid="snakes-golden"]'] },
  { game: "snakes", query: "?preview=snail", still: true, selectors: ['[data-testid="snakes-snail"]'] },
  { game: "snakes", selectors: ['[data-testid="snakes-badge"]'] },
  { game: "runner", query: "?preview=hang", still: true, stems: 3, selectors: ['[data-testid="obstacle-hang"]'] },
  { game: "runner", query: "?preview=twin", still: true, stems: 3, blocked: true, selectors: ['[data-testid="obstacle-twin"]'] },
];

const heldBack = async ({ game, query = "", start, still = false, stems = 0, blocked = false, own = false, test, selectors }) => {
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
      const { all, plain } = await page.evaluate(countPlain, [selector, stems, ON_SOIL.test(selector) ? 2 : 1, false]);
      if (plain < all) failures.push(`${game}: ${all - plain} of ${all} ${selector} can't be seen before their pictures load`);
    }
    if (test && !(await page.evaluate(test))) failures.push(`${game}: ${test.name} fails before the pictures load`);
    await page.screenshot({ path: `${OUT}/${name}-held.png` });
    if (held === 0) failures.push(`${game}: no picture was held back, so nothing was tested`);
    if (blocked) return;
    release();
    // Hop's platforms and Stack's bales are coloured shapes themselves, with only light touches from pictures.
    if (own) {
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.screenshot({ path: `${OUT}/${name}-loaded.png` });
      return;
    }
    // In a run only the first piece is sure to stay; a preview keeps them all.
    for (const kept of still ? selectors : selectors.slice(0, 1)) {
      const gone = await page.waitForFunction(countPlain, [kept, stems, 1, true], { timeout: 15_000 }).then(() => true, () => false);
      if (!gone) failures.push(`${game}: ${kept} is still a plain shape after its picture came`);
    }
    await page.screenshot({ path: `${OUT}/${name}-loaded.png` });
  } finally {
    release();
    await page.close();
  }
};

/**
 * Starting a run in Crossing swaps the garden behind the start card for a new
 * one, and a tree can become a rock in the same place. Only the tree's picture
 * comes here: whatever took a tree's place has to show as a plain shape.
 */
const swappedGarden = async () => {
  const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.route((url) => /arcade.*crossing-(rock|planter)/.test(decodeURIComponent(url.href)), (route) => route.abort());
  await page.goto(`${BASE}/games/crossing`);
  await page.getByText(/to start/i).first().waitFor();
  await page.waitForLoadState("networkidle").catch(() => {});
  const trees = await page.evaluate(() => {
    const found = [...document.querySelectorAll('[data-testid="crossing-prop"]')].filter((prop) => /crossing-tree/.test(decodeURIComponent(prop.innerHTML)));
    for (const prop of found) prop.wasTree = true;
    // The same new garden every time, however many random numbers the app has used by now: in this one two of the trees change.
    Math.random = () => 0.26;
    return found.length;
  });
  await page.keyboard.press("ArrowUp");
  await page.getByText(/to start/i).first().waitFor({ state: "hidden" });
  const { swapped, missing } = await page.evaluate(() => {
    const now = [...document.querySelectorAll('[data-testid="crossing-prop"]')].filter((prop) => prop.wasTree && !/crossing-tree/.test(decodeURIComponent(prop.innerHTML)));
    const shows = (prop) => [...prop.querySelectorAll("*")].some((el) => Number(getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.[3] ?? "1") > 0);
    return { swapped: now.length, missing: now.filter((prop) => !shows(prop)).length };
  });
  await page.screenshot({ path: `${OUT}/crossing-swapped.png` });
  await page.close();
  if (swapped === 0) failures.push(`crossing: none of ${trees} trees became something else, so nothing was tested`);
  if (missing > 0) failures.push(`crossing: ${missing} of ${swapped} things that took a tree's place can't be seen before their pictures load`);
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
  await swappedGarden();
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

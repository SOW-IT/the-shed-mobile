#!/usr/bin/env node
// Crossing, driven on the web: the start card's character picker,
// starting with a key (which is also the first hop), a hop for each arrow
// key, one hop for a tap and one for a swipe however long, the leave dialog
// pausing a run, hopping side to side without getting further until Josh
// Kim's mower noses in at the edge and he rides in, and Go back to the Games list, a run that plays itself (?autoplay=, test
// builds only, never saved), and each still preview (?preview=).
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-crossing";
const TIMEOUT_MS = 60_000;
// Josh comes after 7 s with no new point, and takes under 3 s over it.
const RUN_MS = 60_000;
const COLS = 9;
const PREVIEWS = ["start", "road", "water", "warning", "coming", "far", "caught", "over"];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const consoleErrors = [];

const run = async (label, steps) => {
  const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => consoleErrors.push(`${label}: ${failureLine(error)}`));
  try {
    await steps(page);
  } catch (error) {
    failures.push(`${label}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  } finally {
    await page.close();
  }
};

const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const id = (page, testId) => page.getByTestId(testId).first();
/** The start card once the garden has loaded and a key can start the run. */
const ready = (page) => page.getByText(/press an arrow, to start/).first().waitFor({ timeout: 120_000 });
const score = async (page) => Number((await id(page, "game-score").textContent()).replace(/,/g, ""));
const playerX = async (page) => {
  const box = await id(page, "crossing-player").boundingBox();
  return box ? box.x + box.width / 2 : NaN;
};
/**
 * Waits for something a hop changes, rather than for a fixed time: on a slow
 * machine frames are long and the game's clock runs behind the wall's.
 */
const until = async (page, ok, ms = 8000) => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await ok()) return true;
    await page.waitForTimeout(100);
  }
  return ok();
};
/** A coin's points (crossingTuning.ts, coinPoints). Rows past the start can hold one, so a hop forward scores 1 or 1 + this. */
const COIN_POINTS = 2;
/** A hop forward from `from` points: one row, and the coin on it if there was one. Resolves to the new score, or null. */
const hoppedForward = async (page, from) => {
  let now = null;
  const ok = await until(page, async () => {
    now = await score(page);
    return now === from + 1 || now === from + 1 + COIN_POINTS;
  });
  return ok ? now : null;
};
/** A hop that doesn't change the score or where you are across: long enough for it to land. */
const settle = (page) => page.waitForTimeout(1200);

await run("play", async (page) => {
  await page.goto(`${BASE}/games`);
  await id(page, "games-open-crossing").click();
  await page.waitForURL(/\/games\/crossing/);
  await id(page, "character-picker-crossing").waitFor();
  await id(page, "character-sij").click();
  await ready(page);
  await id(page, "crossing-player").waitFor();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/crossing-start-card.png` });

  const board = await id(page, "crossing-board").boundingBox();
  const square = board.width / COLS;
  const oneSquare = (from, to, way) => Math.abs((to - from) * way - square) < square * 0.2;
  /** You've come to rest a square from `from`, that way. */
  const hoppedOne = (from, way) => until(page, async () => oneSquare(from, await playerX(page), way));

  // A key starts the run and is its first hop. The picker keeps the arrow
  // keys while it has focus (they step through the characters), so focus leaves it first.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("ArrowUp");
  await expect(page, "a key starts the run", id(page, "character-picker-crossing").waitFor({ state: "hidden", timeout: 5000 }).then(() => true, () => false));
  const first = await hoppedForward(page, 0);
  await expect(page, "the key that starts the run is its first hop", first !== null);

  // One touch, one hop: a tap is a hop forward, a point. (The two rows
  // after the start are grass: sideways and back there are safe.)
  const area = await id(page, "game-play-area").boundingBox();
  const y = area.y + area.height * 0.6;
  const x = area.x + area.width * 0.3;
  await page.mouse.click(x, y);
  // Before #672 this wanted exactly 2, and a coin on row 2 (about 1 run in 5) made it 4: the wait
  // ran past the 7 seconds without progress that end a run, and every step after failed.
  const tapped = await hoppedForward(page, first ?? 1);
  await expect(page, `a tap hops forward one row, a point or a coin's more (${first} → ${tapped})`, tapped !== null);
  await settle(page);
  await expect(page, `a tap is one hop, not two (score ${await score(page)})`, (await score(page)) === tapped);
  const middle = await playerX(page);
  await page.keyboard.press("ArrowDown");
  await settle(page);
  await expect(page, "hopping back keeps the furthest row as the score", (await score(page)) === tapped);
  await page.keyboard.press("ArrowLeft");
  await expect(page, "ArrowLeft hops one square left", hoppedOne(middle, -1));
  await settle(page);
  const left = await playerX(page);
  await page.screenshot({ path: `${OUT}/crossing-hopped-left.png` });

  // A long swipe right is one square, not two.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 70, y, { steps: 4 });
  await page.mouse.move(x + 160, y, { steps: 4 });
  await page.mouse.up();
  await expect(page, "a swipe right hops a square right", hoppedOne(left, 1));
  await settle(page);
  const swiped = await playerX(page);
  await expect(page, `a long swipe right is one hop, not two (${left} → ${swiped})`, oneSquare(left, swiped, 1));

  // The back button pauses and asks.
  await page.getByRole("button", { name: "Back to the games" }).click();
  await expect(page, "leaving a run asks first", page.getByText("Leave this game?").first().waitFor({ timeout: 10_000 }).then(() => true, () => false));
  await page.getByText("Continue", { exact: true }).first().click();

  // Hopping side to side gets you nowhere: the warning, Josh's mower at the
  // edge, then Josh, then the card. (Left and right of the middle square are
  // clear on these first rows.)
  await id(page, "crossing-dawdling").waitFor({ timeout: RUN_MS });
  await id(page, "crossing-josh-coming").waitFor({ timeout: 5000 });
  await page.screenshot({ path: `${OUT}/crossing-keep-moving.png` });
  const joshSays = () => id(page, "crossing-josh-says").isVisible();
  for (let i = 0; i < 12 && !(await joshSays()); i++) {
    await page.keyboard.press(i % 2 ? "ArrowRight" : "ArrowLeft");
    await until(page, joshSays, 250);
  }
  await id(page, "crossing-josh-says").waitFor({ timeout: RUN_MS });
  await page.screenshot({ path: `${OUT}/crossing-josh.png` });
  await id(page, "game-over").waitFor({ timeout: RUN_MS });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/crossing-game-over.png` });
  const detail = await id(page, "game-over-detail").textContent();
  await expect(page, `the game-over card says Josh moved you on for getting no further (${detail})`, /any further.*Josh K\. rode over on his mower/.test(detail ?? ""));
  // Nothing after the tap went forward, so the furthest row is 2: the score is that and the coins
  // picked up on the way (the hops sideways can land on one), and the card agrees with the header.
  const final = Number(await id(page, "game-final-score").textContent());
  const shown = await score(page);
  await expect(
    page,
    `the final score is the furthest row, and its coins (${final}, ${shown} in the header, ${tapped} after the tap)`,
    final === shown && final >= (tapped ?? 2) && (final - 2) % COIN_POINTS === 0
  );
  await id(page, "game-over-back").getByRole("button", { name: "Go back" }).click();
  await expect(page, "Go back comes back to the Games list", id(page, "games-open-crossing").waitFor({ timeout: 20_000 }).then(() => true, () => false));
});

await run("autoplay", async (page) => {
  await page.goto(`${BASE}/games/crossing?autoplay=40`);
  await id(page, "game-play-area").waitFor();
  await ready(page);
  await page.keyboard.press("ArrowUp");
  await until(page, async () => (await score(page)) >= 12, 60_000);
  await page.screenshot({ path: `${OUT}/crossing-autoplay-running.png` });
  await id(page, "game-over").waitFor({ timeout: 120_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/crossing-autoplay-over.png` });
  const final = Number((await id(page, "game-final-score").textContent()).replace(/,/g, ""));
  await expect(page, `the self-playing run crossed paths, water and the train's lane to its score (${final})`, final >= 40);
  await expect(page, "a self-playing run isn't saved", page.getByText("Practice run. Not saved.").first().isVisible());
});

await run("previews", async (page) => {
  for (const preview of PREVIEWS) {
    await page.goto(`${BASE}/games/crossing?preview=${preview}`);
    await id(page, "crossing-board").waitFor({ timeout: 120_000 });
    await id(page, "crossing-player").waitFor();
    if (preview === "warning") await expect(page, "the fast lane's warning is flashing", id(page, "crossing-warning").waitFor({ timeout: 5000 }).then(() => true, () => false));
    if (preview === "coming") await expect(page, "Josh's mower is at the edge, with the warning", id(page, "crossing-josh-coming").waitFor({ timeout: 5000 }).then(() => id(page, "crossing-dawdling").isVisible(), () => false));
    if (preview === "caught") await expect(page, "Josh is telling you off", id(page, "crossing-josh-says").waitFor({ timeout: 5000 }).then(() => true, () => false));
    if (preview === "over") await expect(page, "the game-over preview shows the card", id(page, "game-over").waitFor({ timeout: 5000 }).then(() => true, () => false));
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/crossing-preview-${preview}.png` });
  }
});

await browser.close();
for (const error of consoleErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Crossing: the start card, a hop for each key, one hop for a tap and for a long swipe, the leave dialog, Josh's mower at the edge and Josh ending a run that hopped side to side, Go back, a self-playing run, and every preview."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

#!/usr/bin/env node
// Snakes, driven on the web: the start card's character picker, a key
// starting the run, the snake moving on by itself a square at a time, an
// arrow key and a swipe each turning it once (a long swipe is still one
// turn), two quick keys both taken in order, a key back into its neck
// doing nothing, the leave dialog pausing a run, the hedge ending it with
// the game-over card and Go back, a practice run that steers itself
// (?autoplay=, test builds only, never saved), the lawn filling the screen
// beside the field, and each still preview (?preview=).
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-snakes";
const TIMEOUT_MS = 60_000;
/** The board is drawn 390 wide; a square is 27 of that. */
const SQUARE_OF_BOARD = 27 / 390;
const PREVIEWS = ["start", "mid", "long", "obstacles", "golden", "over", "beads"];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const pageErrors = [];

const run = async (label, viewport, steps) => {
  const page = await browser.newPage({ ...PINNED, viewport });
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => pageErrors.push(`${label}: ${failureLine(error)}`));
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
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** The start card once the garden has loaded and a key can start the run. */
const ready = (page) => page.getByText(/press an arrow, to start/).first().waitFor({ timeout: 120_000 });
const score = async (page) => Number((await id(page, "game-score").textContent()).replace(/,/g, ""));
const head = async (page) => {
  const box = await id(page, "snakes-head").boundingBox();
  return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : { x: NaN, y: NaN };
};
/**
 * Waits for something the snake's moving changes, rather than for a fixed
 * time: on a slow machine frames are long and the game's clock runs behind.
 */
const until = async (ok, ms = 8000) => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await ok()) return true;
    await pause(50);
  }
  return ok();
};

/** True once the head is where it was a moment ago, twice running: the slide under way has finished. */
const stillHead = (page) => {
  let last = null;
  let same = 0;
  return until(async () => {
    const now = await head(page);
    same = last && Math.abs(now.x - last.x) < 0.5 && Math.abs(now.y - last.y) < 0.5 ? same + 1 : 0;
    last = now;
    return same >= 2;
  }, 5000);
};

await run("play", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games`);
  await id(page, "games-open-snakes").click();
  await page.waitForURL(/\/games\/snakes/);
  await id(page, "character-picker-snakes").waitFor();
  await id(page, "character-sij").click();
  await ready(page);
  await id(page, "snakes-head").waitFor();
  await page.screenshot({ path: `${OUT}/snakes-start-card.png` });
  await id(page, "character-original").click();

  const board = await id(page, "snakes-board").boundingBox();
  const square = board.width * SQUARE_OF_BOARD;
  // The lawn fills the screen beside the field: no blank bands.
  const scenery = await id(page, "game-scenery").boundingBox();
  await expect(page, `the lawn reaches both sides of the screen (${scenery?.x}, ${scenery?.width})`, scenery && scenery.x <= 0.5 && scenery.x + scenery.width >= 389.5);

  // A key starts the run: the snake heads right on its own.
  await page.evaluate(() => document.activeElement?.blur());
  const start = await head(page);
  await page.keyboard.press("ArrowRight");
  await expect(page, "a key starts the run", id(page, "character-picker-snakes").waitFor({ state: "hidden", timeout: 5000 }).then(() => true, () => false));
  await expect(page, "the snake moves right by itself", until(async () => (await head(page)).x > start.x + square * 1.5));
  await page.screenshot({ path: `${OUT}/snakes-moving.png` });

  // An arrow turns it once: up, and on up.
  const beforeUp = await head(page);
  await page.keyboard.press("ArrowUp");
  await expect(page, "ArrowUp turns the snake up", until(async () => (await head(page)).y < beforeUp.y - square * 1.5));
  // Straight back down into its neck does nothing: it keeps going up.
  const goingUp = await head(page);
  await page.keyboard.press("ArrowDown");
  await expect(page, "a key back into the neck does nothing", until(async () => (await head(page)).y < goingUp.y - square * 1.5));

  // A long swipe right is one turn: right, and it carries on right (not a second turn).
  const area = await id(page, "game-play-area").boundingBox();
  const sx = area.x + area.width * 0.3;
  const sy = area.y + area.height * 0.7;
  const beforeSwipe = await head(page);
  const turning = page.evaluate(
    ({ from, square }) =>
      new Promise((done) => {
        let lifted = false;
        window.addEventListener("pointerup", () => (lifted = true), { capture: true, once: true });
        const stopAt = performance.now() + 20_000;
        let turned = null;
        const look = () => {
          const box = document.querySelector('[data-testid="snakes-head"]')?.getBoundingClientRect();
          if (!box || performance.now() > stopAt) return done({ turned, carried: null });
          const now = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
          if (now.x > from + square * 1.5) turned ??= now;
          if (!turned || !lifted || now.x < turned.x + square) return requestAnimationFrame(look);
          for (const key of ["ArrowDown", "ArrowLeft"]) window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
          done({ turned, carried: now });
        };
        look();
      }),
    { from: beforeSwipe.x, square }
  );
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 60, sy, { steps: 4 });
  await page.mouse.move(sx + 60, sy + 140, { steps: 6 });
  await page.mouse.up();
  const { turned, carried } = await turning;
  await expect(page, "a swipe right turns the snake right", turned !== null);
  await expect(page, `the rest of a long swipe isn't a second turn (${Math.round(turned?.y)} → ${Math.round(carried?.y)})`, carried !== null && Math.abs(carried.y - turned.y) < square * 0.5);

  // Two quick keys are both taken, in order: down a square, then left.
  const beforeTwo = carried ?? beforeSwipe;
  await expect(
    page,
    "two quick turns: one square down, then left",
    until(async () => {
      const now = await head(page);
      return now.x < beforeTwo.x - square * 0.5 && Math.abs(now.y - beforeTwo.y - square) < square * 0.4;
    })
  );
  await page.screenshot({ path: `${OUT}/snakes-turned.png` });

  // The back button pauses and asks.
  await page.getByRole("button", { name: "Back to the games" }).click();
  await expect(page, "leaving a run asks first", page.getByText("Leave this game?").first().waitFor({ timeout: 10_000 }).then(() => true, () => false));
  // The step already under way finishes its slide; once the head has stopped, nothing moves.
  await expect(page, "the snake comes to rest while the dialog is up", stillHead(page));
  const paused = await head(page);
  // Watched for a while: still where it stopped.
  await pause(800);
  await expect(page, "the snake waits while the dialog is up", Math.abs((await head(page)).x - paused.x) < square * 0.2);
  await page.getByText("Continue", { exact: true }).first().click();

  // Left alone, it runs into the hedge.
  await id(page, "game-over").waitFor({ timeout: TIMEOUT_MS });
  await id(page, "game-over-detail").waitFor();
  await page.screenshot({ path: `${OUT}/snakes-game-over.png` });
  const detail = await id(page, "game-over-detail").textContent();
  await expect(page, `the card says it ran into the hedge (${detail})`, /ran into the hedge/.test(detail ?? ""));
  await expect(page, "the final score is the run's", Number((await id(page, "game-final-score").textContent()).replace(/,/g, "")) === (await score(page)));
  await id(page, "game-over-back").getByRole("button", { name: "Go back" }).click();
  await expect(page, "Go back comes back to the Games list", id(page, "games-open-snakes").waitFor({ timeout: 20_000 }).then(() => true, () => false));
});

await run("autoplay", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games/snakes?autoplay=60`);
  await ready(page);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("ArrowRight");
  await until(async () => (await score(page)) >= 30, 60_000);
  await page.screenshot({ path: `${OUT}/snakes-autoplay-eating.png` });
  await id(page, "game-over").waitFor({ timeout: 120_000 });
  await id(page, "game-final-score").waitFor();
  await page.screenshot({ path: `${OUT}/snakes-autoplay-over.png` });
  const final = Number((await id(page, "game-final-score").textContent()).replace(/,/g, ""));
  await expect(page, `the self-steering run ate its way to its score (${final})`, final >= 60);
  await expect(page, "a self-steering run isn't saved", page.getByText("Practice run. Not saved.").first().isVisible());
});

await run("previews", { width: 375, height: 667 }, async (page) => {
  for (const preview of PREVIEWS) {
    await page.goto(`${BASE}/games/snakes?preview=${preview}`);
    await id(page, "snakes-board").waitFor({ timeout: 120_000 });
    await id(page, "snakes-head").waitFor();
    if (preview === "golden") await expect(page, "the golden pumpkin is out", id(page, "snakes-golden").waitFor({ timeout: 5000 }).then(() => true, () => false));
    if (preview === "obstacles") await expect(page, "the garden has put out obstacles", page.locator('[data-testid^="snakes-obstacle-"]').first().waitFor({ timeout: 5000 }).then(() => true, () => false));
    if (preview === "over") await expect(page, "the game-over preview shows the card", id(page, "game-over").waitFor({ timeout: 5000 }).then(() => true, () => false));
    await page.screenshot({ path: `${OUT}/snakes-preview-${preview}.png` });
  }
});

await browser.close();
for (const error of pageErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Snakes: the start card, a key starting the run, turning by key and by swipe (one turn a swipe), two quick turns, no turn back into the neck, the leave dialog, the hedge ending a run, Go back, a self-steering run, the lawn edge to edge, and every preview."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

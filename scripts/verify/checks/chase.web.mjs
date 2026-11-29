#!/usr/bin/env node
// Garden Dash, driven on the web: the start card's character picker and the
// three chasers, starting with a key, changing lanes with the arrow keys and
// with a mouse swipe across the board, jumping and sliding, the leave dialog
// pausing a run, a run left alone ending in the group hug with Go back to
// the Games list, a run that plays itself (?autoplay=, test builds only,
// never saved) to its end, and each still preview (?preview=).
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-chase";
const TIMEOUT_MS = 60_000;
// A run left alone runs into something within the first segment or two.
const RUN_MS = 90_000;
const PREVIEWS = ["start", "stumble", "jump", "slide", "corner", "dusk", "night", "caught"];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const consoleErrors = [];

const run = async (label, steps) => {
  const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => consoleErrors.push(`${label}: ${String(error).split("\n")[0]}`));
  try {
    await steps(page);
  } catch (error) {
    failures.push(`${label}: ${String(error).split("\n")[0]}`);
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
/** The start card once the course has loaded and a key can start the run. */
const ready = (page) => page.getByText(/press an arrow, to start/).first().waitFor({ timeout: 120_000 });
const playerX = async (page) => {
  const box = await id(page, "chase-player").boundingBox();
  return box ? box.x + box.width / 2 : NaN;
};

await run("play", async (page) => {
  await page.goto(`${BASE}/games`);
  await id(page, "games-open-chase").click();
  await page.waitForURL(/\/games\/chase/);
  await id(page, "character-picker-chase").waitFor();
  await id(page, "chase-chasers").getByText("Wilfred T.").waitFor();
  await id(page, "character-sij").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/chase-start-card.png` });
  const chasers = id(page, "chase-chasers");
  await expect(page, "the start card names all three chasers", Promise.all(["Josh K.", "Wilfred T.", "Josh Q."].map((name) => chasers.getByText(name, { exact: true }).isVisible())).then((seen) => seen.every(Boolean)));

  // Start with a key; the run counts up. The picker keeps the arrow keys
  // while it has focus (they step through the characters), so focus leaves it first.
  await ready(page);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("ArrowUp");
  await expect(page, "a key starts the run", id(page, "character-picker-chase").waitFor({ state: "hidden", timeout: 5000 }).then(() => true, () => false));
  await page.waitForTimeout(1200);
  const score = Number((await id(page, "game-score").textContent()).replace(/,/g, ""));
  await expect(page, `the score counts up as you run (${score})`, score > 0);

  // Lanes: left with a key moves the runner left on screen; right comes back.
  const middle = await playerX(page);
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(400);
  const left = await playerX(page);
  await expect(page, `ArrowLeft moves you a lane left (${middle} → ${left})`, left < middle - 10);
  await page.screenshot({ path: `${OUT}/chase-left-lane.png` });
  // A mouse swipe across the board, right.
  const board = await id(page, "game-play-area").boundingBox();
  const y = board.y + board.height * 0.7;
  await page.mouse.move(board.x + board.width * 0.4, y);
  await page.mouse.down();
  await page.mouse.move(board.x + board.width * 0.6, y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const back = await playerX(page);
  await expect(page, `a swipe right moves you back a lane (${left} → ${back})`, back > left + 10);
  // Jump and slide.
  await page.keyboard.press(" ");
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/chase-jump.png` });
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/chase-slide.png` });

  // The back button pauses and asks.
  await page.getByRole("button", { name: "Back to the games" }).click();
  await expect(page, "leaving a run asks first", page.getByText("Leave this game?").first().isVisible());
  await page.getByText("Continue", { exact: true }).first().click();

  // Left alone, the run ends: the hug, then Go back to the Games list.
  await id(page, "game-over").waitFor({ timeout: RUN_MS });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/chase-game-over.png` });
  const detail = await id(page, "game-over-detail").textContent();
  await expect(page, `the game-over card says how the run ended (${detail})`, /group hug/.test(detail ?? ""));
  await id(page, "game-over-back").getByRole("button", { name: "Go back" }).click();
  await expect(page, "Go back comes back to the Games list", id(page, "games-open-chase").waitFor({ timeout: 20_000 }).then(() => true, () => false));
});

await run("autoplay", async (page) => {
  await page.goto(`${BASE}/games/chase?autoplay=300`);
  await id(page, "game-play-area").waitFor();
  await ready(page);
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${OUT}/chase-autoplay-running.png` });
  await id(page, "game-over").waitFor({ timeout: RUN_MS });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/chase-autoplay-over.png` });
  const final = Number((await id(page, "game-final-score").textContent()).replace(/,/g, ""));
  await expect(page, `the self-playing run reached its score (${final})`, final >= 300);
  await expect(page, "a self-playing run isn't saved", page.getByText("Practice run. Not saved.").first().isVisible());
});

await run("previews", async (page) => {
  for (const preview of PREVIEWS) {
    await page.goto(`${BASE}/games/chase?preview=${preview}`);
    await id(page, "chase-board").waitFor();
    await id(page, "chase-player").waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/chase-preview-${preview}.png` });
  }
  await page.goto(`${BASE}/games/chase?preview=start`);
  await id(page, "chase-joshk").waitFor();
  await expect(page, "the chasers are on your heels at the start", page.getByText("Wilfred T.").first().isVisible());
});

await browser.close();
for (const error of consoleErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Garden Dash: the start card and chasers, key and swipe lane changes, jump and slide, the leave dialog, a run's end in the group hug and Go back, a self-playing run, and every preview."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

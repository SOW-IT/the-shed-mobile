#!/usr/bin/env node
// Slicer, driven on the web, in a landscape window (it's played sideways):
// the start card, a practice run that opens with
// three tomatoes hanging still (?hang=1, test builds only, never saved)
// sliced in one fast mouse swipe for a combo, a tap that doesn't slice, the
// leave dialog pausing a run, a run left alone losing its three lives to
// falling produce with Go back to the Games list, a run that plays itself
// (?autoplay=) to its end, and each still preview (?preview=). On a touch
// phone held upright the game is drawn turned a quarter turn, as on an
// iPhone: there a swipe down the screen slices across the board.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-slicer";
const TIMEOUT_MS = 60_000;
// Left alone, three pieces fall within the first few waves.
const RUN_MS = 60_000;
const PREVIEWS = ["start", "midwave", "combo", "hazard", "over"];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const consoleErrors = [];

const LANDSCAPE = { viewport: { width: 844, height: 390 } };
// A phone held upright: a coarse pointer, so the game is drawn turned.
const UPRIGHT_PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const run = async (label, steps, device = LANDSCAPE) => {
  const context = await browser.newContext({ ...PINNED, ...device });
  // A browser with touch looks like an iPad, so the page's first load tries to open the app and then goes to
  // the App Store (src/app/+html.tsx). Record that it has already tried.
  await context.addInitScript(() => sessionStorage.setItem("shedAppBounce", "1"));
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => consoleErrors.push(`${label}: ${String(error).split("\n")[0]}`));
  try {
    await steps(page);
  } catch (error) {
    failures.push(`${label}: ${String(error).split("\n")[0]}`);
    await page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const id = (page, testId) => page.getByTestId(testId).first();
/** The start card once the board has loaded and a tap can start the run. */
const ready = (page) => page.getByText(/to start/).first().waitFor({ timeout: 120_000 });
// Ready for a screenshot: the fonts are in and what just changed has been drawn.
const painted = (page) =>
  page.evaluate(() => document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))));
const score = async (page) => Number(((await id(page, "game-score").textContent()) ?? "").replace(/,/g, ""));
const pieces = (page) => page.locator('[data-testid^="slicer-piece-"]').count();
const lives = (page) => page.getByTestId("slicer-life").count();

await run("hang", async (page) => {
  await page.goto(`${BASE}/games`);
  await id(page, "games-open-slicer").click();
  await page.waitForURL(/\/games\/slicer/);
  await ready(page);
  await painted(page);
  await page.screenshot({ path: `${OUT}/slicer-start-card.png` });

  // The practice start: three tomatoes hanging across the middle.
  await page.goto(`${BASE}/games/slicer?hang=1`);
  await ready(page);
  const area = await id(page, "game-play-area").boundingBox();
  await page.mouse.click(area.x + area.width / 2, area.y + area.height * 0.9);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="slicer-piece-tomato"]').length === 3);
  await painted(page);
  await page.screenshot({ path: `${OUT}/slicer-hanging.png` });
  const board = await id(page, "slicer-board").boundingBox();
  const tomato = await id(page, "slicer-piece-tomato").boundingBox();
  const y = tomato.y + tomato.height / 2;

  // A tap on a tomato doesn't slice it.
  await page.mouse.click(tomato.x + tomato.width / 2, y);
  await page.waitForFunction(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
  await expect(page, "a tap doesn't slice", (await pieces(page)) === 3 && (await score(page)) === 0);

  // One fast swipe across all three: sliced, a combo, and its callout.
  await page.mouse.move(board.x + 4, y);
  await page.mouse.down();
  await page.mouse.move(board.x + board.width - 4, y, { steps: 8 });
  await painted(page);
  await page.screenshot({ path: `${OUT}/slicer-sliced.png` });
  await page.mouse.up();
  await expect(page, "one swipe slices all three tomatoes", page.waitForFunction(() => document.querySelectorAll('[data-testid="slicer-piece-tomato"]').length === 0, null, { timeout: 5000 }).then(() => true, () => false));
  await expect(page, "three in one swipe is a combo", id(page, "slicer-callout-combo").waitFor({ timeout: 5000 }).then(() => true, () => false));
  const after = await score(page);
  await expect(page, `three tomatoes and the combo score 6 (${after})`, after === 6);

  // The back button pauses and asks.
  await page.getByRole("button", { name: "Back to the games" }).click();
  await expect(page, "leaving a run asks first", page.getByText("Leave this game?").first().waitFor({ timeout: 5000 }).then(() => true, () => false));
  await page.getByText("Continue", { exact: true }).first().click();

  // A practice run left alone loses its lives and isn't saved.
  await id(page, "game-over").waitFor({ timeout: RUN_MS });
  await expect(page, "the hanging start is a practice run", page.getByText("Practice run. Not saved.").first().isVisible());
});

await run(
  "turned",
  async (page) => {
    await page.goto(`${BASE}/games/slicer?hang=1`);
    await ready(page);
    await painted(page);
    await page.screenshot({ path: `${OUT}/slicer-turned-start.png` });
    const area = await id(page, "game-play-area").boundingBox();
    await page.mouse.click(area.x + area.width / 2, area.y + area.height / 2);
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="slicer-piece-tomato"]').length === 3);
    // Turned, the row of tomatoes runs down the screen.
    const boxes = await page.locator('[data-testid="slicer-piece-tomato"]').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
    const xs = boxes.map((b) => b.x + b.width / 2);
    const ys = boxes.map((b) => b.y + b.height / 2);
    await expect(page, `turned, the hanging tomatoes stand in a column (x ${xs.map(Math.round)}, y ${ys.map(Math.round)})`, Math.max(...xs) - Math.min(...xs) < 4 && Math.max(...ys) - Math.min(...ys) > 100);
    const x = xs[0];
    await page.mouse.move(x, area.y + 4);
    await page.mouse.down();
    await page.mouse.move(x, area.y + area.height - 4, { steps: 8 });
    await page.mouse.up();
    await expect(page, "turned, one swipe down the screen slices all three", page.waitForFunction(() => document.querySelectorAll('[data-testid="slicer-piece-tomato"]').length === 0, null, { timeout: 5000 }).then(() => true, () => false));
    await painted(page);
    await page.screenshot({ path: `${OUT}/slicer-turned-sliced.png` });
    const after = await score(page);
    await expect(page, `turned, three tomatoes and the combo score 6 (${after})`, after === 6);
  },
  UPRIGHT_PHONE
);

await run("miss-three", async (page) => {
  await page.goto(`${BASE}/games`);
  await id(page, "games-open-slicer").click();
  await page.waitForURL(/\/games\/slicer/);
  await ready(page);
  await page.keyboard.press(" ");
  await id(page, "slicer-lives").waitFor();
  await expect(page, "a run starts with three lives", (await lives(page)) === 3);
  // Left alone: each piece that falls takes a life, shown as a wilted leaf.
  await page.getByTestId("slicer-life-lost").first().waitFor({ timeout: RUN_MS });
  await painted(page);
  await page.screenshot({ path: `${OUT}/slicer-missed-one.png` });
  await id(page, "game-over").waitFor({ timeout: RUN_MS });
  await painted(page);
  await page.screenshot({ path: `${OUT}/slicer-game-over.png` });
  const detail = await id(page, "game-over-detail").textContent();
  await expect(page, `the game-over card says a falling piece took the last life (${detail})`, /last life went on a piece that fell/.test(detail ?? ""));
  await id(page, "game-over-back").getByRole("button", { name: "Go back" }).click();
  await expect(page, "Go back comes back to the Games list", id(page, "games-open-slicer").waitFor({ timeout: 20_000 }).then(() => true, () => false));
});

await run("autoplay", async (page) => {
  await page.goto(`${BASE}/games/slicer?autoplay=40`);
  await ready(page);
  await page.keyboard.press(" ");
  // It slices as it goes: the score moves off zero.
  await page.waitForFunction(() => Number(document.querySelector('[data-testid="game-score"]')?.textContent ?? "0") > 0, null, { timeout: RUN_MS });
  await page.screenshot({ path: `${OUT}/slicer-autoplay-running.png` });
  await id(page, "game-over").waitFor({ timeout: RUN_MS * 2 });
  await painted(page);
  await page.screenshot({ path: `${OUT}/slicer-autoplay-over.png` });
  const final = Number(((await id(page, "game-final-score").textContent()) ?? "").replace(/,/g, ""));
  await expect(page, `the self-playing run reached its score (${final})`, final >= 40);
  await expect(page, "a self-playing run isn't saved", page.getByText("Practice run. Not saved.").first().isVisible());
});

await run("previews", async (page) => {
  for (const preview of PREVIEWS) {
    await page.goto(`${BASE}/games/slicer?preview=${preview}`);
    await id(page, "slicer-board").waitFor();
    await page.locator('[data-testid^="slicer-piece-"]').first().waitFor();
    await painted(page);
    await page.screenshot({ path: `${OUT}/slicer-preview-${preview}.png` });
  }
  await page.goto(`${BASE}/games/slicer?preview=combo`);
  await expect(page, "the combo preview shows its callout", id(page, "slicer-callout-combo").waitFor({ timeout: 10_000 }).then(() => true, () => false));
  await page.goto(`${BASE}/games/slicer?preview=hazard`);
  await expect(page, "the hazard preview shows the gnome knocked away", id(page, "slicer-callout-hazard").waitFor({ timeout: 10_000 }).then(() => true, () => false));
});

await browser.close();
for (const error of consoleErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Slicer: the start card, a swipe slicing three hanging tomatoes for a combo, a tap that doesn't slice, the leave dialog, three misses ending a run with Go back, a self-playing run, every preview, and a swipe down a phone held upright slicing across the turned board."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

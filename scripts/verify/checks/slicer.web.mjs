#!/usr/bin/env node
// Slicer, driven on the web, in a landscape window (it's played sideways):
// the start card, a practice run that opens with
// three tomatoes hanging still (?hang=1, test builds only, never saved)
// sliced in one fast mouse swipe for a combo, a tap that doesn't slice, the
// leave dialog pausing a run, a run left alone losing its three lives to
// falling produce with Go back to the Games list, a run that plays itself
// (?autoplay=) to its end, and each still preview (?preview=). On a touch
// phone held upright the game is drawn turned a quarter turn (a page can't
// turn the phone; the iOS app does): there a swipe down the screen slices
// across the board.
//
// During a run the score and Back must be drawn where they are, not under the
// sky (#662 drew its sky over the score bar): their boxes must hold dark
// pixels (the ink, and Back's dark disc). And a swipe is one roughly straight
// stroke: fast circles over the tomatoes, without lifting, cut nothing past
// the first bend, while a straight swipe after lifting cuts them all.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PNG } from "pngjs";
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
const PREVIEWS = ["start", "midwave", "combo", "hazard", "late", "over"];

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
const backButton = (page) => page.getByRole("button", { name: "Back to the games" }).first();

/** Pixels in a screenshot of `locator` darker than the sky, the clouds and the produce's light parts. */
const darkPixels = async (locator) => {
  const png = PNG.sync.read(await locator.screenshot());
  let dark = 0;
  for (let i = 0; i < png.data.length; i += 4) if (0.3 * png.data[i] + 0.59 * png.data[i + 1] + 0.11 * png.data[i + 2] < 110) dark++;
  return dark;
};

/** The score and Back are on screen and drawn (not covered by the sky) during a run. */
const hudShows = async (page, label) => {
  const view = page.viewportSize();
  for (const [what, locator, least] of [
    ["the score", id(page, "game-score"), 20],
    ["Back", backButton(page), 200],
  ]) {
    const box = await locator.boundingBox();
    const inside = box && box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width && box.y + box.height <= view.height;
    await expect(page, `${label}: ${what} is on screen during a run (${JSON.stringify(box)})`, !!inside);
    const dark = inside ? await darkPixels(locator) : 0;
    await expect(page, `${label}: ${what} can be seen during a run, not covered by the sky (${dark} dark pixels, at least ${least})`, dark >= least);
  }
};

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
  await hudShows(page, "landscape");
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
  await backButton(page).click();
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
    await painted(page);
    await hudShows(page, "turned");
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
    // Back, mid-run, by touch: it pauses and asks.
    const back = await backButton(page).boundingBox();
    await page.touchscreen.tap(back.x + back.width / 2, back.y + back.height / 2);
    await expect(page, "turned, Back mid-run asks first", page.getByText("Leave this game?").first().waitFor({ timeout: 5000 }).then(() => true, () => false));
    await page.getByText("Leave game", { exact: true }).first().click();
    await expect(page, "turned, leaving comes back to the Games list", id(page, "games-open-slicer").waitFor({ timeout: 20_000 }).then(() => true, () => false));
  },
  UPRIGHT_PHONE
);

await run("scribble", async (page) => {
  await page.goto(`${BASE}/games/slicer?hang=1`);
  await ready(page);
  const area = await id(page, "game-play-area").boundingBox();
  await page.mouse.click(area.x + area.width / 2, area.y + area.height * 0.9);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="slicer-piece-tomato"]').length === 3);
  const boxes = await page.locator('[data-testid="slicer-piece-tomato"]').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  const xs = boxes.map((b) => b.x + b.width / 2).sort((a, b) => a - b);
  const cy = boxes[0].y + boxes[0].height / 2;
  // Fast circles through the right tomato, at 3 o'clock, starting opposite
  // it at 9 o'clock (clear of the middle one) and heading up, without
  // lifting. The swipe ends at the first bend, half a turn before it.
  const radius = (xs[2] - xs[1]) * 0.35;
  const cx = xs[2] - radius;
  await page.mouse.move(cx - radius, cy);
  await page.mouse.down();
  // 20 moves a turn: each move is a round trip to the browser, so bigger
  // steps keep the blade fast enough to cut from the very first one.
  for (let i = 1; i <= 40; i++) {
    const a = Math.PI + (2 * Math.PI * i) / 20;
    await page.mouse.move(cx + radius * Math.cos(a), cy + radius * Math.sin(a));
    if (i === 7) await page.screenshot({ path: `${OUT}/slicer-scribble-trail-ends.png` });
  }
  await page.mouse.up();
  await painted(page);
  await page.screenshot({ path: `${OUT}/slicer-scribbled.png` });
  await expect(page, `circles without lifting cut nothing past the first bend (${await pieces(page)} tomatoes left, score ${await score(page)})`, (await pieces(page)) === 3 && (await score(page)) === 0);
  // Lifted: one straight swipe cuts all three.
  const board = await id(page, "slicer-board").boundingBox();
  await page.mouse.move(board.x + 4, cy);
  await page.mouse.down();
  await page.mouse.move(board.x + board.width - 4, cy, { steps: 8 });
  await page.mouse.up();
  await expect(page, "after lifting, a straight swipe cuts all three", page.waitForFunction(() => document.querySelectorAll('[data-testid="slicer-piece-tomato"]').length === 0, null, { timeout: 5000 }).then(() => true, () => false));
});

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

await run("late-wave", async (page) => {
  // A practice run from wave 50 (test builds), left alone: its first wave
  // fills the sky with produce among hives and gnomes, and the score and Back
  // are still seen.
  await page.goto(`${BASE}/games/slicer?wave=50`);
  await ready(page);
  await page.keyboard.press(" ");
  // Wait for the sky to fill, keeping the most seen at once for the verdict.
  const filled = await page
    .waitForFunction(
      () => {
        const seen = (window.__slicerSeen ??= { most: 0, hazards: 0 });
        const now = document.querySelectorAll('[data-testid^="slicer-piece-"]').length;
        const hazards = document.querySelectorAll('[data-testid="slicer-piece-hive"], [data-testid="slicer-piece-gnome"]').length;
        seen.most = Math.max(seen.most, now);
        seen.hazards = Math.max(seen.hazards, hazards);
        return now >= 8 && hazards > 0;
      },
      null,
      { timeout: 4_000, polling: 50 }
    )
    .then(() => true, () => false);
  if (filled) {
    await page.screenshot({ path: `${OUT}/slicer-late-wave.png` });
    await hudShows(page, "late wave");
  }
  const { most, hazards } = await page.evaluate(() => window.__slicerSeen ?? { most: 0, hazards: 0 });
  await expect(page, `a late wave fills the sky (${most} pieces in the air at once, ${hazards} hazards)`, filled);
});

await run("late-wave-frames", async (page) => {
  // The same from wave 50, playing itself: the frame times it logs, with the
  // cut halves and juice of a busy wave (headless, so for reference only).
  const frames = [];
  page.on("console", (message) => {
    if (message.text().includes("[slicer frames]")) frames.push(message.text());
  });
  await page.goto(`${BASE}/games/slicer?wave=50&autoplay=100000`);
  await ready(page);
  await page.keyboard.press(" ");
  // It logs every 5 s: wait for two, the second over a busy stretch.
  const logged = (n) => frames.length >= n ? Promise.resolve() : page.waitForEvent("console", { predicate: () => frames.length >= n, timeout: 15_000 });
  await logged(1).then(() => logged(2)).catch(() => {});
  await page.screenshot({ path: `${OUT}/slicer-late-wave-autoplay.png` });
  console.log(`late wave frames (headless, for reference): ${frames.join(" | ") || "none logged"}`);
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
    ? "Slicer: the score and Back seen during a run (landscape, turned and on a late wave), a late wave full of produce and hazards, Back mid-run by touch, circles that cut nothing past the first bend, the start card, a swipe slicing three hanging tomatoes for a combo, a tap that doesn't slice, the leave dialog, three misses ending a run with Go back, a self-playing run, every preview, and a swipe down a phone held upright slicing across the turned board."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

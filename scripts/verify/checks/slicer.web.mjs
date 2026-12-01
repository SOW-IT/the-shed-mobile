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
// pixels (the ink, and Back's dark disc). And the blade cuts wherever it's
// dragged, but only one straight stretch is a combo: a fast zigzag through the
// three tomatoes, without lifting, cuts all three for no combo.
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
  // VERIFY_CPU_THROTTLE=4 runs the page at a quarter of this machine's speed (Chrome's CPU throttling), to
  // see the check on a busy runner.
  const throttle = Number(process.env.VERIFY_CPU_THROTTLE ?? 1);
  if (throttle > 1) await (await context.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: throttle });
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

// The swipes and the late wave play on the page's own clock (Playwright's
// fake clock), as Hop's check does (#672): stood still while the check reads
// what happened, and moved on 16 ms a frame. On the real clock the run went
// on between the steps: on a busy machine the combo's callout (1.1 s) had
// faded before the check looked, and the run left alone ended before its
// leave dialog (1 of 20 runs on main, 1 Dec), and a late wave got less than
// the 4 s of play it was given.
const FRAME_MS = 16;
/** The screen showing what the game has stepped to: React draws in a message task, so one posted after it runs once it has. */
const drawn = (page) =>
  page.evaluate(() => new Promise((done) => {
    const post = (left) => {
      if (left === 0) return done();
      const channel = new MessageChannel();
      channel.port1.onmessage = () => post(left - 1);
      channel.port2.postMessage(0);
    };
    // Twice: a render can queue its effects behind it.
    post(2);
  }));
/** The page's clock stood still (installed with page.clock.install before the page loads). */
const standStill = async (page) => {
  const pause = async () => page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000));
  try {
    await pause();
  } catch (error) {
    // A second passed between reading the time and pausing (a busy runner):
    // the clock has paused anyway, so a time read now is ahead of it.
    if (!String(error).includes("Cannot fast-forward to the past")) throw error;
    await pause();
  }
  await drawn(page);
};
/** n frames of play on the stood-still clock, and the screen drawn. */
const frames = async (page, n) => {
  await page.clock.runFor(n * FRAME_MS);
  await drawn(page);
};
/**
 * A swipe through `points` on the stood-still clock, `steps` mouse moves a
 * leg, the clock moving on a frame after each. The fake clock stamps input
 * events with its own time too, so a swipe made while it stands still is all
 * one instant and cuts nothing; a frame between moves is a fast swipe, the
 * same speed every run (a 100 px step is 6,000 px/s).
 */
const swipe = async (page, points, steps, { during } = {}) => {
  await page.mouse.move(...points[0]);
  await page.mouse.down();
  for (let leg = 1; leg < points.length; leg++) {
    const [fromX, fromY] = points[leg - 1];
    const [toX, toY] = points[leg];
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(fromX + ((toX - fromX) * i) / steps, fromY + ((toY - fromY) * i) / steps);
      await page.clock.runFor(FRAME_MS);
    }
    await during?.(leg);
  }
  await drawn(page);
};

/**
 * The same waves every run: Math.random seeded (mulberry32), so a run's seed
 * (newSeed) and so its tosses are the same each time. window.__reseed starts
 * the sequence again, just before a run starts.
 */
const seededRandom = (page) =>
  page.addInitScript(() => {
    let state = 0x5eed_0697;
    window.__reseed = () => {
      state = 0x5eed_0697;
    };
    Math.random = () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    };
  });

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
  await page.clock.install();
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
  // The clock stands still from here to the leave dialog: the game only moves on when the check steps it.
  await standStill(page);
  await page.screenshot({ path: `${OUT}/slicer-hanging.png` });
  await hudShows(page, "landscape");
  const board = await id(page, "slicer-board").boundingBox();
  const tomato = await id(page, "slicer-piece-tomato").boundingBox();
  const y = tomato.y + tomato.height / 2;

  // A tap on a tomato doesn't slice it.
  await page.mouse.click(tomato.x + tomato.width / 2, y);
  await frames(page, 2);
  await expect(page, "a tap doesn't slice", (await pieces(page)) === 3 && (await score(page)) === 0);

  // One fast swipe across all three: sliced, a combo, and its callout.
  await swipe(page, [[board.x + 4, y], [board.x + board.width - 4, y]], 8);
  await page.screenshot({ path: `${OUT}/slicer-sliced.png` });
  await page.mouse.up();
  await frames(page, 1);
  await expect(page, `one swipe slices all three tomatoes (${await pieces(page)} left)`, (await pieces(page)) === 0);
  await expect(page, "three in one swipe is a combo", id(page, "slicer-callout-combo").isVisible());
  const after = await score(page);
  await expect(page, `three tomatoes and the combo score 6 (${after})`, after === 6);
  await page.clock.resume();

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
    await page.clock.install();
    await page.goto(`${BASE}/games/slicer?hang=1`);
    await ready(page);
    await painted(page);
    await page.screenshot({ path: `${OUT}/slicer-turned-start.png` });
    const area = await id(page, "game-play-area").boundingBox();
    await page.mouse.click(area.x + area.width / 2, area.y + area.height / 2);
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="slicer-piece-tomato"]').length === 3);
    await painted(page);
    await standStill(page);
    await hudShows(page, "turned");
    // Turned, the row of tomatoes runs down the screen.
    const boxes = await page.locator('[data-testid="slicer-piece-tomato"]').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
    const xs = boxes.map((b) => b.x + b.width / 2);
    const ys = boxes.map((b) => b.y + b.height / 2);
    await expect(page, `turned, the hanging tomatoes stand in a column (x ${xs.map(Math.round)}, y ${ys.map(Math.round)})`, Math.max(...xs) - Math.min(...xs) < 4 && Math.max(...ys) - Math.min(...ys) > 100);
    const x = xs[0];
    await swipe(page, [[x, area.y + 4], [x, area.y + area.height - 4]], 8);
    await page.mouse.up();
    await frames(page, 1);
    await expect(page, `turned, one swipe down the screen slices all three (${await pieces(page)} left)`, (await pieces(page)) === 0);
    await page.screenshot({ path: `${OUT}/slicer-turned-sliced.png` });
    const after = await score(page);
    await expect(page, `turned, three tomatoes and the combo score 6 (${after})`, after === 6);
    await page.clock.resume();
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
  await page.clock.install();
  await page.goto(`${BASE}/games/slicer?hang=1`);
  await ready(page);
  const area = await id(page, "game-play-area").boundingBox();
  await page.mouse.click(area.x + area.width / 2, area.y + area.height * 0.9);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="slicer-piece-tomato"]').length === 3);
  await standStill(page);
  const boxes = await page.locator('[data-testid="slicer-piece-tomato"]').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  const xs = boxes.map((b) => b.x + b.width / 2).sort((a, b) => a - b);
  const cy = boxes[0].y + boxes[0].height / 2;
  // A fast zigzag without lifting: down through the first, along under the
  // row, up through the second, along above it, down through the third.
  // Every leg turns 90 degrees, so each tomato is cut in a stretch of its own.
  const h = boxes[0].height * 1.4;
  const corners = [
    [xs[0], cy - h],
    [xs[0], cy + h],
    [xs[1], cy + h],
    [xs[1], cy - h],
    [xs[2], cy - h],
    [xs[2], cy + h],
  ];
  await swipe(page, corners, 6, {
    during: async (leg) => {
      if (leg !== 3) return;
      await drawn(page);
      await page.screenshot({ path: `${OUT}/slicer-scribble-trail.png` });
    },
  });
  await page.mouse.up();
  await frames(page, 1);
  await page.screenshot({ path: `${OUT}/slicer-scribbled.png` });
  // A point for each of the three (a combo would add three more), and no
  // combo callout, read on the stood-still clock while one would still show.
  const combo = await page.getByText(/in one swipe/).count();
  await expect(page, `a zigzag without lifting cuts all three, for no combo (score ${await score(page)}, ${combo} combo callouts)`, (await score(page)) === 3 && combo === 0);
  await page.clock.resume();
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
  // are still seen. On the page's own clock with Math.random seeded, so it is
  // the same wave every run: a wave places a hazard only where it leaves the
  // produce room to be sliced, so about one wave-50 wave in 100 (more on a
  // smaller board) has none, and on a real clock a busy runner played less
  // than 4 s of it in 4 s (two Verify web failures, 1 Dec: "0 hazards").
  await page.clock.install();
  await seededRandom(page);
  await page.goto(`${BASE}/games/slicer?wave=50`);
  await ready(page);
  await standStill(page);
  await page.evaluate(() => window.__reseed());
  await page.keyboard.press(" ");
  // Up to 4 s of play, a frame at a time, keeping the most seen at once for the verdict.
  let most = 0;
  let hazards = 0;
  let filled = false;
  try {
    for (let frame = 0; frame < 4_000 / FRAME_MS && !filled; frame++) {
      await frames(page, 1);
      const seen = await page.evaluate(() => ({
        now: document.querySelectorAll('[data-testid^="slicer-piece-"]').length,
        hazards: document.querySelectorAll('[data-testid="slicer-piece-hive"], [data-testid="slicer-piece-gnome"]').length,
      }));
      most = Math.max(most, seen.now);
      hazards = Math.max(hazards, seen.hazards);
      filled = seen.now >= 8 && seen.hazards > 0;
    }
    if (filled) {
      await page.screenshot({ path: `${OUT}/slicer-late-wave.png` });
      await hudShows(page, "late wave");
    }
  } finally {
    await page.clock.resume();
  }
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
    ? "Slicer: the score and Back seen during a run (landscape, turned and on a late wave), a late wave full of produce and hazards, Back mid-run by touch, a zigzag that cuts every tomato for no combo, the start card, a swipe slicing three hanging tomatoes for a combo, a tap that doesn't slice, the leave dialog, three misses ending a run with Go back, a self-playing run, every preview, and a swipe down a phone held upright slicing across the turned board."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

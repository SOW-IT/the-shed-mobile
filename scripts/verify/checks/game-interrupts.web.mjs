#!/usr/bin/env node
// An arcade run that's interrupted. The page is hidden mid-run while its
// frames keep coming, as they do on an iPhone under Control Center or the app
// switcher: the run pauses, is still where it was on coming back, and goes on
// with Continue. Doubles, where nothing moves until you do, isn't paused. In
// Sky Shooter, an arrow key let go while the leave dialog is up doesn't keep
// flying the plane after Continue. And a Slicer run is saved once when it
// ends (on a slow phone, a last frame saved it again).
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-game-interrupts";
const TIMEOUT_MS = 120_000;
// Longer than Flap's bird takes to hit the ground and the snake to reach the hedge, left alone.
const AWAY_MS = 5_000;

const PAUSED = [
  { game: "flappy", key: " ", moving: "flappy-bird" },
  { game: "snakes", key: "ArrowUp" },
  // Sideways: its dialog is drawn in the game, not in a sheet.
  { game: "glider", key: " ", moving: "glider-bird" },
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

/** Runs in the page before its own scripts: putting the page away and back, and counting the run ids made. */
const helpers = () => {
  // A browser with touch looks like an iPad, which the page sends to the app first.
  sessionStorage.setItem("shedAppBounce", "1");
  let hidden = false;
  Object.defineProperty(document, "hidden", { get: () => hidden });
  Object.defineProperty(document, "visibilityState", { get: () => (hidden ? "hidden" : "visible") });
  window.putAway = (away) => {
    hidden = away;
    window.awayFrames = 0;
    window.awaySince = performance.now();
    document.dispatchEvent(new Event("visibilitychange"));
    const count = () => {
      window.awayFrames++;
      if (hidden) requestAnimationFrame(count);
    };
    requestAnimationFrame(count);
  };
  window.runIds = 0;
  const randomUUID = crypto.randomUUID.bind(crypto);
  crypto.randomUUID = () => {
    window.runIds++;
    return randomUUID();
  };
  // Where the plane is: the fuselage is the one 10 by 30 view on the board.
  window.planeX = () => {
    const plane = [...document.querySelectorAll('[data-testid="game-board"] *')].find((e) => e.offsetWidth === 10 && e.offsetHeight === 30);
    return plane ? plane.getBoundingClientRect().x : null;
  };
  // Whether the plane is where it was for this many frames in a row, or moved.
  window.planeHolds = async (frames) => {
    const at = window.planeX();
    if (at === null) return false;
    for (let i = 0; i < frames; i++) {
      await new Promise((done) => requestAnimationFrame(done));
      if (Math.abs((window.planeX() ?? Infinity) - at) > 0.5) return false;
    }
    return true;
  };
};

const withGame = async (game, viewport, drive) => {
  const context = await browser.newContext({ ...PINNED, viewport });
  await context.addInitScript(helpers);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  const expect = async (what, ok) => {
    if (await ok) return;
    failures.push(`${game}: ${what}`);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  };
  try {
    await page.goto(`${BASE}/games/${game}`);
    await page.getByText(/to start/).first().waitFor();
    await drive(page, expect);
  } catch (error) {
    failures.push(`${game}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/failed-${game}.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

const shows = (locator, timeout = 5_000) => locator.waitFor({ timeout }).then(() => true, () => false);
const gone = (locator) => locator.waitFor({ state: "detached", timeout: 5_000 }).then(() => true, () => false);
const gameOver = (page) => page.getByTestId("game-over").first();
const pausedCard = (page) => page.getByText("Game paused", { exact: true }).last();
const continueButton = (page) => page.getByRole("button", { name: "Continue", exact: true }).last();

/** Puts the page away for AWAY_MS with its frames still coming, then brings it back. */
const goAway = async (page) => {
  await page.evaluate(() => window.putAway(true));
  await page.waitForFunction((ms) => performance.now() - window.awaySince > ms && window.awayFrames > 60, AWAY_MS);
  await page.evaluate(() => window.putAway(false));
};

try {
  for (const { game, key, moving } of PAUSED) {
    await withGame(game, { width: 390, height: 844 }, async (page, expect) => {
      await page.keyboard.press(key);
      await page.getByText(/to start/).first().waitFor({ state: "detached" });
      await goAway(page);
      await expect("the run is paused on coming back", shows(pausedCard(page)));
      await expect("the run didn't end while away", gameOver(page).count().then((n) => n === 0));
      await page.screenshot({ path: `${OUT}/${game}-paused.png` });
      await continueButton(page).click({ timeout: 5_000 });
      await expect("Continue closes the pause", gone(pausedCard(page)));
      // Left alone, the run goes on: the snake reaches the hedge, the birds move.
      if (!moving) return expect("the run goes on after Continue", shows(gameOver(page), 30_000));
      const at = await page.getByTestId(moving).first().getAttribute("style");
      await expect(
        "the run goes on after Continue",
        page
          .waitForFunction(([id, was]) => document.querySelector(`[data-testid="${id}"]`)?.getAttribute("style") !== was, [moving, at], { timeout: 10_000 })
          .then(() => true, () => false)
      );
    });
  }

  await withGame("doubles", { width: 390, height: 844 }, async (page, expect) => {
    // One of these moves a tile, whatever the deal.
    for (const key of ["ArrowLeft", "ArrowUp", "ArrowRight"]) await page.keyboard.press(key);
    await page.getByTestId("doubles-end").first().waitFor();
    await goAway(page);
    await expect("isn't paused: nothing moves until you do", pausedCard(page).count().then((n) => n === 0));
  });

  await withGame("shooter", { width: 1280, height: 800 }, async (page, expect) => {
    await page.keyboard.press("ArrowDown");
    await page.getByText(/to start/).first().waitFor({ state: "detached" });
    const start = await page.evaluate(() => window.planeX());
    await page.keyboard.down("ArrowRight");
    await page.waitForFunction((was) => window.planeX() > was + 5, start);
    await page.getByRole("button", { name: "Back to the games" }).first().click();
    const asking = page.getByText("Leave this game?", { exact: true }).last();
    await asking.waitFor();
    await page.keyboard.up("ArrowRight");
    await continueButton(page).click();
    await expect("Continue closes the leave dialog", gone(asking));
    await expect("the plane stays put after Continue with no key held", page.evaluate(() => window.planeHolds(20)));
    await page.screenshot({ path: `${OUT}/shooter-continued.png` });
  });

  await withGame("slicer", { width: 844, height: 390 }, async (page, expect) => {
    // As slow as a phone: the extra frame only beat the save to it on a slow device.
    const devtools = await page.context().newCDPSession(page);
    await devtools.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.keyboard.press(" ");
    await page.getByText(/to start/).first().waitFor({ state: "detached" });
    // Sweep across the board until something is sliced (a run that scores nothing isn't saved), then leave it to end.
    const score = page.getByTestId("game-score").first();
    const ended = async () => (await gameOver(page).count()) > 0;
    for (let i = 0; (await score.innerText()) === "0" && !(await ended()); i++) {
      const y = 130 + (i % 4) * 50;
      await page.mouse.move(40, y);
      await page.mouse.down();
      await page.mouse.move(800, y, { steps: 6 });
      await page.mouse.up();
    }
    await gameOver(page).waitFor();
    if ((await score.innerText()) === "0") throw new Error("nothing was sliced, so no run was saved");
    await page.waitForFunction(() => window.runIds > 0);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 0)))));
    const saved = await page.evaluate(() => window.runIds);
    await expect(`the run is saved once, not ${saved} times`, saved === 1);
    await page.screenshot({ path: `${OUT}/slicer-over.png` });
  });
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Interrupted runs: Flap, Snakes and Swoop pause while the app isn't in front and go on with Continue, Doubles needs no pause, Sky Shooter forgets a key let go during the leave dialog, and Slicer saves its run once."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

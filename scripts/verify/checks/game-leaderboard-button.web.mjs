#!/usr/bin/env node
// The trophy at the top of a game shows that game's leaderboard over it, on
// the same route, and closing it comes back to the game where you were:
// - Flap, before a run: the trophy opens Flap's board; Space behind it
//   doesn't start a run; Escape closes it, and the start card is still there.
// - Hop, mid-run (it doesn't end on its own): the trophy pauses the run under
//   Hop's board; its back arrow closes it to "Game paused", and Continue
//   carries on with the same run. A tap beside the panel closes it too.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-game-leaderboard-button";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 }, hasTouch: true });
page.setDefaultTimeout(TIMEOUT_MS);

const failures = [];
const id = (testId) => page.getByTestId(testId).first();
const seen = (testId, timeout = 20_000) => id(testId).waitFor({ timeout }).then(() => true, () => false);
const gone = (testId, timeout = 10_000) => id(testId).waitFor({ state: "detached", timeout }).then(() => true, () => false);
const shown = (text, timeout = 10_000) => page.getByText(text).first().waitFor({ timeout }).then(() => true, () => false);
const path = () => new URL(page.url()).pathname;
// A panel has settled: fully shown, and in the same place two frames running.
const settled = (testId) =>
  page.waitForFunction((tid) => {
    const el = document.querySelector(`[data-testid="${tid}"]`);
    if (!el) return false;
    const key = JSON.stringify(el.getBoundingClientRect());
    const still = window.__settled?.[tid] === key;
    window.__settled = { ...window.__settled, [tid]: key };
    return still;
  }, testId, { polling: "raf", timeout: 10_000 }).catch(() => {});
// Some frames go by, for something that mustn't happen in them.
const frames = (n) => page.evaluate((count) => new Promise((done) => {
  const tick = (left) => (left === 0 ? done() : requestAnimationFrame(() => tick(left - 1)));
  tick(count);
}), n);
const expect = async (what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};
const openBoard = async (game, title) => {
  await id("game-leaderboard").click();
  await expect(`${game}: the trophy shows the leaderboard over the game`, seen("game-leaderboard-panel"));
  await expect(`${game}: on ${title}'s board`, id("leaderboard-title").textContent().then((t) => t === title));
  await expect(`${game}: on the game's own route, not a screen of its own`, path() === `/games/${game}`);
  await settled("game-leaderboard-panel");
};

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  // Flap, before a run.
  await page.goto(`${BASE}/games/flappy`);
  await id("game-play-area").waitFor();
  await page.getByText(/to start/i).first().waitFor();
  await page.screenshot({ path: `${OUT}/flappy-trophy.png` });
  await openBoard("flappy", "Flap");
  await page.screenshot({ path: `${OUT}/flappy-leaderboard.png` });
  // Space, Flap's start key, goes nowhere while the board is up.
  await page.keyboard.press(" ");
  await frames(30);
  await expect("flappy: Space behind the board doesn't start a run", id("game-over").count().then((n) => n === 0));
  await page.keyboard.press("Escape");
  await expect("flappy: Escape closes the board", gone("game-leaderboard-panel"));
  await expect("flappy: back at the game, still before a run", shown(/to start/i));
  await expect("flappy: still on the game's route", path() === "/games/flappy");

  // Hop, mid-run.
  await page.goto(`${BASE}/games/hop`);
  await id("game-play-area").waitFor();
  await page.getByText(/to start/i).first().waitFor();
  await page.keyboard.press(" ");
  await page.getByText(/to start/i).first().waitFor({ state: "hidden" });
  await frames(20);
  await openBoard("hop", "Hop");
  await page.screenshot({ path: `${OUT}/hop-leaderboard-mid-run.png` });
  await expect("hop: the run's pause question waits for the board to close", page.getByText("Game paused").count().then((n) => n === 0));
  await id("game-leaderboard-close").click();
  await expect("hop: back closes the board", gone("game-leaderboard-panel"));
  await expect("hop: the run is paused under it, and asks to carry on", shown("Game paused"));
  await page.screenshot({ path: `${OUT}/hop-paused-after-board.png` });
  await page.getByRole("button", { name: "Continue", exact: true }).last().click();
  await expect("hop: Continue carries on", page.getByText("Game paused").first().waitFor({ state: "hidden", timeout: 10_000 }).then(() => true, () => false));
  await expect("hop: the same run, not a new one (no start card)", page.getByText(/to start/i).count().then((n) => n === 0));
  await expect("hop: and it isn't over", id("game-over").count().then((n) => n === 0));
  // A tap beside the panel closes it too.
  await openBoard("hop", "Hop");
  await id("game-leaderboard-dim").click({ position: { x: 4, y: 4 } });
  await expect("hop: a tap beside the board closes it", gone("game-leaderboard-panel"));
  await expect("hop: to the same paused run", shown("Game paused"));
  await page.getByRole("button", { name: "Continue", exact: true }).last().click();
  await page.screenshot({ path: `${OUT}/hop-carried-on.png` });
} catch (error) {
  failures.push(failureLine(error));
  await page.screenshot({ path: `${OUT}/failed-error.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "A game's trophy shows its leaderboard over it, pausing a run, and closing it comes back to the same game."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

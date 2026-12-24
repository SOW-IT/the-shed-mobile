#!/usr/bin/env node
// The trophy at the top of a game shows that game's leaderboard over it, on
// the same route, and closing it comes back to the game where you were:
// - Flap, before a run: the trophy opens Flap's board and takes focus off
//   the trophy; Space then doesn't start a run behind it; Escape closes it,
//   the start card is still there, and Space now starts the run (it once
//   reopened the board, from the trophy still focused). The run is left to
//   end, so it isn't kept for Flap's next opening (#986).
// - Hop, mid-run (it doesn't end on its own): the trophy pauses the run under
//   Hop's board; its back arrow closes it to "Game paused", and Continue
//   carries on with the same run. A tap beside the panel closes it too.
// - Hop, mid-run: Play on Flap's board asks first; Continue keeps the run,
//   Leave game goes to Flap. The browser's back with the board up closes it
//   and asks too.
// - Every painted game shows its back button, title, numbers and trophy, before and during a
//   run: Shooter's sky was painted over them while taps still went through (#1064).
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
const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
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

/**
 * What in the score bar is painted over, if anything: a button, the title or a number. Scenery lets taps
 * through, so everything is made to take them for as long as it takes to look.
 */
const paintedOver = () => page.evaluate(() => {
  const all = document.createElement("style");
  all.textContent = "* { pointer-events: auto !important }";
  document.head.append(all);
  const area = [...document.querySelectorAll('[data-testid="game-play-area"]')].at(-1);
  // The bar holds both buttons; between them are the title and the numbers.
  const back = area.querySelector('[aria-label="Back to the games"]');
  const trophy = area.querySelector('[data-testid="game-leaderboard"]');
  let bar = back;
  while (!bar.contains(trophy)) bar = bar.parentElement;
  const words = [...bar.querySelectorAll("*")].filter((el) => el.childElementCount === 0 && !back.contains(el) && !trophy.contains(el) && el.textContent.trim());
  const covered = [back, ...words, trophy].filter((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    const top = document.elementsFromPoint(x + width / 2, y + height / 2).find((at) => area.contains(at));
    return !bar.contains(top);
  }).map((el) => el.getAttribute("aria-label") ?? el.textContent);
  // The title, and two labels with their numbers.
  if (words.length < 5) covered.push(`only ${words.length} words found in the bar`);
  all.remove();
  return covered;
});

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
  // Focus is in the board, not on the trophy (whose Space would press it).
  await expect("flappy: the board takes focus from the trophy", page.evaluate(() => !document.activeElement?.closest('[data-testid="game-leaderboard"]')));
  // Space, Flap's start key, reaches the page but not the game while the board is up.
  await page.keyboard.press(" ");
  await frames(30);
  await expect("flappy: Space behind the board doesn't start a run", page.getByText(/to start/i).first().isVisible());
  await page.keyboard.press("Escape");
  await expect("flappy: Escape closes the board", gone("game-leaderboard-panel"));
  await expect("flappy: back at the game, still before a run", shown(/to start/i));
  await expect("flappy: still on the game's route", path() === "/games/flappy");
  // Space now starts the run, and doesn't open the board again.
  await page.keyboard.press(" ");
  await expect("flappy: after Escape, Space starts the run", page.getByText(/to start/i).first().waitFor({ state: "hidden", timeout: 10_000 }).then(() => true, () => false));
  await expect("flappy: and doesn't open the board again", id("game-leaderboard-panel").count().then((n) => n === 0));
  // Unflapped, the bird falls and the run ends, which lets it go. A run still
  // going when the page below loads is kept (#986), and Flap, opened from
  // Hop's board at the end, would carry it on paused instead of starting fresh.
  await expect("flappy: the run ends on its own", seen("game-over"));

  for (const game of ["shooter", "stack", "runner", "hop", "slicer", "crossing"]) {
    await page.goto(`${BASE}/games/${game}`);
    await page.getByText(/to start/i).first().waitFor();
    await expect(`${game}: the whole score bar shows before a run`, paintedOver().then((c) => c.length === 0));
    await page.keyboard.press(game === "shooter" ? "ArrowLeft" : " ");
    await page.getByText(/to start/i).first().waitFor({ state: "hidden" });
    await frames(20);
    await expect(`${game}: the whole score bar shows during a run`, paintedOver().then((c) => c.length === 0));
    // Left to end, or left by the dialog, so no run is kept for the next opening (#986).
    await id("game-play-area").getByLabel("Back to the games").click();
    const leave = page.getByRole("button", { name: "Leave game", exact: true }).last();
    if (await leave.waitFor({ timeout: 3_000 }).then(() => true, () => false)) await leave.click();
    await page.waitForURL((url) => !url.pathname.endsWith(`/${game}`));
  }

  // Hop, mid-run. Opened from the Games list, so the browser's back below is
  // the app's own (a page loaded by goto would go back to another document).
  await page.goto(`${BASE}/games`);
  await id("games-open-hop").click();
  await page.waitForURL(/\/games\/hop/);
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
  await page.getByText("Game paused").first().waitFor({ state: "hidden" });
  await page.screenshot({ path: `${OUT}/hop-carried-on.png` });

  // Another game's Play over a run asks first.
  const playFlap = async () => {
    await openBoard("hop", "Hop");
    await id("leaderboard-logo-flappy").click();
    await expect("hop: a logo moves the board to Flap's", page.waitForFunction(() => document.querySelector('[data-testid="leaderboard-title"]')?.textContent === "Flap").then(() => true, () => false));
    await id("leaderboard-play").click();
  };
  await playFlap();
  await expect("hop: Play on Flap's board mid-run asks first", shown("Leave this game?"));
  await expect("hop: with the board closed", gone("game-leaderboard-panel"));
  await expect("hop: still in Hop while it asks", path() === "/games/hop");
  await page.screenshot({ path: `${OUT}/hop-play-other-asks.png` });
  await page.getByRole("button", { name: "Continue", exact: true }).last().click();
  await page.getByText("Leave this game?").first().waitFor({ state: "hidden" });
  await expect("hop: Continue keeps the run", page.getByText(/to start/i).count().then((n) => n === 0));
  await expect("hop: in Hop", path() === "/games/hop");
  // The browser's back with the board up: it closes and asks.
  await openBoard("hop", "Hop");
  await page.goBack();
  await expect("hop: the browser's back closes the board", gone("game-leaderboard-panel"));
  await expect("hop: and asks", shown("Leave this game?"));
  await expect("hop: without leaving yet", path() === "/games/hop");
  await page.getByRole("button", { name: "Continue", exact: true }).last().click();
  await page.getByText("Leave this game?").first().waitFor({ state: "hidden" });
  // Leave game after Play on Flap's board goes to Flap.
  await playFlap();
  await shown("Leave this game?");
  await page.getByRole("button", { name: "Leave game", exact: true }).last().click();
  await expect("hop: Leave game goes to Flap", page.waitForURL(/\/games\/flappy/, { timeout: 10_000 }).then(() => true, () => false));
  await expect("flappy: a fresh game, before a run", shown(/to start/i));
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

#!/usr/bin/env node
// The leaderboard is one menu everywhere, the arcade's, and leaving it goes
// back where you came from. Driven with Flap (left alone it falls at once):
// - From the arcade in the World: game over, Leaderboard shows the menu over
//   the game, on Flap's board; its back arrow leaves the game, back to the
//   World with the arcade open.
// - From the Games screen: the same, back to the Games list.
// - The Games screen's trophy turns the screen over to the menu (no new
//   route); Play on a board goes into the game, and leaving the game comes
//   back to that board.
// - Offline, the menu over a game still opens, says so, and its Play starts
//   a new run.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-leaderboard-in-game";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const RUN_MS = 120_000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
page.setDefaultTimeout(TIMEOUT_MS);

const failures = [];
const id = (testId) => page.getByTestId(testId).first();
const seen = (testId, timeout = 20_000) => id(testId).waitFor({ timeout }).then(() => true, () => false);
const path = () => new URL(page.url()).pathname;
// A panel has settled: fully shown, and in the same place two frames running.
const settled = (testId) =>
  page.waitForFunction((tid) => {
    const el = document.querySelector(`[data-testid="${tid}"]`);
    if (!el) return false;
    const key = JSON.stringify(el.getBoundingClientRect());
    const still = window.__settled?.[tid] === key && getComputedStyle(el).opacity === "1";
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

// In Flap, a tap starts the run and it falls to the ground on its own.
const playToGameOver = async () => {
  const area = id("game-play-area");
  await area.waitFor();
  await page.getByText(/to start/i).first().waitFor();
  const box = await area.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await id("game-over").waitFor({ timeout: RUN_MS });
};
const openLeaderboardFromGameOver = async (where) => {
  await page.getByRole("button", { name: "Leaderboard", exact: true }).first().click();
  await expect(`${where}: the game-over card's Leaderboard shows the arcade's menu`, seen("leaderboard-screen"));
  await expect(`${where}: on Flap's board`, page.getByTestId("leaderboard-title").first().textContent().then((t) => t === "Flap"));
  await expect(`${where}: over the game, not on a route of its own`, /\/games\/flappy/.test(path()));
};

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  // From the arcade: back from the leaderboard leaves the game, to the arcade.
  await page.goto(`${BASE}/world?sheet=arcade`);
  await id("world-arcade").waitFor();
  await id("world-stage").waitFor();
  await id("games-open-flappy").click();
  await page.waitForURL(/\/games\/flappy/);
  await playToGameOver();
  await openLeaderboardFromGameOver("arcade");
  // The game waits behind the menu: Space, Flap's restart key, does nothing to it.
  await page.keyboard.press(" ");
  await frames(30);
  await expect("arcade: the game behind the menu takes no keys (Space doesn't restart it)", id("game-over").count().then((n) => n > 0));
  await settled("leaderboard-screen");
  await page.screenshot({ path: `${OUT}/arcade-game-leaderboard.png` });
  await id("leaderboard-back").click();
  await page.waitForURL(/\/world/);
  await expect("arcade: back from the leaderboard leaves the game, to the World with the arcade open", seen("games-open-flappy"));
  await expect("arcade: the World is there behind it", seen("world-stage"));
  await expect("arcade: the arcade is still open once the World shows", id("games-open-flappy").isVisible());
  await settled("world-arcade");
  await page.screenshot({ path: `${OUT}/arcade-after-leaderboard-back.png` });

  // From the Games screen: the same, back to the Games list.
  await page.goto(`${BASE}/games`);
  await id("games-open-flappy").click();
  await page.waitForURL(/\/games\/flappy/);
  await playToGameOver();
  await openLeaderboardFromGameOver("Games screen");
  await id("leaderboard-back").click();
  await page.waitForURL((url) => url.pathname === "/games");
  await expect("Games screen: back from the leaderboard leaves the game, to the Games list", seen("games-open-flappy"));

  // The Games screen's trophy: the same menu, in place; Play from a board and back lands on that board.
  await id("games-open-leaderboard").click();
  await expect("Games screen: the trophy shows the arcade's menu, on the hub", seen("leaderboard-hub"));
  await expect("Games screen: without a route of its own", path() === "/games");
  await page.screenshot({ path: `${OUT}/games-screen-hub.png` });
  await id("leaderboard-hub-flappy").click();
  await expect("Games screen: a hub row opens its board", seen("leaderboard-page-flappy"));
  await id("leaderboard-play").click();
  await page.waitForURL(/\/games\/flappy/);
  const back = page.getByLabel("Back to the games").first();
  await back.waitFor({ timeout: RUN_MS });
  await back.click();
  await page.waitForURL((url) => url.pathname === "/games");
  await expect("Games screen: leaving a game played from a board comes back to that board", seen("leaderboard-page-flappy"));
  await id("leaderboard-back").click();
  await expect("Games screen: back from a board is the hub", seen("leaderboard-hub"));
  await id("leaderboard-back").click();
  await expect("Games screen: back from the hub is the Games list", seen("games-menu"));

  // Offline: the menu over a game still opens, says why there's no board, and Play starts a new run.
  await id("games-open-flappy").click();
  await page.waitForURL(/\/games\/flappy/);
  await playToGameOver();
  await page.context().setOffline(true);
  await openLeaderboardFromGameOver("offline");
  await expect("offline: the board says you're offline", page.getByTestId("leaderboard-screen").getByText("You're offline").first().waitFor({ timeout: 10_000 }).then(() => true, () => false));
  await settled("leaderboard-screen");
  await page.screenshot({ path: `${OUT}/offline-leaderboard.png` });
  await id("leaderboard-play").click();
  await expect("offline: Play starts a new run of the game", page.getByText(/to start/i).first().waitFor({ timeout: 10_000 }).then(() => true, () => false));
  await expect("offline: and the leaderboard has gone", id("leaderboard-screen").isHidden());
  await page.context().setOffline(false);
} catch (error) {
  failures.push(failureLine(error));
  await page.screenshot({ path: `${OUT}/failed-error.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "The leaderboard is the arcade's menu from a game, the Games screen and offline; back from it over a game leaves the game to where it was opened."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

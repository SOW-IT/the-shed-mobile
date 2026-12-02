#!/usr/bin/env node
// Bot at the Café tables, offline, in Four in a Row, Tic-tac-toe, Dots and
// Boxes and Five in a Row (Reversi, Mancala and Memory Match have their own checks).
// Screenshots each game part way through against Bot at iPhone SE and Pro
// Max sizes, then, with the connection off, opens Café Games from the
// offline games list, picks Bot, sees every game offered, and in each game
// makes a move and sees Bot reply.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { pauseClock } from "../../lib/pageClock.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-cafe-bot";
const seedFile = arg("seed");
const seed = seedFile ? JSON.parse(readFileSync(seedFile, "utf8")) : null;
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const SIZES = [
  ["se", { width: 320, height: 568 }],
  ["promax", { width: 430, height: 932 }],
];
// Each game, and the move to make in it: a column, a square, a line, a point.
const GAMES = [
  ["fourInARow", "cafe-col-3"],
  ["ticTacToe", "cafe-cell-4"],
  ["dotsAndBoxes", "cafe-line-0"],
  ["fiveInARow", "cafe-point-84"],
];
const EVERY_GAME = ["fourInARow", "ticTacToe", "dotsAndBoxes", "fiveInARow", "reversi", "mancala", "memoryMatch"];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

const run = async (page, work) => {
  const id = (testId) => page.getByTestId(testId).first();
  const shows = (locator, timeout = 10_000) => locator.waitFor({ timeout }).then(() => true, () => false);
  const expect = async (what, ok) => {
    if (!(await ok)) {
      failures.push(what);
      await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
    }
  };
  // The boards' own touch handling sits over their squares, so tap where they are.
  const tap = async (testId) => {
    const box = await id(testId).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  const turnSays = (words, timeout = 5_000) => page.getByTestId("cafe-local-turn").getByText(words, { exact: true }).waitFor({ timeout }).then(() => true, () => false);
  const text = async (testId) => (await id(testId).textContent())?.trim() ?? "";
  await work({ id, shows, expect, tap, text, turnSays });
};

const signIn = async (page) => {
  if (!seed) return;
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
};

try {
  for (const [name, viewport] of SIZES) {
    const page = await browser.newPage({ ...PINNED, viewport, reducedMotion: "reduce" });
    page.setDefaultTimeout(TIMEOUT_MS);
    await signIn(page);
    await run(page, async ({ id, shows, expect, text }) => {
      for (const [kind] of GAMES) {
        const preview = `${kind}-bot`;
        await page.goto(`${BASE}/games/cafe?preview=${preview}`);
        await expect(`${name} ${preview}: the board shows`, shows(id(`cafe-board-${kind}`), 30_000));
        await expect(`${name} ${preview}: Bot takes the second seat`, Promise.resolve((await text("cafe-local-name-b")) === "Bot"));
        await expect(`${name} ${preview}: it's your turn`, Promise.resolve((await text("cafe-local-turn")) === "Your turn"));
        const box = await id(`cafe-board-${kind}`).boundingBox();
        await expect(`${name} ${preview}: the board fits the width`, Promise.resolve(box !== null && box.x >= 0 && box.x + box.width <= viewport.width));
        await page.screenshot({ path: `${OUT}/${name}-${preview}.png`, fullPage: true });
      }
    });
    await page.close();
  }

  const page = await browser.newPage({ ...PINNED, viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(TIMEOUT_MS);
  await signIn(page);
  await run(page, async ({ id, shows, expect, tap, text, turnSays }) => {
    // The offline games are fetched a moment after the app is up
    // (usePreloadOfflineGames); go offline before that and they "didn't
    // load". So wait until they've fully downloaded (requestfinished, not
    // just the response's headers), then go offline.
    const gamesLoaded = page.waitForEvent("requestfinished", { predicate: (request) => request.url().includes("OfflineGames"), timeout: 120_000 });
    await page.goto(`${BASE}/`);
    const response = await (await gamesLoaded).response();
    if (!response?.ok()) throw new Error(`the offline games didn't download (${response?.status() ?? "no response"})`);
    // Offline, Café Games opens from the offline games list.
    await page.context().setOffline(true);
    // The app notices the connection go, and offers the offline games.
    await id("offline-pill").waitFor({ timeout: 30_000 });
    await id("offline-pill").click();
    await id("games-open-cafe").click();
    await id("cafe-local-picker-card").waitFor();
    // Bot replies on a timer (BOT_THINK_MS); the clock is held around each
    // move so "Bot's turn" can't pass before it's looked for. It's taken
    // over only now: the offline games open in a modal that doesn't settle
    // under a fake clock, and Bot's timer is only set once a game is on.
    await page.clock.install();
    await id("cafe-local-vs-bot").click();
    await expect("offline: Bot takes the second seat", Promise.resolve((await text("cafe-local-name-b")) === "Bot"));
    for (const kind of EVERY_GAME) await expect(`offline: ${kind} is offered against Bot`, shows(id(`cafe-local-${kind}`), 2_000));
    await page.screenshot({ path: `${OUT}/offline-picker.png` });
    for (const [kind, move] of GAMES) {
      await id(`cafe-local-${kind}`).click();
      await id(`cafe-board-${kind}`).waitFor();
      await expect(`offline ${kind}: you go first`, turnSays("Your turn"));
      await pauseClock(page, 100);
      await tap(move);
      await expect(`offline ${kind}: after my move it's Bot's`, turnSays("Bot's turn"));
      await page.clock.runFor(2_000);
      await expect(`offline ${kind}: Bot replies`, turnSays("Your turn"));
      await page.clock.resume();
      await page.screenshot({ path: `${OUT}/offline-${kind}.png` });
      await page.getByRole("button", { name: "Go back", exact: true }).first().click();
      await expect(`offline ${kind}: Back mid-game asks first`, shows(page.getByText("This game ends if you leave.").first()));
      await page.getByRole("button", { name: "Leave", exact: true }).last().click();
      await expect(`offline ${kind}: Leave goes back to the picker`, shows(id("cafe-local-picker-card")));
    }
    await page.context().setOffline(false);
  });
  await page.close();
} catch (error) {
  // The first line says what timed out; the call log's "waiting for" line says on what.
  const lines = String(error).split("\n");
  failures.push([lines[0], lines.find((line) => line.includes("waiting for"))?.trim()].filter(Boolean).join(" "));
  for (const open of browser.contexts().flatMap((context) => context.pages())) await open.screenshot({ path: `${OUT}/failed-error.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Café Bot: Four in a Row, Tic-tac-toe, Dots and Boxes and Five in a Row each show part way through against Bot at iPhone SE and Pro Max sizes; offline, every game is offered against Bot, and in each a move plays and Bot replies."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

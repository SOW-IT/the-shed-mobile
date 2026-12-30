#!/usr/bin/env node
// An offline game keeps going when the connection comes back. Signed in,
// with the connection off, every game that fetches its drawing is ready to
// start; then opens a game from the offline games and starts a run; with the
// connection back, the same game is still there (the very same play area, not
// a new one), the "Online" note shows at the top, and back in the menu it says
// you're back online. Its back button then leads into the app.
import { chromium } from "playwright";
import { offlineGamesLoaded } from "../../lib/offlineGames.mjs";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { BASE, finish, outFolder, readSeed, signInAs } from "../../lib/webCheck.mjs";

const OUT = outFolder("check-offline-back-online");
const seed = readSeed();
const TIMEOUT_MS = 60_000;

const browser = await chromium.launch();
const page = await browser.newPage({ ...PINNED, viewport: { width: 390, height: 844 } });
page.setDefaultTimeout(TIMEOUT_MS);

const failures = [];
const id = (testId) => page.getByTestId(testId).first();
const shows = (locator, timeout = 30_000) => locator.waitFor({ timeout }).then(() => true, () => false);
const expect = async (what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

try {
  await signInAs(page, seed.people.admin);
  // The offline games are fetched a moment after the app is up
  // (usePreloadOfflineGames): wait until they've fully downloaded, then go offline.
  const gamesLoaded = offlineGamesLoaded(page);
  await page.goto(`${BASE}/`);
  await gamesLoaded;

  await page.context().setOffline(true);
  await id("offline-pill").click();
  await expect("offline: the games say you're offline", shows(id("offline-notice")));
  await page.screenshot({ path: `${OUT}/offline-menu.png` });

  // These fetch their drawing on its own (gameArt.ts): without it they say they couldn't load, and can't start.
  for (const game of ["snakes", "crossing", "chase", "slicer"]) {
    await id(`games-open-${game}`).click();
    await expect(`offline: ${game} is ready to start`, shows(page.getByText(/, to start$/).first()));
    await page.getByRole("button", { name: "Back to the games", exact: true }).first().click();
  }

  // Stack: a tap starts the run, and left alone it keeps swinging.
  await id("games-open-stack").click();
  const area = id("game-play-area");
  await area.waitFor();
  const box = await area.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  // Marks this play area, to tell it from a new one after the connection returns.
  await area.evaluate((element) => element.setAttribute("data-offline-run", "1"));
  await page.screenshot({ path: `${OUT}/offline-game.png` });

  await page.context().setOffline(false);
  await expect("online mid-game: the Online note shows at the top", shows(id("online-banner")));
  await expect(
    "online mid-game: the game is the same one, not left or started again",
    page.locator('[data-testid="game-play-area"][data-offline-run="1"]').count().then((n) => n === 1)
  );
  await expect("online mid-game: still in the offline games, not the app", shows(id("game-play-area"), 2_000));
  await page.screenshot({ path: `${OUT}/online-game.png` });

  await page.getByRole("button", { name: "Back to the games", exact: true }).first().click();
  // A run under way asks first.
  const leave = page.getByRole("button", { name: "Leave game", exact: true }).last();
  if (await shows(leave, 3_000)) await leave.click();
  await expect("online, back in the menu: it says you're back online", shows(id("online-notice")));
  await expect("online, back in the menu: it no longer says you're offline", id("offline-notice").count().then((n) => n === 0));
  await page.screenshot({ path: `${OUT}/online-menu.png` });

  await id("games-back").click();
  await expect("leaving the games lands in the app", id("games-menu").waitFor({ state: "detached", timeout: 10_000 }).then(() => true, () => false));
  await page.screenshot({ path: `${OUT}/app-after.png` });
} catch (error) {
  // The first line says what timed out; the call log's "waiting for" line says on what.
  const lines = String(error).split("\n");
  failures.push([lines[0], lines.find((line) => line.includes("waiting for"))?.trim()].filter(Boolean).join(" "));
  await page.screenshot({ path: `${OUT}/failed-error.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Offline back online: Snakes, Crossing, Dash and Slicer are ready to start offline, a Stack run started offline is the same run once the connection returns, the Online note shows, the menu says you're back online, and its back button leads into the app.");

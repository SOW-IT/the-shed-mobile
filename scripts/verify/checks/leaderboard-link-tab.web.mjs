#!/usr/bin/env node
// A link to the Leaderboard while it's open opens the linked game's board. The
// Leaderboard opens on its hub (every game on one list), then the URL changes
// to ?game=runner and ?game=glider in place (history.pushState and a popstate
// event, which is how the app's linking hears a link), as a "just beat you"
// push does on a phone. Each time the board, its title and its Play button
// follow. A link straight to a game's board opens it without the hub.
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { BASE, finish, outFolder, readSeed, signInAs } from "../../lib/webCheck.mjs";

const OUT = outFolder("check-leaderboard-link-tab");
const seed = readSeed();
const TIMEOUT_MS = 60_000;

const LINKS = [
  { game: "runner", play: "Play Mystic Man" },
  { game: "glider", play: "Play Swoop" },
];

const browser = await chromium.launch();
const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
page.setDefaultTimeout(TIMEOUT_MS);
const failures = [];
// The board in view is the open one.
const onScreen = (text, timeout) =>
  page
    .waitForFunction(
      (wanted) =>
        [...document.querySelectorAll("div, span, button, [aria-label]")].some((el) => {
          // A leaf whose text is it, or a button named it (Play shows "Play" and is named "Play Mystic Man").
          const named = el.getAttribute("aria-label") === wanted;
          if (!named && (el.childElementCount > 0 || el.textContent?.trim() !== wanted)) return false;
          const box = el.getBoundingClientRect();
          return box.width > 0 && box.left >= 0 && box.right <= window.innerWidth + 1;
        }),
      text,
      { timeout }
    )
    .then(() => true, () => false);

try {
  await signInAs(page, seed.people.admin);
  await page.goto(`${BASE}/games/leaderboard`);
  const hub = await page.getByTestId("leaderboard-hub").first().waitFor({ timeout: 30_000 }).then(() => true, () => false);
  if (!hub) throw new Error("the Leaderboard didn't open on its hub");
  await page.screenshot({ path: `${OUT}/leaderboard-open.png` });
  for (const { game, play } of LINKS) {
    await page.evaluate((url) => {
      window.history.pushState(null, "", url);
      window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    }, `/games/leaderboard?game=${game}`);
    const followed = await onScreen(play, 10_000);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/leaderboard-linked-${game}.png` });
    if (!followed) failures.push(`?game=${game} while the Leaderboard is open: "${play}" never showed, the board stayed where it was`);
    const title = await page.getByTestId("leaderboard-title").first().textContent();
    if (`Play ${title}` !== play) failures.push(`?game=${game}: the title says "${title}", not the game`);
  }
  // A link opened cold goes straight to the game's board.
  await page.goto(`${BASE}/games/leaderboard?game=hop`);
  if (!(await onScreen("Play Hop", 30_000))) failures.push("a link to ?game=hop didn't open Hop's board directly");
  if ((await page.getByTestId("leaderboard-hub").count()) > 0) failures.push("a link to ?game=hop showed the hub, not the board");
  await page.screenshot({ path: `${OUT}/leaderboard-direct-hop.png` });
} catch (error) {
  failures.push(failureLine(error));
  await page.screenshot({ path: `${OUT}/failed.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Leaderboard links: the Leaderboard opens on its hub; with it open, ?game=runner opens Mystic Man's board and ?game=glider opens Swoop's; ?game=hop opened cold goes straight to Hop's board.");

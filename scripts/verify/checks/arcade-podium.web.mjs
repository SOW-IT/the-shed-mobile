#!/usr/bin/env node
// The arcade over the World and the leaderboard's podium, driven: the panel
// opens over the live World and stays while you walk, a game goes full screen
// and leaving it (its Back, or the browser's) comes back to the World with the
// arcade still open, on the games or the board you pressed Play on, while a
// game opened from the Games list or by its link goes back to the Games list.
// The panel's trophy turns it
// over to the leaderboard (the hub, then a board with its podium) without
// leaving the World, with a back arrow to the games. In the Garden, tapping the
// arcade walks you there and opens it, and walking away closes it. Also the Games list's coins
// and who's playing.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-arcade-podium";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
page.setDefaultTimeout(TIMEOUT_MS);

const failures = [];
const id = (testId) => page.getByTestId(testId).first();
const shown = (testId) => id(testId).isVisible();
const expect = async (what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};
// The test backend's address, from the socket the app opens to it.
let backend = null;
page.on("websocket", (ws) => {
  const url = new URL(ws.url());
  if (url.pathname.endsWith("/sync")) backend = `http://${url.host}`;
});
// Walks you to exact spots on the ground, as a tap on them would: no tap is that exact.
const walkTo = async (toX, toZ) => {
  const token = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find((key) => key.startsWith("__convexAuthJWT_"))));
  const reply = await fetch(`${backend}/api/mutation`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ path: "world:move", args: { toX, toZ }, format: "json" }),
  }).then((r) => r.json());
  if (reply.status !== "success" || !reply.value.ok) throw new Error(`couldn't walk to ${toX}, ${toZ}: ${JSON.stringify(reply)}`);
};
// Waits until your figure is this far from the arcade's cabinet, on screen.
const awayFromCabinet = (least, most) =>
  page
    .waitForFunction(
      ([from, to]) => {
        const middle = (el) => {
          const box = el?.getBoundingClientRect();
          return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        };
        const me = middle(document.querySelector('[data-testid="world-me"]'));
        const cabinet = middle(document.querySelector('[aria-label="Arcade"]'));
        if (!me || !cabinet) return false;
        const apart = Math.hypot(me.x - cabinet.x, me.y - cabinet.y);
        return apart >= from && apart < to;
      },
      [least, most],
      { timeout: 20_000 }
    )
    .then(() => true, () => false);
const openArcade = async () => {
  await page.goto(`${BASE}/world?sheet=arcade`);
  await id("world-arcade").waitFor();
  await id("world-stage").waitFor();
};

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  // The Games list: coins next to the Leaderboard, and who's playing.
  await page.goto(`${BASE}/games`);
  await id("games-open-runner").waitFor();
  await id("games-coins").waitFor({ timeout: 20_000 }).catch(() => {});
  await expect("the Games list shows your coins", shown("games-coins"));
  await id("games-playing-runner").waitFor({ timeout: 20_000 }).catch(() => {});
  await expect("the Games list shows who's playing Mystic Man", shown("games-playing-runner"));
  await page.screenshot({ path: `${OUT}/games-list.png` });
  // Only a game opened from the arcade goes back to it: one opened from the
  // Games list goes back to the list, and one opened by its link (nothing
  // behind it) to the Games list too.
  const leaveGame = async () => {
    const back = page.getByLabel("Back to the games").first();
    await back.waitFor({ timeout: 120_000 });
    await back.click();
    await page.waitForURL((url) => url.pathname === "/games");
  };
  await id("games-open-runner").click();
  await page.waitForURL(/\/games\/runner/);
  await leaveGame();
  await expect("a game opened from the Games list goes back to the list", id("games-open-runner").waitFor({ timeout: 20_000 }).then(() => true, () => false));
  await page.goto(`${BASE}/games/runner`);
  await leaveGame();
  await expect("a game opened by its link goes back to the Games list", (async () => !(await shown("world-stage")))());

  // Start on the Garden's Café pad, away from the arcade: home, then back,
  // since a trip to the Garden lands you on the pad. A run ends by the arcade,
  // and in reach of it the panel is the one that closes when you walk off, so
  // a second run straight after failed the walk below.
  const travel = async (entry, place) => {
    await id("world-title").click();
    await id("world-menu").waitFor();
    const go = page.getByTestId(`world-menu-${entry}`);
    if ((await go.count()) > 0) await go.click();
    else await id("world-menu-close").click();
    await page.waitForFunction((want) => new RegExp(want, "i").test(document.querySelector('[data-testid="world-title"]')?.textContent ?? ""), place, { timeout: 30_000 });
  };
  await page.goto(`${BASE}/world`);
  await id("world-title").waitFor();
  await travel("home", "home");
  await travel("garden", "garden");

  // The arcade over the World, which keeps going: opened from a link in the
  // Garden, away from the arcade, it walks you over to a spot there
  // (arcadeSpots.ts), so others see you at it, and stays open as you go.
  await openArcade();
  await expect("the arcade shows who's playing", id("games-playing-runner").waitFor({ timeout: 20_000 }).then(() => true, () => false));
  const cabinet = await page.getByLabel("Arcade", { exact: true }).first().boundingBox();
  const walkedOver = page
    .waitForFunction(
      ([x, y]) => {
        const me = document.querySelector('[data-testid="world-me"]')?.getBoundingClientRect();
        return me !== undefined && Math.hypot(me.x + me.width / 2 - x, me.y + me.height / 2 - y) < 160;
      },
      [cabinet.x + cabinet.width / 2, cabinet.y + cabinet.height / 2],
      { timeout: 20_000 }
    )
    .then(() => true, () => false);
  await expect("the arcade link walks you over to the arcade", walkedOver);
  await expect("the arcade stays open as you walk there", shown("world-arcade"));
  await page.screenshot({ path: `${OUT}/arcade-panel.png` });

  // The same from a Garden arrival spot that's 0.05 from one of the arcade's
  // overflow spots: being that near one isn't being at the arcade. Opening it
  // from there used to leave you standing on the path.
  // The World is opened afresh first: the arcade's own walk may still be on its
  // way to the server, and would land after this one.
  await page.goto(`${BASE}/world`);
  await id("world-me").waitFor({ state: "attached" });
  await walkTo(0, 5.6);
  await expect("you start on the path, away from the arcade", awayFromCabinet(140, 240));
  await openArcade();
  await expect("the arcade link walks you over from an arrival spot beside an overflow spot", awayFromCabinet(0, 100));
  await page.screenshot({ path: `${OUT}/arcade-link-from-arrival-spot.png` });

  // A game goes full screen; leaving it comes back to the World.
  await id("games-open-runner").click();
  await page.waitForURL(/\/games\/runner/);
  const back = page.getByLabel("Back to the games").first();
  await back.waitFor({ timeout: 120_000 });
  await page.screenshot({ path: `${OUT}/game.png` });
  await back.click();
  await page.waitForURL(/\/world/);
  await id("world-stage").waitFor();
  await page.waitForTimeout(1_000);
  await expect("leaving the game comes back to the World with the arcade open on its games", (async () => (await shown("world-arcade")) && (await shown("games-open-runner")))());
  await page.screenshot({ path: `${OUT}/back-in-world.png` });
  // The browser's back from a game does the same.
  await id("games-open-runner").click();
  await page.waitForURL(/\/games\/runner/);
  await page.getByLabel("Back to the games").first().waitFor({ timeout: 120_000 });
  await page.goBack();
  await page.waitForURL(/\/world/);
  await expect("the browser's back from a game comes back to the arcade", id("games-open-runner").waitFor({ timeout: 20_000 }).then(() => true, () => false));

  // The trophy turns the panel over to the leaderboard, in the World: the
  // hub, a board with its podium, and back to the games.
  await id("games-open-leaderboard").click();
  await expect("the trophy opens the leaderboard's hub in the panel", id("leaderboard-hub").waitFor({ timeout: 20_000 }).then(() => true, () => false));
  await expect("the leaderboard opens over the World, not instead of it", (async () => /\/world/.test(page.url()) && (await shown("world-stage")))());
  await page.screenshot({ path: `${OUT}/arcade-hub.png` });
  await id("leaderboard-hub-runner").click();
  await id("leaderboard-podium").waitFor({ timeout: 30_000 }).catch(() => {});
  for (const step of [1, 2, 3]) await expect(`the podium has its step ${step}`, shown(`podium-step-${step}`));
  await expect("the podium is inside the arcade panel", page.getByTestId("world-arcade").getByTestId("leaderboard-podium").first().isVisible());
  await page.screenshot({ path: `${OUT}/podium.png` });
  // Play on a board goes into that game, and leaving it comes back to the board.
  await page.getByTestId("world-arcade").getByTestId("leaderboard-play").first().click();
  await page.waitForURL(/\/games\/runner/);
  const boardBack = page.getByLabel("Back to the games").first();
  await boardBack.waitFor({ timeout: 120_000 });
  await boardBack.click();
  await page.waitForURL(/\/world/);
  await expect("leaving a game played from a board comes back to that board", id("leaderboard-podium").waitFor({ timeout: 20_000 }).then(() => true, () => false));
  await page.screenshot({ path: `${OUT}/back-to-board.png` });
  await id("games-panel-back").click();
  await expect("back from the board is the hub", id("leaderboard-hub").waitFor({ timeout: 10_000 }).then(() => true, () => false));
  await id("games-panel-back").click();
  await expect("back from the hub is the arcade's games", id("games-open-runner").waitFor({ timeout: 10_000 }).then(() => true, () => false));
  await expect("the arcade is still open", shown("world-arcade"));

  // Tapping the arcade walks you to it and opens its games; walking away
  // from it closes them, and tapping it again opens them again. The Chapel
  // check before this one leaves you in the Chapel, so go to the Garden first.
  await id("world-arcade-close").click();
  await id("world-arcade").waitFor({ state: "hidden" });
  await id("world-title").click();
  await id("world-menu").waitFor();
  const toGarden = page.getByTestId("world-menu-garden");
  if ((await toGarden.count()) > 0) await toGarden.click();
  else await id("world-menu-close").click();
  await page.waitForFunction(() => /garden/i.test(document.querySelector('[data-testid="world-title"]')?.textContent ?? ""), null, { timeout: 30_000 });
  const tapArcade = async () => {
    // The World's tap targets are labelled views over the stage, like the Chapel's lectern.
    const arcade = page.getByLabel("Arcade", { exact: true }).first();
    await arcade.waitFor({ state: "attached" });
    const at = await arcade.boundingBox();
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    return id("world-arcade").waitFor({ timeout: 20_000 }).then(() => true, () => false);
  };
  await expect("tapping the arcade walks you there and opens its games", tapArcade());
  await page.waitForTimeout(1_000);
  await page.screenshot({ path: `${OUT}/arcade-in-range.png` });
  // A few steps to your right and back, clear of the Chapel's pad at the front.
  const farStage = await id("world-stage").boundingBox();
  const me = await id("world-me").boundingBox();
  // Timed in the page, from the tap to the frame the games start closing
  // (they stop taking taps, then animate out like the close button): they
  // close as you set off, not once you're out of reach (about 0.7s of walking).
  // The watch starts on the tap, with the games still taking taps.
  const takingTaps = await page.evaluate(() => {
    const panel = document.querySelector('[data-testid="world-arcade"]');
    window.__arcadeClose = {};
    if (panel === null || getComputedStyle(panel).pointerEvents === "none") return false;
    addEventListener("pointerdown", () => {
      window.__arcadeClose.tap = performance.now();
      const watch = () => {
        const shown = document.querySelector('[data-testid="world-arcade"]');
        if (shown === null || getComputedStyle(shown).pointerEvents === "none") window.__arcadeClose.gone = performance.now();
        else requestAnimationFrame(watch);
      };
      watch();
    }, { capture: true, once: true });
    return true;
  });
  await expect("by the arcade, its games are open before the tap away", takingTaps);
  // Where to tap to walk away: on the lawn, clear of the open games list
  // (which grows with each game; an eighth reached the old spot) and above
  // the band under the chat bar (it takes touches before the ground does).
  // Measured once the list has finished opening (it grows in from 94%).
  const awayPoint = async (from) => {
    const wantedX = from.x + from.width / 2 + farStage.width * 0.35;
    const wantedY = from.y + from.height / 2 - 60;
    await page.waitForFunction(() => {
      const panel = document.querySelector('[data-testid="world-arcade"]');
      if (panel === null) return true;
      const style = getComputedStyle(panel);
      return style.opacity === "1" && (style.transform === "none" || style.transform === "matrix(1, 0, 0, 1, 0, 0)");
    }, null, { timeout: 10_000 }).catch(() => {});
    const panel = await id("world-arcade").boundingBox().catch(() => null);
    if (!panel) return { x: wantedX, y: wantedY };
    const band = await id("world-under-chat").boundingBox().catch(() => null);
    const floor = (band ? band.y : farStage.y + farStage.height) - 24;
    const below = Math.max(wantedY, panel.y + panel.height + 24);
    if (below <= floor) return { x: wantedX, y: below };
    // No room below the list: beside it, on the right.
    return { x: Math.min(farStage.x + farStage.width - 24, Math.max(wantedX, panel.x + panel.width + 24)), y: Math.min(wantedY, floor) };
  };
  const away = await awayPoint(me);
  await page.mouse.click(away.x, away.y);
  await expect("walking away from the arcade closes its games", id("world-arcade").waitFor({ state: "hidden", timeout: 15_000 }).then(() => true, () => false));
  const closedIn = await page.evaluate(() => window.__arcadeClose.gone - window.__arcadeClose.tap);
  console.log(`  the arcade's games started closing ${Math.round(closedIn)}ms after the tap away`);
  await expect(`walking away closes the games as you set off (took ${Math.round(closedIn)}ms)`, Number.isFinite(closedIn) && closedIn >= 0 && closedIn < 300);
  await page.waitForTimeout(1_500);
  await page.screenshot({ path: `${OUT}/arcade-walked-away.png` });
  await expect("back at the arcade, a tap opens its games again", tapArcade());
  // Leave standing away from the arcade. The World remembers where you stood, and a run that starts
  // beside the arcade has its panel close on the first walk ("the arcade stays open while you walk"
  // failed one run in three when this check ran three times in a row).
  const end = await id("world-me").boundingBox();
  const last = await awayPoint(end);
  await page.mouse.click(last.x, last.y);
  // The server has where the walk ends as it starts, so there's nothing more to wait for.
  await expect("walking away again closes the games", id("world-arcade").waitFor({ state: "hidden", timeout: 15_000 }).then(() => true, () => false));
} catch (error) {
  failures.push(failureLine(error));
  await page.screenshot({ path: `${OUT}/failed-error.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Arcade and podium: coins and who's playing on the Games list; the arcade over the World stays while you walk; a game and back to the World; the leaderboard's hub and podium inside the arcade and back to its games; walking away from the arcade closes it."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

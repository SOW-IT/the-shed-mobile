#!/usr/bin/env node
// The leaderboard hub, at an iPhone SE's size and a Pro Max's: the Leaderboard
// opens on one list of every game (its leader, your place, and whether its
// coins are paying yet), a row opens that game's board, a swipe or a tap on a
// game's logo moves between games, and back is the hub. The same hub and boards
// open inside the World's arcade panel from its trophy, with the World still
// behind. Signed out there is no hub: one line and Sign in (guest-games has the rest).
//
// It takes its screenshots of the Leaderboard and the arcade before it checks
// anything, so a run against the base (verify --before) leaves the same
// pictures of how they looked.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-leaderboard-hub";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;

const SIZES = [
  { name: "se", viewport: { width: 375, height: 667 } },
  { name: "pro-max", viewport: { width: 440, height: 956 } },
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

const signIn = async (page) => {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
};

// Ready for a screenshot: the fonts are in and what just changed has been drawn.
const painted = (page) =>
  page.evaluate(() => document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))));

for (const size of SIZES) {
  const context = await browser.newContext({ ...PINNED, viewport: size.viewport, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  // A Mac browser with touch looks like an iPad, so the page's first load tries to open the app and then
  // goes to the App Store (src/app/+html.tsx), aborting the next goto. Record that it has already tried.
  await page.addInitScript(() => sessionStorage.setItem("shedAppBounce", "1"));
  const id = (testId) => page.getByTestId(testId).first();
  const text = (testId) => id(testId).textContent({ timeout: 10_000 }).then((t) => t ?? "", () => "");
  const shot = (name) => page.screenshot({ path: `${OUT}/leaderboard-hub-${size.name}-${name}.png` });
  const expect = async (what, ok) => {
    if (!(await ok)) {
      failures.push(`${size.name}: ${what}`);
      await shot(`failed-${failures.length}`);
    }
  };
  const seen = (testId, timeout = 15_000) => id(testId).waitFor({ timeout }).then(() => true, () => false);
  const settle = () => painted(page);

  try {
    await signIn(page);

    // The pictures, whatever the Leaderboard looks like in this tree.
    await page.goto(`${BASE}/games/leaderboard`);
    await page.getByText("Leaderboard").first().waitFor();
    await page.getByText("5,000").first().waitFor({ timeout: 20_000 }).catch(() => {});
    await settle();
    await shot("1-leaderboard");
    await page.goto(`${BASE}/games/leaderboard?game=runner`);
    await id("leaderboard-podium").waitFor({ timeout: 30_000 }).catch(() => {});
    await settle();
    await shot("2-board");
    await page.goto(`${BASE}/world?sheet=arcade`);
    await id("world-arcade").waitFor();
    await id("world-stage").waitFor();
    await id("games-playing-runner").waitFor({ timeout: 20_000 }).catch(() => {});
    await settle();
    await shot("3-arcade");
    await id("games-open-leaderboard").click();
    await page.getByText("5,000").first().waitFor({ timeout: 20_000 }).catch(() => {});
    await settle();
    await shot("4-arcade-leaderboard");

    // The arcade's games show your place beside your best.
    await page.goto(`${BASE}/world?sheet=arcade`);
    await id("world-arcade").waitFor();
    await page.getByTestId("games-open-runner-place").waitFor({ timeout: 20_000 }).catch(() => {});
    await expect("the arcade's Mystic Man card shows your best at its top right (2,050)", text("games-open-runner-best").then((t) => t === "2,050"));
    await expect("and your place under it, on its own line (31st)", text("games-open-runner-place").then((t) => t === "31st"));
    await expect("an unplayed game's card shows no score", (async () => (await page.getByTestId("games-open-shooter-best").count()) === 0)());
    const cardsBox = async (game) => page.getByTestId(`games-open-${game}`).boundingBox();
    const [first, second] = [await cardsBox("shooter"), await cardsBox("runner")];
    await expect(
      "the games sit two to a row, the same width",
      first !== null && second !== null && Math.abs(first.y - second.y) < 2 && second.x > first.x + first.width - 1 && Math.abs(first.width - second.width) < 2
    );
    await expect("a card is at least 44pt tall", first !== null && first.height >= 44);

    // The trophy turns the panel over to the hub, and the World stays behind.
    await id("games-open-leaderboard").click();
    await expect("the trophy opens the hub inside the arcade panel", seen("world-arcade-leaderboard"));
    await expect("the hub in the panel lists the games", seen("leaderboard-hub-runner"));
    await expect("the World is still there behind the panel", id("world-stage").isVisible());
    await expect("the trophy doesn't leave the World", /\/world/.test(new URL(page.url()).pathname));
    const fits = async () => {
      const panel = await id("world-arcade").boundingBox();
      return panel !== null && panel.x >= 0 && panel.y >= 0 && panel.x + panel.width <= size.viewport.width && panel.y + panel.height <= size.viewport.height;
    };
    await expect("the panel with the hub fits the screen", fits());
    await expect("no sideways scroll with the hub open", page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await id("leaderboard-hub-golf").scrollIntoViewIfNeeded();
    await settle();
    await shot("golf-row");
    await id("leaderboard-hub-golf").click();
    await expect("Mini Golf's row opens its boards in the panel", seen("golf-results-day"));
    await expect("today's hole says how to win it", seen("golf-prize"));
    await settle();
    await shot("golf-today");
    await expect("with the title in the panel", text("leaderboard-title").then((t) => t === "Mini Golf"));
    await expect("and Play for it", id("leaderboard-play").getAttribute("aria-label").then((name) => name === "Play Mini Golf"));
    await page.getByText("18 Holes", { exact: true }).first().click();
    await expect("each course has its board", id("golf-results-day").waitFor({ state: "hidden", timeout: 5_000 }).then(() => true, () => false));
    await expect("the panel with golf's boards fits the screen", fits());
    await expect("golf's empty board says so", page.getByTestId("world-arcade-leaderboard").getByText("No scores yet").last().waitFor({ timeout: 10_000 }).then(() => true, () => false));
    await settle();
    await shot("golf-board");
    await id("world-arcade-leaderboard").waitFor();
    await page.getByRole("button", { name: "Back to the leaderboard" }).first().click();
    // A board in the panel, then back to the hub and back to the games.
    await id("leaderboard-hub-runner").click();
    await expect("a hub row in the panel opens that game's board there", seen("leaderboard-podium", 30_000));
    await expect("the panel's title is the game", page.getByTestId("world-arcade").getByText("Mystic Man", { exact: true }).first().isVisible());
    await expect("the panel with a board fits the screen", fits());
    await settle();
    await shot("5-arcade-board");
    // The list is what you came for: Play sits in the title bar, the podium is small and your best is one row.
    const play = await id("leaderboard-play").boundingBox();
    await expect("Play is in the panel's title bar, a 44pt target", play !== null && play.height >= 44 && play.width >= 44);
    await expect("Play says which game it starts", id("leaderboard-play").getAttribute("aria-label").then((name) => name === "Play Mystic Man"));
    await page.getByTestId("leaderboard-mine-place").waitFor({ timeout: 20_000 }).catch(() => {});
    await expect("your best is one slim row: the score (2,050)", text("leaderboard-mine-score").then((t) => t === "2,050"));
    await expect("and your place as an ordinal (31st)", text("leaderboard-mine-place").then((t) => t === "31st"));
    const rowsInView = () =>
      page.evaluate(() => {
        const sheet = document.querySelector('[data-testid="world-arcade-leaderboard"]')?.getBoundingClientRect();
        if (!sheet) return 0;
        return [...document.querySelectorAll('[data-testid="leaderboard-row"]')].filter((row) => {
          const box = row.getBoundingClientRect();
          return box.height > 0 && box.left >= sheet.left - 1 && box.right <= sheet.right + 1 && box.top >= sheet.top && box.bottom <= sheet.bottom + 1;
        }).length;
      });
    const wanted = size.name === "se" ? 3 : 4;
    const seen_ = await rowsInView();
    await expect(`at least ${wanted} of the list's rows show without scrolling (${seen_})`, seen_ >= wanted);
    if (size.name === "pro-max") {
      // An iPhone 17 Pro's screen, for the four rows the board promises there.
      await page.setViewportSize({ width: 402, height: 874 });
      await settle();
      const onPro = await rowsInView();
      await shot("5b-arcade-board-pro");
      await expect(`at least 4 rows show on a Pro-size screen (${onPro})`, onPro >= 4);
      await page.setViewportSize(size.viewport);
      await settle();
    }
    await expect("the panel shows the row of game logos", seen("leaderboard-logos"));
    await id("leaderboard-logo-flappy").click();
    await expect("tapping Flap's logo in the panel opens Flap's board", seen("leaderboard-page-flappy"));
    await id("games-panel-back").click();
    await expect("back from a board in the panel is the hub", seen("leaderboard-hub"));
    await id("games-panel-back").click();
    await expect("back from the hub in the panel is the games", seen("games-open-runner"));
    await expect("and the hub has gone", (async () => !(await id("leaderboard-hub").isVisible()))());
    await id("world-arcade-close").click();
    await id("world-arcade").waitFor({ state: "hidden" });

    // The screen: the hub's rows.
    await page.goto(`${BASE}/games/leaderboard`);
    await expect("the Leaderboard opens on the hub", seen("leaderboard-hub"));
    await expect("the hub has no board open", (async () => (await page.getByTestId("leaderboard-logos").count()) === 0)());
    await page.getByTestId("leaderboard-hub-leader-score-runner").getByText(/5,000/).first().waitFor({ timeout: 20_000 }).catch(() => {});
    await expect("Mystic Man's row names its leader and their score", Promise.all([text("leaderboard-hub-leader-runner"), text("leaderboard-hub-leader-score-runner")]).then(([who, score]) => /\S/.test(who) && !who.includes("·") && score === "5,000"));
    await page.getByTestId("leaderboard-hub-place-runner").getByText(/You/).first().waitFor({ timeout: 20_000 }).catch(() => {});
    await expect("Mystic Man's row gives your place (You: 31st)", text("leaderboard-hub-place-runner").then((t) => t === "You: 31st"));
    await expect("Shooter's row says you've no score yet", text("leaderboard-hub-place-shooter").then((t) => t === "No score yet"));
    await expect("an empty board's row says so", text("leaderboard-hub-leader-flappy").then((t) => t === "No scores yet"));
    await expect("an empty board's row says its coins wait for 10 players", text("leaderboard-hub-waiting-flappy").then((t) => /^0 of 10 players for coins$/.test(t)));
    await expect("a board with 10 players has no waiting mark", (async () => (await page.getByTestId("leaderboard-hub-waiting-runner").count()) === 0)());
    await expect("no sideways scroll on the hub", page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

    // A row opens the board; the title is the game, and the row of logos lights its own.
    await id("leaderboard-hub-runner").click();
    await expect("a hub row opens that game's board", seen("leaderboard-page-runner"));
    await expect("the board's link is the game's", page.waitForURL(/game=runner/, { timeout: 10_000 }).then(() => true, () => false));
    await expect("the title is the game", text("leaderboard-title").then((t) => t === "Mystic Man"));
    const lit = (game) => page.getByTestId(`leaderboard-logo-${game}`).getAttribute("aria-selected").then((v) => v === "true");
    await expect("Mystic Man's logo is the lit one", lit("runner"));
    await expect("the other logos aren't lit", lit("shooter").then((on) => !on));
    await expect("each logo is named for its game's leaderboard", page.getByTestId("leaderboard-logo-flappy").getAttribute("aria-label").then((v) => v === "Flap leaderboard"));
    await expect("the board keeps its podium", seen("leaderboard-podium", 30_000));

    // A swipe left is the next game; a swipe right comes back.
    const cdp = await context.newCDPSession(page);
    const swipe = async (from, to) => {
      const y = size.viewport.height * 0.6;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from, y }] });
      for (const k of [0.25, 0.5, 0.75, 1]) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from + (to - from) * k, y }] });
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    const w = size.viewport.width;
    // What the page heard of each touch, for the failure message: a swipe the browser took for itself ends in a touchcancel.
    await page.evaluate(() => {
      window.__touches = { touchstart: 0, touchend: 0, touchcancel: 0 };
      for (const type of Object.keys(window.__touches)) document.addEventListener(type, () => (window.__touches[type] += 1), { capture: true, passive: true });
    });
    const heard = () => page.evaluate(() => JSON.stringify(window.__touches));
    await swipe(w * 0.85, w * 0.15);
    const swiped = await seen("leaderboard-page-flappy");
    await expect(`a swipe left opens the next game's board (Flap); the page heard ${await heard()}`, swiped);
    await expect("the title follows the swipe", text("leaderboard-title").then((t) => t === "Flap"));
    await expect("the lit logo follows the swipe", lit("flappy"));
    await settle();
    await shot("6-swiped");
    await swipe(w * 0.15, w * 0.85);
    await expect("a swipe right goes back a game", seen("leaderboard-page-runner"));
    // A tap on a logo jumps straight to that game, however far along it is.
    await id("leaderboard-logo-shooter").click();
    await expect("tapping Shooter's logo opens its board", seen("leaderboard-page-shooter"));
    await expect("the title follows the tap", text("leaderboard-title").then((t) => t === "Shooter"));
    await expect("and so does the lit logo", lit("shooter"));
    await id("leaderboard-logo-hop").click();
    await expect("tapping Hop's logo opens its board", seen("leaderboard-page-hop"));
    await expect("the link follows the tap", page.waitForURL(/game=hop/, { timeout: 10_000 }).then(() => true, () => false));
    const logoBox = await id("leaderboard-logo-hop").boundingBox();
    await expect("the lit logo is on screen", logoBox !== null && logoBox.x >= 0 && logoBox.x + logoBox.width <= size.viewport.width);
    await expect("no sideways scroll on a board", page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    for (const button of [...(await page.getByTestId(/^leaderboard-logo-/).evaluateAll((els) => els.map((el) => el.getAttribute("data-testid")))), "leaderboard-back"]) {
      const box = await id(button).boundingBox();
      await expect(`${button} is a 44pt target (${Math.round(box?.width ?? 0)}×${Math.round(box?.height ?? 0)})`, box !== null && box.width >= 44 && box.height >= 44);
    }

    // Back from a board is the hub; back from the hub leaves.
    await id("leaderboard-back").click();
    await expect("back from a board is the hub", seen("leaderboard-hub"));
    await expect("the hub's link has no game", (async () => !/game=/.test(page.url()))());
    await expect("the hub's title is Leaderboard", text("leaderboard-title").then((t) => t === "Leaderboard"));
  } catch (error) {
    failures.push(`${size.name}: ${failureLine(error)}`);
    await shot("failed-error").catch(() => {});
  } finally {
    await context.close();
  }

  // Signed out: no game, leader or place, only the line that says to sign in.
  const guest = await browser.newContext({ ...PINNED, viewport: size.viewport });
  const page2 = await guest.newPage();
  page2.setDefaultTimeout(TIMEOUT_MS);
  try {
    await page2.goto(`${BASE}/games/leaderboard`);
    await page2.getByTestId("leaderboard-guest").first().waitFor({ timeout: 30_000 }).catch(() => {});
    await painted(page2);
    await page2.screenshot({ path: `${OUT}/leaderboard-hub-${size.name}-7-signed-out.png` });
    const note = (what, ok) => {
      if (!ok) failures.push(`${size.name}, signed out: ${what}`);
    };
    note("it says to sign in", await page2.getByTestId("leaderboard-guest").first().isVisible());
    note("there's no hub", (await page2.getByTestId("leaderboard-hub").count()) === 0);
    note("nobody's score shows", (await page2.getByText("5,000").count()) === 0);
  } catch (error) {
    failures.push(`${size.name}, signed out: ${failureLine(error)}`);
  } finally {
    await guest.close();
  }
}
await browser.close();

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Leaderboard hub, at iPhone SE and Pro Max sizes: the hub's rows (leader, your place, coins waiting), a row to its board, swipes and steps between games, back to the hub; the same inside the World's arcade panel, which fits the screen with the World behind; and signed out."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

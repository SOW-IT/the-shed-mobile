#!/usr/bin/env node
// The games with nobody signed in. At an iPhone SE's size, light: the top
// bar's Games opens the list, Mystic Man plays to its end, a Café game is
// won passing the phone and Guess! plays a word, with no leaderboard, coins
// or anyone else's name anywhere on the way, and one Sign in. At a wide size,
// dark: the sidebar's Games, and a link straight to a game and to a board.
// Offline: the same list, with no Sign in to press. Then two people sign in
// on that phone, one after the other: the guest's run goes to the first and
// not the second.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-guest-games";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const SE = { width: 320, height: 568 };
const LINE = "Sign in to put your scores on the leaderboard.";
const BOARD_LINE = "Sign in to see the leaderboard and put your scores on it.";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

const run = async (label, options, steps) => {
  const context = await browser.newContext({ ...PINNED, ...options });
  // A browser with touch looks like an iPad, so the page's first load tries to open the app and then goes to
  // the App Store (src/app/+html.tsx). Record that it has already tried.
  await context.addInitScript(() => sessionStorage.setItem("shedAppBounce", "1"));
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => failures.push(`${label}: page error: ${failureLine(error)}`));
  const id = (testId) => page.getByTestId(testId).first();
  const button = (name) => page.getByRole("button", { name, exact: true }).last();
  const shows = (locator, timeout = 20_000) => locator.waitFor({ timeout }).then(() => true, () => false);
  const shot = (name) => page.evaluate(() => document.fonts.ready).then(() => page.screenshot({ path: `${OUT}/guest-games-${label}-${name}.png` }));
  const expect = async (what, ok) => {
    if (await ok) return;
    failures.push(`${label}: ${what}`);
    await shot(`failed-${failures.length}`);
  };
  // Anything only an account sees. Call it once the screen is up: these load after it, so they're given a moment
  // to turn up (the failing case), rather than looked for once.
  const ACCOUNT_ONLY = [
    '[data-testid="leaderboard-row"]', '[data-testid="leaderboard-hub"]', '[data-testid="leaderboard-podium"]', '[data-testid="leaderboard-logos"]',
    '[data-testid="leaderboard-mine"]', '[data-testid^="leaderboard-page-"]', '[data-testid^="games-playing-"]', '[data-testid^="games-open-"][data-testid$="-place"]',
    '[data-testid="games-coins"]', '[data-testid="game-coins"]', '[data-testid="games-open-leaderboard"]', '[data-testid="games-open-garden"]', '[data-testid="character-mine"]',
  ].join(",");
  const nothingOfAnAccount = (where) =>
    expect(`${where}: no board, coins, places or anyone else`, page.locator(ACCOUNT_ONLY).first().waitFor({ state: "attached", timeout: 3_000 }).then(() => false, () => true));
  const fits = (where) => expect(`${where}: nothing runs off the side`, page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  try {
    await steps({ context, page, id, button, shows, shot, expect, nothingOfAnAccount, fits });
  } catch (error) {
    failures.push(`${label}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

/** Plays Mystic Man by leaving it alone until it runs into something, and gives the score. */
const playMysticMan = async ({ page, id }) => {
  await id("game-play-area").waitFor();
  await page.keyboard.press("Space");
  await id("game-over").waitFor({ timeout: 120_000 });
  return Number((await id("game-final-score").textContent())?.replace(/,/g, ""));
};

await run("phone", { viewport: SE, colorScheme: "light" }, async (on) => {
  const { page, id, button, shows, shot, expect, nothingOfAnAccount, fits } = on;
  await page.goto(`${BASE}/`);
  await expect("the top bar offers Games", shows(id("top-bar-games"), 30_000));
  await expect("and Sign in, beside it", shows(button("Sign in")));
  await expect("and no game of its own", page.getByTestId("top-bar-guess").count().then((n) => n === 0));
  await fits("home");
  await shot("1-home");
  await id("top-bar-games").click();
  await page.waitForURL(/\/games\/?$/);

  // The list: every kind of game, one line about signing in, and its menu.
  for (const game of ["runner", "stack", "cafe", "guess"]) await expect(`the list has ${game}`, shows(id(`games-open-${game}`)));
  await expect("the list says what signing in is for, once", page.getByText(LINE).count().then((n) => n === 1));
  await nothingOfAnAccount("the list");
  await fits("the list");
  await shot("2-list");
  await id("guest-sign-in").click();
  const signIn = button("Sign in with your SOW account");
  await expect("Sign in opens the sign-in menu", shows(signIn));
  const menu = await signIn.boundingBox();
  await expect("the sign-in menu is on the screen", Promise.resolve(menu !== null && menu.x >= 0 && menu.x + menu.width <= SE.width && menu.y + menu.height <= SE.height));
  // It fades in: read and photograph it once it's there.
  await page.waitForFunction((words) => {
    let el = [...document.querySelectorAll("[aria-label]")].find((node) => node.getAttribute("aria-label") === words) ?? null;
    let opacity = el ? 1 : 0;
    for (; el; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity);
    return opacity > 0.99;
  }, "Sign in with your SOW account");
  await shot("3-sign-in-menu");
  await page.mouse.click(SE.width / 2, SE.height - 20);
  await expect("a tap outside closes it", signIn.waitFor({ state: "hidden" }).then(() => true, () => false));

  // An arcade game, to its end.
  await id("games-open-runner").click();
  await id("character-picker-runner").waitFor();
  await expect("the picker has Sij and the original, the original picked", id("character-original").getAttribute("aria-checked").then((v) => v === "true"));
  await nothingOfAnAccount("a game's start card");
  await shot("4-start");
  const score = await playMysticMan(on);
  await expect(`the run scored (${score})`, Promise.resolve(score > 0));
  await expect("the end says the score is on the device", id("game-saved-note").textContent().then((t) => /^Saved on this device\. Sign in/.test(t ?? "")));
  await nothingOfAnAccount("the end of a run");
  await shot("5-game-over");
  await button("Leaderboard").click();
  await expect("where the board would be is one line", shows(id("leaderboard-guest")));
  await expect("the line says to sign in", id("leaderboard-guest").textContent().then((t) => t === BOARD_LINE));
  await expect("with a Sign in button", shows(id("leaderboard-screen").getByTestId("guest-sign-in")));
  await expect("and your own best", id("leaderboard-guest-best").textContent().then((t) => t === `Your best on this device: ${score.toLocaleString("en-AU")}`));
  await nothingOfAnAccount("in place of the board");
  await shot("6-no-board");
  await id("leaderboard-back").click();
  await page.waitForURL(/\/games\/?$/);
  await expect("the list shows your own best", id("games-open-runner-best").textContent().then((t) => t === score.toLocaleString("en-AU")));

  // A Café game, passing the phone: three in a row wins it.
  await id("games-open-cafe").click();
  await id("cafe-local-picker-card").waitFor();
  await expect("Café Games offers Bot too", shows(id("cafe-local-vs-bot")));
  await id("cafe-local-ticTacToe").click();
  await id("cafe-board-ticTacToe").waitFor();
  for (const [turn, cell] of [0, 3, 1, 4, 2].entries()) {
    await expect(`Tic-tac-toe: it's player ${(turn % 2) + 1}'s turn`, page.getByTestId("cafe-local-turn").getByText(`Player ${(turn % 2) + 1}'s turn`).waitFor({ timeout: 10_000 }).then(() => true, () => false));
    // The board's own touch handling sits over its squares, so tap where they are.
    await id(`cafe-cell-${cell}`).scrollIntoViewIfNeeded();
    const box = await id(`cafe-cell-${cell}`).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }
  await expect("the Café game is won", shows(id("cafe-local-result")));
  await nothingOfAnAccount("a Café game");
  await shot("7-cafe");
  for (let i = 0; i < 2; i++) {
    await button("Go back").click();
    await button("Leave").click();
    if (i === 0) await id("cafe-local-picker-card").waitFor();
  }
  await page.waitForURL(/\/games\/?$/);

  // Guess!, then back to the list, and from the list home.
  await id("games-open-guess").click();
  await id("guess-start").click();
  await id("guess-word").waitFor({ timeout: 20_000 });
  await id("guess-got").click();
  await expect("Guess! scores a word", shows(id("guess-flash-got")));
  await nothingOfAnAccount("Guess!");
  await page.keyboard.press("Escape");
  await button("Leave").click();
  await id("guess-setup").waitFor();
  await button("Go back").click();
  await button("Leave").click();
  await page.waitForURL(/\/games\/?$/);
  await id("games-back").click();
  await expect("back from the list is home", shows(id("top-bar-games")));

  // On a screen of its own, without a game's full-screen dim behind it to measure.
  await page.goto(`${BASE}/games/leaderboard`);
  await id("leaderboard-guest").waitFor();
  await fits("in place of the board");

  // Two people sign in on this phone, one after the other. Both are new, so each run of this check finds them without a score.
  // Whose token it is: the app swaps the token itself on every load, so a new token isn't a new person.
  const userNow = () =>
    page.evaluate(() => {
      const jwt = Object.entries(localStorage).find(([key]) => key.startsWith("__convexAuthJWT_"))?.[1];
      return jwt ? JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub.split("|")[0] : null;
    });
  // The app refreshes the last person's token as it loads. Here that's answered late, and it must not sign the next one out.
  const refreshes = (request) => request.postData()?.includes('"refreshToken"') ?? false;
  await page.route(/\/api\/action/, async (route) => {
    if (refreshes(route.request())) await new Promise((resolve) => setTimeout(resolve, 1_500));
    await route.continue();
  });
  const as = async (email) => {
    const before = await userNow();
    // There may be none: the app skips the refresh when the next person is in before it starts.
    const refreshed = before === null ? null : page.waitForResponse((response) => refreshes(response.request()), { timeout: 10_000 }).catch(() => null);
    await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
    // The sign-in screen leaves once it has signed the last person out and this one in.
    await page.waitForURL((url) => !url.pathname.startsWith("/e2e-auth"));
    await refreshed;
    // The app holds this lock until it has stored what the refresh answered.
    await page.evaluate(() => navigator.locks.request("__convexAuthRefreshToken", () => {}));
    const user = await userNow();
    if (user === null || user === before) throw new Error(`${email} isn't signed in`);
    await page.goto(`${BASE}/games/leaderboard`);
    await id("leaderboard-hub").waitFor();
  };
  const place = (words) => page.getByTestId("leaderboard-hub-place-runner").getByText(words).waitFor({ timeout: 30_000 }).then(() => true, () => false);
  const stamp = Date.now();
  await as(`guest.first.${stamp}@sow.org.au`);
  await expect("the first to sign in gets the guest's run on the board", place(/^You: /));
  await page.goto(`${BASE}/games`);
  await expect("as their best, with its place", shows(id("games-open-runner-place")));
  await expect("with the guest's score", id("games-open-runner-best").textContent().then((t) => t === score.toLocaleString("en-AU")));
  await expect("the guest's line has gone", page.getByTestId("games-guest").count().then((n) => n === 0));
  await shot("8-signed-in");
  await as(`guest.second.${stamp}@sow.org.au`);
  await expect("the second gets no score", place("No score yet"));
});

await run("wide", { viewport: { width: 1280, height: 800 }, colorScheme: "dark" }, async ({ page, id, shows, shot, expect, nothingOfAnAccount }) => {
  await page.goto(`${BASE}/`);
  const item = page.getByRole("button", { name: "Games", exact: true }).first();
  await expect("the sidebar offers Games", shows(item, 30_000));
  await page.getByText("Sign in to see this page", { exact: true }).filter({ visible: true }).first().waitFor();
  await shot("1-home");
  await item.click();
  await page.waitForURL(/\/games\/?$/);
  await expect("the sidebar's Games opens the list", shows(id("games-open-guess")));
  await nothingOfAnAccount("the list");
  await shot("2-list");

  // A link straight to a game, with nothing behind it: back is the list.
  await page.goto(`${BASE}/games/flappy`);
  await id("character-picker-flappy").waitFor();
  await page.getByRole("button", { name: "Back to the games" }).click();
  await page.waitForURL(/\/games\/?$/);
  await expect("back from a linked game is the list", shows(id("games-open-flappy")));
  // And to a board, which is what the "just beat you" push opens.
  await page.goto(`${BASE}/games/leaderboard?game=runner`);
  await expect("a link to a board says to sign in", shows(id("leaderboard-guest")));
  await nothingOfAnAccount("a link to a board");
  await shot("3-no-board");
  await id("leaderboard-back").click();
  await page.waitForURL(/\/games\/?$/);
  await id("games-back").click();
  await expect("back from a linked list is home", page.waitForURL((url) => !url.pathname.startsWith("/games")).then(() => true, () => false));
});

await run("offline", { viewport: SE, colorScheme: "dark" }, async ({ context, page, id, shows, shot, expect, nothingOfAnAccount, fits }) => {
  // The app loads the offline games a moment after it starts; each of their files can be the last in.
  const gamesLoaded = Promise.all(
    ["OfflineGames", "gameScreens", "CafeTableGames", "GuessGame"].map((file) =>
      page.waitForEvent("requestfinished", { predicate: (request) => new URL(request.url()).pathname.includes(`/${file}`), timeout: 120_000 })
    )
  );
  await page.goto(`${BASE}/`);
  await gamesLoaded;
  await context.setOffline(true);
  await id("offline-pill").click();
  await expect("the list opens", shows(id("games-open-runner")));
  await expect("it says when you can sign in", shows(page.getByText("Sign in when you're back online to put your scores on the leaderboard.")));
  await expect("with nothing to press that can't work", page.getByTestId("guest-sign-in").count().then((n) => n === 0));
  await nothingOfAnAccount("the list");
  await fits("the list");
  await shot("list");
  await id("games-open-runner").click();
  await id("character-picker-runner").waitFor();
  await expect("no face is left loading", page.getByTestId("character-mine-loading").count().then((n) => n === 0));
  await shot("start");
  await context.setOffline(false);
});

await browser.close();

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Games signed out: Games is in the top bar and the sidebar; Mystic Man plays to its end, a Café game is won and Guess! scores, on an iPhone SE's size and offline, with one line and a Sign in where a board would be; the guest's run goes to the first person to sign in and not the second."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

#!/usr/bin/env node
// Guess!, driven on the web: the card in the Games list, naming and adding
// players and picking a deck, a short round (?seconds=, test builds only)
// with its 3-2-1 count, a tap on the right half for got it and the left
// arrow for a pass, the summary with the words and the scores, the next
// player's round, the leave question (Stay, then Leave back to the setup
// with the scores kept), and Guess! in the offline games. On a phone held
// upright the round is drawn sideways.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-guess";
const TIMEOUT_MS = 60_000;
const QUESTION = "Are you sure you want to leave?";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const pageErrors = [];

const run = async (label, options, steps) => {
  const context = await browser.newContext({ ...PINNED, ...options });
  // A browser with touch looks like an iPad, so the page's first load tries to open the app and then goes to
  // the App Store (src/app/+html.tsx). Record that it has already tried.
  await context.addInitScript(() => sessionStorage.setItem("shedAppBounce", "1"));
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => pageErrors.push(`${label}: ${failureLine(error)}`));
  try {
    await steps(page);
  } catch (error) {
    failures.push(`${label}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const id = (page, testId) => page.getByTestId(testId).first();
const shows = (locator, timeout = 10_000) => locator.waitFor({ timeout }).then(() => true, () => false);
const gone = (locator, timeout = 10_000) => locator.waitFor({ state: "hidden", timeout }).then(() => true, () => false);
const text = async (page, testId) => ((await id(page, testId).textContent()) ?? "").trim();
const button = (page, name) => page.getByRole("button", { name, exact: true }).last();
// Waits for the leave question to finish fading in, for its screenshot.
const settled = (page) =>
  page.waitForFunction((question) => {
    let el = [...document.querySelectorAll("div")].find((node) => node.textContent === question);
    let opacity = el ? 1 : 0;
    for (; el; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity);
    return opacity > 0.99;
  }, QUESTION);

await run("play", { viewport: { width: 430, height: 900 } }, async (page) => {
  await page.goto(`${BASE}/games`);
  // Guess! is in its own Party games section, below the arcade games.
  await expect(page, "the Games list has a Party games section", shows(id(page, "games-party-header")));
  const party = await id(page, "games-party-header").boundingBox();
  const guess = await id(page, "games-open-guess").boundingBox();
  const stack = await id(page, "games-open-stack").boundingBox();
  await expect(page, "Guess! is under the Party games heading, below the arcade games", Promise.resolve(party && guess && stack && stack.y < party.y && party.y < guess.y));
  await id(page, "games-open-guess").click();
  await page.waitForURL(/\/games\/guess/);
  await id(page, "guess-setup").waitFor();
  // The rest plays 12 s rounds, so the check doesn't wait out a minute, with
  // room for a slow runner to tap and press keys before time's up.
  await page.goto(`${BASE}/games/guess?seconds=12`);
  await id(page, "guess-setup").waitFor();

  // Names: the first player renamed, a fourth added, then taken off again.
  await id(page, "guess-name-0").fill("Sam");
  await id(page, "guess-name-0").press("Enter");
  await id(page, "guess-add-player").click();
  await expect(page, "Add a player adds Player 4", shows(id(page, "guess-name-3")));
  await expect(page, "the new player is called Player 4", Promise.resolve((await id(page, "guess-name-3").inputValue()) === "Player 4"));
  await id(page, "guess-remove-3").click();
  await expect(page, "the fourth player is taken off", gone(id(page, "guess-name-3")));
  await id(page, "guess-deck-animals").click();
  await expect(page, "Animals is the deck", shows(page.getByRole("radio", { name: /^Animals\./, checked: true })));
  await expect(page, "the start button names whose turn it is", shows(page.getByText("Start: Sam's turn")));
  await page.screenshot({ path: `${OUT}/guess-setup.png`, fullPage: true });

  // The round: 3, 2, 1, then a word.
  await id(page, "guess-start").click();
  await expect(page, "the round opens on the count", shows(id(page, "guess-countdown"), 2_000));
  await expect(page, "the count tells Sam to put it on their forehead", shows(page.getByText("Sam, put it on your forehead")));
  await page.screenshot({ path: `${OUT}/guess-countdown.png` });
  await expect(page, "a word comes up after the count", shows(id(page, "guess-word"), 5_000));
  const first = await text(page, "guess-word");
  await page.screenshot({ path: `${OUT}/guess-word.png` });

  // The right half is got it: a green flash, a point, a new word.
  await id(page, "guess-got").click();
  await expect(page, "got it flashes", shows(id(page, "guess-flash-got"), 2_000));
  await expect(page, "got it scores a point", page.waitForFunction(() => document.querySelector('[data-testid="guess-round-score"]')?.textContent?.trim() === "1").then(() => true, () => false));
  await page.screenshot({ path: `${OUT}/guess-got.png` });
  await expect(page, "the next word comes up", shows(id(page, "guess-word"), 3_000));
  const second = await text(page, "guess-word");
  await expect(page, "it's a different word", Promise.resolve(second !== first));

  // The left arrow passes: an orange flash, no point.
  await page.keyboard.press("ArrowLeft");
  await expect(page, "a pass flashes", shows(id(page, "guess-flash-pass"), 2_000));
  await expect(page, "a pass scores nothing", Promise.resolve((await text(page, "guess-round-score")) === "1"));

  // Time's up: the summary, with both words and Sam's point.
  await expect(page, "the round ends in the summary", shows(id(page, "guess-summary"), 30_000));
  await expect(page, "the summary says Sam got 1 word", Promise.resolve((await text(page, "guess-summary-title")) === "Sam got 1 word"));
  await expect(page, "the summary lists the word got", shows(page.getByText(first, { exact: true })));
  await expect(page, "the summary lists the word passed", shows(page.getByText(second, { exact: true })));
  await expect(page, "the summary marks the pass", shows(page.getByText("passed", { exact: true })));
  await page.screenshot({ path: `${OUT}/guess-summary.png`, fullPage: true });

  // Next player: Player 2's round. Close asks; Stay keeps the round going.
  await expect(page, "Next player names Player 2", shows(page.getByText("Next player: Player 2")));
  await id(page, "guess-next").click();
  await expect(page, "Player 2's count", shows(page.getByText("Player 2, put it on your forehead"), 3_000));
  await id(page, "guess-close").click();
  await expect(page, "close asks before leaving the round", shows(page.getByText(QUESTION)));
  await expect(page, "the question says the round ends", shows(page.getByText("This round ends, and its words won't count.")));
  await settled(page);
  await page.screenshot({ path: `${OUT}/guess-leave-question.png` });
  await button(page, "Stay").click();
  await expect(page, "Stay keeps the round", shows(id(page, "guess-round")));
  await expect(page, "the round goes on after Stay", shows(id(page, "guess-word"), 10_000));

  // Escape asks too; Leave goes back to the setup, Sam's point kept.
  await page.keyboard.press("Escape");
  await expect(page, "Escape asks", shows(page.getByText(QUESTION)));
  await button(page, "Leave").click();
  await expect(page, "Leave goes back to the setup", shows(id(page, "guess-setup")));
  await expect(page, "Sam keeps the point", Promise.resolve((await text(page, "guess-score-0")) === "1"));

  // From the setup, the back button asks, mentions the scores, and Leave
  // goes back. Opened by its link (the reload above), there's nothing behind
  // it: signed out (as this check is), that's home, where the top bar offers
  // Guess!; signed in, it's the Games list.
  await page.getByRole("button", { name: "Go back", exact: true }).first().click();
  await expect(page, "the setup's back asks", shows(page.getByText(QUESTION)));
  await expect(page, "it says the scores start again", shows(page.getByText("The scores start again when you come back.")));
  await button(page, "Leave").click();
  await expect(page, "Leave from the setup goes home, signed out", shows(id(page, "top-bar-guess"), 20_000));
});

await run("sideways", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async (page) => {
  // A phone browser held upright: the round is drawn turned: laid out wider than
  // it is tall, and taller than wide on screen. Either alone holds for a round that isn't turned.
  await page.goto(`${BASE}/games/guess?preview=play`);
  await id(page, "guess-word").waitFor();
  const box = await page.evaluate(() => {
    const round = document.querySelector('[data-testid="guess-round"]');
    if (!round) return null;
    const rect = round.getBoundingClientRect();
    return { laidOutWide: round.offsetWidth > round.offsetHeight, shownTall: rect.height > rect.width };
  });
  await expect(page, "the round is drawn turned on an upright phone", Promise.resolve(box !== null && box.laidOutWide && box.shownTall));
  await page.screenshot({ path: `${OUT}/guess-phone-sideways.png` });
});

await run("landscape", { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }, async (page) => {
  // A phone browser held sideways, as on a forehead: the word as it is, and the green flash.
  await page.goto(`${BASE}/games/guess?preview=play`);
  await id(page, "guess-word").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${OUT}/guess-phone-word.png` });
  await page.goto(`${BASE}/games/guess?preview=got`);
  await id(page, "guess-flash-got").waitFor();
  await page.screenshot({ path: `${OUT}/guess-phone-got.png` });
});

await run("offline", { viewport: { width: 430, height: 900 } }, async (page) => {
  // Offline, Guess! is in the offline games, preloaded with them.
  // The app loads the offline games a moment after it starts; going offline before they're in would leave none.
  // Each of its files (LazyOfflineGames, preloadGames) is a request of its own, and any can be the last.
  const gamesLoaded = Promise.all(
    ["OfflineGames", "gameScreens", "CafeTableGames", "GuessGame"].map((file) =>
      page.waitForEvent("requestfinished", { predicate: (request) => new URL(request.url()).pathname.includes(`/${file}`), timeout: 120_000 })
    )
  );
  await page.goto(`${BASE}/`);
  await gamesLoaded;
  await page.context().setOffline(true);
  await id(page, "offline-pill").click();
  await id(page, "games-open-guess").click();
  await expect(page, "offline: Guess! opens", shows(id(page, "guess-setup")));
  await id(page, "guess-start").click();
  await expect(page, "offline: a word comes up", shows(id(page, "guess-word"), 10_000));
  await page.screenshot({ path: `${OUT}/guess-offline-word.png` });
  await page.context().setOffline(false);
});

// Signed out (no account), Guess! is offered on its own: a button in a
// phone's top bar, and an item in a wide screen's sidebar. Back goes home.
await run("signed-out-phone", { viewport: { width: 390, height: 844 } }, async (page) => {
  await page.goto(`${BASE}/`);
  await expect(page, "signed out, the top bar offers Guess!", shows(id(page, "top-bar-guess"), 30_000));
  await expect(page, "signed out, the top bar still offers Sign in", shows(button(page, "Sign in")));
  await page.screenshot({ path: `${OUT}/guess-signed-out-phone.png` });
  await id(page, "top-bar-guess").click();
  await expect(page, "signed out, the top bar's Guess! opens it", shows(id(page, "guess-setup")));
  await id(page, "guess-start").click();
  await expect(page, "signed out, a turn plays", shows(id(page, "guess-word"), 10_000));
  await id(page, "guess-got").click();
  await expect(page, "signed out, a tap scores", shows(id(page, "guess-flash-got")));
  await page.keyboard.press("Escape");
  await expect(page, "signed out, leaving the turn asks", shows(page.getByText(QUESTION)));
  await button(page, "Leave").click();
  await expect(page, "signed out, leaving goes back to the setup", shows(id(page, "guess-setup")));
  await button(page, "Go back").click();
  await expect(page, "signed out, leaving the setup asks", shows(page.getByText(QUESTION)));
  await button(page, "Leave").click();
  await expect(page, "signed out, Guess!'s back goes home, where it came from", shows(id(page, "top-bar-guess")));
  await expect(page, "signed out, back has left the games", Promise.resolve(!new URL(page.url()).pathname.startsWith("/games")));
});

// Back while Guess! is still loading leaves: there's no question to ask yet.
await run("back-while-loading", { viewport: { width: 390, height: 844 } }, async (page) => {
  let release = () => {};
  const held = new Promise((resolve) => (release = resolve));
  await page.route((url) => url.pathname.includes("/GuessGame"), async (route) => {
    await held;
    await route.continue();
  });
  const asked = page.waitForRequest((request) => new URL(request.url()).pathname.includes("/GuessGame"));
  await page.goto(`${BASE}/`);
  await id(page, "top-bar-guess").click();
  await page.waitForURL(/\/games\/guess/);
  await asked;
  await expect(page, "Guess! is still loading", Promise.resolve((await id(page, "guess-setup").count()) === 0));
  await page.goBack();
  await expect(page, "back while Guess! loads goes home", shows(id(page, "top-bar-guess")));
  await expect(page, "back while Guess! loads has left the games", Promise.resolve(!new URL(page.url()).pathname.startsWith("/games")));
  release();
});

await run("signed-out-wide", { viewport: { width: 1280, height: 800 } }, async (page) => {
  await page.goto(`${BASE}/`);
  const item = page.getByRole("button", { name: "Guess!", exact: true }).first();
  await expect(page, "signed out, the sidebar offers Guess!", shows(item, 30_000));
  await page.getByPlaceholder(/Search people/).first().waitFor();
  await page.screenshot({ path: `${OUT}/guess-signed-out-wide.png` });
  await item.click();
  await expect(page, "signed out, the sidebar's Guess! opens it", shows(id(page, "guess-setup")));
});

await browser.close();

for (const error of pageErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Guess!: the card opens it; players are renamed, added and taken off; a deck is picked; a round counts 3-2-1, a tap scores, an arrow passes, the summary lists both and the scores; the next player plays; leaving asks; it's drawn sideways on an upright phone and plays offline; signed out, the top bar and the sidebar offer it."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

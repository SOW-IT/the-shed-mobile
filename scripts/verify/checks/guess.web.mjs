#!/usr/bin/env node
// Guess!, driven on the web: the card in the Games list, naming and adding
// players and picking a deck, a short round (?seconds=, test builds only)
// with its 3-2-1 count, a tap on the right half for got it and the left
// arrow for a pass, the summary with the words and the scores, the next
// player's round, the leave question (Stay, then Leave back to the setup
// with the scores kept), the word library (a deck's words, a search, a deck
// of your own made and played), a shared deck added and kept off the setup's
// grid until its list is opened, and Guess! in the offline games. On a phone held
// upright the round is drawn sideways.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const OUT = arg("out") ?? "check-guess";
const TIMEOUT_MS = 60_000;
const QUESTION = "Leave this game?";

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
  await expect(page, "the question says the turn ends", shows(page.getByText("This turn ends, and its words won't count.")));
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
  // it, so that's the Games list, signed out (as this check is) or in.
  await page.getByRole("button", { name: "Go back", exact: true }).first().click();
  await expect(page, "the setup's back asks", shows(page.getByText(QUESTION)));
  await expect(page, "it says the scores start again", shows(page.getByText("The scores start again when you come back.")));
  await button(page, "Leave").click();
  await expect(page, "Leave from the setup goes to the Games list", shows(id(page, "games-open-guess"), 20_000));
});

await run("library", { viewport: { width: 430, height: 900 } }, async (page) => {
  // The word library, from the setup: a built-in deck's words, a search
  // across decks, then a deck of your own, made, filled and played.
  await page.goto(`${BASE}/games/guess?seconds=12`);
  await id(page, "guess-setup").waitFor();
  await expect(page, "the setup has the new decks", shows(id(page, "guess-deck-sports")));
  for (const deck of ["bible-stories", "christmas", "jobs", "music", "weather-nature", "australian-things"]) {
    await expect(page, `the setup has the ${deck} deck`, shows(id(page, `guess-deck-${deck}`)));
  }
  await page.screenshot({ path: `${OUT}/guess-setup-decks.png`, fullPage: true });
  await id(page, "guess-library").click();
  await expect(page, "See the words opens the library", shows(id(page, "guess-library-screen")));
  // Shared decks show signed out too, in their own list, closed until opened. The count shows once the list
  // has loaded: wait for it, so "closed" isn't just "not loaded yet".
  const libraryToggle = id(page, "guess-library-shared-toggle");
  await expect(page, "signed out, the library has a Shared decks list", shows(libraryToggle.getByText(/^Shared decks \(\d+\)$/)));
  await expect(page, "the Shared decks list starts closed", libraryToggle.getAttribute("aria-expanded").then((open) => open === "false"));
  await expect(page, "closed, it lists none", Promise.resolve((await page.getByText(/^(Nobody has shared a deck yet\.|Made by .+)$/).count()) === 0));
  await page.screenshot({ path: `${OUT}/guess-library.png`, fullPage: true });
  await id(page, "guess-library-shared-toggle").click();
  // The check's backend has none on a first run; the shared-deck run below adds one for any repeat.
  await expect(page, "opened, it lists the shared decks, or says there are none", shows(page.getByText(/^(Nobody has shared a deck yet\.|Made by .+)$/).first()));
  await page.screenshot({ path: `${OUT}/guess-library-shared-open.png`, fullPage: true });

  await id(page, "guess-library-deck-sports").click();
  await expect(page, "Sports opens on its words", shows(id(page, "guess-deck-words")));
  await expect(page, "Sports lists its 60 words", Promise.resolve((await page.getByTestId("guess-deck-word").count()) === 60));
  await expect(page, "Figure skating is in Sports", shows(page.getByText("Figure skating", { exact: true })));
  await page.screenshot({ path: `${OUT}/guess-library-sports.png`, fullPage: true });
  await page.getByRole("button", { name: "Go back", exact: true }).last().click();

  await page.getByPlaceholder("Find a word in any deck").fill("dog");
  await expect(page, "a search lists matches from each deck", shows(page.getByRole("button", { name: "Dog. Animals" })));
  await expect(page, "a search finds a word inside a longer one", shows(page.getByRole("button", { name: "Hot dog. Food" })));
  await page.screenshot({ path: `${OUT}/guess-library-search.png` });
  await page.getByPlaceholder("Find a word in any deck").fill("thongs");
  await expect(page, "a search finds a word in a newer deck", shows(page.getByRole("button", { name: "Thongs. Australian things" })));
  await page.getByRole("button", { name: "Clear search" }).click();

  // A deck of your own: too short to play at 4 words, playable at 5.
  await id(page, "guess-library-new").click();
  await page.waitForURL(/\/games\/guess-words\/my-/);
  const deckId = decodeURIComponent(new URL(page.url()).pathname.split("/").pop() ?? "");
  await id(page, "guess-deck-name").fill("Youth night");
  await id(page, "guess-deck-name").press("Enter");
  await id(page, "guess-deck-add-input").fill("Pastor Dan, Pastor Dan\nKaraoke; Bus ride");
  await id(page, "guess-deck-add").click();
  await expect(page, "a pasted list adds each word once", page.waitForFunction(() => document.querySelectorAll('[data-testid="guess-deck-word"]').length === 3).then(() => true, () => false));
  await expect(page, "a repeat is named, not added", shows(page.getByText("Already in the deck: Pastor Dan.")));
  await expect(page, "it says how many more words it needs", shows(page.getByText("Add 2 more words to play this deck.")));
  await id(page, "guess-deck-add-input").fill("Ping pong, Pizza night");
  await id(page, "guess-deck-add").click();
  await expect(page, "the deck has 5 words", page.waitForFunction(() => document.querySelectorAll('[data-testid="guess-deck-word"]').length === 5).then(() => true, () => false));
  // A word changed to one already in the deck: the sheet says why it didn't save (it showed on the page behind, #1018).
  await id(page, "guess-deck-word").first().click();
  await id(page, "guess-deck-word-input").fill("karaoke");
  await id(page, "guess-deck-word-save").click();
  const sheet = page.getByRole("dialog").filter({ has: page.getByTestId("guess-deck-word-input") });
  await expect(page, "a word already in the deck is refused, and the sheet says so", shows(sheet.getByText('"karaoke" is already in the deck.')));
  await page.screenshot({ path: `${OUT}/guess-word-refused.png` });
  await sheet.getByRole("button", { name: "Close", exact: true }).last().click();
  await id(page, "guess-deck-word-input").waitFor({ state: "detached" });
  await page.screenshot({ path: `${OUT}/guess-library-my-deck.png`, fullPage: true });

  // Back on the setup, the deck is a tile; picked, a turn draws from it.
  await page.getByRole("button", { name: "Go back", exact: true }).last().click();
  await expect(page, "your deck is in the library", shows(page.getByRole("button", { name: "Youth night. Yours: 5 words" })));
  await page.getByRole("button", { name: "Go back", exact: true }).last().click();
  await expect(page, "back again is the setup", shows(id(page, "guess-setup")));
  await id(page, `guess-deck-${deckId}`).click();
  await expect(page, "your deck is picked", shows(page.getByRole("radio", { name: /^Youth night\./, checked: true })));
  await page.screenshot({ path: `${OUT}/guess-setup-my-deck.png`, fullPage: true });
  await id(page, "guess-start").click();
  await expect(page, "a word comes up", shows(id(page, "guess-word"), 10_000));
  // A long word is drawn on two lines.
  const word = (await text(page, "guess-word")).replace(/\s+/g, " ");
  await expect(page, "the word is from your deck", Promise.resolve(["Pastor Dan", "Karaoke", "Bus ride", "Ping pong", "Pizza night"].includes(word)));
  await page.screenshot({ path: `${OUT}/guess-my-deck-word.png` });
});

await run("sideways",{ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async (page) => {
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

await run("shared-deck", { viewport: { width: 430, height: 900 } }, async (page) => {
  // A Leader makes a deck public; signed out, someone adds it from the library. On the setup it isn't in the
  // deck grid: it's behind the closed Shared decks row until that's opened (Daniel, 19 Dec 2026).
  const name = `Youth camp ${Date.now() % 100000}`;
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.leader)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/games/guess-words`);
  await id(page, "guess-library-new").click();
  await page.waitForURL(/\/games\/guess-words\/my-/);
  await id(page, "guess-deck-name").fill(name);
  await id(page, "guess-deck-name").press("Enter");
  await id(page, "guess-deck-add-input").fill("Abseiling, Raft building, Night hike, Bonfire, Glow sticks, Talent quest, Water fight, Camp chef, Bunk beds, Mud run");
  await id(page, "guess-deck-add").click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="guess-deck-word"]').length === 10);
  await id(page, "guess-deck-publish").click();
  await expect(page, "the Leader's deck is public", shows(id(page, "guess-deck-unpublish")));

  const other = await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 } });
  try {
    const guest = await other.newPage();
    guest.setDefaultTimeout(TIMEOUT_MS);
    guest.on("pageerror", (error) => pageErrors.push(`shared-deck (signed out): ${failureLine(error)}`));
    await guest.goto(`${BASE}/games/guess-words`);
    await id(guest, "guess-library-shared-toggle").click();
    const row = guest.getByRole("button", { name: new RegExp(`^${name}\\. Made by `) });
    await expect(guest, "the shared deck is listed with who made it", shows(row));
    await row.click();
    await id(guest, "guess-deck-toggle-added").click();
    await expect(guest, "it's added", shows(guest.getByRole("button", { name: "Remove from my decks" })));

    await guest.goto(`${BASE}/games/guess`);
    await id(guest, "guess-setup").waitFor();
    const toggle = id(guest, "guess-shared-toggle");
    await expect(guest, "the setup has a Shared decks row", shows(toggle.getByText("Shared decks (1)")));
    await expect(guest, "the row starts closed", toggle.getAttribute("aria-expanded").then((open) => open === "false"));
    const tile = guest.getByRole("radio", { name: new RegExp(`^${name}\\. Made by `) });
    await expect(guest, "closed, the shared deck isn't on the setup", Promise.resolve((await tile.count()) === 0));
    await toggle.scrollIntoViewIfNeeded();
    await guest.screenshot({ path: `${OUT}/guess-setup-shared-closed.png` });
    await toggle.click();
    await expect(guest, "opened, the shared deck is in its own list", shows(id(guest, "guess-shared-decks").getByRole("radio", { name: new RegExp(`^${name}\\. Made by `) })));
    await expect(guest, "opened, it's still not in the deck grid", Promise.resolve((await id(guest, "guess-decks").getByRole("radio", { name: new RegExp(`^${name}\\.`) }).count()) === 0));
    await tile.click();
    await expect(guest, "picked", shows(guest.getByRole("radio", { name: new RegExp(`^${name}\\.`), checked: true })));
    await tile.scrollIntoViewIfNeeded();
    await guest.screenshot({ path: `${OUT}/guess-setup-shared-open.png` });
    await toggle.click();
    await expect(guest, "closed again, the row names the deck in play", shows(toggle.getByText(`Shared decks (1): playing ${name}`)));
    await expect(guest, "and says it to a screen reader", toggle.getAttribute("aria-label").then((label) => label === `Shared decks, 1, playing ${name}`));
  } finally {
    await other.close();
  }

  // Made private again, so a repeat of this check starts from the same backend.
  await id(page, "guess-deck-unpublish").click();
  await expect(page, "the Leader's deck is private again", shows(id(page, "guess-deck-publish")));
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

// Back while Guess! is still loading leaves: there's no question to ask yet.
await run("back-while-loading", { viewport: { width: 390, height: 844 } }, async (page) => {
  let release = () => {};
  const held = new Promise((resolve) => (release = resolve));
  await page.route((url) => url.pathname.includes("/GuessGame"), async (route) => {
    await held;
    await route.continue();
  });
  const asked = page.waitForRequest((request) => new URL(request.url()).pathname.includes("/GuessGame"));
  await page.goto(`${BASE}/games`);
  await id(page, "games-open-guess").click();
  await page.waitForURL(/\/games\/guess/);
  await asked;
  await expect(page, "Guess! is still loading", Promise.resolve((await id(page, "guess-setup").count()) === 0));
  await page.goBack();
  await expect(page, "back while Guess! loads is the Games list", shows(id(page, "games-open-guess")));
  release();
});

await browser.close();

for (const error of pageErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Guess!: the card opens it; players are renamed, added and taken off; a deck is picked; a round counts 3-2-1, a tap scores, an arrow passes, the summary lists both and the scores; the next player plays; leaving asks; the word library lists a deck's words, searches every deck, and makes a deck of your own that a turn plays; it's drawn sideways on an upright phone and plays offline."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

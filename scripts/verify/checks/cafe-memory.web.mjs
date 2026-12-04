#!/usr/bin/env node
// Memory Match at the Café tables, offline. Screenshots each seeded board (a
// game in progress with a card turned over, a pair found against the Bot, two
// that didn't match, the end against the Bot) at iPhone SE and Pro Max sizes,
// then plays: picks the Bot, shows a finger's preview, turns over two cards,
// checks a face-up card does nothing, that the Bot takes its turn, and that
// Back mid-game asks first.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { pauseClock } from "../../lib/pageClock.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-cafe-memory";
const seedFile = arg("seed");
const seed = seedFile ? JSON.parse(readFileSync(seedFile, "utf8")) : null;
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const SIZES = [
  ["se", { width: 320, height: 568 }],
  ["promax", { width: 430, height: 932 }],
];
const PREVIEWS = ["memory", "memory-pair", "memory-miss", "memory-end"];
const CARDS = 24;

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
  const centre = async (testId) => {
    const box = await id(testId).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  // The board's own touch handling sits over its cards, so tap where they are.
  const tap = async (testId) => {
    await id(testId).scrollIntoViewIfNeeded();
    const { x, y } = await centre(testId);
    await page.mouse.click(x, y);
  };
  const turnSays = (words, timeout = 5_000) => page.getByTestId("cafe-local-turn").getByText(words, { exact: true }).waitFor({ timeout }).then(() => true, () => false);
  const text = async (testId) => (await id(testId).textContent())?.trim() ?? "";
  const label = async (card) => (await id(`cafe-card-${card}`).getAttribute("aria-label")) ?? "";
  const faceDown = async () => {
    const down = [];
    for (let card = 0; card < CARDS; card++) if ((await label(card)).includes("face down")) down.push(card);
    return down;
  };
  await work({ id, shows, expect, tap, text, turnSays, label, faceDown, centre });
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
    await run(page, async ({ id, shows, expect, text, label, faceDown }) => {
      const boardTops = [];
      for (const preview of PREVIEWS) {
        await page.goto(`${BASE}/games/cafe?preview=${preview}`);
        await expect(`${name} ${preview}: the board shows`, shows(id("cafe-board-memory"), 30_000));
        await expect(`${name} ${preview}: all 24 cards show`, Promise.resolve((await page.locator('[data-testid^="cafe-card-"]').count()) === CARDS));
        if (preview === "memory") await expect(`${name} ${preview}: the first card of the turn is face up`, Promise.resolve((await label(3)).includes("turned over")));
        if (preview === "memory-pair") await expect(`${name} ${preview}: the note says go again`, Promise.resolve((await text("cafe-local-pass")) === "You found a pair: go again."));
        if (preview === "memory-miss") {
          await expect(`${name} ${preview}: no note on a miss`, Promise.resolve((await page.getByTestId("cafe-local-pass").count()) === 0));
          await expect(`${name} ${preview}: the two cards are back face down`, Promise.resolve((await label(1)).includes("face down") && (await label(4)).includes("face down")));
        }
        if (preview === "memory-end") {
          await expect(`${name} ${preview}: the end card shows`, shows(id("cafe-local-result")));
          await expect(`${name} ${preview}: the end card has the pairs`, Promise.resolve(/5–7/.test(await text("cafe-local-result"))));
          await expect(`${name} ${preview}: every card is face up`, Promise.resolve((await faceDown()).length === 0));
        }
        if (preview !== "memory-end") boardTops.push((await id("cafe-board-memory").boundingBox())?.y);
        await page.screenshot({ path: `${OUT}/${name}-${preview}.png`, fullPage: true });
      }
      await expect(`${name}: the board sits at the same height whether a pair was found, missed or neither`, Promise.resolve(boardTops.length === 3 && boardTops.every((y) => y !== undefined && y === boardTops[0])));
      const box = await id("cafe-board-memory").boundingBox();
      await expect(`${name}: the board fits the width`, Promise.resolve(box !== null && box.x >= 0 && box.x + box.width <= viewport.width));
      const card = await id("cafe-card-0").boundingBox();
      await expect(`${name}: a card is at least 44pt each way`, Promise.resolve(card !== null && card.width >= 44 && card.height >= 44));
    });
    await page.close();
  }

  const page = await browser.newPage({ ...PINNED, viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(TIMEOUT_MS);
  // The Bot and the look at two that don't match run on timers; the clock is
  // installed here and paused before the first card, then stepped by hand.
  await page.clock.install();
  await signIn(page);
  await run(page, async ({ id, shows, expect, tap, text, turnSays, label, faceDown, centre }) => {
    await page.goto(`${BASE}/games/cafe`);
    await id("cafe-local-picker-card").waitFor();
    await id("cafe-local-vs-bot").click();
    await expect("bot: Memory Match is offered against the Bot", shows(id("cafe-local-memoryMatch")));
    await id("cafe-local-memoryMatch").click();
    await id("cafe-board-memory").waitFor();
    const boardTop = async () => (await id("cafe-board-memory").boundingBox())?.y;
    const startTop = await boardTop();
    await expect("bot: every card starts face down", Promise.resolve((await faceDown()).length === CARDS));
    // A finger on a card outlines it before letting go.
    const { x, y } = await centre("cafe-card-5");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await expect("bot: a finger outlines the card", shows(id("cafe-board-memory-preview"), 3_000));
    await page.screenshot({ path: `${OUT}/bot-preview.png` });
    await page.mouse.up();
    // From here only runFor() moves time, so a slow runner can't use up the
    // 1.3 s that two cards which don't match stay face up.
    await pauseClock(page, 100);
    await page.clock.runFor(400);
    await expect("bot: the first card turns over and it's still my turn", Promise.resolve((await label(5)).includes("turned over") && (await text("cafe-local-turn")) === "Your turn"));
    await tap("cafe-card-5");
    await expect("bot: a face-up card does nothing", Promise.resolve((await faceDown()).length === CARDS - 1));
    // The deal is random, so two cards can be a pair: that keeps the turn, so
    // turn over two more until two differ, and check the miss every run.
    let first = 5;
    let missed = null;
    for (let turn = 0; turn < CARDS / 2 && missed === null; turn++) {
      if (turn > 0) {
        first = (await faceDown())[0];
        await tap(`cafe-card-${first}`);
      }
      const second = (await faceDown())[0];
      await tap(`cafe-card-${second}`);
      // Let the card finish turning over (the clock is held) before looking.
      await page.clock.runFor(400);
      if (turn === 0) await page.screenshot({ path: `${OUT}/bot-second-card.png` });
      if ((await label(first)).includes("your pair")) {
        await expect("bot: a pair stays up and it's my turn again", Promise.resolve((await label(second)).includes("your pair") && (await text("cafe-local-turn")) === "Your turn"));
        await expect("bot: the pair's note leaves the board where it was", Promise.resolve(startTop !== undefined && (await boardTop()) === startTop));
      } else missed = [first, second];
    }
    await expect("bot: two cards that differ came up", Promise.resolve(missed !== null));
    if (missed) {
      const [a, b] = missed;
      await expect("bot: two that differ show for a moment", Promise.resolve((await label(b)).includes("no match")));
      await expect("bot: a miss gets no note", Promise.resolve((await id("cafe-local-pass").count()) === 0));
      await expect("bot: a miss leaves the board where it was", Promise.resolve(startTop !== undefined && (await boardTop()) === startTop));
      await expect("bot: then it's the Bot's", turnSays("Bot's turn"));
      await page.clock.runFor(1_500);
      await expect("bot: and they turn back", Promise.resolve((await label(a)).includes("face down") && (await label(b)).includes("face down")));
      // The Bot thinks before each card, and goes again on a pair.
      let replied = false;
      for (let tries = 0; tries < 80 && !replied; tries++) {
        await page.clock.runFor(400);
        replied = await turnSays("Your turn", 100);
      }
      await expect("bot: the Bot takes its turn", Promise.resolve(replied));
      await page.clock.runFor(2_000);
      await expect("bot: the board is still where it started after the Bot's turn", Promise.resolve(startTop !== undefined && (await boardTop()) === startTop));
      await page.screenshot({ path: `${OUT}/bot-replied.png` });
    }
    await page.clock.resume();
    await page.getByRole("button", { name: "Go back", exact: true }).first().click();
    await expect("bot: Back mid-game asks first", shows(page.getByText("This game ends if you leave.").first()));
    await page.getByRole("button", { name: "Stay", exact: true }).last().click();
    await expect("bot: Stay keeps the game", shows(id("cafe-board-memory")));
  });
  await page.close();
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Café Memory Match: each seeded board shows at iPhone SE and Pro Max sizes with all 24 cards at 44pt or more; against the Bot a finger outlines a card, the first card turns over and keeps the turn, a face-up card is ignored, any pair stays up and keeps the turn, two that differ show and turn back, the Bot takes its turn, and Back asks first."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

#!/usr/bin/env node
// Tac at the Café tables, offline, on the 3D board. Screenshots each seeded
// board at iPhone SE and Pro Max sizes and measures what there is to tap.
// Then plays: picks up part of a stack and drops it a square at a time, with
// an Undo on the way, to finish a path; taps the top of a tall stack to place
// on the empty square behind it; looks through the other player's stack; and
// plays the first moves of a game against Bot, how-to-play and all.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-cafe-stones";
const seedFile = arg("seed");
const seed = seedFile ? JSON.parse(readFileSync(seedFile, "utf8")) : null;
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const SIZES = [
  ["se", { width: 320, height: 568 }],
  ["promax", { width: 430, height: 932 }],
];
/** Each seeded board, the words under it, and how many pieces stand on it. */
const PREVIEWS = [
  ["stones", "Place a piece, or tap your stack to move it", 7],
  ["stones-stacks", "Place a piece, or tap your stack to move it", 23],
  ["stones-end", "The path reaches the other side.", 24],
  ["stones-count", "Someone ran out of pieces. Flats on top: 7 to 6.", 37],
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const square = (n) => `cafe-stones-table-square-${n}`;

const helpers = (page) => {
  const id = (testId) => page.getByTestId(testId).first();
  const shows = (locator, timeout = 10_000) => locator.waitFor({ timeout }).then(() => true, () => false);
  const expect = async (what, ok) => {
    if (!(await ok)) {
      failures.push(what);
      await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
    }
  };
  const says = (words, timeout = 10_000) => shows(page.getByTestId("cafe-stones-words").getByText(words, { exact: true }), timeout);
  // A line cut off with "…" still has its whole text in the page, so measure it.
  const whole = () =>
    page
      .waitForFunction(() => {
        const words = document.querySelector('[data-testid="cafe-stones-words"]');
        return words !== null && words.clientHeight > 0 && words.scrollHeight <= words.clientHeight + 1;
      }, undefined, { timeout: 10_000 })
      .then(() => true, () => false);
  const label = async (testId) => (await id(testId).getAttribute("aria-label")) ?? "";
  const labelled = (testId, words, timeout = 10_000) =>
    page.waitForFunction(([name, part]) => document.querySelector(`[data-testid="${name}"]`)?.getAttribute("aria-label")?.includes(part), [testId, words], { timeout }).then(() => true, () => false);
  // The board's own touch handling sits over its squares, so tap where they are.
  const centre = async (testId) => {
    await id(testId).scrollIntoViewIfNeeded();
    const box = await id(testId).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const tap = async (testId) => {
    const { x, y } = await centre(testId);
    await page.mouse.click(x, y);
  };
  const marks = (...squares) =>
    page
      .waitForFunction((wanted) => [...document.querySelectorAll('[data-testid^="cafe-stones-table-mark-"]')].map((mark) => Number(mark.dataset.testid.split("-").pop())).sort((p, q) => p - q).join() === wanted, squares.join(), { timeout: 10_000 })
      .then(() => true, () => false);
  const open = async (preview) => {
    await page.goto(`${BASE}/games/cafe?preview=${preview}`);
    await id("cafe-board-stones").waitFor({ timeout: 30_000 });
  };
  const down = () => page.locator('[data-testid^="table3d-piece-"]').count();
  return { id, shows, expect, says, whole, label, labelled, centre, tap, marks, open, down };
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
    const { id, shows, expect, says, whole, tap, open, down } = helpers(page);
    const big = async (what, testId) => {
      const size = await id(testId).boundingBox();
      await expect(`${name} ${what}: ${testId} is at least 44pt each way`, Promise.resolve(size !== null && size.width >= 44 && size.height >= 44));
    };
    for (const [preview, words, standing] of PREVIEWS) {
      await open(preview);
      await expect(`${name} ${preview}: it says "${words}"`, says(words));
      await expect(`${name} ${preview}: none of those words are cut off`, whole());
      const pieces = await down();
      await expect(`${name} ${preview}: ${standing} pieces stand on the board, not ${pieces}`, Promise.resolve(pieces === standing));
      const board = await id("cafe-stones-table").boundingBox();
      await expect(`${name} ${preview}: the board fits the width`, Promise.resolve(board !== null && board.x >= 0 && board.x + board.width <= viewport.width));
      const ended = preview === "stones-end" || preview === "stones-count";
      for (const target of ended ? ["cafe-stones-turn-left"] : ["cafe-stones-turn-left", "cafe-stones-help", "cafe-stones-kind-flat"]) await big(preview, target);
      const last = await id(ended ? "cafe-local-rematch" : "cafe-stones-kind-flat").boundingBox();
      await expect(`${name} ${preview}: the board and what's under it are on screen together`, Promise.resolve(last !== null && last.y + last.height <= viewport.height));
      if (ended) await expect(`${name} ${preview}: the end card says who won`, shows(page.getByTestId("cafe-local-result").getByText("Player 1 wins", { exact: true })));
      else await expect(`${name} ${preview}: what each player has left is on show`, Promise.resolve((await id("cafe-stones-left-a").isVisible()) && (await id("cafe-stones-left-b").isVisible())));
      await page.screenshot({ path: `${OUT}/${name}-${preview}.png`, fullPage: true });
    }
    // With a stack picked up, its five number buttons are the narrowest things to tap.
    await open("stones-stacks");
    await tap(square(13));
    await expect(`${name} picked up: it holds five`, says("Holding 5. Tap a dot to go there."));
    await big("picked up", "cafe-stones-take-1");
    await big("picked up", "cafe-stones-take-5");
    await page.screenshot({ path: `${OUT}/${name}-picked-up.png` });
    await page.close();
  }

  const page = await browser.newPage({ ...PINNED, viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
  page.setDefaultTimeout(TIMEOUT_MS);
  await signIn(page);
  const { id, shows, expect, says, label, labelled, centre, tap, marks, open, down } = helpers(page);

  // Move a stack of three along the middle row, one stone to a square.
  await open("stones-last");
  await tap(square(13));
  await expect("move: a tap picks up all five", says("Holding 5. Tap a dot to go there."));
  await id("cafe-stones-take-3").click();
  await expect("move: then just three", says("Holding 3. Tap a dot to go there."));
  await expect("move: the four squares beside it are marked", marks(8, 12, 14, 18));
  await tap(square(12));
  await expect("move: one drops, two are still up", says("Holding 2. Tap a dot to drop one there, or drop them all here."));
  await expect("move: only that square and the next along are marked", marks(11, 12));
  await tap(square(11));
  await expect("move: one is still up", says("Holding 1. Tap a dot to move on, or drop it here."));
  await page.screenshot({ path: `${OUT}/play-moving.png` });
  await id("cafe-stones-undo").click();
  await expect("move: Undo takes back the last drop", says("Holding 2. Tap a dot to drop one there, or drop them all here."));
  await expect("move: and nothing has been played", Promise.resolve((await page.getByTestId("cafe-local-result").count()) === 0));
  await tap(square(11));
  await expect("move: dropped again", says("Holding 1. Tap a dot to move on, or drop it here."));
  await tap(square(10));
  await expect("move: all down, waiting for Done", says("All down. Tap Done to make this move."));
  await id("cafe-stones-done").click();
  await expect("move: Done makes the move, and the path wins", says("The path reaches the other side."));
  await expect("move: the path is marked", labelled(square(10), "in the winning path"));
  await expect("move: the end card shows", shows(id("cafe-local-result")));

  // Square 9 is empty, and the stack on 14 stands in front of it.
  await open("stones-stacks");
  await expect("behind: a stack stands in front of an empty square", Promise.resolve((await label(square(9))).endsWith("empty") && (await label(square(14))).includes("2 high")));
  const front = await centre(square(14));
  const behind = await centre(square(9));
  await page.mouse.click((front.x + behind.x * 2) / 3, behind.y + 8);
  await expect("behind: a tap just over the stack goes to the empty square", labelled(square(9), "flat stone"));

  // Look through a stack that isn't yours: nothing is picked up.
  await open("stones-stacks");
  await tap(square(14));
  await expect("look: it says whose it is and how high", says("Theirs, flat stone on top, 2 high"));
  await expect("look: and lists each stone from the top", labelled("cafe-stones-stack", "From the top: Theirs, Yours"));
  await expect("look: nothing is picked up", marks());

  // A new game against Bot.
  await page.goto(`${BASE}/games/cafe`);
  await id("cafe-local-picker-card").waitFor();
  await id("cafe-local-vs-bot").click();
  await id("cafe-local-stones").click();
  await expect("bot: how to play opens by itself the first time", shows(id("cafe-stones-how-to")));
  await page.screenshot({ path: `${OUT}/how-to.png` });
  await id("cafe-stones-how-to-close").click();
  await expect("bot: and closes", id("cafe-stones-how-to").waitFor({ state: "detached" }).then(() => true, () => false));
  await expect("bot: your first go is one of their stones", says("First go: place one of their stones"));
  await tap(square(12));
  await expect("bot: their stone is down", labelled(square(12), "Theirs, flat stone"));
  await expect("bot: Bot answers, and it's your go", says("Place a piece, or tap your stack to move it", 20_000));
  await expect("bot: two stones are down", Promise.resolve((await down()) === 2));
  await id("cafe-stones-kind-standing").click();
  await tap(square(12));
  await expect("bot: a tap on a taken square looks at it instead", says("Theirs, flat stone"));
  await tap(square(11));
  await expect("bot: the standing stone goes where it's tapped", labelled(square(11), "Yours, standing stone"));
  await expect("bot: and Bot answers again", says("Place a piece, or tap your stack to move it", 20_000));
  await page.screenshot({ path: `${OUT}/bot-replied.png` });
  await id("cafe-stones-help").click();
  await expect("bot: the question mark opens how to play", shows(id("cafe-stones-how-to")));
  await id("cafe-stones-how-to-close").click();
  await page.getByRole("button", { name: "Go back", exact: true }).first().click();
  await expect("bot: Back mid-game asks first", shows(page.getByText("This game ends if you leave.").first()));
  await page.getByRole("button", { name: "Stay", exact: true }).last().click();
  await expect("bot: Stay keeps the game", shows(id("cafe-board-stones")));

  // The second time, how to play stays shut: wait for the game to be playable, then look.
  await page.goto(`${BASE}/games/cafe`);
  await id("cafe-local-picker-card").waitFor();
  await id("cafe-local-vs-bot").click();
  await id("cafe-local-stones").click();
  await tap(square(12));
  await expect("again: the first tap plays, with no how-to in the way", labelled(square(12), "flat stone"));
  await page.close();
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Café Tac: each seeded board fits iPhone SE and Pro Max with 44pt buttons; part of a stack is picked up, dropped a square at a time, undone and finished into a winning path; a tap behind a stack goes to the empty square; the other player's stack can be looked through; Bot answers, how to play opens once, and Back asks first."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

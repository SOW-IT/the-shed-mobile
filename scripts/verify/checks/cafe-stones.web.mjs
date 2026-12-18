#!/usr/bin/env node
// Tac at the Café tables, offline, on the 3D board. Screenshots each seeded
// board at iPhone SE and Pro Max sizes and measures what there is to tap.
// Then plays: picks up part of a stack and drops it a square at a time, with
// an Undo on the way, to finish a path; taps the top of a tall stack to place
// on the empty square behind it; looks through the other player's stack; and
// plays the first moves of a game against Bot, how-to-play and all, where
// each first go places a flat stone of the other player's. In light
// and dark, the piece beside each name is the colour of its stones. Then by
// touch: a first tap shows the piece and a second places it, and a drag, a
// tilt or a pinch moves the board without placing or moving anything, with
// nothing in hand, with a piece showing and with a stack picked up.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { freshGamesEachLoad } from "../../lib/freshGames.mjs";

/** Each player's stones (shared/cafeStones.ts STONES_EACH). */
const STONES_EACH = 21;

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

const moveTheBoard = async (page) => {
  const { id, shows, expect, says, labelled, centre, marks, open } = helpers(page);
  const touches = await page.context().newCDPSession(page);
  // Fingers, as a phone sends them: each step is where every finger on the glass is.
  const touch = async (...steps) => {
    const send = (type, points) => touches.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(({ x, y }, finger) => ({ x, y, id: finger })) });
    await send("touchStart", steps[0]);
    for (const step of steps.slice(1)) await send("touchMove", step);
    await send("touchEnd", []);
  };
  // By touch throughout: a mouse left on the board aims, and stops aiming, as it goes.
  const press = async (n) => touch([await centre(typeof n === "number" ? square(n) : n)]);
  const glide = (from, dx, dy) => touch(...Array.from({ length: 11 }, (_, i) => [{ x: from.x + (dx * i) / 10, y: from.y + (dy * i) / 10 }]));
  const aiming = () => page.getByTestId("cafe-stones-table-preview").first().waitFor({ state: "attached", timeout: 3_000 }).then(() => true, () => false);
  /** Every square's label: what stands on each, whose it is and how high. */
  const standing = () => page.locator('[data-testid^="cafe-stones-table-square-"]').evaluateAll((all) => all.map((each) => each.getAttribute("aria-label")).join("; "));
  // The squares a screen reader finds move when the board comes to rest: wait for one to leave where it was.
  const leaves = (n, from) =>
    page
      .waitForFunction(
        ([name, x, y]) => {
          const box = document.querySelector(`[data-testid="${name}"]`)?.getBoundingClientRect();
          return box !== undefined && Math.hypot(box.x + box.width / 2 - x, box.y + box.height / 2 - y) > 8;
        },
        [square(n), from.x, from.y],
        { timeout: 5_000 }
      )
      .then(() => true, () => false);
  /** A drag across, one down and a pinch, starting on `from`: each moves the board, and leaves the stones and the words as they were. */
  const moves = async (what, from) => {
    const before = await standing();
    const words = await id("cafe-stones-words").textContent();
    const same = async () => (await standing()) === before && (await id("cafe-stones-words").textContent()) === words;
    const start = await centre(square(from));
    for (const [how, move] of [
      ["a drag", () => glide(start, 90, 4)],
      ["a tilt", () => glide(start, 2, 90)],
      ["a pinch", () => touch(...[20, 24, 28, 32, 36].map((apart) => [{ x: start.x - apart, y: start.y }, { x: start.x + apart, y: start.y }]))],
    ]) {
      const corner = await centre(square(0));
      await move();
      await expect(`${what}: ${how} moves the board`, leaves(0, corner));
      await expect(`${what}: ${how} places and moves nothing`, same());
    }
  };

  // From an empty square, where a tap would place: nothing in hand, then with the piece showing.
  await open("stones-stacks");
  await moves("board", 15);
  await page.screenshot({ path: `${OUT}/board-moved.png` });
  await press("cafe-stones-table-reset");
  await expect("reset: the board goes back", id("cafe-stones-table-reset").waitFor({ state: "detached", timeout: 5_000 }).then(() => true, () => false));
  await press(15);
  await expect("touch: a first tap shows the piece", aiming());
  await expect("touch: and says what to do next", says("Tap again to place it"));
  await expect("touch: without placing it", labelled(square(15), "empty"));
  await moves("piece showing", 15);
  await press(15);
  await expect("touch: a second tap places it, on the moved board", labelled(square(15), "Yours, flat stone"));

  // From your own stack, and from a marked square with the stack in hand, where a tap would drop one.
  await open("stones-last");
  await moves("own stack", 13);
  await press("cafe-stones-table-reset");
  await press(13);
  await expect("touch: one tap picks a stack up", says("Holding 5. Tap a dot to go there."));
  await press("cafe-stones-take-3");
  await expect("touch: three are held", says("Holding 3. Tap a dot to go there."));
  await moves("stack in hand", 12);
  await expect("stack in hand: the same squares are marked", marks(8, 12, 14, 18));
  await page.screenshot({ path: `${OUT}/board-moved-carrying.png` });
  await press(12);
  await expect("stack in hand: one tap on a dot drops one, on the moved board", says("Holding 2. Tap a dot to drop one there, or drop them all here."));
  await expect("stack in hand: Undo is there to take it back", shows(id("cafe-stones-undo")));
};

try {
  for (const [name, viewport] of SIZES) {
    const page = await browser.newPage({ ...PINNED, viewport, reducedMotion: "reduce" });
    page.setDefaultTimeout(TIMEOUT_MS);
    // Each goto to the Café opens its picker, not the game left a step ago.
    await freshGamesEachLoad(page);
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
    // Each player is one colour: the piece beside their name, the count of what they have left, and their stones.
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await open("stones-stacks");
      const tops = await page.evaluate(() => {
        // The last part of a piece drawn is its top face.
        const top = (selector) => {
          const all = document.querySelector(selector)?.querySelectorAll("*") ?? [];
          return [...all].map((part) => getComputedStyle(part).backgroundColor).filter((colour) => colour !== "rgba(0, 0, 0, 0)").pop() ?? "nothing";
        };
        const beside = (side) => top(`[data-testid="cafe-local-plate-${side}"] [data-testid^="cafe-token-"]`);
        const left = (side) => top(`[data-testid="cafe-stones-left-${side}"]`);
        return { a: [beside("a"), left("a")], b: [beside("b"), left("b")] };
      });
      await expect(`${name} ${colorScheme}: each player's name has their own stone beside it (${JSON.stringify(tops)})`, Promise.resolve(tops.a[0] === tops.a[1] && tops.b[0] === tops.b[1] && tops.a[0] !== tops.b[0] && tops.a[0] !== "nothing"));
      await page.screenshot({ path: `${OUT}/${name}-colours-${colorScheme}.png` });
    }
    await page.emulateMedia({ colorScheme: PINNED.colorScheme ?? "light", reducedMotion: "reduce" });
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
  // Each goto to the Café opens its picker, not the game left a step ago.
  await freshGamesEachLoad(page);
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
  // By keyboard: nothing behind the panel can be reached, so Enter can't place a piece under it.
  const focused = (testId) => page.waitForFunction((name) => document.activeElement?.getAttribute("data-testid") === name, testId, { timeout: 5_000 }).then(() => true, () => false);
  await expect("how to play: the keyboard starts on Got it", focused("cafe-stones-how-to-close"));
  const reached = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    reached.push(await page.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? ""));
  }
  const under = reached.filter((name) => name.startsWith("cafe-stones-") && !name.startsWith("cafe-stones-how-to"));
  await expect(`how to play: Tab goes round the page and never to the game behind (${under.join()})`, Promise.resolve(under.length === 0 && reached.includes("cafe-stones-how-to-close")));
  await id("cafe-stones-how-to-close").focus();
  await page.keyboard.press("Enter");
  await expect("how to play: Enter closes it, and the keyboard goes to its button", focused("cafe-stones-help"));
  await expect("bot: and closes", id("cafe-stones-how-to").waitFor({ state: "detached" }).then(() => true, () => false));
  // The opening: your first stone is Bot's, flat, with no piece to choose.
  await expect("bot: your first go places a stone for Bot", says("Place a stone for Bot"));
  await expect("bot: with no stone or capstone to choose", Promise.resolve((await page.getByTestId("cafe-stones-kind-standing").count()) === 0 && (await page.getByTestId("cafe-stones-kind-cap").count()) === 0));
  await page.screenshot({ path: `${OUT}/opening.png` });
  await tap(square(12));
  await expect("bot: the stone down is Bot's", labelled(square(12), "Theirs, flat stone"));
  await expect("bot: and comes out of Bot's pieces", labelled("cafe-stones-left-b", `${STONES_EACH - 1} stones`));
  await expect("bot: Bot answers with one of yours, and it's your go", says("Place a piece, or tap your stack to move it", 20_000));
  await expect("bot: two stones are down", Promise.resolve((await down()) === 2));
  await expect("bot: now every piece can be chosen", Promise.resolve((await id("cafe-stones-kind-standing").isEnabled()) && (await id("cafe-stones-kind-cap").isEnabled())));
  await page.screenshot({ path: `${OUT}/opening-answered.png` });
  // Bot's first stone is one of yours, on any square but 12.
  const labels = await Promise.all(Array.from({ length: 25 }, (_, n) => label(square(n))));
  await expect(`bot: Bot put down one of your stones (${labels.filter((each) => !each.endsWith("empty")).join("; ")})`, Promise.resolve(labels.filter((each) => each.includes("Yours, flat stone")).length === 1));
  await expect("bot: and your pieces paid for it", labelled("cafe-stones-left-a", `${STONES_EACH - 1} stones`));
  const empty = labels.findIndex((each) => each.endsWith("empty"));
  await id("cafe-stones-kind-standing").click();
  await tap(square(12));
  await expect("bot: a tap on a taken square looks at it instead", says("Theirs, flat stone"));
  await tap(square(empty));
  await expect("bot: the standing stone goes where it's tapped", labelled(square(empty), "Yours, standing stone"));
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
  await expect("again: the first tap plays, with no how-to in the way", labelled(square(12), "Theirs, flat stone"));
  await page.close();

  const phone = await (await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce" })).newPage();
  phone.setDefaultTimeout(TIMEOUT_MS);
  // Each goto to the Café opens its picker, not the game left a step ago.
  await freshGamesEachLoad(phone);
  // A touch browser on a Mac looks like an iPad, which the web page sends on to the app once a session (src/app/+html.tsx).
  await phone.addInitScript(() => sessionStorage.setItem("shedAppBounce", "1"));
  await signIn(phone);
  await moveTheBoard(phone);
  await phone.close();
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Café Tac: each seeded board fits iPhone SE and Pro Max with 44pt buttons; part of a stack is picked up, dropped a square at a time, undone and finished into a winning path; a tap behind a stack goes to the empty square; the other player's stack can be looked through; each first go places a flat stone for the other player, with no piece to choose; Bot answers, how to play opens once, and Back asks first; by touch a first tap shows the piece and a second places it, and a drag, a tilt or a pinch never places or moves a stone."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

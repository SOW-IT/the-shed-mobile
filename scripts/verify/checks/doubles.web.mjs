#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-doubles";
const TIMEOUT_MS = 60_000;
const SAVED_KEY = "games.doubles.run";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const pageErrors = [];

const run = async (label, viewport, steps, options = {}) => {
  const page = await browser.newPage({ ...PINNED, viewport, ...options });
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => pageErrors.push(`${label}: ${failureLine(error)}`));
  try {
    await steps(page);
  } catch (error) {
    failures.push(`${label}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  } finally {
    await page.close();
  }
};

const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const id = (page, testId) => page.getByTestId(testId).first();
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (ok, ms = 8000) => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await ok()) return true;
    await pause(50);
  }
  return ok();
};
const seen = (locator, timeout = 8000) => locator.waitFor({ timeout }).then(() => true, () => false);
const ready = (page) => page.getByText(/press an arrow, to start/).first().waitFor({ timeout: 120_000 });
const score = async (page) => Number((await id(page, "game-score").textContent()).replace(/,/g, ""));
const cells = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-testid^="doubles-cell-"]')]
      .map((el) => [Number(el.getAttribute("data-testid").slice("doubles-cell-".length)), el.textContent.trim()])
      .sort((a, b) => a[0] - b[0])
      .map(([cell, value]) => `${cell}:${value}`)
      .join(" ")
  );
const tileBoxes = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-testid^="doubles-cell-"]')].map((el) => {
      const box = el.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), opacity: Number(getComputedStyle(el).opacity) };
    })
  );
const settled = async (page) => {
  let last = "";
  return until(async () => {
    const boxes = await tileBoxes(page);
    const widest = Math.max(...boxes.map((box) => box.width));
    const now = JSON.stringify(boxes);
    const still = now === last && boxes.every((box) => box.width === widest && box.opacity === 1);
    last = now;
    return still;
  }, 5000);
};
const savedMoves = (page) =>
  page.evaluate((key) => {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved).moves : null;
  }, SAVED_KEY);
const savedScore = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)).score, SAVED_KEY);
const forget = (page) => page.evaluate((key) => localStorage.removeItem(key), SAVED_KEY);
const blur = (page) => page.evaluate(() => document.activeElement?.blur());

await run("merge-by-key", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games/doubles?drill=merge`);
  await ready(page);
  await id(page, "doubles-board").waitFor();
  await page.screenshot({ path: `${OUT}/doubles-start-card.png` });
  const before = await cells(page);
  await expect(page, `the merge drill starts on its pinned board (${before})`, before === "0:2 1:2 4:4 8:8");
  await blur(page);
  await page.keyboard.press("ArrowUp");
  await pause(300);
  await expect(page, "a key that can't move anything changes nothing, and brings no new tile", (await cells(page)) === before && (await score(page)) === 0);
  await page.keyboard.press("ArrowLeft");
  await expect(page, "ArrowLeft merges the pair of 2s into a 4 at the left edge", until(async () => (await cells(page)).startsWith("0:4 ")));
  const after = await cells(page);
  await expect(page, `the 4 and 8 stayed, and one new tile came (${after})`, after.includes("4:4") && after.includes("8:8") && after.split(" ").length === 4);
  await expect(page, "the score is the merged tile's value", (await score(page)) === 4);
  await expect(page, "the tiles come to rest after the move", settled(page));
  await page.screenshot({ path: `${OUT}/doubles-merged.png` });
});

// Samples cell 0 on every animation frame from the key press until the merge has settled: which
// tiles (live or merging away) cover its centre, drawn and at least half a cell wide, and where the
// tile coming from cell 1 is. Tile views are plain elements on web, so a frame with nothing over
// the centre is a frame where the player sees an empty slot.
const mergeFrames = (page, key) =>
  page.evaluate(async (key) => {
    const tiles = () => [...document.querySelectorAll('[data-testid^="doubles-cell-"], [data-testid^="doubles-ghost-"]')];
    const home = document.querySelector('[data-testid="doubles-cell-0"]').getBoundingClientRect();
    const from = document.querySelector('[data-testid="doubles-cell-1"]').getBoundingClientRect();
    const cx = home.x + home.width / 2;
    const cy = home.y + home.height / 2;
    const frames = [];
    const sample = () => {
      const over = [];
      let mover = null;
      for (const el of tiles()) {
        const box = el.getBoundingClientRect();
        const value = el.textContent.trim();
        const drawn = Number(getComputedStyle(el).opacity) > 0;
        if (drawn && box.width >= home.width / 2 && box.left <= cx && cx <= box.right && box.top <= cy && cy <= box.bottom) {
          over.push({ value, width: Math.round(box.width) });
        }
        if (el.dataset.testid.startsWith("doubles-ghost-") && Math.abs(box.top - home.top) < 1 && box.left > home.left + 1) {
          mover = Math.round(box.left);
        }
      }
      frames.push({ over, mover });
    };
    sample();
    document.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, bubbles: true }));
    const start = performance.now();
    while (performance.now() - start < 700) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      sample();
    }
    return { frames, cell: Math.round(home.width), fromX: Math.round(from.left), homeX: Math.round(home.left) };
  }, key);

for (const [label, options] of [["merge-frames", {}], ["merge-frames-still", { reducedMotion: "reduce" }]]) {
  await run(label, { width: 390, height: 844 }, async (page) => {
    await page.goto(`${BASE}/games/doubles?drill=merge`);
    await ready(page);
    await id(page, "doubles-board").waitFor();
    await blur(page);
    const { frames, cell, fromX, homeX } = await mergeFrames(page, "ArrowLeft");
    const blank = frames.findIndex((frame) => frame.over.length === 0);
    await expect(page, `${label}: cell 0 is never empty during the merge (frame ${blank} of ${frames.length} had no tile over it)`, blank === -1);
    const last = frames.at(-1).over.map((tile) => tile.value);
    await expect(page, `${label}: the merge ends on the 4 (${last.join(",")})`, last.includes("4"));
    const shown = frames.findIndex((frame) => frame.over.some((tile) => tile.value === "4"));
    await expect(page, `${label}: the 4 shows within the merge`, shown !== -1);
    if (label === "merge-frames") {
      const sliding = frames.slice(0, Math.max(shown, 0)).some((frame) => frame.mover !== null && frame.mover > homeX && frame.mover < fromX);
      await expect(page, `${label}: the 2 from cell 1 slides onto cell 0 before the 4 shows`, sliding);
      const popped = frames.some((frame) => frame.over.some((tile) => tile.value === "4" && tile.width > cell * 1.03));
      await expect(page, `${label}: the 4 pops`, popped);
      await expect(page, `${label}: until the 4 shows, the 2 that was slid into stays`, frames.slice(0, Math.max(shown, 0)).every((frame) => frame.over.some((tile) => tile.value === "2")));
    }
  }, options);
}

await run("merge-by-swipe", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games/doubles?drill=merge`);
  await ready(page);
  const board = await id(page, "doubles-board").boundingBox();
  const sx = board.x + board.width * 0.8;
  const sy = board.y + board.height * 0.6;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx - 80, sy, { steps: 5 });
  await page.mouse.move(sx - 80, sy + 120, { steps: 5 });
  await page.mouse.up();
  await expect(page, "a swipe left merges the pair of 2s", until(async () => (await cells(page)).startsWith("0:4 ")));
  const after = await cells(page);
  await expect(page, `the rest of a long swipe isn't a second move (${after})`, after.split(" ").length === 4 && after.includes("4:4"));
});

await run("milestone", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games/doubles?drill=milestone`);
  await ready(page);
  await blur(page);
  await page.keyboard.press("ArrowLeft");
  await expect(page, "making 2048 asks whether to keep going", seen(id(page, "doubles-milestone")));
  await expect(page, "the tiles come to rest after the move", settled(page));
  await page.screenshot({ path: `${OUT}/doubles-milestone.png` });
  const asked = await cells(page);
  await page.keyboard.press("ArrowRight");
  await pause(300);
  await expect(page, "while it asks, a key does nothing", (await cells(page)) === asked);
  await id(page, "doubles-milestone-yes").getByRole("button", { name: "Keep going" }).click();
  await expect(page, "Keep going closes the question", id(page, "doubles-milestone").waitFor({ state: "hidden", timeout: 5000 }).then(() => true, () => false));
  await page.keyboard.press("ArrowRight");
  await expect(page, "and the board moves again", until(async () => (await cells(page)) !== asked));
  await expect(page, "the 2048 tile is still there", (await cells(page)).includes(":2048"));
});

await run("game-over", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games`);
  await id(page, "games-open-doubles").waitFor();
  await page.goto(`${BASE}/games/doubles?drill=last`);
  await ready(page);
  await blur(page);
  await page.keyboard.press("ArrowLeft");
  await id(page, "game-over").waitFor({ timeout: 10_000 });
  await page.screenshot({ path: `${OUT}/doubles-game-over.png` });
  const detail = await id(page, "game-over-detail").textContent();
  await expect(page, `the card says nothing can move (${detail})`, /nothing can move/.test(detail ?? ""));
  await expect(page, "the final score is the run's", Number((await id(page, "game-final-score").textContent()).replace(/,/g, "")) === 4);
  await expect(page, "a drill isn't saved", page.getByText("Practice run. Not saved.").first().isVisible());
  await id(page, "game-over-back").getByRole("button", { name: "Go back" }).click();
  await expect(page, "Go back comes back to the Games list", seen(id(page, "games-open-doubles"), 20_000));
});

await run("resume", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games`);
  await forget(page);
  await id(page, "games-open-doubles").click();
  await page.waitForURL(/\/games\/doubles/);
  await ready(page);
  await blur(page);
  for (const target of [1, 2]) {
    let moved = false;
    for (const key of ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"]) {
      await page.keyboard.press(key);
      moved = await until(async () => (await savedMoves(page)) === target, 1500);
      if (moved) break;
    }
    await expect(page, `the run is saved on the device after move ${target}`, moved);
  }
  const moves = await savedMoves(page);
  const board = await cells(page);
  const points = await savedScore(page);
  await expect(page, `the bar shows the saved score (${points})`, until(async () => (await score(page)) === points, 1500));

  await page.getByRole("button", { name: "Back to the games" }).click();
  await expect(page, "leaving a saved run doesn't ask", seen(id(page, "games-open-doubles"), 10_000));
  await expect(page, "and nothing asked to leave", !(await page.getByText("Leave this game?").first().isVisible()));
  await id(page, "games-open-doubles").click();
  await id(page, "doubles-end").waitFor({ timeout: 20_000 });
  await expect(page, "coming back skips the start card", !(await page.getByText(/to start/).first().isVisible()));
  await expect(page, `the board is where it was (${board})`, until(async () => (await cells(page)) === board));
  await expect(page, "and so is the score", (await score(page)) === points);
  await expect(page, "the tiles come to rest after the move", settled(page));
  await page.screenshot({ path: `${OUT}/doubles-resumed.png` });

  await page.reload();
  await id(page, "doubles-end").waitFor({ timeout: 120_000 });
  await expect(page, `a reload comes back to the same board (${board})`, until(async () => (await cells(page)) === board));
  await expect(page, "with the same moves saved", (await savedMoves(page)) === moves);

  await id(page, "doubles-end").click();
  await id(page, "doubles-end-ask").waitFor();
  const asked = await cells(page);
  const box = await id(page, "game-play-area").boundingBox();
  for (const [dx, dy] of [[-90, 0], [90, 0], [0, -90], [0, 90]]) {
    const sx = box.x + box.width / 2;
    const sy = box.y + box.height * 0.85;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(sx + dx, sy + dy, { steps: 5 });
    await page.mouse.up();
  }
  await pause(300);
  await expect(page, "swipes behind the question don't move the board", (await cells(page)) === asked);
  await page.screenshot({ path: `${OUT}/doubles-end-ask.png` });
  await id(page, "doubles-end-ask-yes").getByRole("button", { name: "End run" }).click();
  await id(page, "game-over").waitFor({ timeout: 10_000 });
  const detail = await id(page, "game-over-detail").textContent();
  await expect(page, `the card says the run was ended (${detail})`, /ended this run/.test(detail ?? ""));
  await expect(page, "an ended run is no longer saved", until(async () => (await savedMoves(page)) === null));
  await id(page, "game-over-back").getByRole("button", { name: "Go back" }).click();
  await id(page, "games-open-doubles").click();
  await expect(page, "the next game starts on a new board", seen(page.getByText(/press an arrow, to start/).first(), 20_000));
});

for (const viewport of [{ width: 900, height: 700 }, { width: 667, height: 375 }]) {
  const size = `${viewport.width}x${viewport.height}`;
  await run(`looks-${size}`, viewport, async (page) => {
    await page.goto(`${BASE}/games/doubles?drill=merge`);
    await ready(page);
    await page.screenshot({ path: `${OUT}/doubles-start-${size}.png` });
    const board = await id(page, "doubles-board").boundingBox();
    await expect(page, `the board fits the window at ${size}`, board && board.y >= 0 && board.y + board.height <= viewport.height + 0.5 && board.x >= 0 && board.x + board.width <= viewport.width + 0.5);
    await page.goto(`${BASE}/games/doubles?drill=tiles`);
    await id(page, "doubles-cell-15").waitFor({ timeout: 120_000 });
    await page.screenshot({ path: `${OUT}/doubles-tiles-${size}.png` });
  });
}

await browser.close();
for (const error of pageErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Doubles: an arrow key and a swipe each merging a pair once, the merged cell never empty during a merge (with motion and with Reduce Motion), the moving tile sliding in and the new tile popping, one new tile a move, a no-op key, the 2048 question and playing on, the last move ending a run with Go back, a run that comes back after leaving and after a reload, ending a run by hand, and the board at 900x700 and 667x375."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

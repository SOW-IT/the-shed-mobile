#!/usr/bin/env node
// A game in progress survives the app restarting (a reload on the web: what
// an update or a deploy does) and a cold start at the home screen lands back
// in it. Stack: a run under way comes back paused with its score, and opening
// the app at "/" goes straight to it; leaving lets it go. Café Games against
// Bot: the board and Bot come back. Spot On: a turn left on its secret comes
// back on passing the phone, never showing the spot to whoever holds it.
// And with an update waiting (?otaPreview=ready), a game says it applies
// when you leave.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-games-keep-progress";
const TIMEOUT_MS = 60_000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

try {
  const page = await browser.newPage({ ...PINNED, viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(TIMEOUT_MS);
  const id = (testId) => page.getByTestId(testId).first();
  const shows = (locator, timeout = 15_000) => locator.waitFor({ timeout }).then(() => true, () => false);
  const expect = async (what, ok) => {
    if (!(await ok)) {
      failures.push(what);
      await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
    }
  };
  const text = async (testId) => (await id(testId).textContent())?.trim() ?? "";
  const kept = (kind) => page.waitForFunction((key) => localStorage.getItem(key) !== null, `games.kept.${kind}`, { timeout: 15_000 }).then(() => true, () => false);
  const paused = () => page.getByText("Game paused", { exact: true }).first();

  // Stack: start a run and drop a bale, then reload mid-run.
  await page.goto(`${BASE}/games/stack`);
  await id("game-score").waitFor();
  // Space starts the run, then drops bales until one has landed: a score of
  // 0 would match a fresh game's, so the score after the reload says nothing.
  await page.keyboard.press("Space");
  await expect(
    "Stack: a bale lands",
    (async () => {
      for (let tries = 0; tries < 3; tries++) {
        await page.keyboard.press("Space");
        const landed = await page.waitForFunction(() => document.querySelector('[data-testid="game-score"]')?.textContent?.trim() !== "0", undefined, { timeout: 2_000 }).then(() => true, () => false);
        if (landed) return true;
      }
      return false;
    })()
  );
  await expect("Stack: the run in progress is kept on the phone", kept("stack"));
  const score = await text("game-score");
  await page.screenshot({ path: `${OUT}/stack-playing.png` });
  await page.reload();
  await expect("Stack: after a reload the run is back, paused", shows(paused()));
  await expect(`Stack: with its score (${score})`, Promise.resolve((await text("game-score")) === score));
  await page.screenshot({ path: `${OUT}/stack-after-reload.png` });

  // A cold start at the home screen opens the game it closed in.
  await page.goto(`${BASE}/`);
  await expect("Stack: a cold start at / lands back in the game", page.waitForURL(/\/games\/stack/, { timeout: 30_000 }).then(() => true, () => false));
  await expect("Stack: paused, with its score", shows(paused()));
  await expect(`Stack: still ${score}`, Promise.resolve((await text("game-score")) === score));
  await page.screenshot({ path: `${OUT}/stack-cold-start.png` });

  // Leaving the game lets it go.
  await page.getByText("Leave game", { exact: true }).first().click();
  await expect(
    "Stack: leaving lets the run go",
    page.waitForFunction(() => localStorage.getItem("games.kept.stack") === null, undefined, { timeout: 10_000 }).then(() => true, () => false)
  );

  // Café Games against Bot: one move each, then reload.
  await page.goto(`${BASE}/games/cafe`);
  await id("cafe-local-vs-bot").click();
  await id("cafe-local-ticTacToe").click();
  const cell = await id("cafe-cell-4").boundingBox();
  await page.mouse.click(cell.x + cell.width / 2, cell.y + cell.height / 2);
  await expect("Café: Bot replies", shows(page.getByLabel(/theirs/).first()));
  await expect("Café: the game is kept on the phone", kept("cafe"));
  await page.screenshot({ path: `${OUT}/cafe-playing.png` });
  await page.reload();
  await expect("Café: after a reload the board is back", shows(id("cafe-board-ticTacToe")));
  await expect("Café: with my move", shows(page.getByLabel("Row 2, column 2, yours").first()));
  await expect("Café: and Bot's", shows(page.getByLabel(/theirs/).first()));
  await expect("Café: still against Bot", Promise.resolve((await text("cafe-local-name-b")) === "Bot"));
  await page.screenshot({ path: `${OUT}/cafe-after-reload.png` });

  // Spot On: a turn left on the clue-giver's secret.
  await page.goto(`${BASE}/games/spot-on`);
  await id("spot-on-start").click();
  // Each step ignores taps for a moment (STEP_TAP_GUARD_MS): click until it moves on.
  await expect(
    "Spot On: the secret shows",
    (async () => {
      for (let tries = 0; tries < 20; tries++) {
        await id("spot-on-show").click();
        if (await shows(id("spot-on-hide"), 500)) return true;
      }
      return false;
    })()
  );
  await expect("Spot On: the turn is kept on the phone", kept("spot-on"));
  await page.reload();
  await expect("Spot On: after a reload the turn is back, on passing the phone", shows(id("spot-on-show")));
  await expect("Spot On: the secret spot isn't showing", Promise.resolve((await id("spot-on-hide").count()) === 0));
  await page.screenshot({ path: `${OUT}/spot-on-after-reload.png` });

  // An update waiting: a game says so, briefly.
  await page.goto(`${BASE}/games/stack?otaPreview=ready`);
  await expect("An update waiting: the game says it applies when you leave", shows(page.getByText("Update ready: applies when you leave the game").first()));
  await page.screenshot({ path: `${OUT}/update-waiting-note.png` });
  await page.close();
} catch (error) {
  // The first line says what timed out; the call log's "waiting for" line says on what.
  const lines = String(error).split("\n");
  failures.push([lines[0], lines.find((line) => line.includes("waiting for"))?.trim()].filter(Boolean).join(" "));
  for (const open of browser.contexts().flatMap((context) => context.pages())) await open.screenshot({ path: `${OUT}/failed-error.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Games keep progress: Stack, Café Games against Bot and Spot On come back after a reload, a cold start at / lands back in Stack, leaving lets it go, and a waiting update says it applies when you leave."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

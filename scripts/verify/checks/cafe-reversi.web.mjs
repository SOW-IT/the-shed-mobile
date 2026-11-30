#!/usr/bin/env node
// Reversi at the Café tables, offline. Screenshots each seeded board (a game
// in progress, a pass, the end against Cinna) at iPhone SE and Pro Max
// sizes, then plays: picks Cinna, checks only the games Cinna plays are offered, plays a
// legal square and waits for the reply, shows a square that flips nothing
// does nothing, and that Back mid-game asks first.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-cafe-reversi";
const seedFile = arg("seed");
const seed = seedFile ? JSON.parse(readFileSync(seedFile, "utf8")) : null;
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const SIZES = [
  ["se", { width: 320, height: 568 }],
  ["promax", { width: 430, height: 932 }],
];
const PREVIEWS = ["reversi", "reversi-pass", "reversi-end"];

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
  // The board's own touch handling sits over its squares, so tap where they are.
  const tap = async (testId) => {
    const box = await id(testId).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  const turnSays = (words, timeout = 5_000) => page.getByTestId("cafe-local-turn").getByText(words, { exact: true }).waitFor({ timeout }).then(() => true, () => false);
  const text = async (testId) => (await id(testId).textContent())?.trim() ?? "";
  await work({ id, shows, expect, tap, text, turnSays });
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
    await run(page, async ({ id, shows, expect, text }) => {
      for (const preview of PREVIEWS) {
        await page.goto(`${BASE}/games/cafe?preview=${preview}`);
        await expect(`${name} ${preview}: the board shows`, shows(id("cafe-board-reversi"), 30_000));
        if (preview === "reversi") await expect(`${name} ${preview}: legal squares are marked`, shows(page.locator('[data-testid^="cafe-hint-"]').first()));
        if (preview === "reversi-pass") await expect(`${name} ${preview}: the pass note says who goes again`, Promise.resolve(/has no move, so .+ goes again\./.test(await text("cafe-local-pass"))));
        if (preview === "reversi-end") {
          await expect(`${name} ${preview}: the end card shows the disc count`, shows(id("cafe-local-result")));
          await expect(`${name} ${preview}: the end card has a score`, Promise.resolve(/\d+–\d+/.test(await text("cafe-local-result"))));
        }
        await page.screenshot({ path: `${OUT}/${name}-${preview}.png`, fullPage: true });
      }
      // The whole board fits across the phone.
      const box = await id("cafe-board-reversi").boundingBox();
      await expect(`${name}: the board fits the width`, Promise.resolve(box !== null && box.x >= 0 && box.x + box.width <= viewport.width));
    });
    await page.close();
  }

  const page = await browser.newPage({ ...PINNED, viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(TIMEOUT_MS);
  // Cinna replies on a timer (BOT_THINK_MS); the clock is held around the
  // move so "Cinna's turn" can't pass before it's looked for.
  await page.clock.install();
  await signIn(page);
  await run(page, async ({ id, shows, expect, tap, text, turnSays }) => {
    await page.goto(`${BASE}/games/cafe`);
    await id("cafe-local-picker-card").waitFor();
    await id("cafe-local-vs-bot").click();
    await expect("bot: Cinna's name takes the second seat", Promise.resolve((await text("cafe-local-name-b")) === "Cinna"));
    await expect("bot: only games Cinna plays are offered", Promise.resolve((await page.getByTestId("cafe-local-fourInARow").count()) === 0));
    await page.screenshot({ path: `${OUT}/bot-picker.png` });
    await id("cafe-local-reversi").click();
    await id("cafe-board-reversi").waitFor();
    await expect("bot: four legal opening squares are marked", Promise.resolve((await page.locator('[data-testid^="cafe-hint-"]').count()) === 4));
    // A square that flips nothing does nothing.
    await tap("cafe-square-0");
    await expect("bot: a square that flips nothing is ignored", Promise.resolve((await text("cafe-local-turn")) === "Your turn"));
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
    await tap("cafe-square-19");
    await expect("bot: after my move it's Cinna's", turnSays("Cinna's turn"));
    await page.clock.runFor(2_000);
    await expect("bot: Cinna replies", turnSays("Your turn"));
    await page.clock.resume();
    await page.screenshot({ path: `${OUT}/bot-replied.png` });
    await page.getByRole("button", { name: "Go back", exact: true }).first().click();
    await expect("bot: Back mid-game asks first", shows(page.getByText("This game ends if you leave.").first()));
    await page.getByRole("button", { name: "Stay", exact: true }).last().click();
    await expect("bot: Stay keeps the game", shows(id("cafe-board-reversi")));
  });
  await page.close();
} catch (error) {
  failures.push(String(error).split("\n")[0]);
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Café Reversi: each seeded board shows at iPhone SE and Pro Max sizes; against Cinna only the games Cinna plays are offered, a legal square plays and Cinna replies, a square that flips nothing is ignored, and Back asks first."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

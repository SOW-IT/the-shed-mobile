#!/usr/bin/env node
// Mancala at the Café tables, offline. Screenshots each seeded board (a game
// in progress, an extra turn, a capture against Bot, the end against
// Bot) at iPhone SE and Pro Max sizes, then plays: picks Bot, sows a pit
// and checks the stones move, shows a finger's preview, that the other
// player's pit and an empty pit do nothing, that Bot replies, and that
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
const OUT = arg("out") ?? "check-cafe-mancala";
const seedFile = arg("seed");
const seed = seedFile ? JSON.parse(readFileSync(seedFile, "utf8")) : null;
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const SIZES = [
  ["se", { width: 320, height: 568 }],
  ["promax", { width: 430, height: 932 }],
];
const PREVIEWS = ["mancala", "mancala-again", "mancala-capture", "mancala-end"];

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
  // The board's own touch handling sits over its pits, so tap where they are.
  const tap = async (testId) => {
    await id(testId).scrollIntoViewIfNeeded();
    const { x, y } = await centre(testId);
    await page.mouse.click(x, y);
  };
  const turnSays = (words, timeout = 5_000) => page.getByTestId("cafe-local-turn").getByText(words, { exact: true }).waitFor({ timeout }).then(() => true, () => false);
  const text = async (testId) => (await id(testId).textContent())?.trim() ?? "";
  const count = async (index) => Number(await text(`cafe-count-${index}`));
  await work({ id, shows, expect, tap, text, turnSays, count, centre });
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
        await expect(`${name} ${preview}: the board shows`, shows(id("cafe-board-mancala"), 30_000));
        await expect(`${name} ${preview}: every pit and store shows its count`, Promise.resolve((await page.locator('[data-testid^="cafe-count-"]').count()) === 14));
        if (preview === "mancala-again") await expect(`${name} ${preview}: the note says who goes again`, Promise.resolve(/store: .+ goes? again\./.test(await text("cafe-local-pass"))));
        if (preview === "mancala-capture") await expect(`${name} ${preview}: the note says what was captured`, Promise.resolve(/captured \d+ stones\./.test(await text("cafe-local-pass"))));
        if (preview === "mancala-end") {
          await expect(`${name} ${preview}: the end card shows`, shows(id("cafe-local-result")));
          await expect(`${name} ${preview}: the end card has the store count`, Promise.resolve(/29–19/.test(await text("cafe-local-result"))));
        }
        await page.screenshot({ path: `${OUT}/${name}-${preview}.png`, fullPage: true });
      }
      const box = await id("cafe-board-mancala").boundingBox();
      await expect(`${name}: the board fits the width`, Promise.resolve(box !== null && box.x >= 0 && box.x + box.width <= viewport.width));
      const pit = await id("cafe-pit-0").boundingBox();
      await expect(`${name}: a pit is at least 44pt each way`, Promise.resolve(pit !== null && pit.width >= 44 && pit.height >= 44));
    });
    await page.close();
  }

  const page = await browser.newPage({ ...PINNED, viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(TIMEOUT_MS);
  // Bot replies on a timer (its thinking time plus the sowing's); the clock
  // is held around the move so the stones and "Bot's turn" can be looked at.
  await page.clock.install();
  await signIn(page);
  await run(page, async ({ id, shows, expect, tap, text, turnSays, count, centre }) => {
    await page.goto(`${BASE}/games/cafe`);
    await id("cafe-local-picker-card").waitFor();
    await id("cafe-local-vs-bot").click();
    await expect("bot: Mancala is offered against Bot", shows(id("cafe-local-mancala")));
    await id("cafe-local-mancala").click();
    await id("cafe-board-mancala").waitFor();
    await expect("bot: the board opens with four in every pit", Promise.resolve((await count(0)) === 4 && (await count(12)) === 4 && (await count(6)) === 0));
    // Bot's pits, and the stores, do nothing.
    await tap("cafe-pit-9");
    await expect("bot: Bot's pit is ignored", Promise.resolve((await text("cafe-local-turn")) === "Your turn" && (await count(9)) === 4));
    // A finger on a pit shows where its stones will fall, before letting go.
    const { x, y } = await centre("cafe-pit-3");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await expect("bot: a finger shows the stones' path", shows(id("cafe-board-mancala-preview"), 3_000));
    await page.screenshot({ path: `${OUT}/bot-preview.png` });
    await page.mouse.up();
    await pauseClock(page, 100);
    await expect("bot: after my sowing it's Bot's", turnSays("Bot's turn"));
    // Pit 3's four stones fall in 4, 5, the store and Bot's first pit, a stone at a time.
    await page.clock.runFor(200);
    await page.screenshot({ path: `${OUT}/bot-sowing.png` });
    await expect("bot: the stones are still being sown", Promise.resolve((await count(7)) === 4));
    // Each stone's timer is set after the one before has shown, so step the clock.
    for (let step = 0; step < 5; step++) await page.clock.runFor(180);
    await expect("bot: the sowing lands", Promise.resolve((await count(3)) === 0 && (await count(6)) === 1 && (await count(7)) === 5));
    // Bot may land in its store and go again, so give it a few goes.
    let replied = false;
    for (let tries = 0; tries < 60 && !replied; tries++) {
      await page.clock.runFor(200);
      replied = await turnSays("Your turn", 100);
    }
    await expect("bot: Bot replies", Promise.resolve(replied));
    await page.clock.runFor(3_000);
    await page.clock.resume();
    await page.screenshot({ path: `${OUT}/bot-replied.png` });
    // An empty pit of mine does nothing.
    let empty = null;
    for (let pit = 0; pit < 6 && empty === null; pit++) if ((await count(pit)) === 0) empty = pit;
    if (empty !== null) {
      const before = await text("cafe-count-6");
      await tap(`cafe-pit-${empty}`);
      await expect("bot: an empty pit is ignored", Promise.resolve((await text("cafe-local-turn")) === "Your turn" && (await text("cafe-count-6")) === before));
    }
    await page.getByRole("button", { name: "Go back", exact: true }).first().click();
    await expect("bot: Back mid-game asks first", shows(page.getByText("This game ends if you leave.").first()));
    await page.getByRole("button", { name: "Stay", exact: true }).last().click();
    await expect("bot: Stay keeps the game", shows(id("cafe-board-mancala")));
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
    ? "Café Mancala: each seeded board shows at iPhone SE and Pro Max sizes with a count on every pit; against Bot a finger shows the stones' path, a sowing lands a stone at a time and Bot replies, Bot's pits and an empty pit are ignored, and Back asks first."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

#!/usr/bin/env node
// The World's arcade lists the party games (Guess!, Spot On) under a Party
// games heading, below the arcade games, as the Games list does. Each opens
// its own screen, and leaving it (Go back, then Leave) comes back to the
// World with the arcade still open. Seeded test names only.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-arcade-party-games";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const QUESTION = "Are you sure you want to leave?";
const PARTY = [
  { game: "guess", name: "Guess!", setup: "guess-setup" },
  { game: "spot-on", name: "Spot On", setup: "spot-on-setup" },
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const context = await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 } });
const page = await context.newPage();
page.setDefaultTimeout(TIMEOUT_MS);
const id = (testId) => page.getByTestId(testId).first();
const shows = (locator, timeout = 10_000) => locator.waitFor({ timeout }).then(() => true, () => false);
const arcade = page.getByTestId("world-arcade").first();
const expect = async (what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world?sheet=arcade`);
  await arcade.waitFor();

  // The Party games heading and both games are in the arcade, below its game cards.
  const header = arcade.getByTestId("games-party-header");
  await expect("the arcade has a Party games heading", shows(header));
  await header.scrollIntoViewIfNeeded();
  // Below every card, not only the first row: the lowest card's bottom edge.
  const cardsBottom = await page.evaluate((party) => {
    const cards = [...document.querySelectorAll('[data-testid="world-arcade"] [data-testid^="games-open-"]')].filter((el) => {
      const game = (el.getAttribute("data-testid") ?? "").slice("games-open-".length);
      return /^[a-z]+$/.test(game) && !party.includes(game);
    });
    return cards.length === 0 ? null : Math.max(...cards.map((el) => el.getBoundingClientRect().bottom));
  }, PARTY.map((p) => p.game));
  const headerBox = await header.boundingBox();
  await expect("the Party games are below all the arcade's game cards", Promise.resolve(cardsBottom !== null && headerBox !== null && headerBox.y >= cardsBottom));
  for (const { game, name } of PARTY) {
    await expect(`the arcade lists ${name}`, shows(arcade.getByTestId(`games-open-${game}`)));
  }
  // The last party game in sight, for the screenshot.
  await arcade.getByTestId(`games-open-${PARTY[PARTY.length - 1].game}`).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/arcade-party-games.png` });

  // The World drops ?sheet=arcade once it has opened the arcade, so an arcade
  // showing after a game is one kept open, not one the link opened again.
  const noSheet = () => !new URL(page.url()).searchParams.has("sheet");
  await expect("the World drops the arcade link once the arcade is open", page.waitForFunction(() => !new URL(location.href).searchParams.has("sheet"), null, { timeout: 10_000 }).then(() => true, () => false));
  for (const { game, name, setup } of PARTY) {
    // Opened from the arcade, the party game is its own screen, as from the Games list.
    await arcade.getByTestId(`games-open-${game}`).click();
    await expect(`${name} opens at /games/${game}`, page.waitForURL(new RegExp(`/games/${game}$`), { timeout: 20_000 }).then(() => true, () => false));
    await expect(`${name} shows its setup`, shows(id(setup), 20_000));
    await page.screenshot({ path: `${OUT}/${game}-from-arcade.png` });

    // Leaving it asks, then comes back to the World with the arcade open.
    await page.getByRole("button", { name: "Go back", exact: true }).first().click();
    await expect(`leaving ${name} asks first`, shows(page.getByText(QUESTION)));
    await page.getByRole("button", { name: "Leave", exact: true }).last().click();
    await expect(`leaving ${name} comes back to the World`, page.waitForURL(/\/world(\?|$)/, { timeout: 20_000 }).then(() => true, () => false));
    await expect(`back from ${name} is the World without the arcade link`, Promise.resolve(noSheet()));
    await expect(`the arcade is still open after ${name}`, shows(arcade.getByTestId(`games-open-${game}`), 20_000));
    await page.screenshot({ path: `${OUT}/arcade-after-${game}.png` });
  }
} catch (error) {
  failures.push(failureLine(error));
  await page.screenshot({ path: `${OUT}/failed-error.png` }).catch(() => {});
} finally {
  await context.close();
}
await browser.close();

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "The World's arcade lists Guess! and Spot On under Party games, below its cards; each opens its own screen, and leaving it comes back to the arcade."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

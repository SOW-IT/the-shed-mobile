#!/usr/bin/env node
// Stack, driven on the web: a key starting the run with the bale already
// sliding in, a drop landing it on the stack for a point or two, the leave
// dialog holding the bale still, dropping until a bale misses and the run
// ends with the game-over card and Go back, and a practice run that stacks
// itself (?autoplay=, test builds only, never saved) rising up the sky.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-stack";
const TIMEOUT_MS = 60_000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const pageErrors = [];

const run = async (label, viewport, steps) => {
  const page = await browser.newPage({ ...PINNED, viewport });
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
const ready = (page) => page.getByText(/press space, to start/).first().waitFor({ timeout: 120_000 });
const score = async (page) => Number((await id(page, "game-score").textContent()).replace(/,/g, ""));
const movingX = async (page) => (await id(page, "stack-moving").boundingBox())?.x ?? NaN;
const until = async (ok, ms = 8000) => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await ok()) return true;
    await pause(50);
  }
  return ok();
};

await run("play", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games`);
  await id(page, "games-open-stack").click();
  await page.waitForURL(/\/games\/stack/);
  await ready(page);
  await id(page, "stack-top").waitFor();
  await page.screenshot({ path: `${OUT}/stack-start-card.png` });

  // A key starts the run: the bale slides in from the left by itself.
  await page.evaluate(() => document.activeElement?.blur());
  const start = await movingX(page);
  await page.keyboard.press(" ");
  await expect(page, "the bale slides in by itself", until(async () => (await movingX(page)) > start + 30));
  await expect(page, "starting the run drops nothing", (await score(page)) === 0);

  // A drop lands it: a point, or two when it's perfect.
  await pause(400);
  await page.keyboard.press(" ");
  await expect(page, "a drop lands the bale for a point or two", until(async () => [1, 2].includes(await score(page)), 3000));
  await page.screenshot({ path: `${OUT}/stack-first-drop.png` });

  // The back button pauses and asks; the bale holds still meanwhile.
  await page.getByRole("button", { name: "Back to the games" }).click();
  await expect(page, "leaving a run asks first", page.getByText("Leave this game?").first().waitFor({ timeout: 10_000 }).then(() => true, () => false));
  await pause(200);
  const held = await movingX(page);
  await pause(600);
  await expect(page, "the bale waits while the dialog is up", Math.abs((await movingX(page)) - held) < 1);
  await page.getByText("Continue", { exact: true }).first().click();
  await page.getByText("Leave this game?").first().waitFor({ state: "hidden" });
  await expect(page, "the bale slides again after Continue", until(async () => Math.abs((await movingX(page)) - held) > 10, 3000));

  // Tapping at odd moments cuts the bales narrower until one misses. Taps,
  // not keys: the closed dialog hands the focus back to the back button,
  // where a space would press it.
  const area = await id(page, "game-play-area").boundingBox();
  const before = await score(page);
  for (let i = 0; i < 80; i++) {
    if (await id(page, "game-over").isVisible()) break;
    await page.mouse.click(area.x + area.width / 2, area.y + area.height * 0.6);
    if (i === 0) await expect(page, "a tap drops a bale too", until(async () => (await score(page)) > before, 3000));
    await pause(260 + ((i * 97) % 230));
  }
  await id(page, "game-over").waitFor({ timeout: TIMEOUT_MS });
  await id(page, "game-over-detail").waitFor();
  await page.screenshot({ path: `${OUT}/stack-game-over.png` });
  const detail = await id(page, "game-over-detail").textContent();
  await expect(page, `the card says the bale missed (${detail})`, /missed the stack\. \d+ bales? high\./.test(detail ?? ""));
  await expect(page, "the final score is the run's", Number((await id(page, "game-final-score").textContent()).replace(/,/g, "")) === (await score(page)));
  await id(page, "game-over-back").getByRole("button", { name: "Go back" }).click();
  await expect(page, "Go back comes back to the Games list", id(page, "games-open-stack").waitFor({ timeout: 20_000 }).then(() => true, () => false));
});

await run("autoplay", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games/stack?autoplay=40`);
  await ready(page);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(" ");
  await expect(page, "the practice run stacks perfectly", id(page, "stack-perfect").waitFor({ timeout: 20_000 }).then(() => true, () => false));
  await until(async () => (await score(page)) >= 30, 60_000);
  await page.screenshot({ path: `${OUT}/stack-autoplay-tall.png` });
  await id(page, "game-over").waitFor({ timeout: 120_000 });
  await id(page, "game-final-score").waitFor();
  await page.screenshot({ path: `${OUT}/stack-autoplay-over.png` });
  const final = Number((await id(page, "game-final-score").textContent()).replace(/,/g, ""));
  await expect(page, `the self-stacking run reached its score (${final})`, final >= 40);
  await expect(page, "a self-stacking run isn't saved", page.getByText("Practice run. Not saved.").first().isVisible());
});

await run("small", { width: 375, height: 667 }, async (page) => {
  await page.goto(`${BASE}/games/stack`);
  await ready(page);
  await id(page, "stack-top").waitFor();
  await page.screenshot({ path: `${OUT}/stack-small-start.png` });
});

await browser.close();
for (const error of pageErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Stack: a key starts the run, a drop lands the bale, the leave dialog holds it, a miss ends the run with Go back, and a practice run stacks itself."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

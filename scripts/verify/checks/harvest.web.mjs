#!/usr/bin/env node
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { offlineGamesLoaded } from "../../lib/offlineGames.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-harvest";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const pageErrors = [];

const run = async (label, options, steps) => {
  const context = await browser.newContext({ ...PINNED, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  const throttle = Number(process.env.VERIFY_CPU_THROTTLE ?? 1);
  if (throttle > 1) await (await context.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: throttle });
  page.on("pageerror", (error) => pageErrors.push(`${label}: ${failureLine(error)}`));
  try {
    await steps(page, context);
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
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (ok, ms = 8000) => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await ok()) return true;
    await pause(50);
  }
  return ok();
};
const seen = (locator, timeout = 10_000) => locator.waitFor({ timeout }).then(() => true, () => false);
const ready = (page) => page.getByText(/press space, to start/).first().waitFor({ timeout: 120_000 });
const score = async (page) => Number((await id(page, "game-score").textContent()).replace(/,/g, ""));
const pieces = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid="harvest-piece"]')].filter((el) => getComputedStyle(el).opacity !== "0").length);
const heldX = async (page) => (await id(page, "harvest-held").boundingBox())?.x ?? NaN;
const pieceSpots = (page) =>
  page.evaluate(() => [...document.querySelectorAll('[data-testid="harvest-piece"]')].map((el) => `${getComputedStyle(el).opacity}@${Math.round(el.getBoundingClientRect().top)}`).join(" "));
const steadySpots = async (page) => {
  let last = await pieceSpots(page);
  for (let i = 0; i < 30; i++) {
    await pause(100);
    const now = await pieceSpots(page);
    if (now === last) return now;
    last = now;
  }
  return null;
};
const startByKey = async (page) => {
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(" ");
  await id(page, "harvest-held").waitFor();
};
const signIn = async (page, email) => {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
};

await run("play", { viewport: { width: 390, height: 844 } }, async (page) => {
  await signIn(page, seed.people.staff);
  await page.goto(`${BASE}/games`);
  await id(page, "games-open-harvest").click();
  await page.waitForURL(/\/games\/harvest/);
  await ready(page);
  await page.screenshot({ path: `${OUT}/harvest-start-card.png` });

  await startByKey(page);
  await expect(page, "starting the run drops nothing", (await pieces(page)) === 0 && (await score(page)) === 0);
  await expect(page, "the next piece is shown", seen(id(page, "harvest-next")));

  const from = await heldX(page);
  await page.keyboard.down("ArrowLeft");
  await expect(page, "the left arrow moves the piece left", until(async () => (await heldX(page)) < from - 40, 3000));
  await page.keyboard.up("ArrowLeft");
  const stopped = await heldX(page);
  await pause(300);
  await expect(page, "letting go of the arrow stops it", Math.abs((await heldX(page)) - stopped) < 2);

  await page.keyboard.press(" ");
  await expect(page, "space drops the piece into the crate", until(async () => (await pieces(page)) === 1, 3000));

  await page.keyboard.down("ArrowRight");
  await until(async () => (await heldX(page)) > stopped + 80, 3000);
  await page.keyboard.up("ArrowRight");
  await expect(page, "no line shows where it will land", (await page.getByTestId("harvest-guide").count()) === 0);
  await expect(page, "the next piece is ready to drop", until(() => id(page, "harvest-held").evaluate((el) => getComputedStyle(el).opacity === "1"), 5000));
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    window.dispatchEvent(new KeyboardEvent("keyup", { key: " " }));
    document.querySelector('[aria-label="Back to the games"]').click();
  });
  await expect(page, "leaving a run asks first", seen(page.getByText("Leave this game?").first()));
  await expect(page, "the piece dropped as the dialog opened is in the crate", until(async () => (await pieces(page)) === 2, 3000));
  const held = await steadySpots(page);
  await expect(page, "the paused crate is drawn and settles on one picture", held !== null);
  await pause(500);
  await expect(page, "a falling piece hangs still while the dialog is up", (await pieceSpots(page)) === held);
  await page.screenshot({ path: `${OUT}/harvest-paused.png` });
  await page.getByText("Continue", { exact: true }).first().click();
  await page.getByText("Leave this game?").first().waitFor({ state: "hidden" });
  await expect(page, "it falls on after Continue", until(async () => (await pieceSpots(page)) !== held, 3000));

  const area = await id(page, "game-play-area").boundingBox();
  const heldAt = async () => {
    const box = await id(page, "harvest-held").boundingBox();
    return box ? box.x + box.width / 2 : NaN;
  };
  const over = async (x) => Math.abs((await heldAt()) - x) < 3;
  const [left, right] = [area.x + area.width * 0.3, area.x + area.width * 0.65];
  await page.mouse.move(left, area.y + area.height * 0.7);
  await page.mouse.down();
  await expect(page, "the piece comes over a finger as soon as it touches", until(() => over(left), 2000));
  await page.mouse.move(right, area.y + area.height * 0.4, { steps: 6 });
  await expect(page, "and stays over it as it moves", until(() => over(right), 2000));
  await page.mouse.up();
  await expect(page, "letting go drops it", until(async () => (await pieces(page)) >= 3, 3000));
});

await run("merge", { viewport: { width: 390, height: 844 } }, async (page) => {
  await page.goto(`${BASE}/games/harvest?drill=merge`);
  await ready(page);
  await startByKey(page);
  await page.keyboard.press(" ");
  await page.keyboard.press(" ");
  await expect(page, "two radishes dropped together merge into a tomato for 6", until(async () => (await score(page)) === 6, 6000));
  await expect(page, "the merge leaves one piece", until(async () => (await pieces(page)) === 1, 3000));
  await expect(page, "the merge shows its points", seen(id(page, "harvest-pop"), 3000));
  await page.screenshot({ path: `${OUT}/harvest-merged.png` });
});

await run("over", { viewport: { width: 390, height: 844 } }, async (page) => {
  await signIn(page, `harvest.check${Date.now()}@sow.org.au`);
  await page.goto(`${BASE}/games/harvest?drill=over`);
  await ready(page);
  await id(page, "harvest-line-near").waitFor();
  await startByKey(page);
  let warned = false;
  let tooFull = false;
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline && !(await id(page, "game-over").isVisible())) {
    warned ||= await id(page, "harvest-line-danger").isVisible();
    tooFull ||= (await id(page, "harvest-too-full").isVisible()) && (await id(page, "harvest-overflowing").isVisible());
    if (warned && tooFull) break;
    await pause(40);
  }
  await id(page, "game-over").waitFor({ timeout: TIMEOUT_MS });
  await expect(page, "the line turned red before the run ended", warned);
  await expect(page, "the pieces over the line were ringed with Too full! before the end", tooFull);
  await id(page, "game-over-detail").waitFor();
  await page.screenshot({ path: `${OUT}/harvest-game-over.png` });
  const detail = await id(page, "game-over-detail").textContent();
  await expect(page, `the card says the crate overflowed (${detail})`, /^The crate overflowed\. (The biggest in it was an? [a-z ]+|You made .+)\.$/.test(detail ?? ""));
  const final = Number((await id(page, "game-final-score").textContent()).replace(/,/g, ""));
  await expect(page, "the final score is the run's", final === (await score(page)));
  await expect(page, `the two blueberries on top merged for the run's one point (${final})`, final === 1);
  await id(page, "game-over-back").getByRole("button", { name: "Go back" }).click();
  await page.goto(`${BASE}/games/leaderboard?game=harvest`);
  const mine = id(page, "leaderboard-mine-score");
  await expect(page, "this run's score reached the leaderboard of someone who had none", until(async () => (await mine.isVisible()) && Number((await mine.textContent()).replace(/,/g, "")) === final, 30_000));
  await page.screenshot({ path: `${OUT}/harvest-leaderboard.png` });
});

await run("guest-offline", { viewport: { width: 390, height: 844 } }, async (page, context) => {
  const gamesLoaded = offlineGamesLoaded(page);
  const art = (name) => page.waitForResponse((response) => response.url().includes(name) && response.ok(), { timeout: 120_000 });
  const pictures = Promise.all([art("produce"), art("garden")]);
  await page.goto(`${BASE}/`);
  await gamesLoaded;
  await expect(page, "the produce and the garden come with the offline games", pictures.then(() => true, () => false));
  await context.setOffline(true);
  await id(page, "offline-pill").click();
  await id(page, "games-open-harvest").click();
  await ready(page);
  await startByKey(page);
  await page.keyboard.press(" ");
  await expect(page, "signed out and offline from the start, a drop still lands", until(async () => (await pieces(page)) === 1, 3000));
  await page.screenshot({ path: `${OUT}/harvest-offline.png` });
  await context.setOffline(false);
});

await run("calm", { viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }, async (page) => {
  await page.goto(`${BASE}/games/harvest?preview=chain`);
  await id(page, "harvest-chain").waitFor({ timeout: 120_000 });
  await expect(page, "with Reduce Motion a merge shows its points without the ring", (await page.getByTestId("harvest-ring").count()) === 0 && (await page.getByTestId("harvest-pop").count()) === 1);
  await page.screenshot({ path: `${OUT}/harvest-calm-chain.png` });
});

await run("motion", { viewport: { width: 390, height: 844 } }, async (page) => {
  await page.goto(`${BASE}/games/harvest?preview=chain`);
  await id(page, "harvest-chain").waitFor({ timeout: 120_000 });
  await expect(page, "with motion on, a merge rings out", (await page.getByTestId("harvest-ring").count()) === 1);
});

for (const [name, viewport, colorScheme, preview] of [
  ["small-dark", { width: 375, height: 667 }, "dark", "pile"],
  ["small-full", { width: 375, height: 667 }, "light", "full"],
  ["ipad", { width: 820, height: 1180 }, "light", "golden"],
  ["warning", { width: 390, height: 844 }, "dark", "warning"],
]) {
  await run(name, { viewport, colorScheme }, async (page) => {
    await page.goto(`${BASE}/games/harvest?preview=${preview}`);
    await id(page, "harvest-ladder").waitFor({ timeout: 120_000 });
    await page.screenshot({ path: `${OUT}/harvest-${name}.png` });
    const board = await id(page, "harvest-board").boundingBox();
    const ladder = await id(page, "harvest-ladder").boundingBox();
    const next = await id(page, "harvest-next").boundingBox();
    await expect(page, `${name}: the ladder and the next piece fit on the board side by side`, ladder.x >= board.x - 1 && next.x + next.width <= board.x + board.width + 1 && ladder.x + ladder.width <= next.x);
  });
}

await browser.close();
for (const error of pageErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Harvest: keys and a drag aim and drop, the leave dialog holds the crate, two alike merge for points, an overfull crate warns and ends the run, the score reaches the leaderboard, it plays signed out and offline, and Reduce Motion drops the rings."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

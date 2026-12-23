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
const OUT = arg("out") ?? "check-golf";
const RUN = Date.now();
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const NINE = "nine-1";
const EIGHTEEN = "eighteen-1";
const HARDEST_HITS = 12;
const HOLES = 9;
const MAX_HITS = 8;
const SIZES = [
  { name: "se", viewport: { width: 375, height: 667 }, person: "a" },
  { name: "wide", viewport: { width: 1280, height: 800 }, person: "b" },
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const pageErrors = [];

const sydneyDay = (daysAgo) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() - daysAgo * 86_400_000));
const pickedUpAfter = (hits) => Array.from({ length: hits }, () => [0, -1000, 1, 0]);
const pickedUp = pickedUpAfter(MAX_HITS);
const played = (course, holes) => ({ course, rules: 1, owner: null, shots: Array.from({ length: holes }, () => pickedUp), settled: false });

for (const size of SIZES) {
  const context = await browser.newContext({ ...PINNED, viewport: size.viewport, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  page.on("console", (message) => message.type() === "error" && message.text().includes("same key") && pageErrors.push(`${size.name}: ${message.text().slice(0, 200)}`));
  page.on("pageerror", (error) => pageErrors.push(`${size.name}: ${error.message}`));
  await page.addInitScript(() => sessionStorage.setItem("shedAppBounce", "1"));
  const id = (testId) => page.getByTestId(testId).first();
  const press = (testId) => id(testId).getByRole("button").first().click();
  const text = (testId) => id(testId).textContent({ timeout: 15_000 }).then((t) => t ?? "", () => "");
  const shot = (name) => page.screenshot({ path: `${OUT}/golf-${size.name}-${name}.png` });
  const expect = async (what, ok) => {
    if (!(await ok)) {
      failures.push(`${size.name}: ${what}`);
      await shot(`failed-${failures.length}`);
    }
  };
  const says = (testId, wanted) => id(testId).filter({ hasText: wanted }).waitFor({ timeout: 30_000 }).then(() => true, () => false);
  const pull = async (dx, dy, during) => {
    const { width, height } = size.viewport;
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.down();
    await page.mouse.move(width / 2 + dx / 2, height / 2 + dy / 2);
    await page.mouse.move(width / 2 + dx, height / 2 + dy);
    await during?.();
    await page.mouse.up();
  };
  const playOut = async (most = MAX_HITS) => {
    for (let n = 0; n < most && !(await id("golf-finished").isVisible()); n++) {
      await id("golf-aim").or(id("golf-finished")).first().waitFor();
      if (await id("golf-finished").isVisible()) break;
      for (let k = 0; k < 10; k++) await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Space");
      await page.waitForFunction((hits) => document.querySelector('[data-testid="golf-hits"]')?.textContent === hits, String(n + 1));
    }
  };

  try {
    await page.goto(`${BASE}/games/golf`);
    await press("golf-begin-nine");
    await expect("the nine holes open on hole 1", says("golf-hole", "Hole 1 of 9"));
    const shows = (testId) => id(testId).waitFor({ timeout: 10_000 }).then(() => true, () => false);
    await expect("a hole opens close on the ball, not on the whole hole", shows("golf-reset-view"));
    await shot("0-tee");
    await id("golf-reset-view").click();
    await expect("the whole hole is one press away, and the ball one back", shows("golf-to-ball"));
    await pull(80, 40);
    await expect("dragging only turns the course", text("golf-hits").then((t) => t === "0"));
    await expect("and offers a way back", shows("golf-reset-view"));
    await shot("1-turned");
    await id("golf-aim").click();
    await pull(4, 4);
    await expect("a tiny pull isn't a hit", text("golf-hits").then((t) => t === "0"));
    await pull(4, 90, async () => {
      await expect("pulling back shows the power", says("golf-power", /^\d+$/));
      await shot("2-aim");
    });
    await expect("letting go counts a hit", says("golf-hits", "1"));
    await id("golf-aim").or(id("golf-hole-done")).first().waitFor();
    await expect("and goes back to looking", page.getByTestId("golf-power").count().then((n) => n === 0));
    await page.reload();
    await id("golf-start").waitFor();
    await expect("a restart carries on with the same round", says("golf-begin-nine", /Continue hole [12]/));
    await press("golf-start-again");
    await expect("starting again clears it", says("golf-hits", "0"));

    await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(`sweep.golf.${size.person}${RUN}@sow.org.au`)}&secret=${encodeURIComponent(SECRET)}`);
    await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
    await page.evaluate((rounds) => localStorage.setItem("golf.rounds", JSON.stringify(rounds)), [played(NINE, HOLES - 1), played(sydneyDay(1), 1)]);
    await page.goto(`${BASE}/games/golf`);
    await expect("eight holes in, it carries on at the last", says("golf-begin-nine", "Continue hole 9"));
    await shot("3-start");
    await press("golf-begin-nine");
    await expect("the last hole is the windmill", says("golf-title", "Windmill"));
    await playOut();
    await expect("the round finishes with a place on the board", says("golf-finish-line", /overall$/));
    await shot("4-nine-finished");
    await id("golf-finished").getByRole("button", { name: "Results" }).click();
    await expect("the nine-hole board shows your best", says("golf-results", "Your best"));
    await expect("and a row for the round", id("golf-row").waitFor({ timeout: 30_000 }).then(() => true, () => false));
    await shot("5-nine-board");
    await id("golf-results-close").click();
    await press("golf-next");
    await expect("the nine holes can be played again", says("golf-begin-nine", "Play again"));

    await press("golf-begin-eighteen");
    await expect("the eighteen open on hole 1", says("golf-hole", "Hole 1 of 18"));
    await page.evaluate((round) => localStorage.setItem("golf.rounds.eighteen", JSON.stringify([round])), { ...played(EIGHTEEN, HOLES), shots: [...played(EIGHTEEN, HOLES).shots, ...Array.from({ length: HOLES - 1 }, () => pickedUpAfter(HARDEST_HITS))] });
    await page.goto(`${BASE}/games/golf`);
    await expect("seventeen holes in, it carries on at the last", says("golf-begin-eighteen", "Continue hole 18"));
    await shot("9-start-eighteen");
    await press("golf-begin-eighteen");
    await expect("the last hole is the hardest", says("golf-title", "The Long Road"));
    await shot("10-eighteenth");
    await playOut(HARDEST_HITS);
    await expect("the eighteen finish with a place on their board", says("golf-finish-line", /overall$/));
    await shot("11-eighteen-finished");
    await id("golf-finished").getByRole("button", { name: "Results" }).click();
    await expect("the eighteen-hole board shows your best", says("golf-results", "Your best"));
    await shot("12-eighteen-board");
    await id("golf-results-close").click();
    await press("golf-next");

    await press("golf-begin-daily");
    await expect("today's hole opens", says("golf-title", "Today's Hole"));
    await shot("6-today");
    await playOut();
    await expect("it finishes with a place for today", says("golf-finish-line", /today$/));
    await press("golf-next");
    await expect("after it, the hole is only for practice", says("golf-begin-daily", "Practise"));
    await id("golf-open-results").click();
    await expect("today's results show your place", id("golf-my-place").waitFor({ timeout: 30_000 }).then(() => true, () => false));
    await expect("today's board names the prize", says("golf-prize", "Fewest hits wins 5 coins"));
    await shot("7-today-board");
    await id("golf-earlier-day").click();
    await expect("the day button opens yesterday's, 8 hits", says("golf-my-hits", "8 hits"));
    await expect("which isn't called today", text("golf-results-day").then((t) => t !== "Today" && t !== ""));
    await id("golf-later-day").click();
    await expect("and forward again to today's", says("golf-results-day", "Today"));
    await id("golf-results-close").click();
    await page.goto(`${BASE}/games`);
    await expect("the Games list shows today's hits on its card", id("games-open-golf-best").waitFor({ timeout: 30_000 }).then(() => true, () => false));
    await id("games-open-golf").scrollIntoViewIfNeeded();
    await shot("8-games");
    await expect("no sideways scroll", page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  } catch (error) {
    failures.push(`${size.name}: ${failureLine(error)}`);
    await shot("stopped").catch(() => {});
  }
  await context.close();
}

await browser.close();
for (const line of [...failures, ...pageErrors]) console.error(`FAIL ${line}`);
if (failures.length || pageErrors.length) process.exit(1);
console.log("golf: ok");

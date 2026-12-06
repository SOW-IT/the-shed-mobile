#!/usr/bin/env node
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-class-moves";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const MOVES = ["basic", "doubleshot", "rollshot", "arrowrain"];
const MOVED_WITHIN_MS = 4000;
const STILL_FOR_MS = 1500;
const CLEAR = "rgba(0, 0, 0, 0)";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};

const tapMiddle = async (page, label) => {
  const target = page.getByLabel(label, { exact: true }).first();
  await target.waitFor({ state: "attached" });
  const box = await target.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};

const titled = (page, pattern) => page.waitForFunction((source) => new RegExp(source, "i").test(document.querySelector('[data-testid="world-title"]')?.textContent ?? ""), pattern.source, { timeout: 30_000 });

const toGarden = async (page) => {
  const id = (testId) => page.getByTestId(testId);
  await id("world-title").waitFor();
  if (/Garden/i.test((await id("world-title").textContent()) ?? "")) return;
  await id("world-title").click();
  await id("world-menu-garden").click();
  await titled(page, /Garden/);
};

const signIn = async (page) => {
  const id = (testId) => page.getByTestId(testId);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await id("world-me").or(id("plains-me")).first().waitFor({ state: "attached" });
  if ((await id("plains-me").count()) > 0) {
    await id("plains-leave").click();
    await id("plains-leave-garden").click();
    await id("world-me").waitFor({ state: "attached" });
  }
  await toGarden(page);
};

const openClassTab = async (page, trainer, job) => {
  const id = (testId) => page.getByTestId(testId);
  await tapMiddle(page, trainer);
  await id("world-shop").waitFor({ timeout: 20_000 });
  await id("world-shop-tab-class").click();
  const card = id(`class-moves-${job}`);
  const shown = await card.waitFor({ timeout: 20_000 }).then(() => true, () => false);
  expect(`${trainer}: the Class tab has no ${job} Moves card`, shown);
  return card;
};

const closeShop = async (page) => {
  await page.getByTestId("world-shop-close").click({ position: { x: 8, y: 8 } });
  await page.getByTestId("world-shop").waitFor({ state: "detached" });
};

const rowsOf = async (page, job) => {
  const rows = await page.locator(`[data-testid="class-moves-${job}"] [data-testid^="class-move-preview-"]`).count();
  expect(`the ${job} Moves card has ${rows} previews, not 4`, rows === 4);
};

const playingRows = (page) =>
  page.evaluate(
    ([moves, clear]) => moves.filter((move) => getComputedStyle(document.querySelector(`[data-testid="class-move-preview-${move}"]`)).borderTopColor !== clear),
    [MOVES, CLEAR]
  );

const changesWithin = async (locator, ms) => {
  const first = await locator.screenshot();
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const next = await locator.screenshot();
    if (!next.equals(first)) return true;
  }
  return false;
};

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 } })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await signIn(page);
  const card = await openClassTab(page, "Josh Kim, farm shop", "archer");
  for (const move of MOVES) expect(`the Moves card has no ${move} row`, (await page.getByTestId(`class-move-${move}`).count()) === 1);
  const labels = await Promise.all(MOVES.map((move) => page.getByTestId(`class-move-${move}`).getAttribute("aria-label")));
  console.log(labels.join("\n"));
  expect(`the Arrow row doesn't give its rank-1 numbers (${labels[0]})`, /90% damage, 5\.5 units away, every 1 s/.test(labels[0] ?? ""));
  expect(`the Roll Shot row doesn't give its rank-1 numbers (${labels[2]})`, /90% damage, 5\.5 units away, 8 s cooldown/.test(labels[2] ?? ""));
  await page.screenshot({ path: `${OUT}/plains-class-moves-card.png` });
  await card.screenshot({ path: `${OUT}/plains-class-moves-card-only.png` });

  await page.getByTestId("class-move-rollshot").click();
  await page.waitForFunction(([clear]) => getComputedStyle(document.querySelector('[data-testid="class-move-preview-rollshot"]')).borderTopColor !== clear, [CLEAR]);
  expect(`tapping Roll Shot didn't make it the only row playing (${await playingRows(page)})`, (await playingRows(page)).join() === "rollshot");
  const rollshot = page.getByTestId("class-move-preview-rollshot");
  await rollshot.screenshot({ path: `${OUT}/plains-class-moves-rollshot-1.png` });
  expect("the Roll Shot preview didn't move", await changesWithin(rollshot, MOVED_WITHIN_MS));
  await rollshot.screenshot({ path: `${OUT}/plains-class-moves-rollshot-2.png` });
  expect("a row that isn't playing moved", !(await changesWithin(page.getByTestId("class-move-preview-basic"), STILL_FOR_MS)));
  await card.screenshot({ path: `${OUT}/plains-class-moves-rollshot-card.png` });
  await closeShop(page);

  const rogue = await openClassTab(page, "Wilfred Teh, gear shop", "rogue");
  await rowsOf(page, "rogue");
  await rogue.screenshot({ path: `${OUT}/plains-class-moves-rogue.png` });
  await closeShop(page);

  await tapMiddle(page, "Go to The Café");
  await titled(page, /Caf/);
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  for (const [trainer, job] of [["Sijin Yang, shop", "mage"], ["Josh Quek, warrior trainer", "warrior"]]) {
    const other = await openClassTab(page, trainer, job);
    await rowsOf(page, job);
    await other.screenshot({ path: `${OUT}/plains-class-moves-${job}.png` });
    await closeShop(page);
  }

  const still = await (await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })).newPage();
  still.setDefaultTimeout(TIMEOUT_MS);
  await signIn(still);
  const stillCard = await openClassTab(still, "Josh Kim, farm shop", "archer");
  await still.getByTestId("class-move-arrowrain").click();
  expect(`with Reduce Motion a row still plays (${await playingRows(still)})`, (await playingRows(still)).length === 0);
  expect("with Reduce Motion the Arrow Rain preview still moves", !(await changesWithin(still.getByTestId("class-move-preview-arrowrain"), STILL_FOR_MS)));
  await stillCard.screenshot({ path: `${OUT}/plains-class-moves-reduce-motion.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-class-moves-failed-${i + 1}.png` }).catch(() => {});
} finally {
  for (const context of browser.contexts()) for (const page of context.pages()) await toGarden(page).catch(() => {});
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Plains class moves: Josh's Class tab lists the Archer's basic attack and three skills with their rank-1 numbers, a tapped row is the one preview playing, and Reduce Motion keeps every preview still."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

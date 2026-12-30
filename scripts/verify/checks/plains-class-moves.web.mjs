#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { pauseClock } from "../../lib/pageClock.mjs";
import { compareImages } from "../../lib/imageDiff.mjs";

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
const PAUSE_AHEAD_MS = 200;
const STEP_MS = 300;
const STILL_FOR_MS = 1500;
const BOX_EDGE = 3;
const FRAME_TRIES = 20;
// Piercing Arrow's shot is drawn for 340 ms from 750 ms in: steps shorter than that can't jump over it.
const SHOT_STEP_MS = 50;
const SHOT_STEPS = 30;
const CLEAR = "rgba(0, 0, 0, 0)";
const RANK_ONE = {
  basic: /115% damage, 5\.5 units away, 7% critical hits for 150%, every 1\.5 s/,
  doubleshot: /2 x 131% damage, 5\.5 units away, 7\.5 s cooldown/,
  rollshot: /93% damage, 5\.5 units away, 10 s cooldown/,
  arrowrain: /42% damage a volley, up to 6, 5\.5 units away, 17\.6 s cooldown/,
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};

// An invite or a knock left by an earlier check on the same backend (person-card leaves the admin holding an invite)
// shows again on every page load, over the Garden's left side, where Wilfred stands: a tap meant for him then lands
// on its Go and walks you home (#970). Put any such card away first; `wait` gives one that's still loading time to show.
const putAwayCards = async (page, wait = 0) => {
  const cards = page.getByTestId("world-invite-later").or(page.getByTestId("world-knock-later"));
  if (wait > 0) await cards.first().waitFor({ timeout: wait }).catch(() => {});
  for (const later of ["world-invite-later", "world-knock-later"]) {
    const button = page.getByTestId(later).first();
    if (await button.isVisible()) {
      await button.click();
      await button.waitFor({ state: "hidden" });
    }
  }
};

const CARD_WAIT_MS = 3_000;

const tapMiddle = async (page, label) => {
  await putAwayCards(page);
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
  // A card left over from an earlier check arrives with the World's first queries.
  await putAwayCards(page, CARD_WAIT_MS);
};

// The previews' snails are pictures, which can arrive after the card: a "before" shot taken without them then differs
// from every later one, as if the preview had moved (12 Dec 2026). Each has an <img> beside what it draws.
const picturesIn = (page, testId) =>
  page.waitForFunction((testId) => {
    const pictures = [...document.querySelectorAll(`[data-testid="${testId}"] img`)];
    return pictures.length > 0 && pictures.every((picture) => picture.complete && picture.naturalWidth > 0);
  }, testId);

const openClassTab = async (page, trainer, job) => {
  const id = (testId) => page.getByTestId(testId);
  // A card that shows up after all can still take the tap and walk you home: then back to the Garden, and once more.
  for (let attempt = 1; ; attempt++) {
    await tapMiddle(page, trainer);
    const opened = await id("world-shop").waitFor({ timeout: 20_000 }).then(() => true, () => false);
    if (opened) break;
    if (attempt === 2) throw new Error(`${trainer}: the shop didn't open`);
    await putAwayCards(page, CARD_WAIT_MS);
    await toGarden(page);
  }
  await id("world-shop-tab-class").click();
  const card = id(`class-moves-${job}`);
  const shown = await card.waitFor({ timeout: 20_000 }).then(() => true, () => false);
  expect(`${trainer}: the Class tab has no ${job} Moves card`, shown);
  if (shown) await picturesIn(page, `class-moves-${job}`);
  return card;
};

const closeShop = async (page) => {
  await page.getByTestId("world-shop-close").click({ position: { x: 8, y: 8 } });
  await page.getByTestId("world-shop").waitFor({ state: "detached" });
};

// The basic attack, the three skills and their six upgrades (docs/plains/DESIGN.md, "Plan: upgrades", item 7), then a
// layer 3 under each upgrade for the classes that have them (docs/plains/plans/skills-layer3.md): the Archer from PR 4.
// Both, with their fourth skill and its five (PR 8, PR 9), have 21.
const ROWS = { archer: 21, rogue: 21 };

const rowsOf = async (page, job) => {
  const rows = await page.locator(`[data-testid="class-moves-${job}"] [data-testid^="class-move-preview-"]`).count();
  expect(`the ${job} Moves card has ${rows} previews, not ${ROWS[job]}`, rows === ROWS[job]);
  expect(`the ${job} Moves card has no Upgrades heading`, (await page.getByTestId(`class-moves-upgrades-${job}`).count()) === 1);
};

const playingRows = (page) =>
  page.evaluate(
    ([moves, clear]) => moves.filter((move) => getComputedStyle(document.querySelector(`[data-testid="class-move-preview-${move}"]`)).borderTopColor !== clear),
    [MOVES, CLEAR]
  );

const scene = async (page, move) => {
  const box = await page.getByTestId(`class-move-preview-${move}`).boundingBox();
  return page.screenshot({ clip: { x: box.x + BOX_EDGE, y: box.y + BOX_EDGE, width: box.width - 2 * BOX_EDGE, height: box.height - 2 * BOX_EDGE } });
};

const sameScene = (before, after) => compareImages(before, after).changed === 0;

const drawnUnlike = async (page, move, before) => {
  for (let tries = 0; tries < FRAME_TRIES; tries++) if (!sameScene(before, await scene(page, move))) return true;
  return false;
};

const newPage = async (options = {}) => {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 }, ...options })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.clock.install();
  return page;
};

try {
  const page = await newPage();
  await signIn(page);
  const card = await openClassTab(page, "Josh Kim, farm shop", "archer");
  for (const move of MOVES) expect(`the Moves card has no ${move} row`, (await page.getByTestId(`class-move-${move}`).count()) === 1);
  const labels = await Promise.all(MOVES.map((move) => page.getByTestId(`class-move-${move}`).getAttribute("aria-label")));
  console.log(labels.join("\n"));
  for (const [i, move] of MOVES.entries()) expect(`the ${move} row doesn't give its rank-1 numbers (${labels[i]})`, RANK_ONE[move].test(labels[i] ?? ""));
  await page.screenshot({ path: `${OUT}/plains-class-moves-card.png` });
  await card.screenshot({ path: `${OUT}/plains-class-moves-card-only.png` });

  await page.getByTestId("class-move-rollshot").click();
  await page.waitForFunction(([clear]) => getComputedStyle(document.querySelector('[data-testid="class-move-preview-rollshot"]')).borderTopColor !== clear, [CLEAR]);
  expect(`tapping Roll Shot didn't make it the only row playing (${await playingRows(page)})`, (await playingRows(page)).join() === "rollshot");
  await pauseClock(page, PAUSE_AHEAD_MS);
  const rollshotBefore = await scene(page, "rollshot");
  const basicBefore = await scene(page, "basic");
  writeFileSync(`${OUT}/plains-class-moves-rollshot-1.png`, rollshotBefore);
  await page.clock.runFor(STEP_MS);
  expect(`Roll Shot stopped being the row playing within ${STEP_MS} ms (${await playingRows(page)})`, (await playingRows(page)).join() === "rollshot");
  expect(`the Roll Shot preview didn't move in ${STEP_MS} ms`, await drawnUnlike(page, "rollshot", rollshotBefore));
  const basicAfter = await scene(page, "basic");
  expect("the Basic preview moved while Roll Shot played", sameScene(basicBefore, basicAfter));
  if (!sameScene(basicBefore, basicAfter)) for (const [name, shot] of Object.entries({ before: basicBefore, after: basicAfter })) writeFileSync(`${OUT}/plains-class-moves-basic-${name}.png`, shot);
  writeFileSync(`${OUT}/plains-class-moves-rollshot-2.png`, await scene(page, "rollshot"));
  await card.screenshot({ path: `${OUT}/plains-class-moves-rollshot-card.png` });
  await page.clock.resume();

  // The upgrades are rows too, and play when tapped: Piercing Arrow's one heavy arrow through both snails. Its still
  // frame already shows that arrow, so the check has to see it go and come back: tapped, the row becomes the one
  // playing and starts from the top, before the shot (LEAD_MS + 450 ms); then the paused clock steps it to the shot.
  await rowsOf(page, "archer");
  const pierce = '[data-testid="class-move-preview-piercingarrow"] [data-testid="plains-shot-piercing"]';
  const shotShown = () => page.evaluate((selector) => document.querySelector(selector) !== null, pierce);
  await page.getByTestId("class-move-piercingarrow").scrollIntoViewIfNeeded();
  await page.getByTestId("class-move-piercingarrow").click();
  await page.waitForFunction((clear) => getComputedStyle(document.querySelector('[data-testid="class-move-preview-piercingarrow"]')).borderTopColor !== clear, CLEAR);
  await pauseClock(page, PAUSE_AHEAD_MS);
  expect(`tapping Piercing Arrow's row left another row playing (${await playingRows(page)})`, (await playingRows(page)).length === 0);
  expect("tapping Piercing Arrow's row didn't start it from the top: its heavy arrow was already out", !(await shotShown()));
  let heavy = false;
  for (let step = 0; step < SHOT_STEPS && !heavy; step++) {
    await page.clock.runFor(SHOT_STEP_MS);
    heavy = await shotShown();
  }
  expect(`tapping Piercing Arrow's row doesn't play its heavy arrow within ${SHOT_STEPS * SHOT_STEP_MS} ms`, heavy);
  await page.getByTestId("class-move-piercingarrow").screenshot({ path: `${OUT}/plains-class-moves-piercingarrow.png` });
  await card.screenshot({ path: `${OUT}/plains-class-moves-upgrades-card.png` });
  await page.clock.resume();
  await closeShop(page);

  const rogue = await openClassTab(page, "Wilfred Teh, gear shop", "rogue");
  await rowsOf(page, "rogue");
  await rogue.screenshot({ path: `${OUT}/plains-class-moves-rogue.png` });
  await closeShop(page);

  const still = await newPage({ reducedMotion: "reduce" });
  await signIn(still);
  const stillCard = await openClassTab(still, "Josh Kim, farm shop", "archer");
  await still.getByTestId("class-move-arrowrain").click();
  await pauseClock(still, PAUSE_AHEAD_MS);
  expect(`with Reduce Motion a row still plays (${await playingRows(still)})`, (await playingRows(still)).length === 0);
  const rainBefore = await scene(still, "arrowrain");
  await still.clock.runFor(STILL_FOR_MS);
  const rainMoved = await drawnUnlike(still, "arrowrain", rainBefore);
  expect(`with Reduce Motion the Arrow Rain preview moved in ${STILL_FOR_MS} ms`, !rainMoved);
  if (rainMoved) for (const [name, shot] of Object.entries({ before: rainBefore, after: await scene(still, "arrowrain") })) writeFileSync(`${OUT}/plains-class-moves-arrowrain-${name}.png`, shot);
  await stillCard.screenshot({ path: `${OUT}/plains-class-moves-reduce-motion.png` });
  await still.clock.resume();
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-class-moves-failed-${i + 1}.png` }).catch(() => {});
} finally {
  for (const context of browser.contexts())
    for (const page of context.pages()) {
      await page.clock.resume().catch(() => {});
      await toGarden(page).catch(() => {});
    }
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Plains class moves: Josh's Class tab lists the Archer's basic attack and three skills with their rank-1 numbers, a tapped row is the one preview playing, and Reduce Motion keeps every preview still."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

#!/usr/bin/env node
// Three things in the World, as the admin on a phone-sized window:
// - The notice board: a new notice's editor doesn't say who sees it, and a
//   notice being edited shows only as the editor, not again below it, until
//   Cancel brings it back.
// - Josh's shop: the chicken, the cow, their feed and name tags are on one
//   tab, and the Seeds tab is seeds only.
// - The backyard: the (i) at the bottom right opens How to farm just above
//   it, the menu and chat stay clear of it, and its ×, the button and a tap
//   on the backyard each close it, and tapping the coop puts it away and
//   opens the coop. Its animals tip says to tap the egg, and that a cow with
//   milk comes to the fence to be milked.
// The World's accessible targets don't take clicks themselves (the stage
// above them does), so a target is clicked at its middle, as a finger would.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-farm-help-notices";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
// A rerun on the same backend pins a new notice, so an old one can't pass it.
const STAMP = String(Date.now()).slice(-5);
const NOTICE = `Working bee Saturday ${STAMP}`;
const VISIBILITY = "Everyone in the World sees it.";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const context = await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 } });
const page = await context.newPage();
page.setDefaultTimeout(TIMEOUT_MS);
const id = (testId) => page.getByTestId(testId);
const shot = (what) => page.screenshot({ path: `${OUT}/farm-help-notices-${what}.png` });
const shown = (locator, ms = 10_000) => locator.waitFor({ timeout: ms }).then(() => true, () => false);
const gone = (locator, ms = 10_000) => locator.waitFor({ state: "detached", timeout: ms }).then(() => true, () => false);
const clickMiddle = async (locator) => {
  await locator.waitFor({ state: "attached" });
  const box = await locator.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
const titled = (pattern) =>
  page.waitForFunction((source) => new RegExp(source, "i").test(document.querySelector('[data-testid="world-title"]')?.textContent ?? ""), pattern.source, { timeout: 30_000 }).then(
    () => true,
    () => false
  );
const menu = async (entry) => {
  await id("world-title").click();
  await id("world-menu").waitFor();
  const item = id(`world-menu-${entry}`);
  if ((await item.count()) > 0) {
    await item.click();
    return true;
  }
  await id("world-menu-close").click();
  return false;
};
const toGarden = async () => {
  // Read where you are once: waiting for the Garden first would add 30 seconds whenever you're elsewhere.
  if (/Garden/i.test((await id("world-title").textContent()) ?? "")) return true;
  await menu("garden");
  return titled(/Garden/);
};
const apart = (a, b) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await id("world-title").waitFor();
  await id("world-me").waitFor({ state: "attached" });
  await page.waitForTimeout(1500);
  expect("didn't get to the Garden", await toGarden());
  await page.waitForTimeout(800);

  // The notice board: the admin walks there and pins a notice.
  await clickMiddle(page.getByLabel("Notice board", { exact: true }).first());
  expect("tapping the notice board didn't open it", await shown(id("world-board-panel"), 30_000));
  await id("world-board-pin").click();
  await id("field-notice").fill(NOTICE);
  await page.waitForTimeout(500);
  await shot("new-draft");
  expect(`a new notice's editor still says "${VISIBILITY}"`, (await id("world-board-draft").getByText(VISIBILITY).count()) === 0);
  await id("world-board-save").click();
  const card = page.locator('[data-testid^="world-board-notice-"]').filter({ hasText: NOTICE });
  expect("the new notice didn't go up", await shown(card));
  await id("world-board-pin").waitFor();
  await page.waitForTimeout(600);
  await shot("pinned");

  // Editing it: the editor at the top, and the notice not again below it.
  await card.getByTestId("world-board-edit").click();
  await id("world-board-draft").waitFor();
  await page.waitForTimeout(600);
  const editor = await id("field-notice").boundingBox();
  expect("Edit left the editor off screen", editor !== null && editor.y >= 0 && editor.y + editor.height <= (await page.viewportSize()).height);
  await shot("editing");
  expect("the notice being edited still shows below the editor", await gone(card, 5_000));
  expect(`the edit's editor still says "${VISIBILITY}"`, (await id("world-board-draft").getByText(VISIBILITY).count()) === 0);
  expect("the editor didn't start with the notice's text", (await id("field-notice").inputValue()) === NOTICE);
  await id("world-board-cancel").click();
  expect("Cancel didn't bring the notice back", await shown(card));
  await page.waitForTimeout(400);
  await shot("edit-cancelled");
  // Take it down again, so the next run's board looks the same.
  await card.getByTestId("world-board-remove").click();
  await id("world-board-remove-yes").click();
  expect("the notice didn't come down", await gone(card));
  await id("world-board-close").click();
  await gone(id("world-board-panel"));

  // Josh's shop: animals and their feed on one tab.
  await clickMiddle(page.getByLabel("Josh Kim, farm shop", { exact: true }).first());
  expect("tapping Josh didn't open his shop", await shown(id("world-shop"), 20_000));
  await id("world-shop-tab-animals").click();
  await page.waitForTimeout(600);
  expect("the Animals and feed tab has no chicken", await shown(id("world-shop-animal-chicken")));
  expect("the Animals and feed tab has no grain", await shown(id("world-shop-feed-grain")));
  expect("the Animals and feed tab has no hay", await shown(id("world-shop-feed-hay")));
  expect("the Animals and feed tab has no name tag", await shown(id("world-shop-nametag")));
  expect('the tab isn\'t called "Animals and feed"', (await id("world-shop-tab-animals").textContent())?.includes("Animals and feed") === true);
  await shot("shop-animals-and-feed");
  await id("world-shop-feed-grain").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot("shop-animals-and-feed-scrolled");
  await id("world-shop-tab-seeds").click();
  await page.waitForTimeout(500);
  expect("the Seeds tab still sells feed", (await id("world-shop-feed-grain").count()) === 0);
  await shot("shop-seeds");
  await id("world-shop-close").click({ position: { x: 8, y: 8 } });
  await gone(id("world-shop"));

  // The backyard: How to farm, from the (i) at the bottom right.
  await menu("backyard");
  expect("didn't get into the backyard", await titled(/backyard/));
  await page.waitForTimeout(2000);
  await shot("backyard");
  const open = id("world-backyard-guide-open");
  expect("no (i) in the backyard", await shown(open));
  const stage = await page.viewportSize();
  const button = await open.boundingBox();
  expect("the (i) isn't at the bottom right", button !== null && button.x + button.width > stage.width - 40 && button.y > stage.height / 2);
  await open.click();
  const guide = id("world-backyard-guide");
  expect("the (i) didn't open How to farm", await shown(guide));
  await page.waitForTimeout(900);
  await shot("guide");
  for (const part of ["plant", "water", "grow", "harvest", "animals"]) expect(`How to farm has no ${part} tip`, (await id(`world-backyard-guide-${part}`).count()) === 1);
  expect("How to farm doesn't say to water every day", await shown(guide.getByText("Water every day so plants don't wilt!")));
  const guideBox = await guide.boundingBox();
  for (const control of ["world-title", "world-chat-input", "world-backyard-guide-open"]) {
    const box = await id(control).boundingBox();
    expect(`How to farm covers ${control}`, box !== null && guideBox !== null && apart(box, guideBox));
  }
  // Eggs are picked up off the ground and cows milked at the fence, not collected by tapping the animal.
  const animalsTip = (await id("world-backyard-guide-animals").innerText().catch(() => "")) ?? "";
  expect(`How to farm's animals tip doesn't say to tap the egg (${animalsTip.replace(/\s+/g, " ")})`, /tap the egg to pick it up/i.test(animalsTip));
  expect("How to farm's animals tip doesn't say a cow comes to the fence to be milked", /comes to the fence to be milked/i.test(animalsTip));
  expect('How to farm still says "tap to collect"', !/tap to collect/i.test(animalsTip));
  await id("world-backyard-guide-animals").scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot("guide-animals");
  await id("world-backyard-guide-close").click();
  expect("the × didn't close How to farm", await gone(guide));
  await open.click();
  await shown(guide);
  await page.waitForTimeout(500);
  await open.click();
  expect("the button didn't close How to farm again", await gone(guide));

  // How to farm and the emote tray take turns: each one puts the other away.
  await open.click();
  await shown(guide);
  await page.waitForTimeout(600);
  await shot("guide-before-tray");
  await id("world-emotes").click();
  expect("opening the emote tray didn't put How to farm away", await gone(guide));
  expect("the emote tray didn't open", await shown(id("world-emote-tray")));
  await page.waitForTimeout(600);
  await shot("tray-over-guide");
  await open.click();
  expect("opening How to farm didn't put the emote tray away", await gone(id("world-emote-tray")));
  expect("How to farm didn't open after the emote tray", await shown(guide));
  await page.waitForTimeout(600);
  await shot("guide-over-tray");
  await id("world-backyard-guide-close").click();
  await gone(guide);

  // Typing in the chat puts How to farm away.
  await open.click();
  await shown(guide);
  await page.waitForTimeout(500);
  await id("world-chat-input").focus();
  expect("focusing the chat didn't put How to farm away", await gone(guide));
  await id("world-chat-input").blur();
  await page.waitForTimeout(400);

  // A short window: the card shrinks to the room between the chat lines and the (i), clear of the title.
  await page.setViewportSize({ width: 390, height: 480 });
  await page.waitForTimeout(1000);
  await open.click();
  await shown(guide);
  await page.waitForTimeout(900);
  await shot("guide-short");
  const shortBox = await guide.boundingBox();
  for (const control of ["world-title", "world-chat-input", "world-backyard-guide-open"]) {
    const box = await id(control).boundingBox();
    expect(`on a short window How to farm covers ${control}`, box !== null && shortBox !== null && apart(box, shortBox));
  }
  await id("world-backyard-guide-close").click();
  await gone(guide);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1000);

  // The coop still opens (built, its sheet; not yet, its offer).
  const offer = page.locator('[data-testid="world-pen-sheet"], [data-testid="world-building-offer"]').first();
  // On a shared backend person-card can leave the admin an invitation.
  // Its Go button covers the coop on a phone and takes the tap to Home.
  const later = id("world-invite-later");
  if (await later.isVisible()) {
    await later.click();
    await id("world-invite").waitFor({ state: "hidden" });
  }
  const coop = page.getByLabel(/^Coop, /).first();
  await clickMiddle(coop);
  expect("tapping the coop opened nothing", await shown(offer, 20_000));
  await page.waitForTimeout(800);
  // An unbuilt coop's offer quotes what an egg sells for (7 coins since farming paid 1.25 times more).
  const offerText = (await id("world-building-offer").count()) > 0 ? await id("world-building-offer").innerText() : null;
  expect(`the coop's offer doesn't say an egg sells for 7 (${offerText})`, offerText === null || /Egg\D{0,6}7\b/.test(offerText));
  await shot("coop");
  await page.mouse.click(8, 420);
  await gone(offer);

  // Wider, as on a laptop, where the backyard shows beside the card: tapping
  // the coop puts How to farm away and opens the coop, and so does tapping
  // the ground.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(1200);
  await open.click();
  await shown(guide);
  await page.waitForTimeout(900);
  await shot("guide-wide");
  await clickMiddle(coop);
  expect("tapping the coop didn't open it over How to farm", await shown(offer, 20_000));
  expect("tapping the coop didn't put How to farm away", await gone(guide));
  await page.waitForTimeout(800);
  await shot("coop-wide");
  await page.mouse.click(8, 420);
  await gone(offer);
  await open.click();
  await shown(guide);
  await page.waitForTimeout(600);
  await page.mouse.click(300, 650);
  expect("tapping the backyard didn't close How to farm", await gone(guide));
} catch (error) {
  failures.push(failureLine(error));
  await shot("failed").catch(() => {});
} finally {
  // Back to the Garden: the checks after this one start from wherever you were left.
  await toGarden().catch(() => {});
  await page.waitForTimeout(1500);
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Notice board, Josh's shop and How to farm: the editor says nothing about who sees a notice and an edited notice shows once; animals, feed and name tags share a tab; the backyard's (i) opens How to farm clear of the menu and chat, and closes with its ×, its button, a tap on the backyard or a tap on the coop."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);

#!/usr/bin/env node
// The Lantern Camp (Daniel, 14 Dec 2026: "between caverns 1 and 2, add a resting place similar to the outpost but for
// lvl 50+ and have wilfred sell weapons and armour for lvl 60+"). A seeded Lv. 60 Warrior (CAVE_CAMP_PERSON) finds it on
// the World map at Lv. 50+, teleports in, taps Wilfred, buys a Sunforged helmet from his Lv. 60 list and sells it back
// (so the next run on the same backend starts as seeded), then walks through the camp's west gate into The Caverns 2,
// back, and out of its east gate into The Caverns 1, and home. Its helpers are plains-outpost's.
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { CAVE_CAMP_PERSON, person } from "../../lib/sweepSeedData.mjs";
import { BASE, finish, outFolder, signInAs, stepExpect } from "../../lib/webCheck.mjs";
import { panInto, teleport, toGarden } from "../../lib/plainsBossCheck.mjs";
import { arriveIn, centreOf, walkThrough } from "../../lib/plainsSteps.mjs";

const OUT = outFolder("check-plains-cave-camp");
const TIMEOUT_MS = 60_000;
const STEP_TIMEOUT_MS = 8_000;
const SHOP_TRIES = 3;
const ROOMY = { width: 900, height: 700 };
const GOTO_TRIES = 3;
const HELMET = "sunforged-helmet";

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

const signIn = async (who, device = { viewport: ROOMY }) => {
  const email = person(who).email;
  console.log(`signed in as ${email}`);
  const page = await (await browser.newContext({ ...PINNED, deviceScaleFactor: 2, ...device })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await signInAs(page, email);
  await page.waitForURL((url) => !url.pathname.startsWith("/e2e-auth"));
  for (let attempt = 1; ; attempt++) {
    const went = await page.goto(`${BASE}/world`).then(() => true, (error) => (attempt < GOTO_TRIES && /ERR_ABORTED/.test(String(error)) ? false : Promise.reject(error)));
    if (went) break;
  }
  await toGarden(page);
  return page;
};

/** Wilfred stands still at his stall: a click on his body opens his shop, as a tap does on a phone. */
const openShop = async (page) => {
  await page.getByTestId("plains-keeper-body-wilfred-camp").waitFor({ state: "attached" });
  for (let attempt = 1; attempt <= SHOP_TRIES && (await page.getByTestId("world-shop").count()) === 0; attempt++) {
    const at = await centreOf(page, "plains-keeper-body-wilfred-camp");
    if (at) await page.mouse.click(at.x, at.y);
    await page.getByTestId("world-shop").waitFor({ timeout: STEP_TIMEOUT_MS }).catch(() => {});
  }
  await page.getByTestId("world-shop").waitFor();
};

const shopTab = (page, tab) => page.getByTestId(`world-shop-tab-${tab}`).click();

// Sells the Sunforged helmet back if the person holds one they don't wear, so every run buys it afresh.
const sellHelmetBack = async (page) => {
  await shopTab(page, "sell");
  const spare = page.getByTestId(`wilfred-spare-${HELMET}`);
  await page.getByTestId("wilfred-sell-all").or(page.getByTestId("wilfred-sell-empty")).or(spare).first().waitFor();
  if ((await spare.count()) === 0) return;
  await page.getByTestId(`wilfred-sell-${HELMET}`).click();
  await spare.waitFor({ state: "detached" });
};

try {
  const page = await signIn(CAVE_CAMP_PERSON);
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await panInto(page, "world-map-spot-cavecamp");
  await expect(page, "The Lantern Camp reads Lv. 50+ on the World map", page.getByTestId("world-map-spot-cavecamp").getByText("Lv. 50+", { exact: true }).isVisible());
  await expect(page, "The Lantern Camp is open to a Lv. 60 player", (await page.getByTestId("world-map-locked-cavecamp").count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-cave-camp-world-map.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await teleport(page, "cavecamp", "The Lantern Camp");
  await page.getByTestId("plains-keeper-wilfred-camp").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap-portal-caverns1").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap-portal-caverns2").waitFor({ state: "attached" });
  // The fire at (0.2, 5.6) lights its patch of floor. The black hollow beside the lantern pillar stays cool and dark.
  const [fire, hollow] = await page.getByTestId("plains-field-art").locator("img").evaluate(async (img) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    return [[0.2, 6.8], [-2.56, -7.2]].map(([x, z]) => {
      const [red, , blue] = ctx.getImageData(((x + 14.6) * canvas.width) / 29.2, ((z + 12) * canvas.height) / 22.3, 1, 1).data;
      return red - blue;
    });
  });
  await expect(page, "the Lantern Camp has a warm fire and cool shade beyond its reach", fire > 60 && fire < 130 && hollow < 5);
  await page.screenshot({ path: `${OUT}/plains-cave-camp.png` });

  await openShop(page);
  await expect(page, "the shop is Wilfred Teh's", page.getByTestId("world-shop").getByText("Wilfred Teh", { exact: true }).isVisible());
  await expect(page, "Wilfred has no Class tab in the camp", (await page.getByTestId("world-shop-tab-class").count()) === 0);
  await sellHelmetBack(page);
  await shopTab(page, "swords");
  await page.getByTestId("wilfred-item-sunforged-greatsword").waitFor();
  for (const id of ["sunstrike-bow", "sunfang-dagger", "sunfire-staff"]) await expect(page, `Wilfred sells the ${id}`, page.getByTestId(`wilfred-item-${id}`).count().then((n) => n === 1));
  await expect(page, "Wilfred sells no weapon under Lv. 60 in the camp", (await page.getByTestId("wilfred-item-dragonslayer-greatsword").count()) + (await page.getByTestId("wilfred-item-steel-sword").count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-cave-camp-weapons.png` });
  await shopTab(page, "armour");
  await page.getByTestId("wilfred-item-sunforged-plate").waitFor();
  await expect(page, "Wilfred sells no armour under Lv. 60 in the camp", (await page.getByTestId("wilfred-item-dragonscale-helmet").count()) === 0);
  await page.getByTestId(`wilfred-buy-${HELMET}`).click();
  await page.getByTestId("wilfred-confirm-buy").click();
  await page.getByTestId(`wilfred-equip-${HELMET}`).waitFor();
  await page.screenshot({ path: `${OUT}/plains-cave-camp-bought.png` });
  await shopTab(page, "potions");
  await page.getByTestId("wilfred-item-mega-potion").waitFor();
  await expect(page, "Wilfred's usual potions, and no Elixirs", (await page.getByTestId("wilfred-item-elixir").count()) === 0);
  await sellHelmetBack(page);
  await page.screenshot({ path: `${OUT}/plains-cave-camp-sold.png` });
  await page.keyboard.press("Escape");
  await page.getByTestId("world-shop").waitFor({ state: "detached" });
  await expect(page, "no monster ever came to The Lantern Camp", (await page.getByTestId("plains-monster").count()) + (await page.getByTestId("plains-monster-locked").count()) === 0);

  await expect(page, "the camp's west gate leads to The Caverns 2", walkThrough(page, "plains-minimap-portal-caverns2", "The Caverns 2"));
  await arriveIn(page, "The Caverns 2");
  await page.screenshot({ path: `${OUT}/plains-cave-camp-caverns2.png` });
  await expect(page, "The Caverns 2's east gate leads back to the camp", walkThrough(page, "plains-minimap-portal-cavecamp", "The Lantern Camp"));
  await arriveIn(page, "The Lantern Camp");
  await expect(page, "the camp's east gate leads to The Caverns 1", walkThrough(page, "plains-minimap-portal-caverns1", "The Caverns 1"));
  await arriveIn(page, "The Caverns 1");
  await page.getByTestId("plains-minimap-portal-cavecamp").waitFor({ state: "attached" });
  await page.screenshot({ path: `${OUT}/plains-cave-camp-caverns1.png` });
  await toGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-cave-camp-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains cave camp: a Lv. 60 player teleports into The Lantern Camp, buys a Lv. 60 helmet from Wilfred and sells it back, and walks its gates to The Caverns 2 and 1.");

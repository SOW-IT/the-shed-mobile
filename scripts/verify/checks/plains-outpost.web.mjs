#!/usr/bin/env node
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { traceWalker, walkToGate } from "../../lib/plainsWalkToGate.mjs";
import { OUTPOST_BUYER, OUTPOST_SOLD_SPARE, OUTPOST_SPOILS, OUTPOST_WALKER, person } from "../../lib/sweepSeedData.mjs";
import { BASE, finish, outFolder, signInAs, stepExpect } from "../../lib/webCheck.mjs";
import { panInto, teleport, toGarden } from "../../lib/plainsBossCheck.mjs";
import { arriveIn, centreOf } from "../../lib/plainsSteps.mjs";

const OUT = outFolder("check-plains-outpost");
const TIMEOUT_MS = 60_000;
const STEP_TIMEOUT_MS = 8_000;
const WALK_TRIES = 2;
const ARRIVE_MS = 12_000;
const SHOP_TRIES = 3;
const SMALL_PHONE = { width: 667, height: 375 };
const ROOMY = { width: 900, height: 700 };
const GOTO_TRIES = 3;
const UPRIGHT_PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

const insidePage = (page, testId, { width, height }) =>
  page.evaluate(
    ([id, w, h]) => {
      const box = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
      return !!box && box.width > 0 && box.top >= 0 && box.left >= 0 && box.bottom <= h && box.right <= w;
    },
    [testId, width, height],
  );

// Daniel, 10 Dec: the shop starts no lower than the chat log, so it covers it. Turned, the field's top is the screen's right.
const coversChat = (page, turned = false) =>
  page.evaluate((sideways) => {
    const shop = document.querySelector('[data-testid="world-shop"]')?.getBoundingClientRect();
    const chat = document.querySelector('[data-testid="plains-chat"]')?.getBoundingClientRect();
    if (!shop || !chat || shop.width === 0 || chat.width === 0) return false;
    return sideways ? shop.right >= chat.right : shop.top <= chat.top;
  }, turned);

const signIn = async (who, device = { viewport: ROOMY }) => {
  const email = person(who).email;
  console.log(`signed in as ${email}`);
  const context = await browser.newContext({ ...PINNED, deviceScaleFactor: 2, ...device });
  await context.addInitScript(traceWalker);
  const page = await context.newPage();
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

/** Daniel Kim stands still: a click on his body opens his shop, as a tap does on a phone. */
const openShop = async (page) => {
  await page.getByTestId("plains-keeper-body-danielkim").waitFor({ state: "attached" });
  for (let attempt = 1; attempt <= SHOP_TRIES && (await page.getByTestId("world-shop").count()) === 0; attempt++) {
    const at = await centreOf(page, "plains-keeper-body-danielkim");
    if (at) await page.mouse.click(at.x, at.y);
    await page.getByTestId("world-shop").waitFor({ timeout: STEP_TIMEOUT_MS }).catch(() => {});
  }
  await page.getByTestId("world-shop").waitFor();
};

const firstShown = async (page, testIds) => {
  for (const testId of testIds) if ((await page.getByTestId(testId).count()) > 0) return testId;
  return null;
};

const shopTab = (page, tab) => page.getByTestId(`world-shop-tab-${tab}`).click();

// Puts the seeded spare back: Wilfred sells the Leather cap the buyer sold to Daniel Kim, so the next run starts from the seed.
let soldSpare = false;
const buyBackSpare = async (page) => {
  const wilfred = page.getByLabel("Wilfred Teh, gear shop", { exact: true }).first();
  await wilfred.waitFor({ state: "attached" });
  const box = await wilfred.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.getByTestId("world-shop").waitFor();
  await shopTab(page, "armour");
  const owned = page.getByTestId(`wilfred-equip-${OUTPOST_SOLD_SPARE}`);
  await page.getByTestId(`wilfred-buy-${OUTPOST_SOLD_SPARE}`).or(owned).first().waitFor();
  if ((await owned.count()) === 0) {
    await page.getByTestId(`wilfred-buy-${OUTPOST_SOLD_SPARE}`).click();
    if ((await page.getByTestId("wilfred-confirm").count()) > 0) await page.getByTestId("wilfred-confirm-buy").click();
    await owned.waitFor();
  }
  await page.keyboard.press("Escape");
  await page.getByTestId("world-shop").waitFor({ state: "detached" });
};

try {
  const buyer = await signIn(OUTPOST_BUYER);
  await buyer.getByTestId("world-map-open").click();
  await buyer.getByTestId("world-map").waitFor();
  await panInto(buyer, "world-map-spot-outpost");
  await expect(buyer, "The Outpost reads Lv. 30+ on the World map", buyer.getByTestId("world-map-spot-outpost").getByText("Lv. 30+", { exact: true }).isVisible());
  await expect(buyer, "The Outpost is open to a Lv. 30 player", (await buyer.getByTestId("world-map-locked-outpost").count()) === 0);
  await buyer.screenshot({ path: `${OUT}/plains-outpost-world-map.png` });
  await buyer.getByTestId("world-map-close").click();
  await buyer.getByTestId("world-map").waitFor({ state: "detached" });

  await teleport(buyer, "outpost", "The Outpost");
  await buyer.getByTestId("plains-keeper-danielkim").waitFor({ state: "attached" });
  await buyer.getByTestId("plains-minimap-portal-ruins2").waitFor({ state: "attached" });
  // In the middle of the three maps round it (Daniel, 10 Dec).
  await buyer.getByTestId("plains-minimap-portal-mountains1").waitFor({ state: "attached" });
  await buyer.getByTestId("plains-minimap-portal-highlands3").waitFor({ state: "attached" });
  await buyer.screenshot({ path: `${OUT}/plains-outpost.png` });

  await openShop(buyer);
  await expect(buyer, "the shop is Daniel Kim's", buyer.getByTestId("world-shop").getByText("Daniel Kim", { exact: true }).isVisible());
  await expect(buyer, "Daniel Kim's shop covers the chat log", coversChat(buyer));
  await expect(buyer, "Daniel Kim has no Class tab", (await buyer.getByTestId("world-shop-tab-class").count()) === 0);
  await buyer.getByTestId("wilfred-item-champion-greatsword").waitFor();
  for (const id of ["warlord-greatsword", "dragonslayer-greatsword", "sunforged-greatsword"]) await expect(buyer, `Daniel Kim sells the ${id}`, buyer.getByTestId(`wilfred-item-${id}`).count().then((n) => n === 1));
  await expect(buyer, "Daniel Kim sells no weapon under Lv. 30", (await buyer.getByTestId("wilfred-item-knight-greatsword").count()) + (await buyer.getByTestId("wilfred-item-steel-sword").count()) === 0);
  await buyer.screenshot({ path: `${OUT}/plains-outpost-weapons.png` });
  await buyer.getByTestId("wilfred-item-sunfire-staff").scrollIntoViewIfNeeded();
  await buyer.screenshot({ path: `${OUT}/plains-outpost-weapons-lv60.png` });
  await shopTab(buyer, "armour");
  await buyer.getByTestId("wilfred-item-runed-plate").waitFor();
  for (const id of ["obsidian-helmet", "obsidian-plate", "dragonscale-helmet", "dragonscale-plate", "sunforged-helmet", "sunforged-plate"]) await expect(buyer, `Daniel Kim sells the ${id}`, buyer.getByTestId(`wilfred-item-${id}`).count().then((n) => n === 1));
  await expect(buyer, "Daniel Kim sells no armour under Lv. 30", (await buyer.getByTestId("wilfred-item-gilded-helmet").count()) === 0);
  await shopTab(buyer, "potions");
  await buyer.getByTestId("wilfred-item-grand-elixir").waitFor();
  await expect(buyer, "Daniel Kim sells the red potion too", buyer.getByTestId("wilfred-item-red-potion").isVisible());
  await expect(buyer, "six Elixirs cost 5 coins", (await buyer.getByTestId("wilfred-buy-elixir-6").getAttribute("aria-label")) === "Buy 6 elixirs for 5 coins");
  await expect(buyer, "three Grand elixirs cost 4 coins", (await buyer.getByTestId("wilfred-buy-grand-elixir-3").getAttribute("aria-label")) === "Buy 3 grand elixirs for 4 coins");
  const heldBefore = Number.parseInt((await buyer.getByTestId("wilfred-held-elixir").textContent()) ?? "", 10);
  await expect(buyer, "the Elixir row shows how many you hold", Number.isInteger(heldBefore) && heldBefore + 6 <= 100);
  await buyer.getByTestId("wilfred-buy-elixir-6").click();
  await buyer.getByTestId("wilfred-held-elixir").getByText(`${heldBefore + 6}/100`, { exact: true }).waitFor();
  await buyer.screenshot({ path: `${OUT}/plains-outpost-potions.png` });
  await shopTab(buyer, "sell");
  await buyer.getByTestId("wilfred-sell-all").waitFor();
  await buyer.locator('[data-testid^="wilfred-spoil-"]').first().waitFor();
  await buyer.locator('[data-testid^="wilfred-spare-"]').first().waitFor();
  const spoil = await firstShown(buyer, OUTPOST_SPOILS.map((id) => `wilfred-spoil-${id}`));
  await expect(buyer, `the buyer still holds one of the seeded spoils (${OUTPOST_SPOILS.length} stacks, one sold a run)`, spoil !== null);
  if (spoil) {
    await buyer.getByTestId(spoil).click();
    await buyer.getByTestId("wilfred-sell-one").click();
    await buyer.getByTestId(spoil).waitFor({ state: "detached" });
  }
  await buyer.getByTestId(`wilfred-spare-${OUTPOST_SOLD_SPARE}`).waitFor();
  soldSpare = true;
  await buyer.getByTestId(`wilfred-sell-${OUTPOST_SOLD_SPARE}`).click();
  await buyer.getByTestId(`wilfred-spare-${OUTPOST_SOLD_SPARE}`).waitFor({ state: "detached" });
  await buyer.screenshot({ path: `${OUT}/plains-outpost-sold.png` });
  await buyer.setViewportSize(SMALL_PHONE);
  await shopTab(buyer, "potions");
  await buyer.getByTestId("wilfred-item-grand-elixir").waitFor();
  await expect(buyer, "on a 667x375 phone Daniel Kim's shop fits the screen", insidePage(buyer, "world-shop", SMALL_PHONE));
  await expect(buyer, "on a 667x375 phone Daniel Kim's shop covers the chat log", coversChat(buyer));
  await buyer.screenshot({ path: `${OUT}/plains-outpost-shop-667.png` });
  await buyer.keyboard.press("Escape");
  await buyer.getByTestId("world-shop").waitFor({ state: "detached" });
  await buyer.setViewportSize(ROOMY);
  await expect(buyer, "no monster ever came to The Outpost", (await buyer.getByTestId("plains-monster").count()) + (await buyer.getByTestId("plains-monster-locked").count()) === 0);
  await toGarden(buyer);
  await buyBackSpare(buyer);
  soldSpare = false;
  await buyer.context().close();

  const upright = await signIn(OUTPOST_BUYER, UPRIGHT_PHONE);
  await teleport(upright, "outpost", "The Outpost");
  await openShop(upright);
  await shopTab(upright, "potions");
  await upright.getByTestId("wilfred-item-grand-elixir").waitFor();
  await expect(upright, "on an upright touch phone, where the field is drawn turned, Daniel Kim's shop fits the screen", insidePage(upright, "world-shop", UPRIGHT_PHONE.viewport));
  await expect(upright, "on an upright touch phone Daniel Kim's shop covers the chat log", coversChat(upright, true));
  await upright.screenshot({ path: `${OUT}/plains-outpost-shop-upright.png` });
  await upright.keyboard.press("Escape");
  await upright.getByTestId("world-shop").waitFor({ state: "detached" });
  await toGarden(upright);

  const walker = await signIn(OUTPOST_WALKER);
  await walker.getByTestId("world-map-open").click();
  await walker.getByTestId("world-map").waitFor();
  await panInto(walker, "world-map-spot-outpost");
  await expect(walker, "a Lv. 28 player can't teleport to The Outpost", (await walker.getByTestId("world-map-locked-outpost").count()) > 0);
  await walker.screenshot({ path: `${OUT}/plains-outpost-locked.png` });
  await walker.getByTestId("world-map-close").click();
  await walker.getByTestId("world-map").waitFor({ state: "detached" });
  // Round The Ruins 2's crossed wall by the room's route finder: steering straight at the gate's dot stopped on the
  // wall (#947's CI). The walk crosses rooms of Lv. 27 to 31 monsters, and once in three runs on CI it ended in the
  // Garden: a second walk from a fresh teleport, as plains-flyers retries its bird. walkToGate logs why one stopped.
  // A try ends only when The Outpost's title shows: a monster can push the walker off the gate during its countdown,
  // and the room then drops the timer (CodeRabbit on #947), so a timer seen is not yet a walk through.
  let onGate = false;
  let tooLow = false;
  let walkedIn = false;
  for (let attempt = 1; attempt <= WALK_TRIES && !walkedIn; attempt++) {
    if (attempt > 1) await toGarden(walker);
    await teleport(walker, "ruins2", "The Ruins 2");
    if (!(await walkToGate(walker, "ruins2", "outpost", "plains-portal-timer"))) continue;
    if (!onGate) await walker.screenshot({ path: `${OUT}/plains-outpost-gate.png` });
    onGate = true;
    tooLow ||= (await walker.getByTestId("plains-too-low").count()) > 0;
    walkedIn = await walker.getByTestId("plains-minimap").getByText("The Outpost", { exact: true }).waitFor({ timeout: ARRIVE_MS }).then(() => true, () => false);
    if (!walkedIn) console.log(`plains-outpost: try ${attempt} stood on the Outpost gate but never reached The Outpost`);
  }
  await expect(walker, "a Lv. 28 player walked round The Ruins 2's walls onto its Outpost gate", onGate);
  await expect(walker, "The Ruins 2's Outpost gate never says your level is too low", !tooLow);
  await expect(walker, "a Lv. 28 player walked through The Ruins 2's branch gate into The Outpost", walkedIn);
  await arriveIn(walker, "The Outpost");
  await walker.getByTestId("plains-keeper-danielkim").waitFor({ state: "attached" });
  await walker.screenshot({ path: `${OUT}/plains-outpost-walked-in.png` });
  await toGarden(walker);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-outpost-failed-${i + 1}.png` }).catch(() => {});
  if (soldSpare) await signIn(OUTPOST_BUYER).then(buyBackSpare).catch((cleanup) => failures.push(`the sold ${OUTPOST_SOLD_SPARE} wasn't bought back: ${failureLine(cleanup)}`));
} finally {
  await browser.close();
}

finish(failures, "Plains outpost: a Lv. 30 player teleports into The Outpost and trades with Daniel Kim (Lv. 30 gear, Elixirs, selling spoils and gear), and a Lv. 28 one walks in from The Ruins 2.");

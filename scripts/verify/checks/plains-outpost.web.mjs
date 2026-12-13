#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { OUTPOST_BUYER, OUTPOST_SOLD_SPARE, OUTPOST_SPOILS, OUTPOST_WALKER, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-outpost";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const STEP_TIMEOUT_MS = 8_000;
// The Ruins 2 walk runs from the start corner to the branch gate, about 14 units at about 0.13 a step.
const MAX_STEPS = 400;
const MAX_TELEPORT_TRIES = 4;
const MAX_WALK_TRIES = 3;
const ARRIVE_MS = 12_000;
const LEAVE_TRY_MS = 10_000;
const LEAVE_TRIES = 4;
const DEAD_ZONE_PX = 2;
const SETTLE_FRAMES = 18;
const MAX_PANS = 12;
const PAN_STEP_PX = 200;
const SPOT_MARGIN_PX = 28;
const QUIET_FRAMES = 6;
const SHOP_TRIES = 3;
const SMALL_PHONE = { width: 667, height: 375 };
const ROOMY = { width: 900, height: 700 };
const GOTO_TRIES = 3;
const UPRIGHT_PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const centreOf = (page, testId) =>
  page.evaluate((id) => {
    const box = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
    return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
  }, testId);

const walkOnto = async (page, dotId, arrived) => {
  const held = new Set();
  const hold = async (want) => {
    for (const key of [...held])
      if (!want.has(key)) {
        await page.keyboard.up(key);
        held.delete(key);
      }
    for (const key of want)
      if (!held.has(key)) {
        await page.keyboard.down(key);
        held.add(key);
      }
  };
  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      if ((await page.getByTestId(arrived).count()) > 0) {
        await hold(new Set());
        const stayed = await page.evaluate(
          ([done, frames]) =>
            new Promise((resolve) => {
              let seen = 0;
              const tick = () => {
                if (!document.querySelector(`[data-testid="${done}"]`)) return resolve(false);
                if (++seen >= frames) return resolve(true);
                requestAnimationFrame(tick);
              };
              requestAnimationFrame(tick);
            }),
          [arrived, SETTLE_FRAMES],
        );
        if (stayed || (await page.getByTestId(dotId).count()) === 0) return true;
        continue;
      }
      const me = await centreOf(page, "plains-minimap-me");
      const portal = await centreOf(page, dotId);
      if (!me || !portal) return false;
      const want = new Set();
      if (portal.x - me.x > DEAD_ZONE_PX) want.add("ArrowRight");
      if (me.x - portal.x > DEAD_ZONE_PX) want.add("ArrowLeft");
      if (portal.y - me.y > DEAD_ZONE_PX) want.add("ArrowDown");
      if (me.y - portal.y > DEAD_ZONE_PX) want.add("ArrowUp");
      await hold(want);
      if (want.size === 0) {
        await page.getByTestId(arrived).waitFor({ timeout: STEP_TIMEOUT_MS });
        return true;
      }
      await page.waitForFunction(
        ([from, near, done]) => {
          if (document.querySelector(`[data-testid="${done}"]`)) return true;
          const box = document.querySelector('[data-testid="plains-minimap-me"]')?.getBoundingClientRect();
          return !!box && Math.hypot(box.left + box.width / 2 - from.x, box.top + box.height / 2 - from.y) > near;
        },
        [me, DEAD_ZONE_PX / 2, arrived],
        { timeout: STEP_TIMEOUT_MS },
      );
    }
    return false;
  } finally {
    await hold(new Set());
  }
};

const toGarden = async (page) => {
  const home = page.getByTestId("world-me");
  const back = page.getByTestId("plains-defeated").getByText("Back to the Garden", { exact: true });
  const leaveGarden = page.getByTestId("plains-leave-garden");
  const leave = page.getByTestId("plains-leave");
  await home.or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  // A monster can still beat the Warrior while it leaves (CI's slower runs spend longer by the boss). Its defeated
  // card then covers Leave, and a Leave dialog already open sits over the card. So each try clicks whichever shows,
  // the topmost first, with a short timeout so a covered button costs one try, then waits a moment for the Garden.
  // The Garden can come between two looks (a leave already on its way), and every Plains control goes with it, so the
  // wait takes the Garden too (CodeRabbit on #874).
  for (let attempt = 1; attempt <= LEAVE_TRIES && (await home.count()) === 0; attempt++) {
    await back.or(leaveGarden).or(leave).or(home).first().waitFor({ state: "attached" });
    if ((await home.count()) > 0) break;
    const button = (await leaveGarden.isVisible()) ? leaveGarden : (await back.isVisible()) ? back : leave;
    await button.click({ timeout: LEAVE_TRY_MS }).catch(() => {});
    await home.waitFor({ state: "attached", timeout: LEAVE_TRY_MS }).catch(() => {});
  }
  await home.waitFor({ state: "attached" });
};

const arriveIn = async (page, title) => {
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
};

const walkThrough = async (page, dotId, title) => {
  for (let attempt = 1; ; attempt++) {
    try {
      await walkOnto(page, dotId, "plains-portal-timer");
      await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor({ timeout: ARRIVE_MS });
      return true;
    } catch (error) {
      if (attempt === MAX_WALK_TRIES) throw error;
    }
  }
};

const teleportFromGarden = async (page, map, title) => {
  const slowDown = page.getByText(/^Slow down a little\./).first();
  for (let attempt = 1; ; attempt++) {
    await page.getByTestId("world-map-open").click();
    await page.getByTestId("world-map").waitFor();
    await panInto(page, `world-map-spot-${map}`);
    await page.getByTestId(`world-map-spot-${map}`).click();
    await page.getByTestId("teleport-yes").click();
    await page.getByTestId("plains-me").or(slowDown).first().waitFor({ state: "attached" });
    if ((await page.getByTestId("plains-me").count()) > 0 || attempt === MAX_TELEPORT_TRIES) break;
    await slowDown.waitFor({ state: "detached" });
  }
  await arriveIn(page, title);
};

const quiet = (page) =>
  page.evaluate(
    (frames) =>
      new Promise((done) => {
        let left = frames;
        const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
    QUIET_FRAMES,
  );

const panInto = async (page, testId) => {
  const window = await page.getByTestId("world-map-window").boundingBox();
  const middle = { x: window.x + window.width / 2, y: window.y + window.height / 2 };
  // Near the middle across, and inside the window up and down: the board can't pan up or down while the whole map fits
  // the window's height, as it does since the map grew to 960 wide (#874).
  const nearMiddle = (at) => Math.abs(at.x - middle.x) <= window.width / 4 && at.y >= window.y + SPOT_MARGIN_PX && at.y <= window.y + window.height - SPOT_MARGIN_PX;
  await page.mouse.move(middle.x, middle.y);
  for (let pan = 0; pan < MAX_PANS; pan++) {
    const box = await page.getByTestId(testId).boundingBox();
    const at = { x: box.x + box.width / 2, y: box.y + Math.min(box.height, 28) / 2 };
    if (nearMiddle(at)) return;
    const board = await page.getByTestId("world-map-board").boundingBox();
    const clampStep = (d) => Math.sign(d) * Math.min(Math.abs(d), PAN_STEP_PX);
    await page.mouse.wheel(clampStep(at.x - middle.x), clampStep(at.y - middle.y));
    await quiet(page);
    const moved = await page.getByTestId("world-map-board").boundingBox();
    // Within 2 px, not exactly still: a wheel step is whole pixels, so half a pixel off the middle it swings either side for good.
    if (Math.abs(moved.x - board.x) < 2 && Math.abs(moved.y - board.y) < 2) return;
  }
  throw new Error(`${testId} never came into the middle of the World map's window`);
};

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
  const page = await (await browser.newContext({ ...PINNED, deviceScaleFactor: 2, ...device })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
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

  await teleportFromGarden(buyer, "outpost", "The Outpost");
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
  await teleportFromGarden(upright, "outpost", "The Outpost");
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
  await teleportFromGarden(walker, "ruins2", "The Ruins 2");
  await walkOnto(walker, "plains-minimap-portal-outpost", "plains-portal-timer");
  await expect(walker, "The Ruins 2's Outpost gate never says your level is too low", (await walker.getByTestId("plains-too-low").count()) === 0);
  await walker.screenshot({ path: `${OUT}/plains-outpost-gate.png` });
  await expect(walker, "a Lv. 28 player walked through The Ruins 2's branch gate into The Outpost", walkThrough(walker, "plains-minimap-portal-outpost", "The Outpost"));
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

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains outpost: a Lv. 30 player teleports into The Outpost and trades with Daniel Kim (Lv. 30 gear, Elixirs, selling spoils and gear), and a Lv. 28 one walks in from The Ruins 2." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

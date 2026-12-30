#!/usr/bin/env node
// The Lantern Camp (Daniel, 14 Dec 2026: "between caverns 1 and 2, add a resting place similar to the outpost but for
// lvl 50+ and have wilfred sell weapons and armour for lvl 60+"). A seeded Lv. 60 Warrior (CAVE_CAMP_PERSON) finds it on
// the World map at Lv. 50+, teleports in, taps Wilfred, buys a Sunforged helmet from his Lv. 60 list and sells it back
// (so the next run on the same backend starts as seeded), then walks through the camp's west gate into The Caverns 2,
// back, and out of its east gate into The Caverns 1, and home. Its helpers are plains-outpost's.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { CAVE_CAMP_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-cave-camp";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const STEP_TIMEOUT_MS = 8_000;
// The camp's gates are 24.4 units apart, and The Caverns 2's east gate a few steps from where you arrive.
const MAX_STEPS = 600;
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
const ROOMY = { width: 900, height: 700 };
const GOTO_TRIES = 3;
const HELMET = "sunforged-helmet";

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

  await teleportFromGarden(page, "cavecamp", "The Lantern Camp");
  await page.getByTestId("plains-keeper-wilfred-camp").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap-portal-caverns1").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap-portal-caverns2").waitFor({ state: "attached" });
  // The fire at (0, -2.6) lights its patch of floor. The southern wall stays cool and dark.
  const [fire, wall] = await page.getByTestId("plains-field-art").locator("img").evaluate(async (img) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    return [-2.0, 3.26].map((z) => {
      const [red, , blue] = ctx.getImageData(canvas.width / 2, (z + 12) * canvas.height / 20.3, 1, 1).data;
      return red - blue;
    });
  });
  await expect(page, "the Lantern Camp has a warm fire and cool shade beyond its reach", fire > 20 && fire < 65 && wall < -10);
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

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains cave camp: a Lv. 60 player teleports into The Lantern Camp, buys a Lv. 60 helmet from Wilfred and sells it back, and walks its gates to The Caverns 2 and 1." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

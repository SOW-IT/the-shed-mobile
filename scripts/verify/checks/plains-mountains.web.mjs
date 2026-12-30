#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { monsterInView } from "../../lib/plainsFighter.mjs";
import { traceWalker } from "../../lib/plainsWalkToGate.mjs";
import { MOUNTAINS_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-mountains";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const STEP_TIMEOUT_MS = 8_000;
// The Ruins 3 walk runs from the start corner to the far gate across the map: about 24 units at about 0.13 a step (the
// minimap dot moving DEAD_ZONE_PX / 2), some 180 steps before knockback (plains-ruins, #874).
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
const SMALL_PHONE = { width: 667, height: 375 };
const ROOMY = { width: 900, height: 700 };

mkdirSync(OUT, { recursive: true });
const email = person(MOUNTAINS_PERSON).email;
console.log(`signed in as ${email}`);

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

const insideWindow = (page) =>
  page.evaluate(({ width, height }) => {
    const box = document.querySelector('[data-testid="world-map-window"]')?.getBoundingClientRect();
    return !!box && box.top >= 0 && box.left >= 0 && box.bottom <= height && box.right <= width;
  }, SMALL_PHONE);

const snowSeen = { near: {}, far: {} };
// The lit map's snow is one repeated picture a layer. Each slides by up to two of its tiles, so it must cover the screen from wherever it is.
const snowBlows = async (page, map, layer) => {
  const snow = page.getByTestId("plains-air-" + layer);
  const { covered, moved } = await snow.evaluate(async (tiles) => {
    const places = new Set();
    for (let frame = 0; frame < 90; frame++) {
      const box = tiles.getBoundingClientRect();
      const screen = document.querySelector('[data-testid="plains"], [data-testid="plains-dark-test"]').getBoundingClientRect();
      if (box.left > screen.left || box.top > screen.top || box.right < screen.right || box.bottom < screen.bottom) return { covered: false, moved: places.size > 1 };
      places.add(`${box.left},${box.top}`);
      await new Promise((next) => requestAnimationFrame(next));
    }
    return { covered: true, moved: places.size > 1 };
  });
  await expect(page, `${layer} snow covers the whole screen of ${map}`, covered);
  await expect(page, `${layer} snow blows across ${map}`, moved);
  snowSeen[layer][map] = await snow.evaluate((tiles) => Number(getComputedStyle(tiles).opacity));
};

const nearSnowBlowsOnTestPageAtAnySpeed = async () => {
  const page = await (await browser.newContext({ ...PINNED, viewport: ROOMY, reducedMotion: "no-preference" })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  for (const map of ["mountains1", "mountains2", "mountains3"]) {
    await page.goto(`${BASE}/e2e-plains-dark?unlit=1&scene=bench-walk-${map}`);
    await snowBlows(page, map, "near");
  }
  await page.context().close();
};

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.addInitScript(traceWalker);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await toGarden(page);

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await expect(page, "the World map's window fits a 667x375 phone held sideways", insideWindow(page));
  await panInto(page, "world-map-spot-mountains2");
  await expect(page, 'the World map shows "The Mountains" region', page.getByTestId("world-map-board").getByText("The Mountains", { exact: true }).isVisible());
  await expect(page, "The Mountains 1 to 3 are open to a Lv. 43 player", (await page.getByTestId("world-map-locked-mountains1").count()) + (await page.getByTestId("world-map-locked-mountains2").count()) + (await page.getByTestId("world-map-locked-mountains3").count()) === 0);
  await expect(page, "The Mountains 2 reads Lv. 39-43", page.getByTestId("world-map-spot-mountains2").getByText("Lv. 39-43", { exact: true }).isVisible());
  await expect(page, "no spot on the World map is shut any more", (await page.getByTestId("world-map-spot-mountains").count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-mountains-world-map-667.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await page.setViewportSize(ROOMY);
  await teleportFromGarden(page, "mountains2", "The Mountains 2");
  await page.getByTestId("plains-minimap-portal-mountains3").waitFor({ state: "attached" });
  await snowBlows(page, "mountains2", "far");
  await expect(page, "a monster of The Mountains 2 comes into view", monsterInView(page, "mountains2"));
  await page.screenshot({ path: `${OUT}/plains-mountains-2.png` });

  await toGarden(page);
  await teleportFromGarden(page, "mountains3", "The Mountains 3");
  await page.getByTestId("plains-minimap-portal-mountains2").waitFor({ state: "attached" });
  // The Mountains lead on to The Desert (Daniel, 10 Dec).
  await page.getByTestId("plains-minimap-portal-desert1").waitFor({ state: "attached" });
  await expect(page, "The Mountains 3 has no shut gate", (await page.getByTestId("plains-minimap-shut").count()) === 0);
  // Sample both drifts in the actual field image. The summit shelf runs from (-13.6,-12) to (13.6,10.3).
  const drifts = await page.getByTestId("plains-field-art").locator("img").evaluate(async (img) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const red = (z) => ctx.getImageData((8 + 13.6) * canvas.width / 27.2, (z + 12) * canvas.height / 22.3, 1, 1).data[0];
    return [-5.4, 7.4].map((z) => red(z - 0.3) - red(z + 1.26));
  });
  await expect(page, "both Great Yeti shelf drifts have a bright crest above their blue lip", drifts.every((contrast) => contrast > 35));
  await snowBlows(page, "mountains3", "far");
  await expect(page, "a monster of The Mountains 3 comes into view", monsterInView(page, "mountains3"));
  await page.screenshot({ path: `${OUT}/plains-mountains-3.png` });

  await toGarden(page);
  await teleportFromGarden(page, "outpost", "The Outpost");
  await expect(page, "walked through The Outpost's far gate into The Mountains 1", walkThrough(page, "plains-minimap-portal-mountains1", "The Mountains 1"));
  await arriveIn(page, "The Mountains 1");
  await page.getByTestId("plains-minimap-portal-outpost").waitFor({ state: "attached" });
  await expect(page, "The Mountains 1 has no gate back to The Ruins 3", (await page.getByTestId("plains-minimap-portal-ruins3").count()) === 0);
  await expect(page, "The Mountains 1 has no gate up to The Cloudtop", (await page.getByTestId("plains-minimap-portal-cloudtop").count()) === 0);
  await snowBlows(page, "mountains1", "far");
  await expect(page, "a monster of The Mountains 1 comes into view", monsterInView(page, "mountains1"));
  await page.screenshot({ path: `${OUT}/plains-mountains-1.png` });
  await page.setViewportSize(SMALL_PHONE);
  await quiet(page);
  await page.screenshot({ path: `${OUT}/plains-mountains-1-667.png` });
  await toGarden(page);
  await nearSnowBlowsOnTestPageAtAnySpeed();
  await expect(page, `the snow is thicker the higher the map (${JSON.stringify(snowSeen)})`, Object.values(snowSeen).every((layer) => layer.mountains1 < layer.mountains2 && layer.mountains2 < layer.mountains3 && layer.mountains3 === 1));
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-mountains-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains mountains: the World map shows The Mountains with nothing shut, The Mountains 2 and 3 teleport in, The Outpost's far gate walks into The Mountains 1, and The Mountains 3 leads on to The Desert 1." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

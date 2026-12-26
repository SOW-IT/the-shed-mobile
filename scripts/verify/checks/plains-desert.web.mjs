#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { monsterInView } from "../../lib/plainsFighter.mjs";
import { traceWalker, walkToGate } from "../../lib/plainsWalkToGate.mjs";
import { DESERT_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-desert";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const MAX_TELEPORT_TRIES = 4;
const MAX_WALK_TRIES = 3;
const ARRIVE_MS = 12_000;
const LEAVE_TRY_MS = 10_000;
const LEAVE_TRIES = 4;
const MAX_PANS = 12;
const PAN_STEP_PX = 200;
const SPOT_MARGIN_PX = 28;
const QUIET_FRAMES = 6;
const SMALL_PHONE = { width: 667, height: 375 };
const ROOMY = { width: 900, height: 700 };
const PHONE = { width: 390, height: 844 };

mkdirSync(OUT, { recursive: true });
const email = person(DESERT_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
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

// By the room's route finder (walkToGate), not straight at the gate's dot on the minimap: The Desert 1's road bends
// round its oasis, and a straight walk can stop against the water. A try ends only when the next map's title shows, as
// a monster can push the walker off the gate during its countdown.
const walkThrough = async (page, map, to, title) => {
  for (let attempt = 1; attempt <= MAX_WALK_TRIES; attempt++) {
    if (!(await walkToGate(page, map, to, "plains-portal-timer"))) continue;
    if (await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor({ timeout: ARRIVE_MS }).then(() => true, () => false)) return true;
  }
  return false;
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

try {
  const context = await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2 });
  await context.addInitScript(traceWalker);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await toGarden(page);

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await expect(page, "the World map's window fits a 667x375 phone held sideways", insideWindow(page));
  await panInto(page, "world-map-spot-desert2");
  await expect(page, 'the World map shows "The Desert" region', page.getByTestId("world-map-board").getByText("The Desert", { exact: true }).isVisible());
  await expect(page, "The Desert 1 is open to a Lv. 50 player", (await page.getByTestId("world-map-locked-desert1").count()) === 0);
  await expect(page, "The Desert 2 and 3 are locked to a Lv. 50 player (teleport needs Lv. 52 and 57)", (await page.getByTestId("world-map-locked-desert2").count()) > 0 && (await page.getByTestId("world-map-locked-desert3").count()) > 0);
  await expect(page, "The Desert 1 reads Lv. 47-52", page.getByTestId("world-map-spot-desert1").getByText("Lv. 47-52", { exact: true }).isVisible());
  await page.screenshot({ path: `${OUT}/plains-desert-world-map-667.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await page.setViewportSize(ROOMY);
  await teleportFromGarden(page, "desert1", "The Desert 1");
  await page.getByTestId("plains-minimap-portal-desert2").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap-portal-mountains3").waitFor({ state: "attached" });
  // No gate back to The Highlands 3 (Daniel, 11 Dec: "for highlands 3, it shouldn't connect directly to desert 1").
  await expect(page, "The Desert 1 has no gate to The Highlands 3", (await page.getByTestId("plains-minimap-portal-highlands3").count()) === 0);
  await expect(page, "a monster of The Desert 1 comes into view", monsterInView(page, "desert1"));
  await expect(page, "a Lv. 50 player has an EXP bar to fill, not the cap's Top", (await page.getByTestId("plains-level").textContent()) === "Lv. 50" && (await page.getByTestId("plains-bars").getByText("Top", { exact: true }).count()) === 0 && (await page.getByTestId("plains-bars").getByText(/^\d+%$/).count()) === 1);
  await page.screenshot({ path: `${OUT}/plains-desert-1.png` });
  await expect(page, "walked through The Desert 1's far gate into The Desert 2, above the Lv. 50 player's teleport level", walkThrough(page, "desert1", "desert2", "The Desert 2"));
  await arriveIn(page, "The Desert 2");
  await page.getByTestId("plains-minimap-portal-desert3").waitFor({ state: "attached" });
  await expect(page, "a monster of The Desert 2 comes into view", monsterInView(page, "desert2"));
  await page.screenshot({ path: `${OUT}/plains-desert-2.png` });

  await toGarden(page);
  await page.setViewportSize(PHONE);
  await teleportFromGarden(page, "highlands3", "The Highlands 3");
  await page.getByTestId("plains-minimap-portal-outpost").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap-portal-highlands2").waitFor({ state: "attached" });
  await expect(page, "The Highlands 3 has no gate to The Desert 1", (await page.getByTestId("plains-minimap-portal-desert1").count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-desert-highlands3-gates-390.png` });
  await toGarden(page);
  await teleportFromGarden(page, "desert1", "The Desert 1");
  await page.getByTestId("plains-minimap-portal-mountains3").waitFor({ state: "attached" });
  await page.screenshot({ path: `${OUT}/plains-desert-1-gates-390.png` });
  await toGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-desert-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains desert: the World map shows The Desert with The Desert 2 and 3 locked at Lv. 50, The Desert 1 teleports in, its far gate walks into The Desert 2, and The Highlands 3 and The Desert 1 have no gate to each other." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

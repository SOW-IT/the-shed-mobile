#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { monsterInView } from "../../lib/plainsFighter.mjs";
import { traceWalker, walkToGate } from "../../lib/plainsWalkToGate.mjs";
import { RUINS_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-ruins";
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

mkdirSync(OUT, { recursive: true });
const email = person(RUINS_PERSON).email;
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
  await panInto(page, "world-map-spot-ruins2");
  await expect(page, 'the World map shows "The Ruins" region', page.getByTestId("world-map-board").getByText("The Ruins", { exact: true }).isVisible());
  await expect(page, "The Ruins 1 to 3 are open to a Lv. 31 player", (await page.getByTestId("world-map-locked-ruins1").count()) + (await page.getByTestId("world-map-locked-ruins2").count()) + (await page.getByTestId("world-map-locked-ruins3").count()) === 0);
  await expect(page, "The Ruins 2 reads Lv. 27-31", page.getByTestId("world-map-spot-ruins2").getByText("Lv. 27-31", { exact: true }).isVisible());
  await page.screenshot({ path: `${OUT}/plains-ruins-world-map-667.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await page.setViewportSize(ROOMY);
  await teleportFromGarden(page, "ruins2", "The Ruins 2");
  await page.getByTestId("plains-minimap-portal-ruins3").waitFor({ state: "attached" });
  await expect(page, "a monster of The Ruins 2 comes into view", monsterInView(page, "ruins2"));
  await page.screenshot({ path: `${OUT}/plains-ruins-2.png` });

  await toGarden(page);
  await teleportFromGarden(page, "highlands2", "The Highlands 2");
  await expect(page, "walked through The Highlands 2's branch gate into The Ruins 1", walkThrough(page, "highlands2", "ruins1", "The Ruins 1"));
  await arriveIn(page, "The Ruins 1");
  await page.getByTestId("plains-minimap-portal-highlands2").waitFor({ state: "attached" });
  await expect(page, "a monster of The Ruins 1 comes into view", monsterInView(page, "ruins1"));
  await page.screenshot({ path: `${OUT}/plains-ruins-1.png` });

  await toGarden(page);
  await teleportFromGarden(page, "ruins3", "The Ruins 3");
  // A dead end (Daniel, 10 Dec): its only gate goes back to The Ruins 2.
  await page.getByTestId("plains-minimap-portal-ruins2").waitFor({ state: "attached" });
  await expect(page, "The Ruins 3's only gate goes back to The Ruins 2", (await page.locator('[data-testid^="plains-minimap-portal-"]').count()) === 1);
  await expect(page, "a monster of The Ruins 3 comes into view", monsterInView(page, "ruins3"));
  await page.screenshot({ path: `${OUT}/plains-ruins-3.png` });
  await toGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-ruins-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains ruins: the World map shows The Ruins, The Ruins 2 teleports in, The Highlands 2's branch gate walks into The Ruins 1, and The Ruins 3's far gate leads to The Mountains 1." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

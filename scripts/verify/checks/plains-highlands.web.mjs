#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { monsterInView } from "../../lib/plainsFighter.mjs";
import { traceWalker, walkToGate } from "../../lib/plainsWalkToGate.mjs";
import { HIGHLANDS_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-highlands";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const MAX_TELEPORT_TRIES = 4;
const MAX_WALK_TRIES = 3;
const ARRIVE_MS = 12_000;
const LEAVE_TRY_MS = 10_000;
const MAX_PANS = 12;
const PAN_STEP_PX = 200;
const SPOT_MARGIN_PX = 28;
const QUIET_FRAMES = 6;
const SMALL_PHONE = { width: 667, height: 375 };
const ROOMY = { width: 900, height: 700 };

mkdirSync(OUT, { recursive: true });
const email = person(HIGHLANDS_PERSON).email;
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
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  for (let attempt = 1; (await page.getByTestId("plains-me").count()) > 0; attempt++) {
    if ((await page.getByTestId("plains-leave-garden").count()) === 0) await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    const last = attempt === MAX_TELEPORT_TRIES;
    try {
      await page.getByTestId("world-me").waitFor({ state: "attached", timeout: last ? TIMEOUT_MS : LEAVE_TRY_MS });
    } catch (error) {
      if (last) throw error;
    }
  }
};

const arriveIn = async (page, title) => {
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
};

// By the room's route finder (walkToGate): the walk up to a monster leaves the Warrior anywhere on the map, and a
// straight walk back can stop against a rock. A try ends only when the next map's title shows.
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
  await panInto(page, "world-map-spot-highlands2");
  await expect(page, 'the World map shows "The Highlands" region', page.getByTestId("world-map-board").getByText("The Highlands", { exact: true }).isVisible());
  await expect(page, "The Highlands 1 to 3 are open to a Lv. 24 player", (await page.getByTestId("world-map-locked-highlands1").count()) + (await page.getByTestId("world-map-locked-highlands2").count()) + (await page.getByTestId("world-map-locked-highlands3").count()) === 0);
  await expect(page, "The Highlands 2 reads Lv. 21-24", page.getByTestId("world-map-spot-highlands2").getByText("Lv. 21-24", { exact: true }).isVisible());
  await page.screenshot({ path: `${OUT}/plains-highlands-world-map-667.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await page.setViewportSize(ROOMY);
  await teleportFromGarden(page, "highlands2", "The Highlands 2");
  await page.getByTestId("plains-minimap-portal-ruins1").waitFor({ state: "attached" });
  await expect(page, "The Highlands 2 has no shut gate any more", (await page.getByTestId("plains-minimap-shut").count()) === 0);
  await expect(page, "a monster of The Highlands 2 comes into view", monsterInView(page, "highlands2"));
  await page.screenshot({ path: `${OUT}/plains-highlands-2.png` });

  await toGarden(page);
  await teleportFromGarden(page, "highlands3", "The Highlands 3");
  await page.getByTestId("plains-minimap-portal-highlands2").waitFor({ state: "attached" });
  await expect(page, "a monster of The Highlands 3 comes into view", monsterInView(page, "highlands3"));
  await page.screenshot({ path: `${OUT}/plains-highlands-3.png` });

  await toGarden(page);
  await teleportFromGarden(page, "highlands1", "The Highlands 1");
  await page.getByTestId("plains-minimap-portal-forest3").waitFor({ state: "attached" });
  await expect(page, "a monster of The Highlands 1 comes into view", monsterInView(page, "highlands1"));
  await page.screenshot({ path: `${OUT}/plains-highlands-1.png` });
  await expect(page, "walked onto The Highlands 1's gate back to The Forest 3", walkThrough(page, "highlands1", "forest3", "The Forest 3"));
  await arriveIn(page, "The Forest 3");
  await page.getByTestId("plains-minimap-portal-highlands1").waitFor({ state: "attached" });
  await page.getByTestId("plains-portal-highlands1").waitFor({ state: "attached" });
  await page.screenshot({ path: `${OUT}/plains-highlands-forest3-gate.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-highlands-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains highlands: the World map shows The Highlands, The Highlands 2 has its gate to The Ruins 1 and no shut gate, and The Highlands 1's gate walks back to The Forest 3, beside its new far gate." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

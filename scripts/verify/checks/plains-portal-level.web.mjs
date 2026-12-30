#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-portal-level";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const STEP_TIMEOUT_MS = 4000;
const MAX_STEPS = 400;
const LEVEL_TWO_PERSON = 9;
const DEAD_ZONE_PX = 1.5;
const TRAVEL_TRIES = 5;
const ARRIVE_MS = 10_000;
const LIVES = 4;

mkdirSync(OUT, { recursive: true });
const email = person(LEVEL_TWO_PERSON).email;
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

const walkOntoPortal = async (page, to) => {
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
      if ((await page.getByTestId("plains-portal-timer").count()) > 0) return true;
      const me = await centreOf(page, "plains-minimap-me");
      const portal = await centreOf(page, `plains-minimap-portal-${to}`);
      if (!me || !portal) return false;
      const want = new Set();
      if (portal.x - me.x > DEAD_ZONE_PX) want.add("ArrowRight");
      if (me.x - portal.x > DEAD_ZONE_PX) want.add("ArrowLeft");
      if (portal.y - me.y > DEAD_ZONE_PX) want.add("ArrowDown");
      if (me.y - portal.y > DEAD_ZONE_PX) want.add("ArrowUp");
      await hold(want);
      if (want.size === 0) {
        await page.getByTestId("plains-portal-timer").waitFor({ timeout: STEP_TIMEOUT_MS });
        return true;
      }
      await page.waitForFunction(
        ([from, near]) => {
          if (document.querySelector('[data-testid="plains-portal-timer"]')) return true;
          const box = document.querySelector('[data-testid="plains-minimap-me"]')?.getBoundingClientRect();
          return !!box && Math.hypot(box.left + box.width / 2 - from.x, box.top + box.height / 2 - from.y) > near;
        },
        [me, DEAD_ZONE_PX / 2],
        { timeout: STEP_TIMEOUT_MS },
      );
    }
    return false;
  } finally {
    await hold(new Set());
  }
};

const onField = async (page, title) => (await page.getByTestId("plains-minimap").getByText(title, { exact: true }).count()) > 0;

// A monster's hit restarts the portal's count and can knock the fighter off it (on purpose, shared/plains.ts
// hurtWith), so a snail on The Plains 1's portal could leave the fighter standing beside it until the check timed
// out. Walk back on until the field changes.
const travelThrough = async (page, to, title) => {
  const arrived = (timeout) =>
    page
      .getByTestId("plains-minimap")
      .getByText(title, { exact: true })
      .waitFor({ timeout })
      .then(
        () => true,
        () => false
      );
  for (let tries = 0; tries < TRAVEL_TRIES; tries++) {
    if (await onField(page, title)) return true;
    // No way onto the portal: the field is changing under us (or the portal is gone), so the trip decides.
    if (!(await walkOntoPortal(page, to))) return await arrived(TIMEOUT_MS);
    await page.getByTestId("plains-portal-timer").waitFor({ state: "detached", timeout: TIMEOUT_MS });
    // The count ran out (the trip is on) or a hit knocked the fighter off: give the trip a while, then walk back on.
    if (await arrived(ARRIVE_MS)) return true;
  }
  return await onField(page, title);
};

const beaten = (page) => page.getByTestId("plains-defeated").getByRole("button", { name: "Back to the Garden" });
const tripToPlains2 = async (page) => {
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("world-me").waitFor({ state: "detached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.getByTestId("plains-minimap").getByText("The Plains 1", { exact: true }).waitFor();

  await expect(page, "walked onto The Plains 1's portal to The Plains 2", walkOntoPortal(page, "plains2"));
  const warning = (await page.getByTestId("plains-too-low").textContent()) ?? "";
  await expect(page, `the portal warns "Your level is too low for this area" (got "${warning}")`, warning === "Your level is too low for this area");
  await page.screenshot({ path: `${OUT}/plains-portal-level-warning.png` });

  const through = await travelThrough(page, "plains2", "The Plains 2");
  if (!through && (await beaten(page).isVisible())) throw new Error("beaten on the way");
  await expect(page, "stood on the portal until it took the fighter to The Plains 2", through);
};

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await expect(page, "The Plains 2 (Lv. 3) is locked on the World map for a Lv. 2 player", (await page.getByTestId("world-map-locked-plains2").count()) === 1);
  for (let life = 1; ; life++) {
    try {
      await tripToPlains2(page);
      break;
    } catch (error) {
      if (life === LIVES || !(await beaten(page).isVisible())) throw error;
      await beaten(page).click();
      await page.getByTestId("world-me").waitFor({ state: "attached" });
      await page.getByTestId("world-map-open").click();
      await page.getByTestId("world-map").waitFor();
    }
  }
  await page.getByTestId("plains-minimap").getByText("The Plains 2", { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.screenshot({ path: `${OUT}/plains-portal-level-plains2.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-portal-level-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains portal level: a Lv. 2 player can't teleport to The Plains 2 but walks there through The Plains 1's portal, with the red warning." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

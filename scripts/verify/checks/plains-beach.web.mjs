#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { BEACH_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-beach";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const STEP_TIMEOUT_MS = 8_000;
const MAX_STEPS = 80;
const DEAD_ZONE_PX = 2;
const SMALL_PHONE = { width: 667, height: 375 };
const ROOMY = { width: 900, height: 700 };

mkdirSync(OUT, { recursive: true });
const email = person(BEACH_PERSON).email;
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

const toGarden = async (page) => {
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
    await page.goto(`${BASE}/world`);
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }
};

const arriveIn = async (page, title) => {
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
};

const teleportFromGarden = async (page, map, title) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await page.getByTestId(`world-map-spot-${map}`).scrollIntoViewIfNeeded();
  await page.getByTestId(`world-map-spot-${map}`).click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("world-me").waitFor({ state: "detached" });
  await arriveIn(page, title);
};

const insideWindow = (page) =>
  page.evaluate(({ width, height }) => {
    const box = document.querySelector('[data-testid="world-map-window"]')?.getBoundingClientRect();
    return !!box && box.top >= 0 && box.left >= 0 && box.bottom <= height && box.right <= width;
  }, SMALL_PHONE);

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await toGarden(page);

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await expect(page, "the World map's window fits a 667x375 phone held sideways", insideWindow(page));
  await page.getByTestId("world-map-spot-beach2").scrollIntoViewIfNeeded();
  await expect(page, 'the World map shows "The Beach" region', page.getByTestId("world-map-board").getByText("The Beach", { exact: true }).isVisible());
  await expect(page, "The Beach 1 and 2 are open to a Lv. 15 player", (await page.getByTestId("world-map-locked-beach1").count()) + (await page.getByTestId("world-map-locked-beach2").count()) === 0);
  await expect(page, "The Beach 1 reads Lv. 13-14", page.getByTestId("world-map-spot-beach1").getByText("Lv. 13-14", { exact: true }).isVisible());
  await expect(page, "The Beach 2 reads Lv. 15-16", page.getByTestId("world-map-spot-beach2").getByText("Lv. 15-16", { exact: true }).isVisible());
  await page.screenshot({ path: `${OUT}/plains-beach-world-map-667.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await page.setViewportSize(ROOMY);
  await teleportFromGarden(page, "plains3", "The Plains 3");
  await page.getByTestId("plains-minimap-portal-forest1").waitFor({ state: "attached" });
  await expect(page, "The Plains 3 has no gate to The Beach 1", (await page.getByTestId("plains-minimap-portal-beach1").count()) === 0);
  await toGarden(page);
  await teleportFromGarden(page, "forest1", "The Forest 1");
  await page.getByTestId("plains-minimap-portal-beach1").waitFor({ state: "attached" });
  await page.screenshot({ path: `${OUT}/plains-beach-forest1-gate.png` });
  await expect(page, "walked onto The Forest 1's branch gate to The Beach 1", walkOntoPortal(page, "beach1"));
  await page.screenshot({ path: `${OUT}/plains-beach-branch-gate.png` });
  await arriveIn(page, "The Beach 1");
  await page.getByTestId("plains-minimap-portal-forest1").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap-portal-beach2").waitFor({ state: "attached" });
  await page.getByTestId("plains-monster").or(page.getByTestId("plains-monster-locked")).first().waitFor({ state: "attached" });
  await page.screenshot({ path: `${OUT}/plains-beach-1.png` });

  await page.getByTestId("plains-minimap").click();
  await page.getByTestId("world-map").waitFor();
  await page.getByTestId("world-map-spot-beach1").getByText("You are here", { exact: true }).waitFor();
  await page.screenshot({ path: `${OUT}/plains-beach-world-map-here.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await expect(page, "walked onto The Beach 1's near gate back to The Forest 1", walkOntoPortal(page, "forest1"));
  await arriveIn(page, "The Forest 1");
  await page.getByTestId("plains-minimap-portal-beach1").waitFor({ state: "attached" });
  const cameOut = await centreOf(page, "plains-minimap-me");
  const branch = await centreOf(page, "plains-minimap-portal-beach1");
  const nearGate = await centreOf(page, "plains-minimap-portal-plains3");
  const gap = (a, b) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity);
  await expect(page, "came back out in The Forest 1 beside its branch gate", gap(cameOut, branch) < gap(cameOut, nearGate));
  await page.screenshot({ path: `${OUT}/plains-beach-back-in-forest1.png` });

  await toGarden(page);
  await teleportFromGarden(page, "beach2", "The Beach 2");
  await page.getByTestId("plains-minimap-portal-beach1").waitFor({ state: "attached" });
  await page.getByTestId("plains-monster").or(page.getByTestId("plains-monster-locked")).first().waitFor({ state: "attached" });
  await page.screenshot({ path: `${OUT}/plains-beach-2.png` });
  // Back to the Garden, so The Beach 2 is empty again for world-map-counts, which expects nobody there (#828's shard ran it next).
  await toGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-beach-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains beach: the World map shows The Beach under the main road, The Forest 1's branch gate walks into The Beach 1 and its near gate back beside it, and the World map teleports a Lv. 15 player to The Beach 2." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

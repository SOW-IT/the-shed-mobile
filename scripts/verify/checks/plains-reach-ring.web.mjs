#!/usr/bin/env node
// The attack range ring (Daniel, 20 Dec 2026: "show a setting that is default on for the attack range of each class").
// A seeded fighter of each class goes into The Plains 1 with nothing changed: a ring is drawn at their feet, centred
// on them, as wide as their class's basic attack reaches (JOB_BASICS in shared/plainsJobs.ts), squashed like the
// ground. Then the Mage turns "Attack range" off in the menu's Settings: the ring goes, and stays gone after a reload.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { monsterInView } from "../../lib/plainsFighter.mjs";
import { traceWalker } from "../../lib/plainsWalkToGate.mjs";
import { plainsScale } from "../../lib/plainsZoom.mjs";
import { person, REACH_PEOPLE } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-reach-ring";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
// Each class's basic attack reach in units: JOB_BASICS' `reach` (src/world/plains/reachRing.test.ts pins the same four).
const REACH = { warrior: 2, archer: 5.5, mage: 4.5, rogue: 1.5 };
// The ground's squash, down over across (PICTURE_SCALE in shared/plainsLayout.ts).
const TILT = 768 / 21.6 / (1376 / 24);
// How far off a ring may be, in units: its 1.5-point edge, and the page's rounding.
const SLACK = 0.08;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const backToGarden = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
const inTheGarden = async (page) => {
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) await backToGarden(page);
};
const signIn = async (i) => {
  const context = await browser.newContext({ ...PINNED, viewport: WIDE, deviceScaleFactor: 2 });
  await context.addInitScript(traceWalker);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(i).email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await inTheGarden(page);
  return page;
};
const intoPlains = async (page) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
};
const settled = async (page) => {
  // The map change's veil fades in over the field: shoot once it has gone.
  await page.waitForFunction(() => {
    const veil = document.querySelector('[data-testid="world-veil"]');
    return !veil || Number(getComputedStyle(veil).opacity) === 0;
  });
};

/** Until the Settings panel has popped in: the switch has stopped moving and nothing over it is still fading. */
const panelStill = async (page) => {
  await page.getByTestId("plains-setting-reach").click({ trial: true });
  await page.waitForFunction(() => {
    let seen = 1;
    for (let node = document.querySelector('[data-testid="plains-setting-reach"]'); node; node = node.parentElement) seen *= Number(getComputedStyle(node).opacity);
    return seen > 0.99;
  });
};

/** The ring as drawn, in units of this page's zoom: half its width, its squash, and how far its middle is from your feet. */
const ringOf = async (page) => {
  const stage = await page.getByTestId("plains").boundingBox();
  const k = plainsScale(stage.width, stage.height);
  return page.evaluate((k) => {
    const ring = document.querySelector('[data-testid="plains-reach-ring"]')?.getBoundingClientRect();
    const me = document.querySelector('[data-testid="plains-me"]')?.getBoundingClientRect();
    if (!ring || !me) return null;
    return { radius: ring.width / 2 / k, squash: ring.height / ring.width, off: Math.hypot(ring.left + ring.width / 2 - me.left, ring.top + ring.height / 2 - me.top) / k };
  }, k);
};

try {
  for (const [job, i] of Object.entries(REACH_PEOPLE)) {
    const page = await signIn(i);
    await intoPlains(page);
    await settled(page);
    const drawn = await page.getByTestId("plains-reach-ring").waitFor({ state: "attached", timeout: 10_000 }).then(() => true, () => false);
    await expect(page, `the ${job} has an attack range ring with nothing changed`, drawn);
    const ring = drawn ? await ringOf(page) : null;
    console.log(`${job}: ${ring ? `ring ${ring.radius.toFixed(2)} units (reach ${REACH[job]}), squash ${ring.squash.toFixed(3)}, ${ring.off.toFixed(2)} units off their feet` : "no ring"}`);
    await page.screenshot({ path: `${OUT}/plains-reach-ring-${job}.png` });
    if (ring) {
      await expect(page, `the ${job}'s ring is as wide as their reach (${ring.radius.toFixed(2)} units, wants ${REACH[job]})`, Math.abs(ring.radius - REACH[job]) < SLACK);
      await expect(page, `the ${job}'s ring lies on the ground (squash ${ring.squash.toFixed(3)}, wants ${TILT.toFixed(3)})`, Math.abs(ring.squash - TILT) < 0.02);
      await expect(page, `the ${job}'s ring is round their feet (${ring.off.toFixed(2)} units off)`, ring.off < SLACK);
    }

    if (job === "mage") {
      await page.getByTestId("plains-settings").click();
      const toggle = page.getByTestId("plains-setting-reach");
      await toggle.waitFor();
      await panelStill(page);
      await expect(page, "Settings has Attack range, on", toggle.getAttribute("aria-checked").then((on) => on === "true"));
      await page.screenshot({ path: `${OUT}/plains-reach-ring-setting-on.png` });
      await toggle.click();
      await expect(page, "tapping Attack range turns it off", page.waitForFunction(() => document.querySelector('[data-testid="plains-setting-reach"]')?.getAttribute("aria-checked") === "false").then(() => true, () => false));
      await panelStill(page);
      await page.screenshot({ path: `${OUT}/plains-reach-ring-setting-off.png` });
      await page.getByTestId("plains-settings-close").click();
      await page.getByTestId("plains-settings-card").waitFor({ state: "detached" });
      await expect(page, "with it off, no ring is drawn", page.getByTestId("plains-reach-ring").waitFor({ state: "detached", timeout: 5000 }).then(() => true, () => false));
      await page.screenshot({ path: `${OUT}/plains-reach-ring-off.png` });
      // Saved on this device: a reload brings the field back without it.
      await page.reload();
      await page.getByTestId("plains-me").waitFor({ state: "attached" });
      await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
      await settled(page);
      // The field is up, monsters and all, before it looks: a ring would be drawn by now.
      await expect(page, "a monster comes into view after the reload", monsterInView(page, "plains1"));
      await expect(page, "after a reload it is still off", (await page.getByTestId("plains-reach-ring").count()) === 0);
    }
    await backToGarden(page);
    await page.context().close();
  }
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-reach-ring-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains attack range: each class's ring is its reach, round its feet, and the setting turns it off for good." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

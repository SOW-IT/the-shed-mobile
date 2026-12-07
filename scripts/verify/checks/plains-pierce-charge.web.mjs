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
const OUT = arg("out") ?? "check-plains-pierce-charge";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PIERCE_PERSON = 42;
const RING = "plains-skill-q";
const BRIEF_MS = 380;
const FULL_MS = 700;
const FULL_REACH = 4;
const FLOOR_REACH = 1.6;

mkdirSync(OUT, { recursive: true });
const email = person(PIERCE_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const traceFrames = () => {
  window.pierceSeen = { last: null, trails: [] };
  window.plainsTrace = (frame) => {
    const seen = window.pierceSeen;
    seen.last = { now: frame.now, x: frame.me.x, z: frame.me.z, charging: frame.skills.charging };
    for (const effect of frame.effects) {
      if (effect.kind !== "trail" || effect.skill !== "pierce" || seen.trails.some((t) => t.at === effect.at)) continue;
      seen.trails.push({ at: effect.at, from: effect.from, to: effect.to, length: Math.hypot(effect.to.x - effect.from.x, effect.to.z - effect.from.z) });
    }
  };
};

const pierceFor = async (page, holdMs, label) => {
  await page.waitForFunction((ring) => document.querySelector(`[data-testid="${ring}"]`)?.getAttribute("aria-label") === "Pierce, ready", RING, { timeout: 30_000 });
  const before = await page.evaluate(() => window.pierceSeen.trails.length);
  await page.keyboard.down("q");
  await page.waitForFunction((ms) => {
    const last = window.pierceSeen.last;
    return last !== null && last.charging !== null && last.now - last.charging >= ms;
  }, holdMs);
  await page.screenshot({ path: `${OUT}/plains-pierce-${label}-charge.png` });
  await page.keyboard.up("q");
  await page.waitForFunction((count) => window.pierceSeen.trails.length > count, before);
  const trail = await page.evaluate(() => window.pierceSeen.trails.at(-1));
  await page.waitForFunction(
    (lunge) => {
      const last = window.pierceSeen.last;
      return last !== null && last.now - lunge.at >= 1200;
    },
    trail
  );
  await page.screenshot({ path: `${OUT}/plains-pierce-${label}-after.png` });
  const settled = await page.evaluate(() => window.pierceSeen.last);
  const drift = Math.hypot(settled.x - trail.to.x, settled.z - trail.to.z);
  console.log(`${label}: held ${holdMs} ms, lunged ${trail.length.toFixed(2)} units, ${drift.toFixed(2)} from the lunge's end once the room had answered`);
  return { ...trail, drift };
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) === 0) {
    await page.getByTestId("world-map-open").click();
    await page.getByTestId("world-map-spot-plains1").click();
    await page.getByTestId("teleport-yes").click();
    await page.getByTestId("plains-me").waitFor({ state: "attached" });
  }
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.getByTestId(RING).waitFor({ state: "attached" });
  const ring = await page.getByTestId(RING).getAttribute("aria-label");
  if (!ring?.startsWith("Pierce")) {
    await page.getByTestId("plains-skills").click();
    await page.getByTestId("plains-skill-learn-pierce").click();
    await page.getByTestId("plains-skill-confirm-yes").click();
    await page.getByTestId("plains-skill-level-pierce").filter({ hasText: "Lv. 1" }).waitFor();
    await page.getByTestId("plains-skills-close").click();
    await page.getByTestId("plains-skills-card").waitFor({ state: "detached" });
  }
  await page.waitForFunction(() => window.pierceSeen.last !== null);

  const brief = await pierceFor(page, BRIEF_MS, "brief");
  const full = await pierceFor(page, FULL_MS, "full");
  await expect(page, `a brief hold lunges a part of the way (${brief.length.toFixed(2)} units, floor ${FLOOR_REACH})`, brief.length >= FLOOR_REACH - 0.6 && brief.length < FULL_REACH * 0.8);
  await expect(page, `a full hold lunges further than a brief one (${full.length.toFixed(2)} against ${brief.length.toFixed(2)})`, full.length > brief.length + 0.5 && full.length <= FULL_REACH + 0.01);
  await expect(page, `the room agrees with the brief lunge (${brief.drift.toFixed(2)} units off)`, brief.drift < 0.3);
  await expect(page, `the room agrees with the full lunge (${full.drift.toFixed(2)} units off)`, full.drift < 0.3);
} catch (error) {
  failures.push(failureLine(error));
  for (const context of browser.contexts()) for (const page of context.pages()) console.log(`last frame: ${JSON.stringify(await page.evaluate(() => ({ last: window.pierceSeen?.last ?? null, trails: window.pierceSeen?.trails ?? [], focus: document.activeElement?.tagName ?? null })).catch(() => null))}`);
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-pierce-charge-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Pierce charge: a brief hold lunges part of the way, a full hold the whole 4 units, and the room ends both where the phone did." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

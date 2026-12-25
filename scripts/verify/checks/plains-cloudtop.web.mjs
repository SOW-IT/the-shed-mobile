#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysFor, upIsMinusZ } from "../../lib/plainsBossCheck.mjs";
import { traceWalker, walkToGate } from "../../lib/plainsWalkToGate.mjs";
import { CLOUDTOP_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-cloudtop";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WALK_MS = 45_000;
const STEP_MS = 150;
const NEAR = 0.45;
const ROOMY = { width: 900, height: 700 };
const PORTRAIT = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };
const KINDS = ["cloud-lamb", "sky-ray", "thunderhead"];
const MINI = "big-cloud-lamb";

mkdirSync(OUT, { recursive: true });
const email = person(CLOUDTOP_PERSON).email;
console.log(`signed in as ${email}`);

const traceFrames = () => {
  window.seen = { me: null, now: 0, kinds: [], ground: null };
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.ground = ground;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, dead: frame.me.dead };
    for (const m of frame.monsters) if (!seen.kinds.includes(m.kind)) seen.kinds.push(m.kind);
  };
};

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};
const seen = (page) => page.evaluate(() => window.seen);
const inRoom = async (page, title) => {
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
};
const walkTo = async (page, to, minusZ) => {
  const until = Date.now() + WALK_MS;
  while (Date.now() < until) {
    const { me, now } = await seen(page);
    if (!me || me.dead) return false;
    const dx = to.x - me.x;
    const dz = to.z - me.z;
    if (Math.hypot(dx, dz) <= NEAR) return true;
    const keys = keysFor(dx, dz, NEAR / 2, minusZ);
    for (const key of keys) await page.keyboard.down(key);
    await page.waitForFunction((at) => window.seen.now >= at, now + STEP_MS);
    for (const key of keys) await page.keyboard.up(key);
  }
  return false;
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: ROOMY, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  await context.addInitScript(traceWalker);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await inRoom(page, "The Cloudtop");
  await page.waitForFunction(() => window.seen.ground && window.seen.me !== null);
  const minusZ = await upIsMinusZ(page);
  await page.waitForFunction((kinds) => kinds.every((kind) => window.seen.kinds.includes(kind)), KINDS).catch(() => {});
  const { kinds, me: arrived } = await seen(page);
  await expect(page, `lambs, rays and thunderheads live on The Cloudtop, and its mini boss, nothing else (${kinds.join(", ")})`, KINDS.every((kind) => kinds.includes(kind)) && kinds.every((kind) => [...KINDS, MINI].includes(kind)));
  await page.screenshot({ path: `${OUT}/plains-cloudtop.png` });

  await expect(page, "walked to the middle of the cloud", walkTo(page, { x: 0, z: -1 }, minusZ));
  for (const [name, size] of [["portrait", PORTRAIT], ["landscape", LANDSCAPE], ["roomy", ROOMY]]) {
    await page.setViewportSize(size);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.screenshot({ path: `${OUT}/plains-cloudtop-${name}.png` });
  }

  await expect(page, "walked back to where it came in", walkTo(page, arrived, minusZ));
  await walkToGate(page, "cloudtop", "mountains1", "plains-portal-cloudtop");
  await inRoom(page, "The Mountains 1");
  await page.waitForFunction(() => window.seen.ground?.art && !document.querySelector('[data-testid="plains-portal-mountains1"]'));
  const settled = (await seen(page)).now + 2500;
  await page.waitForFunction((at) => window.seen.now >= at, settled);
  await page.screenshot({ path: `${OUT}/plains-cloudtop-foot.png` });
  await walkToGate(page, "mountains1", "cloudtop", "plains-portal-mountains1");
  await inRoom(page, "The Cloudtop");
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-cloudtop-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains cloudtop: lambs, rays and thunderheads live on the cloud, and its gate goes down to The Mountains 1 and back up." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

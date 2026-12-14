#!/usr/bin/env node
// The Outpost's bonfire heals like the Garden's fountain (Daniel, 11 Dec 2026: "make the bonfire like the fountain in
// the garden and going near it allows you to be healed"; shared/plainsBonfire.test.ts has the rules). A seeded Lv. 30
// Warrior with 250 of their 425 HP teleports into The Outpost and walks to the bonfire with the arrow keys:
//  - away from it, its ring is faint and nothing heals;
//  - in its reach, the ring brightens, the fountain's HP pill shows over it and its aura on the Warrior, and the room
//    heals them: their HP rises by the fountain's 12% (51) a tick, with a "+51" over them.
// They leave full, so each run signs in as the next of BONFIRE_PEOPLE.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { BONFIRE_PEOPLE, person } from "../../lib/sweepSeedData.mjs";
import { panInto } from "../../lib/plainsBossCheck.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-bonfire";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PHONE = { width: 390, height: 844 };
// BONFIRE in shared/plainsFountain.ts, and how near its middle to stop: well inside its 1.6 reach. It moved with The
// Outpost's own shape (docs/plains/plans/map-layouts.md); a stale spot here heals nobody, so the check fails.
const BONFIRE = { x: 3, z: 1.6 };
const NEAR = 0.6;
// A tick is FOUNTAIN_EVERY_MS (10 s) from arriving: two ticks, and room for a slow runner.
const TWO_TICKS_MS = 35_000;
const PER_TICK = 51;

mkdirSync(OUT, { recursive: true });
const RUNS = `${OUT}/.plains-bonfire-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= BONFIRE_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: the seed has ${BONFIRE_PEOPLE.length} hurt fighters for the bonfire, one a run, and they're all full now. Seed again for more runs.`);
  process.exit(1);
}
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

// Keeps what each frame drew: where the Warrior stands, their HP, and the heal numbers over them.
const traceFrames = () => {
  window.seen = { me: null, heals: [], now: 0 };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp };
    seen.now = frame.now;
    for (const effect of frame.effects) if (effect.kind === "heal" && effect.fighter === frame.me.id && !seen.heals.some((heal) => heal.id === effect.id)) seen.heals.push({ id: effect.id, amount: effect.amount, rest: effect.rest === true });
  };
};

const backToGarden = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
/** Steps with `key` held for 120 ms on the room's clock. */
const stepWith = async (page, key) => {
  await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + 120);
  await page.keyboard.up(key);
};
/** Walks with the arrow keys until the Warrior stands within NEAR of the bonfire's middle. */
const walkToBonfire = async (page) => {
  const before = await page.evaluate(() => window.seen.me.z);
  await stepWith(page, "ArrowUp");
  await page.waitForFunction((z) => Math.abs(window.seen.me.z - z) > 0.05, before, { timeout: 5000 });
  const upIsMinusZ = (await page.evaluate(() => window.seen.me.z)) < before;
  for (let tries = 0; tries < 200; tries++) {
    const me = await page.evaluate(() => window.seen.me);
    const dx = BONFIRE.x - me.x;
    const dz = BONFIRE.z - me.z;
    if (Math.hypot(dx, dz) <= NEAR) return true;
    if (Math.abs(dz) > Math.abs(dx)) await stepWith(page, (dz < 0) === upIsMinusZ ? "ArrowUp" : "ArrowDown");
    else await stepWith(page, dx > 0 ? "ArrowRight" : "ArrowLeft");
  }
  return false;
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: PHONE, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(BONFIRE_PEOPLE[run]).email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) await backToGarden(page);

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await panInto(page, "world-map-spot-outpost");
  await page.getByTestId("world-map-spot-outpost").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);

  await page.getByTestId("plains-rest-ring").waitFor({ state: "attached" });
  await expect(page, "away from the bonfire, nothing heals", (await page.getByTestId("plains-rest").count()) === 0);
  const hpAway = await page.evaluate(() => window.seen.me.hp);
  await expect(page, `the seeded Warrior starts short of full (${hpAway} HP)`, hpAway < 425);
  await page.screenshot({ path: `${OUT}/plains-bonfire-1-away.png` });

  await expect(page, "the arrow keys walk the Warrior into the bonfire's reach", walkToBonfire(page));
  await page.getByTestId("plains-rest-ring-on").waitFor({ state: "attached" });
  await page.getByTestId("plains-rest").waitFor({ state: "attached" });
  await expect(page, "the fountain's HP pill shows over the bonfire", page.getByTestId("fountain-hp").count().then((n) => n === 1));
  const pill = await page.getByTestId("fountain-hp").getAttribute("aria-label");
  await expect(page, `the pill says they rest at the bonfire (got "${pill}")`, /^Resting at the bonfire, \d+ of 425 HP$/.test(pill ?? ""));
  await expect(page, "the fountain's healing aura is on the Warrior", page.getByTestId("fountain-heal-aura").or(page.getByTestId("fountain-heal-aura-still")).count().then((n) => n === 1));
  const arrivedHp = await page.evaluate(() => window.seen.me.hp);
  await page.screenshot({ path: `${OUT}/plains-bonfire-2-resting.png` });

  const healedOnce = await page.waitForFunction((hp) => window.seen.me.hp > hp, arrivedHp, { timeout: TWO_TICKS_MS }).then(
    () => true,
    () => false
  );
  await expect(page, `standing at the bonfire, the Warrior's HP rises (from ${arrivedHp})`, healedOnce);
  await page.screenshot({ path: `${OUT}/plains-bonfire-3-healed.png` });
  const heals = await page.evaluate(() => window.seen.heals.filter((heal) => heal.rest));
  await expect(page, `each tick heals the fountain's 12% of 425 HP, ${PER_TICK} (shown: ${heals.map((heal) => `+${heal.amount}`).join(", ") || "none"})`, heals.length > 0 && heals.every((heal) => heal.amount > 0 && heal.amount <= PER_TICK));
  const afterHp = await page.evaluate(() => window.seen.me.hp);
  await expect(page, `the HP rose by a tick's ${PER_TICK} (${arrivedHp} to ${afterHp})`, afterHp - arrivedHp >= PER_TICK || afterHp === 425);
  // Leave the map, so the next check's sign-in starts from the Garden.
  await backToGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-bonfire-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains bonfire: walking to The Outpost's bonfire brightens its ring, shows the fountain's pill and aura, and the room heals the Warrior by the fountain's amount." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

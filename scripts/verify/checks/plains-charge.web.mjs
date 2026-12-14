#!/usr/bin/env node
// The Warrior's Charge (Daniel, 11 Dec 2026: "make it so the warrior becomes invincible and the enemies are stunned
// and the charge itself is longer, so bad i always get recoil"; shared/plainsCharge.test.ts has the rules). A seeded
// Lv. 30 Warrior with Charge at rank 10, in The Ruins 2 (its skeletons and mummies live through a charge, so the stun
// shows), lines up on a monster further off than the old charge reached and charges it:
//  - the rush runs on past the old charge's 1.2 units, as far as it could ever go;
//  - stars circle the head of the monster it hits;
//  - no damage number comes up over the Warrior while the rush lasts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { CHARGE_PEOPLE, person } from "../../lib/sweepSeedData.mjs";
import { panInto } from "../../lib/plainsBossCheck.mjs";
import { plainsGround, upIsMinusZ } from "../../lib/plainsWalkToGate.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-charge";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
// Charge hits the first monster straight ahead within its 2.5 units (pierceTarget in shared/plains.ts) and stops
// PIERCE_STOP (0.55) short of it. From 2.1 units off the Warrior runs about 1.55, past the old charge's 1.2, which it
// could never go beyond. The monsters chase, so the one lined up comes closer before the press reaches the room: from
// 1.9 units off, #895's CI ran 1.26 and 1.29.
const CHARGE_AHEAD = { min: 2.1, max: 2.45 };
const CHARGE_SIDE = 0.35;
const OLD_REACH = 1.2;
// Charge's rush (moveMs in shared/plainsJobs.ts) and the grace after it: nothing hurts the Warrior meanwhile.
const RUSH_MS = 500;
// A hurt the phone shows was sent by the room a little earlier: only numbers shown well inside the rush count, so
// one from just before the press, or just after the grace, isn't taken for one in it.
const SHOWN_FROM_MS = 150;
// A monster in its first second (SPAWN_MS in shared/plains.ts) can't be targeted: a charge passes over it.
const SPAWN_MS = 1000;

mkdirSync(OUT, { recursive: true });
const RUNS = `${OUT}/.plains-charge-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= CHARGE_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: the seed has ${CHARGE_PEOPLE.length} Charge fighters, one a run, and each has been hurt now. Seed again and delete ${RUNS} for more runs (verify starts each run with an empty ${OUT}).`);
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

// Keeps what each frame drew: where the Warrior and the monsters stand, each rush trail and each damage number over the
// Warrior, by the phone's clock.
const traceFrames = () => {
  window.seen = { me: null, monsters: [], trails: [], hurts: [], now: 0 };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.me = { x: frame.me.x, z: frame.me.z, heading: frame.me.heading };
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, x: m.x, z: m.z, bornAt: m.bornAt }));
    seen.now = frame.now;
    for (const effect of frame.effects) {
      if (effect.kind === "trail" && effect.skill === "rush" && !seen.trails.some((trail) => trail.id === effect.id)) seen.trails.push({ id: effect.id, from: effect.from, to: effect.to });
      if (effect.kind === "damage" && effect.mine && !seen.hurts.some((hurt) => hurt.id === effect.id)) seen.hurts.push({ id: effect.id, at: effect.at, text: effect.text });
    }
  };
};

const signIn = async () => {
  const context = await browser.newContext({ ...PINNED, viewport: WIDE, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(CHARGE_PEOPLE[run]).email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) await backToGarden(page);
  return page;
};
const intoRuins2 = async (page) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await panInto(page, "world-map-spot-ruins2");
  await page.getByTestId("world-map-spot-ruins2").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
};
const backToGarden = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
/** The key of the ring that holds Charge, once it is ready. */
const chargeKey = (page) =>
  page.waitForFunction(() => {
    const ring = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => el.getAttribute("aria-label") === "Charge, ready");
    return ring ? ring.getAttribute("data-testid").replace("plains-skill-", "") : null;
  }, undefined, { timeout: 30_000 }).then((handle) => handle.jsonValue());
/** Steps with `keys` held for 150 ms on the room's clock. */
const stepWith = async (page, keys) => {
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + 150);
  for (const key of keys) await page.keyboard.up(key);
};
/**
 * Walks with the arrow keys until a monster Charge can hit (one past its first second) is straight east or west of the
 * Warrior, between CHARGE_AHEAD's distances, and the Warrior faces it. Returns which way, or null.
 */
const lineUp = async (page, map) => {
  const { PLAINS, clearWay, wayRound } = await plainsGround();
  // Which way ArrowUp walks on this camera (scripts/lib/plainsWalkToGate.mjs): a step down tells when a wall stops one up.
  const minusZ = await upIsMinusZ(page, () => window.seen.me.z);
  for (let tries = 0; tries < 120; tries++) {
    const seen = await page.evaluate((spawnMs) => {
      const me = window.seen.me;
      const near = window.seen.monsters.filter((m) => window.seen.now - m.bornAt >= spawnMs).map((m) => ({ x: m.x, z: m.z, dx: m.x - me.x, dz: m.z - me.z })).sort((a, b) => Math.hypot(a.dx, a.dz) - Math.hypot(b.dx, b.dz));
      return { me: { x: me.x, z: me.z }, near, heading: me.heading };
    }, SPAWN_MS);
    // The nearest with no wall between: one across The Ruins 2's crossed wall can't be lined up on or charged
    // (#947's CI: three tries lined up on none).
    const m = seen.near.find((monster) => clearWay(PLAINS[map].layout, seen.me, monster)) ?? null;
    if (!m) {
      // None in sight past the walls: walk round toward the nearest by the room's route finder, or east if none is up.
      const to = seen.near[0] ? wayRound(PLAINS[map].layout, seen.me, seen.near[0]) : null;
      const keys = to ? [...(Math.abs(to.x - seen.me.x) > 0.3 ? [to.x > seen.me.x ? "ArrowRight" : "ArrowLeft"] : []), ...(Math.abs(to.z - seen.me.z) > 0.3 ? [(to.z < seen.me.z) === minusZ ? "ArrowUp" : "ArrowDown"] : [])] : [];
      await stepWith(page, keys.length > 0 ? keys : ["ArrowRight"]);
      continue;
    }
    const toward = m.dx > 0 ? "ArrowRight" : "ArrowLeft";
    const away = m.dx > 0 ? "ArrowLeft" : "ArrowRight";
    const ahead = Math.abs(m.dx);
    if (Math.abs(m.dz) > CHARGE_SIDE) await stepWith(page, [(m.dz < 0) === minusZ ? "ArrowUp" : "ArrowDown"]);
    else if (ahead > CHARGE_AHEAD.max) await stepWith(page, [toward]);
    else if (ahead < CHARGE_AHEAD.min) await stepWith(page, [away]);
    else {
      // In place: east is heading π/2, west −π/2. Turn with a tap toward it if the Warrior faces elsewhere.
      const want = m.dx > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (Math.abs(Math.atan2(Math.sin(seen.heading - want), Math.cos(seen.heading - want))) < 0.2) return toward;
      await page.keyboard.down(toward);
      await page.waitForFunction((want) => Math.abs(Math.atan2(Math.sin(window.seen.me.heading - want), Math.cos(window.seen.me.heading - want))) < 0.2, want, { timeout: 3000 }).catch(() => {});
      await page.keyboard.up(toward);
    }
  }
  return null;
};

try {
  const page = await signIn();
  await intoRuins2(page);
  // The monster can step out of the way, or walk in too near for a long rush, between lining up and the press reaching
  // the room: up to three tries, each from a ready ring. A charge that could not pass the old reach fails all three.
  // Nothing goes between lining up and the press: a screenshot there gave a skeleton time to walk 0.4 nearer, and the
  // rush ran 1.14 (#931's CI).
  let stunned = false;
  let ran = 0;
  let pressedAt = 0;
  let trailsBefore = 0;
  for (let tries = 0; tries < 3 && !(stunned && ran > OLD_REACH); tries++) {
    const key = await chargeKey(page);
    if ((await lineUp(page, "ruins2")) === null) continue;
    trailsBefore = await page.evaluate(() => window.seen.trails.length);
    pressedAt = await page.evaluate(() => window.seen.now);
    await page.keyboard.press(key);
    stunned = await page.waitForFunction(() => document.querySelector('[data-testid="plains-dazed"]') !== null, undefined, { timeout: 2000 }).then(() => true, () => false);
    const trail = await page.waitForFunction((before) => window.seen.trails[before] ?? null, trailsBefore, { timeout: 5000 }).then((handle) => handle.jsonValue(), () => null);
    ran = trail ? Math.hypot(trail.to.x - trail.from.x, trail.to.z - trail.from.z) : 0;
    console.log(`try ${tries + 1}: ${stunned ? "stunned a monster" : "stunned nothing"}, ran ${ran.toFixed(2)}`);
  }
  await page.screenshot({ path: `${OUT}/plains-charge-1-stunned.png` });
  await expect(page, "the monster Charge hits is stunned: stars circle its head", stunned);
  await expect(page, `Charge runs past the old charge's ${OLD_REACH} units (ran ${ran.toFixed(2)})`, ran > OLD_REACH);
  // Wait out the rush on the phone's clock, then read the numbers shown over the Warrior meanwhile.
  await page.waitForFunction((at) => window.seen.now >= at, pressedAt + RUSH_MS + 200);
  const hurtInRush = await page.evaluate(({ from, until }) => window.seen.hurts.filter((hurt) => hurt.at >= from && hurt.at < until), { from: pressedAt + SHOWN_FROM_MS, until: pressedAt + RUSH_MS });
  await expect(page, `nothing hurts the Warrior while Charge rushes (shown: ${hurtInRush.map((hurt) => hurt.text).join(", ") || "none"})`, hurtInRush.length === 0);
  await page.screenshot({ path: `${OUT}/plains-charge-2-after.png` });
  // Leave the map, so the next check's sign-in starts from the Garden.
  await backToGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-charge-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Charge: a rush past the old reach, a stunned monster, and no hurt on the way." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

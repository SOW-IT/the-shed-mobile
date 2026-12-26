#!/usr/bin/env node
// The Warrior's Charge (Daniel, 11 Dec 2026: "make it so the warrior becomes invincible and the enemies are stunned
// and the charge itself is longer, so bad i always get recoil"; shared/plainsCharge.test.ts has the rules). A seeded
// Lv. 30 Warrior with Charge at rank 5, in The Ruins 2 (its skeletons and mummies live through a charge, so the stun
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
import { drinkIfHurt, failIfDown } from "../../lib/plainsFighter.mjs";
import { lineUp } from "../../lib/plainsLineUp.mjs";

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
const DRINK_BELOW = 300;
const READY_WAIT_MS = 30_000;
const READY_LOOK_MS = 500;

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
    seen.me = { x: frame.me.x, z: frame.me.z, heading: frame.me.heading, hp: frame.me.hp, dead: frame.me.dead };
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, x: m.x, z: m.z, bornAt: m.bornAt, inMove: m.move !== undefined && m.move !== null }));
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
const chargeKey = async (page) => {
  for (const until = Date.now() + READY_WAIT_MS; Date.now() < until; ) {
    await failIfDown(page);
    await drinkIfHurt(page, DRINK_BELOW);
    const key = await page.waitForFunction(() => {
      const ring = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => el.getAttribute("aria-label") === "Charge, ready");
      return ring ? ring.getAttribute("data-testid").replace("plains-skill-", "") : null;
    }, undefined, { timeout: READY_LOOK_MS }).then((handle) => handle.jsonValue(), () => null);
    if (key !== null) return key;
  }
  throw new Error(`Charge wasn't ready within ${READY_WAIT_MS / 1000} s`);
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
    if ((await lineUp(page, "ruins2", { side: CHARGE_SIDE, ahead: CHARGE_AHEAD, spawnMs: SPAWN_MS, still: true, drinkBelow: DRINK_BELOW })) === null) continue;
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

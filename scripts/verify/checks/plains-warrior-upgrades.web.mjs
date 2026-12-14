#!/usr/bin/env node
// The Warrior's six upgrades, cast in The Plains 1 (docs/plains/DESIGN.md
// "Plan: upgrades"; shared/plainsWarriorUpgrades.test.ts has the rules). Two
// seeded Warriors, each at rank 3 of what they took:
//  - Fortress: the heavier guard is drawn on the Warrior.
//  - Crushing Blow: holding shows the blow's reach, letting go brings it down.
//  - Stunning Charge: in The Ruins 2, whose skeletons and mummies live through the charge, the Warrior lines up on one,
//    rushes into it, and stars circle its head.
//  - War Cry: the shout rolls out as far as its reach, and the guard is drawn on the Warrior.
//  - Whirlwind: holding shows the circle, letting go sweeps all the way round.
//  - Trample: the Warrior rushes on, as far as its reach, leaving a rush trail.
// The Skills window shows each Warrior's three pairs: one taken, one not chosen.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, UPGRADE_CRUSHER, UPGRADE_WHIRLER } from "../../lib/sweepSeedData.mjs";
import { panInto } from "../../lib/plainsBossCheck.mjs";
import { plainsGround, upIsMinusZ } from "../../lib/plainsWalkToGate.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-warrior-upgrades";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
// Rank 3 (JOB_SKILL_TABLE in shared/plainsJobs.ts): Crushing Blow's reach, Whirlwind's circle at the longest hold,
// War Cry's reach and Trample's run.
const CRUSH_UNITS = 2.8;
const WHIRL_UNITS = 3.13;
const CRY_UNITS = 3.22;
const TRAMPLE_UNITS = 4.22;
// Cleave's upgrades grow to their full size in 1.2 s of holding.
const FULL_HOLD_MS = 1200;
// Charge's rush hits the first monster straight ahead (pierceTarget in shared/plains.ts): at rank 3 up to 1.2 units
// on and PIERCE_STOP (0.55) past that, and no more than PIERCE_WIDTH (0.6) to the side.
const CHARGE_AHEAD = { min: 0.7, max: 1.6 };
const CHARGE_SIDE = 0.35;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

// Keeps what each frame drew: where the Warrior and the monsters stand, every zone and trail by its id, and which test
// ids were ever in the page (a swing is gone again in under a second).
const traceFrames = () => {
  window.seen = { me: null, monsters: [], zones: [], trails: [], ids: {}, charging: null, now: 0 };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z, heading: frame.me.heading };
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, x: m.x, z: m.z, bornAt: m.bornAt }));
    seen.now = frame.now;
    seen.charging = frame.skills.charging;
    for (const effect of frame.effects) {
      if (effect.kind === "zone" && !seen.zones.some((zone) => zone.id === effect.id)) seen.zones.push({ id: effect.id, skill: effect.skill, x: effect.x, z: effect.z, size: effect.size });
      if (effect.kind === "trail" && !seen.trails.some((trail) => trail.id === effect.id)) seen.trails.push({ id: effect.id, skill: effect.skill });
    }
    for (const id of ["plains-zone-crushingblow", "plains-zone-whirlwind", "plains-zone-warcry", "plains-fortress", "plains-iron-wall", "plains-dazed", "plains-cleave-area", "plains-whirlwind-area"]) if (document.querySelector(`[data-testid="${id}"]`)) seen.ids[id] = true;
  };
};

const signIn = async (who) => {
  const context = await browser.newContext({ ...PINNED, viewport: WIDE, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(who).email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }
  return page;
};
const labelOf = (page, skill) => page.getByTestId(`plains-skill-row-${skill}`).getAttribute("aria-label");
/** The Skills window: `taken` are at rank 3, `closed` weren't chosen. */
const readTree = async (page, who, taken, closed) => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skill-board").waitFor();
  for (const skill of taken) await expect(page, `${who}'s ${skill} is at rank 3 (got "${await labelOf(page, skill)}")`, /rank 3 of 10/.test((await labelOf(page, skill)) ?? ""));
  for (const skill of closed) await expect(page, `${who}'s ${skill} is marked not chosen (got "${await labelOf(page, skill)}")`, /not chosen/.test((await labelOf(page, skill)) ?? ""));
  await page.getByTestId(`plains-skill-row-${taken[0]}`).click();
  await page.getByTestId("plains-skill-detail").waitFor();
};
const intoPlains = async (page, map = "plains1") => {
  await page.getByTestId("plains-skills-close").click();
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await panInto(page, `world-map-spot-${map}`);
  await page.getByTestId(`world-map-spot-${map}`).click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
};
/** Walks east, away from the map's west edge where the Garden's portal lets you in, far enough that a rush stays well clear of its pad, and stops facing east. */
const walkEast = async (page) => {
  const from = await page.evaluate(() => window.seen.me.x);
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction((from) => window.seen.me.x - from > 7, from, { timeout: 12_000 });
  await page.keyboard.up("ArrowRight");
  // Standing still: two frames in the same place.
  await page.waitForFunction(() => {
    const was = window.stoodAt;
    window.stoodAt = { ...window.seen.me };
    return was !== undefined && was.x === window.seen.me.x && was.z === window.seen.me.z;
  }, undefined, { polling: 100 });
};
const backToGarden = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
/** The key of the ring that holds `name`, once it is ready. */
const ringKey = (page, name) =>
  page.waitForFunction((label) => {
    const ring = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => el.getAttribute("aria-label") === label);
    return ring ? ring.getAttribute("data-testid").replace("plains-skill-", "") : null;
  }, `${name}, ready`, { timeout: 30_000 }).then((handle) => handle.jsonValue());
const zoneOf = (page, skill) => page.waitForFunction((skill) => window.seen.zones.find((zone) => zone.skill === skill) ?? null, skill, { timeout: 10_000 }).then((zone) => zone.jsonValue(), () => null);
const drew = (page, id) => page.waitForFunction((id) => window.seen.ids[id] === true, id, { timeout: 10_000 }).then(() => true, () => false);
/** Waits `ms` on the room's clock from now. */
const landed = async (page, ms) => page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + ms);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Holds `key` for `ms` on the room's clock, takes a screenshot of the aim, and lets go. */
const holdAndLetGo = async (page, key, ms, shot) => {
  await page.keyboard.down(key);
  await page.waitForFunction((ms) => window.seen.charging !== null && window.seen.now - window.seen.charging >= ms, ms);
  await page.screenshot({ path: shot });
  await page.keyboard.up(key);
};
/** Presses `key` and waits for the Warrior to have moved at least `far` from where they stood, within `ms`. */
const movesOn = async (page, key, far, ms = 3000) => {
  const from = await page.evaluate(() => ({ ...window.seen.me }));
  await page.keyboard.press(key);
  const to = await page.waitForFunction(({ from, far }) => (Math.hypot(window.seen.me.x - from.x, window.seen.me.z - from.z) >= far ? { ...window.seen.me } : null), { from, far }, { timeout: ms }).then((me) => me.jsonValue(), () => null);
  return { from, to };
};
// A monster in its first second (SPAWN_MS in shared/plains.ts) can't be targeted: a charge passes over it.
const SPAWN_MS = 1000;
/** Steps with `keys` held for 150 ms on the room's clock. */
const stepWith = async (page, keys) => {
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + 150);
  for (const key of keys) await page.keyboard.up(key);
};
/**
 * Walks with the arrow keys until a monster a charge can hit (one past its first second) is straight east or west of
 * the Warrior, within the charge's reach, and the Warrior faces it. Returns which way, or null.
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
  // 1. Fortress, Crushing Blow and Stunning Charge.
  const crusher = await signIn(UPGRADE_CRUSHER);
  await readTree(crusher, "the Crushing Blow Warrior", ["crushingblow", "stunningcharge", "fortress"], ["whirlwind", "trample", "warcry"]);
  await crusher.screenshot({ path: `${OUT}/plains-warrior-upgrades-1-tree-crusher.png` });
  await intoPlains(crusher);
  await walkEast(crusher);

  await crusher.keyboard.press(await ringKey(crusher, "Fortress"));
  await expect(crusher, "Fortress draws its guard on the Warrior", drew(crusher, "plains-fortress"));
  await crusher.screenshot({ path: `${OUT}/plains-warrior-upgrades-2-fortress.png` });

  await holdAndLetGo(crusher, await ringKey(crusher, "Crushing Blow"), FULL_HOLD_MS, `${OUT}/plains-warrior-upgrades-3-crushing-blow-aim.png`);
  const blow = await zoneOf(crusher, "crushingblow");
  // The blow lands 250 ms after the release and is gone again in half a second: the screenshot is taken as it lands.
  await landed(crusher, 280);
  await crusher.screenshot({ path: `${OUT}/plains-warrior-upgrades-4-crushing-blow.png` });
  await expect(crusher, "Crushing Blow comes down", blow !== null);
  if (blow) await expect(crusher, `the blow reaches ${CRUSH_UNITS} units (got ${blow.size})`, Math.abs(blow.size - CRUSH_UNITS) < 0.05);
  await expect(crusher, "the blow is drawn", drew(crusher, "plains-zone-crushingblow"));

  await backToGarden(crusher);
  // A Lv. 30 Warrior's charge kills The Plains 1's snails, and since weapons grow 5% a level from Lv. 20 (#889) The
  // Forest 1's mushrooms too (264 to 294, 441 on a critical hit), before a stun could show. The Ruins 2's skeletons
  // (770 HP) and mummies (1,120) live through it, and none of them flies.
  await readTree(crusher, "the Crushing Blow Warrior", ["crushingblow"], []);
  await intoPlains(crusher, "ruins2");
  // The monster can step out of the way between lining up and the press reaching the room: up to three tries, each
  // from a ready ring.
  let stunned = false;
  for (let tries = 0; tries < 3 && !stunned; tries++) {
    const chargeKey = await ringKey(crusher, "Stunning Charge");
    if ((await lineUp(crusher, "ruins2")) === null) continue;
    await crusher.keyboard.press(chargeKey);
    stunned = await crusher.waitForFunction(() => document.querySelector('[data-testid="plains-dazed"]') !== null, undefined, { timeout: 2000 }).then(() => true, () => false);
  }
  await expect(crusher, "the monster Stunning Charge hits is stunned: stars circle its head", stunned);
  await crusher.screenshot({ path: `${OUT}/plains-warrior-upgrades-5-stunning-charge.png` });
  await expect(crusher, "Stunning Charge leaves a rush trail", crusher.evaluate(() => window.seen.trails.some((trail) => trail.skill === "rush")));
  await backToGarden(crusher);
  await crusher.context().close();

  // 2. War Cry, Whirlwind and Trample.
  const whirler = await signIn(UPGRADE_WHIRLER);
  await readTree(whirler, "the Whirlwind Warrior", ["whirlwind", "trample", "warcry"], ["crushingblow", "stunningcharge", "fortress"]);
  await whirler.screenshot({ path: `${OUT}/plains-warrior-upgrades-6-tree-whirler.png` });
  await intoPlains(whirler);
  await walkEast(whirler);

  await whirler.keyboard.press(await ringKey(whirler, "War Cry"));
  const cry = await zoneOf(whirler, "warcry");
  await expect(whirler, "War Cry shouts", cry !== null);
  if (cry) await expect(whirler, `the shout reaches ${CRY_UNITS} units (got ${cry.size})`, Math.abs(cry.size - CRY_UNITS) < 0.05);
  await expect(whirler, "the shout is drawn", drew(whirler, "plains-zone-warcry"));
  await expect(whirler, "the War Cry's guard is drawn on the Warrior", drew(whirler, "plains-iron-wall"));
  await whirler.screenshot({ path: `${OUT}/plains-warrior-upgrades-7-war-cry.png` });

  await holdAndLetGo(whirler, await ringKey(whirler, "Whirlwind"), FULL_HOLD_MS, `${OUT}/plains-warrior-upgrades-8-whirlwind-aim.png`);
  await expect(whirler, "holding Whirlwind shows its circle", drew(whirler, "plains-whirlwind-area"));
  const whirl = await zoneOf(whirler, "whirlwind");
  // Half way round its sweep, which takes 350 ms.
  await landed(whirler, 200);
  await whirler.screenshot({ path: `${OUT}/plains-warrior-upgrades-9-whirlwind.png` });
  await expect(whirler, "Whirlwind sweeps", whirl !== null);
  if (whirl) await expect(whirler, `the sweep is ${WHIRL_UNITS} units round (got ${whirl.size})`, Math.abs(whirl.size - WHIRL_UNITS) < 0.05);
  await expect(whirler, "the sweep is drawn", drew(whirler, "plains-zone-whirlwind"));

  const run = await movesOn(whirler, await ringKey(whirler, "Trample"), TRAMPLE_UNITS - 0.3);
  await whirler.screenshot({ path: `${OUT}/plains-warrior-upgrades-10-trample.png` });
  await expect(whirler, `Trample rushes the Warrior on about ${TRAMPLE_UNITS} units (${run.to ? gap(run.to, run.from).toFixed(2) : "no"} units)`, run.to !== null);
  await expect(whirler, "Trample leaves a rush trail", whirler.evaluate(() => window.seen.trails.some((trail) => trail.skill === "rush")));
  // Leave the map, so the next check's sign-in starts from the Garden.
  await backToGarden(whirler);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-warrior-upgrades-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Warrior upgrades: a Fortress guard, a Crushing Blow, a Stunning Charge's stars, a War Cry's shout, a Whirlwind sweep and a Trample run." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

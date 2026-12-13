#!/usr/bin/env node
// The Rogue's six upgrades, cast in The Plains 1 (docs/plains/DESIGN.md
// "Plan: upgrades"; shared/plainsRogueUpgrades.test.ts has the rules). Two
// seeded Rogues, each at rank 3 of what they took:
//  - Triple Stab: holding shows the lunge's aim, letting go lunges ahead.
//  - Shadow Step: the Rogue sidesteps and their dagger glows, primed.
//  - Blade Storm: the spin is drawn all round the Rogue.
//  - Backstab: next to a monster, the Rogue vanishes and appears behind it.
//  - Smoke Bomb: the Rogue sidesteps out of a cloud of smoke.
//  - Dagger Volley: the fan of daggers is drawn ahead, as long as its reach.
// The Skills window shows each Rogue's three pairs: one taken, one not chosen.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, UPGRADE_BACKSTABBER, UPGRADE_STABBER } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-rogue-upgrades";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
// Rank 3 (JOB_SKILL_TABLE in shared/plainsJobs.ts): Blade Storm's circle and Dagger Volley's reach.
const STORM_UNITS = 3.21;
const VOLLEY_UNITS = 4.72;
// Smoke Bomb's cloud radius (SMOKE_RADIUS in shared/plains.ts).
const SMOKE_UNITS = 1.6;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

// Keeps what each frame drew: where the Rogue and the monsters stand, every zone and trail by its id, and which test
// ids were ever in the page (a spin is gone again in under a second).
const traceFrames = () => {
  window.seen = { me: null, monsters: [], zones: [], trails: [], ids: {}, charging: null, now: 0 };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z };
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, x: m.x, z: m.z, bornAt: m.bornAt }));
    seen.now = frame.now;
    seen.charging = frame.skills.charging;
    for (const effect of frame.effects) {
      if (effect.kind === "zone" && !seen.zones.some((zone) => zone.id === effect.id)) seen.zones.push({ id: effect.id, skill: effect.skill, x: effect.x, z: effect.z, size: effect.size });
      if (effect.kind === "trail" && !seen.trails.some((trail) => trail.id === effect.id)) seen.trails.push({ id: effect.id, skill: effect.skill });
    }
    for (const id of ["plains-zone-bladestorm", "plains-zone-daggervolley", "plains-zone-smokebomb", "plains-primed-dagger"]) if (document.querySelector(`[data-testid="${id}"]`)) seen.ids[id] = true;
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
const intoPlains = async (page) => {
  await page.getByTestId("plains-skills-close").click();
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
};
/** Walks east, away from the map's west edge where the Garden's portal lets you in, far enough that a lunge or a sidestep stays well clear of its pad, and stops facing east. */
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
// Triple Stab stops PIERCE_STOP (0.55) short of the first monster in a lane PIERCE_WIDTH (0.6) wide (shared/plains.ts):
// one that near ahead leaves no room for the 1-unit lunge the check waits for. A snail standing at the Rogue's sword
// did so in #931's CI, at full HP.
const LANE_AHEAD = 2;
const LANE_SIDE = 0.9;
const LUNGE_TRIES = 3;
// Triple Stab's cooldown is at most about 5.6 s (SKILLS.triplestab in shared/plainsJobs.ts), plus a little.
const TRIPLE_STAB_COOLDOWN_MS = 6000;
/** Steps the Rogue up until no monster stands in the lane just east, and faces east again. Returns whether it cleared. */
const clearLane = async (page) => {
  for (let tries = 0; tries < 10; tries++) {
    const blocked = await page.evaluate(({ ahead, side }) => window.seen.monsters.some((m) => m.x - window.seen.me.x >= -0.2 && m.x - window.seen.me.x <= ahead && Math.abs(m.z - window.seen.me.z) <= side), { ahead: LANE_AHEAD, side: LANE_SIDE });
    if (!blocked) return true;
    for (const key of ["ArrowUp", "ArrowRight"]) {
      await page.keyboard.down(key);
      await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + (key === "ArrowUp" ? 250 : 60));
      await page.keyboard.up(key);
    }
  }
  return false;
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
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Holds `key` for `ms` on the room's clock, takes a screenshot of the aim, and lets go. */
const holdAndLetGo = async (page, key, ms, shot) => {
  await page.keyboard.down(key);
  await page.waitForFunction((ms) => window.seen.charging !== null && window.seen.now - window.seen.charging >= ms, ms);
  await page.screenshot({ path: shot });
  await page.keyboard.up(key);
};
/** Presses `key` and waits for the Rogue to have moved at least `far` from where they stood, within `ms`. */
const movesOn = async (page, key, far, ms = 3000) => {
  const from = await page.evaluate(() => ({ ...window.seen.me }));
  await page.keyboard.press(key);
  const to = await page.waitForFunction(({ from, far }) => (Math.hypot(window.seen.me.x - from.x, window.seen.me.z - from.z) >= far ? { ...window.seen.me } : null), { from, far }, { timeout: ms }).then((me) => me.jsonValue(), () => null);
  return { from, to };
};
// A monster in its first second (SPAWN_MS in shared/plains.ts) can't be targeted: Backstab passes over it.
const SPAWN_MS = 1000;
const BACKSTAB_REACH = 4;
/** Walks with the arrow keys until a monster Backstab can pick (one past its first second) is within `near` units, and stops. */
const walkUpTo = async (page, near) => {
  // Which way ArrowUp walks on this camera: a short step tells.
  const before = await page.evaluate(() => window.seen.me.z);
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction((z) => Math.abs(window.seen.me.z - z) > 0.2, before, { timeout: 5000 });
  await page.keyboard.up("ArrowUp");
  const upIsMinusZ = (await page.evaluate(() => window.seen.me.z)) < before;
  for (let tries = 0; tries < 80; tries++) {
    const closest = await page.evaluate((spawnMs) => {
      const me = window.seen.me;
      return window.seen.monsters.filter((m) => window.seen.now - m.bornAt >= spawnMs).map((m) => ({ dx: m.x - me.x, dz: m.z - me.z })).sort((a, b) => Math.hypot(a.dx, a.dz) - Math.hypot(b.dx, b.dz))[0] ?? null;
    }, SPAWN_MS);
    if (closest && Math.hypot(closest.dx, closest.dz) <= near) return true;
    const keys = closest ? [Math.abs(closest.dx) > 0.4 ? (closest.dx > 0 ? "ArrowRight" : "ArrowLeft") : null, Math.abs(closest.dz) > 0.4 ? ((closest.dz < 0) === upIsMinusZ ? "ArrowUp" : "ArrowDown") : null].filter(Boolean) : ["ArrowRight"];
    for (const key of keys) await page.keyboard.down(key);
    await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + 150);
    for (const key of keys) await page.keyboard.up(key);
  }
  return false;
};

try {
  // 1. Triple Stab, Shadow Step and Blade Storm.
  const stabber = await signIn(UPGRADE_STABBER);
  await readTree(stabber, "the Triple Stab Rogue", ["triplestab", "shadowstep", "bladestorm"], ["backstab", "smokebomb", "daggervolley"]);
  await stabber.screenshot({ path: `${OUT}/plains-rogue-upgrades-1-tree-stabber.png` });
  await intoPlains(stabber);
  await walkEast(stabber);
  // A monster can still wander into the lane during the hold (#931's CI, a run after the lane was cleared): Triple Stab
  // then stops short of it. So the Rogue clears the lane and lunges again once the cooldown is over, up to LUNGE_TRIES.
  const stabKey = await ringKey(stabber, "Triple Stab");
  let lungeFrom = null;
  let lunged = null;
  for (let tries = 1; tries <= LUNGE_TRIES && lunged === null; tries++) {
    if (tries > 1) await stabber.waitForFunction((at) => window.seen.now >= at, (await stabber.evaluate(() => window.seen.now)) + TRIPLE_STAB_COOLDOWN_MS);
    await expect(stabber, "a lane clear of monsters opens east of the Rogue for Triple Stab", clearLane(stabber));
    lungeFrom = await stabber.evaluate(() => ({ ...window.seen.me }));
    await holdAndLetGo(stabber, stabKey, 400, `${OUT}/plains-rogue-upgrades-2-triple-stab-aim.png`);
    lunged = await stabber.waitForFunction((from) => (Math.hypot(window.seen.me.x - from.x, window.seen.me.z - from.z) >= 1 ? { ...window.seen.me } : null), lungeFrom, { timeout: 3000 }).then((me) => me.jsonValue(), () => null);
    if (lunged === null) console.log(`try ${tries}: no lunge; a monster in the lane: ${await stabber.evaluate(({ ahead, side }) => window.seen.monsters.some((m) => m.x - window.seen.me.x >= -0.2 && m.x - window.seen.me.x <= ahead && Math.abs(m.z - window.seen.me.z) <= side), { ahead: LANE_AHEAD, side: LANE_SIDE })}`);
  }
  await stabber.screenshot({ path: `${OUT}/plains-rogue-upgrades-3-triple-stab.png` });
  await expect(stabber, `letting go of Triple Stab lunges the Rogue ahead (${lunged ? gap(lunged, lungeFrom).toFixed(2) : "no"} units)`, lunged !== null);

  const step = await movesOn(stabber, await ringKey(stabber, "Shadow Step"), 1.2);
  await expect(stabber, `Shadow Step sidesteps the Rogue (${step.to ? gap(step.to, step.from).toFixed(2) : "no"} units)`, step.to !== null);
  await expect(stabber, "Shadow Step primes the dagger: it glows", drew(stabber, "plains-primed-dagger"));
  await stabber.screenshot({ path: `${OUT}/plains-rogue-upgrades-4-shadow-step.png` });

  await stabber.keyboard.press(await ringKey(stabber, "Blade Storm"));
  const storm = await zoneOf(stabber, "bladestorm");
  await expect(stabber, "Blade Storm spins", storm !== null);
  if (storm) await expect(stabber, `the spin is ${STORM_UNITS} units round (got ${storm.size})`, Math.abs(storm.size - STORM_UNITS) < 0.05);
  await expect(stabber, "the spin is drawn", drew(stabber, "plains-zone-bladestorm"));
  await stabber.screenshot({ path: `${OUT}/plains-rogue-upgrades-5-blade-storm.png` });
  await backToGarden(stabber);
  await stabber.context().close();

  // 2. Backstab, Smoke Bomb and Dagger Volley.
  const backstabber = await signIn(UPGRADE_BACKSTABBER);
  await readTree(backstabber, "the Backstab Rogue", ["backstab", "smokebomb", "daggervolley"], ["triplestab", "shadowstep", "bladestorm"]);
  await backstabber.screenshot({ path: `${OUT}/plains-rogue-upgrades-6-tree-backstabber.png` });
  await intoPlains(backstabber);
  await walkEast(backstabber);

  await backstabber.keyboard.press(await ringKey(backstabber, "Dagger Volley"));
  const volley = await zoneOf(backstabber, "daggervolley");
  await expect(backstabber, "Dagger Volley throws", volley !== null);
  if (volley) await expect(backstabber, `the fan reaches ${VOLLEY_UNITS} units (got ${volley.size})`, Math.abs(volley.size - VOLLEY_UNITS) < 0.05);
  await expect(backstabber, "the daggers are drawn", drew(backstabber, "plains-zone-daggervolley"));
  await backstabber.screenshot({ path: `${OUT}/plains-rogue-upgrades-7-dagger-volley.png` });

  const smoke = await movesOn(backstabber, await ringKey(backstabber, "Smoke Bomb"), 1.2);
  await expect(backstabber, `Smoke Bomb sidesteps the Rogue (${smoke.to ? gap(smoke.to, smoke.from).toFixed(2) : "no"} units)`, smoke.to !== null);
  const cloud = await zoneOf(backstabber, "smokebomb");
  await expect(backstabber, `the smoke is left where the Rogue stood, ${SMOKE_UNITS} units in radius (got ${JSON.stringify(cloud)})`, cloud !== null && Math.abs(cloud.size - SMOKE_UNITS) < 0.05 && gap(cloud, smoke.from) < 0.5);
  await expect(backstabber, "the smoke is drawn", drew(backstabber, "plains-zone-smokebomb"));
  await backstabber.screenshot({ path: `${OUT}/plains-rogue-upgrades-8-smoke-bomb.png` });

  await expect(backstabber, "the Rogue walks up to a monster", walkUpTo(backstabber, 2.5));
  const backstabKey = await ringKey(backstabber, "Backstab");
  // Still one in reach that Backstab can pick, the moment it's pressed.
  await backstabber.waitForFunction(
    ({ spawnMs, reach }) => window.seen.monsters.some((m) => window.seen.now - m.bornAt >= spawnMs && Math.hypot(m.x - window.seen.me.x, m.z - window.seen.me.z) <= reach - 0.3),
    { spawnMs: SPAWN_MS, reach: BACKSTAB_REACH },
    { timeout: 5000 },
  );
  const behind = await movesOn(backstabber, backstabKey, 0.8);
  await backstabber.screenshot({ path: `${OUT}/plains-rogue-upgrades-9-backstab.png` });
  await expect(backstabber, `Backstab puts the Rogue behind the monster (${behind.to ? gap(behind.to, behind.from).toFixed(2) : "no"} units)`, behind.to !== null);
  await expect(backstabber, "Backstab leaves a vanishing trail", backstabber.evaluate(() => window.seen.trails.some((trail) => trail.skill === "blink")));
  // Leave the map, so the next check's sign-in starts from the Garden.
  await backToGarden(backstabber);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-rogue-upgrades-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Rogue upgrades: a Triple Stab lunge, a Shadow Step's primed dagger, a Blade Storm spin, a Dagger Volley's fan, a Smoke Bomb's cloud and a Backstab behind a monster." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

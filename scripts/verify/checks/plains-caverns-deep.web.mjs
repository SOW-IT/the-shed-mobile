#!/usr/bin/env node
// The Caverns 2 and 3 (docs/plains/plans/caverns.md, build plan, 3): both on the World map's Underground inset, open to
// a Lv. 55 player; The Caverns 3 dark with its four crystals, its pale newts, crystal crabs and boulder bug, and a
// crab's shell taking a hit (a grey number with a shield); The Caverns 2 with its three crystals and a mole under ground
// as its mound; and The Caverns 2's way up to The Desert 2's sinkhole and back down.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysFor, panInto, teleport, toGarden, upIsMinusZ } from "../../lib/plainsBossCheck.mjs";
import { arrowKeys, headFor, pathTo } from "../../lib/plainsWalk.mjs";
import { CAVERNS_DEEP_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-caverns-deep";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const ROOMY = { width: 900, height: 700 };
const SMALL_PHONE = { width: 667, height: 375 };
const STEP_MS = 150;
const WALK_MS = 45_000;
const NEAR = 0.45;
const GATE_MS = 20_000;
const STALL_MS = 2_000;
/** Long enough to cross The Caverns 3 to a crab and land a few swings on it while it turns its shell to you. */
const SHELL_MS = 45_000;
/** Within a swing of the crab it walks up to. */
const SWING_REACH = 1.4;
/** Long enough to cross The Caverns 2 to a mole and see it go back under. */
const MOUND_MS = 60_000;
/** Inside your own light (3.5 units), so the mound is seen in the photo and not only drawn. */
const LIT_NEAR = 3;
/** How near it walks to a mole, then stands: well inside LIT_NEAR, as the mole moves about. */
const MOLE_STAND = 2;
/** Long enough after arriving for the screen to have faded in from the map before. */
const SETTLE_MS = 1_500;
const DRINK_BELOW_HP = 400;
const POTION_KEY = "1";
const CAVERNS_2 = { kinds: ["glow-worm", "mole", "pale-newt", "glowcap"], crystals: 3 };
const CAVERNS_3 = { kinds: ["pale-newt", "crystal-crab", "boulder-bug", "quartz-tortoise"], crystals: 4 };
/**
 * The Caverns 2's way from its start, in the east chamber, to the sinkhole in the middle one's roof, as spots from its
 * top-left corner (docs/plains/plans/caverns/layouts.mjs): down the east chamber, west through the gap under the rock,
 * then up the middle chamber.
 */
const TO_SINKHOLE = [
  { x: 28, z: 13 },
  { x: 18.5, z: 13 },
  { x: 16.5, z: 4 },
];

mkdirSync(OUT, { recursive: true });
const email = person(CAVERNS_DEEP_PERSON).email;
console.log(`signed in as ${email}`);

/** Keeps, from each frame the field draws, where the Warrior stands, the monsters and the map's ground. */
const traceFrames = () => {
  window.seen = { me: null, now: 0, monsters: [], ground: null, hits: new Set(), shells: new Set(), shellShown: false };
  // The shield number is on screen for under a second, so it is kept as it is drawn: one look a step missed it with 11 of
  // 18 hits the shell's (CI, 17 Dec 2026). As src/world/plains/damageNumber.ts writes it after the shield: "🛡640",
  // "🛡1,234", "🛡12.4K".
  const shield = /^🛡[1-9][\d,]*(\.\d)?[KM]?$/;
  new MutationObserver((changes) => {
    if (window.seen.shellShown) return;
    for (const change of changes)
      for (const node of change.type === "characterData" ? [change.target] : change.addedNodes)
        if (shield.test(node.textContent ?? "") || (node.nodeType === 1 && [...node.querySelectorAll("*")].some((el) => shield.test(el.textContent ?? "")))) window.seen.shellShown = true;
  }).observe(document, { subtree: true, childList: true, characterData: true });
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.ground = ground;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead };
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, kind: m.kind, x: m.x, z: m.z, up: m.dazedUntil !== undefined && m.dazedUntil > frame.now }));
    // Every damage number the field has drawn on a monster, and those its shell took.
    for (const effect of frame.effects) {
      if (effect.kind !== "damage" || effect.mine) continue;
      seen.hits.add(effect.id);
      if (effect.shell) seen.shells.add(effect.id);
    }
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

const seen = (page) => page.evaluate(() => ({ ...window.seen, hits: window.seen.hits.size, shells: window.seen.shells.size }));

const stepWith = async (page, keys) => {
  const { me } = await seen(page);
  if (me && !me.dead && me.hp < DRINK_BELOW_HP) await page.keyboard.press(POTION_KEY);
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS);
  for (const key of keys) await page.keyboard.up(key);
};

/** Walks to `to`; `stop`, when given, ends the walk early once it says so (the map changed under the fighter). */
const walkTo = async (page, to, minusZ, near = NEAR, stop = async () => false) => {
  const until = Date.now() + WALK_MS;
  while (Date.now() < until) {
    if (await stop()) return true;
    const { me } = await seen(page);
    if (!me || me.dead) return false;
    const dx = to.x - me.x;
    const dz = to.z - me.z;
    if (Math.hypot(dx, dz) <= near) return true;
    await stepWith(page, keysFor(dx, dz, near / 2, minusZ));
  }
  return false;
};

/**
 * Walks onto the gate to `to` and stands there until the map is `title`, walking back on if a monster knocks it off.
 * The gate is read again before each leg, and a walk stops once the map has changed: a gate kept from the map before
 * would steer the fighter about the new one (CodeRabbit on #938).
 */
const throughGate = async (page, to, title, minusZ) => {
  const arrived = page.getByTestId("plains-minimap").getByText(title, { exact: true });
  const there = async () => (await arrived.count()) > 0;
  const until = Date.now() + GATE_MS + WALK_MS;
  while (Date.now() < until) {
    if (await there()) return true;
    const gate = (await seen(page)).ground?.gates.find((g) => g.to === to);
    if (!gate) return arrived.waitFor({ timeout: GATE_MS }).then(() => true, () => false);
    const { me } = await seen(page);
    if (!me)
      return arrived
        .waitFor({ timeout: GATE_MS })
        .then(() => true)
        .catch(() => false);
    if (me.dead) return false;
    if (Math.hypot(gate.x - me.x, gate.z - me.z) > NEAR) await walkTo(page, gate, minusZ, NEAR, there);
    else await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS, { timeout: STALL_MS }).catch(() => {});
  }
  return there();
};

/** The monsters' kinds once the room has sent some, and the map's crystals, with the minimap's marks for them. */
const cave = async (page) => {
  await page.getByTestId("plains-dark").waitFor({ state: "attached" });
  await page.waitForFunction(() => window.seen.monsters.length > 0 && window.seen.ground !== null);
  const { monsters, ground } = await seen(page);
  return { kinds: [...new Set(monsters.map((m) => m.kind))], crystals: ground.crystals.length, marks: await page.locator('[data-testid^="plains-minimap-crystal-"]').count() };
};

/**
 * Walks to the nearest monster of `kind`, wherever it is on the map, along a way planned round the rock (plainsWalk.mjs)
 * and planned again each step, and stands once it is within `near`: holding the attack there if asked (held, it roots
 * the Warrior, so not while walking), until `done` says so or `ms` runs out. Whether `done` said so.
 *
 * It used to walk a fixed round and turn off it for a monster within 4 or 6 units, in a straight line: with the crabs
 * or moles in another chamber it met none (5 of CI's runs, 17 to 20 Dec 2026).
 */
const seek = async (page, minusZ, { kind, near, attack, ms, done }) => {
  const until = Date.now() + ms;
  let holding = false;
  const hold = async (on) => {
    if (on === holding) return;
    holding = on;
    if (on) await page.keyboard.down("Space");
    else await page.keyboard.up("Space");
  };
  try {
    while (Date.now() < until) {
      if (await done()) return true;
      const { me, monsters, ground } = await seen(page);
      if (!me || me.dead) return false;
      const ways = monsters
        .filter((m) => m.kind === kind)
        .map((m) => pathTo(ground, me, m, { near }))
        .filter((way) => way !== null);
      const way = ways.length > 0 ? ways.reduce((a, b) => (b.length < a.length ? b : a)) : null;
      const there = way?.length === 1;
      await hold(attack && there);
      const head = way && !there ? headFor(ground, way) : null;
      await stepWith(page, head ? arrowKeys(head.x - me.x, head.z - me.z, minusZ) : []);
    }
    return done();
  } finally {
    await hold(false);
  }
};

/** Whether a hit on a monster has been the shell's, drawn as a number with the shield, and how many hits were drawn. */
const shellHit = async (page) => {
  const { hits, shells, shellShown } = await seen(page);
  return { shell: shells > 0 && shellShown, hits, shells };
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  // Auto-lock off: locked on to a pale newt it had hit, the Warrior kept turning to the newt and swung past the crab
  // beside it (9 hits, none the shell's, CI on #938). Unlocked, it swings the way it last walked: at the crab.
  await context.addInitScript(() => localStorage.setItem("worldPlainsAutoLock", "off"));
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await toGarden(page);

  // The World map: all three Caverns in the inset, The Caverns 2 and 3 open to a Lv. 55 player.
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await panInto(page, "world-map-spot-caverns2");
  for (const [map, band] of [
    ["caverns2", "Lv. 50-55"],
    ["caverns3", "Lv. 55-60"],
  ]) {
    await expect(page, `${map} is open to a Lv. 55 player`, (await page.getByTestId(`world-map-locked-${map}`).count()) === 0);
    await expect(page, `${map} reads ${band}`, page.getByTestId(`world-map-spot-${map}`).getByText(band, { exact: true }).isVisible());
  }
  await page.screenshot({ path: `${OUT}/plains-caverns-deep-world-map-667.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  // The Caverns 3: dark, four crystals, its three kinds; a crab's shell takes a hit.
  await teleport(page, "caverns3", "The Caverns 3");
  const third = await cave(page);
  await expect(page, `The Caverns 3 has only pale newts, crystal crabs, boulder bugs and quartz tortoises, and its mini boss (${third.kinds.join(", ")})`, third.kinds.every((kind) => kind === "big-boulder-bug" || CAVERNS_3.kinds.includes(kind)));
  await expect(page, `The Caverns 3 has four crystals, each on the minimap (${third.crystals}, ${third.marks})`, third.crystals === CAVERNS_3.crystals && third.marks === CAVERNS_3.crystals);
  await page.screenshot({ path: `${OUT}/plains-caverns-3.png` });
  await page.setViewportSize(ROOMY);
  const minusZ = await upIsMinusZ(page);
  // The crab turns to face whoever it chases, so once it is on the Warrior most hits land on its shell.
  await seek(page, minusZ, { kind: "crystal-crab", near: SWING_REACH, attack: true, ms: SHELL_MS, done: async () => (await shellHit(page)).shell });
  const shell = await shellHit(page);
  await expect(page, `a hit on a crystal crab's shell shows grey, with a shield (${shell.hits} hits drawn, ${shell.shells} the shell's)`, shell.shell);
  if (shell.shell) await page.screenshot({ path: `${OUT}/plains-caverns-crab-shell.png` });
  await toGarden(page);

  // The Caverns 2: three crystals, its three kinds, and a mole under ground drawn as its mound.
  await teleport(page, "caverns2", "The Caverns 2");
  const second = await cave(page);
  await expect(page, `The Caverns 2 has only glow-worms, moles, pale newts and glowcaps, and its mini boss (${second.kinds.join(", ")})`, second.kinds.every((kind) => kind === "big-pale-newt" || CAVERNS_2.kinds.includes(kind)));
  await expect(page, `The Caverns 2 has three crystals, each on the minimap (${second.crystals}, ${second.marks})`, second.crystals === CAVERNS_2.crystals && second.marks === CAVERNS_2.crystals);

  // Up through the sinkhole to The Desert 2, and back down.
  const { edges } = (await seen(page)).ground;
  for (const spot of TO_SINKHOLE) await expect(page, `walked through The Caverns 2 to (${spot.x}, ${spot.z})`, walkTo(page, { x: edges.minX + spot.x, z: edges.minZ + spot.z }, minusZ));
  await expect(page, "climbed out of The Caverns 2's sinkhole into The Desert 2", throughGate(page, "desert2", "The Desert 2", minusZ));
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + SETTLE_MS);
  await expect(page, "The Desert 2 is not dark", (await page.getByTestId("plains-dark").count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-caverns-desert2-sinkhole.png` });
  await expect(page, "went back down The Desert 2's sinkhole", throughGate(page, "caverns2", "The Caverns 2", minusZ));
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.getByTestId("plains-dark").waitFor({ state: "attached" });
  // Off the sinkhole first, so the photo below isn't of the way back up starting.
  const { edges: below } = (await seen(page)).ground;
  await expect(page, "walked off the sinkhole", walkTo(page, { x: below.minX + 16.5, z: below.minZ + 6 }, minusZ));

  // A mole hunts whoever comes within 6, under ground: walk to the nearest until one is on screen as its mound.
  const buried = page.getByTestId("plains-monster-buried");
  const moundInLight = async () => {
    const { me, monsters } = await seen(page);
    return me !== null && monsters.some((m) => m.kind === "mole" && !m.up && Math.hypot(m.x - me.x, m.z - me.z) <= LIT_NEAR) && (await buried.count()) > 0;
  };
  const mound = await seek(page, minusZ, { kind: "mole", near: MOLE_STAND, attack: false, ms: MOUND_MS, done: moundInLight });
  await expect(page, "a mole under ground shows as its mound", mound);
  await page.screenshot({ path: `${OUT}/plains-caverns-2.png` });
  await toGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-caverns-deep-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains caverns deep: The Caverns 2 and 3 sit in the World map's inset, open at Lv. 55; The Caverns 3 has its four crystals and three kinds and a crab's shell takes a hit; The Caverns 2 has its three crystals and a mole's mound; its sinkhole joins The Desert 2 both ways." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

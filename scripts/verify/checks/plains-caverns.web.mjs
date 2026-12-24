#!/usr/bin/env node
// The Caverns 1 (docs/plains/plans/caverns.md, build plan, 2): the World map's Underground inset, a teleport in at
// Lv. 48, the dark with your own light and the daylight at the mouth, the "Bright cave light" setting, a crystal lit
// by a swing for 20 seconds, and the gate out to The Mountains 3 and back in.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysFor, panInto, teleport, toGarden, upIsMinusZ } from "../../lib/plainsBossCheck.mjs";
import { CAVERNS_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-caverns";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const ROOMY = { width: 900, height: 700 };
const SMALL_PHONE = { width: 667, height: 375 };
/** A step: the keys held until the room's clock has moved this far. */
const STEP_MS = 150;
const WALK_MS = 45_000;
/** Close enough to a spot to stop walking to it. */
const NEAR = 0.45;
/** Where the Warrior stands to swing at a crystal: this far to its west, and a little in front so the photo shows the Warrior whole, then facing east into it. */
const BESIDE = 1.1;
const IN_FRONT = 0.45;
const LIT_MS = 20_000;
/** A crystal lit by the swing has most of its 20 seconds left by the time the phone hears of it. */
const FRESH_MS = 15_000;
/**
 * How far the frame's clock can trail the room's when the crystal is lit: the phone's `now` is its estimate of the
 * room's, a few milliseconds off (20,010 ms left on CI, #938). A tenth of a second covers that and still fails a crystal
 * lit for longer than 20 seconds.
 */
const CLOCK_SLACK_MS = 100;
const SWING_MS = 5_000;
const GATE_MS = 20_000;
/** A monster this close to the Warrior on a gate can touch it, and each touch starts the gate's count again. */
const ON_GATE = 1.5;
const STALL_MS = 2_000;
const CRYSTALS = 3;
/** Drinks a Grand Elixir (the seeded fighter's potion key) below this: a glow-worm's touch takes up to 116. */
const DRINK_BELOW_HP = 350;
const POTION_KEY = "1";
const FULL = 0.99;

mkdirSync(OUT, { recursive: true });
const email = person(CAVERNS_PERSON).email;
console.log(`signed in as ${email}`);

/** Keeps, from each frame the field draws, where the Warrior stands, which crystals are lit, the monsters and the map's ground. */
const traceFrames = () => {
  window.seen = { me: null, now: 0, lit: {}, kinds: [], monsters: [], ground: null };
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.ground = ground;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead };
    seen.lit = frame.lit ?? {};
    seen.kinds = frame.monsters.map((m) => m.kind);
    seen.monsters = frame.monsters.filter((m) => m.hp > 0).map((m) => ({ x: m.x, z: m.z }));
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

const stepWith = async (page, keys) => {
  const { me } = await seen(page);
  if (me && !me.dead && me.hp < DRINK_BELOW_HP) await page.keyboard.press(POTION_KEY);
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS);
  for (const key of keys) await page.keyboard.up(key);
};

/** Walks with the arrow keys, a short step at a time on the room's clock, until within NEAR of `to`. Whether it got there. */
const walkTo = async (page, to, minusZ) => {
  const until = Date.now() + WALK_MS;
  while (Date.now() < until) {
    const { me } = await seen(page);
    if (!me || me.dead) return false;
    const dx = to.x - me.x;
    const dz = to.z - me.z;
    if (Math.hypot(dx, dz) <= NEAR) return true;
    await stepWith(page, keysFor(dx, dz, NEAR / 2, minusZ));
  }
  return false;
};

/**
 * Walks onto the gate to `to` and stands there until the map is `title`. A glow-worm's touch knocks the Warrior off a
 * gate and starts its count again (one CI run in three, #935), so while the map hasn't changed it walks back on. A
 * glow-worm that settles on the gate touches it again before every count ends (both runs of #979): while one is that
 * close, the Warrior swings at it instead of standing still.
 */
const throughGate = async (page, to, title, minusZ) => {
  const gate = (await seen(page)).ground.gates.find((g) => g.to === to);
  if (!gate) return false;
  const arrived = page.getByTestId("plains-minimap").getByText(title, { exact: true });
  const until = Date.now() + GATE_MS + WALK_MS;
  while (Date.now() < until) {
    if ((await arrived.count()) > 0) return true;
    const { me } = await seen(page);
    // Between two maps there is no Warrior for a moment: the next map's title is what to wait for.
    if (!me)
      return arrived
        .waitFor({ timeout: GATE_MS })
        .then(() => true)
        .catch(() => false);
    if (me.dead) return false;
    if (Math.hypot(gate.x - me.x, gate.z - me.z) > NEAR) await walkTo(page, gate, minusZ);
    else if ((await seen(page)).monsters.some((m) => Math.hypot(m.x - me.x, m.z - me.z) < ON_GATE)) await stepWith(page, ["Space"]);
    // A step on the room's clock, or less if the clock stops: the map changing ends its frames.
    else await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS, { timeout: STALL_MS }).catch(() => {});
  }
  return (await arrived.count()) > 0;
};

/** Whether `testId` shows in full: neither it nor anything round it still fading in (a menu card pops in). */
const shownInFull = (page, testId) =>
  page.waitForFunction((id) => {
    for (let node = document.querySelector(`[data-testid="${id}"]`); node; node = node.parentElement) if (Number(getComputedStyle(node).opacity) < 1) return false;
    return document.querySelector(`[data-testid="${id}"]`) !== null;
  }, testId);

const opacityOf = (page, testId) => page.evaluate((id) => Number(getComputedStyle(document.querySelector(`[data-testid="${id}"]`)).opacity), testId);

try {
  const context = await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await toGarden(page);

  // The World map: The Caverns in their inset, open to a Lv. 48 player.
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await panInto(page, "world-map-spot-caverns1");
  await expect(page, 'the World map names "The Caverns" over their inset', page.getByTestId("world-map-region-caverns").getByText("The Caverns", { exact: true }).isVisible());
  await expect(page, "The Caverns 1 is open to a Lv. 48 player", (await page.getByTestId("world-map-locked-caverns1").count()) === 0);
  await expect(page, "The Caverns 1 reads Lv. 48-50", page.getByTestId("world-map-spot-caverns1").getByText("Lv. 48-50", { exact: true }).isVisible());
  await page.screenshot({ path: `${OUT}/plains-caverns-world-map-667.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  // In the dark: your own light, the daylight at the mouth, three unlit crystals, and glow-worms.
  await teleport(page, "caverns1", "The Caverns 1");
  await page.getByTestId("plains-dark").waitFor({ state: "attached" });
  await page.getByTestId("plains-light-carried").first().waitFor({ state: "attached" });
  await page.getByTestId("plains-light-caverns1-daylight").waitFor({ state: "attached" });
  await page.waitForFunction(() => window.seen.kinds.length > 0);
  const { kinds, ground } = await seen(page);
  await expect(page, "only glow-worms live in The Caverns 1, its mini boss a big one", kinds.every((kind) => kind === "glow-worm" || kind === "big-glow-worm"));
  await expect(page, "the room's crystals are the map's three", ground.crystals.length === CRYSTALS);
  await expect(page, "three crystals stand unlit, and the minimap marks each", (await page.getByTestId("plains-crystal").count()) === CRYSTALS && (await page.getByTestId("plains-crystal-lit").count()) === 0 && (await page.locator('[data-testid^="plains-minimap-crystal-"]').count()) === CRYSTALS);
  await expect(page, "the daylight at the mouth burns full", (await opacityOf(page, "plains-light-caverns1-daylight")) > FULL);
  await page.screenshot({ path: `${OUT}/plains-caverns-1.png` });

  // The setting shows on a dark map.
  await page.getByTestId("plains-settings").click();
  await page.getByTestId("plains-settings-card").waitFor();
  await expect(page, 'Settings has "Bright cave light" on a dark map', page.getByTestId("plains-setting-cave-light").isVisible());
  await shownInFull(page, "plains-setting-cave-light");
  await page.screenshot({ path: `${OUT}/plains-caverns-settings.png` });
  await page.getByTestId("plains-settings-close").click();
  await page.getByTestId("plains-settings-card").waitFor({ state: "detached" });

  // A swing at a crystal lights it, for everyone, for 20 seconds.
  await page.setViewportSize(ROOMY);
  const minusZ = await upIsMinusZ(page);
  const crystal = ground.crystals[0];
  await expect(page, "walked up beside the first crystal", walkTo(page, { x: crystal.x - BESIDE, z: crystal.z + IN_FRONT }, minusZ));
  await stepWith(page, ["ArrowRight"]);
  await page.keyboard.down("Space");
  const lit = await page
    .waitForFunction((id) => (window.seen.lit[id] ?? 0) > window.seen.now, crystal.id, { timeout: SWING_MS })
    .then(() => true)
    .catch(() => false);
  await page.keyboard.up("Space");
  await expect(page, "a swing lit the crystal", lit);
  if (lit) {
    const { lit: until, now } = await seen(page);
    const left = until[crystal.id] - now;
    await expect(page, `the crystal is lit for 20 seconds from the swing (${Math.round(left)} ms left)`, left > FRESH_MS && left <= LIT_MS + CLOCK_SLACK_MS);
    await page.getByTestId("plains-crystal-lit").waitFor({ state: "attached" });
    await page.waitForFunction(([id, full]) => Number(getComputedStyle(document.querySelector(`[data-testid="plains-light-${id}"]`)).opacity) > full, [crystal.id, FULL]);
    await page.screenshot({ path: `${OUT}/plains-caverns-crystal-lit.png` });
  }

  // Out by the mouth to The Mountains 3, and back in by its cave mouth.
  await expect(page, "walked out of The Caverns 1's east gate into The Mountains 3", throughGate(page, "mountains3", "The Mountains 3", minusZ));
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await expect(page, "The Mountains 3 is not dark", (await page.getByTestId("plains-dark").count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-caverns-mountains3.png` });
  await expect(page, "walked back in by The Mountains 3's cave mouth", throughGate(page, "caverns1", "The Caverns 1", minusZ));
  await page.getByTestId("plains-dark").waitFor({ state: "attached" });
  await toGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-caverns-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains caverns: The Caverns sit in the World map's inset, open at Lv. 48; The Caverns 1 is dark with your light and the daylight, offers Bright cave light, a swing lights a crystal for 20 seconds, and its gate joins The Mountains 3 both ways." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

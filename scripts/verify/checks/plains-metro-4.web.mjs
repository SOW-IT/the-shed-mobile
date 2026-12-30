#!/usr/bin/env node
// The Metro 4 (docs/plains/plans/metro.md, build plan, 4): a Lv. 74 Warrior the World puts back in The Metro 4, where
// the seed last saw it. The Runaway Engine's loop round the booking hall, a spur west and a spur north with a lever by
// each, rust centipedes, clockwork porters and a fuse sprite; the engine comes (1 to 1.5 minutes after the room opens)
// with its banner and laps the loop, its red lane ahead of it. The Warrior throws the north lever as the engine stands
// at the loop's north-west corner, so the points are set as it passes, and the engine runs out along the spur into its
// buffer stop. The run ends in The Metro 4, so the World keeps the fighter there for the next.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysFor, upIsMinusZ } from "../../lib/plainsBossCheck.mjs";
import { METRO_FOUR_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-metro-4";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const ROOMY = { width: 900, height: 700 };
const STEP_MS = 150;
const WALK_MS = 45_000;
const NEAR = 0.45;
/** The boss comes 60 to 90 s after the room opens (BOSS_FIRST_MAX_MS), or after a kill: a little more for the room to start. */
const ENGINE_WITHIN_MS = 120_000;
/** A lap is about 16 s running and 10 s of corner stops: two laps to find it at the north-west corner. */
const CORNER_WITHIN_MS = 60_000;
/** At the corner: the rest of its stop (CORNER_STOP_MS, 2.5 s), the run to the junction, the spur, and some over. */
const BUFFER_WITHIN_MS = 12_000;
/**
 * Where the Warrior waits for the engine: this far from the lever, east of it, off every rail. Past its reach
 * (LEVER_REACH, 0.8) by more than NEAR, so the walk can't stop on it and throw it early: a lever throws once a step on
 * (Fable on #985), so an early throw would leave none for the corner.
 */
const WAIT_OFF = 2;
/** How near the engine's middle is to the corner or the buffer to count as there. */
const THERE = 0.6;
const DRINK_BELOW_HP = 500;
const POTION_KEY = "1";
const KINDS = ["rust-centipede", "suitcase-mimic", "clockwork-porter", "fuse-sprite"];
const ENGINE = "runaway-engine";
const BANNER = "A whistle echoes down the tunnels of The Metro 4...";
const NORTH_SPUR = 1;

mkdirSync(OUT, { recursive: true });
const email = person(METRO_FOUR_PERSON).email;
console.log(`signed in as ${email}`);

/** Keeps, from each frame the field draws, where the Warrior stands and its HP, the levers, the monsters and the ground. */
const traceFrames = () => {
  window.seen = { me: null, now: 0, levers: {}, monsters: [], kinds: [], ground: null };
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.ground = ground;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead };
    seen.levers = frame.levers ?? {};
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, kind: m.kind, x: m.x, z: m.z, hp: m.hp }));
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

const stepWith = async (page, keys) => {
  const { me } = await seen(page);
  if (me && !me.dead && me.hp < DRINK_BELOW_HP) await page.keyboard.press(POTION_KEY);
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS);
  for (const key of keys) await page.keyboard.up(key);
};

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

const engineOf = (now) => now.monsters.find((m) => m.kind === ENGINE && m.hp > 0);
/** Steps on, standing, until `done` holds of what is seen or the room's clock passes `ms` from now. */
const waitUntil = async (page, ms, done) => {
  const until = (await seen(page)).now + ms;
  for (let now = await seen(page); now.now < until && !now.me.dead; now = await seen(page)) {
    if (done(now)) return true;
    await stepWith(page, []);
  }
  return done(await seen(page));
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: ROOMY, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  // The World puts the Warrior back in The Metro 4, where the seed (first run) or the last run (every run after) left it.
  await page.goto(`${BASE}/world`);
  await page.getByTestId("plains-minimap").getByText("The Metro 4", { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.ground?.engine && window.seen.me !== null);
  const minusZ = await upIsMinusZ(page);
  const { ground } = await seen(page);
  const rails = ground.engine;
  await expect(page, `the engine's loop has four corners, two spurs and a lever by each (${rails.loop.length}, ${rails.spurs.length}, ${rails.levers.length})`, rails.loop.length === 4 && rails.spurs.length === 2 && rails.levers.length === 2);
  for (const n of [0, 1]) await page.getByTestId(`plains-lever-${n}-idle`).waitFor({ state: "attached" });
  await page.waitForFunction((kinds) => kinds.every((kind) => window.seen.kinds.includes(kind)), KINDS, { timeout: TIMEOUT_MS }).catch(() => {});
  const { kinds } = await seen(page);
  await expect(page, `centipedes, suitcase mimics, porters and a fuse sprite live in The Metro 4, and the engine (${kinds.join(", ")})`, KINDS.every((kind) => kinds.includes(kind)) && kinds.every((kind) => [...KINDS, ENGINE].includes(kind)));
  await page.screenshot({ path: `${OUT}/plains-metro-4.png` });

  // To the north lever and a little east of it, off the rails, to wait for the engine (nothing chases the Warrior until
  // it strikes, and it doesn't).
  const leverAt = rails.levers.findIndex((l) => l.spur === NORTH_SPUR);
  const lever = rails.levers[leverAt];
  const waitAt = { x: lever.x + WAIT_OFF, z: lever.z };
  // Through the barrier's way, then north up the strip of platform between it and the loop, then west to the lever: a
  // straight line from the gate runs into the barrier's north block (walkTo doesn't find a way round).
  const [, ne, se] = rails.loop;
  const strip = ne.x + 2.5;
  const walked = (await walkTo(page, { x: strip, z: (ne.z + se.z) / 2 }, minusZ)) && (await walkTo(page, { x: strip, z: lever.z }, minusZ)) && (await walkTo(page, waitAt, minusZ));
  await expect(page, "walked through the barrier and up the platform to the north lever", walked);
  const came = await waitUntil(page, ENGINE_WITHIN_MS, (now) => engineOf(now) !== undefined);
  await expect(page, "the Runaway Engine came within two minutes", came);
  if (came) {
    await page.getByText(BANNER).waitFor({ state: "attached", timeout: 5_000 }).catch(() => {});
    await page.getByTestId("plains-engine-lane").waitFor({ state: "attached" });
    await page.screenshot({ path: `${OUT}/plains-metro-4-engine.png` });
  }

  // As it stands at the north-west corner, onto the lever: the points are set for 5 s, as it runs on to the junction.
  const corner = rails.loop[0];
  const atCorner = await waitUntil(page, CORNER_WITHIN_MS, (now) => {
    const engine = engineOf(now);
    return engine !== undefined && Math.hypot(engine.x - corner.x, engine.z - corner.z) <= THERE;
  });
  await expect(page, "the engine stood at the loop's north-west corner", atCorner);
  if (atCorner) {
    await expect(page, "waiting off it, the north lever wasn't thrown before the engine came", (await seen(page)).levers[String(leverAt)] === undefined);
    await walkTo(page, lever, minusZ);
    const thrown = await waitUntil(page, 2_000, (now) => now.levers[String(leverAt)] !== undefined);
    await expect(page, "standing on the north lever threw it", thrown);
    if (thrown) {
      await page.getByTestId(`plains-spur-lane-${NORTH_SPUR}`).waitFor({ state: "attached" });
      await page.screenshot({ path: `${OUT}/plains-metro-4-lever.png` });
    }
    // Off the lever, east, out of the way.
    await walkTo(page, waitAt, minusZ);
    const buffer = rails.spurs[NORTH_SPUR].buffer;
    const buffered = await waitUntil(page, BUFFER_WITHIN_MS, (now) => {
      const engine = engineOf(now);
      return engine !== undefined && Math.hypot(engine.x - buffer.x, engine.z - buffer.z) <= THERE;
    });
    await expect(page, "the engine ran out along the north spur into its buffer stop", buffered);
    if (buffered) await page.screenshot({ path: `${OUT}/plains-metro-4-buffer.png` });
  }
  await expect(page, "the Warrior is still standing at the end", (await seen(page)).me.dead === false);

  // Ends here, in The Metro 4, so the World keeps the fighter here for the next run.
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-metro-4-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains metro 4: The Metro 4 has the engine's loop, two spurs with a lever by each, centipedes, porters and a fuse sprite; the Runaway Engine comes and laps it, and thrown, the north lever sends it into its buffer stop." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

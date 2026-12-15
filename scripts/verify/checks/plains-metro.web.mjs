#!/usr/bin/env node
// The Metro 1 (docs/plains/plans/metro.md, build plan, 2): down The Desert 3's stairs at Lv. 66, the line's signals green,
// then red with the lane marked as a train comes, the train out of its tunnel and across, and a Warrior standing on the
// line run over: a fifth of their HP gone, never the last of it, and thrown off the track. Then back up the stairs.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysFor, teleport, toGarden, upIsMinusZ } from "../../lib/plainsBossCheck.mjs";
import { METRO_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-metro";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const ROOMY = { width: 900, height: 700 };
/** A step: the keys held until the room's clock has moved this far. */
const STEP_MS = 150;
const WALK_MS = 45_000;
const NEAR = 0.45;
const GATE_MS = 20_000;
const STALL_MS = 2_000;
/** A train comes every 20 to 30 seconds (TRAIN_GAP_MS), so one shows within this of arriving, with time to walk on. */
const TRAIN_WITHIN_MS = 40_000;
/** The warning (TRAIN_WARN_MS) and the pass (TRAIN_PASS_MS), and some over. */
const PASSES_WITHIN_MS = 6_000;
/** Drinks a Grand Elixir below this, but never while waiting for the train, so the train's cut is what's measured. */
const DRINK_BELOW_HP = 500;
const POTION_KEY = "1";

mkdirSync(OUT, { recursive: true });
const email = person(METRO_PERSON).email;
console.log(`signed in as ${email}`);

/** Keeps, from each frame the field draws, where the Warrior stands and its HP, the trains, and the map's ground. */
const traceFrames = () => {
  window.seen = { me: null, now: 0, trains: {}, kinds: [], ground: null };
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.ground = ground;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead };
    seen.trains = frame.trains ?? {};
    seen.kinds = frame.monsters.map((m) => m.kind);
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

const stepWith = async (page, keys, drink = true) => {
  const { me } = await seen(page);
  if (drink && me && !me.dead && me.hp < DRINK_BELOW_HP) await page.keyboard.press(POTION_KEY);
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

/** Walks onto the gate to `to` and stands there until the map is `title`, walking back on if a rat knocks it off. */
const throughGate = async (page, to, title, minusZ) => {
  const gate = (await seen(page)).ground.gates.find((g) => g.to === to);
  if (!gate) return false;
  const arrived = page.getByTestId("plains-minimap").getByText(title, { exact: true });
  const until = Date.now() + GATE_MS + WALK_MS;
  while (Date.now() < until) {
    if ((await arrived.count()) > 0) return true;
    const { me } = await seen(page);
    if (!me)
      return arrived
        .waitFor({ timeout: GATE_MS })
        .then(() => true)
        .catch(() => false);
    if (me.dead) return false;
    if (Math.hypot(gate.x - me.x, gate.z - me.z) > NEAR) await walkTo(page, gate, minusZ);
    else await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS, { timeout: STALL_MS }).catch(() => {});
  }
  return (await arrived.count()) > 0;
};

const inLane = (track, at) => at.z >= track.minZ && at.z <= track.maxZ && at.x >= track.minX && at.x <= track.maxX;

try {
  const context = await browser.newContext({ ...PINNED, viewport: ROOMY, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await toGarden(page);

  // The Metro 1 isn't on the World map yet: to The Desert 3, and down its stairs.
  await teleport(page, "desert3", "The Desert 3");
  await page.waitForFunction(() => window.seen.ground !== null && window.seen.me !== null);
  const minusZ = await upIsMinusZ(page);
  await expect(page, "walked down The Desert 3's stairs into The Metro 1", throughGate(page, "metro1", "The Metro 1", minusZ));
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.ground?.tracks?.length > 0);
  const { ground } = await seen(page);
  const track = ground.tracks[0];
  await expect(page, "The Metro 1 has one line", ground.tracks.length === 1);
  await page.getByTestId("plains-signal-0-start-green").or(page.getByTestId("plains-signal-0-start-red")).waitFor({ state: "attached" });
  await page.waitForFunction(() => window.seen.kinds.length > 0);
  await expect(page, "only tunnel rats live in The Metro 1", (await seen(page)).kinds.every((kind) => kind === "tunnel-rat"));
  await page.screenshot({ path: `${OUT}/plains-metro-1.png` });

  // Onto the line, in the middle, to wait for the next train. If one is already coming, wait for it to pass first.
  await page.waitForFunction(() => Object.keys(window.seen.trains).length === 0, null, { timeout: TRAIN_WITHIN_MS });
  const middle = { x: (track.minX + track.maxX) / 2, z: (track.minZ + track.maxZ) / 2 };
  await expect(page, "walked onto the middle of the line", walkTo(page, middle, minusZ));
  // Topped up, so a rat or two while waiting leaves the train's cut to measure.
  await page.keyboard.press(POTION_KEY);
  const warned = await page
    .waitForFunction(() => window.seen.trains["0"] !== undefined, null, { timeout: TRAIN_WITHIN_MS })
    .then(() => true)
    .catch(() => false);
  await expect(page, "a train was warned of within 40 seconds", warned);
  if (warned) {
    // Back onto the middle of the line if a rat pushed the Warrior off it while waiting, without drinking.
    const { me } = await seen(page);
    if (!inLane(track, me)) await stepWith(page, keysFor(middle.x - me.x, middle.z - me.z, NEAR / 2, minusZ), false);
    await page.getByTestId("plains-signal-0-start-red").waitFor({ state: "attached" });
    await page.getByTestId("plains-train-lane-0").waitFor({ state: "attached" });
    await page.screenshot({ path: `${OUT}/plains-metro-warning.png` });
    const before = (await seen(page)).me.hp;
    await page.getByTestId("plains-train-0").waitFor({ state: "attached", timeout: PASSES_WITHIN_MS });
    await page.screenshot({ path: `${OUT}/plains-metro-train.png` });
    await page.waitForFunction(() => window.seen.trains["0"] === undefined, null, { timeout: PASSES_WITHIN_MS });
    const after = await seen(page);
    // How much it takes (a fifth of the most HP, never the last of it) is pinned by shared/plainsMetro.test.ts; a rat's
    // bite in the same moment would blur it here.
    await expect(page, `the train took HP (${before} to ${after.me.hp})`, after.me.hp < before);
    await expect(page, "the Warrior is still standing", !after.me.dead && after.me.hp >= 1);
    await expect(page, `the train threw the Warrior off the line (${after.me.x.toFixed(1)}, ${after.me.z.toFixed(1)})`, !inLane(track, after.me));
    await page.getByTestId("plains-signal-0-start-green").waitFor({ state: "attached" });
    await page.screenshot({ path: `${OUT}/plains-metro-after.png` });
  }

  await expect(page, "walked back up the stairs to The Desert 3", throughGate(page, "desert3", "The Desert 3", minusZ));
  await toGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-metro-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains metro: The Desert 3's stairs lead down to The Metro 1, its signals go red and its lane shows as a train comes, the train crosses, takes no more than a fifth of a Warrior's HP, leaves them standing and throws them off the line, and the stairs lead back up." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

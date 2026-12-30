#!/usr/bin/env node
// The Metro 1 (docs/plains/plans/metro.md, build plan, 2): down The Desert 3's stairs at Lv. 66, the line's signals green,
// then red with the lane marked as a train comes, the train out of its tunnel and across, and a Warrior standing on the
// line run over: a fifth of their HP gone, never the last of it, and thrown off the track. Then back up the stairs.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysFor, teleport, toGarden, upIsMinusZ } from "../../lib/plainsBossCheck.mjs";
import { mapOf, standThroughGate, strayedFromLine } from "../../lib/plainsGateStand.mjs";
import { METRO_MAX_HP, METRO_PERSON, person } from "../../lib/sweepSeedData.mjs";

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
/** A train takes a fifth of the most HP (TRAIN_HURT_SHARE): 175 of the seeded Warrior's 875, more than a rat's bite. */
const TRAIN_CUT = Math.round(METRO_MAX_HP * 0.2);
/** How far before the train's moment the Warrior's last frame in the lane is looked for. */
const HIT_FRAMES_MS = 700;
/**
 * How long after the train the Warrior is looked for off the line. The room throws it at once, but the phone draws its
 * own fighter from its prediction and eases a correction under 1.5 units in over a while instead of jumping, so 700 ms
 * after the train it was still on the lane's edge (z 1.5 of a throw to 2.1) in one CI run of three on #967.
 */
const THROWN_MS = 2_500;
/** Drinks a Grand Elixir below this, but never while waiting for the train, so the train's cut is what's measured. */
const DRINK_BELOW_HP = 500;
const POTION_KEY = "1";

mkdirSync(OUT, { recursive: true });
const email = person(METRO_PERSON).email;
console.log(`signed in as ${email}`);

/** Keeps, from each frame the field draws, where the Warrior stands and its HP, the trains, and the map's ground. */
const traceFrames = () => {
  window.seen = { me: null, now: 0, hits: 0, trains: {}, kinds: [], ground: null, history: [], trainHits: [] };
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.ground = ground;
    seen.now = frame.now;
    if (seen.me && frame.me.hp < seen.me.hp) seen.hits++;
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead };
    seen.portalSince = frame.me.portalSince;
    // The last few seconds of frames, to read the train's hit from the frames either side of its moment.
    seen.history.push({ now: frame.now, x: frame.me.x, z: frame.me.z, hp: frame.me.hp });
    if (seen.history.length > 400) seen.history.shift();
    seen.trains = frame.trains ?? {};
    seen.kinds = frame.monsters.map((m) => m.kind);
    // Every train hit on the Warrior the phone has shown: its number (the hurt event's damage).
    for (const effect of frame.effects) if (effect.kind === "damage" && effect.mine && effect.train && !seen.trainHits.some((hit) => hit.id === effect.id)) seen.trainHits.push({ id: effect.id, damage: Number(effect.text) });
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

/** Walks to `to` on `on` (by `mapOf`), or on the map it starts on: false once a gate has taken the Warrior to another. */
const walkTo = async (page, to, minusZ, on) => {
  const map = on ?? mapOf(await seen(page));
  const until = Date.now() + WALK_MS;
  while (Date.now() < until) {
    const now = await seen(page);
    const { me } = now;
    if (!me || me.dead || mapOf(now) !== map) return false;
    const dx = to.x - me.x;
    const dz = to.z - me.z;
    if (Math.hypot(dx, dz) <= NEAR) return true;
    await stepWith(page, keysFor(dx, dz, NEAR / 2, minusZ));
  }
  return false;
};

/** Lets the room run on by a step, or STALL_MS if it has stopped. */
const roomStep = async (page) => page.waitForFunction((at) => window.seen.now >= at, (await seen(page)).now + STEP_MS, { timeout: STALL_MS }).catch(() => {});

/** Walks onto the gate to `to` and stands there until the map is `title`, walking back on if a rat knocks it off. */
const throughGate = async (page, to, title, minusZ) => {
  const gateIn = (now) => now.ground?.gates.find((g) => g.to === to);
  if (!gateIn(await seen(page))) return false;
  return standThroughGate({
    name: title,
    look: async () => {
      const now = await seen(page);
      return { me: now.me, gate: gateIn(now), map: mapOf(now), since: now.portalSince ?? null, now: now.now, hits: now.hits };
    },
    arrived: async () => (await page.getByTestId("plains-minimap").getByText(title, { exact: true }).count()) > 0,
    walkOn: (gate, map) => walkTo(page, gate, minusZ, map),
    stepOff: (gate) => stepWith(page, keysFor(-gate.x, -gate.z, 0.05, minusZ)),
    pause: () => roomStep(page),
    withinMs: GATE_MS + WALK_MS,
  });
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
  await expect(page, "only tunnel rats and pigeons live in The Metro 1, its mini boss a big rat", (await seen(page)).kinds.every((kind) => kind === "tunnel-rat" || kind === "pigeon" || kind === "big-tunnel-rat"));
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
    const { trains, trainHits: earlier } = await seen(page);
    const at = trains["0"];
    await page.getByTestId("plains-signal-0-start-red").waitFor({ state: "attached" });
    await page.getByTestId("plains-train-lane-0").waitFor({ state: "attached" });
    await page.screenshot({ path: `${OUT}/plains-metro-warning.png` });
    // By the middle of the line until the train comes, walking back to it (without drinking) whenever a rat knocks the Warrior away.
    while ((await seen(page)).now < at) {
      const { me } = await seen(page);
      if (strayedFromLine(track, me)) await stepWith(page, keysFor(middle.x - me.x, middle.z - me.z, 0.05, minusZ), false);
      else await page.waitForFunction((t) => window.seen.now >= t, (await page.evaluate(() => window.seen.now)) + STEP_MS / 3).catch(() => {});
    }
    await page.getByTestId("plains-train-0").waitFor({ state: "attached", timeout: PASSES_WITHIN_MS });
    await page.screenshot({ path: `${OUT}/plains-metro-train.png` });
    await page.waitForFunction(() => window.seen.trains["0"] === undefined, null, { timeout: PASSES_WITHIN_MS });
    // The hit itself: the room's hurt event for a train (`train: true`), as the phone shows it, for exactly a fifth of the
    // Warrior's most HP; standing in the lane just before the train's moment, and off the line after it.
    await page.waitForFunction(() => window.seen.trainHits.length > 0, null, { timeout: PASSES_WITHIN_MS }).catch(() => {});
    const { history, me } = await seen(page);
    const trainHits = (await seen(page)).trainHits.slice(earlier.length);
    const before = history.filter((f) => f.now < at && f.now >= at - HIT_FRAMES_MS).at(-1);
    // Off the line in some frame of the THROWN_MS after it: a rat can knock the Warrior back on later.
    await page.waitForFunction((t) => window.seen.now >= t, at + THROWN_MS).catch(() => {});
    const thrown = (await seen(page)).history.filter((f) => f.now > at && f.now <= at + THROWN_MS);
    const off = thrown.find((f) => !inLane(track, f));
    const last = thrown.at(-1);
    await expect(page, `the train hit the Warrior once (${trainHits.length} hits)`, trainHits.length === 1);
    // A fifth of the most HP, but never the last of it: rats may have worn the Warrior below 176 while it waited.
    const cut = before ? Math.min(TRAIN_CUT, before.hp - 1) : TRAIN_CUT;
    await expect(page, `the train took a fifth of the Warrior's ${METRO_MAX_HP} HP, ${TRAIN_CUT}, or all but 1 of ${before?.hp} (took ${trainHits[0]?.damage}, expected ${cut})`, trainHits[0]?.damage === cut);
    await expect(page, `the Warrior stood in the lane just before the train (${before?.x.toFixed(1)}, ${before?.z.toFixed(1)})`, before !== undefined && inLane(track, before));
    await expect(page, "the Warrior is still standing", !me.dead && me.hp >= 1);
    await expect(page, `the train threw the Warrior off the line (${off ? "off" : "still on it"} by ${THROWN_MS} ms; last at ${last?.x.toFixed(1)}, ${last?.z.toFixed(1)})`, off !== undefined);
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
console.log(failures.length === 0 ? "Plains metro: The Desert 3's stairs lead down to The Metro 1, its signals go red and its lane shows as a train comes, the train crosses, takes a fifth of the HP of a Warrior standing on the line, leaves them standing and throws them off it, and the stairs lead back up." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

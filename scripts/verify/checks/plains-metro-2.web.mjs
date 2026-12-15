#!/usr/bin/env node
// The Metro 2 (docs/plains/plans/metro.md, build plan, 3): a Lv. 68 Warrior the World puts back in The Metro 2, where
// the seed last saw it (it isn't on the World map yet). Two lines crossing with a signal at each end of both, tunnel
// rats and lamp moths about and a drain eel in each of the three grates; the eel by the first grate lunges out at the
// Warrior standing beside it and slides back in; and a train on the north-south line, warned of and passing, then one
// on the other line (they take turns). The run ends in The Metro 2, so the World keeps the fighter there for the next.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysFor, upIsMinusZ } from "../../lib/plainsBossCheck.mjs";
import { METRO_TWO_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-metro-2";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const ROOMY = { width: 900, height: 700 };
const STEP_MS = 150;
const WALK_MS = 45_000;
const NEAR = 0.45;
/** The two lines' trains come one after the other, 10 to 15 s apart: one on a given line within 40 s. */
const TRAIN_WITHIN_MS = 40_000;
/** The warning (TRAIN_WARN_MS) and the pass (TRAIN_PASS_MS), and some over. */
const PASSES_WITHIN_MS = 6_000;
/** An eel lunges at whoever is within 3 units of its grate (its move's triggerRange): this far west of it. */
const BY_THE_GRATE = 2;
/** It waits 2.5 to 4 s between lunges, and a rat or moth may knock the Warrior about: this long to see one. */
const LUNGE_WITHIN_MS = 15_000;
/** Its lunge, 2 s on the floor (`digs.upMs`), and the slide back in, with some over. */
const BACK_IN_MS = 10_000;
/** Out of its grate: further than this from it. Home again: within this. */
const OUT_OF_GRATE = 1;
const IN_GRATE = 0.2;
const DRINK_BELOW_HP = 500;
const POTION_KEY = "1";

mkdirSync(OUT, { recursive: true });
const email = person(METRO_TWO_PERSON).email;
console.log(`signed in as ${email}`);

/** Keeps, from each frame the field draws, where the Warrior stands and its HP, the trains, the monsters and the ground. */
const traceFrames = () => {
  window.seen = { me: null, now: 0, trains: {}, monsters: [], kinds: [], ground: null };
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.ground = ground;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead };
    seen.trains = frame.trains ?? {};
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, kind: m.kind, x: m.x, z: m.z }));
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

/** The eel by a grate: the drain eel nearest it, if one is within `within`. */
const eelBy = (monsters, drain, within) =>
  monsters
    .filter((m) => m.kind === "drain-eel")
    .map((m) => ({ ...m, off: Math.hypot(m.x - drain.x, m.z - drain.z) }))
    .filter((m) => m.off <= within)
    .sort((a, b) => a.off - b.off)[0];

/** Waits on the room's clock, holding the Warrior near `spot` (and drinking) while it does. */
const holdNear = async (page, spot, ms, minusZ, done) => {
  const until = (await seen(page)).now + ms;
  while ((await seen(page)).now < until) {
    const now = await seen(page);
    if (await done(now)) return true;
    if (Math.hypot(spot.x - now.me.x, spot.z - now.me.z) > NEAR * 2) await stepWith(page, keysFor(spot.x - now.me.x, spot.z - now.me.z, NEAR / 2, minusZ));
    else await page.waitForFunction((t) => window.seen.now >= t, now.now + STEP_MS).catch(() => {});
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
  // The World puts the Warrior back in The Metro 2, where the seed (first run) or the last run (every run after) left it.
  await page.goto(`${BASE}/world`);
  await page.getByTestId("plains-minimap").getByText("The Metro 2", { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.ground?.tracks?.length > 0 && window.seen.me !== null);
  const minusZ = await upIsMinusZ(page);
  const { ground } = await seen(page);
  await expect(page, `The Metro 2 has two lines, one each way (${ground.tracks.map((t) => t.along).join(", ")})`, ground.tracks.map((t) => t.along).join() === "x,z");
  for (const line of [0, 1]) await page.getByTestId(`plains-signal-${line}-start-green`).or(page.getByTestId(`plains-signal-${line}-start-red`)).waitFor({ state: "attached" });
  await expect(page, `The Metro 2 has three drain grates (${ground.drains.length})`, ground.drains.length === 3);
  await page.waitForFunction(() => window.seen.kinds.includes("drain-eel") && window.seen.kinds.length >= 3, null, { timeout: TIMEOUT_MS }).catch(() => {});
  const { kinds, monsters } = await seen(page);
  await expect(page, `rats, lamp moths and drain eels live in The Metro 2, nothing else (${kinds.join(", ")})`, ["tunnel-rat", "lamp-moth", "drain-eel"].every((kind) => kinds.includes(kind)) && kinds.every((kind) => ["tunnel-rat", "lamp-moth", "drain-eel"].includes(kind)));
  const eels = monsters.filter((m) => m.kind === "drain-eel");
  await expect(page, `an eel in each grate (${eels.length} eels)`, eels.length === 3 && ground.drains.every((drain) => eelBy(eels, drain, IN_GRATE)));
  await page.screenshot({ path: `${OUT}/plains-metro-2.png` });

  // Beside the first grate, for its eel to lunge out; then off out of its reach while it slides back in.
  const drain = ground.drains[0];
  const beside = { x: drain.x - BY_THE_GRATE, z: drain.z };
  await expect(page, "walked up beside the first drain grate", walkTo(page, beside, minusZ));
  const lunged = await holdNear(page, beside, LUNGE_WITHIN_MS, minusZ, (now) => eelBy(now.monsters, drain, 4)?.off > OUT_OF_GRATE);
  await expect(page, "the drain eel lunged out of its grate at the Warrior beside it", lunged);
  if (lunged) await page.screenshot({ path: `${OUT}/plains-metro-2-eel.png` });
  const away = { x: drain.x - 8, z: drain.z };
  const backIn = await holdNear(page, away, BACK_IN_MS, minusZ, (now) => eelBy(now.monsters, drain, IN_GRATE) !== undefined);
  await expect(page, "the eel slid back into its grate", backIn);

  // A train on the north-south line, then one on the other: they take turns.
  const warned = await page
    .waitForFunction(() => window.seen.trains["1"] !== undefined, null, { timeout: TRAIN_WITHIN_MS })
    .then(() => true)
    .catch(() => false);
  await expect(page, "a train on the north-south line was warned of within 40 seconds", warned);
  if (warned) {
    await page.getByTestId("plains-signal-1-start-red").waitFor({ state: "attached" });
    await page.getByTestId("plains-train-lane-1").waitFor({ state: "attached" });
    await page.screenshot({ path: `${OUT}/plains-metro-2-warning.png` });
    await page.getByTestId("plains-train-1").waitFor({ state: "attached", timeout: PASSES_WITHIN_MS });
    await page.screenshot({ path: `${OUT}/plains-metro-2-train.png` });
    await page.waitForFunction(() => window.seen.trains["1"] === undefined, null, { timeout: PASSES_WITHIN_MS });
    await expect(page, "the other line wasn't warned of while it passed", (await seen(page)).trains["0"] === undefined);
    const next = await page
      .waitForFunction(() => window.seen.trains["0"] !== undefined, null, { timeout: TRAIN_WITHIN_MS })
      .then(() => true)
      .catch(() => false);
    await expect(page, "then a train on the west-east line", next);
    if (next) {
      await page.getByTestId("plains-train-0").waitFor({ state: "attached", timeout: PASSES_WITHIN_MS });
      await page.screenshot({ path: `${OUT}/plains-metro-2-train-across.png` });
    }
  }
  // Ends here, in The Metro 2, so the World keeps the fighter here for the next run.
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-metro-2-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains metro 2: The Metro 2 has two crossing lines with their signals, rats, lamp moths and an eel in each of three drain grates; an eel lunges out at a Warrior beside its grate and slides back in; the two lines' trains take turns." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

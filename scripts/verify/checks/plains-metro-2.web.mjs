#!/usr/bin/env node
// The Metro 2 (docs/plains/plans/metro.md, build plan, 3): a Lv. 68 Warrior the World puts back in The Metro 2, where
// the seed last saw it (it isn't on the World map yet). Two lines crossing with a signal at each end of both, tunnel
// rats and lamp moths about and a drain eel in each of the three grates; the eel by the first grate lunges out at the
// Warrior standing beside it and slides back in; and a train on the north-south line, warned of and passing, then one
// on the other line (they take turns). A lamp moth flutters in a loop round a platform lamp. Then through the train's
// doors on the west gate, which close round the Warrior as it waits, to The Metro 1, and back through its doors (a Lv.
// 68 Warrior can't go on to The Metro 3). The run ends in The Metro 2, so the World keeps the fighter there for the
// next.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysFor, upIsMinusZ } from "../../lib/plainsBossCheck.mjs";
import { doorsOpen, mapOf, standThroughGate } from "../../lib/plainsGateStand.mjs";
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
/** A step of the room that takes longer than this has stalled. */
const STALL_MS = 2_000;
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
/** A moth at a lamp loops round it LAMP_HOVER (2) out: within this of it all the while, watched this long. */
const ROUND_A_LAMP = 2.4;
const MOTH_WATCH_MS = 8_000;
/** How far round its lamp it must go one way in that time (a loop is about 8 s at its pace): a quarter at least. */
const MOTH_TURNS = Math.PI / 2;
/** A moth this far from the Warrior isn't after it. */
const MOTH_CLEAR = 6;
/** The doors slide shut over the first 1.2 s of a gate's 1.5 s wait: proved and pictured once no more open than this. */
const DOORS_NEARLY_SHUT = 0.25;
/** The walk to a gate, its wait and the trip through, with a bump or two off its pad. */
const THROUGH_MS = 65_000;

const POTION_KEY = "1";

mkdirSync(OUT, { recursive: true });
const email = person(METRO_TWO_PERSON).email;
console.log(`signed in as ${email}`);

/** Keeps, from each frame the field draws, where the Warrior stands and its HP, the trains, the monsters and the ground. */
const traceFrames = () => {
  window.seen = { me: null, now: 0, hits: 0, trains: {}, monsters: [], kinds: [], ground: null };
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.ground = ground;
    seen.now = frame.now;
    if (seen.me && frame.me.hp < seen.me.hp) seen.hits++;
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead };
    seen.trains = frame.trains ?? {};
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, kind: m.kind, x: m.x, z: m.z }));
    seen.portalSince = frame.me.portalSince;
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
  await page.waitForFunction(() => ["tunnel-rat", "lamp-moth", "drain-eel"].every((kind) => window.seen.kinds.includes(kind)), null, { timeout: TIMEOUT_MS }).catch(() => {});
  const { kinds, monsters } = await seen(page);
  await expect(page, `rats, lamp moths and drain eels live in The Metro 2, besides mop buckets and its mini boss, nothing else (${kinds.join(", ")})`, ["tunnel-rat", "lamp-moth", "drain-eel"].every((kind) => kinds.includes(kind)) && kinds.every((kind) => ["tunnel-rat", "lamp-moth", "drain-eel", "mop-bucket", "big-lamp-moth"].includes(kind)));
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

  // A lamp moth away from the Warrior, at a lamp: it goes round and round it, one way.
  /** On by a step of the room's clock. */
  const nextStep = async () => page.waitForFunction((t) => window.seen.now >= t, (await seen(page)).now + STEP_MS);
  const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  await expect(page, `The Metro 2 has eight platform lamps (${ground.lamps.length})`, ground.lamps.length === 8);
  const atLamp = async () => {
    const now = await seen(page);
    for (const moth of now.monsters.filter((m) => m.kind === "lamp-moth" && near(m, now.me) > MOTH_CLEAR)) {
      const lamp = ground.lamps.find((l) => near(l, moth) <= ROUND_A_LAMP);
      if (lamp) return { id: moth.id, lamp };
    }
    return null;
  };
  let watched = null;
  for (let until = Date.now() + TRAIN_WITHIN_MS; !watched && Date.now() < until; ) {
    watched = await atLamp();
    if (!watched) await nextStep();
  }
  await expect(page, "a lamp moth came to a lamp away from the Warrior", watched !== null);
  if (watched) {
    const { lamp } = watched;
    const angleOf = (m) => Math.atan2(m.x - lamp.x, m.z - lamp.z);
    let was = null;
    let turned = 0;
    let strayed = false;
    const until = (await seen(page)).now + MOTH_WATCH_MS;
    while ((await seen(page)).now < until) {
      const moth = (await seen(page)).monsters.find((m) => m.id === watched.id);
      if (!moth) break;
      if (near(moth, lamp) > ROUND_A_LAMP) strayed = true;
      const angle = angleOf(moth);
      if (was !== null) turned += Math.atan2(Math.sin(angle - was), Math.cos(angle - was));
      was = angle;
      await nextStep();
    }
    await expect(page, "the moth kept round its lamp", !strayed);
    await expect(page, `the moth went round its lamp one way (${turned.toFixed(2)} rad)`, Math.abs(turned) >= MOTH_TURNS);
    await page.screenshot({ path: `${OUT}/plains-metro-2-moth.png` });
  }

  // Through the train's doors on the west gate to The Metro 1, and back through The Metro 1's.
  const through = async (to, name, from) => {
    const gate = (await seen(page)).ground.gates.find((g) => g.to === to);
    await expect(page, `the gate to ${name} is a train's doorway`, page.getByTestId("plains-train-doorway").first().isVisible());
    const arrived = page.getByTestId("plains-minimap").getByText(name, { exact: true });
    let closed = false;
    const taken = await standThroughGate({
      name,
      look: async () => {
        const now = await seen(page);
        return { me: now.me, gate: now.ground?.gates.find((g) => g.to === to), map: mapOf(now), since: now.portalSince ?? null, now: now.now, hits: now.hits };
      },
      arrived: async () => (await arrived.count()) > 0,
      walkOn: (at, map) => walkTo(page, at, minusZ, map),
      stepOff: (at) => stepWith(page, keysFor(-at.x, -at.z, 0.05, minusZ)),
      pause: async () => page.waitForFunction((t) => window.seen.now >= t, (await seen(page)).now + STEP_MS, { timeout: STALL_MS }).catch(() => {}),
      // The doors nearly shut, during the Warrior's own wait. A bump off the pad opens them again. A bite on it starts
      // the wait over, and the page may then leave them open (RESTARTED_MS in trainDoors.ts): not this wait's.
      onWait: async () => {
        closed = false;
        const since = (await seen(page)).portalSince ?? null;
        if (since === null) return false;
        const boxes = await page
          .waitForFunction(
            ([nearly, began]) => {
              const now = window.seen.portalSince ?? null;
              if (now !== began) return "ended";
              const doors = document.querySelector('[data-testid="plains-train-doors"]');
              if (!doors || doors.children.length !== 2) return null;
              const box = (el) => (({ left, right, width }) => ({ left, right, width }))(el.getBoundingClientRect());
              const [doorway, left, right] = [doors, ...doors.children].map(box);
              return right.left - left.right <= nearly * doorway.width ? { doorway, doors: [left, right] } : null;
            },
            [DOORS_NEARLY_SHUT, since],
            { timeout: STALL_MS },
          )
          .then((found) => found.jsonValue())
          .catch(() => null);
        if (!boxes || boxes === "ended") return false;
        closed = doorsOpen(boxes.doorway, boxes.doors) <= DOORS_NEARLY_SHUT;
        await page.screenshot({ path: `${OUT}/plains-metro-2-doors-to-${to}.png` });
        return closed;
      },
      withinMs: THROUGH_MS,
    });
    await expect(page, `the doors to ${name} slid at least three-quarters shut as the Warrior waited`, closed);
    await expect(page, `the train's doors took the Warrior to ${name}`, taken);
    if (!taken || !gate) throw new Error(`the Warrior never reached ${name}`);
    // The room's frames are the new map's: its gates lead back.
    await page.waitForFunction((map) => window.seen.ground?.gates?.some((g) => g.to === map), from);
  };
  await through("metro1", "The Metro 1", "metro2");
  await through("metro2", "The Metro 2", "metro1");
  // Ends here, in The Metro 2, so the World keeps the fighter here for the next run.
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-metro-2-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains metro 2: The Metro 2 has two crossing lines with their signals, rats, lamp moths and an eel in each of three drain grates; an eel lunges out at a Warrior beside its grate and slides back in; the two lines' trains take turns; a moth loops round a lamp; the train's doors slide at least three-quarters shut as the Warrior waits, to The Metro 1 and back." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

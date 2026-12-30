#!/usr/bin/env node
// The Metro 3 (docs/plains/plans/metro.md, build plan, 3): a Lv. 71 Warrior the World puts back in The Metro 3, where
// the seed last saw it (it isn't on the World map yet). One live line with a signal at each end, a siding either side
// with two carriages parked on each (solid), track crickets and rust centipedes about and a drain eel in each of the
// four grates; a train on the line, warned of and passing; a cricket chirps standing between leaps; then a cricket
// leaps at the Warrior. The run ends in The
// Metro 3, so the World keeps the fighter there for the next.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysFor, upIsMinusZ } from "../../lib/plainsBossCheck.mjs";
import { arrowKeys, headFor, pathTo } from "../../lib/plainsWalk.mjs";
import { METRO_THREE_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-metro-3";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const ROOMY = { width: 900, height: 700 };
const STEP_MS = 150;
const WALK_MS = 45_000;
const NEAR = 0.45;
/** How far in from the gate the Warrior waits: a way round (plainsWalk.mjs) never goes nearer a gate than its GATE_CLEAR. */
const WAY_IN_CLEAR = 3;
/** One line: a train every 20 to 30 s (TRAIN_GAP_MS), so one within 40 s. */
const TRAIN_WITHIN_MS = 40_000;
/** The warning (TRAIN_WARN_MS) and the pass (TRAIN_PASS_MS), and some over. */
const PASSES_WITHIN_MS = 6_000;
/** A cricket leaps at whoever is 2 to 5 units off (its move's minRange and triggerRange), every 3 to 5 s. */
const LEAP_WITHIN_MS = 45_000;
/** A cricket left alone wanders and stands 1 to 3.5 s between legs, chirping every 1.5 s standing: this long to walk up to one and see it. */
const CHIRP_WITHIN_MS = 45_000;
/** Near enough that a cricket and its marks are on screen, too far to touch it: nothing chases until struck. */
const WATCH_FROM = 4;
const WATCH_MS = 1_000;
/** Close enough to strike a cricket. */
const STRIKE_FROM = 1.8;
const STRIKE_MS = 600;
/** Steps back after a strike, about 3 units at the Warrior's walk. */
const BACK_OFF_STEPS = 5;
/** After a strike, a leap within its gap (3 to 5 s) and wind-up. */
const LEAP_AFTER_STRIKE_MS = 7_000;
const IN_GRATE = 0.2;
/** A lunge (its wind-up, flight and 2 s on the floor) and the slide home, a few times over. */
const EELS_HOME_WITHIN_MS = 15_000;
const DRINK_BELOW_HP = 500;
const POTION_KEY = "1";
const KINDS = ["track-cricket", "rust-centipede", "drain-eel"];

mkdirSync(OUT, { recursive: true });
const email = person(METRO_THREE_PERSON).email;
console.log(`signed in as ${email}`);

/**
 * Keeps, from each frame the field draws, where the Warrior stands and its HP, the trains, the monsters (and any that has
 * leapt), the ground, and which grates have had an eel in them (`eelIn`, by the grate's place in `ground.drains`).
 */
const traceFrames = (inGrate) => {
  window.seen = { me: null, now: 0, trains: {}, monsters: [], kinds: [], ground: null, leapt: [], eelIn: [] };
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.ground = ground;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead };
    seen.trains = frame.trains ?? {};
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, kind: m.kind, x: m.x, z: m.z, move: m.move?.kind ?? null }));
    for (const m of frame.monsters) if (m.move?.kind === "leap" && !seen.leapt.includes(m.id)) seen.leapt.push(m.id);
    for (const m of frame.monsters) if (!seen.kinds.includes(m.kind)) seen.kinds.push(m.kind);
    for (const [i, drain] of (ground.drains ?? []).entries())
      if (!seen.eelIn.includes(i) && frame.monsters.some((m) => m.kind === "drain-eel" && Math.hypot(m.x - drain.x, m.z - drain.z) <= inGrate)) seen.eelIn.push(i);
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

/**
 * A step toward `to`, round the parked carriages: walking straight at a cricket behind one, the Warrior stood against it
 * or slid along it for as long as the cricket stayed there.
 */
const stepToward = async (page, { ground, me }, to, near, minusZ) => {
  const way = pathTo(ground, me, to, { near });
  const head = way ? headFor(ground, way) : to;
  await stepWith(page, arrowKeys(head.x - me.x, head.z - me.z, minusZ));
};

const walkTo = async (page, to, minusZ) => {
  const until = Date.now() + WALK_MS;
  while (Date.now() < until) {
    const now = await seen(page);
    if (!now.me || now.me.dead) return false;
    if (Math.hypot(to.x - now.me.x, to.z - now.me.z) <= NEAR) return true;
    await stepToward(page, now, to, NEAR, minusZ);
  }
  return false;
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: ROOMY, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames, IN_GRATE);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  // The World puts the Warrior back in The Metro 3, where the seed (first run) or the last run (every run after) left it.
  await page.goto(`${BASE}/world`);
  await page.getByTestId("plains-minimap").getByText("The Metro 3", { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.ground?.tracks?.length > 0 && window.seen.me !== null);
  const minusZ = await upIsMinusZ(page);
  const { ground } = await seen(page);
  await expect(page, `The Metro 3 has one live line across (${ground.tracks.map((t) => t.along).join(", ")})`, ground.tracks.map((t) => t.along).join() === "x");
  await page.getByTestId("plains-signal-0-start-green").or(page.getByTestId("plains-signal-0-start-red")).waitFor({ state: "attached" });
  // The four carriages are the room's blocks: solid, each beside the line, none on it.
  const line = ground.tracks[0];
  const carriages = ground.blocks.filter((block) => block.shape === "box");
  await expect(page, `four parked carriages, none on the line (${carriages.length})`, carriages.length === 4 && carriages.every((c) => c.maxZ < line.minZ || c.minZ > line.maxZ));
  await expect(page, `The Metro 3 has four drain grates (${ground.drains.length})`, ground.drains.length === 4);
  await expect(page, "The Metro 3 has stairs up to The Cloudtop 1 on its south platform", await page.getByTestId("plains-minimap-portal-cloudtop").waitFor({ state: "attached" }).then(() => ground.gates.some((gate) => gate.to === "cloudtop" && gate.side === "S"), () => false));
  await page.waitForFunction((kinds) => kinds.every((kind) => window.seen.kinds.includes(kind)), KINDS, { timeout: TIMEOUT_MS }).catch(() => {});
  const { kinds, monsters } = await seen(page);
  await expect(page, `crickets, centipedes and drain eels live in The Metro 3, and its mini boss, nothing else (${kinds.join(", ")})`, KINDS.every((kind) => kinds.includes(kind)) && kinds.every((kind) => kind === "big-track-cricket" || KINDS.includes(kind)));
  const eels = monsters.filter((m) => m.kind === "drain-eel");
  // Each at some moment, not all at once: one near the Warrior lunges out of its grate and is back within about 3 s, and
  // a run starts where the last one ended (1 of 20 runs, 25 Dec).
  const inEach = await page.waitForFunction((grates) => window.seen.eelIn.length === grates, ground.drains.length, { timeout: EELS_HOME_WITHIN_MS }).then(() => true, () => false);
  await expect(page, `an eel in each grate (${eels.length} eels, in grates ${(await seen(page)).eelIn.join(", ")})`, eels.length === 4 && inEach);
  await page.screenshot({ path: `${OUT}/plains-metro-3.png` });

  // A train first, while nothing chases the Warrior (a monster here chases only once struck): back to the platform by the
  // way in, off the line.
  await expect(page, "walked back to the way in", walkTo(page, { x: ground.gates[0].x + WAY_IN_CLEAR, z: ground.gates[0].z }, minusZ));
  const trainBy = (await seen(page)).now + TRAIN_WITHIN_MS;
  while ((await seen(page)).trains["0"] === undefined && (await seen(page)).now < trainBy && !(await seen(page)).me.dead) await stepWith(page, []);
  const warned = (await seen(page)).trains["0"] !== undefined;
  await expect(page, "a train on the line was warned of within 40 seconds", warned);
  if (warned) {
    await page.getByTestId("plains-signal-0-start-red").waitFor({ state: "attached" });
    await page.getByTestId("plains-train-lane-0").waitFor({ state: "attached" });
    await page.screenshot({ path: `${OUT}/plains-metro-3-warning.png` });
    await page.getByTestId("plains-train-0").waitFor({ state: "attached", timeout: PASSES_WITHIN_MS });
    await page.screenshot({ path: `${OUT}/plains-metro-3-train.png` });
  }
  await page.waitForFunction(() => window.seen.trains["0"] === undefined, null, { timeout: PASSES_WITHIN_MS }).catch(() => {});

  // A cricket chirping, standing between legs of its wander (nothing has struck one yet, so none chases).
  // Showing (each cricket's marks are always there, drawn clear between chirps) and on screen: one of its arcs inside
  // the window, pictured at once (a chirp shows for under half a second).
  // One person has 5 crickets on this whole map, often none by the way in: up to the nearest, as a player would go.
  const chirping = () =>
    [...document.querySelectorAll('[data-testid="plains-chirp"]')].some(
      (marks) =>
        Number(getComputedStyle(marks).opacity) > 0.5 &&
        [...marks.children].some((arc) => {
          const box = arc.getBoundingClientRect();
          return box.width > 0 && box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight;
        }),
    );
  const nearestCricket = (now) =>
    now.monsters
      .filter((m) => m.kind === "track-cricket")
      .sort((a, b) => Math.hypot(a.x - now.me.x, a.z - now.me.z) - Math.hypot(b.x - now.me.x, b.z - now.me.z))[0];
  // By the wall clock, here and for the leap: the field's own clock stops if the room does, and neither would end.
  const chirpBy = Date.now() + CHIRP_WITHIN_MS;
  let chirped = false;
  while (!chirped && Date.now() < chirpBy && !(await seen(page)).me.dead) {
    const now = await seen(page);
    const cricket = nearestCricket(now);
    const way = cricket && Math.hypot(cricket.x - now.me.x, cricket.z - now.me.z) > WATCH_FROM ? pathTo(ground, now.me, cricket, { near: WATCH_FROM }) : null;
    if (way) {
      const head = headFor(ground, way);
      await stepWith(page, arrowKeys(head.x - now.me.x, head.z - now.me.z, minusZ));
      chirped = await page.evaluate(chirping);
    } else {
      chirped = await page
        .waitForFunction(chirping, null, { timeout: WATCH_MS, polling: 50 })
        .then(() => true)
        .catch(() => false);
    }
  }
  await expect(page, "a track cricket chirped standing between leaps", chirped);
  if (chirped) await page.screenshot({ path: `${OUT}/plains-metro-3-chirp.png` });

  // Then a cricket's leap, last, so the crickets it strikes chase the Warrior only for the end of the run (with a melee
  // leap as well as their touch, a 40 s train wait among them beat it in CI on #976). A cricket only leaps at whoever it
  // chases, so: up to the nearest one, strike it, and step back (it leaps at any range up to its triggerRange).
  const until = Date.now() + LEAP_WITHIN_MS;
  let leapt = false;
  while (!leapt && Date.now() < until) {
    const now = await seen(page);
    if (now.leapt.length > 0) {
      leapt = true;
      break;
    }
    const cricket = nearestCricket(now);
    if (!cricket) {
      await page.waitForFunction((t) => window.seen.now >= t, now.now + STEP_MS).catch(() => {});
      continue;
    }
    const dx = cricket.x - now.me.x;
    const dz = cricket.z - now.me.z;
    const off = Math.hypot(dx, dz);
    if (off > STRIKE_FROM) await stepToward(page, now, cricket, STRIKE_FROM, minusZ);
    else {
      // Strike it, then back off the way it came at us.
      await page.keyboard.down("Space");
      await page.waitForFunction((t) => window.seen.now >= t, now.now + STRIKE_MS).catch(() => {});
      await page.keyboard.up("Space");
      for (let step = 0; step < BACK_OFF_STEPS && (await seen(page)).leapt.length === 0; step++) await stepWith(page, keysFor(-dx, -dz, NEAR / 2, minusZ));
      await page.waitForFunction(() => window.seen.leapt.length > 0, null, { timeout: LEAP_AFTER_STRIKE_MS }).catch(() => {});
    }
  }
  if (leapt) await page.screenshot({ path: `${OUT}/plains-metro-3-leap.png` });
  await expect(page, "a track cricket leapt at the Warrior", leapt);
  await expect(page, "the Warrior is still standing at the end (it drank while monsters chased it)", (await seen(page)).me.dead === false);

  // Ends here, in The Metro 3, so the World keeps the fighter here for the next run.
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-metro-3-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains metro 3: The Metro 3 has one live line with its signals, four parked carriages, crickets, centipedes and an eel in each of four drain grates; a train is warned of and passes; a cricket leaps at the Warrior." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

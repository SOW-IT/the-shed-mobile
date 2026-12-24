#!/usr/bin/env node
// The Mage's Ultimate, the Arcane Beam (Daniel, 15 Dec 2026: "fix the magic beam ultimate for mage making mobs sometimes
// not get knocked back when they should, and teleporting towards the player even though they are taking damage over
// time"; shared/plainsBeam.test.ts and src/world/plains/beamDrawn.test.ts have the rules). A seeded Lv. 35 Mage with a
// full meter lines up on a monster in The Ruins 3 (mummies and stone golems: they live through much of the beam, and none
// charges: in The Mountains 1 a goat's charge knocked the Mage off the line just before the cast, and the beam found
// nothing, 1 run in 3 on #973's CI) and casts it, standing still for the 8 s it lasts:
//  - the Ultimate button reads "Arcane Beam, active";
//  - no monster the beam has held is drawn coming at the Mage faster than one walks, during the beam or as it ends
//    (before the fix one was drawn held still, then slid a unit or more toward the Mage when the beam ended);
//  - a monster it held is drawn further off by the end than when the beam first reached it.
// It records a video of the page (plains-arcane-beam.webm). Casting spends the meter, so each run signs in as the next
// of BEAM_PEOPLE.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { BEAM_PEOPLE, person } from "../../lib/sweepSeedData.mjs";
import { panInto } from "../../lib/plainsBossCheck.mjs";
import { lineUp } from "../../lib/plainsLineUp.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-arcane-beam";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
// The beam (BEAM in shared/plainsUltimates.ts): 8 s, 4.5 long, 0.6 each side, from 0.2 behind the Mage.
const BEAM_MS = 8000;
const REACH = 4.5;
const HALF_WIDTH = 0.6;
// Line up well inside it, so the monster is held from the first tick.
const AHEAD = { min: 1.5, max: 2.8 };
const SIDE = 0.3;
// Ground behind it to be pushed over: against the map's edge it can't end further off.
const ROOM = 1;
// A monster in its first second (SPAWN_MS in shared/plains.ts) can't be hit.
const SPAWN_MS = 1000;
/** The Mage drinks one of the seed's Grand elixirs under this much HP while lining up. */
const DRINK_BELOW = 200;
// Held: in the beam's lane for this long (more than a tick, 250 ms), as the phone drew it.
const HELD_MS = 400;
// Over any WINDOW_MS, a monster the beam held may come no nearer than a walking one can, with room to spare: the
// Ruins' monsters walk about 1 a second (0.15 in 150 ms; a mountain goat mid-bound covers 0.39, which the check allowed
// for when it ran in The Mountains). The phone's old slide back to where the room had a monster was 0.6 to 2.9 in 150 ms
// (src/world/plains/beamDrawn.test.ts on the old code).
const WINDOW_MS = 150;
const MOST_CLOSER = 0.55;
// Watched this long after the beam ends: the old slide came about 300 ms after its last tick.
const AFTER_MS = 1000;

mkdirSync(OUT, { recursive: true });
const RUNS = `${OUT}/.plains-arcane-beam-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= BEAM_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: the seed has ${BEAM_PEOPLE.length} Arcane Beam Mages, one a run, and each has spent their meter now. Seed again and delete ${RUNS}, or pass a new --out, for more runs.`);
  process.exit(1);
}
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

// Keeps what each frame drew: where the Mage and the monsters stand (for lineUp), and, once `window.taping` is set,
// every frame's Mage and monsters, on the room's clock.
const traceFrames = () => {
  window.seen = { me: null, monsters: [], now: 0 };
  window.tape = [];
  window.taping = false;
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z, heading: frame.me.heading, hp: frame.me.hp, dead: frame.me.dead };
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, x: m.x, z: m.z, bornAt: m.bornAt }));
    seen.now = frame.now;
    if (window.taping) window.tape.push({ now: frame.now, me: seen.me, monsters: seen.monsters.map(({ id, x, z }) => ({ id, x, z })) });
  };
};

const signIn = async () => {
  const context = await browser.newContext({ ...PINNED, viewport: WIDE, deviceScaleFactor: 2, recordVideo: { dir: OUT, size: WIDE } });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(BEAM_PEOPLE[run]).email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) await backToGarden(page);
  return page;
};
const intoRuins3 = async (page) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await panInto(page, "world-map-spot-ruins3");
  await page.getByTestId("world-map-spot-ruins3").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
};
const backToGarden = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};

/** Whether `m` stands in the beam cast from `me` along its heading (facing x = sin, z = cos, as the room's). */
const inLane = (me, m) => {
  const dir = { x: Math.sin(me.heading), z: Math.cos(me.heading) };
  const dx = m.x - me.x;
  const dz = m.z - me.z;
  const along = dx * dir.x + dz * dir.z;
  return along >= -0.2 && along <= REACH && Math.abs(dx * dir.z - dz * dir.x) <= HALF_WIDTH;
};

/**
 * From the frames taped over the beam: each monster the beam held, the most it came nearer the Mage over any
 * WINDOW_MS, and how far off it was drawn when first held and at the end.
 */
const judge = (tape, castAt) => {
  const byMonster = new Map();
  for (const frame of tape)
    for (const m of frame.monsters) {
      const away = Math.hypot(m.x - frame.me.x, m.z - frame.me.z);
      const lane = frame.now <= castAt + BEAM_MS && inLane(frame.me, m);
      byMonster.set(m.id, [...(byMonster.get(m.id) ?? []), { now: frame.now, away, lane }]);
    }
  const held = [];
  for (const [id, frames] of byMonster) {
    let since = null;
    let reached = null;
    let first = null;
    let worst = 0;
    for (const [n, frame] of frames.entries()) {
      if (frame.lane && since === null) reached = frame;
      since = frame.lane ? (since ?? frame.now) : frame.now > castAt + BEAM_MS ? since : null;
      if (since === null || frame.now - since < HELD_MS) continue;
      // From where the beam reached it: by HELD_MS later it may have pushed it most of its way (3.02 to 3.11, #1039's CI).
      first ??= reached;
      const later = frames.slice(n + 1).find((next) => next.now >= frame.now + WINDOW_MS);
      if (later) worst = Math.max(worst, frame.away - later.away);
    }
    if (first) held.push({ id, worst, from: first.away, to: frames.at(-1).away });
  }
  return held;
};

try {
  const page = await signIn();
  await intoRuins3(page);
  await page.getByTestId("plains-ultimate-full").waitFor({ state: "attached" });
  await expect(page, "the Ultimate button names the Arcane Beam, ready", page.getByLabel("Arcane Beam, ready", { exact: true }).count().then((n) => n === 1));
  await expect(page, "a monster to burn comes in line", lineUp(page, "ruins3", { side: SIDE, ahead: AHEAD, spawnMs: SPAWN_MS, drinkBelow: DRINK_BELOW, room: ROOM }).then((way) => way !== null));
  await page.evaluate(() => {
    window.tape = [];
    window.taping = true;
  });
  await page.keyboard.press("t");
  const castAt = await page.evaluate(() => window.seen.now);
  await expect(page, "the Ultimate button reads Arcane Beam, active", page.getByLabel("Arcane Beam, active", { exact: true }).waitFor({ state: "attached", timeout: 5000 }).then(() => true, () => false));
  await page.waitForFunction((at) => window.seen.now >= at, castAt + BEAM_MS / 2, { timeout: BEAM_MS + 10_000 });
  await page.screenshot({ path: `${OUT}/plains-arcane-beam-1-burning.png` });
  await page.waitForFunction((at) => window.seen.now >= at, castAt + BEAM_MS + AFTER_MS, { timeout: BEAM_MS + AFTER_MS + 10_000 });
  await page.screenshot({ path: `${OUT}/plains-arcane-beam-2-after.png` });
  const tape = await page.evaluate(() => {
    window.taping = false;
    return window.tape;
  });
  const held = judge(tape, castAt);
  const said = held.map((m) => `#${m.id} ${m.from.toFixed(2)} to ${m.to.toFixed(2)}, nearer by up to ${m.worst.toFixed(2)}`).join("; ") || "none";
  await expect(page, `the beam held a monster (${said})`, held.length > 0);
  await expect(page, `no monster the beam held is drawn coming at the Mage more than ${MOST_CLOSER} in ${WINDOW_MS} ms (${said})`, held.every((m) => m.worst <= MOST_CLOSER));
  await expect(page, `a monster the beam held ends further off than where it first held it (${said})`, held.some((m) => m.to > m.from + 0.2));
  console.log(`  held: ${said}`);
  writeFileSync(`${OUT}/plains-arcane-beam-held.txt`, `${said}\n`);
  // Leave the map, so the next check's sign-in starts from the Garden.
  await backToGarden(page);
  const video = page.video();
  await page.close();
  await video?.saveAs(`${OUT}/plains-arcane-beam.webm`);
  await video?.delete();
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-arcane-beam-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Arcane Beam: active, the monsters it holds pushed back, none drawn coming at the Mage." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

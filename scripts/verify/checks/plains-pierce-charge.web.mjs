#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-pierce-charge";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PIERCE_PERSON = 42;
const RING = "plains-skill-q";
const BRIEF_MS = 360;
const FULL_MS = 700;
const FULL_REACH = 4;
const FLOOR_REACH = 1.6;
const PIERCE_MIN_MS = 300;
const PIERCE_FULL_MS = 600;
const reachFor = (held) => FLOOR_REACH + (FULL_REACH - FLOOR_REACH) * Math.min(1, Math.max(0, (held - PIERCE_MIN_MS) / (PIERCE_FULL_MS - PIERCE_MIN_MS)));

// The Plains 1's gates and edges (NEAR_GATE, FAR_GATE and MAP_BOUNDS in shared/plains.ts; plainsPierceNumbers.test.mjs
// keeps them the same). You arrive 1.7 from the near gate, whose pad reaches 0.8, and a snail's bump is 1. A fighter
// who turned and charged on the pad was taken home to the Garden as it lunged, and the check waited a minute for The
// Plains (run 48947582552, 12 Dec 2026). From there the map's edge also cut the lunge to 2.32 of its 4 units.
const GATES = [{ x: -10.6, z: 7.6 }, { x: 10.6, z: -7.4 }];
const BOUNDS = { minX: -11.4, maxX: 11.4, minZ: -8, maxZ: 9.3 };
// The pad and a bump, with a little to spare.
const GATE_CLEAR = 2.2;

mkdirSync(OUT, { recursive: true });
const email = person(PIERCE_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const traceFrames = () => {
  window.pierceSeen = { last: null, learned: [], monsters: [], trails: [] };
  window.plainsTrace = (frame) => {
    const seen = window.pierceSeen;
    seen.learned = frame.skills.learned;
    if (frame.skills.charging !== null) seen.chargedAt = frame.skills.charging;
    seen.last = { now: frame.now, x: frame.me.x, z: frame.me.z, heading: frame.me.heading, charging: frame.skills.charging, hp: frame.me.hp };
    seen.monsters = frame.monsters.map((m) => ({ x: m.x, z: m.z }));
    for (const effect of frame.effects) {
      if (effect.kind !== "trail" || effect.skill !== "pierce" || seen.trails.some((t) => t.at === effect.at)) continue;
      // Your HP from the frame the trail first shows in, before any screenshot can let a later hit into it (CodeRabbit on #880).
      seen.trails.push({ at: effect.at, from: effect.from, to: effect.to, length: Math.hypot(effect.to.x - effect.from.x, effect.to.z - effect.from.z), hp: frame.me.hp });
    }
  };
};

const WAYS = { ArrowRight: { x: 1, z: 0 }, ArrowUp: { x: 0, z: -1 }, ArrowDown: { x: 0, z: 1 }, ArrowLeft: { x: -1, z: 0 } };
const OPPOSITE = { ArrowRight: "ArrowLeft", ArrowLeft: "ArrowRight", ArrowUp: "ArrowDown", ArrowDown: "ArrowUp" };

const clearWay = ({ keys, ways, reach, gates, bounds, clear }) => {
  const seen = window.pierceSeen;
  if (seen.last === null) return null;
  // The whole lunge fits in the map, and neither it nor a bump at its end reaches a gate.
  const fits = (way) => {
    const end = { x: seen.last.x + way.x * reach, z: seen.last.z + way.z * reach };
    if (end.x < bounds.minX || end.x > bounds.maxX || end.z < bounds.minZ || end.z > bounds.maxZ) return false;
    return gates.every((gate) => {
      const along = Math.min(reach, Math.max(0, (gate.x - seen.last.x) * way.x + (gate.z - seen.last.z) * way.z));
      return Math.hypot(seen.last.x + way.x * along - gate.x, seen.last.z + way.z * along - gate.z) >= clear;
    });
  };
  const open = (way) =>
    !seen.monsters.some((m) => {
      const dx = m.x - seen.last.x;
      const dz = m.z - seen.last.z;
      const along = dx * way.x + dz * way.z;
      return along > -0.5 && along < reach + 1.5 && Math.abs(dx * way.z - dz * way.x) < 1.4;
    });
  return keys.find((key) => fits(ways[key]) && open(ways[key])) ?? null;
};

/** Walks off sideways, into the map, while a gate is near enough for a bump to land you on its pad. */
const stepOffGates = async (page) => {
  const near = ({ gates, clear }) => {
    const { last } = window.pierceSeen;
    return gates.find((gate) => Math.hypot(gate.x - last.x, gate.z - last.z) < clear) ?? null;
  };
  const gate = await page.evaluate(near, { gates: GATES, clear: GATE_CLEAR });
  if (gate === null) return;
  const key = gate.x < 0 ? "ArrowRight" : "ArrowLeft";
  await page.keyboard.down(key);
  // A little past the line, so standing still isn't standing on it.
  await page.waitForFunction(({ gate, clear }) => Math.hypot(gate.x - window.pierceSeen.last.x, gate.z - window.pierceSeen.last.z) >= clear + 0.3, { gate, clear: GATE_CLEAR });
  await page.keyboard.up(key);
};

const faceThen = async (page, keys) => {
  await stepOffGates(page);
  const key = await (await page.waitForFunction(clearWay, { keys, ways: WAYS, reach: FULL_REACH, gates: GATES, bounds: BOUNDS, clear: GATE_CLEAR })).jsonValue();
  const way = WAYS[key];
  await page.keyboard.down(key);
  await page.waitForFunction((target) => {
    const last = window.pierceSeen.last;
    const turn = Math.atan2(Math.sin(last.heading - target), Math.cos(last.heading - target));
    return Math.abs(turn) < 0.1;
  }, Math.atan2(way.x, way.z));
  await page.keyboard.up(key);
  return key;
};

const pierceFor = async (page, holdMs, label, keys) => {
  // Before the wait for Pierce as well as after it (faceThen): the wait is long enough for a gate to take you.
  await stepOffGates(page);
  await page.waitForFunction((ring) => document.querySelector(`[data-testid="${ring}"]`)?.getAttribute("aria-label") === "Pierce, ready", RING, { timeout: 30_000 });
  const key = await faceThen(page, keys);
  const before = await page.evaluate(() => window.pierceSeen.trails.length);
  await page.keyboard.down("q");
  await page.waitForFunction((ms) => {
    const last = window.pierceSeen.last;
    return last !== null && last.charging !== null && last.now - last.charging >= ms;
  }, holdMs);
  if (holdMs >= PIERCE_FULL_MS) await page.screenshot({ path: `${OUT}/plains-pierce-${label}-charge.png` });
  await page.keyboard.up("q");
  await page.waitForFunction((count) => window.pierceSeen.trails.length > count, before);
  await page.screenshot({ path: `${OUT}/plains-pierce-${label}-lunge.png` });
  const trail = await page.evaluate(() => ({ ...window.pierceSeen.trails.at(-1), held: window.pierceSeen.trails.at(-1).at - window.pierceSeen.chargedAt }));
  await page.waitForFunction(
    (lunge) => {
      const last = window.pierceSeen.last;
      return last !== null && last.now - lunge.at >= 1200;
    },
    trail
  );
  await page.screenshot({ path: `${OUT}/plains-pierce-${label}-after.png` });
  const settled = await page.evaluate(() => window.pierceSeen.last);
  const drift = Math.hypot(settled.x - trail.to.x, settled.z - trail.to.z);
  // A snail that walks up in the wait and touches you knocks you back, which moves you off the lunge's end in the room
  // and on the phone alike: #880's CI run saw 0.99 units, HP 50 to 42. That lunge says nothing about the two agreeing.
  const bumped = settled.hp < trail.hp;
  console.log(`${label}: held ${Math.round(trail.held)} ms toward ${key}, lunged ${trail.length.toFixed(2)} units, ${drift.toFixed(2)} from the lunge's end once the room had answered${bumped ? `, but a monster hit you in the wait (HP ${trail.hp} to ${settled.hp})` : ""}`);
  return { ...trail, drift, key, bumped };
};

/** From the World, or the Garden after a defeat, to The Plains 1, ready to fight. */
const enterPlains = async (page) => {
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) === 0) {
    await page.getByTestId("world-map-open").click();
    await page.getByTestId("world-map-spot-plains1").click();
    await page.getByTestId("teleport-yes").click();
    await page.getByTestId("plains-me").waitFor({ state: "attached" });
  }
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.getByTestId(RING).waitFor({ state: "attached" });
};

/**
 * The check's Archer is Lv. 1, on 50 HP, and the snails of The Plains 1 can wear it down over the waits: on #1032 it
 * was defeated beside a gate, and the step off it waited 60 s on a fighter who couldn't walk. Defeated, it goes back to
 * the Garden and in again, and that lunge counts as one of its tries.
 */
const standUp = async (page) => {
  for (const key of [...Object.keys(WAYS), "q"]) await page.keyboard.up(key);
  await page.getByTestId("plains-defeated").getByRole("button").click();
  await page.getByTestId("plains-defeated").waitFor({ state: "detached" });
  await enterPlains(page);
  await page.waitForFunction(() => window.pierceSeen.last !== null && window.pierceSeen.last.hp > 0);
  console.log("defeated by the snails: back to the Garden and in again");
};

/** A lunge nothing hit you after, tried up to three times. */
const cleanPierce = async (page, holdMs, label, keys) => {
  for (let tries = 1; ; tries++) {
    const lunge = await pierceFor(page, holdMs, label, keys).catch(async (error) => {
      if (tries === 3 || (await page.getByTestId("plains-defeated").count()) === 0) throw error;
      return null;
    });
    if (lunge === null) await standUp(page);
    else if (!lunge.bumped || tries === 3) return lunge;
  }
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  await page.goto(`${BASE}/world`);
  await enterPlains(page);
  await page.waitForFunction(() => window.pierceSeen.last !== null);
  const knowsPierce = () => window.pierceSeen.learned.some((skill) => skill.id === "pierce" && skill.level >= 1);
  if (!(await page.evaluate(knowsPierce))) {
    await page.getByTestId("plains-settings").click();
    await page.getByTestId("plains-tab-skills").click();
    await page.getByTestId("plains-skill-row-pierce").click();
    await page.getByTestId("plains-skill-spend").click();
    await page.getByTestId("plains-skill-confirm-yes").click();
    await page.getByTestId("plains-skill-level-pierce").filter({ hasText: "1/3" }).waitFor();
    await page.getByTestId("plains-skills-close").click();
    await page.getByTestId("plains-skills-card").waitFor({ state: "detached" });
  }
  await page.waitForFunction(knowsPierce);

  const full = await cleanPierce(page, FULL_MS, "full", ["ArrowRight", "ArrowUp", "ArrowDown", "ArrowLeft"]);
  const brief = await cleanPierce(page, BRIEF_MS, "brief", [OPPOSITE[full.key], ...Object.keys(WAYS).filter((key) => key !== OPPOSITE[full.key])]);
  await expect(page, "a lunge with no monster hitting you in the wait, in three tries each", !full.bumped && !brief.bumped);
  await expect(page, `the phone's frame carries your HP, which tells a hit in the wait (${full.hp})`, Number.isFinite(full.hp) && full.hp > 0);
  await expect(page, `a brief hold is a partial charge (${Math.round(brief.held)} ms)`, brief.held >= PIERCE_MIN_MS && brief.held < PIERCE_FULL_MS - 50);
  await expect(page, `a brief hold lunges as far as its charge (${brief.length.toFixed(2)} units, ${reachFor(brief.held).toFixed(2)} for ${Math.round(brief.held)} ms)`, Math.abs(brief.length - reachFor(brief.held)) < 0.1);
  await expect(page, `a full hold lunges the whole 4 units, further than a brief one (${full.length.toFixed(2)} against ${brief.length.toFixed(2)})`, full.length > FULL_REACH - 0.05 && full.length <= FULL_REACH + 0.01 && full.length > brief.length + 0.5);
  await expect(page, `the room agrees with the brief lunge (${brief.drift.toFixed(2)} units off)`, brief.drift < 0.3);
  await expect(page, `the room agrees with the full lunge (${full.drift.toFixed(2)} units off)`, full.drift < 0.3);
} catch (error) {
  failures.push(failureLine(error));
  for (const context of browser.contexts()) for (const page of context.pages()) console.log(`last frame: ${JSON.stringify(await page.evaluate(() => ({ last: window.pierceSeen?.last ?? null, trails: window.pierceSeen?.trails ?? [], focus: document.activeElement?.tagName ?? null })).catch(() => null))}`);
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-pierce-charge-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Pierce charge: a brief hold lunges part of the way, a full hold the whole 4 units, and the room ends both where the phone did." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

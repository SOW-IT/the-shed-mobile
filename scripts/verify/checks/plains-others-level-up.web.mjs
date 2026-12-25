#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { LEVEL_UP_PEOPLE, LEVEL_UP_WATCHER, person } from "../../lib/sweepSeedData.mjs";
import { installPlainsScale } from "../../lib/plainsZoom.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-others-level-up";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const FIGHT_MS = 45_000;
const STEP_MS = 1500;
const MAP_SPAN = 24;
const CLEAR_OF_GATE = 4;
const IN_REACH = 1.2;
const CHASE = 30;
const JOIN_FRAMES = 90;
const NEAR_K = 1.5;

mkdirSync(OUT, { recursive: true });
const RUNS = `${OUT}/.plains-others-level-up-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= LEVEL_UP_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: the seed has ${LEVEL_UP_PEOPLE.length} fighters one kill short of Lv. 2, one a run, and each has levelled now. Seed again for more runs.`);
  process.exit(1);
}
const leveller = person(LEVEL_UP_PEOPLE[run]);
const watcher = person(LEVEL_UP_WATCHER);
console.log(`run ${run + 1}: ${watcher.email} watches ${leveller.email} level up`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const traceFrames = () => {
  window.levelSeen = { me: null, others: [], monsters: [], bursts: [], levels: [] };
  window.plainsTrace = (frame) => {
    const seen = window.levelSeen;
    if (seen.me?.level !== frame.me.level) seen.levels.push({ level: frame.me.level, exp: frame.me.exp, unsaved: frame.unsavedExp, now: Math.round(frame.now), at: Date.now() });
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z, level: frame.me.level };
    seen.others = frame.others.map((f) => ({ id: f.id, level: f.level }));
    seen.monsters = frame.monsters.map((m) => ({ x: m.x, z: m.z }));
    for (const e of frame.effects) if (e.kind === "levelup" && !seen.bursts.some((b) => b.id === e.id)) seen.bursts.push({ id: e.id, fighter: e.fighter, level: e.level });
  };
  window.levelNearest = () => {
    const { me, monsters } = window.levelSeen;
    const dot = document.querySelector('[data-testid="plains-minimap-me"]')?.getBoundingClientRect();
    const board = document.querySelector('[data-testid="plains-minimap-me"]')?.parentElement?.getBoundingClientRect();
    if (!dot || !board) return null;
    const perUnit = board.width / 24;
    const portals = [...document.querySelectorAll('[data-testid^="plains-minimap-portal-"]')].map((node) => {
      const at = node.getBoundingClientRect();
      return { x: me.x + (at.x + at.width / 2 - (dot.x + dot.width / 2)) / perUnit, z: me.z + (at.y + at.height / 2 - (dot.y + dot.height / 2)) / perUnit };
    });
    let best = null;
    for (const m of monsters) {
      if (portals.some((p) => Math.hypot(m.x - p.x, m.z - p.z) < 4)) continue;
      const dx = m.x - me.x;
      const dz = m.z - me.z;
      const distance = Math.hypot(dx, dz);
      if (!best || distance < best.distance) best = { dx, dz, distance };
    }
    return best;
  };
};

const intoPlains = async (email) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  await installPlainsScale(page);
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) === 0) {
    await page.getByTestId("world-map-open").click();
    await page.getByTestId("world-map-spot-plains1").click();
    await page.getByTestId("teleport-yes").click();
    await page.getByTestId("plains-me").waitFor({ state: "attached" });
  }
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.levelSeen.me !== null);
  return page;
};

const gateCleared = ({ span, clear }) => {
  const me = document.querySelector('[data-testid="plains-minimap-me"]');
  const gate = document.querySelector('[data-testid="plains-minimap-portal-garden"]')?.getBoundingClientRect();
  const board = me?.parentElement?.getBoundingClientRect();
  const dot = me?.getBoundingClientRect();
  if (!gate || !board || !dot) return false;
  return ((dot.x + dot.width / 2 - (gate.x + gate.width / 2)) / board.width) * span >= clear;
};

const walkClearOfGate = async (page) => {
  await page.getByTestId("plains-minimap-me").waitFor({ state: "attached" });
  if (await page.evaluate(gateCleared, { span: MAP_SPAN, clear: CLEAR_OF_GATE })) return;
  await page.keyboard.down("d");
  await page.waitForFunction(gateCleared, { span: MAP_SPAN, clear: CLEAR_OF_GATE });
  await page.keyboard.up("d");
};

const framesPass = (page, frames) =>
  page.evaluate(
    (frames) =>
      new Promise((done) => {
        let left = frames;
        const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
    frames
  );

const keysToward = (near) => [Math.abs(near.dx) > 0.4 ? (near.dx > 0 ? "ArrowRight" : "ArrowLeft") : null, Math.abs(near.dz) > 0.4 ? (near.dz > 0 ? "ArrowDown" : "ArrowUp") : null].filter(Boolean);

const levelled = (page, from) => page.evaluate((from) => window.levelSeen.me.level > from, from);

const stepUntil = (page, from, done) =>
  page
    .waitForFunction(
      ({ from, reach, chase, done }) => {
        const near = window.levelNearest();
        if (window.levelSeen.me.level > from) return true;
        if (done === "close") return (near?.distance ?? Infinity) <= reach;
        return !near || near.distance > reach + 0.5 || near.distance > chase;
      },
      { from, reach: IN_REACH, chase: CHASE, done },
      { timeout: STEP_MS }
    )
    .catch(() => {});

const fightUntilLevelUp = async (page) => {
  const from = await page.evaluate(() => window.levelSeen.me.level);
  const until = Date.now() + FIGHT_MS;
  while (!(await levelled(page, from))) {
    if (Date.now() > until) throw new Error(`no level up in ${FIGHT_MS / 1000} s of fighting`);
    const near = await page.evaluate(() => window.levelNearest());
    if (near && near.distance <= IN_REACH) {
      await page.keyboard.down(" ");
      await stepUntil(page, from, "away");
      await page.keyboard.up(" ");
      continue;
    }
    const keys = near && near.distance <= CHASE ? keysToward(near) : [];
    for (const key of keys) await page.keyboard.down(key);
    await stepUntil(page, from, "close");
    for (const key of keys) await page.keyboard.up(key);
  }
};

const burstOver = ({ id, nearK }) => {
  const field = document.querySelector('[data-testid="plains"]')?.getBoundingClientRect();
  const others = window.levelSeen.others;
  const at = others.findIndex((f) => f.id === id);
  const fighter = at >= 0 ? document.querySelectorAll('[data-testid="plains-other"]')[at]?.getBoundingClientRect() : null;
  if (!field || !fighter) return null;
  const k = window.plainsScale(field.width, field.height);
  const labels = [...document.querySelectorAll('[data-testid="plains-level-up"]')]
    .flatMap((burst) => [...burst.querySelectorAll("*")].filter((el) => el.children.length === 0 && el.textContent === "Level up!"))
    .map((el) => el.getBoundingClientRect());
  const over = labels.find((label) => Math.abs(label.x + label.width / 2 - (fighter.x + fighter.width / 2)) <= nearK * k && label.y < fighter.y + fighter.height);
  return over ? { dx: Math.round(over.x + over.width / 2 - (fighter.x + fighter.width / 2)) } : null;
};

try {
  const levelling = await intoPlains(leveller.email);
  await walkClearOfGate(levelling);
  const id = await levelling.evaluate(() => window.levelSeen.me.id);
  const level = await levelling.evaluate(() => window.levelSeen.me.level);
  console.log(`${leveller.email} is ${id} at Lv. ${level}`);
  const watching = await intoPlains(watcher.email);
  await walkClearOfGate(watching);
  const watcherId = await watching.evaluate(() => window.levelSeen.me.id);
  const watcherLevel = await watching.evaluate(() => window.levelSeen.me.level);
  console.log(`${watcher.email} joins at Lv. ${watcherLevel}, above the leveller's Lv. ${level}`);
  await expect(watching, `the joining watcher is above Lv. ${level} (got Lv. ${watcherLevel})`, watcherLevel > level);

  const quietAtJoin = async (page, joiner, what) => {
    await page.waitForFunction((joiner) => window.levelSeen.others.some((f) => f.id === joiner), joiner);
    await framesPass(page, JOIN_FRAMES);
    const bursts = await page.evaluate((joiner) => window.levelSeen.bursts.filter((b) => b.fighter === joiner), joiner);
    await expect(page, `no burst for ${what} (got ${JSON.stringify(bursts)})`, bursts.length === 0);
  };
  await quietAtJoin(levelling, watcherId, `a Lv. ${watcherLevel} player who joins the room`);
  await quietAtJoin(watching, id, "a player already in the room when you join");
  await watching.screenshot({ path: `${OUT}/plains-others-level-up-0-joined.png` });

  await fightUntilLevelUp(levelling);
  const now = await levelling.evaluate(() => window.levelSeen.me.level);
  console.log(`${id} reached Lv. ${now}`);
  await levelling.getByTestId("plains-level-up").first().waitFor({ state: "attached" });

  const over = await watching.waitForFunction(burstOver, { id, nearK: NEAR_K }).then(
    (handle) => handle.jsonValue(),
    () => null
  );
  await watching.screenshot({ path: `${OUT}/plains-others-level-up-1-burst.png` });
  await expect(watching, "the watcher sees \"Level up!\" over the player who levelled", over !== null);
  if (over) console.log(`the watcher's "Level up!" sits ${over.dx}px from the other player's middle`);
  const shownLevel = await watching.waitForFunction(
    () => [...document.querySelectorAll('[data-testid="plains-level-up"] *')].find((el) => el.children.length === 0 && /^Lv\. \d+$/.test(el.textContent ?? ""))?.textContent ?? null
  ).then(
    (handle) => handle.jsonValue(),
    () => null
  );
  await expect(watching, `the burst names the new level, Lv. ${now} (got ${shownLevel})`, shownLevel === `Lv. ${now}`);
  await watching.waitForFunction(() => document.querySelectorAll('[data-testid="plains-level-up"]').length === 0);
  const bursts = await watching.evaluate((id) => window.levelSeen.bursts.filter((b) => b.fighter === id), id);
  await expect(watching, `one burst for one level up (got ${JSON.stringify(bursts)})`, bursts.length === now - level && bursts.every((b) => b.level > level && b.level <= now));
  // A level only goes up. One that went back is the player losing a level, however briefly, not a slip of the check.
  const levels = await levelling.evaluate(() => window.levelSeen.levels);
  console.log(`the leveller's own levels: ${JSON.stringify(levels)}`);
  await expect(levelling, `the leveller's level never goes back (got ${JSON.stringify(levels)})`, levels.every((step, i) => i === 0 || step.level > levels[i - 1].level));
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-others-level-up-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains level ups: another player's level up bursts over them with the new level, once, and nobody bursts for joining the room." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

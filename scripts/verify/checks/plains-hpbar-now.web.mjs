#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { HPBAR_PERSON, person } from "../../lib/sweepSeedData.mjs";

// A monster's HP bar drops in the frame its damage number shows, not about 130 ms later when the delayed snapshots
// the field is drawn from catch up (plains-latency report, proposal A; Daniel, 9 Dec 2026). Every frame the field
// draws goes through `plainsTrace`, so the check sees the frame each number first shows and the frame its monster's
// bar drops, and times one from the other. It fights twice: on the plain local line, where the phone holds your hit
// until its own impact frame and lets it go mid-frame, and on the dev build's simulated lag (lagSim.ts, about 150 ms
// each way), where the hit arrives after the impact frame and only taking the bar from the hit keeps it in step:
// drawn from the delayed snapshots it drops 115-220 ms after the number there.
const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-hpbar-now";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const FIGHT_MS = 45_000;
const STEP_MS = 1500;
const MAP_SPAN = 24;
const CLEAR_OF_GATE = 4;
const IN_REACH = 1.2;
const HITS = 4;
// The Lv. 2 drinks a red potion (30 HP) below this of its 60: its HP carries from one `--repeat` run to the next, and
// a long fight felled it mid-check on #1003's CI (while snails touched 15% harder, before Lv. 1-3 monsters were let off).
const DRINK_BELOW_HP = 30;
const POTION_KEY = "1";

mkdirSync(OUT, { recursive: true });
const fighter = person(HPBAR_PERSON);
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const traceFrames = () => {
  const KEEP = 3000;
  /** Each frame drawn: when, every monster's HP and spot, and the monster damage numbers on screen. */
  window.hpFrames = [];
  window.hpSeen = { me: null, monsters: [] };
  window.plainsTrace = (frame) => {
    window.hpSeen = { me: { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead }, monsters: frame.monsters.map((m) => ({ x: m.x, z: m.z })) };
    window.hpFrames.push({
      t: performance.now(),
      monsters: frame.monsters.map((m) => ({ id: m.id, hp: m.hp, x: m.x, z: m.z })),
      // A hit's number, as src/world/plains/damageNumber.ts writes it: "640", "9,690", "12.4K", "1.2M".
      numbers: frame.effects.filter((e) => e.kind === "damage" && !e.mine && /^[1-9][\d,]*(\.\d)?[KM]?$/.test(e.text)).map((e) => ({ id: e.id, x: e.x, z: e.z })),
    });
    if (window.hpFrames.length > KEEP) window.hpFrames.splice(0, window.hpFrames.length - KEEP);
  };
  /**
   * For each damage number first shown since `since`, the frame it first shows, the one monster near its spot (a
   * number with two near is left out, as it can't be told whose it is), and how many ms from the number to that
   * monster's bar dropping (or the monster going, for a kill). Negative: the bar dropped first. `missed`: the bar
   * didn't drop within DROP_WINDOW frames either side, a failure; a number still inside its window isn't counted
   * yet. Numbers are told apart over the whole history, so one still on screen from before `since` isn't new
   * (CodeRabbit on #871).
   */
  window.hpLags = (since = 0) => {
    const frames = window.hpFrames;
    const seenNumbers = new Set();
    const lags = [];
    const DROP_WINDOW = 60;
    for (let i = 1; i < frames.length; i++) {
      for (const number of frames[i].numbers) {
        if (seenNumbers.has(number.id)) continue;
        seenNumbers.add(number.id);
        if (frames[i].t < since) continue;
        const near = frames[i - 1].monsters.filter((m) => Math.hypot(m.x - number.x, m.z - number.z) < 2);
        if (near.length !== 1) continue;
        const { id } = near[0];
        const hpAt = (k) => frames[k].monsters.find((m) => m.id === id)?.hp ?? null;
        const dropAt = (k) => k > 0 && hpAt(k - 1) !== null && (hpAt(k) === null || hpAt(k) < hpAt(k - 1));
        let drop = null;
        for (let k = i; k < frames.length && k < i + DROP_WINDOW && drop === null; k++) if (dropAt(k)) drop = k;
        for (let k = i - 1; k > 0 && k >= i - 6 && drop === null; k--) if (dropAt(k)) drop = k;
        // Not dropped yet: pending while its window is still open, a miss once it has closed (CodeRabbit on #871).
        if (drop === null) {
          if (frames.length > i + DROP_WINDOW) lags.push({ monster: id, frames: null, ms: null, missed: true });
          continue;
        }
        lags.push({ monster: id, frames: drop - i, ms: Math.round(frames[drop].t - frames[i].t) });
      }
    }
    return lags;
  };
  window.hpNearest = () => {
    const { me, monsters } = window.hpSeen;
    const dot = document.querySelector('[data-testid="plains-minimap-me"]')?.getBoundingClientRect();
    const board = document.querySelector('[data-testid="plains-minimap-me"]')?.parentElement?.getBoundingClientRect();
    if (!me || !dot || !board) return null;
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

const gateCleared = ({ span, clear }) => {
  const me = document.querySelector('[data-testid="plains-minimap-me"]');
  const gate = document.querySelector('[data-testid="plains-minimap-portal-garden"]')?.getBoundingClientRect();
  const board = me?.parentElement?.getBoundingClientRect();
  const dot = me?.getBoundingClientRect();
  if (!gate || !board || !dot) return false;
  return ((dot.x + dot.width / 2 - (gate.x + gate.width / 2)) / board.width) * span >= clear;
};

const keysToward = (near) => [Math.abs(near.dx) > 0.4 ? (near.dx > 0 ? "ArrowRight" : "ArrowLeft") : null, Math.abs(near.dz) > 0.4 ? (near.dz > 0 ? "ArrowDown" : "ArrowUp") : null].filter(Boolean);

const fightUntilTimed = async (page, since) => {
  const until = Date.now() + FIGHT_MS;
  while ((await page.evaluate((since) => window.hpLags(since).length, since)) < HITS) {
    if (Date.now() > until) throw new Error(`fewer than ${HITS} damage numbers could be matched to a monster in ${FIGHT_MS / 1000} s of fighting`);
    const me = await page.evaluate(() => window.hpSeen.me);
    if (me && !me.dead && me.hp < DRINK_BELOW_HP) await page.keyboard.press(POTION_KEY);
    const near = await page.evaluate(() => window.hpNearest());
    const close = near !== null && near.distance <= IN_REACH;
    const keys = close ? [" "] : near ? keysToward(near) : [];
    for (const key of keys) await page.keyboard.down(key);
    await page
      .waitForFunction(
        ({ reach, close, hits, since }) => {
          if (window.hpLags(since).length >= hits) return true;
          const now = window.hpNearest();
          return close ? !now || now.distance > reach + 0.5 : (now?.distance ?? Infinity) <= reach;
        },
        { reach: IN_REACH, close, hits: HITS, since },
        { timeout: STEP_MS }
      )
      .catch(() => {});
    for (const key of keys) await page.keyboard.up(key);
  }
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(fighter.email)}&secret=${encodeURIComponent(SECRET)}`);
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
  await page.waitForFunction(() => window.hpSeen.me !== null);
  await page.getByTestId("plains-minimap-me").waitFor({ state: "attached" });
  if (!(await page.evaluate(gateCleared, { span: MAP_SPAN, clear: CLEAR_OF_GATE }))) {
    await page.keyboard.down("d");
    await page.waitForFunction(gateCleared, { span: MAP_SPAN, clear: CLEAR_OF_GATE });
    await page.keyboard.up("d");
  }

  for (const [line, lagged] of [["no lag", false], ["simulated lag", true]]) {
    const since = await page.evaluate((lagged) => {
      window.plainsLag = lagged;
      return performance.now();
    }, lagged);
    await fightUntilTimed(page, since);
    const lags = await page.evaluate((since) => window.hpLags(since), since);
    await page.screenshot({ path: `${OUT}/plains-hpbar-now-${lagged ? "lagged" : "local"}.png` });
    console.log(`${line}, number → bar, per hit: ${lags.map((lag) => (lag.missed ? "missed" : `${lag.ms} ms (${lag.frames} frames)`)).join(", ")}`);
    const late = lags.filter((lag) => lag.frames !== 0);
    await expect(page, `${line}: every monster's bar drops in the frame its damage number shows (${late.length} of ${lags.length} didn't: ${JSON.stringify(late)})`, late.length === 0);
  }
  await page.evaluate(() => {
    window.plainsLag = false;
  });

  // Back to the Garden. The bars are checked by now; a long fight can leave the Lv. 2 down (1 run in 3 on #1003's
  // CI, HP carrying between runs), and then the defeat card's button is the way back.
  const defeated = page.getByTestId("plains-defeated");
  if ((await defeated.count()) > 0) {
    await defeated.getByRole("button", { name: "Back to the Garden" }).click();
  } else {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
  }
  await page.getByTestId("world-me").waitFor({ state: "attached" });
} catch (error) {
  failures.push(failureLine(error));
  for (const context of browser.contexts()) for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-hpbar-now-failed.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains HP bars: each monster's bar drops in the frame its damage number shows." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

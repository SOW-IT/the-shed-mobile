#!/usr/bin/env node
// The Warrior's ultimate, Awakening (id "rage"; Daniel, 11 Dec 2026: "change the warrior ultimate to be like bankai /
// Passive type of cleave on all basic attacks + lifesteal + higher critical hit rate, all in one";
// shared/plainsAwakening.test.ts has the rules). A seeded Lv. 30 Warrior with a full meter and part of their HP, in
// The Ruins 2's pack of skeletons and mummies, lines up on a monster and casts it:
//  - the form shows: the Warrior is drawn bigger, in the aura, and the Ultimate button reads "Awakening, active";
//  - swinging into the pack, the lifesteal heals the Warrior: a heal number comes up over them.
// Casting spends the meter, so each run signs in as the next of AWAKENING_PEOPLE.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { AWAKENING_PEOPLE, person } from "../../lib/sweepSeedData.mjs";
import { panInto } from "../../lib/plainsBossCheck.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-awakening";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
// The greatsword's arc reaches 2 units (JOB_BASICS.warrior): line up well inside it.
const AHEAD = { min: 0.8, max: 1.6 };
const SIDE = 0.35;
// A monster in its first second (SPAWN_MS in shared/plains.ts) can't be hit.
const SPAWN_MS = 1000;
// Awake, the Warrior swings in bursts this long on the room's clock (about two swings), lining up on a monster again
// before each: a hit knocks its monster back out of the sword's reach (#895's CI swung at the air for 6 s). Up to
// SWING_BURSTS bursts, inside Awakening's 12 s.
const SWING_BURST_MS = 1500;
const SWING_BURSTS = 6;

mkdirSync(OUT, { recursive: true });
const RUNS = `${OUT}/.plains-awakening-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= AWAKENING_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: the seed has ${AWAKENING_PEOPLE.length} Awakening fighters, one a run, and each has spent their meter now. Seed again for more runs.`);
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

// Keeps what each frame drew: where the Warrior and the monsters stand, the heal numbers over the Warrior, and whether
// the form and its aura were ever drawn.
const traceFrames = () => {
  window.seen = { me: null, monsters: [], heals: [], ids: {}, now: 0 };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z, heading: frame.me.heading, hp: frame.me.hp };
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, x: m.x, z: m.z, bornAt: m.bornAt }));
    seen.now = frame.now;
    for (const effect of frame.effects) if (effect.kind === "heal" && effect.fighter === frame.me.id && !seen.heals.some((heal) => heal.id === effect.id)) seen.heals.push({ id: effect.id, amount: effect.amount, at: effect.at });
    for (const id of ["plains-awakened", "plains-rage-aura"]) if (document.querySelector(`[data-testid="${id}"]`)) seen.ids[id] = true;
  };
};

const signIn = async () => {
  const context = await browser.newContext({ ...PINNED, viewport: WIDE, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(AWAKENING_PEOPLE[run]).email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) await backToGarden(page);
  return page;
};
const intoRuins2 = async (page) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await panInto(page, "world-map-spot-ruins2");
  await page.getByTestId("world-map-spot-ruins2").click();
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
/** Steps with `keys` held for 150 ms on the room's clock. */
const stepWith = async (page, keys) => {
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + 150);
  for (const key of keys) await page.keyboard.up(key);
};
/**
 * Walks with the arrow keys until a monster (one past its first second) is straight east or west of the Warrior,
 * within the swing's reach (AHEAD), and the Warrior faces it. Returns which way, or null.
 */
const lineUp = async (page) => {
  // Which way ArrowUp walks on this camera: a short step tells.
  const before = await page.evaluate(() => window.seen.me.z);
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction((z) => Math.abs(window.seen.me.z - z) > 0.2, before, { timeout: 5000 });
  await page.keyboard.up("ArrowUp");
  const upIsMinusZ = (await page.evaluate(() => window.seen.me.z)) < before;
  for (let tries = 0; tries < 120; tries++) {
    const seen = await page.evaluate((spawnMs) => {
      const me = window.seen.me;
      const closest = window.seen.monsters.filter((m) => window.seen.now - m.bornAt >= spawnMs).map((m) => ({ dx: m.x - me.x, dz: m.z - me.z })).sort((a, b) => Math.hypot(a.dx, a.dz) - Math.hypot(b.dx, b.dz))[0] ?? null;
      return { closest, heading: me.heading };
    }, SPAWN_MS);
    const m = seen.closest;
    if (!m) {
      await stepWith(page, ["ArrowRight"]);
      continue;
    }
    const toward = m.dx > 0 ? "ArrowRight" : "ArrowLeft";
    const away = m.dx > 0 ? "ArrowLeft" : "ArrowRight";
    const ahead = Math.abs(m.dx);
    if (Math.abs(m.dz) > SIDE) await stepWith(page, [(m.dz < 0) === upIsMinusZ ? "ArrowUp" : "ArrowDown"]);
    else if (ahead > AHEAD.max) await stepWith(page, [toward]);
    else if (ahead < AHEAD.min) await stepWith(page, [away]);
    else {
      // In place: east is heading π/2, west −π/2. Turn with a tap toward it if the Warrior faces elsewhere.
      const want = m.dx > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (Math.abs(Math.atan2(Math.sin(seen.heading - want), Math.cos(seen.heading - want))) < 0.2) return toward;
      await page.keyboard.down(toward);
      await page.waitForFunction((want) => Math.abs(Math.atan2(Math.sin(window.seen.me.heading - want), Math.cos(window.seen.me.heading - want))) < 0.2, want, { timeout: 3000 }).catch(() => {});
      await page.keyboard.up(toward);
    }
  }
  return null;
};

try {
  const page = await signIn();
  await intoRuins2(page);
  await page.getByTestId("plains-ultimate-full").waitFor({ state: "attached" });
  await expect(page, "the Ultimate button names Awakening, ready", page.getByLabel("Awakening, ready", { exact: true }).count().then((n) => n === 1));
  await expect(page, "a monster to fight comes in line", lineUp(page).then((way) => way !== null));
  await page.keyboard.press("t");
  await expect(page, "the Ultimate button reads Awakening, active", page.getByLabel("Awakening, active", { exact: true }).waitFor({ state: "attached", timeout: 5000 }).then(() => true, () => false));
  await expect(page, "the Warrior is drawn in the stronger form", page.waitForFunction(() => window.seen.ids["plains-awakened"] === true, undefined, { timeout: 5000 }).then(() => true, () => false));
  await expect(page, "the form's aura is drawn", page.evaluate(() => window.seen.ids["plains-rage-aura"] === true));
  await page.screenshot({ path: `${OUT}/plains-awakening-1-form.png` });
  // Swing into the pack in bursts, lining up again before each, until a heal shows.
  const healsBefore = await page.evaluate(() => window.seen.heals.length);
  let healed = [];
  for (let burst = 0; burst < SWING_BURSTS && healed.length === 0; burst++) {
    if (burst > 0 && (await lineUp(page)) === null) continue;
    const from = await page.evaluate(() => window.seen.now);
    await page.keyboard.down(" ");
    await page.waitForFunction(({ before, until }) => window.seen.heals.length > before || window.seen.now >= until, { before: healsBefore, until: from + SWING_BURST_MS }, { timeout: SWING_BURST_MS + 10_000 });
    if (await page.evaluate((before) => window.seen.heals.length > before, healsBefore)) await page.screenshot({ path: `${OUT}/plains-awakening-2-fight.png` });
    await page.keyboard.up(" ");
    healed = await page.evaluate((before) => window.seen.heals.slice(before), healsBefore);
  }
  if (healed.length === 0) await page.screenshot({ path: `${OUT}/plains-awakening-2-fight.png` });
  await expect(page, `swinging awake heals the Warrior (heals shown: ${healed.map((heal) => `+${heal.amount}`).join(", ") || "none"})`, healed.length > 0);
  // The heal is at most 6% of the Lv. 30 Warrior's 425 HP a swing: 26.
  await expect(page, `each heal is at most 26 HP (${healed.map((heal) => heal.amount).join(", ")})`, healed.every((heal) => heal.amount > 0 && heal.amount <= 26));
  // Leave the map, so the next check's sign-in starts from the Garden.
  await backToGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-awakening-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Awakening: the Warrior's stronger form, the button active, and the lifesteal healing them in a fight." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

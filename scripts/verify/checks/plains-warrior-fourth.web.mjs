#!/usr/bin/env node
// The Warrior's fourth skill (docs/plains/plans/skills-layer3.md, section 4; shared/plainsWarriorFourth.test.ts has the
// rules, where a leap lands and what it hits among them). Two seeded Lv. 45 Warriors, Leap at rank 5:
//  - On the Earthquake path: Aftershock hangs under Earthquake at rank 2, Last Stand off its path. In The Highlands 1,
//    holding the fourth key draws where the leap will land; letting go leaps there, the mark on the ground while the
//    Warrior is in the air, then the landing's ring and Aftershock's second.
//  - On the Guardian Leap path: a Last Stand leaps and, landed, the Warrior stands steady (the room says until when).
// Nothing is learned, so one of each serves every run.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { cpus, loadavg } from "node:os";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { teleport } from "../../lib/plainsBossCheck.mjs";
import { FOURTH_QUAKE, FOURTH_STAND, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-warrior-fourth";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
// Long enough past a Leap's least hold (300 ms) that letting go casts.
const HOLD_MS = 500;
/** A Leap's time in the air (`leapOf`): the landing's ring is drawn from then. */
const AIR_MS = 600;
/** Aftershock's second ring, this long after the landing. */
const RING_MS = 600;
/** How far the Warrior must have moved to have leapt: the leap goes up to 4 units, a step far less. */
const LEAPT = 1;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

// Keeps, from each frame, where the Warrior is, whether they are holding a skill, every zone, until when the room says
// they stand steady, and which test ids were ever in the page (a held aim is gone again once the key is up).
const traceFrames = () => {
  window.seen = { me: null, now: 0, charging: null, zones: [], steadyUntil: null, ids: {}, frames: [] };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, dead: frame.me.dead };
    seen.charging = frame.skills.charging;
    if (frame.me.steadyUntil !== undefined) seen.steadyUntil = frame.me.steadyUntil;
    for (const effect of frame.effects)
      if (effect.kind === "zone" && !seen.zones.some((zone) => zone.id === effect.id)) seen.zones.push({ id: effect.id, skill: effect.skill, x: effect.x, z: effect.z, at: effect.at });
    for (const id of ["plains-leap-aim", "plains-leap-mark", "plains-leap-landing", "plains-leap-aftershock"]) if (document.querySelector(`[data-testid="${id}"]`)) seen.ids[id] = true;
    const zone = seen.zones.at(-1);
    if (zone) seen.frames.push([frame.now - zone.at, document.querySelector('[data-testid="plains-leap-aftershock"]') !== null]);
  };
};

const signIn = async (who) => {
  const context = await browser.newContext({ ...PINNED, viewport: WIDE, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(who).email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) await backToGarden(page);
  return page;
};
/** Back to the Garden: through the leave menu, or the defeat card's button if a boar beat the Warrior. */
const backToGarden = async (page) => {
  if ((await page.getByTestId("plains-defeated").count()) > 0) await page.getByTestId("plains-defeated").getByText("Back to the Garden", { exact: true }).click();
  else {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
  }
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
const openSkills = async (page) => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skill-board").waitFor();
};
const labelOf = async (page, skill) => {
  const node = page.getByTestId(`plains-skill-row-${skill}`);
  return (await node.waitFor({ timeout: 10_000 }).then(() => true, () => false)) ? node.getAttribute("aria-label") : null;
};
const intoHighlands = async (page) => {
  await teleport(page, "highlands1", "The Highlands 1");
  await page.waitForFunction(() => window.seen.me !== null);
  // The world's veil fades out as the map comes in: wait it out, so the pictures are of the field.
  await page.waitForFunction(() => {
    const veil = document.querySelector('[data-testid="world-veil"]');
    return veil === null || Number(getComputedStyle(veil).opacity) === 0;
  }, undefined, { timeout: 10_000, polling: 50 });
};
/** The key of the ring that holds `name`, once it is ready. */
const ringKey = (page, name) =>
  page.waitForFunction((label) => {
    const ring = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => el.getAttribute("aria-label") === label);
    return ring ? ring.getAttribute("data-testid").replace("plains-skill-", "") : null;
  }, `${name}, ready`, { timeout: 30_000 }).then((handle) => handle.jsonValue());
const drew = (page, id) => page.waitForFunction((testId) => window.seen.ids[testId] === true, id, { timeout: 5_000 }).then(() => true, () => false);
/** The zone `skill` cast, once the room's word of it is in. */
const zoneOf = (page, skill) =>
  page.waitForFunction((name) => window.seen.zones.find((zone) => zone.skill === name) ?? null, skill, { timeout: 10_000 }).then((handle) => handle.jsonValue(), () => null);
/** Waits until `zone` is `ms` old on the room's clock. */
const zoneAged = (page, zone, ms) => page.waitForFunction(({ at, age }) => window.seen.now >= at + age, { at: zone.at, age: ms }, { polling: 16 });
/** Holds the key of `name` past its least hold, then lets go; the zone it cast, or null. */
const leap = async (page, name, skill, aimShot) => {
  const key = await ringKey(page, name);
  await page.keyboard.down(key);
  await page.waitForFunction((ms) => window.seen.charging !== null && window.seen.now - window.seen.charging >= ms, HOLD_MS);
  if (aimShot) await page.screenshot({ path: `${OUT}/${aimShot}` });
  await page.keyboard.up(key);
  return zoneOf(page, skill);
};

try {
  // 1. The Aftershock Warrior: the tree, the held aim, the leap and its two rings.
  const quake = await signIn(FOURTH_QUAKE);
  await openSkills(quake);
  const shown = await labelOf(quake, "aftershock");
  await expect(quake, `Aftershock hangs under Earthquake at rank 2 (got "${shown}")`, shown !== null && /, layer 3, rank 2 of 5$/.test(shown));
  const stand = await labelOf(quake, "laststand");
  await expect(quake, `Last Stand is off the Earthquake path (got "${stand}")`, stand !== null && /, layer 3, not on your path$/.test(stand));
  await quake.getByTestId("plains-skill-row-aftershock").click();
  await quake.getByTestId("plains-skill-preview-aftershock").waitFor();
  await quake.screenshot({ path: `${OUT}/plains-warrior-fourth-1-tree.png` });
  await quake.getByTestId("plains-skills-close").click();
  await intoHighlands(quake);
  const from = await quake.evaluate(() => window.seen.me);
  const quaked = await leap(quake, "Aftershock", "aftershock", "plains-warrior-fourth-2-aim.png");
  await expect(quake, "holding Aftershock draws where it will land", quake.evaluate(() => window.seen.ids["plains-leap-aim"] === true));
  await expect(quake, "letting go casts Aftershock", quaked !== null);
  if (quaked) {
    await zoneAged(quake, quaked, AIR_MS / 2);
    await quake.screenshot({ path: `${OUT}/plains-warrior-fourth-3-air.png` });
    await expect(quake, "the mark is on the ground while the Warrior is in the air", drew(quake, "plains-leap-mark"));
    await expect(quake, "the landing's ring is drawn", drew(quake, "plains-leap-landing"));
    await zoneAged(quake, quaked, AIR_MS + RING_MS + 100);
    await quake.screenshot({ path: `${OUT}/plains-warrior-fourth-4-aftershock.png` });
    await expect(quake, "Aftershock's second ring is drawn after it", drew(quake, "plains-leap-aftershock"));
    const to = await quake.evaluate(() => window.seen.me);
    const moved = Math.hypot(to.x - from.x, to.z - from.z);
    await expect(quake, `the Warrior leapt (moved ${moved.toFixed(2)})`, moved >= LEAPT);
    const landedOn = Math.hypot(to.x - quaked.x, to.z - quaked.z);
    await expect(quake, `the Warrior landed where its ring is (${landedOn.toFixed(2)} away)`, landedOn < 1);
  }
  // EXPERIMENT, not to merge: the same leap on a busy machine, with and without the check's pictures.
  console.log(`EXP cpus=${cpus().length} load=${loadavg().map((n) => n.toFixed(1)).join("/")}`);
  for (const [busy, shot] of [[8, true], [8, false], [16, true], [16, false]]) {
    const spinners = Array.from({ length: busy }, () => spawn(process.execPath, ["-e", "setTimeout(() => process.exit(), 40000); const f = () => { const t = Date.now(); while (Date.now() - t < 50); setImmediate(f); }; f();"], { stdio: "ignore" }));
    try {
      await ringKey(quake, "Aftershock");
      await quake.evaluate(() => Object.assign(window.seen, { zones: [], ids: {}, frames: [] }));
      const zone = await leap(quake, "Aftershock", "aftershock", shot ? "exp-aim.png" : null);
      if (!zone) throw new Error("no zone");
      await zoneAged(quake, zone, AIR_MS / 2);
      if (shot) await quake.screenshot({ path: `${OUT}/exp-air.png` });
      await zoneAged(quake, zone, AIR_MS + RING_MS + 100);
      if (shot) await quake.screenshot({ path: `${OUT}/exp-ring-${busy}.png` });
      await zoneAged(quake, zone, 2200);
      const { frames, ids } = await quake.evaluate(() => window.seen);
      const ages = frames.filter(([age]) => age <= 2400);
      const gaps = ages.slice(1).map(([age], i) => [Math.round(ages[i][0]), Math.round(age)]).filter(([x, y]) => y - x > 60).map((g) => g.join("-"));
      console.log(`EXP busy=${busy} shot=${shot} landing=${ids["plains-leap-landing"] === true} ring=${ids["plains-leap-aftershock"] === true} frames=${ages.length} inRing=${ages.filter(([age]) => age >= 1200 && age <= 1600).length} ringShownAt=${ages.filter(([, on]) => on).map(([age]) => Math.round(age)).join(",")} gaps=${gaps.join(" ")}`);
    } catch (error) {
      console.log(`EXP busy=${busy} shot=${shot} ${failureLine(error)}`);
    } finally {
      for (const spinner of spinners) spinner.kill();
    }
  }
  await backToGarden(quake);
  await quake.context().close();

  // 2. The Last Stand Warrior: a leap, then steady.
  const stander = await signIn(FOURTH_STAND);
  await intoHighlands(stander);
  const stood = await leap(stander, "Last Stand", "laststand", null);
  await expect(stander, "letting go casts Last Stand", stood !== null);
  if (stood) {
    await zoneAged(stander, stood, AIR_MS + 300);
    await expect(stander, "landed, the room says the Warrior stands steady for a while", stander.waitForFunction(() => window.seen.steadyUntil !== null && window.seen.steadyUntil > window.seen.now + 3000, undefined, { timeout: 5_000 }).then(() => true, () => false));
    await stander.screenshot({ path: `${OUT}/plains-warrior-fourth-5-laststand.png` });
  }
  await backToGarden(stander);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-warrior-fourth-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Warrior fourth skill: Aftershock's aim, leap, landing and second ring, and Last Stand's steadiness, in The Highlands 1." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

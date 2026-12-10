#!/usr/bin/env node
// The Archer's six upgrades, cast in The Plains 1 (docs/plains/DESIGN.md
// "Plan: upgrades"; shared/plainsArcherUpgrades.test.ts has the rules). Two
// seeded Archers, each at rank 3 of what they took:
//  - Triple Shot: three arrows leave the bow.
//  - Pinning Shot: the Archer rolls back and looses from a kneel.
//  - Falling Star: holding shows its mark, letting go draws the mark on the
//    spot and, 0.8 s later, the star's strike.
//  - Piercing Arrow: one heavy arrow.
//  - Scatter Shot: the Archer rolls back and three arrows leave the bow.
//  - Arrow Storm: holding grows the aim circle, letting go draws the storm,
//    wider than an Arrow Rain's.
// The Skills window shows each Archer's three pairs: one taken, one not chosen.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, UPGRADE_PIERCER, UPGRADE_TRIPLE } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-archer-upgrades";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
// Rank 3 (JOB_SKILL_TABLE in shared/plainsJobs.ts): Arrow Storm's circle, and Arrow Rain's at rank 10 for scale.
const STORM_UNITS = 2.53;
const RAIN_UNITS = 2.05;
const ROLL_UNITS = 2.5;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

// Keeps what each frame drew: where the Archer stands, every zone and every arrow of theirs by its id, and which
// test ids were ever in the page (a strike is gone again in under half a second).
const traceFrames = () => {
  window.seen = { me: null, zones: [], shots: [], kills: [], ids: {}, charging: null, now: 0 };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z };
    seen.now = frame.now;
    seen.charging = frame.skills.charging;
    for (const effect of frame.effects) {
      if (effect.kind === "zone" && !seen.zones.some((zone) => zone.id === effect.id)) seen.zones.push({ id: effect.id, skill: effect.skill, x: effect.x, z: effect.z, size: effect.size });
      if (effect.kind === "corpse" && !seen.kills.some((kill) => kill.id === effect.id)) seen.kills.push({ id: effect.id, seenAt: Date.now() });
      if (effect.kind === "shot" && effect.by === frame.me.id && !seen.shots.some((shot) => shot.id === effect.id)) seen.shots.push({ id: effect.id, shot: effect.shot, heavy: effect.heavy === true, rolled: effect.rolled === true, seenAt: Date.now() });
    }
    for (const id of ["plains-zone-arrowstorm", "plains-zone-fallingstar", "plains-fallingstar-burst", "plains-star-aim", "plains-shot-piercing", "plains-pin"]) if (document.querySelector(`[data-testid="${id}"]`)) seen.ids[id] = true;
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
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }
  return page;
};
const labelOf = (page, skill) => page.getByTestId(`plains-skill-row-${skill}`).getAttribute("aria-label");
/** The Skills window: `taken` are at rank 3, `closed` weren't chosen. */
const readTree = async (page, who, taken, closed) => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skill-board").waitFor();
  for (const skill of taken) await expect(page, `${who}'s ${skill} is at rank 3 (got "${await labelOf(page, skill)}")`, /rank 3 of 10/.test((await labelOf(page, skill)) ?? ""));
  for (const skill of closed) await expect(page, `${who}'s ${skill} is marked not chosen (got "${await labelOf(page, skill)}")`, /not chosen/.test((await labelOf(page, skill)) ?? ""));
  await page.getByTestId(`plains-skill-row-${taken[0]}`).click();
  await page.getByTestId("plains-skill-detail").waitFor();
};
const intoPlains = async (page) => {
  await page.getByTestId("plains-skills-close").click();
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
};
/** Walks east, away from the map's west edge where the Garden's portal lets you in, far enough that a roll back (2.5 units) stays well clear of its pad, and stops facing east. */
const walkEast = async (page) => {
  const from = await page.evaluate(() => window.seen.me.x);
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction((from) => window.seen.me.x - from > 7, from, { timeout: 12_000 });
  await page.keyboard.up("ArrowRight");
  // Standing still: two frames in the same place.
  await page.waitForFunction(() => {
    const was = window.stoodAt;
    window.stoodAt = { ...window.seen.me };
    return was !== undefined && was.x === window.seen.me.x && was.z === window.seen.me.z;
  }, undefined, { polling: 100 });
};
const backToGarden = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
/** The key of the ring that holds `name`, once it is ready. */
const ringKey = (page, name) =>
  page.waitForFunction((label) => {
    const ring = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => el.getAttribute("aria-label") === label);
    return ring ? ring.getAttribute("data-testid").replace("plains-skill-", "") : null;
  }, `${name}, ready`, { timeout: 30_000 }).then((handle) => handle.jsonValue());
const zoneOf = (page, skill) => page.waitForFunction((skill) => window.seen.zones.find((zone) => zone.skill === skill) ?? null, skill, { timeout: 10_000 }).then((zone) => zone.jsonValue(), () => null);
const drew = (page, id) => page.waitForFunction((id) => window.seen.ids[id] === true, id, { timeout: 10_000 }).then(() => true, () => false);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const shotsSince = (page, since) => page.evaluate((since) => window.seen.shots.filter((shot) => shot.seenAt >= since), since);
/** Waits for `count` of the Archer's own arrows drawn since `since`, and gives what it saw. */
const arrows = (page, since, count) =>
  page.waitForFunction(({ since, count }) => window.seen.shots.filter((shot) => shot.seenAt >= since).length >= count, { since, count }, { timeout: 5000 }).then(
    () => shotsSince(page, since),
    () => shotsSince(page, since),
  );
/** Presses, and waits for the Archer to have rolled back from where they stood. */
const rolls = async (page, key) => {
  const from = await page.evaluate(() => ({ ...window.seen.me }));
  const since = Date.now();
  await page.keyboard.press(key);
  const rolled = await page.waitForFunction(({ from, far }) => (Math.hypot(window.seen.me.x - from.x, window.seen.me.z - from.z) >= far ? { ...window.seen.me } : null), { from, far: ROLL_UNITS - 0.6 }, { timeout: 5000 }).then((me) => me.jsonValue(), () => null);
  return { from, rolled, since };
};
/** Holds `key` for `ms` on the room's clock, takes a screenshot of the aim, and lets go. */
const holdAndLetGo = async (page, key, ms, shot) => {
  await page.keyboard.down(key);
  await page.waitForFunction((ms) => window.seen.charging !== null && window.seen.now - window.seen.charging >= ms, ms);
  await page.screenshot({ path: shot });
  await page.keyboard.up(key);
};

try {
  // 1. Triple Shot, Pinning Shot and Falling Star.
  const triple = await signIn(UPGRADE_TRIPLE);
  await readTree(triple, "the Triple Shot Archer", ["tripleshot", "pinningshot", "fallingstar"], ["piercingarrow", "scattershot", "arrowstorm"]);
  await triple.screenshot({ path: `${OUT}/plains-archer-upgrades-1-tree-triple.png` });
  await intoPlains(triple);
  await walkEast(triple);

  const tripleKey = await ringKey(triple, "Triple Shot");
  const loosed = Date.now();
  await triple.keyboard.press(tripleKey);
  const three = await arrows(triple, loosed, 3);
  await triple.screenshot({ path: `${OUT}/plains-archer-upgrades-2-triple-shot.png` });
  // A snail in reach can die to the first arrow: with nothing else in reach the rest have no one to go to, as with
  // Double Shot. Fewer than three counts only when a kill was seen since the press.
  const killed = await triple.evaluate((since) => window.seen.kills.some((kill) => kill.seenAt >= since), loosed);
  await expect(triple, `Triple Shot looses three arrows (saw ${three.length}${killed ? ", after a kill" : ""})`, three.length > 0 && (three.length >= 3 || killed) && three.every((shot) => shot.shot === "arrow"));

  const pin = await rolls(triple, await ringKey(triple, "Pinning Shot"));
  await triple.screenshot({ path: `${OUT}/plains-archer-upgrades-3-pinning-shot.png` });
  await expect(triple, `Pinning Shot rolls the Archer back (${pin.rolled ? gap(pin.rolled, pin.from).toFixed(2) : "no"} units)`, pin.rolled !== null);
  const pinArrow = await arrows(triple, pin.since, 1);
  await expect(triple, `Pinning Shot's arrow leaves from the roll (saw ${JSON.stringify(pinArrow)})`, pinArrow.some((shot) => shot.rolled));
  if (await drew(triple, "plains-pin")) await triple.screenshot({ path: `${OUT}/plains-archer-upgrades-3b-pinned.png` });

  await holdAndLetGo(triple, await ringKey(triple, "Falling Star"), 400, `${OUT}/plains-archer-upgrades-4-falling-star-aim.png`);
  await expect(triple, "holding Falling Star shows its mark", drew(triple, "plains-star-aim"));
  const star = await zoneOf(triple, "fallingstar");
  await expect(triple, "letting go calls the Falling Star", star !== null);
  await expect(triple, "the star's mark is drawn on the spot", drew(triple, "plains-zone-fallingstar"));
  await triple.screenshot({ path: `${OUT}/plains-archer-upgrades-5-falling-star-mark.png` });
  await expect(triple, "the star strikes once it lands", drew(triple, "plains-fallingstar-burst"));
  await triple.screenshot({ path: `${OUT}/plains-archer-upgrades-6-falling-star-strike.png` });
  await backToGarden(triple);
  await triple.context().close();

  // 2. Piercing Arrow, Scatter Shot and Arrow Storm.
  const piercer = await signIn(UPGRADE_PIERCER);
  await readTree(piercer, "the Piercing Arrow Archer", ["piercingarrow", "scattershot", "arrowstorm"], ["tripleshot", "pinningshot", "fallingstar"]);
  await piercer.screenshot({ path: `${OUT}/plains-archer-upgrades-7-tree-piercer.png` });
  await intoPlains(piercer);
  await walkEast(piercer);

  const pierceKey = await ringKey(piercer, "Piercing Arrow");
  const pierced = Date.now();
  await piercer.keyboard.press(pierceKey);
  const heavy = await arrows(piercer, pierced, 1);
  await expect(piercer, "Piercing Arrow's arrow is drawn", drew(piercer, "plains-shot-piercing"));
  await piercer.screenshot({ path: `${OUT}/plains-archer-upgrades-8-piercing-arrow.png` });
  await expect(piercer, `Piercing Arrow is one heavy arrow (saw ${JSON.stringify(heavy)})`, heavy.length === 1 && heavy[0].heavy);

  const scatter = await rolls(piercer, await ringKey(piercer, "Scatter Shot"));
  const fan = await arrows(piercer, scatter.since, 3);
  await piercer.screenshot({ path: `${OUT}/plains-archer-upgrades-9-scatter-shot.png` });
  await expect(piercer, `Scatter Shot rolls the Archer back (${scatter.rolled ? gap(scatter.rolled, scatter.from).toFixed(2) : "no"} units)`, scatter.rolled !== null);
  await expect(piercer, `Scatter Shot looses three arrows from the roll (saw ${JSON.stringify(fan)})`, fan.length >= 3 && fan.every((shot) => shot.rolled));

  await holdAndLetGo(piercer, await ringKey(piercer, "Arrow Storm"), 1500, `${OUT}/plains-archer-upgrades-10-arrow-storm-aim.png`);
  const storm = await zoneOf(piercer, "arrowstorm");
  await expect(piercer, "letting go brings the Arrow Storm", storm !== null);
  if (storm) await expect(piercer, `the storm is ${STORM_UNITS} units wide, wider than a rank-10 Arrow Rain's ${RAIN_UNITS} (got ${storm.size})`, Math.abs(storm.size - STORM_UNITS) < 0.05);
  await expect(piercer, "the storm is drawn", drew(piercer, "plains-zone-arrowstorm"));
  await piercer.screenshot({ path: `${OUT}/plains-archer-upgrades-11-arrow-storm.png` });
  // Leave the map, so the next check's sign-in starts from the Garden.
  await backToGarden(piercer);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-archer-upgrades-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Archer upgrades: Triple Shot's three arrows, a Pinning Shot from a roll, a Falling Star's mark and strike, one heavy Piercing Arrow, a Scatter Shot's three arrows from a roll, and an Arrow Storm wider than a rain." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

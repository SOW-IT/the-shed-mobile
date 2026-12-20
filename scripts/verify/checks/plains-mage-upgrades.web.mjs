#!/usr/bin/env node
// The Mage's upgrades from Blink and Group Heal, cast in The Plains 1
// (docs/plains/DESIGN.md "Plan: upgrades"; shared/plainsMageUpgrades.test.ts
// has the rules). Two seeded Mages, each at rank 2 of what they took:
//  - Warp: the Mage lands 3.6 units on and a wormhole opens where they left.
//  - Guardian Light: one press heals the Mage 64 HP and puts a shield on
//    them, which is gone 5 s later.
//  - Nova Step: the burst is drawn where the Mage lands.
//  - Sanctuary: holding shows the aim ring on the Mage (stick at rest),
//    letting go lays the circle there, and it heals 15 HP a second.
// The Skills window shows each Mage's three pairs: one taken, one not chosen.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, UPGRADE_NOVA, UPGRADE_WARPER } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-mage-upgrades";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
// Rank 2 of each (JOB_SKILL_TABLE in shared/plainsJobs.ts), with the 10% an upgrade carries on its heals.
const BLINK_UNITS = 3.62;
// Further than this between two frames is a blink: a step or a bump goes nowhere near it, and the shortest blink
// seeded here (Warp at rank 2, 3.62 units since Blink's family went 30% less far on 20 Dec 2026) is well past it.
const JUMP_UNITS = 2.5;
const LIGHT_HEAL = 75;
const SANCTUARY_HEAL = 18;
const SHIELD_MS = 5000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

// Keeps what each frame drew: where the Mage stands, every zone and heal by its id, and which test ids were ever
// in the page (a burst is gone again in under half a second).
const traceFrames = (jump) => {
  window.seen = { me: null, landed: null, zones: [], heals: [], ids: {}, charging: null, now: 0 };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    const was = seen.me;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z };
    // Where a blink lands, kept from the frame that draws the jump: read later, a snail's bump is in it too (9 HP and
    // 5.47 units on run 48931692472, 12 Dec 2026).
    if (was && !seen.landed && Math.hypot(seen.me.x - was.x, seen.me.z - was.z) > jump) seen.landed = { ...seen.me };
    seen.now = frame.now;
    seen.charging = frame.skills.charging;
    for (const effect of frame.effects) {
      if (effect.kind === "zone" && !seen.zones.some((zone) => zone.id === effect.id)) seen.zones.push({ id: effect.id, skill: effect.skill, x: effect.x, z: effect.z, size: effect.size, from: { ...seen.me } });
      if (effect.kind === "heal" && !effect.potion && !seen.heals.some((heal) => heal.id === effect.id)) seen.heals.push({ id: effect.id, fighter: effect.fighter, amount: effect.amount });
    }
    for (const id of ["plains-zone-warp", "plains-zone-novastep", "plains-zone-sanctuary", "plains-zone-guardianlight", "plains-shield", "plains-sanctuary-aim"]) if (document.querySelector(`[data-testid="${id}"]`)) seen.ids[id] = true;
  };
};
const hpText = () => {
  const bars = document.querySelector('[data-testid="plains-bars"]');
  const label = [...(bars?.querySelectorAll("*") ?? [])].find((el) => /^\d+ \/ \d+$/.test(el.textContent ?? ""));
  const match = /^(\d+) \/ (\d+)$/.exec(label?.textContent ?? "");
  return match ? { hp: Number(match[1]), top: Number(match[2]) } : null;
};

const signIn = async (who) => {
  const context = await browser.newContext({ ...PINNED, viewport: WIDE, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames, JUMP_UNITS);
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
/** The Skills window: `taken` are at rank 2, `closed` weren't chosen. */
const readTree = async (page, who, taken, closed) => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skill-board").waitFor();
  for (const skill of taken) await expect(page, `${who}'s ${skill} is at rank 2 (got "${await labelOf(page, skill)}")`, /rank 2 of 5/.test((await labelOf(page, skill)) ?? ""));
  for (const skill of closed) await expect(page, `${who}'s ${skill} is marked not chosen (got "${await labelOf(page, skill)}")`, /not chosen/.test((await labelOf(page, skill)) ?? ""));
  await page.getByTestId(`plains-skill-row-${taken[taken.length - 1]}`).click();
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
  await page.waitForFunction(hpText);
};
/**
 * Walks east, away from the map's west edge where the Garden's portal lets you in, and stops facing east: a blink
 * goes the way the Mage faces and stops at the map's edge, and the map runs east from here.
 */
const walkEast = async (page) => {
  const from = await page.evaluate(() => window.seen.me.x);
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction((from) => window.seen.me.x - from > 2, from, { timeout: 8000 });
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
/** Where the Mage stands, with any earlier jump forgotten: read just before a blink's press. */
const readyToBlink = (page) => page.evaluate(() => {
  window.seen.landed = null;
  return { ...window.seen.me };
});
const landingOf = (page) => page.waitForFunction(() => window.seen.landed, undefined, { timeout: 5000 }).then((me) => me.jsonValue(), () => null);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const healsOf = (page) => page.evaluate(() => window.seen.heals.filter((heal) => heal.fighter === window.seen.me.id).map((heal) => heal.amount));
const hpAtLeast = (page, want) => page.waitForFunction(({ want, source }) => (new Function(`return (${source})`)()()?.hp ?? 0) >= want, { want, source: hpText.toString() }, { timeout: 8000 }).then(() => true, () => false);

try {
  // 1. Warp and Guardian Light.
  const warper = await signIn(UPGRADE_WARPER);
  await readTree(warper, "the Warp Mage", ["tripleclaw", "warp", "guardianlight"], ["fireball", "novastep", "sanctuary"]);
  await warper.screenshot({ path: `${OUT}/plains-mage-upgrades-1-tree-warp.png` });
  await intoPlains(warper);
  await walkEast(warper);
  const start = await readyToBlink(warper);
  await warper.keyboard.press(await ringKey(warper, "Warp"));
  const hole = await zoneOf(warper, "warp");
  await expect(warper, "Warp opens a wormhole", hole !== null);
  if (hole) {
    await expect(warper, `the wormhole opens where the Mage left (${gap(hole, start).toFixed(2)} units from it)`, gap(hole, start) < 0.3);
    await expect(warper, "the wormhole is drawn", drew(warper, "plains-zone-warp"));
    await warper.screenshot({ path: `${OUT}/plains-mage-upgrades-2-warp.png` });
    const landed = await landingOf(warper);
    console.log(`Warp: landed ${landed ? gap(landed, hole).toFixed(2) : "nowhere"} from the wormhole; now ${gap(await warper.evaluate(() => window.seen.me), hole).toFixed(2)}`);
    await expect(warper, `the Mage lands ${BLINK_UNITS} units from the wormhole (got ${landed ? gap(landed, hole).toFixed(2) : "no move"})`, landed !== null && Math.abs(gap(landed, hole) - BLINK_UNITS) < 0.3);
  }
  const before = await warper.evaluate(hpText);
  const lightWants = Math.min(LIGHT_HEAL, before.top - before.hp);
  await expect(warper, `the Warp Mage starts hurt enough to heal (${before.hp} / ${before.top})`, lightWants > 0);
  // Timed from the press itself: waiting for the ring to be ready can take a cooldown.
  const lightKey = await ringKey(warper, "Guardian Light");
  const lit = Date.now();
  await warper.keyboard.press(lightKey);
  await expect(warper, "Guardian Light's flash is drawn", drew(warper, "plains-zone-guardianlight"));
  await expect(warper, "the Mage wears the shield", drew(warper, "plains-shield"));
  await warper.screenshot({ path: `${OUT}/plains-mage-upgrades-3-guardian-light.png` });
  await expect(warper, `one press heals the Mage ${lightWants} HP (heals seen: ${JSON.stringify(await healsOf(warper))})`, hpAtLeast(warper, before.hp + lightWants));
  await expect(warper, `the heal's number is ${lightWants} (got ${JSON.stringify(await healsOf(warper))})`, (await healsOf(warper)).join() === `${lightWants}`);
  await warper.getByTestId("plains-shield").waitFor({ state: "attached" });
  // The bubble by itself, once the flash has gone.
  await warper.getByTestId("plains-zone-guardianlight").waitFor({ state: "detached" });
  await warper.screenshot({ path: `${OUT}/plains-mage-upgrades-4-shield.png` });
  const gone = await warper.getByTestId("plains-shield").waitFor({ state: "detached", timeout: SHIELD_MS + 3000 }).then(() => Date.now() - lit, () => null);
  await expect(warper, `the shield is gone about 5 s after the press (got ${gone} ms)`, gone !== null && gone >= SHIELD_MS - 500);
  await backToGarden(warper);
  await warper.context().close();

  // 2. Nova Step and Sanctuary.
  const nova = await signIn(UPGRADE_NOVA);
  await readTree(nova, "the Nova Step Mage", ["fireball", "novastep", "sanctuary"], ["tripleclaw", "warp", "guardianlight"]);
  await nova.screenshot({ path: `${OUT}/plains-mage-upgrades-5-tree-nova.png` });
  await intoPlains(nova);
  await walkEast(nova);
  const from = await readyToBlink(nova);
  await nova.keyboard.press(await ringKey(nova, "Nova Step"));
  const burst = await zoneOf(nova, "novastep");
  // Two frames of a burst that lasts under half a second: its start and its spread.
  await nova.screenshot({ path: `${OUT}/plains-mage-upgrades-6-nova-step.png` });
  await nova.screenshot({ path: `${OUT}/plains-mage-upgrades-6b-nova-step.png` });
  await expect(nova, "Nova Step bursts", burst !== null);
  if (burst) {
    await expect(nova, `the burst is ${BLINK_UNITS} units from where the Mage stood (got ${gap(burst, from).toFixed(2)})`, Math.abs(gap(burst, from) - BLINK_UNITS) < 0.3);
    await expect(nova, "the burst is drawn", drew(nova, "plains-zone-novastep"));
    const landed = await landingOf(nova);
    await expect(nova, `the Mage lands where the burst is (${landed ? `${gap(landed, burst).toFixed(2)} units off` : "no move"})`, landed !== null && gap(landed, burst) < 0.3);
  }
  const hurt = await nova.evaluate(hpText);
  await expect(nova, `the Nova Step Mage starts hurt enough for three heals (${hurt.hp} / ${hurt.top})`, hurt.top - hurt.hp >= 3 * SANCTUARY_HEAL);
  const key = await ringKey(nova, "Sanctuary");
  await nova.keyboard.down(key);
  await expect(nova, "holding Sanctuary shows where it will land", drew(nova, "plains-sanctuary-aim"));
  await nova.getByTestId("plains-sanctuary-aim").waitFor({ state: "attached" });
  // The hold only aims, but a tap isn't a hold: it needs 0.3 s.
  await nova.waitForFunction((ms) => window.seen.charging !== null && window.seen.now - window.seen.charging >= ms, 500);
  await nova.screenshot({ path: `${OUT}/plains-mage-upgrades-7-sanctuary-aim.png` });
  const stood = await nova.evaluate(() => ({ ...window.seen.me }));
  await nova.keyboard.up(key);
  const circle = await zoneOf(nova, "sanctuary");
  await expect(nova, "letting go lays the Sanctuary", circle !== null);
  if (circle) {
    await expect(nova, `with the stick at rest it lands on the Mage (${gap(circle, stood).toFixed(2)} units off)`, gap(circle, stood) < 0.3);
    await expect(nova, "the Sanctuary is drawn", drew(nova, "plains-zone-sanctuary"));
    const three = await nova.waitForFunction((want) => window.seen.heals.filter((heal) => heal.fighter === window.seen.me.id).length >= want, 3, { timeout: 8000 }).then(() => true, () => false);
    const heals = await healsOf(nova);
    await expect(nova, `it heals the Mage ${SANCTUARY_HEAL} HP a second (heals seen: ${JSON.stringify(heals)})`, three && heals.slice(0, 3).every((amount) => amount === SANCTUARY_HEAL));
    await nova.screenshot({ path: `${OUT}/plains-mage-upgrades-8-sanctuary.png` });
    await expect(nova, `the Mage's HP rises by three heals (from ${hurt.hp})`, hpAtLeast(nova, hurt.hp + 3 * SANCTUARY_HEAL));
  }
  // Leave the map, so the next check's sign-in starts from the Garden.
  await backToGarden(nova);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-mage-upgrades-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Mage upgrades: a Warp and its wormhole, Guardian Light's heal and 5 s shield, a Nova Step's burst where the Mage lands, and a Sanctuary laid on the Mage that heals each second." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

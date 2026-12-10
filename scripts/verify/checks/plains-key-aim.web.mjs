#!/usr/bin/env node
// Aiming a ground skill with the keyboard on the web (Daniel, 9 Dec 2026: "let
// it also be controlled by keyboard movement"). The seeded Nova Step Mage holds
// Sanctuary in The Plains 1, which rests on the Mage and never goes to a lock:
//  - while it is held, the right arrow walks the aim ring east and the Mage
//    stays where they stand;
//  - letting go lays the Sanctuary where the ring was;
//  - with nothing held, the right arrow walks the Mage again.
// src/world/plains/groundAim.test.ts has the rules (speed, reach, frame rate).
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, UPGRADE_NOVA } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-key-aim";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
// How far the keys walk the ring before letting go: about half Sanctuary's 4.5-unit reach.
const WALKED_UNITS = 2;
// Walking for as long as that takes would carry the Mage well over a unit; a snail's bump is less.
const STAYED_UNITS = 0.5;
// A movement key let go of within AIM_LET_GO_MS (200, src/world/plains/groundAim.ts) of pressing a ground skill
// carries its direction into the aim, so the ring would start at full reach that way: the check lets more than that
// pass, on the game's clock, between the walk and the press. Pressing as soon as the Mage stood still put the ring
// 4.5 units east on a slow runner (#877).
const AIM_CARRY_CLEAR_MS = 400;
// Longer than AIM_LET_GO_MS (200), so the walk's last stick has let go before Sanctuary is held.
const STILL_MS = 400;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

// Keeps where the Mage stands, where the held skill's ring is, and every zone laid, from each frame drawn.
const traceFrames = () => {
  window.seen = { me: null, aim: null, zones: [], ids: {}, charging: null, now: 0, frames: 0 };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z };
    seen.now = frame.now;
    seen.frames += 1;
    seen.charging = frame.skills.charging;
    seen.aim = frame.skills.aim?.spot ? { ...frame.skills.aim.spot } : null;
    for (const effect of frame.effects) if (effect.kind === "zone" && !seen.zones.some((zone) => zone.id === effect.id)) seen.zones.push({ id: effect.id, skill: effect.skill, x: effect.x, z: effect.z });
    if (document.querySelector('[data-testid="plains-sanctuary-aim"]')) seen.ids["plains-sanctuary-aim"] = true;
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
const intoPlains = async (page) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
};
/**
 * Waits until the Mage has stood still for STILL_MS, and gives where. A skill pressed within AIM_LET_GO_MS (200, in
 * src/world/plains/groundAim.ts) of the last step carries that step's stick into its aim, so the ring would start a whole
 * reach east of the Mage: two still frames, 100 ms apart, sometimes fell inside it.
 */
const standing = async (page) => {
  await page.waitForFunction((still) => {
    const me = window.seen.me;
    const was = window.stoodAt;
    if (was === undefined || was.x !== me.x || was.z !== me.z) {
      window.stoodAt = { x: me.x, z: me.z, since: performance.now() };
      return false;
    }
    return performance.now() - was.since >= still;
  }, STILL_MS, { polling: 50 });
  return page.evaluate(() => ({ ...window.seen.me }));
};
/**
 * Waits until the game's clock has run `ms` on from the first frame drawn after `releasedAt` (a frame count, taken
 * once the key was let go): a frame drawn before the release would start the count early (CodeRabbit on #877).
 */
const clockPasses = async (page, ms, releasedAt) => {
  await page.waitForFunction((count) => window.seen.frames > count, releasedAt, { polling: 50 });
  const from = await page.evaluate(() => window.seen.now);
  await page.waitForFunction(({ from, ms }) => window.seen.now - from >= ms, { from, ms }, { polling: 50 });
};
/** Walks east, away from the map's west edge where the Garden's portal lets you in, and stops. */
const walkEast = async (page, far) => {
  const from = await page.evaluate(() => window.seen.me.x);
  await page.keyboard.down("ArrowRight");
  const walked = await page.waitForFunction(({ from, far }) => window.seen.me.x - from > far, { from, far }, { timeout: 8000 }).then(() => true, () => false);
  await page.keyboard.up("ArrowRight");
  const releasedAt = await page.evaluate(() => window.seen.frames);
  return { walked, releasedAt };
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
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

try {
  const mage = await signIn(UPGRADE_NOVA);
  await intoPlains(mage);
  const { releasedAt } = await walkEast(mage, 2);
  await standing(mage);
  await clockPasses(mage, AIM_CARRY_CLEAR_MS, releasedAt);
  // Where it stands once the room has caught up: on a slow runner the room's answer to the walk can still move your
  // own fighter after it first looks still, which read as the Mage moving 0.71 units while the keys aimed (#877).
  const stood = await standing(mage);

  const key = await ringKey(mage, "Sanctuary");
  await mage.keyboard.down(key);
  await mage.getByTestId("plains-sanctuary-aim").waitFor({ state: "attached" });
  // The ring and the Mage from the same frame, so a bump between frames can't move one and not the other.
  const rested = await mage.waitForFunction(() => (window.seen.charging !== null && window.seen.aim ? { aim: { ...window.seen.aim }, me: { ...window.seen.me } } : null), undefined, { timeout: 5000 }).then((both) => both.jsonValue(), () => null);
  await expect(mage, `held with no key down, the ring starts on the Mage (${rested ? gap(rested.aim, rested.me).toFixed(2) : "no"} units off)`, rested !== null && gap(rested.aim, rested.me) < 0.3);
  await mage.screenshot({ path: `${OUT}/plains-key-aim-1-held.png` });

  await mage.keyboard.down("ArrowRight");
  const walkedRing = await mage
    .waitForFunction((far) => window.seen.aim && window.seen.aim.x - window.seen.me.x >= far, WALKED_UNITS, { timeout: 5000 })
    .then(() => true, () => false);
  await mage.keyboard.up("ArrowRight");
  const aimed = await mage.evaluate(() => (window.seen.aim ? { ...window.seen.aim } : null));
  const stayed = await mage.evaluate(() => ({ ...window.seen.me }));
  await mage.screenshot({ path: `${OUT}/plains-key-aim-2-walked-ring.png` });
  await expect(mage, `the right arrow walks the ring ${WALKED_UNITS} units east of the Mage (ring at ${JSON.stringify(aimed)}, Mage at ${JSON.stringify(stayed)})`, walkedRing);
  await expect(mage, `the Mage stays put while the keys aim (moved ${gap(stayed, stood).toFixed(2)} units)`, gap(stayed, stood) < STAYED_UNITS);

  await mage.keyboard.up(key);
  const circle = await zoneOf(mage, "sanctuary");
  await expect(mage, "letting go lays the Sanctuary", circle !== null);
  if (circle && aimed) await expect(mage, `the Sanctuary lands where the keys put the ring (${gap(circle, aimed).toFixed(2)} units off)`, gap(circle, aimed) < 0.3);
  await mage.screenshot({ path: `${OUT}/plains-key-aim-3-laid.png` });

  await expect(mage, "with nothing held, the right arrow walks the Mage again", (await walkEast(mage, 0.5)).walked);
  // Leave the map, so the next check's sign-in starts from the Garden.
  await backToGarden(mage);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-key-aim-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains key aim: holding Sanctuary, the right arrow walks its ring east while the Mage stands still, letting go lays it there, and the arrow walks the Mage again after." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

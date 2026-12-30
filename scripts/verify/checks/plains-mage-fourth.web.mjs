#!/usr/bin/env node
// The Mage's fourth skill (docs/plains/plans/skills-layer3.md, section 4; shared/plainsMageFourth.test.ts has the rules).
// Three seeded Mages:
//  - A Lv. 19 Mage: Arcane Orb is in the tree, shut, and its detail says it opens at Lv. 20. On a 667x375 phone the
//    tree's four columns fit without scrolling.
//  - A Lv. 45 Mage on the Meteor Orb path: Meteor Shower hangs under Meteor Orb at rank 2, Chain Reaction off its path;
//    in The Plains 1 holding the fourth key shows Meteor Shower's three marks, and letting go drops three meteors.
//  - A Lv. 45 Mage on the Orb Explosion path: holding the fourth key draws Chain Reaction's lane with no charge, the
//    arrow keys turn it, and letting go rolls the orb along it; a quick press then rolls one at once, as before.
// Nothing is learned and nothing is left behind, so one of each serves every run.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { FOURTH_CHAIN, FOURTH_METEOR, FOURTH_SHUT, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-mage-fourth";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
const SMALL = { width: 667, height: 375 };
const PORTRAIT = { width: 390, height: 844 };
/** The Mage's upgrades left to right, two under each of its four skills. */
const UPGRADES = ["tripleclaw", "fireball", "warp", "novastep", "sanctuary", "guardianlight", "meteororb", "orbexplosion"];
// Long enough past Meteor Shower's least hold (300 ms) that letting go casts.
const HOLD_MS = 500;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

// Keeps what each frame drew: every zone, how many meteors were ever falling at once, and which test ids were ever in
// the page (a held aim is gone again once the key is up).
const traceFrames = () => {
  window.seen = { me: null, zones: [], ids: {}, meteors: 0, charging: null, now: 0, line: null, lastLine: null, frames: 0, keyups: [] };
  // The frames drawn by each key's coming up, counted in the page so no round trip to the check widens the gap.
  window.addEventListener("keyup", () => window.seen.keyups.push(window.seen.frames), true);
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.frames += 1;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z };
    seen.now = frame.now;
    seen.charging = frame.skills.charging;
    // A held orb's lane this frame, and the last one drawn: what the orb was aimed at as the key came up.
    seen.line = frame.skills.line;
    if (frame.skills.line) seen.lastLine = frame.skills.line;
    for (const effect of frame.effects)
      if (effect.kind === "zone" && !seen.zones.some((zone) => zone.id === effect.id)) seen.zones.push({ id: effect.id, skill: effect.skill, x: effect.x, z: effect.z, heading: effect.heading, at: effect.at });
    for (const id of ["plains-zone-meteorshower", "plains-zone-chainreaction", "plains-starfall-aim", "plains-orb-aim"]) if (document.querySelector(`[data-testid="${id}"]`)) seen.ids[id] = true;
    const shower = document.querySelector('[data-testid="plains-zone-meteorshower"]');
    if (shower) seen.meteors = Math.max(seen.meteors, shower.querySelectorAll('[data-testid="plains-zone-meteor"]').length);
  };
};

const signIn = async (who, viewport = WIDE) => {
  const context = await browser.newContext({ ...PINNED, viewport, deviceScaleFactor: 2 });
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
const backToGarden = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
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
/** Whether the element with `id` lies wholly inside `viewport`. */
const inView = async (page, id, viewport) => {
  const box = await page.getByTestId(id).boundingBox().catch(() => null);
  return box !== null && box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1;
};
const closeSkills = (page) => page.getByTestId("plains-skills-close").click();
const intoPlains = async (page) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
};
/** The key of the ring that holds `name`, once it is ready. */
const ringKey = (page, name) =>
  page.waitForFunction((label) => {
    const ring = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => el.getAttribute("aria-label") === label);
    return ring ? ring.getAttribute("data-testid").replace("plains-skill-", "") : null;
  }, `${name}, ready`, { timeout: 30_000 }).then((handle) => handle.jsonValue());
/** The first zone of `skill` drawn after the `skip` already counted. */
const zoneOf = (page, skill, skip = 0) => page.waitForFunction(({ skill, skip }) => window.seen.zones.filter((zone) => zone.skill === skill)[skip] ?? null, { skill, skip }, { timeout: 10_000 }).then((zone) => zone.jsonValue(), () => null);
/** How far apart two headings are, in radians, the short way round. */
const turnBetween = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** Waits until `ms` of the room's clock have passed since `zone` was cast. */
const zoneAged = (page, zone, ms) => page.waitForFunction(({ at, ms }) => window.seen.now - at >= ms, { at: zone.at, ms }, { timeout: 10_000, polling: 30 });
const drew = (page, id) => page.waitForFunction((id) => window.seen.ids[id] === true, id, { timeout: 10_000 }).then(() => true, () => false);

try {
  // 1. The Lv. 19 Mage, on a small landscape phone: Arcane Orb is shut until Lv. 20, and the four columns fit.
  const shut = await signIn(FOURTH_SHUT, SMALL);
  await openSkills(shut);
  const said = await labelOf(shut, "arcaneorb");
  await expect(shut, `the tree shows Arcane Orb, opening at Lv. 20 (got "${said}")`, said !== null && said.includes("opens at Lv. 20"));
  for (const skill of ["twinclaw", "blink", "groupheal", "arcaneorb", "meteororb", "orbexplosion", "meteorshower", "chainreaction"]) await expect(shut, `${skill}'s node is in view on a 667x375 phone`, inView(shut, `plains-skill-row-${skill}`, SMALL));
  // How far the board runs past its pane, in points: 0 when it fits.
  const over = await shut.getByTestId("plains-skill-board").evaluate((board) => {
    const pane = board.parentElement?.parentElement;
    return pane ? pane.scrollHeight - pane.clientHeight : Infinity;
  });
  await expect(shut, `the four-column tree is no taller than its window on a 667x375 phone (${over} points over)`, over <= 1);
  await shut.getByTestId("plains-skill-row-arcaneorb").click();
  const tag = await shut.getByTestId("plains-skill-detail-tag").textContent().catch(() => null);
  await expect(shut, `Arcane Orb's detail says it opens at Lv. 20 (got "${tag}")`, tag === "Opens at Lv. 20");
  await expect(shut, "it says why", shut.getByTestId("plains-skill-opens-note").isVisible());
  await expect(shut, "it has no Learn button below Lv. 20", shut.getByTestId("plains-skill-learn-arcaneorb").count().then((n) => n === 0));
  await shut.screenshot({ path: `${OUT}/plains-mage-fourth-1-shut.png` });
  await shut.context().close();

  // 1b. Upright, four columns of pairs don't fit side by side: the tree scrolls sideways and no two upgrades' tap boxes
  // overlap (CodeRabbit on #1025).
  const upright = await signIn(FOURTH_SHUT, PORTRAIT);
  await openSkills(upright);
  await expect(upright, "an upright phone scrolls the four-column tree sideways", upright.getByTestId("plains-skill-tree-scroll").isVisible());
  // It opens at its start, within the board: the first column whole, the last scrolled to.
  const board = await upright.getByTestId("plains-skill-board").boundingBox();
  const first = await upright.getByTestId("plains-skill-row-twinclaw").boundingBox();
  await expect(upright, `upright, Twin Claw's tile starts inside the board (tile at ${first ? Math.round(first.x) : "none"}, board at ${board ? Math.round(board.x) : "none"})`, first !== null && board !== null && first.x >= board.x);
  const scrolls = await upright.getByTestId("plains-skill-tree-scroll").evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  await expect(upright, "upright, the tree is wider than its scroller, so it scrolls", scrolls);
  const boxes = await Promise.all(UPGRADES.map((skill) => upright.getByTestId(`plains-skill-row-${skill}`).boundingBox()));
  for (let n = 1; n < UPGRADES.length; n++) {
    const [left, right] = [boxes[n - 1], boxes[n]];
    const gap = left && right ? Math.round(right.x - (left.x + left.width)) : null;
    await expect(upright, `upright, ${UPGRADES[n - 1]} and ${UPGRADES[n]} don't overlap (gap ${gap})`, gap !== null && gap >= 0);
  }
  await upright.screenshot({ path: `${OUT}/plains-mage-fourth-1b-upright.png` });
  await upright.context().close();

  // 2. The Meteor Mage: the tree, then Meteor Shower.
  const meteor = await signIn(FOURTH_METEOR);
  await openSkills(meteor);
  const shower = await labelOf(meteor, "meteorshower");
  await expect(meteor, `Meteor Shower hangs under Meteor Orb at rank 2 (got "${shower}")`, shower !== null && /, layer 3, rank 2 of 5$/.test(shower));
  const chain = await labelOf(meteor, "chainreaction");
  await expect(meteor, `Chain Reaction is off the Meteor Mage's path (got "${chain}")`, chain !== null && /, layer 3, not on your path$/.test(chain));
  await meteor.getByTestId("plains-skill-row-meteorshower").click();
  await meteor.getByTestId("plains-skill-preview-meteorshower").waitFor();
  await meteor.screenshot({ path: `${OUT}/plains-mage-fourth-2-tree.png` });
  await closeSkills(meteor);
  await intoPlains(meteor);
  const key = await ringKey(meteor, "Meteor Shower");
  await meteor.keyboard.down(key);
  await expect(meteor, "holding Meteor Shower shows its three marks", drew(meteor, "plains-starfall-aim"));
  await meteor.waitForFunction((ms) => window.seen.charging !== null && window.seen.now - window.seen.charging >= ms, HOLD_MS);
  await meteor.screenshot({ path: `${OUT}/plains-mage-fourth-3-shower-aim.png` });
  await meteor.keyboard.up(key);
  const fell = await zoneOf(meteor, "meteorshower");
  await expect(meteor, "letting go casts Meteor Shower", fell !== null);
  if (fell) {
    await expect(meteor, "Meteor Shower is drawn", drew(meteor, "plains-zone-meteorshower"));
    // The first has landed and the other two are coming down (they land 0.6 s after the release, 0.3 s apart).
    await zoneAged(meteor, fell, 700);
    await meteor.screenshot({ path: `${OUT}/plains-mage-fourth-4-shower.png` });
    const meteors = await meteor.evaluate(() => window.seen.meteors);
    await expect(meteor, `Meteor Shower drops three meteors (drew ${meteors})`, meteors === 3);
  }
  await backToGarden(meteor);
  await meteor.context().close();

  // 3. The Chain Mage: a held fourth key draws the orb's lane, the arrow keys turn it, and letting go rolls the orb
  // along it; then a quick press rolls one at once (Daniel, 20 Dec 2026).
  const chainer = await signIn(FOURTH_CHAIN);
  await intoPlains(chainer);
  // The world's veil fades out as the map comes in: wait it out, so the picture is of the field.
  await chainer.waitForFunction(() => {
    const veil = document.querySelector('[data-testid="world-veil"]');
    return veil === null || Number(getComputedStyle(veil).opacity) === 0;
  }, undefined, { timeout: 10_000, polling: 50 });
  const orbKey = await ringKey(chainer, "Chain Reaction");
  // The steering key comes up straight after the orb's: the orb still rolls where the lane pointed as it was let go
  // (CodeRabbit on #1033). A frame between the two would take the orb's press while the steering key was still down,
  // and so pass even if the press read the stick only then. Each key's coming up is counted against the frames drawn,
  // in the page; a try that a frame got between proves nothing, so its orb is let roll and the hold is tried again.
  let held = null;
  let framesBetween = NaN;
  let ups = [];
  let tries = 0;
  for (; tries < 3 && framesBetween !== 0; tries += 1) {
    await chainer.keyboard.down(orbKey);
    // Its lane shows once it's ready: at once the first time, and after its 7.7 s cooldown on a retry.
    const lane = await chainer.waitForFunction(() => window.seen.line !== null, undefined, { timeout: 12_000 }).then(() => true, () => false);
    await expect(chainer, "holding Chain Reaction draws its lane", lane && drew(chainer, "plains-orb-aim"));
    if (!lane) break;
    held = await chainer.evaluate(() => window.seen.line);
    // Five units, the orb's roll, or less where the map ends ahead.
    await expect(chainer, `the lane is no longer than the orb rolls (got ${held?.length})`, held !== null && held.length > 0 && held.length <= 5);
    await expect(chainer, "holding it starts no charge", chainer.evaluate(() => window.seen.charging === null));
    // The arrow keys walk the Mage, and the lane turns with them: the way it isn't already pointing (right is +x).
    const turnKey = turnBetween(held?.heading ?? 0, Math.PI / 2) > 1 ? "ArrowRight" : "ArrowLeft";
    await chainer.keyboard.down(turnKey);
    const turned = await chainer
      .waitForFunction((from) => window.seen.line !== null && Math.abs(Math.atan2(Math.sin(window.seen.line.heading - from), Math.cos(window.seen.line.heading - from))) > 0.5, held?.heading ?? 0, { timeout: 10_000 })
      .then(() => true, () => false);
    await expect(chainer, "the arrow keys turn the held lane", turned);
    if (tries === 0) await chainer.screenshot({ path: `${OUT}/plains-mage-fourth-5-orb-aim.png` });
    await chainer.evaluate(() => (window.seen.keyups = []));
    // Both sent at once, so nothing on the check's side waits between them.
    await Promise.all([chainer.keyboard.up(orbKey), chainer.keyboard.up(turnKey)]);
    ups = await chainer.evaluate(() => window.seen.keyups);
    framesBetween = ups.length === 2 ? ups[1] - ups[0] : NaN;
    if (framesBetween !== 0 && ups.length === 2) await zoneOf(chainer, "chainreaction", tries);
  }
  await expect(chainer, `no frame passed between letting go of the orb key and the steering key in ${tries} tries (${ups.length} keyups seen, ${framesBetween} frames between)`, framesBetween === 0);
  const aimed = await chainer.evaluate(() => window.seen.lastLine);
  const rolled = await zoneOf(chainer, "chainreaction", tries - 1);
  await expect(chainer, "letting go of Chain Reaction rolls its orb", rolled !== null);
  if (rolled) {
    await chainer.screenshot({ path: `${OUT}/plains-mage-fourth-6-orb-cast.png` });
    await expect(chainer, `the orb rolls along the lane that was held (lane ${aimed?.heading}, orb ${rolled.heading})`, aimed !== null && turnBetween(aimed.heading, rolled.heading) < 0.05);
    await expect(chainer, "the lane is gone once the key is up", chainer.evaluate(() => window.seen.line === null && document.querySelector('[data-testid="plains-orb-aim"]') === null));
    await expect(chainer, "the orb is drawn", drew(chainer, "plains-zone-chainreaction"));
    // Halfway along its 5 units, at 4 a second.
    await zoneAged(chainer, rolled, 600);
    await chainer.screenshot({ path: `${OUT}/plains-mage-fourth-7-orb.png` });
  }
  // Once it's ready again, a quick press still rolls one at once.
  await chainer.keyboard.press(await ringKey(chainer, "Chain Reaction"));
  await expect(chainer, "a quick press of Chain Reaction rolls its orb", zoneOf(chainer, "chainreaction", tries).then((zone) => zone !== null));
  await backToGarden(chainer);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-mage-fourth-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Mage fourth skill: Arcane Orb is shut until Lv. 20 and fits the tree, Meteor Shower casts in The Plains 1, and Chain Reaction's held lane turns with the keys and rolls its orb along it." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

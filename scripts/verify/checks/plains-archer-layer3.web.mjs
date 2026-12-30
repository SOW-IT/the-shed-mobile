#!/usr/bin/env node
// The Archer's layer 3 (docs/plains/plans/skills-layer3.md; shared/plainsArcherLayer3.test.ts has the rules). Two
// seeded Lv. 45 Archers, each with all three of one side's layer 3s at rank 2:
//  - In the Skills window each upgrade's detail leads to its layer 3: theirs at rank 2, the other side's not on their
//    path. Deadeye's preview draws its gold arrow, Nailing Shot's its red ring, Suppressing Fire's its struck-out "!",
//    Starfall's its three marks and Storm Wall's its wall.
//  - In The Plains 1: holding Starfall shows its three numbered marks, and letting go drops three stars on them;
//    holding Storm Wall shows the lane, and letting go rains on it. Neither leaves anything behind, so one pair serves
//    every run.
import { chromium } from "playwright";
import { failureLine } from "../../lib/checkError.mjs";
import { LAYER3_DEADEYE, LAYER3_WALLER, person } from "../../lib/sweepSeedData.mjs";
import { finish, outFolder, stepExpect } from "../../lib/webCheck.mjs";
import { backToGarden, drew, intoPlains, ringKey, signIntoWorld, zoneOf } from "../../lib/plainsSteps.mjs";

const OUT = outFolder("check-plains-archer-layer3");
// Starfall's stars, one on each mark (its row's `pulses`).
const STARS = 3;
// Long enough past Starfall's and Storm Wall's least hold (300 ms) that letting go casts.
const HOLD_MS = 500;

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

// Keeps what each frame drew: where the Archer stands, every zone, the most star numbers drawn at once, and which test
// ids were ever in the page (a held aim is gone again once the key is up).
const traceFrames = () => {
  window.seen = { me: null, zones: [], ids: {}, numbers: 0, charging: null, now: 0 };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z };
    seen.now = frame.now;
    seen.charging = frame.skills.charging;
    for (const effect of frame.effects)
      if (effect.kind === "zone" && !seen.zones.some((zone) => zone.id === effect.id)) seen.zones.push({ id: effect.id, skill: effect.skill, x: effect.x, z: effect.z });
    for (const id of ["plains-zone-starfall", "plains-zone-stormwall", "plains-starfall-aim", "plains-wall-aim"]) if (document.querySelector(`[data-testid="${id}"]`)) seen.ids[id] = true;
    const zone = document.querySelector('[data-testid="plains-zone-starfall"]');
    if (zone) seen.numbers = Math.max(seen.numbers, zone.querySelectorAll('[data-testid="plains-star-number"]').length);
  };
};

const signIn = (who) => signIntoWorld(browser, person(who).email, traceFrames);
/** Each upgrade and the layer 3 under it. */
const UNDER = { tripleshot: "deadeye", piercingarrow: "ballistabolt", pinningshot: "nailingshot", scattershot: "suppressingfire", arrowstorm: "stormwall", fallingstar: "starfall" };
/** The layer 3 node under an upgrade in the tree, shown without tapping anything: what it says, or null when there is none. */
const nodeUnder = async (page, upgrade) => {
  const node = page.getByTestId(`plains-skill-row-${UNDER[upgrade]}`);
  return (await node.waitFor({ timeout: 10_000 }).then(() => true, () => false)) ? node.getAttribute("aria-label") : null;
};
/** The Skills window: the layer 3s under the upgrades `taken` are at rank 2, those under `other` off their path. */
const readTree = async (page, who, taken, other) => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skill-board").waitFor();
  for (const upgrade of taken) {
    const said = await nodeUnder(page, upgrade);
    await expect(page, `${who}'s tree shows ${UNDER[upgrade]} under ${upgrade} at rank 2 (got "${said}")`, said !== null && /, layer 3, rank 2 of 5$/.test(said));
  }
  for (const upgrade of other) {
    const said = await nodeUnder(page, upgrade);
    await expect(page, `${who}'s tree shows ${UNDER[upgrade]} under ${upgrade}, off their path (got "${said}")`, said !== null && /, layer 3, not on your path$/.test(said));
  }
};
/** Taps the layer 3 node under an upgrade and waits for the preview to draw `drawn` (each test id, at some frame). */
const previewDraws = async (page, upgrade, drawn) => {
  const skill = UNDER[upgrade];
  await page.getByTestId(`plains-skill-row-${skill}`).click();
  const preview = `plains-skill-preview-${skill}`;
  await page.getByTestId(preview).waitFor();
  for (const id of drawn) {
    const seen = await page.waitForFunction(({ preview, id }) => document.querySelector(`[data-testid="${preview}"] [data-testid="${id}"]`) !== null, { preview, id }, { timeout: 15_000, polling: 30 }).then(() => true, () => false);
    await expect(page, `${skill}'s preview draws ${id}`, seen);
  }
};
const closeSkills = (page) => page.getByTestId("plains-skills-close").click();
/** Holds `name`'s key until the aim has shown for `HOLD_MS`, screenshots it as `shot`, and lets go. */
const holdAndLetGo = async (page, name, aim, shot) => {
  const key = await ringKey(page, name);
  await page.keyboard.down(key);
  await expect(page, `holding ${name} shows its aim`, drew(page, aim));
  await page.waitForFunction((ms) => window.seen.charging !== null && window.seen.now - window.seen.charging >= ms, HOLD_MS);
  await page.screenshot({ path: `${OUT}/${shot}` });
  await page.keyboard.up(key);
};

try {
  // 1. The Deadeye Archer: the tree, three previews, then Starfall.
  const deadeye = await signIn(LAYER3_DEADEYE);
  await readTree(deadeye, "the Deadeye Archer", ["tripleshot", "pinningshot", "fallingstar"], ["piercingarrow", "scattershot", "arrowstorm"]);
  await previewDraws(deadeye, "tripleshot", ["plains-shot-gold"]);
  await deadeye.screenshot({ path: `${OUT}/plains-archer-layer3-1-deadeye-preview.png` });
  await previewDraws(deadeye, "pinningshot", ["plains-nailed"]);
  await deadeye.screenshot({ path: `${OUT}/plains-archer-layer3-2-nailing-preview.png` });
  await previewDraws(deadeye, "fallingstar", ["plains-zone-starfall", "plains-star-number"]);
  await closeSkills(deadeye);
  await intoPlains(deadeye);
  await holdAndLetGo(deadeye, "Starfall", "plains-starfall-aim", "plains-archer-layer3-3-starfall-aim.png");
  const stars = await zoneOf(deadeye, "starfall");
  await expect(deadeye, "letting go casts Starfall", stars !== null);
  if (stars) {
    await expect(deadeye, "Starfall is drawn", drew(deadeye, "plains-zone-starfall"));
    const numbers = await deadeye.evaluate(() => window.seen.numbers);
    await expect(deadeye, `Starfall draws ${STARS} numbered marks (drew ${numbers})`, numbers === STARS);
    await deadeye.screenshot({ path: `${OUT}/plains-archer-layer3-4-starfall.png` });
  }
  await backToGarden(deadeye);
  await deadeye.context().close();

  // 2. The Storm Wall Archer: the tree, two previews, then Storm Wall.
  const waller = await signIn(LAYER3_WALLER);
  await readTree(waller, "the Storm Wall Archer", ["piercingarrow", "scattershot", "arrowstorm"], ["tripleshot", "pinningshot", "fallingstar"]);
  await previewDraws(waller, "scattershot", ["plains-hushed"]);
  await waller.screenshot({ path: `${OUT}/plains-archer-layer3-5-suppressing-preview.png` });
  await previewDraws(waller, "arrowstorm", ["plains-zone-stormwall"]);
  await closeSkills(waller);
  await intoPlains(waller);
  await holdAndLetGo(waller, "Storm Wall", "plains-wall-aim", "plains-archer-layer3-6-storm-wall-aim.png");
  const wall = await zoneOf(waller, "stormwall");
  await expect(waller, "letting go casts Storm Wall", wall !== null);
  if (wall) {
    await expect(waller, "Storm Wall is drawn", drew(waller, "plains-zone-stormwall"));
    await waller.screenshot({ path: `${OUT}/plains-archer-layer3-7-storm-wall.png` });
  }
  await backToGarden(waller);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-archer-layer3-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains Archer layer 3: each hangs under its upgrade in the Skills window with its preview, and Starfall and Storm Wall aim and cast in The Plains 1.");

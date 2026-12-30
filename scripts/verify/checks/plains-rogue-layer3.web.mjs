#!/usr/bin/env node
// The Rogue's layer 3 (docs/plains/plans/skills-layer3.md; shared/plainsRogueLayer3.test.ts has the rules). Two seeded
// Lv. 45 Rogues, each with all three of one side's layer 3s at rank 2:
//  - In the Skills window each layer 3 hangs under its upgrade: theirs at rank 2, the other side's not on their path.
//    Twin Shadows' preview draws its second glow on the dagger, Barbed Volley's its barbs, Cyclone's and Smoke Screen's
//    their spin and cloud.
//  - In The Plains 1: a press of Fan of Knives spins a Cyclone, and of Dodge throws a Smoke Screen. Neither leaves
//    anything behind, so one pair serves every run.
import { chromium } from "playwright";
import { failureLine } from "../../lib/checkError.mjs";
import { LAYER3_CYCLONE, LAYER3_SMOKE, person } from "../../lib/sweepSeedData.mjs";
import { finish, outFolder, stepExpect } from "../../lib/webCheck.mjs";
import { backToGarden, drew, intoPlains, ringKey, signIntoWorld, zoneOf } from "../../lib/plainsSteps.mjs";

const OUT = outFolder("check-plains-rogue-layer3");

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

// Keeps what each frame drew: where the Rogue stands, every zone, and which test ids were ever in the page (a spin and a
// cloud are gone again once they end).
const traceFrames = () => {
  window.seen = { me: null, zones: [], ids: {} };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z };
    for (const effect of frame.effects)
      if (effect.kind === "zone" && !seen.zones.some((zone) => zone.id === effect.id)) seen.zones.push({ id: effect.id, skill: effect.skill, x: effect.x, z: effect.z });
    for (const id of ["plains-zone-cyclone", "plains-zone-smokescreen"]) if (document.querySelector(`[data-testid="${id}"]`)) seen.ids[id] = true;
  };
};

const signIn = (who) => signIntoWorld(browser, person(who).email, traceFrames);
/** Each upgrade and the layer 3 under it. */
const UNDER = { triplestab: "flurry", backstab: "assassinate", shadowstep: "twinshadows", smokebomb: "smokescreen", bladestorm: "cyclone", daggervolley: "barbedvolley" };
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
/** Presses `name`'s key once. */
const press = async (page, name) => {
  const key = await ringKey(page, name);
  await page.keyboard.press(key);
};

try {
  // 1. The Cyclone Rogue: the tree, two previews, then Cyclone.
  const spinner = await signIn(LAYER3_CYCLONE);
  await readTree(spinner, "the Cyclone Rogue", ["triplestab", "shadowstep", "bladestorm"], ["backstab", "smokebomb", "daggervolley"]);
  await previewDraws(spinner, "shadowstep", ["plains-primed-second"]);
  await spinner.screenshot({ path: `${OUT}/plains-rogue-layer3-1-twin-shadows-preview.png` });
  await previewDraws(spinner, "bladestorm", ["plains-zone-cyclone"]);
  await spinner.screenshot({ path: `${OUT}/plains-rogue-layer3-2-cyclone-preview.png` });
  await closeSkills(spinner);
  await intoPlains(spinner);
  await press(spinner, "Cyclone");
  const spin = await zoneOf(spinner, "cyclone");
  await expect(spinner, "a press of Cyclone spins it", spin !== null);
  if (spin) {
    await expect(spinner, "Cyclone is drawn", drew(spinner, "plains-zone-cyclone"));
    await spinner.screenshot({ path: `${OUT}/plains-rogue-layer3-3-cyclone.png` });
  }
  await backToGarden(spinner);
  await spinner.context().close();

  // 2. The Smoke Screen Rogue: the tree, two previews, then Smoke Screen.
  const smoker = await signIn(LAYER3_SMOKE);
  await readTree(smoker, "the Smoke Screen Rogue", ["backstab", "smokebomb", "daggervolley"], ["triplestab", "shadowstep", "bladestorm"]);
  await previewDraws(smoker, "daggervolley", ["plains-barbed"]);
  await smoker.screenshot({ path: `${OUT}/plains-rogue-layer3-4-barbed-preview.png` });
  await previewDraws(smoker, "smokebomb", ["plains-zone-smokescreen"]);
  await closeSkills(smoker);
  await intoPlains(smoker);
  await press(smoker, "Smoke Screen");
  const cloud = await zoneOf(smoker, "smokescreen");
  await expect(smoker, "a press of Smoke Screen throws it", cloud !== null);
  if (cloud) {
    await expect(smoker, "Smoke Screen is drawn", drew(smoker, "plains-zone-smokescreen"));
    await smoker.screenshot({ path: `${OUT}/plains-rogue-layer3-5-smoke-screen.png` });
  }
  await backToGarden(smoker);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-rogue-layer3-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains Rogue layer 3: each hangs under its upgrade in the Skills window with its preview, and Cyclone and Smoke Screen cast in The Plains 1.");

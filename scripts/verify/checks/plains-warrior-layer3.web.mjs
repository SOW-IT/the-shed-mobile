#!/usr/bin/env node
// The Warrior's layer 3 (docs/plains/plans/skills-layer3.md; shared/plainsWarriorLayer3.test.ts has the rules). Two seeded
// Lv. 45 Warriors, each with all three of one side's layer 3s at rank 2:
//  - In the Skills window each layer 3 hangs under its upgrade: theirs at rank 2, the other side's not on their path.
//    Juggernaut's preview glows on the greatsword, Thornwall's has its spikes, Tempest's its rings, Rallying Cry's its
//    shout.
//  - In The Plains 1: a press of Iron Wall's key raises a Thornwall, and a press of its other side's a Rallying Cry.
//    Neither leaves anything behind, so one pair serves every run.
import { chromium } from "playwright";
import { failureLine } from "../../lib/checkError.mjs";
import { LAYER3_RALLY, LAYER3_THORNS, person } from "../../lib/sweepSeedData.mjs";
import { finish, outFolder, stepExpect } from "../../lib/webCheck.mjs";
import { backToGarden, drew, intoPlains, ringKey, signIntoWorld, zoneOf } from "../../lib/plainsSteps.mjs";

const OUT = outFolder("check-plains-warrior-layer3");

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

// Keeps what each frame drew: where the Warrior stands, every zone, and which test ids were ever in the page (a shout is
// gone again once it ends).
const traceFrames = () => {
  window.seen = { me: null, zones: [], ids: {} };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z };
    for (const effect of frame.effects)
      if (effect.kind === "zone" && !seen.zones.some((zone) => zone.id === effect.id)) seen.zones.push({ id: effect.id, skill: effect.skill, x: effect.x, z: effect.z });
    for (const id of ["plains-thornwall", "plains-zone-rallyingcry"]) if (document.querySelector(`[data-testid="${id}"]`)) seen.ids[id] = true;
  };
};

const signIn = (who) => signIntoWorld(browser, person(who).email, traceFrames);
/** Each upgrade and the layer 3 under it. */
const UNDER = { crushingblow: "staggerblow", whirlwind: "tempest", stunningcharge: "juggernaut", trample: "batteringram", fortress: "thornwall", warcry: "rallyingcry" };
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
  // 1. The Thornwall Warrior: the tree, two previews, then Thornwall.
  const thorny = await signIn(LAYER3_THORNS);
  await readTree(thorny, "the Thornwall Warrior", ["crushingblow", "stunningcharge", "fortress"], ["whirlwind", "trample", "warcry"]);
  await previewDraws(thorny, "stunningcharge", ["plains-sure-swing"]);
  await thorny.screenshot({ path: `${OUT}/plains-warrior-layer3-1-juggernaut-preview.png` });
  await previewDraws(thorny, "fortress", ["plains-thornwall"]);
  await thorny.screenshot({ path: `${OUT}/plains-warrior-layer3-2-thornwall-preview.png` });
  await closeSkills(thorny);
  await intoPlains(thorny);
  await press(thorny, "Thornwall");
  await expect(thorny, "a press of Thornwall raises its spikes", drew(thorny, "plains-thornwall"));
  await thorny.screenshot({ path: `${OUT}/plains-warrior-layer3-3-thornwall.png` });
  await backToGarden(thorny);
  await thorny.context().close();

  // 2. The Rallying Cry Warrior: the tree, two previews, then Rallying Cry.
  const crier = await signIn(LAYER3_RALLY);
  await readTree(crier, "the Rallying Cry Warrior", ["whirlwind", "trample", "warcry"], ["crushingblow", "stunningcharge", "fortress"]);
  await previewDraws(crier, "whirlwind", ["plains-tempest"]);
  await crier.screenshot({ path: `${OUT}/plains-warrior-layer3-4-tempest-preview.png` });
  await previewDraws(crier, "warcry", ["plains-zone-rallyingcry"]);
  await closeSkills(crier);
  await intoPlains(crier);
  await press(crier, "Rallying Cry");
  const shout = await zoneOf(crier, "rallyingcry");
  await expect(crier, "a press of Rallying Cry shouts it", shout !== null);
  if (shout) {
    await expect(crier, "Rallying Cry is drawn", drew(crier, "plains-zone-rallyingcry"));
    await crier.screenshot({ path: `${OUT}/plains-warrior-layer3-5-rallying-cry.png` });
  }
  await backToGarden(crier);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-warrior-layer3-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains Warrior layer 3: each hangs under its upgrade in the Skills window with its preview, and Thornwall and Rallying Cry cast in The Plains 1.");

#!/usr/bin/env node
// The Rogue's layer 3 (docs/plains/plans/skills-layer3.md; shared/plainsRogueLayer3.test.ts has the rules). Two seeded
// Lv. 45 Rogues, each with all three of one side's layer 3s at rank 2:
//  - In the Skills window each layer 3 hangs under its upgrade: theirs at rank 2, the other side's not on their path.
//    Twin Shadows' preview draws its second glow on the dagger, Barbed Volley's its barbs, Cyclone's and Smoke Screen's
//    their spin and cloud.
//  - In The Plains 1: a press of Fan of Knives spins a Cyclone, and of Dodge throws a Smoke Screen. Neither leaves
//    anything behind, so one pair serves every run.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { LAYER3_CYCLONE, LAYER3_SMOKE, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-rogue-layer3";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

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
const backToGarden = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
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
const zoneOf = (page, skill) => page.waitForFunction((skill) => window.seen.zones.find((zone) => zone.skill === skill) ?? null, skill, { timeout: 10_000 }).then((zone) => zone.jsonValue(), () => null);
const drew = (page, id) => page.waitForFunction((id) => window.seen.ids[id] === true, id, { timeout: 10_000 }).then(() => true, () => false);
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

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Rogue layer 3: each hangs under its upgrade in the Skills window with its preview, and Cyclone and Smoke Screen cast in The Plains 1." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

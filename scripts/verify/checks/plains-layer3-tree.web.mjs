#!/usr/bin/env node
// The layer 3s in the Skills window's tree (Daniel, 19 Dec 2026: "instead of "Layer 3" which requires clicking on it,
// show it as a faded skill like layer 2 (as part of the tree)"). A Mage with Triple Claw and Warp at rank 5 and Guardian
// Light at 3, no layer 3 yet, opens the Skills window and, without tapping anything, sees under each upgrade its layer 3:
//  - Claw Barrage and Singularity ready to learn (their upgrades are at rank 5),
//  - Lifeward locked, saying Guardian Light must be maxed to open it,
//  - Pyroblast, Shock Step and Hallowed Ground off their path (the other upgrades were chosen).
// Then it taps Claw Barrage in the tree, learns it, and sees it at rank 1. On a phone-sized window and a wide one.
// Learning is for good, so one Mage a run (LAYER3_READY_PEOPLE in scripts/lib/sweepSeedData.mjs).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { LAYER3_READY_PEOPLE, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-layer3-tree";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
// A small phone on its side, where the tree has least height, then a laptop.
const LANDSCAPE = { width: 844, height: 390 };
const WIDE = { width: 1280, height: 800 };
/** What each layer 3's node in the tree says, before anything is learned. */
const BEFORE = {
  clawbarrage: /^Claw Barrage, layer 3, ready to learn$/,
  singularity: /^Singularity, layer 3, ready to learn$/,
  lifeward: /^Lifeward, layer 3, locked, max Guardian Light to open$/,
  pyroblast: /^Pyroblast, layer 3, not on your path$/,
  shockstep: /^Shock Step, layer 3, not on your path$/,
  hallowedground: /^Hallowed Ground, layer 3, not on your path$/,
};

mkdirSync(OUT, { recursive: true });
const RUNS = `${OUT}/.plains-layer3-tree-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= LAYER3_READY_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: the seed has ${LAYER3_READY_PEOPLE.length} Mages with a layer 3 to learn, one a run, and they have all learned it now. Seed again for more runs.`);
  process.exit(1);
}
const email = person(LAYER3_READY_PEOPLE[run]).email;
console.log(`run ${run + 1}: signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const labelOf = async (page, skill) => (await page.getByTestId(`plains-skill-row-${skill}`).getAttribute("aria-label")) ?? "";

/** The World's Skills window, once the board has the profile (Triple Claw reads 5/5). */
const openSkills = async (page) => {
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skill-board").waitFor();
  await page.getByTestId("plains-skill-level-tripleclaw").filter({ hasText: /^5\/5$/ }).waitFor();
};

/** Every layer 3's node is in the tree, in view, saying what `want` has for it. */
const readTree = async (page, where, want) => {
  for (const [skill, said] of Object.entries(want)) {
    const node = page.getByTestId(`plains-skill-row-${skill}`);
    const there = await node.waitFor({ timeout: 10_000 }).then(() => true, () => false);
    await expect(page, `${where}: ${skill} is a node in the tree`, there);
    if (!there) continue;
    const label = await labelOf(page, skill);
    await expect(page, `${where}: ${skill}'s node says ${said} (got "${label}")`, said.test(label));
  }
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: LANDSCAPE, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  // 1. On its side: locked, ready and off-path nodes, with nothing tapped, and the spend button still on screen.
  await openSkills(page);
  await readTree(page, "landscape", BEFORE);
  await page.screenshot({ path: `${OUT}/plains-layer3-tree-1-landscape.png` });
  await page.getByTestId("plains-skill-row-clawbarrage").click();
  const spend = page.getByTestId("plains-skill-spend");
  await spend.waitFor();
  const box = await spend.boundingBox();
  await expect(page, `the spend button is on screen (at ${JSON.stringify(box)})`, box !== null && box.y + box.height <= LANDSCAPE.height);

  // 2. Wide: the same, then Claw Barrage learned from its node.
  await page.setViewportSize(WIDE);
  await openSkills(page);
  await readTree(page, "wide", BEFORE);
  await page.getByTestId("plains-skill-row-clawbarrage").click();
  await page.getByTestId("plains-skill-detail-tag").filter({ hasText: /^Rank 0 → 1$/ }).waitFor();
  await page.screenshot({ path: `${OUT}/plains-layer3-tree-2-ready.png` });
  await page.getByTestId("plains-skill-spend").click();
  await page.getByTestId("plains-skill-confirm").waitFor();
  await page.getByTestId("plains-skill-confirm-yes").click();
  await page.getByTestId("plains-skill-level-clawbarrage").filter({ hasText: /^1\/5$/ }).waitFor();
  const learned = await labelOf(page, "clawbarrage");
  await expect(page, `Claw Barrage's node reads rank 1 once learned (got "${learned}")`, /^Claw Barrage, layer 3, rank 1 of 5$/.test(learned));
  await page.screenshot({ path: `${OUT}/plains-layer3-tree-3-learned.png` });

  // 3. Loaded again, from the saved profile: still at rank 1.
  await openSkills(page);
  await page.getByTestId("plains-skill-level-clawbarrage").filter({ hasText: /^1\/5$/ }).waitFor();
  await page.getByTestId("plains-skills-close").click();
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-layer3-tree-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains layer 3 tree: each upgrade's layer 3 is a node under it, locked, ready or off the path, and one is learned from its node." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

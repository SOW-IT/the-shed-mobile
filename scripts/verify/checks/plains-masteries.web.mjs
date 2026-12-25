#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { MASTERY_READY_PEOPLE, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-masteries";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const SIZES = { landscape: { width: 844, height: 390 }, small: { width: 667, height: 375 }, portrait: { width: 390, height: 844 }, wide: { width: 1280, height: 800 } };
const BEFORE = {
  endlessclaws: /^Endless Claws, mastery, ready to learn$/,
  blackhole: /^Black Hole, mastery, ready to learn$/,
  guardianangel: /^Guardian Angel, mastery, locked, max Lifeward to open$/,
  sunfire: /^Sunfire, mastery, not on your path$/,
};

mkdirSync(OUT, { recursive: true });
const RUNS = `${OUT}/.plains-masteries-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= MASTERY_READY_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: every seeded Lv. 70 Mage has learned a mastery. Seed again for more runs.`);
  process.exit(1);
}
const email = person(MASTERY_READY_PEOPLE[run]).email;
console.log(`run ${run + 1}: signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];

const openSkills = async (page, size) => {
  await page.setViewportSize(SIZES[size]);
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skill-level-clawbarrage").filter({ hasText: /^5\/5$/ }).waitFor();
};

const readTree = async (page, size) => {
  for (const [skill, said] of Object.entries(BEFORE)) {
    const node = page.getByTestId(`plains-skill-row-${skill}`);
    await node.scrollIntoViewIfNeeded();
    const label = (await node.getAttribute("aria-label")) ?? "";
    if (!said.test(label)) failures.push(`${size}: ${skill}'s node reads "${label}", not ${said}`);
    const box = await node.boundingBox();
    if (!box || box.width < 43.99 || box.height < 43.99) failures.push(`${size}: ${skill}'s node is under 44 points to tap (${JSON.stringify(box)})`);
  }
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: SIZES.landscape, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  for (const size of Object.keys(SIZES)) {
    await openSkills(page, size);
    await page.screenshot({ path: `${OUT}/plains-masteries-${size}-0-opened.png` });
    await readTree(page, size);
    await page.getByTestId("plains-skill-row-endlessclaws").click();
    await page.getByTestId("plains-skill-detail-tag").filter({ hasText: /^0 → 1$/ }).waitFor();
    await page.getByTestId("plains-skill-spend").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/plains-masteries-${size}-1-ready.png` });
  }

  await page.getByTestId("plains-skill-spend").click();
  await page.getByTestId("plains-skill-confirm-yes").click();
  await page.getByTestId("plains-skill-level-endlessclaws").filter({ hasText: /^1\/5$/ }).waitFor();
  await openSkills(page, "landscape");
  const node = page.getByTestId("plains-skill-row-endlessclaws");
  await page.getByTestId("plains-skill-level-endlessclaws").filter({ hasText: /^1\/5$/ }).waitFor();
  await node.click();
  const label = (await node.getAttribute("aria-label")) ?? "";
  if (label !== "Endless Claws, mastery, rank 1 of 5") failures.push(`the learned mastery reads "${label}"`);
  await page.screenshot({ path: `${OUT}/plains-masteries-2-learned.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-masteries-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains masteries: at Lv. 70 the fourth layer opens under a maxed layer 3, and one is learned from the tree." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

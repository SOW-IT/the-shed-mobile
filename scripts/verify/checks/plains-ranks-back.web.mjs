#!/usr/bin/env node
// The points that came back when class skills went to rank 5 (17 Dec 2026, docs/adr/0027): a Warrior saved before
// then, with Cleave and Charge at the old rank 10 and Iron Wall at 6, opens the Skills window and sees
//  - every skill at rank 5 of 5,
//  - the notice, once, saying 11 class points came back (5 + 5 + 1),
//  - those points in the pill,
// and after "Got it", and the page loaded again, no notice and the same ranks: the save kept them.
// Dismissing is for good, so one Warrior a run (RANKS_BACK_PEOPLE in scripts/lib/sweepSeedData.mjs).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, RANKS_BACK_PEOPLE, RANKS_BACK_POINTS } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-ranks-back";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PORTRAIT = { width: 390, height: 844 };
const SKILLS = ["cleave", "rush", "ironwall"];
// Lv. 30 has 23 class points (jobPoints in shared/plainsJobs.ts); three skills at rank 5 spend 15. All three
// upgrades are open, so all 8 can be spent and the pill shows them.
const POINTS_LEFT = 8;

mkdirSync(OUT, { recursive: true });
const RUNS = `${OUT}/.plains-ranks-back-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= RANKS_BACK_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: the seed has ${RANKS_BACK_PEOPLE.length} Warriors saved in the old ranks, one a run, and they have all seen the notice now. Seed again for more runs.`);
  process.exit(1);
}
const email = person(RANKS_BACK_PEOPLE[run]).email;
console.log(`run ${run + 1}: signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const rankOf = async (page, skill) => (await page.getByTestId(`plains-skill-level-${skill}`).textContent()) ?? "";
const pointsOf = async (page) => Number(/\d+/.exec((await page.getByTestId("plains-skill-points").textContent()) ?? "")?.[0] ?? NaN);

/** The World (never The Plains: the check ends where it started), then its Skills window, once the board is drawn. */
const openSkills = async (page) => {
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skills-card").waitFor();
  await page.getByTestId("plains-skill-board").waitFor();
  // The board draws before the profile loads (every skill at 0): Cleave at 5 says it has.
  await page.getByTestId("plains-skill-level-cleave").filter({ hasText: /^5\/5$/ }).waitFor();
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: PORTRAIT, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  await openSkills(page);
  const notice = page.getByTestId("plains-ranks-back");
  await notice.waitFor();
  const said = (await notice.textContent()) ?? "";
  await expect(page, `the notice says ${RANKS_BACK_POINTS} class points came back (got "${said}")`, said.includes(`Skills now go to rank 5.`) && said.includes(`${RANKS_BACK_POINTS} class points came back`));
  for (const skill of SKILLS) {
    const shown = await rankOf(page, skill);
    await expect(page, `${skill} reads 5/5 (got "${shown}")`, shown === "5/5");
  }
  const points = await pointsOf(page);
  await expect(page, `the pill holds the ${POINTS_LEFT} points left (got ${points})`, points === POINTS_LEFT);
  await page.screenshot({ path: `${OUT}/plains-ranks-back-notice.png` });

  await page.getByTestId("plains-ranks-back-ok").click();
  await notice.waitFor({ state: "detached" });
  await page.screenshot({ path: `${OUT}/plains-ranks-back-dismissed.png` });

  // Loaded again, from the saved profile: no notice, and the ranks and points as they were.
  await openSkills(page);
  for (const skill of SKILLS) {
    const shown = await rankOf(page, skill);
    await expect(page, `${skill} still reads 5/5 once saved (got "${shown}")`, shown === "5/5");
  }
  const after = await pointsOf(page);
  await expect(page, `the ${POINTS_LEFT} points are still there once saved (got ${after})`, after === POINTS_LEFT);
  await expect(page, "the notice doesn't come again", (await page.getByTestId("plains-ranks-back").count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-ranks-back-again.png` });
  await page.getByTestId("plains-skills-close").click();
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-ranks-back-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? `Plains ranks back: a Warrior from before rank 5 sees every skill at 5 of 5, ${RANKS_BACK_POINTS} points back in a notice shown once, and the same after the save.` : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, SKILLS_BEGINNER, SKILLS_CLASSED, SKILLS_MAXED, SKILLS_SPENDER } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-skills-hud";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PORTRAIT = { width: 430, height: 900 };
const WIDE = { width: 932, height: 430 };
const SMALL = { width: 667, height: 375 };
const ROGUE_SKILLS = ["twinstab", "dodge", "fanofknives"];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const openSkills = async (who, viewport) => {
  const page = await (await browser.newContext({ ...PINNED, viewport, deviceScaleFactor: 2 })).newPage();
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
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skills-card").waitFor();
  await page.getByTestId("plains-skill-board").waitFor();
  return page;
};

const rankOf = (page, skill) => page.getByTestId(`plains-skill-level-${skill}`).textContent();
const pointsOf = async (page) => Number(/\d+/.exec((await page.getByTestId("plains-skill-points").textContent()) ?? "")?.[0] ?? NaN);

const waitForRank = (page, skill, rank) =>
  page.getByTestId(`plains-skill-level-${skill}`).filter({ hasText: new RegExp(`^${rank}$`) }).waitFor();

const badgeTopRight = async (page, skill) => {
  const tile = await page.getByTestId(`plains-skill-row-${skill}`).boundingBox();
  const badge = await page.getByTestId(`plains-skill-level-${skill}`).boundingBox();
  if (!tile || !badge) return false;
  const middle = { x: tile.x + tile.width / 2, y: tile.y + tile.height / 2 };
  return badge.x + badge.width / 2 > middle.x && badge.y + badge.height / 2 < middle.y && badge.x + badge.width <= tile.x + tile.width + 1 && badge.y >= tile.y - 1;
};

const inView = async (page, testId, viewport) => {
  const box = await page.getByTestId(testId).boundingBox();
  return box !== null && box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height;
};

try {
  const beginner = await openSkills(SKILLS_BEGINNER, PORTRAIT);
  for (const [skill, rank] of [["heavy", "2/3"], ["dash", "1/3"], ["pierce", "0/3"]]) {
    const shown = await rankOf(beginner, skill);
    await expect(beginner, `the beginner's ${skill} badge reads ${rank} (got "${shown}")`, shown === rank);
    await expect(beginner, `the ${skill} rank badge sits at the top right of its icon`, badgeTopRight(beginner, skill));
  }
  await expect(beginner, "the beginner has 3 skill points to spend", (await pointsOf(beginner)) === 3);
  await beginner.screenshot({ path: `${OUT}/plains-skills-hud-beginner.png` });

  const warrior = await openSkills(SKILLS_CLASSED, WIDE);
  await expect(warrior, "a Warrior's Skills card has no beginner skills", (await warrior.getByTestId("plains-skill-row-heavy").count()) === 0);
  for (const [skill, rank] of [["cleave", "4/10"], ["rush", "2/10"], ["ironwall", "0/10"]]) {
    const shown = await rankOf(warrior, skill);
    await expect(warrior, `the Warrior's ${skill} badge reads ${rank} (got "${shown}")`, shown === rank);
    await expect(warrior, `${skill}'s "+" is on screen in landscape`, inView(warrior, `plains-skill-learn-${skill}`, WIDE));
  }
  await warrior.getByTestId("plains-skill-row-ironwall").click();
  const detail = (await warrior.getByTestId("plains-skill-detail").textContent()) ?? "";
  await expect(warrior, `tapping Iron Wall shows its details (got "${detail}")`, /Iron Wall/.test(detail) && /30%/.test(detail) && /26s/.test(detail));
  await warrior.getByTestId("plains-skill-basic").click();
  const basic = (await warrior.getByTestId("plains-skill-detail").textContent()) ?? "";
  await expect(warrior, `tapping the basic attack shows Greatsword arc (got "${basic}")`, /Greatsword arc/.test(basic) && /150%/.test(basic));
  await warrior.screenshot({ path: `${OUT}/plains-skills-hud-warrior.png` });

  const rogue = await openSkills(SKILLS_SPENDER, WIDE);
  const ranks = await Promise.all(ROGUE_SKILLS.map((skill) => rankOf(rogue, skill)));
  const target = ROGUE_SKILLS.find((_, i) => !/^10\//.test(ranks[i] ?? "")) ?? null;
  await expect(rogue, `the Rogue has a skill left to raise (${ranks.join(", ")})`, target !== null);
  if (target !== null) {
    const before = Number(/^(\d+)\//.exec((await rankOf(rogue, target)) ?? "")?.[1] ?? NaN);
    const points = await pointsOf(rogue);
    await rogue.getByTestId(`plains-skill-learn-${target}`).click();
    await rogue.getByTestId("plains-skill-confirm").waitFor();
    await expect(rogue, `the rank stays ${before} until the spend is confirmed`, (await rankOf(rogue, target)) === `${before}/10`);
    await rogue.screenshot({ path: `${OUT}/plains-skills-hud-confirm.png` });
    await rogue.getByTestId("plains-skill-confirm-yes").click();
    await waitForRank(rogue, target, `${before + 1}/10`);
    await rogue.getByTestId("plains-skill-confirm").waitFor({ state: "detached" });
    const after = await pointsOf(rogue);
    await expect(rogue, `spending a point leaves ${points - 1} (got ${after})`, after === points - 1);
    await rogue.screenshot({ path: `${OUT}/plains-skills-hud-spent.png` });
  }

  const mage = await openSkills(SKILLS_MAXED, PORTRAIT);
  for (const skill of ["twinclaw", "blink"]) {
    await expect(mage, `${skill} reads 10/10`, (await rankOf(mage, skill)) === "10/10");
    await expect(mage, `a maxed ${skill} has no "+"`, (await mage.getByTestId(`plains-skill-learn-${skill}`).count()) === 0);
  }
  await expect(mage, "the Mage has no points left", (await pointsOf(mage)) === 0);
  await expect(mage, "Group Heal has no \"+\" with no points left", (await mage.getByTestId("plains-skill-learn-groupheal").count()) === 0);
  await mage.getByTestId("plains-skill-row-groupheal").click();
  await expect(mage, "Group Heal's raise button is off with no points left", (await mage.getByTestId("plains-skill-spend").getAttribute("aria-disabled")) === "true");
  await mage.screenshot({ path: `${OUT}/plains-skills-hud-maxed.png` });

  const small = await openSkills(SKILLS_BEGINNER, SMALL);
  for (const skill of ["heavy", "dash", "pierce"]) {
    await expect(small, `${skill}'s tile fits a 667x375 phone`, inView(small, `plains-skill-row-${skill}`, SMALL));
    await expect(small, `${skill}'s "+" fits a 667x375 phone`, inView(small, `plains-skill-learn-${skill}`, SMALL));
  }
  await small.screenshot({ path: `${OUT}/plains-skills-hud-small.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-skills-hud-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains skills HUD: rank badges at the top right, the detail panel, a confirmed spend, maxed and locked tiles, and a small landscape phone." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

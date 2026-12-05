#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { CLASSED_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-class-hud";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const CLASS_SKILLS = ["doubleshot", "rollshot", "arrowrain"];

mkdirSync(OUT, { recursive: true });
const email = person(CLASSED_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  await page.goto(`${BASE}/world`);
  const settledInGarden = async () => {
    const deadline = Date.now() + TIMEOUT_MS;
    let gardenSince = 0;
    while (Date.now() < deadline) {
      if (await page.getByTestId("plains-leave").isVisible()) {
        gardenSince = 0;
        await page.getByTestId("plains-leave").click();
        await page.getByTestId("plains-leave-garden").click();
      } else if (await page.getByTestId("world-skills").isVisible()) {
        gardenSince ||= Date.now();
        if (Date.now() - gardenSince >= 2_000) return;
      } else gardenSince = 0;
      await page.waitForTimeout(250);
    }
    throw new Error("never settled in the Garden: the Plains or a loading World kept showing");
  };
  await settledInGarden();
  await page.getByTestId("world-skills").click();
  await page.getByTestId("plains-skills-close").waitFor();
  await page.getByTestId(`plains-skill-row-${CLASS_SKILLS[0]}`).waitFor();
  for (const skill of CLASS_SKILLS) await expect(page, `the Skills card lists ${skill}`, (await page.getByTestId(`plains-skill-row-${skill}`).count()) === 1);
  await expect(page, "an Archer's Skills card has no Beginner skills", (await page.getByTestId("plains-skill-row-heavy").count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-class-skills.png` });
  await page.getByTestId("plains-skills-close").click();

  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-world-map").click();
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.getByTestId("plains-settings").click();
  await page.getByTestId("plains-setting-edit-hud").click();
  await page.getByTestId("plains-hud-editor").waitFor({ state: "attached" });

  await expect(page, "no empty band for skill chips above the hint", (await page.getByTestId("plains-hud-chip-row").count()) === 0);
  await expect(page, "no skill chips to drag", (await page.locator('[data-testid^="plains-hud-chip-"]').count()) === 0);
  const slots = await Promise.all([0, 1].map((n) => page.getByTestId(`plains-hud-slot-${n}`).getAttribute("aria-label")));
  console.log(`slots: ${slots.join(" | ")}`);
  await expect(page, `the first ring holds Double Shot (got "${slots[0]}")`, /Double Shot/.test(slots[0] ?? ""));
  await expect(page, `the second ring holds Roll Shot (got "${slots[1]}")`, /Roll Shot/.test(slots[1] ?? ""));
  await page.screenshot({ path: `${OUT}/plains-class-hud.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-class-hud-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains class HUD: the Archer's skills on the Skills card and in the Edit HUD rings, with no chip band." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

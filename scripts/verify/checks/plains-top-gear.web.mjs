#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { TOP_GEAR_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-top-gear";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const TOP_STAFF = "railsteel-staff";
const LAST_STAFF = "sunfire-staff";
const WORN = ["railsteel-helmet", "railsteel-plate"];
const OWNED = ["sunforged-helmet", "sunforged-plate"];
// The cap (MAX_LEVEL) and its class points (jobPoints): shared/plains.test.ts and plainsUpgrades.test.ts pin both. The
// seeded Mage holds 68 and has more ranks than that to buy from Lv. 70, with layer 4 (three skills, three upgrades and, since the skills rework's PR 3, three
// layer 3s at rank 5; since PR 7 Arcane Orb, an upgrade and a layer 3 under it too), so the card's pill and both
// badges say 68 (jobPointsToSpend).
const CAP = 75;
const CAP_POINTS = 68;
const TO_SPEND = 68;

mkdirSync(OUT, { recursive: true });
const email = person(TOP_GEAR_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};
// Panels fade in: a shot waits until the node and everything round it is fully opaque.
const opaque = (page, testId) =>
  page.waitForFunction((id) => {
    let node = document.querySelector(`[data-testid="${id}"]`);
    if (!node) return false;
    for (; node; node = node.parentElement) if (Number(getComputedStyle(node).opacity) < 0.99) return false;
    return true;
  }, testId);
const shown = (locator, timeout = 15_000) => locator.waitFor({ state: "attached", timeout }).then(() => true, () => false);

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("world-me").count()) > 0) {
    await page.getByTestId("world-map-open").click();
    await page.getByTestId("world-map-spot-plains1").click();
    await page.getByTestId("teleport-yes").click();
  }
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });

  const fighterShot = async (name) => {
    const marker = await page.locator('[data-testid^="plains-me-sword-"]').first().boundingBox();
    if (marker) await page.screenshot({ path: `${OUT}/${name}.png`, clip: { x: Math.max(0, marker.x - 110), y: Math.max(0, marker.y - 200), width: 260, height: 250 } });
  };
  const openBag = async () => {
    await page.getByTestId("plains-bag").click();
    await page.getByTestId("plains-fields-card").waitFor();
  };
  const equipFromBag = async (item) => {
    await openBag();
    await page.getByTestId(`fields-equip-${item}`).click();
    await page.getByTestId(`fields-equipped-${item}`).waitFor();
  };

  const bars = page.getByTestId("plains-bars");
  await expect(page, `the HUD shows Lv. ${CAP}`, (await page.getByTestId("plains-level").textContent()) === `Lv. ${CAP}`);
  await expect(page, "the EXP bar reads Top at the cap", (await bars.getByText("Top", { exact: true }).count()) === 1);
  await expect(page, "the HP bar is full and no more: your HP never reads over your most", await page.waitForFunction(() => {
    const read = /(\d+) \/ (\d+)/.exec(document.querySelector('[data-testid="plains-bars"]')?.textContent ?? "");
    return read !== null && Number(read[1]) > 0 && Number(read[1]) <= Number(read[2]);
  }).then(() => true, () => false));
  await openBag();
  for (const [id, worn] of [[TOP_STAFF, `fields-equipped-${TOP_STAFF}`], ...WORN.map((piece) => [piece, `fields-unequip-${piece}`])]) {
    await page.getByTestId(`fields-gear-${id}`).waitFor({ state: "attached" });
    if ((await page.getByTestId(worn).count()) > 0) continue;
    await page.getByTestId(`fields-equip-${id}`).click();
    await page.getByTestId(worn).waitFor();
  }
  await page.getByTestId("plains-fields-close").click();
  const settings = (await page.getByTestId("plains-settings").getAttribute("aria-label")) ?? "";
  await expect(page, `the HUD's badge says ${TO_SPEND} points to spend, not ${CAP_POINTS} (got "${settings}")`, settings.includes(`${TO_SPEND} skill points to spend`));
  const badge = (await page.getByTestId("plains-skills-badge").textContent()) ?? "";
  await expect(page, `the HUD's visible badge reads ${TO_SPEND} (got "${badge}")`, badge.trim() === String(TO_SPEND));
  await expect(page, `the Lv. ${CAP} Mage holds the Railsteel staff in The Plains 1`, await shown(page.getByTestId(`plains-me-sword-${TOP_STAFF}`)));
  await fighterShot("fighter-railsteel");
  await opaque(page, "plains-bars");
  await page.screenshot({ path: `${OUT}/hud-lv75-top.png` });

  await openBag();
  await expect(page, `the Bag shows the ${TOP_STAFF} as equipped`, await shown(page.getByTestId(`fields-equipped-${TOP_STAFF}`)));
  for (const id of WORN) await expect(page, `the Bag shows the ${id} as worn`, await shown(page.getByTestId(`fields-unequip-${id}`)));
  for (const id of [LAST_STAFF, ...OWNED]) await expect(page, `the Bag lists the ${id} to equip`, await shown(page.getByTestId(`fields-equip-${id}`)));
  await page.getByTestId(`fields-gear-${LAST_STAFF}`).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/bag-top-gear.png` });
  await page.getByTestId("plains-fields-close").click();

  await equipFromBag(LAST_STAFF);
  for (const id of OWNED) {
    await page.getByTestId(`fields-equip-${id}`).click();
    await page.getByTestId(`fields-unequip-${id}`).waitFor();
  }
  await page.getByTestId("plains-fields-close").click();
  await expect(page, "the room put the Sunfire staff in the Mage's hand", await shown(page.getByTestId(`plains-me-sword-${LAST_STAFF}`)));
  await fighterShot("fighter-sunforged-sunfire");

  await equipFromBag(TOP_STAFF);
  for (const id of WORN) {
    await page.getByTestId(`fields-equip-${id}`).click();
    await page.getByTestId(`fields-unequip-${id}`).waitFor();
  }
  await page.getByTestId("plains-fields-close").click();
  await expect(page, "the Railsteel staff is back in the Mage's hand", await shown(page.getByTestId(`plains-me-sword-${TOP_STAFF}`)));

  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });

  await page.getByTestId("world-title").click();
  // The Garden's progress query loads after the menu opens; wait for its count, then read the label whatever it says.
  await page.getByTestId("world-menu-skills").filter({ hasText: /Skills \(\d+\)/ }).waitFor().catch(() => {});
  const menuSkills = (await page.getByTestId("world-menu-skills").textContent()) ?? "";
  await expect(page, `the menu's badge reads Skills (${TO_SPEND}) (got "${menuSkills}")`, menuSkills.includes(`Skills (${TO_SPEND})`));
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skill-board").waitFor();
  const points = Number(/\d+/.exec((await page.getByTestId("plains-skill-points").textContent()) ?? "")?.[0] ?? NaN);
  await expect(page, `a Lv. ${CAP} class with no skills has ${TO_SPEND} points it can spend of its ${CAP_POINTS} (got ${points})`, points === TO_SPEND);
  await opaque(page, "plains-skill-board");
  await page.screenshot({ path: `${OUT}/skills-lv75.png` });
  await page.getByTestId("plains-skills-close").click();
  await page.getByTestId("plains-skills-card").waitFor({ state: "detached" });

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map-spot-desert3").waitFor({ state: "attached" });
  for (const map of ["desert1", "desert2", "desert3"]) await expect(page, `${map} is open to a Lv. ${CAP} player`, (await page.getByTestId(`world-map-locked-${map}`).count()) === 0);
  await page.getByTestId("world-map-close").click();
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-top-gear-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? `Plains top gear: a Lv. 75 Mage, at the top level, wore Railsteel and the Railsteel staff, then Sunforged and the Sunfire staff, all from the Bag in The Plains 1; has ${CAP_POINTS} class points, ${TO_SPEND} of them to spend, on the card and both badges; and may teleport to The Desert 3.` : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

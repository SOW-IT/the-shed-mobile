#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { POTION_PERSON, POTION_PERSON_HOLDS, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-wilfred-potions";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const ROWS = [
  { id: "red-potion", heals: 30, pack: 10 },
  { id: "greater-potion", heals: 75, pack: 4 },
  { id: "mega-potion", heals: 150, pack: 2 },
];

mkdirSync(OUT, { recursive: true });
const email = person(POTION_PERSON).email;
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
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("world-me").count()) > 0) {
    await page.getByTestId("world-title").click();
    await page.getByTestId("world-menu").waitFor();
    await page.getByTestId("world-menu-world-map").click();
    await page.getByTestId("world-map-spot-plains1").click();
    await page.getByTestId("teleport-yes").click();
  }
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  const choose = async (id) => {
    await page.getByTestId("plains-bag").click();
    await page.getByTestId("plains-fields-card").waitFor();
    await page.getByTestId(`fields-potion-${id}`).click();
    await page.getByTestId(`fields-potion-${id}-in-slot`).waitFor();
  };
  const slotShows = async (id) => {
    await page.getByTestId(`plains-potion-${id}`).waitFor({ state: "attached" });
    const count = await page.getByTestId("plains-potion-count").textContent();
    const label = (await page.getByTestId("plains-potion").getAttribute("aria-label")) ?? "";
    console.log(`slot: "${label}"`);
    return { count, label };
  };

  await choose("mega-potion");
  await expect(page, "only the chosen potion says In slot", (await page.locator('[data-testid$="-in-slot"]').count()) === 1);
  await page.screenshot({ path: `${OUT}/bag-mega-in-slot.png` });
  await page.getByTestId("plains-fields-close").click();
  const mega = await slotShows("mega-potion");
  await expect(page, `the slot counts ${POTION_PERSON_HOLDS["mega-potion"]} mega potions (got "${mega.count}")`, mega.count === `${POTION_PERSON_HOLDS["mega-potion"]}`);
  await expect(page, `the slot reads as a mega potion that heals 150 (got "${mega.label}")`, mega.label.startsWith(`Mega potion, ${POTION_PERSON_HOLDS["mega-potion"]} left, heals 150`));
  await page.getByTestId("plains-potions").screenshot({ path: `${OUT}/slot-mega.png` });

  await choose("greater-potion");
  await page.getByTestId("plains-fields-close").click();
  const greater = await slotShows("greater-potion");
  await expect(page, `the slot counts ${POTION_PERSON_HOLDS["greater-potion"]} greater potions (got "${greater.count}")`, greater.count === `${POTION_PERSON_HOLDS["greater-potion"]}`);
  await page.getByTestId("plains-potions").screenshot({ path: `${OUT}/slot-greater.png` });

  await choose("red-potion");
  await page.getByTestId("plains-fields-close").click();
  const red = await slotShows("red-potion");
  await expect(page, `the slot counts ${POTION_PERSON_HOLDS["red-potion"]} red potions (got "${red.count}")`, red.count === `${POTION_PERSON_HOLDS["red-potion"]}`);
  await page.getByTestId("plains-potions").screenshot({ path: `${OUT}/slot-red.png` });
  await page.screenshot({ path: `${OUT}/plains-slot-red.png` });

  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  const wilfred = page.getByLabel("Wilfred Teh, gear shop", { exact: true }).first();
  await wilfred.waitFor({ state: "attached" });
  const box = await wilfred.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.getByTestId("world-shop").waitFor();
  await page.getByTestId("world-shop-tab-potions").click();
  await page.getByTestId("wilfred-item-mega-potion").waitFor();
  for (const row of ROWS) {
    const text = (await page.getByTestId(`wilfred-item-${row.id}`).textContent()) ?? "";
    await expect(page, `the ${row.id} row says it heals ${row.heals} HP (got "${text}")`, text.includes(`Heals ${row.heals} HP`));
    const held = await page.getByTestId(`wilfred-held-${row.id}`).textContent();
    await expect(page, `the ${row.id} row counts ${POTION_PERSON_HOLDS[row.id]} held (got "${held}")`, held === `You have ${POTION_PERSON_HOLDS[row.id]} / 100`);
    for (const packs of [1, 5]) {
      const count = row.pack * packs;
      const label = await page.getByTestId(`wilfred-buy-${row.id}-${count}`).textContent();
      await expect(page, `the ${row.id} row has a Buy ${count} button for ${packs} coin(s) (got "${label}")`, label === `Buy ${count}${packs}`);
    }
  }
  await expect(page, "Wilfred doesn't sell blue potions", (await page.getByTestId("wilfred-item-blue-potion").count()) === 0);
  await page.screenshot({ path: `${OUT}/wilfred-potions.png` });
  await page.getByTestId("world-shop-close").click();
  await page.getByTestId("world-shop").waitFor({ state: "detached" });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/wilfred-potions-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Wilfred's potions: red, greater and mega rows with their packs, and the Bag puts each in the potion slot." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

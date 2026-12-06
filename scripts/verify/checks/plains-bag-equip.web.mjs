#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { BAG_EQUIP_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-bag-equip";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const OWN_SWORD = "bronze-sword";
const SPARE_SWORD = "starter-sword";

mkdirSync(OUT, { recursive: true });
const email = person(BAG_EQUIP_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};
const shown = (locator, timeout = 15_000) => locator.waitFor({ state: "attached", timeout }).then(() => true, () => false);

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

  const fighterShot = async (name) => {
    const marker = await page.locator('[data-testid^="plains-me-sword-"]').first().boundingBox();
    if (marker) await page.screenshot({ path: `${OUT}/${name}.png`, clip: { x: Math.max(0, marker.x - 110), y: Math.max(0, marker.y - 170), width: 220, height: 220 } });
  };
  const equipFromBag = async (sword) => {
    await page.getByTestId("plains-bag").click();
    await page.getByTestId("plains-fields-card").waitFor();
    await page.getByTestId(`fields-equip-${sword}`).click();
    await page.getByTestId(`fields-equipped-${sword}`).waitFor();
  };

  if ((await page.getByTestId(`plains-me-sword-${OWN_SWORD}`).count()) === 0) {
    await equipFromBag(OWN_SWORD);
    await page.getByTestId("plains-fields-close").click();
    await page.getByTestId(`plains-me-sword-${OWN_SWORD}`).waitFor({ state: "attached" });
  }
  await fighterShot("fighter-bronze-sword");

  await equipFromBag(SPARE_SWORD);
  await expect(page, "the Bag in a map no longer says to change gear back in the Garden", (await page.getByText("Change your gear back in the Garden.").count()) === 0);
  await expect(page, "the Bronze sword can be equipped again from the Bag", await shown(page.getByTestId(`fields-equip-${OWN_SWORD}`)));
  await page.screenshot({ path: `${OUT}/bag-starter-equipped.png` });
  await page.getByTestId("plains-fields-close").click();
  await expect(page, "the room put the Starter sword in the fighter's hand without leaving the map", await shown(page.getByTestId(`plains-me-sword-${SPARE_SWORD}`)));
  await expect(page, "still in The Plains 1 after equipping", (await page.getByTestId("plains-me").count()) === 1);
  await fighterShot("fighter-starter-sword");

  await equipFromBag(OWN_SWORD);
  await page.getByTestId("plains-fields-close").click();
  await expect(page, "the Bronze sword is back in the fighter's hand", await shown(page.getByTestId(`plains-me-sword-${OWN_SWORD}`)));
  await page.screenshot({ path: `${OUT}/plains-bronze-sword-back.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-bag-equip-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Bag equip: swapped swords from the Bag inside The Plains 1 and the room put each in the fighter's hand." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

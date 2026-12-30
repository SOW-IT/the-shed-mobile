#!/usr/bin/env node
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { monsterInView } from "../../lib/plainsFighter.mjs";
import { traceWalker, walkThroughGate } from "../../lib/plainsWalkToGate.mjs";
import { HIGHLANDS_PERSON, person } from "../../lib/sweepSeedData.mjs";
import { BASE, finish, outFolder, signInAs, stepExpect } from "../../lib/webCheck.mjs";
import { panInto, teleport } from "../../lib/plainsBossCheck.mjs";
import { arriveIn, insideWindow } from "../../lib/plainsSteps.mjs";

const OUT = outFolder("check-plains-highlands");
const TIMEOUT_MS = 60_000;
const MAX_TELEPORT_TRIES = 4;
const LEAVE_TRY_MS = 10_000;
const SMALL_PHONE = { width: 667, height: 375 };
const ROOMY = { width: 900, height: 700 };

const email = person(HIGHLANDS_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

const toGarden = async (page) => {
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  for (let attempt = 1; (await page.getByTestId("plains-me").count()) > 0; attempt++) {
    if ((await page.getByTestId("plains-leave-garden").count()) === 0) await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    const last = attempt === MAX_TELEPORT_TRIES;
    try {
      await page.getByTestId("world-me").waitFor({ state: "attached", timeout: last ? TIMEOUT_MS : LEAVE_TRY_MS });
    } catch (error) {
      if (last) throw error;
    }
  }
};

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.addInitScript(traceWalker);
  await signInAs(page, email);
  await page.goto(`${BASE}/world`);
  await toGarden(page);

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await expect(page, "the World map's window fits a 667x375 phone held sideways", insideWindow(page));
  await panInto(page, "world-map-spot-highlands2");
  await expect(page, 'the World map shows "The Highlands" region', page.getByTestId("world-map-board").getByText("The Highlands", { exact: true }).isVisible());
  await expect(page, "The Highlands 1 to 3 are open to a Lv. 24 player", (await page.getByTestId("world-map-locked-highlands1").count()) + (await page.getByTestId("world-map-locked-highlands2").count()) + (await page.getByTestId("world-map-locked-highlands3").count()) === 0);
  await expect(page, "The Highlands 2 reads Lv. 21-24", page.getByTestId("world-map-spot-highlands2").getByText("Lv. 21-24", { exact: true }).isVisible());
  await page.screenshot({ path: `${OUT}/plains-highlands-world-map-667.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await page.setViewportSize(ROOMY);
  await teleport(page, "highlands2", "The Highlands 2");
  await page.getByTestId("plains-minimap-portal-ruins1").waitFor({ state: "attached" });
  await expect(page, "The Highlands 2 has no shut gate any more", (await page.getByTestId("plains-minimap-shut").count()) === 0);
  await expect(page, "a monster of The Highlands 2 comes into view", monsterInView(page, "highlands2"));
  await page.screenshot({ path: `${OUT}/plains-highlands-2.png` });

  await toGarden(page);
  await teleport(page, "highlands3", "The Highlands 3");
  await page.getByTestId("plains-minimap-portal-highlands2").waitFor({ state: "attached" });
  await expect(page, "a monster of The Highlands 3 comes into view", monsterInView(page, "highlands3"));
  await page.screenshot({ path: `${OUT}/plains-highlands-3.png` });

  await toGarden(page);
  await teleport(page, "highlands1", "The Highlands 1");
  await page.getByTestId("plains-minimap-portal-forest3").waitFor({ state: "attached" });
  await expect(page, "a monster of The Highlands 1 comes into view", monsterInView(page, "highlands1"));
  await page.screenshot({ path: `${OUT}/plains-highlands-1.png` });
  await expect(page, "walked onto The Highlands 1's gate back to The Forest 3", walkThroughGate(page, "highlands1", "forest3", "The Forest 3"));
  await arriveIn(page, "The Forest 3");
  await page.getByTestId("plains-minimap-portal-highlands1").waitFor({ state: "attached" });
  await page.getByTestId("plains-portal-highlands1").waitFor({ state: "attached" });
  await page.screenshot({ path: `${OUT}/plains-highlands-forest3-gate.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-highlands-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains highlands: the World map shows The Highlands, The Highlands 2 has its gate to The Ruins 1 and no shut gate, and The Highlands 1's gate walks back to The Forest 3, beside its new far gate.");

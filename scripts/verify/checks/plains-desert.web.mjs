#!/usr/bin/env node
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { monsterInView } from "../../lib/plainsFighter.mjs";
import { traceWalker, walkThroughGate } from "../../lib/plainsWalkToGate.mjs";
import { DESERT_PERSON, person } from "../../lib/sweepSeedData.mjs";
import { BASE, finish, outFolder, signInAs, stepExpect } from "../../lib/webCheck.mjs";
import { panInto, teleport, toGarden } from "../../lib/plainsBossCheck.mjs";
import { arriveIn, insideWindow } from "../../lib/plainsSteps.mjs";

const OUT = outFolder("check-plains-desert");
const TIMEOUT_MS = 60_000;
const SMALL_PHONE = { width: 667, height: 375 };
const ROOMY = { width: 900, height: 700 };
const PHONE = { width: 390, height: 844 };

const email = person(DESERT_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

try {
  const context = await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2 });
  await context.addInitScript(traceWalker);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await signInAs(page, email);
  await page.goto(`${BASE}/world`);
  await toGarden(page);

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await expect(page, "the World map's window fits a 667x375 phone held sideways", insideWindow(page));
  await panInto(page, "world-map-spot-desert2");
  await expect(page, 'the World map shows "The Desert" region', page.getByTestId("world-map-board").getByText("The Desert", { exact: true }).isVisible());
  await expect(page, "The Desert 1 is open to a Lv. 50 player", (await page.getByTestId("world-map-locked-desert1").count()) === 0);
  await expect(page, "The Desert 2 and 3 are locked to a Lv. 50 player (teleport needs Lv. 52 and 57)", (await page.getByTestId("world-map-locked-desert2").count()) > 0 && (await page.getByTestId("world-map-locked-desert3").count()) > 0);
  await expect(page, "The Desert 1 reads Lv. 47-52", page.getByTestId("world-map-spot-desert1").getByText("Lv. 47-52", { exact: true }).isVisible());
  await page.screenshot({ path: `${OUT}/plains-desert-world-map-667.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await page.setViewportSize(ROOMY);
  await teleport(page, "desert1", "The Desert 1");
  await page.getByTestId("plains-minimap-portal-desert2").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap-portal-mountains3").waitFor({ state: "attached" });
  // No gate back to The Highlands 3 (Daniel, 11 Dec: "for highlands 3, it shouldn't connect directly to desert 1").
  await expect(page, "The Desert 1 has no gate to The Highlands 3", (await page.getByTestId("plains-minimap-portal-highlands3").count()) === 0);
  await expect(page, "a monster of The Desert 1 comes into view", monsterInView(page, "desert1"));
  await expect(page, "a Lv. 50 player has an EXP bar to fill, not the cap's Top", (await page.getByTestId("plains-level").textContent()) === "Lv. 50" && (await page.getByTestId("plains-bars").getByText("Top", { exact: true }).count()) === 0 && (await page.getByTestId("plains-bars").getByText(/^\d+%$/).count()) === 1);
  await page.screenshot({ path: `${OUT}/plains-desert-1.png` });
  await expect(page, "walked through The Desert 1's far gate into The Desert 2, above the Lv. 50 player's teleport level", walkThroughGate(page, "desert1", "desert2", "The Desert 2"));
  await arriveIn(page, "The Desert 2");
  await page.getByTestId("plains-minimap-portal-desert3").waitFor({ state: "attached" });
  await expect(page, "a monster of The Desert 2 comes into view", monsterInView(page, "desert2"));
  await page.screenshot({ path: `${OUT}/plains-desert-2.png` });

  await toGarden(page);
  await page.setViewportSize(PHONE);
  await teleport(page, "highlands3", "The Highlands 3");
  await page.getByTestId("plains-minimap-portal-outpost").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap-portal-highlands2").waitFor({ state: "attached" });
  await expect(page, "The Highlands 3 has no gate to The Desert 1", (await page.getByTestId("plains-minimap-portal-desert1").count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-desert-highlands3-gates-390.png` });
  await toGarden(page);
  await teleport(page, "desert1", "The Desert 1");
  await page.getByTestId("plains-minimap-portal-mountains3").waitFor({ state: "attached" });
  await page.screenshot({ path: `${OUT}/plains-desert-1-gates-390.png` });
  await toGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-desert-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains desert: the World map shows The Desert with The Desert 2 and 3 locked at Lv. 50, The Desert 1 teleports in, its far gate walks into The Desert 2, and The Highlands 3 and The Desert 1 have no gate to each other.");

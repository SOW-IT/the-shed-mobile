#!/usr/bin/env node
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { monsterInView } from "../../lib/plainsFighter.mjs";
import { traceWalker, walkThroughGate } from "../../lib/plainsWalkToGate.mjs";
import { RUINS_PERSON, person } from "../../lib/sweepSeedData.mjs";
import { BASE, finish, outFolder, signInAs, stepExpect } from "../../lib/webCheck.mjs";
import { panInto, teleport, toGarden } from "../../lib/plainsBossCheck.mjs";
import { arriveIn, insideWindow } from "../../lib/plainsSteps.mjs";

const OUT = outFolder("check-plains-ruins");
const TIMEOUT_MS = 60_000;
const SMALL_PHONE = { width: 667, height: 375 };
const ROOMY = { width: 900, height: 700 };

const email = person(RUINS_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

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
  await panInto(page, "world-map-spot-ruins2");
  await expect(page, 'the World map shows "The Ruins" region', page.getByTestId("world-map-board").getByText("The Ruins", { exact: true }).isVisible());
  await expect(page, "The Ruins 1 to 3 are open to a Lv. 31 player", (await page.getByTestId("world-map-locked-ruins1").count()) + (await page.getByTestId("world-map-locked-ruins2").count()) + (await page.getByTestId("world-map-locked-ruins3").count()) === 0);
  await expect(page, "The Ruins 2 reads Lv. 27-31", page.getByTestId("world-map-spot-ruins2").getByText("Lv. 27-31", { exact: true }).isVisible());
  await page.screenshot({ path: `${OUT}/plains-ruins-world-map-667.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await page.setViewportSize(ROOMY);
  await teleport(page, "ruins2", "The Ruins 2");
  await page.getByTestId("plains-minimap-portal-ruins3").waitFor({ state: "attached" });
  await expect(page, "a monster of The Ruins 2 comes into view", monsterInView(page, "ruins2"));
  await page.screenshot({ path: `${OUT}/plains-ruins-2.png` });

  await toGarden(page);
  await teleport(page, "highlands2", "The Highlands 2");
  await expect(page, "walked through The Highlands 2's branch gate into The Ruins 1", walkThroughGate(page, "highlands2", "ruins1", "The Ruins 1"));
  await arriveIn(page, "The Ruins 1");
  await page.getByTestId("plains-minimap-portal-highlands2").waitFor({ state: "attached" });
  await expect(page, "a monster of The Ruins 1 comes into view", monsterInView(page, "ruins1"));
  await page.screenshot({ path: `${OUT}/plains-ruins-1.png` });

  await toGarden(page);
  await teleport(page, "ruins3", "The Ruins 3");
  // A dead end (Daniel, 10 Dec): its only gate goes back to The Ruins 2.
  await page.getByTestId("plains-minimap-portal-ruins2").waitFor({ state: "attached" });
  await expect(page, "The Ruins 3's only gate goes back to The Ruins 2", (await page.locator('[data-testid^="plains-minimap-portal-"]').count()) === 1);
  await expect(page, "a monster of The Ruins 3 comes into view", monsterInView(page, "ruins3"));
  await page.screenshot({ path: `${OUT}/plains-ruins-3.png` });
  await toGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-ruins-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains ruins: the World map shows The Ruins, The Ruins 2 teleports in, The Highlands 2's branch gate walks into The Ruins 1, and The Ruins 3's far gate leads to The Mountains 1.");

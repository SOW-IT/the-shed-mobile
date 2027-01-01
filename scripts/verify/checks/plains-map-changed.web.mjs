#!/usr/bin/env node
// A map that has changed shape since an app was published (Daniel, 13 Dec 2026: "get a msg to update when they are on
// the older map"). The page's hello is rewritten on its way to the real room, so the room answers as it would an app
// with an older drawing of The Plains 1:
//  - one that says its layout hears the map has changed, with an Update button and a way back to the Garden;
//  - once it has updated (here, the page loads again and says the layout it really has) it walks in and plays.
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person } from "../../lib/sweepSeedData.mjs";
import { panInto } from "../../lib/plainsBossCheck.mjs";
import { BASE, finish, outFolder, signInAs, stepExpect } from "../../lib/webCheck.mjs";

const OUT = outFolder("check-plains-map-changed");
const TIMEOUT_MS = 60_000;
const LANDSCAPE = { width: 844, height: 390 };
const WHO = 9;

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

/** What the page's app says of its layout: "real", "older" (a round behind) or "silent" (from before layouts). */
let app = "real";
const helloAs = (text) => {
  const message = JSON.parse(text);
  if (message.t !== "hello" || app === "real") return text;
  const { layout, ...rest } = message;
  if (typeof layout !== "number") throw new Error("the app's hello doesn't say which layout it has");
  return JSON.stringify(app === "older" ? { ...rest, layout: layout - 1 } : rest);
};

const enterPlains = async (page) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await panInto(page, "world-map-spot-plains1");
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
};
const plays = async (page) => {
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
};
const leavePlains = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
const gardenFromCard = async (page) => {
  await page.getByRole("button", { name: "Back to the Garden" }).click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: LANDSCAPE, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.routeWebSocket(/\/rooms\//, (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((text) => server.send(helloAs(text)));
  });
  await signInAs(page, person(WHO).email);
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) await leavePlains(page);

  app = "older";
  await enterPlains(page);
  const card = page.getByTestId("plains-outdated");
  await card.waitFor();
  await expect(page, "the card says the map has changed", card.getByText("This map has changed. Update to play it.").isVisible());
  await expect(page, "nobody is drawn on the field", (await page.getByTestId("plains-me").count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-map-changed-1-update.png` });
  await gardenFromCard(page);

  app = "silent";
  await enterPlains(page);
  await page.getByText("The Plains 1 isn't open to you right now.").waitFor();
  await expect(page, "an app from before layouts isn't drawn on the field either", (await page.getByTestId("plains-me").count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-map-changed-2-before-layouts.png` });
  await gardenFromCard(page);

  app = "older";
  await enterPlains(page);
  await page.getByTestId("plains-update").waitFor();
  app = "real";
  await page.getByTestId("plains-update").click();
  await plays(page);
  await expect(page, "updated, they walk in with no card over the field", (await card.count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-map-changed-3-updated.png` });
  await leavePlains(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-map-changed-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains map changed: an app behind a map's layout is told to update and can go back to the Garden, and plays once it has updated.");

#!/usr/bin/env node
// Who's at the arcade: three people open the Garden's arcade, one after
// another, and each stands on a spot of their own beside it (arcadeSpots.ts),
// facing it, with their name over them. A fourth person, in the Garden, taps
// each of them and gets that person's card, then taps the arcade, which still
// opens, and is walked to a fourth spot. Then `?preview=arcade-crowd`, eight
// made-up people there, two of them round again.
//
// The World's accessible targets don't take clicks themselves (the stage
// above them does), so a click lands at a target's middle, as a finger would.
// The checks before this one share the backend and accounts, so everyone
// walks to the Garden first and steps away from the arcade.
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { BASE, finish, outFolder, readSeed, signInAs } from "../../lib/webCheck.mjs";
import { clickMiddle, inGarden, settled, worldNameOf } from "../../lib/worldSteps.mjs";

const OUT = outFolder("check-arcade-crowd");
const seed = readSeed();
// Left of the fountain, above the notices board below it.
const BY_THE_BIRDBATH = 0.47;
const TIMEOUT_MS = 60_000;
// Two people's names apart on screen: more than a finger's slop.
const APART_PX = 24;

const browser = await chromium.launch();
const failures = [];
const shot = (page, name) => page.screenshot({ path: `${OUT}/arcade-crowd-${name}.png` });
const toGarden = async (page) => {
  await settled(page);
  if (await inGarden(page)) return;
  const pad = page.getByRole("button", { name: "Go to The Garden", exact: true });
  if ((await pad.count()) > 0) await clickMiddle(page, pad.first());
  else {
    // No pad to the Garden where you are (your home, where home-furniture
    // leaves the admin when it runs first): the title's menu goes there.
    await page.getByTestId("world-title").click();
    const menu = page.getByLabel("Go to the Garden", { exact: true });
    await menu.first().waitFor({ timeout: 5000 }).catch(() => {});
    if ((await menu.count()) === 0) throw new Error(`not in the Garden and no way there from "${await page.getByTestId("world-title").getAttribute("aria-label")}"`);
    await menu.first().click();
  }
  await page.waitForFunction(() => document.querySelector('[data-testid="world-title"]')?.getAttribute("aria-label")?.startsWith("Garden"), null, { timeout: 30_000 });
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
const signedIn = async (email, step) => {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 } })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await signInAs(page, email);
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-title").waitFor();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  await toGarden(page);
  // Away from the arcade, by the birdbath, each somewhere else.
  const stage = await page.getByTestId("world-stage").boundingBox();
  await page.mouse.click(stage.x + stage.width * (0.3 + 0.04 * step), stage.y + stage.height * BY_THE_BIRDBATH);
  return page;
};
// Where each person's target is on this page's screen, by name.
const targetsOn = (page, names) =>
  page.evaluate(
    (wanted) =>
      Object.fromEntries(
        [...document.querySelectorAll('[role="button"][aria-label]')]
          .filter((e) => wanted.includes(e.getAttribute("aria-label")))
          .map((e) => {
            const r = e.getBoundingClientRect();
            return [e.getAttribute("aria-label"), { x: r.x + r.width / 2, y: r.y + r.height / 2 }];
          })
      ),
    names
  );
const target = (page, name) => page.getByRole("button", { name, exact: true }).first();

try {
  const players = [seed.people.admin, seed.people.staff, seed.people.leader];
  const names = players.map(worldNameOf);
  const pages = [];
  for (const [i, email] of players.entries()) pages.push(await signedIn(email, i));
  const watcher = await signedIn(seed.people.finance, 3);
  await settled(watcher);
  await shot(watcher, "before");

  // One after another, as people do: each walks over and the arcade opens.
  for (const page of pages) {
    await clickMiddle(page, target(page, "Arcade"));
    const opened = await page.getByTestId("world-arcade").waitFor({ timeout: 20_000 }).then(() => true, () => false);
    if (!opened) failures.push(`${await page.getByTestId("world-me").getAttribute("aria-label")}: the arcade didn't open`);
    await settled(page);
  }
  await settled(watcher);
  await shot(watcher, "watching");
  await shot(pages[0], "mine");

  // Three spots, apart.
  const at = await targetsOn(watcher, names);
  const missing = names.filter((name) => !at[name]);
  if (missing.length > 0) failures.push(`not in the Garden for the watcher: ${missing.join(", ")}`);
  const placed = names.filter((name) => at[name]);
  for (const [i, a] of placed.entries()) {
    for (const b of placed.slice(i + 1)) {
      const gap = Math.hypot(at[a].x - at[b].x, at[a].y - at[b].y);
      if (gap < APART_PX) failures.push(`${a} and ${b} stand on top of each other (${Math.round(gap)}px apart)`);
    }
  }

  // Tapping each opens that person's card. A card stands over whoever is
  // behind its person, so each is put away (tapping yourself) before the next.
  for (const name of placed) {
    await clickMiddle(watcher, target(watcher, name));
    const card = watcher.getByTestId("world-person-hud");
    const theirs = await card
      .locator(`[aria-label*="${name}"]`)
      .first()
      .waitFor({ timeout: 5000 })
      .then(() => true, () => false);
    if (!theirs) {
      failures.push(`tapping ${name} at the arcade didn't open their card`);
      await shot(watcher, `tap-${name.replace(/\W+/g, "-")}`);
    }
    if (name === placed.at(-1)) await shot(watcher, "card");
    await clickMiddle(watcher, watcher.getByTestId("world-me"));
    await watcher.getByTestId("world-person-hud").locator('[role="button"]').first().waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
  }

  // The arcade itself still opens, and the watcher gets a spot of their own.
  await clickMiddle(watcher, target(watcher, "Arcade"));
  const opened = await watcher.getByTestId("world-arcade").waitFor({ timeout: 20_000 }).then(() => true, () => false);
  if (!opened) failures.push("the watcher's tap on the arcade, with three people beside it, didn't open it");
  await watcher.getByTestId("world-arcade-close").click();
  await watcher.getByTestId("world-arcade").waitFor({ state: "hidden" }).catch(() => {});
  await settled(pages[0]);
  const all = await targetsOn(pages[0], [...names.slice(1), worldNameOf(seed.people.finance)]);
  const mine = await pages[0].getByTestId("world-me").boundingBox();
  const spots = [...Object.values(all), { x: mine.x + mine.width / 2, y: mine.y + mine.height / 2 }];
  if (spots.length < 4) failures.push(`only ${spots.length} of the four at the arcade seen by ${names[0]}`);
  for (const [i, a] of spots.entries()) {
    for (const b of spots.slice(i + 1)) if (Math.hypot(a.x - b.x, a.y - b.y) < APART_PX) failures.push("two of the four at the arcade share a spot");
  }
  await shot(pages[0], "four");

  // Everyone steps away, so the next check finds the arcade clear.
  for (const [i, page] of [...pages, watcher].entries()) {
    const close = page.getByTestId("world-arcade-close");
    if (await close.isVisible()) await close.click();
    const stage = await page.getByTestId("world-stage").boundingBox();
    await page.mouse.click(stage.x + stage.width * (0.35 + 0.1 * i), stage.y + stage.height * BY_THE_BIRDBATH);
  }

  // The preview: eight made-up people at the arcade.
  await pages[0].goto(`${BASE}/world?preview=arcade-crowd`);
  await pages[0].getByTestId("world-title").waitFor();
  await toGarden(pages[0]);
  const crowd = ["Ada T.", "Ben T.", "Cal T.", "Dot T.", "Eve T.", "Fay T.", "Gil T.", "Hal T."];
  await target(pages[0], crowd[0]).waitFor({ state: "attached", timeout: 20_000 });
  await settled(pages[0]);
  const shown = await targetsOn(pages[0], crowd);
  const absent = crowd.filter((name) => !shown[name]);
  if (absent.length > 0) failures.push(`preview: ${absent.join(", ")} not at the arcade`);
  await shot(pages[0], "preview");
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}

finish(failures, "Arcade: three people who open it stand apart beside it, each can be tapped, and it still opens for a fourth, on a spot of their own.");

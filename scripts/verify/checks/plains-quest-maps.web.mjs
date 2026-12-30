#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { KIT_PERSON, person } from "../../lib/sweepSeedData.mjs";
import { panInto } from "../../lib/plainsBossCheck.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-quest-maps";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const HERE = "forest1";
const TOP_DOWN = ["cloudtop3", "cloudtop2", "cloudtop", "metro4", "metro3", "metro2", "metro1", "caverns4", "caverns3", "caverns2", "caverns1", "desert3", "desert2", "desert1", "mountains3", "mountains2", "mountains1", "terraces4", "terraces3", "terraces2", "terraces1", "ruins3", "ruins2", "ruins1", "highlands3", "highlands2", "highlands1", "beach2", "beach1", "forest3", "forest2", "forest1", "plains3", "plains2", "plains1"];
const PORTRAIT = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const intoForest = async (viewport) => {
  const page = await (await browser.newContext({ ...PINNED, viewport, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(KIT_PERSON).email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }
  await page.getByTestId("world-map-open").click();
  await panInto(page, `world-map-spot-${HERE}`);
  await page.getByTestId(`world-map-spot-${HERE}`).click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  return page;
};

const openQuests = async (page) => {
  await page.getByTestId("plains-settings").click();
  await page.getByTestId("plains-settings-card").waitFor();
  await page.getByTestId("plains-tab-quests").click();
  await page.getByTestId("quest-maps").waitFor();
  await page.getByTestId("quest-map-done-plains1").filter({ hasText: "1/3" }).waitFor();
};

const headerOrder = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid^="quest-map-"]')].map((node) => node.dataset.testid).filter((id) => /^quest-map-[a-z]+\d?$/.test(id)).map((id) => id.replace("quest-map-", "")));
const expanded = (page, map) => page.getByTestId(`quest-map-${map}`).getAttribute("aria-expanded");
// A claimed row fits when its title isn't cut off and every chip and the total sit inside the row.
const fits = (page, id) =>
  page.getByTestId(`quest-${id}`).evaluate((row, id) => {
    const title = row.querySelector("div[dir=auto]");
    const edge = row.getBoundingClientRect();
    const inside = [...row.querySelectorAll(`[data-testid="quest-defeated-${id}"] *`)].every((node) => {
      const box = node.getBoundingClientRect();
      return box.width === 0 || (box.left >= edge.left - 0.5 && box.right <= edge.right + 0.5);
    });
    return title !== null && title.scrollWidth <= title.clientWidth && inside;
  }, id);
const SCROLLED_WITHIN_MS = 3000;
const inView = (page, testId, viewport) =>
  page
    .waitForFunction(
      ({ id, height }) => {
        const header = document.querySelector(`[data-testid="${id}"]`);
        const box = header?.getBoundingClientRect();
        return box !== undefined && header.checkVisibility({ visibilityProperty: true }) && box.width > 0 && box.height > 0 && box.top >= 0 && box.bottom <= height;
      },
      { id: testId, height: viewport.height },
      { timeout: SCROLLED_WITHIN_MS },
    )
    .then(() => true, () => false);

try {
  const page = await intoForest(PORTRAIT);
  await openQuests(page);
  const order = await headerOrder(page);
  await expect(page, `the maps run from the last added (The Metro 2) down to The Plains 1 (got ${order.join(", ")})`, order.join() === TOP_DOWN.join());
  await expect(page, "the map you are on starts open", (await expanded(page, HERE)) === "true");
  for (const map of TOP_DOWN.filter((map) => map !== HERE)) await expect(page, `${map} starts closed`, (await expanded(page, map)) === "false");
  await expect(page, "the map you are on is scrolled into view", inView(page, `quest-map-${HERE}`, PORTRAIT));
  await expect(page, "the map you are on is marked Here", (await page.getByTestId(`quest-map-here-${HERE}`).count()) === 1);
  await expect(page, "Into the woods shows under the open map", (await page.getByTestId("quest-into-the-woods").count()) === 1);
  await expect(page, "closed maps hide their quests", (await page.getByTestId("quest-more-snail-trouble").count()) === 0);
  const badge = await page.getByTestId("plains-tab-quests-badge").textContent();
  await expect(page, `the Quests tab counts the 1 quest ready to claim (got "${badge}")`, badge === "1");
  await page.screenshot({ path: `${OUT}/plains-quest-maps-open.png` });

  await page.getByTestId("quest-map-plains1").click();
  await page.getByTestId("quest-more-snail-trouble").waitFor();
  await expect(page, "tapping The Plains 1 opens it", (await expanded(page, "plains1")) === "true");
  await expect(page, "the claimed and ready quests show under The Plains 1", (await page.getByTestId("quest-snail-trouble").count()) === 1);
  await expect(page, "the ready quest says to claim it at the signpost", (await page.getByTestId("quest-ready-more-snail-trouble").count()) === 1);
  const claimed = page.getByTestId("quest-defeated-snail-trouble");
  await expect(page, "the claimed quest shows the snails it took", (await claimed.getAttribute("aria-label")) === "Claimed. Defeated 12 green snails.");
  await expect(page, "the claimed quest totals its kills", (await page.getByTestId("quest-defeated-total-snail-trouble").textContent()) === "12 defeated");
  await page.screenshot({ path: `${OUT}/plains-quest-maps-plains1.png` });

  await page.getByTestId("quest-map-plains3").click();
  await page.getByTestId("quest-defeated-still-stumped").waitFor();
  await expect(page, "a claimed two-monster quest shows each monster's kills", (await page.getByTestId("quest-defeated-still-stumped").getAttribute("aria-label")) === "Claimed. Defeated 20 stumps and 10 red snails.");
  await expect(page, "a claimed two-monster quest totals both", (await page.getByTestId("quest-defeated-total-still-stumped").textContent()) === "30 defeated");
  await expect(page, "the claimed two-monster quest fits on a phone", fits(page, "still-stumped"));
  await page.getByTestId("quest-map-done-plains3").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/plains-quest-maps-claimed.png` });

  // The widest claimed row: three monsters and "48 defeated" don't fit one line at 390 px, so the chips wrap.
  await page.getByTestId("quest-map-caverns2").click();
  await page.getByTestId("quest-defeated-the-burrows").waitFor();
  await expect(page, "a claimed three-monster quest shows each monster's kills", (await page.getByTestId("quest-defeated-the-burrows").getAttribute("aria-label")) === "Claimed. Defeated 24 glow-worms, 16 moles and 8 pale newts.");
  await expect(page, "a claimed three-monster quest totals all three", (await page.getByTestId("quest-defeated-total-the-burrows").textContent()) === "48 defeated");
  await expect(page, "the claimed three-monster quest fits on a phone, its chips wrapped rather than cut off", fits(page, "the-burrows"));
  await page.getByTestId("quest-defeated-the-burrows").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/plains-quest-maps-claimed-three.png` });

  await page.getByTestId(`quest-map-${HERE}`).click();
  await page.getByTestId("quest-into-the-woods").waitFor({ state: "detached" });
  await expect(page, "tapping the open map closes it", (await expanded(page, HERE)) === "false");

  await page.getByTestId("plains-tab-settings").click();
  await page.getByTestId("plains-setting-edit-hud").waitFor();
  await page.screenshot({ path: `${OUT}/plains-menu-settings.png` });
  await page.getByTestId("plains-tab-skills").click();
  await page.getByTestId("plains-skill-board").waitFor();
  await page.screenshot({ path: `${OUT}/plains-menu-skills.png` });
  await page.context().close();

  const wide = await intoForest(LANDSCAPE);
  await openQuests(wide);
  await expect(wide, "the map you are on is in view in landscape", inView(wide, `quest-map-${HERE}`, LANDSCAPE));
  await expect(wide, "the menu card fits a landscape phone", inView(wide, "plains-menu-tabs", LANDSCAPE));
  await wide.screenshot({ path: `${OUT}/plains-quest-maps-landscape.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-quest-maps-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Quests tab: maps from the highest down, the map you're on open and in view, done counts, a ready badge, claimed quests' kills, and maps that open and close." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

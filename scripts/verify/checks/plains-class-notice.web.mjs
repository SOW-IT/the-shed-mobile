#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { CLASS_NOTICE_PERSON, CLASS_QUESTED_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-class-notice";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const TRAINERS = [
  { place: "Garden", lines: ["Archer: Josh Kim", "Rogue: Wilfred Teh"] },
  { place: "Café", lines: ["Warrior: Josh Quek", "Mage: Sijin Yang"] },
];
const PLAINS_TITLE = "Lv. 10: go back to the Garden for class advancement";
const WORLD_TITLE = "Lv. 10: class advancement";
const SCREENS = [
  { width: 900, height: 700 },
  { width: 667, height: 375 },
];
const CLEAR_OF = ["plains-attack", "plains-skill-q", "plains-skill-e", "plains-skill-r", "plains-skill-f", "plains-potions", "plains-bars", "plains-bag", "plains-minimap", "plains-chat-open", "plains-reactions-open", "plains-settings", "plains-leave"];
const LOCKED = [
  { id: "apprentice-bow", label: "Archers only" },
  { id: "apprentice-dagger", label: "Rogues only" },
  { id: "apprentice-greatsword", label: "Warriors only" },
  { id: "apprentice-staff", label: "Mages only" },
];

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const signIn = async (who) => {
  const email = person(who).email;
  console.log(`signed in as ${email}`);
  const page = await (await browser.newContext({ ...PINNED, viewport: SCREENS[0], deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }
  return page;
};

const noticeText = async (page) => {
  const notice = page.getByTestId("class-notice");
  await notice.waitFor();
  const columns = await Promise.all(TRAINERS.map(async ({ place }) => (await page.getByTestId(`class-notice-${place}`).textContent()) ?? ""));
  return { title: await page.getByTestId("class-notice-title").textContent(), columns };
};

const namesTrainers = async (page, where, columns) => {
  for (const [i, { place, lines }] of TRAINERS.entries()) {
    const want = `${place.toUpperCase()}${lines.join("")}`;
    await expect(page, `${where} lists the ${place}'s trainers as "${want}" (got "${columns[i]}")`, columns[i].toUpperCase() === want.toUpperCase());
  }
};

const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

try {
  const page = await signIn(CLASS_NOTICE_PERSON);
  const garden = await noticeText(page);
  await expect(page, `the Garden's notice says "${WORLD_TITLE}" (got "${garden.title}")`, garden.title === WORLD_TITLE);
  await namesTrainers(page, "the Garden's notice", garden.columns);
  await page.screenshot({ path: `${OUT}/garden-notice.png` });

  const wilfred = page.getByLabel("Wilfred Teh, gear shop", { exact: true }).first();
  await wilfred.waitFor({ state: "attached" });
  const box = await wilfred.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.getByTestId("world-shop").waitFor();
  await page.getByTestId("world-shop-tab-swords").click();
  await page.getByTestId("wilfred-item-apprentice-bow").waitFor();
  for (const { id, label } of LOCKED) {
    const shown = await page.getByTestId(`wilfred-locked-${id}`).textContent();
    await expect(page, `a beginner sees "${label}" on the ${id} (got "${shown}")`, shown === label);
    await expect(page, `a beginner has no Buy button on the ${id}`, (await page.getByTestId(`wilfred-buy-${id}`).count()) === 0);
  }
  await expect(page, "a beginner can still buy the steel sword", (await page.getByTestId("wilfred-buy-steel-sword").count()) === 1);
  await page.getByTestId("wilfred-item-apprentice-staff").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/wilfred-class-weapons.png` });
  await page.getByTestId("world-shop").getByRole("button", { name: "Close", exact: true }).click();
  await page.getByTestId("world-shop").waitFor({ state: "detached" });

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  for (const screen of SCREENS) {
    await page.setViewportSize(screen);
    await page.waitForFunction(([w, h]) => window.innerWidth === w && window.innerHeight === h, [screen.width, screen.height]);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const plains = await noticeText(page);
    await expect(page, `at ${screen.width}x${screen.height} the Plains notice says "${PLAINS_TITLE}" (got "${plains.title}")`, plains.title === PLAINS_TITLE);
    await namesTrainers(page, `at ${screen.width}x${screen.height} the Plains notice`, plains.columns);
    const notice = await page.getByTestId("class-notice").boundingBox();
    await expect(page, `at ${screen.width}x${screen.height} the notice is on screen (${JSON.stringify(notice)})`, notice.x >= 0 && notice.y >= 0 && notice.x + notice.width <= screen.width && notice.y + notice.height <= screen.height);
    for (const id of CLEAR_OF) {
      const other = await page.getByTestId(id).first().boundingBox();
      if (!other) {
        failures.push(`at ${screen.width}x${screen.height} ${id} has no box`);
        continue;
      }
      await expect(page, `at ${screen.width}x${screen.height} the notice is clear of ${id} (${JSON.stringify(notice)} vs ${JSON.stringify(other)})`, !overlaps(notice, other));
    }
    // The Bag's tap box is 44 points; the pill you see is its only child, and that's what sits under the bars.
    const bag = await page.getByTestId("plains-bag").boundingBox();
    const pill = await page.getByTestId("plains-bag").locator(":scope > div").first().boundingBox();
    const bars = await page.getByTestId("plains-bars").boundingBox();
    if (bag && pill && bars) {
      await expect(page, `at ${screen.width}x${screen.height} the Bag is under the bars (${JSON.stringify(pill)} vs ${JSON.stringify(bars)})`, pill.y >= bars.y + bars.height && bag.y + bag.height <= screen.height);
      await expect(page, `at ${screen.width}x${screen.height} the Bag is at the bars' right end (${JSON.stringify(bag)} vs ${JSON.stringify(bars)})`, bag.x > bars.x + bars.width / 2 && Math.abs(bag.x + bag.width - (bars.x + bars.width)) <= 1);
      for (const id of ["plains-attack", "plains-skill-q", "plains-skill-e", "plains-skill-r", "plains-skill-f", "plains-potions"]) {
        const other = await page.getByTestId(id).first().boundingBox();
        await expect(page, `at ${screen.width}x${screen.height} the Bag is clear of ${id} (${JSON.stringify(bag)} vs ${JSON.stringify(other)})`, other !== null && !overlaps(bag, other));
      }
    } else failures.push(`at ${screen.width}x${screen.height} the Bag or the bars have no box`);
    await page.screenshot({ path: `${OUT}/plains-notice-${screen.width}x${screen.height}.png` });
  }
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });

  const quested = await signIn(CLASS_QUESTED_PERSON);
  await quested.getByTestId("quest-mark-grey").first().waitFor({ state: "attached" });
  await expect(quested, "no notice once a class quest is accepted", (await quested.getByTestId("class-notice").count()) === 0);
  await quested.screenshot({ path: `${OUT}/garden-quest-accepted.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-class-notice-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains class notice: a Lv. 10 beginner is told where to find each trainer in the Garden and The Plains, clear of the HUD at 900x700 and 667x375; class weapons say who they're for; no notice once a quest is accepted." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

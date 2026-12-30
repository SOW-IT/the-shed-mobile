#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { CHAT_PEOPLE, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-chat-reactions";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const REACTION = { id: "cheer", icon: "🎉" };

mkdirSync(OUT, { recursive: true });
const [watcherEmail, talkerEmail] = CHAT_PEOPLE.map((i) => person(i).email);
const line = `plains hello ${Date.now() % 100_000}`;
console.log(`${watcherEmail} watches ${talkerEmail} say "${line}"`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const intoPlains = async (email) => {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) === 0) {
    await page.getByTestId("world-map-open").click();
    await page.getByTestId("world-map-spot-plains1").click();
    await page.getByTestId("teleport-yes").click();
    await page.getByTestId("plains-me").waitFor({ state: "attached" });
  }
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  return page;
};

const textIn = (page, selector) => page.locator(selector).allTextContents();

try {
  const watching = await intoPlains(watcherEmail);
  const talking = await intoPlains(talkerEmail);
  await watching.getByTestId("plains-other").first().waitFor({ state: "attached" });

  await talking.getByTestId("plains-chat-open").click();
  await talking.getByTestId("world-chat-input").fill(line);
  await talking.getByTestId("world-chat-input").press("Enter");
  await talking.getByTestId("plains-chat-close").click();
  await watching.locator('[data-testid="plains-talk-other"] [data-testid="world-bubble"]', { hasText: line }).waitFor();
  await watching.screenshot({ path: `${OUT}/plains-chat-bubble-other.png` });
  await talking.locator('[data-testid="plains-talk-me"] [data-testid="world-bubble"]', { hasText: line }).waitFor();
  await talking.screenshot({ path: `${OUT}/plains-chat-bubble-own.png` });

  await talking.getByTestId("plains-reactions-open").click();
  await talking.getByTestId("plains-reactions").waitFor();
  await expect(talking, "the reactions dialog offers a grid of reactions", (await talking.locator('[data-testid^="plains-reaction-"]').count()) >= 6);
  await talking.screenshot({ path: `${OUT}/plains-reactions-dialog.png` });
  await talking.getByTestId(`plains-reaction-${REACTION.id}`).click();
  await talking.getByTestId("plains-reactions").waitFor({ state: "detached" });
  await talking.locator('[data-testid="plains-talk-me"] [data-testid="world-emote"]', { hasText: REACTION.icon }).waitFor();
  await watching.locator('[data-testid="plains-talk-other"] [data-testid="world-emote"]', { hasText: REACTION.icon }).waitFor();
  await watching.screenshot({ path: `${OUT}/plains-reaction-other.png` });
  console.log(`watcher sees over the other fighter: ${JSON.stringify(await textIn(watching, '[data-testid="plains-talk-other"]'))}`);

  await expect(watching, "no separate Skills button in the top row", (await watching.getByTestId("plains-skills").count()) === 0);
  await expect(watching, "no separate Quests button in the top row", (await watching.getByTestId("plains-quests").count()) === 0);
  await watching.getByTestId("plains-settings").click();
  await watching.getByTestId("plains-settings-card").waitFor();
  for (const tab of ["skills", "quests", "settings"]) await expect(watching, `the Settings card has a ${tab} tab`, (await watching.getByTestId(`plains-tab-${tab}`).count()) === 1);
  await expect(watching, "the Settings tab is open first", (await watching.getByTestId("plains-tab-settings").getAttribute("aria-selected")) === "true");
  await watching.getByTestId("plains-setting-edit-hud").waitFor();
  await watching.screenshot({ path: `${OUT}/plains-menu-settings.png` });
  await watching.getByTestId("plains-tab-skills").click();
  await watching.getByTestId("plains-skills-card").waitFor();
  await watching.getByTestId("plains-skill-points").waitFor();
  await watching.screenshot({ path: `${OUT}/plains-menu-skills.png` });
  await watching.getByTestId("plains-tab-quests").click();
  await watching.getByTestId("quest-card").waitFor();
  await watching.locator('[data-testid^="quest-"]').first().waitFor();
  await watching.screenshot({ path: `${OUT}/plains-menu-quests.png` });
  await watching.getByTestId("quest-card-close").click();
  await watching.getByTestId("quest-card").waitFor({ state: "detached" });

  for (const page of [talking, watching]) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-chat-reactions-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains chat and reactions: a line and a reaction show over the fighter for both players, and Skills, Quests and Settings are tabs of one Settings card." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

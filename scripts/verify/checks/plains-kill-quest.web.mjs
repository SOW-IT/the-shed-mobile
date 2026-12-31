#!/usr/bin/env node
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, QUEST_KILLER, QUEST_KILLER_QUESTS } from "../../lib/sweepSeedData.mjs";
import { BASE, finish, outFolder, signInAs, stepExpect } from "../../lib/webCheck.mjs";
import { gateCleared } from "../../lib/plainsSteps.mjs";

const OUT = outFolder("check-plains-kill-quest");
const TIMEOUT_MS = 60_000;
const FIGHT_MS = 45_000;
const STEP_MS = 1500;
const MAP_SPAN = 24;
const CLEAR_OF_GATE = 4;
const IN_REACH = 1.2;
const COUNTED = "snail-trouble";
const OTHERS = Object.keys(QUEST_KILLER_QUESTS).filter((id) => id !== COUNTED);

const fighter = person(QUEST_KILLER);
const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

const traceFrames = () => {
  window.questSeen = { me: null, monsters: [] };
  window.plainsTrace = (frame) => {
    window.questSeen = { me: { x: frame.me.x, z: frame.me.z }, monsters: frame.monsters.map((m) => ({ x: m.x, z: m.z })) };
  };
  window.questNearest = () => {
    const { me, monsters } = window.questSeen;
    const dot = document.querySelector('[data-testid="plains-minimap-me"]')?.getBoundingClientRect();
    const board = document.querySelector('[data-testid="plains-minimap-me"]')?.parentElement?.getBoundingClientRect();
    if (!me || !dot || !board) return null;
    const perUnit = board.width / 24;
    const portals = [...document.querySelectorAll('[data-testid^="plains-minimap-portal-"]')].map((node) => {
      const at = node.getBoundingClientRect();
      return { x: me.x + (at.x + at.width / 2 - (dot.x + dot.width / 2)) / perUnit, z: me.z + (at.y + at.height / 2 - (dot.y + dot.height / 2)) / perUnit };
    });
    let best = null;
    for (const m of monsters) {
      if (portals.some((p) => Math.hypot(m.x - p.x, m.z - p.z) < 4)) continue;
      const dx = m.x - me.x;
      const dz = m.z - me.z;
      const distance = Math.hypot(dx, dz);
      if (!best || distance < best.distance) best = { dx, dz, distance };
    }
    return best;
  };
};

const keysToward = (near) => [Math.abs(near.dx) > 0.4 ? (near.dx > 0 ? "ArrowRight" : "ArrowLeft") : null, Math.abs(near.dz) > 0.4 ? (near.dz > 0 ? "ArrowDown" : "ArrowUp") : null].filter(Boolean);

const trackerRows = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid^="plains-quest-tracker-"]')].map((node) => ({ id: node.dataset.testid.replace("plains-quest-tracker-", ""), text: node.textContent })));

const fightUntilTracked = async (page) => {
  const until = Date.now() + FIGHT_MS;
  while ((await page.getByTestId("plains-quest-tracker").count()) === 0) {
    if (Date.now() > until) throw new Error(`no kill showed a quest in ${FIGHT_MS / 1000} s of fighting`);
    const near = await page.evaluate(() => window.questNearest());
    const close = near !== null && near.distance <= IN_REACH;
    const keys = close ? [" "] : near ? keysToward(near) : [];
    for (const key of keys) await page.keyboard.down(key);
    await page
      .waitForFunction(
        ({ reach, close }) => {
          if (document.querySelector('[data-testid="plains-quest-tracker"]')) return true;
          const now = window.questNearest();
          return close ? !now || now.distance > reach + 0.5 : (now?.distance ?? Infinity) <= reach;
        },
        { reach: IN_REACH, close },
        { timeout: STEP_MS }
      )
      .catch(() => {});
    for (const key of keys) await page.keyboard.up(key);
  }
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await signInAs(page, fighter.email);
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) === 0) {
    await page.getByTestId("world-map-open").click();
    await page.getByTestId("world-map-spot-plains1").click();
    await page.getByTestId("teleport-yes").click();
    await page.getByTestId("plains-me").waitFor({ state: "attached" });
  }
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.questSeen.me !== null);
  await page.getByTestId("plains-minimap-me").waitFor({ state: "attached" });
  if (!(await page.evaluate(gateCleared, { span: MAP_SPAN, clear: CLEAR_OF_GATE }))) {
    await page.keyboard.down("d");
    await page.waitForFunction(gateCleared, { span: MAP_SPAN, clear: CLEAR_OF_GATE });
    await page.keyboard.up("d");
  }

  await fightUntilTracked(page);
  const rows = await trackerRows(page);
  console.log(`after a kill in The Plains 1: ${JSON.stringify(rows)}`);
  await page.getByTestId("plains-quest-tracker").screenshot({ path: `${OUT}/plains-kill-quest-0-tracker.png` });
  await page.screenshot({ path: `${OUT}/plains-kill-quest-1-field.png` });
  await expect(page, `a kill in The Plains 1 shows ${COUNTED}, the quest it counts toward (got ${rows.map((row) => row.id).join(", ") || "nothing"})`, rows.some((row) => row.id === COUNTED));
  const counted = rows.find((row) => row.id === COUNTED);
  const shown = counted?.text.match(/^(\d+) \/ 7 green snails, (\d+) \/ 3 sprouts, (\d+) \/ 2 blue snails$/)?.slice(1).map(Number) ?? [];
  const seeded = QUEST_KILLER_QUESTS[COUNTED].progress;
  const within = [["green-snail", 7], ["sprout", 3], ["blue-snail", 2]].every(([kind, goal], i) => shown[i] >= seeded[kind] && shown[i] <= goal);
  await expect(page, `${COUNTED} reads "n / 7 green snails, n / 3 sprouts, n / 2 blue snails", each from its seeded count up to its goal, at least one kill more in all (got ${JSON.stringify(counted?.text)})`, shown.length === 3 && within && shown.reduce((a, b) => a + b, 0) > seeded["green-snail"] + seeded.sprout + seeded["blue-snail"]);
  for (const id of OTHERS) await expect(page, `a kill in The Plains 1 shows nothing for ${id}, a quest on another map for other monsters`, !rows.some((row) => row.id === id));
  await expect(page, `the tracker shows one quest, not every quest accepted (got ${rows.length})`, rows.length === 1);
} catch (error) {
  failures.push(failureLine(error));
  for (const context of browser.contexts()) for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-kill-quest-failed.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains quest tracker: a kill shows the quest it counts toward and none of the others accepted.");

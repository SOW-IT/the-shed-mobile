#!/usr/bin/env node
// The Rogue's fourth skill (docs/plains/plans/skills-layer3.md, section 4; shared/plainsRogueFourth.test.ts has the
// rules, how much of each hit a shadow copies among them). Two seeded Lv. 45 Rogues, Shadow Clone at rank 5:
//  - On the Twin Fang path: Shadow Dance hangs under Twin Fang at rank 2, Shadow Army off its path. In The Highlands 1 a
//    press of the fourth key calls one shadow, which stands by the Rogue while they stab a monster.
//  - On the Split Shade path: Shadow Army's three shadows stand by the Rogue, and go when their time is up. The check
//    waits for that at the gate it came in by, having hit nothing: standing among the boars for 8 s got a Rogue killed.
// Nothing is learned, so one of each serves every run.
import { chromium } from "playwright";
import { failureLine } from "../../lib/checkError.mjs";
import { drinkIfHurt, keysRound, nearestTo } from "../../lib/plainsFighter.mjs";
import { FOURTH_ARMY, FOURTH_DANCE, person } from "../../lib/sweepSeedData.mjs";
import { finish, outFolder, stepExpect } from "../../lib/webCheck.mjs";
import { intoHighlands, labelOf, openSkills, ringKey, signIntoWorld } from "../../lib/plainsSteps.mjs";

const OUT = outFolder("check-plains-rogue-fourth");
/** Close enough to stab: inside the Rogue's reach. */
const STAB = 1;
/** How long, on the room's clock, each step of walking or stabbing lasts. */
const STEP_MS = 250;
/** How long the check hunts for a monster to hit before giving up. */
const HUNT_MS = 45_000;
/** The Rogue drinks one of the seed's Grand elixirs under this much HP while hunting: the boars felled them (CI, 18 to 21 Dec 2026). */
const DRINK_BELOW = 200;

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

// Keeps, from each frame, where the Rogue is, the monsters alive, their shadows, how many shadows were drawn at most, and
// whether a monster near them lost HP while the shadows were out.
const traceFrames = () => {
  window.seen = { me: null, now: 0, monsters: [], shadows: null, drawn: 0, hurt: false, hp: {} };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead };
    seen.monsters = frame.monsters.filter((m) => m.hp > 0).map((m) => ({ id: m.id, x: m.x, z: m.z }));
    seen.shadows = frame.me.shadows && frame.now < frame.me.shadows.until ? frame.me.shadows : null;
    seen.drawn = Math.max(seen.drawn, document.querySelectorAll('[data-testid="plains-me"] [data-testid="plains-shadow-clone"]').length);
    for (const m of frame.monsters) {
      if (seen.shadows && seen.hp[m.id] !== undefined && m.hp < seen.hp[m.id]) seen.hurt = true;
      seen.hp[m.id] = m.hp;
    }
  };
};

const signIn = (who) => signIntoWorld(browser, person(who).email, traceFrames);
/** Back to the Garden: through the leave menu, or the defeat card's button if a boar beat the Rogue while they hunted. */
const backToGarden = async (page) => {
  const defeated = page.getByTestId("plains-defeated").getByText("Back to the Garden", { exact: true });
  if ((await page.getByTestId("plains-defeated").count()) > 0) await defeated.click();
  else {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
  }
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
/** Holds `keys` for STEP_MS of the room's clock. */
const hold = async (page, keys) => {
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS);
  for (const key of keys) await page.keyboard.up(key);
};
/**
 * Walks to the nearest monster, round the map's walls, and stabs it with the basic attack (Space), until `done` holds in
 * the page or HUNT_MS pass. Whether it held.
 */
const hunt = async (page, done) => {
  const until = Date.now() + HUNT_MS;
  while (Date.now() < until) {
    if (await page.evaluate(done)) return true;
    await drinkIfHurt(page, DRINK_BELOW);
    const { me, monsters } = await page.evaluate(() => window.seen);
    if (!me || me.dead || monsters.length === 0) {
      await hold(page, []);
      continue;
    }
    const near = nearestTo(me, monsters);
    await hold(page, Math.hypot(near.x - me.x, near.z - me.z) > STAB ? await keysRound("highlands1", me, near) : ["Space"]);
  }
  return page.evaluate(done);
};

try {
  // 1. The Shadow Dance Rogue: the tree, then their shadow.
  const dance = await signIn(FOURTH_DANCE);
  await openSkills(dance);
  const shown = await labelOf(dance, "shadowdance");
  await expect(dance, `Shadow Dance hangs under Twin Fang at rank 2 (got "${shown}")`, shown !== null && /, layer 3, rank 2 of 5$/.test(shown));
  const army = await labelOf(dance, "shadowarmy");
  await expect(dance, `Shadow Army is off the Shadow Dance path (got "${army}")`, army !== null && /, layer 3, not on your path$/.test(army));
  await dance.getByTestId("plains-skill-row-shadowdance").click();
  await dance.getByTestId("plains-skill-preview-shadowdance").waitFor();
  await dance.screenshot({ path: `${OUT}/plains-rogue-fourth-1-tree.png` });
  await dance.getByTestId("plains-skills-close").click();
  await intoHighlands(dance);
  // Up to a monster first: the shadow is out 8 s, and on #1032's CI run the walk to the nearest one took them all.
  const close = await hunt(dance, () => window.seen.me !== null && window.seen.monsters.some((m) => Math.hypot(m.x - window.seen.me.x, m.z - window.seen.me.z) <= 1.5));
  await expect(dance, "the Rogue walks up to a monster", close);
  await dance.keyboard.press(await ringKey(dance, "Shadow Dance"));
  await expect(dance, "a press of Shadow Dance calls the shadow", dance.waitForFunction(() => window.seen.shadows?.skill === "shadowdance").then(() => true, () => false));
  await expect(dance, "one shadow stands by the Rogue", dance.waitForFunction(() => window.seen.drawn === 1, undefined, { timeout: 5_000 }).then(() => true, () => false));
  const struck = await hunt(dance, () => window.seen.hurt && window.seen.shadows !== null);
  await expect(dance, "with the shadow out, the Rogue stabs a monster", struck);
  await dance.screenshot({ path: `${OUT}/plains-rogue-fourth-2-dance.png` });
  await expect(dance, "Shadow Dance's shadow stays only one", dance.evaluate(() => window.seen.drawn === 1));
  await backToGarden(dance);
  await dance.context().close();

  // 2. The Shadow Army Rogue: three shadows.
  const armyRogue = await signIn(FOURTH_ARMY);
  await intoHighlands(armyRogue);
  await armyRogue.keyboard.press(await ringKey(armyRogue, "Shadow Army"));
  await expect(armyRogue, "a press of Shadow Army calls the shadows", armyRogue.waitForFunction(() => window.seen.shadows?.skill === "shadowarmy").then(() => true, () => false));
  await expect(armyRogue, "three shadows stand by the Rogue", armyRogue.waitForFunction(() => window.seen.drawn === 3, undefined, { timeout: 5_000 }).then(() => true, () => false));
  // The shadows fade in over 0.3 s: the picture is of them once they're in.
  await armyRogue.waitForFunction(() => window.seen.shadows !== null && window.seen.now >= window.seen.shadows.at + 800);
  await armyRogue.screenshot({ path: `${OUT}/plains-rogue-fourth-3-army.png` });
  // Gone, none is drawn.
  await expect(armyRogue, "the shadows go when their time is up", armyRogue.waitForFunction(() => window.seen.shadows === null && document.querySelectorAll('[data-testid="plains-me"] [data-testid="plains-shadow-clone"]').length === 0, undefined, { timeout: 15_000 }).then(() => true, () => false));
  await backToGarden(armyRogue);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-rogue-fourth-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains Rogue fourth skill: Shadow Dance's shadow and Shadow Army's three stand by their Rogue while they stab, then go.");

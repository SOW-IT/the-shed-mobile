#!/usr/bin/env node
// The Archer's fourth skill (docs/plains/plans/skills-layer3.md, section 4; shared/plainsArcherFourth.test.ts has the
// rules). Two seeded Lv. 45 Archers, Hawk Companion at rank 5:
//  - On the Raptor path: Sky Hunter hangs under Raptor at rank 2, Eagle Eye off its path. In The Highlands 1 a press of the
//    fourth key calls the hawk, which circles the Archer until they hit a monster, then circles that monster, pecking it.
//  - On the Scout Hawk path: with Eagle Eye's hawk up, each monster the Archer hits wears its gold eye.
// Nothing is learned, so one of each serves every run.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { teleport } from "../../lib/plainsBossCheck.mjs";
import { keysRound, nearestTo } from "../../lib/plainsFighter.mjs";
import { FOURTH_EAGLE, FOURTH_SKY, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-archer-fourth";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
/** Close enough to shoot: inside the Archer's 5.5. */
const SHOT = 4.5;
/** Close enough to call the hawk: a step or two from a shot, with nothing hit yet. */
const CALL_FROM = 6;
/** How long, on the room's clock, each step of walking or shooting lasts. */
const STEP_MS = 250;
/** How long the check hunts for a monster to hit before giving up. */
const HUNT_MS = 45_000;
/** How many times the check calls a hawk in all. */
const CALLS = 3;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

// Keeps, from each frame, where the Archer is, the monsters alive, the hawk's target, and which test ids were ever drawn.
const traceFrames = () => {
  window.seen = { me: null, now: 0, monsters: [], hawk: null, ids: {}, spots: {} };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, dead: frame.me.dead };
    seen.monsters = frame.monsters.filter((m) => m.hp > 0).map((m) => ({ id: m.id, x: m.x, z: m.z }));
    seen.hawk = frame.me.hawk ?? null;
    for (const [id, selector] of [
      ["hawk-over-me", '[data-testid="plains-me"] [data-testid^="plains-companion-hawk-"]'],
      ["hawk-over-monster", '[data-testid^="plains-monster"] [data-testid^="plains-companion-hawk-"]'],
      ["spotted", '[data-testid="plains-spotted"]'],
    ])
    {
      const drawn = document.querySelector(selector);
      if (!drawn) continue;
      if (id === "spotted") {
        seen.ids[id] = true;
        continue;
      }
      // The hawk is moved outside React, so being on the page isn't enough: it counts once it has been seen, not faded
      // out, at two spots across its circle at least 8 px apart (Fable on #1041).
      const style = getComputedStyle(drawn);
      if (Number(style.opacity) < 0.9) continue;
      const x = new DOMMatrixReadOnly(style.transform).m41;
      seen.spots[id] ??= x;
      if (Math.abs(x - seen.spots[id]) >= 8) seen.ids[id] = true;
    }
  };
};

const signIn = async (who) => {
  const context = await browser.newContext({ ...PINNED, viewport: WIDE, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(who).email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) await backToGarden(page);
  return page;
};
const backToGarden = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
const openSkills = async (page) => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skill-board").waitFor();
};
const labelOf = async (page, skill) => {
  const node = page.getByTestId(`plains-skill-row-${skill}`);
  return (await node.waitFor({ timeout: 10_000 }).then(() => true, () => false)) ? node.getAttribute("aria-label") : null;
};
/**
 * Into The Highlands 1: its deer and boars take a Lv. 45 Archer several arrows, where The Plains 1's snails fall to one
 * and leave the hawk nothing alive to peck.
 */
const intoHighlands = async (page) => {
  await teleport(page, "highlands1", "The Highlands 1");
  await page.waitForFunction(() => window.seen.me !== null);
  // The world's veil fades out as the map comes in: wait it out, so the pictures are of the field.
  await page.waitForFunction(() => {
    const veil = document.querySelector('[data-testid="world-veil"]');
    return veil === null || Number(getComputedStyle(veil).opacity) === 0;
  }, undefined, { timeout: 10_000, polling: 50 });
};
/**
 * Up to a monster before calling the hawk: it stays 12 to 14 s, and with one person's 6 monsters on the map the walk to
 * the nearest can take most of that.
 */
const upToOne = (page) => hunt(page, (near) => window.seen.me !== null && window.seen.monsters.some((m) => Math.hypot(m.x - window.seen.me.x, m.z - window.seen.me.z) <= near), CALL_FROM);
/** The key of the ring that holds `name`, once it is ready. */
const ringKey = (page, name) =>
  page.waitForFunction((label) => {
    const ring = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => el.getAttribute("aria-label") === label);
    return ring ? ring.getAttribute("data-testid").replace("plains-skill-", "") : null;
  }, `${name}, ready`, { timeout: 30_000 }).then((handle) => handle.jsonValue());
const drew = (page, id, timeout = 10_000) => page.waitForFunction((id) => window.seen.ids[id] === true, id, { timeout }).then(() => true, () => false);
/** Holds `keys` for STEP_MS of the room's clock. */
const hold = async (page, keys) => {
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS);
  for (const key of keys) await page.keyboard.up(key);
};
/**
 * Walks to the nearest monster, round the map's walls, and shoots it with the basic attack (Space), until `done` (handed
 * `given`) gives something in the page or HUNT_MS pass. What it gave. Once the hawk is on a monster the Archer holds
 * their fire: a deer falls to an arrow or two, and took the pecking with it (#1071's CI run).
 */
const hunt = async (page, done, given) => {
  const until = Date.now() + HUNT_MS;
  while (Date.now() < until) {
    const gave = await page.evaluate(done, given);
    if (gave) return gave;
    const { me, monsters, hawk } = await page.evaluate(() => window.seen);
    if (!me || me.dead || monsters.length === 0 || (hawk !== null && hawk.on !== null)) {
      await hold(page, []);
      continue;
    }
    const near = nearestTo(me, monsters);
    await hold(page, Math.hypot(near.x - me.x, near.z - me.z) > SHOT ? await keysRound("highlands1", me, near) : ["Space"]);
  }
  return page.evaluate(done, given);
};
/**
 * Hunts until `shown` (a test id in `seen.ids`) was drawn with the hawk still up. A hawk whose time runs out first is
 * called again, up to CALLS in all. Whether it was drawn.
 */
const huntWithHawk = async (page, name, skill, shown) => {
  for (let call = 1; ; call++) {
    const gave = await hunt(page, (shown) => (window.seen.hawk === null ? "gone" : window.seen.hawk.on !== null && window.seen.ids[shown] === true ? "shown" : null), shown);
    if (gave === "shown") return true;
    console.log(`${name}, call ${call}: ${gave === "gone" ? "the hawk's time ran out first" : "nothing hit"}`);
    if (gave !== "gone" || call === CALLS) return false;
    await upToOne(page);
    await page.keyboard.press(await ringKey(page, name));
    if (!(await page.waitForFunction((skill) => window.seen.hawk?.skill === skill, skill, { timeout: 5_000 }).then(() => true, () => false))) return false;
  }
};

try {
  // 1. The Sky Hunter Archer: the tree, then the hawk.
  const sky = await signIn(FOURTH_SKY);
  await openSkills(sky);
  const hunter = await labelOf(sky, "skyhunter");
  await expect(sky, `Sky Hunter hangs under Raptor at rank 2 (got "${hunter}")`, hunter !== null && /, layer 3, rank 2 of 5$/.test(hunter));
  const eye = await labelOf(sky, "eagleeye");
  await expect(sky, `Eagle Eye is off the Sky Hunter's path (got "${eye}")`, eye !== null && /, layer 3, not on your path$/.test(eye));
  await sky.getByTestId("plains-skill-row-skyhunter").click();
  await sky.getByTestId("plains-skill-preview-skyhunter").waitFor();
  await sky.screenshot({ path: `${OUT}/plains-archer-fourth-1-tree.png` });
  await sky.getByTestId("plains-skills-close").click();
  await intoHighlands(sky);
  await expect(sky, "the Archer walks up to a monster", upToOne(sky));
  await sky.keyboard.press(await ringKey(sky, "Sky Hunter"));
  await expect(sky, "a press of Sky Hunter calls the hawk", sky.waitForFunction(() => window.seen.hawk?.skill === "skyhunter").then(() => true, () => false));
  await expect(sky, "with nothing hit yet, the hawk circles the Archer", drew(sky, "hawk-over-me"));
  await sky.screenshot({ path: `${OUT}/plains-archer-fourth-2-called.png` });
  const pecking = await huntWithHawk(sky, "Sky Hunter", "skyhunter", "hawk-over-monster");
  await expect(sky, "once the Archer hits a monster, the hawk circles it, pecking", pecking);
  await sky.screenshot({ path: `${OUT}/plains-archer-fourth-3-pecking.png` });
  await backToGarden(sky);
  await sky.context().close();

  // 2. The Eagle Eye Archer: each monster they hit wears the gold eye.
  const eagle = await signIn(FOURTH_EAGLE);
  await intoHighlands(eagle);
  await expect(eagle, "the Eagle Eye Archer walks up to a monster", upToOne(eagle));
  await eagle.keyboard.press(await ringKey(eagle, "Eagle Eye"));
  await expect(eagle, "a press of Eagle Eye calls the hawk", eagle.waitForFunction(() => window.seen.hawk?.skill === "eagleeye").then(() => true, () => false));
  const marked = await huntWithHawk(eagle, "Eagle Eye", "eagleeye", "spotted");
  await expect(eagle, "a monster the Archer hits wears Eagle Eye's gold eye", marked);
  await eagle.screenshot({ path: `${OUT}/plains-archer-fourth-4-marked.png` });
  await backToGarden(eagle);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-archer-fourth-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Archer fourth skill: Sky Hunter's hawk circles its Archer, then pecks what they hit, and Eagle Eye marks it." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

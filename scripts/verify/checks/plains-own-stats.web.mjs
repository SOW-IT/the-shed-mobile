#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, SKILLS_CLASSED } from "../../lib/sweepSeedData.mjs";
import { monsterInView as walkToView } from "../../lib/plainsFighter.mjs";
import { traceWalker } from "../../lib/plainsWalkToGate.mjs";
import { plainsScale } from "../../lib/plainsZoom.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-own-stats";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const VIEWPORT = { width: 430, height: 900 };
const LEVEL = "Lv. 16";
const CLASS = "Warrior";
const SKILLS = ["cleave", "rush"];
const TRIES = 5;
const MAP_SPAN = 24;
const CLEAR_OF_GATE = 4;
// The room lets go of a lock on a monster over 8 units off (LOCK_RANGE in shared/plains.ts), though the phone shows it
// for up to a second first (LOCK_WAIT_MS in usePlainsRoom.ts). So tap one well inside that, and count a lock once it
// has outlasted that second. A tap on one further off showed a lock that was gone by the time your card opened.
const LOCK_WITHIN = 6;
const LOCK_KEPT_MS = 1300;
// How much the ground is squashed front to back on screen (TILT in src/world/plains/plainsCamera.ts).
const TILT = 768 / 21.6 / (1376 / 24);

mkdirSync(OUT, { recursive: true });
const email = person(SKILLS_CLASSED).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const traceFrames = () => {
  window.ownSeen = null;
  window.plainsTrace = (frame) => {
    const lockedOn = frame.me.lockedOn ?? null;
    const since = window.ownSeen && window.ownSeen.lockedOn === lockedOn ? window.ownSeen.since : Date.now();
    window.ownSeen = { id: frame.me.id, lockedOn, since, monsters: frame.monsters.length };
  };
};

const seen = (page) => page.evaluate(() => window.ownSeen);

const cardSays = async (page, how) => {
  const card = page.getByTestId("fighter-card");
  await card.waitFor();
  await card.getByTestId(`fighter-card-skill-${SKILLS[0]}`).waitFor({ timeout: 15_000 });
  const said = {
    name: await card.getByTestId("fighter-card-name").innerText(),
    level: await card.getByTestId("fighter-card-level").innerText(),
    job: (await card.getByTestId("fighter-card-job").count()) ? await card.getByTestId("fighter-card-job").innerText() : null,
    exp: (await card.getByTestId("fighter-card-exp").count()) ? await card.getByTestId("fighter-card-exp").getAttribute("aria-label") : null,
    profile: await card.getByTestId("fighter-card-profile").count(),
  };
  console.log(`${how}: ${JSON.stringify(said)}`);
  await expect(page, `${how}: the card shows ${LEVEL} (got ${said.level})`, said.level === LEVEL);
  await expect(page, `${how}: the card names the class ${CLASS} (got ${said.job})`, said.job === CLASS);
  await expect(page, `${how}: your own card shows your EXP to the next level (got ${said.exp})`, /^\d+ of \d+ EXP$/.test(said.exp ?? ""));
  await expect(page, `${how}: your own card has no Profile button`, said.profile === 0);
  for (const skill of SKILLS) await expect(page, `${how}: the card lists ${skill}`, (await card.getByTestId(`fighter-card-skill-${skill}`).count()) === 1);
  return said;
};

const closeCard = async (page) => {
  await page.getByTestId("fighter-card-close").click();
  await page.getByTestId("fighter-card").waitFor({ state: "detached" });
};

const monsterInView = ({ width, height, k, tilt, within }) => {
  const feet = [...document.querySelectorAll('[data-testid="plains-monster"]')].map((node) => node.getBoundingClientRect());
  const me = document.querySelector('[data-testid="plains-me"]')?.getBoundingClientRect();
  // No monster drawn at all is not a reason to stop: off the screen they aren't drawn, so with every one out of sight
  // the walk below steps east to find them (#942's CI run: standing in The Plains 1's top-left corner, all eight tries
  // after the second came back with nothing to do).
  if (!me) return null;
  // A tap near the signpost's board opens its quests instead of locking (#895's CI run: a snail by the sign took all ten
  // tries): leave out a monster whose tap lands within a board's width of the board.
  const board = document.querySelector('[data-testid^="plains-signpost-"]')?.children[2]?.getBoundingClientRect();
  const bySign = (foot) => board !== undefined && Math.hypot(foot.left - (board.left + board.width / 2), foot.top - 10 - (board.top + board.height / 2)) < Math.max(board.width, board.height);
  // Nor one whose tap lands on the minimap, which is the World map's button (#938's CI run: a tap under it opened the
  // World map, which then covered every try after it).
  const minimap = document.querySelector('[data-testid="plains-minimap"]')?.getBoundingClientRect();
  const onMinimap = (foot) => minimap !== undefined && foot.left > minimap.left - 24 && foot.left < minimap.right + 24 && foot.top - 10 < minimap.bottom + 24;
  const unitsOff = (foot) => Math.hypot((foot.left - me.left) / k, (foot.top - me.top) / (k * tilt));
  const inside = feet.filter((foot) => unitsOff(foot) <= within && foot.left > 60 && foot.left < width - 60 && foot.top > 140 && foot.top < height - 180 && !bySign(foot) && !onMinimap(foot));
  const byGap = (a, b) => Math.hypot(a.left - me.left, a.top - me.top) - Math.hypot(b.left - me.left, b.top - me.top);
  if (inside.length > 0) {
    const foot = inside.sort(byGap).at(-1);
    return { tap: { x: foot.left, y: foot.top - 10 } };
  }
  // Walk toward the nearest one away from the sign; with only the sign's left, step east to find others (#895's CI
  // run walked up toward a snail by the sign ten times). Leave out one under the HUD: at the map's bottom edge the
  // camera stops, so a monster down there stays under the HUD however far you walk (#938's CI run: a snail by the
  // Garden gate took all ten tries, the walk turning left and right under it), or under the minimap, which the top
  // edge holds the same way. With none left, step east and away from the edge you stand near (the camera stops there,
  // so you are drawn off the screen's middle, toward it).
  const reachable = feet.filter((foot) => !bySign(foot) && !onMinimap(foot) && foot.top < height - 180);
  const nearest = reachable.sort(byGap)[0];
  return { walk: nearest ? { dx: nearest.left - me.left, dy: nearest.top - me.top } : { dx: 200, dy: me.top > height / 2 ? -200 : 200 } };
};

const gateCleared = ({ span, clear }) => {
  const me = document.querySelector('[data-testid="plains-minimap-me"]');
  const gate = document.querySelector('[data-testid="plains-minimap-portal-garden"]')?.getBoundingClientRect();
  const board = me?.parentElement?.getBoundingClientRect();
  const dot = me?.getBoundingClientRect();
  if (!gate || !board || !dot) return false;
  return ((dot.x + dot.width / 2 - (gate.x + gate.width / 2)) / board.width) * span >= clear;
};

const walkClearOfGate = async (page) => {
  await page.getByTestId("plains-minimap-me").waitFor({ state: "attached" });
  if (await page.evaluate(gateCleared, { span: MAP_SPAN, clear: CLEAR_OF_GATE })) return;
  await page.keyboard.down("d");
  await page.waitForFunction(gateCleared, { span: MAP_SPAN, clear: CLEAR_OF_GATE });
  await page.keyboard.up("d");
};

const lockAMonster = async (page) => {
  const stage = await page.getByTestId("plains").boundingBox();
  const sightArgs = { ...VIEWPORT, k: plainsScale(stage.width, stage.height), tilt: TILT, within: LOCK_WITHIN };
  for (let tries = 1; tries <= 2 * TRIES; tries += 1) {
    // One person has 5 monsters on this whole map: with none drawn, up to the nearest, as a player would go.
    if (!(await walkToView(page, "plains1"))) throw new Error("no monster came into view to lock on to");
    const sight = await page.evaluate(monsterInView, sightArgs);
    if (sight?.walk) {
      const keys = [Math.abs(sight.walk.dx) > 20 ? (sight.walk.dx > 0 ? "ArrowRight" : "ArrowLeft") : null, Math.abs(sight.walk.dy) > 20 ? (sight.walk.dy > 0 ? "ArrowDown" : "ArrowUp") : null].filter(Boolean);
      console.log(`try ${tries}: no monster near enough and well inside the screen, walking ${keys.join("+")}`);
      for (const key of keys) await page.keyboard.down(key);
      // Walk until a monster the tap would take shows: the same test as monsterInView's, leaving out those by the sign.
      await page.waitForFunction(`(${monsterInView})(${JSON.stringify(sightArgs)})?.tap !== undefined`, null, { timeout: 2000 }).catch(() => {});
      for (const key of keys) await page.keyboard.up(key);
      continue;
    }
    if (!sight?.tap) {
      console.log(`try ${tries}: you aren't on the screen yet`);
      await page.getByTestId("plains-me").waitFor({ state: "attached", timeout: 2000 }).catch(() => {});
      continue;
    }
    await page.mouse.click(sight.tap.x, sight.tap.y);
    const locked = await page.waitForFunction((kept) => (window.ownSeen?.lockedOn ?? null) !== null && Date.now() - window.ownSeen.since >= kept, LOCK_KEPT_MS, { timeout: 3000 + LOCK_KEPT_MS }).then(() => true, () => false);
    if (locked) return (await seen(page)).lockedOn;
    const quests = await page.getByTestId("quest-card").isVisible();
    const worldMap = await page.getByTestId("world-map").isVisible();
    console.log(`try ${tries}: a tap on a monster locked nothing that lasted${quests ? ", the signpost's quests opened" : ""}${worldMap ? ", the World map opened" : ""}`);
    if (worldMap) {
      await page.getByTestId("world-map-close").click();
      await page.getByTestId("world-map").waitFor({ state: "detached" });
    }
    if (quests) {
      await page.getByTestId("quest-card-close").click();
      await page.getByTestId("quest-card").waitFor({ state: "detached" });
    }
  }
  throw new Error(`${2 * TRIES} tries locked no monster`);
};

// What else takes a tap near you: each monster's body, and the map's signpost, whose board opens its quests when
// tapped within 0.9 k (SIGN_TAP in PlainsView.tsx; #865's CI run tapped it five times over). Both page functions
// below run in the page, so each finds them itself.
const clearestBodySpot = ({ k }) => {
  const me = document.querySelector('[data-testid="plains-me"]').getBoundingClientRect();
  const board = document.querySelector('[data-testid^="plains-signpost-"]')?.children[2]?.getBoundingClientRect();
  const monsters = [...document.querySelectorAll('[data-testid^="plains-monster"]')].map((node) => node.getBoundingClientRect()).map((foot) => ({ x: foot.left, y: foot.top - 0.4 * k })).concat(board ? [{ x: board.left + board.width / 2, y: board.top + board.height / 2 }] : []);
  const centre = { x: me.left, y: me.top - 0.75 * k };
  const spots = [centre, ...Array.from({ length: 8 }, (_, i) => ({ x: centre.x + 0.55 * k * Math.cos((i * Math.PI) / 4), y: centre.y + 0.55 * k * Math.sin((i * Math.PI) / 4) }))];
  const room = (spot) => Math.min(Infinity, ...monsters.map((monster) => Math.hypot(monster.x - spot.x, monster.y - spot.y)));
  return spots.sort((a, b) => room(b) - room(a))[0];
};

const nearestMonsterGap = ({ k }) => {
  const me = document.querySelector('[data-testid="plains-me"]').getBoundingClientRect();
  const centre = { x: me.left, y: me.top - 0.75 * k };
  const board = document.querySelector('[data-testid^="plains-signpost-"]')?.children[2]?.getBoundingClientRect();
  const sign = board ? [{ dx: board.left + board.width / 2 - centre.x, dy: board.top + board.height / 2 - centre.y }] : [];
  const gaps = [...document.querySelectorAll('[data-testid^="plains-monster"]')].map((node) => node.getBoundingClientRect()).map((foot) => ({ dx: foot.left - centre.x, dy: foot.top - 0.4 * k - centre.y })).concat(sign).map((at) => ({ ...at, gap: Math.hypot(at.dx, at.dy) / k }));
  return gaps.sort((a, b) => a.gap - b.gap)[0] ?? { dx: 0, dy: 0, gap: Infinity };
};

// A missed tap's way out (closing the signpost's quests, stepping clear) can drop the lock, so with `relock` a retry
// locks on again first, or it would compare no lock with no lock (#892's CI run: lock 4, the signpost took tap 1, then
// "was null, now null").
const tapMe = async (page, relock) => {
  const stage = await page.getByTestId("plains").boundingBox();
  const k = plainsScale(stage.width, stage.height);
  for (let tries = 1; tries <= TRIES; tries += 1) {
    if (relock && tries > 1 && ((await seen(page)).lockedOn ?? null) === null) console.log(`tap ${tries}: the lock was dropped, locked on again to monster ${await relock(page)}`);
    const before = (await seen(page)).lockedOn;
    const spot = await page.evaluate(clearestBodySpot, { k });
    await page.mouse.click(spot.x, spot.y);
    const opened = await page.getByTestId("fighter-card").waitFor({ timeout: 3000 }).then(() => true, () => false);
    if (opened) return before;
    const away = await page.evaluate(nearestMonsterGap, { k });
    const keys = [away.dx > 0 ? "ArrowLeft" : "ArrowRight", away.dy > 0 ? "ArrowUp" : "ArrowDown"];
    console.log(`tap ${tries} on yourself opened no card (lock ${before} to ${(await seen(page)).lockedOn}${(await page.getByTestId("quest-card").isVisible()) ? ", the signpost's quests opened" : ""}): a monster or the signpost ${away.gap.toFixed(1)} k away takes the tap, stepping ${keys.join("+")}`);
    if (await page.getByTestId("quest-card").isVisible()) {
      await page.getByTestId("quest-card-close").click();
      await page.getByTestId("quest-card").waitFor({ state: "detached" });
    }
    for (const key of keys) await page.keyboard.down(key);
    await page.waitForFunction(`(${nearestMonsterGap})({ k: ${k} }).gap > 1.8`, null, { timeout: 1500 }).catch(() => {});
    for (const key of keys) await page.keyboard.up(key);
  }
  throw new Error(`${TRIES} taps on yourself opened no card`);
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: VIEWPORT, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  await context.addInitScript(traceWalker);
  const page = await context.newPage();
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
  await page.waitForFunction(() => window.ownSeen !== null);
  await walkClearOfGate(page);

  const chip = page.getByRole("button", { name: /^Your stats/ });
  const chipBox = await chip.boundingBox();
  console.log(`level chip target: ${Math.round(chipBox.width)}x${Math.round(chipBox.height)}, read as "${await chip.getAttribute("aria-label")}"`);
  await expect(page, `the level chip is at least 44 by 44 to tap (got ${Math.round(chipBox.width)}x${Math.round(chipBox.height)})`, chipBox.width >= 44 && chipBox.height >= 44);
  await expect(page, `the chip reads as your stats at ${LEVEL}`, (await chip.getAttribute("aria-label")) === `Your stats, level ${LEVEL.slice(4)}`);
  await chip.click();
  await cardSays(page, "from the chip");
  await page.screenshot({ path: `${OUT}/plains-own-stats-chip.png` });
  await page.getByTestId("fighter-card").screenshot({ path: `${OUT}/plains-own-stats-card.png` });
  await page.keyboard.press("c");
  await page.getByTestId("fighter-card").waitFor({ state: "detached" });
  const focused = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName ?? null);
  console.log(`after the chip and C, focus is on ${focused}`);
  await expect(page, `the chip lets go of keyboard focus once pressed (focus on ${focused})`, focused !== (await chip.getAttribute("aria-label")));
  await page.keyboard.press(" ");
  const reopened = await page.getByTestId("fighter-card").waitFor({ state: "attached", timeout: 2000 }).then(() => true, () => false);
  await expect(page, "Space (attack) after the chip and C leaves your card closed", !reopened);
  if (reopened) await closeCard(page);

  const locked = await lockAMonster(page);
  console.log(`locked on to monster ${locked}`);
  const lockBefore = await tapMe(page, lockAMonster);
  await cardSays(page, "from tapping yourself");
  const lockAfter = (await seen(page)).lockedOn;
  await expect(page, `tapping yourself keeps the lock (was ${lockBefore}, now ${lockAfter})`, lockBefore !== null && lockAfter === lockBefore);
  await page.screenshot({ path: `${OUT}/plains-own-stats-tap.png` });
  await closeCard(page);

  await page.keyboard.press("c");
  await cardSays(page, "from the C key");
  await page.keyboard.press("c");
  await expect(page, "C again closes your card", page.getByTestId("fighter-card").waitFor({ state: "detached", timeout: 5000 }).then(() => true, () => false));

  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-own-stats-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? `Plains own stats: the level chip, a tap on yourself and C each opened your own card at ${LEVEL} ${CLASS} with your EXP, and the tap kept your lock.` : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

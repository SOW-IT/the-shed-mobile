#!/usr/bin/env node
// The skill tree's second row (SkillsCard.tsx; docs/plains/DESIGN.md "Plan:
// upgrades"): under a class skill that has them, its two upgrades.
//  - A Mage with Twin Claw at rank 4 sees both locked, and can read them.
//  - A Mage with Twin Claw at rank 5 sees both ready, is warned that the
//    other closes for good, can cancel, and then takes Triple Claw: it has a
//    rank and the Q key, Fireball is grey and says it wasn't chosen.
//  - A Mage who took Fireball casts it from the Q ring in The Plains 1.
//  - A Warrior with Cleave at rank 4 has a second row too (PR 5), Cleave's pair locked.
//  - An upgrade's detail plays its preview (PR 7), locked, ready or taken: a
//    Fireball flies and bursts, Triple Claw's third claw lands, Whirlwind spins.
// Choosing is for good, so each run (verify --repeat, CI's x3) takes the next
// seeded chooser, as fountain-aura does.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, SKILLS_CLASSED, UPGRADE_CASTER, UPGRADE_CHOOSERS, UPGRADE_LOCKED } from "../../lib/sweepSeedData.mjs";
import { settledTop } from "../../lib/settledTop.mjs";
import { installPlainsScale } from "../../lib/plainsZoom.mjs";
import { arrowKeys, headFor, pathTo } from "../../lib/plainsWalk.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-skill-tree";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PORTRAIT = { width: 430, height: 900 };
const WIDE = { width: 900, height: 430 };
const SMALL = { width: 667, height: 375 };
const PAIR = ["tripleclaw", "fireball"];
// The Mage's layer 3s, one under each upgrade: the third tier of the tree, all of which must fit a small phone too.
const LAYER3 = ["clawbarrage", "pyroblast", "singularity", "shockstep", "lifeward", "hallowedground"];
// A Mage reaches 4.5 units: stop a little inside it, and not on top of the monster.
const IN_REACH = 4;
const TOO_CLOSE = 2;
// The walk to a monster for the Fireball, on the room's clock: a step, and how long the walk may take in all. The Mage
// comes in by the Garden's gate, and The Plains 1's monsters wander anywhere on the map: one can be 15 units off, about
// 6 s at walking speed, and may wander off again.
const STEP_MS = 150;
const CAST_WALK_MS = 45_000;
const CAST_WAIT_MS = 2500;
// Less than this in a step went nowhere (a step at walking speed covers about 0.3).
const STUCK_MOVE = 0.03;

mkdirSync(OUT, { recursive: true });
const RUNS = `${OUT}/.plains-skill-tree-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= UPGRADE_CHOOSERS.length) {
  console.log(`✘ run ${run + 1}: the seed has ${UPGRADE_CHOOSERS.length} Mages who haven't chosen an upgrade, one a run, and they all have now. Seed again for more runs.`);
  process.exit(1);
}
console.log(`run ${run + 1}: the chooser is ${person(UPGRADE_CHOOSERS[run]).email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

/**
 * Keeps, from each frame the field draws (lagSim.ts hands it over in a dev build), the map's ground, where the Mage
 * stands and every live monster: the room's own spots, where the screen's boxes are only near them.
 */
const traceFrames = () => {
  window.seen = { me: null, monsters: [], now: 0, ground: null };
  window.plainsTrace = (frame, ground) => {
    window.seen.now = frame.now;
    window.seen.ground = ground;
    window.seen.me = { x: frame.me.x, z: frame.me.z, dead: frame.me.dead };
    window.seen.monsters = frame.monsters.filter((m) => m.hp > 0).map((m) => ({ id: m.id, x: m.x, z: m.z }));
  };
};

const signIn = async (who, viewport) => {
  const context = await browser.newContext({ ...PINNED, viewport, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  await installPlainsScale(page);
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(who).email)}&secret=${encodeURIComponent(SECRET)}`);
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

const openSkills = async (who, viewport) => {
  const page = await signIn(who, viewport);
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skills-card").waitFor();
  await page.getByTestId("plains-skill-board").waitFor();
  return page;
};

const labelOf = (page, skill) => page.getByTestId(`plains-skill-row-${skill}`).getAttribute("aria-label");
const detailOf = async (page) => (await page.getByTestId("plains-skill-detail").textContent()) ?? "";
const tagOf = async (page) => (await page.getByTestId("plains-skill-detail-tag").textContent()) ?? "";
const pointsOf = async (page) => Number(/\d+/.exec((await page.getByTestId("plains-skill-points").textContent()) ?? "")?.[0] ?? NaN);
/** Waits for `part` (a renderer's testID) to be drawn inside the detail's preview of `skill`: the preview is playing. */
const plays = (page, skill, part) =>
  page
    .waitForFunction(([skill, part]) => document.querySelector(`[data-testid="plains-skill-preview-${skill}"] [data-testid="${part}"]`) !== null, [skill, part], { timeout: 15_000 })
    .then(() => true, () => false);
/** For the PR: each upgrade's preview in the detail, once it draws its effect (`part`, the field renderer's testID). */
const shootPreviews = async (page, parts) => {
  for (const [skill, part] of Object.entries(parts)) {
    await page.getByTestId(`plains-skill-row-${skill}`).click();
    await expect(page, `${skill}'s preview draws ${part}`, plays(page, skill, part));
    await page.getByTestId(`plains-skill-preview-${skill}`).screenshot({ path: `${OUT}/preview-${skill}.png` });
  }
};
const inView = async (page, testId, viewport) => {
  const box = await page.getByTestId(testId).boundingBox();
  return box !== null && box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height;
};
/** The upgrade's tile sits below the skill it comes from. */
const below = async (page, upgrade, from) => {
  const up = await page.getByTestId(`plains-skill-row-${upgrade}`).boundingBox();
  const parent = await page.getByTestId(`plains-skill-row-${from}`).boundingBox();
  return up !== null && parent !== null && up.y >= parent.y + parent.height;
};

const roomTime = (page, at) => page.waitForFunction((at) => window.seen.now >= at, at);
const now = (page) => page.evaluate(() => window.seen.now);
/** Which way ArrowUp walks on this camera: a short step tells. */
const upIsMinusZ = async (page) => {
  const before = await page.evaluate(() => window.seen.me.z);
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction((z) => Math.abs(window.seen.me.z - z) > 0.2, before, { timeout: 5000 });
  await page.keyboard.up("ArrowUp");
  return (await page.evaluate(() => window.seen.me.z)) < before;
};
const stepWith = async (page, keys) => {
  for (const key of keys) await page.keyboard.down(key);
  await roomTime(page, (await now(page)) + STEP_MS);
  for (const key of keys) await page.keyboard.up(key);
};

/**
 * Walks the Mage to between TOO_CLOSE and IN_REACH of the nearest monster, along a way round the map's trees and away
 * from its gates (scripts/lib/plainsWalk.mjs), planned again each step, and presses Q there, until a Fireball flies or
 * CAST_WALK_MS of the room's time is up. Q with no monster in reach casts nothing and starts no cooldown (beginJobCast
 * in shared/plains.ts), so a press that throws nothing is tried again. Whether it threw one, and what held it up when
 * it didn't.
 *
 * Before, it judged distance from the screen's boxes and spent a step of a fixed 16 each pass, with no wait when no
 * monster was drawn: with none on the screen where the Mage came in, the 16 passed in moments and Q was never pressed
 * (#925).
 */
const castFireball = async (page) => {
  const minusZ = await upIsMinusZ(page);
  const until = (await now(page)) + CAST_WALK_MS;
  const held = { "no monster": 0, "no way": 0, "a step went nowhere": 0, "pressed, no ball": 0 };
  let near = null;
  while ((await now(page)) < until) {
    const { me, ground, monsters } = await page.evaluate(() => window.seen);
    const ways = me && !me.dead && ground ? monsters.map((m) => ({ m, way: pathTo(ground, me, m, { near: IN_REACH, far: TOO_CLOSE }) })).filter(({ way }) => way !== null) : [];
    if (ways.length === 0) {
      held[monsters.length === 0 ? "no monster" : "no way"]++;
      await roomTime(page, (await now(page)) + STEP_MS);
      continue;
    }
    const { m, way } = ways.reduce((a, b) => (b.way.length < a.way.length ? b : a));
    near = { distance: Math.hypot(m.x - me.x, m.z - me.z) };
    if (way.length === 1) {
      await page.keyboard.press("q");
      if (await page.waitForFunction(() => window.__fire.ball > 0, null, { timeout: CAST_WAIT_MS }).then(() => true, () => false)) return { cast: true, held };
      held["pressed, no ball"]++;
      continue;
    }
    const head = headFor(ground, way);
    await stepWith(page, arrowKeys(head.x - me.x, head.z - me.z, minusZ));
    const after = await page.evaluate(() => window.seen.me);
    if (after && Math.hypot(after.x - me.x, after.z - me.z) < STUCK_MOVE) held["a step went nowhere"]++;
  }
  return { cast: false, held, near };
};

try {
  // 1. Locked: Twin Claw at rank 4.
  const locked = await openSkills(UPGRADE_LOCKED, PORTRAIT);
  await locked.getByTestId("plains-skill-upgrades").waitFor();
  for (const skill of PAIR) {
    const label = (await labelOf(locked, skill)) ?? "";
    await expect(locked, `${skill} is shown locked while Twin Claw is at rank 4 (got "${label}")`, /, locked/.test(label));
    await expect(locked, `${skill} sits under Twin Claw`, below(locked, skill, "twinclaw"));
    await expect(locked, `a locked ${skill} has no rank badge`, (await locked.getByTestId(`plains-skill-level-${skill}`).count()) === 0);
  }
  await locked.getByTestId("plains-skill-row-fireball").click();
  await locked.getByTestId("plains-skill-locked-note").waitFor();
  const lockedDetail = await detailOf(locked);
  await expect(locked, `a locked Fireball can be read: its name, why it's locked and its rank 1 damage (got "${lockedDetail}")`, /Fireball/.test(lockedDetail) && /Unlocks when Twin Claw reaches rank 5 \(you're at 4\)/.test(lockedDetail) && /353%/.test(lockedDetail));
  await expect(locked, `its tag says Locked (got "${await tagOf(locked)}")`, (await tagOf(locked)) === "Locked");
  await expect(locked, "a locked upgrade has nothing to spend a point on", (await locked.getByTestId("plains-skill-spend").count()) === 0);
  await expect(locked, "a locked Fireball's preview throws its ball", plays(locked, "fireball", "plains-shot-fireball"));
  await expect(locked, "and the ball bursts on the snail", plays(locked, "fireball", "plains-fireball-burst"));
  await locked.screenshot({ path: `${OUT}/plains-skill-tree-1-locked.png` });
  await shootPreviews(locked, { tripleclaw: "plains-shot-claw-third", warp: "plains-zone-warp", novastep: "plains-zone-novastep", sanctuary: "plains-zone-sanctuary", guardianlight: "plains-shield" });

  // 2. Ready to choose: Twin Claw at rank 5, points to spend.
  const chooser = await openSkills(UPGRADE_CHOOSERS[run], PORTRAIT);
  await chooser.getByTestId("plains-skill-upgrades").waitFor();
  const points = await pointsOf(chooser);
  for (const skill of PAIR) {
    const label = (await labelOf(chooser, skill)) ?? "";
    await expect(chooser, `${skill} is ready to choose with Twin Claw at rank 5 (got "${label}")`, /ready to choose/.test(label));
    await expect(chooser, `${skill} carries a Choose tag`, (await chooser.getByTestId(`plains-skill-choose-tag-${skill}`).count()) === 1);
  }
  await chooser.screenshot({ path: `${OUT}/plains-skill-tree-2-ready.png` });
  await chooser.getByTestId("plains-skill-row-tripleclaw").click();
  await chooser.getByTestId("plains-skill-detail-tag").filter({ hasText: "Ready to choose" }).waitFor();
  await expect(chooser, "Triple Claw's preview, ready to choose, lands its third claw", plays(chooser, "tripleclaw", "plains-shot-claw-third"));
  const offered = await detailOf(chooser);
  await expect(chooser, `Triple Claw's rank 1 is shown beside Twin Claw's rank 5 (got "${offered}")`, /2×160%/.test(offered) && /3×126%/.test(offered));
  const windowTop = await settledTop(chooser, "plains-skills-close");
  await chooser.getByTestId("plains-skill-spend").click();
  await chooser.getByTestId("plains-skill-confirm").waitFor();
  const windowTopAfter = await settledTop(chooser, "plains-skills-close");
  await expect(chooser, `the confirm opens without moving the Skills window (its Close button's top was at ${windowTop} px, now ${windowTopAfter})`, windowTopAfter === windowTop);
  await settledTop(chooser, "plains-skill-confirm-yes");
  const yes = await chooser.getByTestId("plains-skill-confirm-yes").boundingBox();
  await expect(chooser, `the confirm's Choose button is on screen without scrolling by hand (bottom at ${yes ? Math.round(yes.y + yes.height) : "none"} of ${PORTRAIT.height})`, yes !== null && yes.y >= 0 && yes.y + yes.height <= PORTRAIT.height);
  const warning = (await chooser.getByTestId("plains-skill-confirm").textContent()) ?? "";
  await expect(chooser, `the warning says Fireball closes for good (got "${warning}")`, /Take the Triple Claw path/.test(warning) && /Fireball stays locked for good/.test(warning));
  await chooser.screenshot({ path: `${OUT}/plains-skill-tree-3-warning.png` });

  // Cancel changes nothing.
  await chooser.getByTestId("plains-skill-confirm-cancel").click();
  await chooser.getByTestId("plains-skill-confirm").waitFor({ state: "detached" });
  await expect(chooser, "after Cancel both are still ready to choose", /ready to choose/.test((await labelOf(chooser, "tripleclaw")) ?? "") && /ready to choose/.test((await labelOf(chooser, "fireball")) ?? ""));
  await expect(chooser, `Cancel spends no point (${points} before, ${await pointsOf(chooser)} after)`, (await pointsOf(chooser)) === points);

  // Choose Triple Claw.
  await chooser.getByTestId("plains-skill-spend").click();
  await chooser.getByTestId("plains-skill-confirm-yes").click();
  await chooser.getByTestId("plains-skill-level-tripleclaw").filter({ hasText: /^1\/5$/ }).waitFor();
  await chooser.getByTestId("plains-skill-confirm").waitFor({ state: "detached" });
  const taken = (await labelOf(chooser, "tripleclaw")) ?? "";
  const closed = (await labelOf(chooser, "fireball")) ?? "";
  await expect(chooser, `Triple Claw is at rank 1 and has taken Twin Claw's Q key (got "${taken}")`, /rank 1 of 5/.test(taken) && /on Q/.test(taken));
  await expect(chooser, `Twin Claw no longer holds a key (got "${await labelOf(chooser, "twinclaw")}")`, !/on Q/.test((await labelOf(chooser, "twinclaw")) ?? ""));
  await expect(chooser, `Fireball is marked not chosen (got "${closed}")`, /not chosen/.test(closed));
  await expect(chooser, `choosing costs one class point (${points} before, ${await pointsOf(chooser)} after)`, (await pointsOf(chooser)) === points - 1);
  await chooser.getByTestId("plains-skill-row-fireball").click();
  await chooser.getByTestId("plains-skill-closed-note").waitFor();
  const closedNote = (await chooser.getByTestId("plains-skill-closed-note").textContent()) ?? "";
  await expect(chooser, `tapping Fireball says the path wasn't chosen (got "${closedNote}")`, /You didn't choose this path/.test(closedNote) && /Triple Claw/.test(closedNote));
  await expect(chooser, "a path not chosen has nothing to spend a point on", (await chooser.getByTestId("plains-skill-spend").count()) === 0);
  await chooser.screenshot({ path: `${OUT}/plains-skill-tree-4-chosen.png` });

  // Raising the upgrade is an ordinary rank.
  await chooser.getByTestId("plains-skill-row-tripleclaw").click();
  await chooser.getByTestId("plains-skill-detail-tag").filter({ hasText: "Rank 1 → 2" }).waitFor();
  await chooser.getByTestId("plains-skill-spend").click();
  const raise = (await chooser.getByTestId("plains-skill-confirm").textContent()) ?? "";
  await expect(chooser, `raising it asks the ordinary question, with no path warning (got "${raise}")`, /Raise Triple Claw for 1 class point/.test(raise) && !/for good/.test(raise));
  await chooser.getByTestId("plains-skill-confirm-yes").click();
  await chooser.getByTestId("plains-skill-level-tripleclaw").filter({ hasText: /^2\/5$/ }).waitFor();

  // 3. A small landscape phone fits the second row.
  const small = await openSkills(UPGRADE_LOCKED, SMALL);
  await small.getByTestId("plains-skill-upgrades").waitFor();
  // Before anything is tapped (a tap scrolls its tile into view): the whole tree at once, with the points on top.
  for (const part of ["plains-skill-points", "plains-skill-basic", ...["twinclaw", "blink", "groupheal", ...PAIR, ...LAYER3].map((skill) => `plains-skill-row-${skill}`)]) await expect(small, `${part} fits a 667x375 phone without scrolling`, inView(small, part, SMALL));
  // How far the board runs past its pane, in points: 0 when it fits.
  const over = await small.getByTestId("plains-skill-board").evaluate((board) => { const pane = board.parentElement?.parentElement; return pane ? pane.scrollHeight - pane.clientHeight : Infinity; });
  await expect(small, `the tree's board is no taller than its window on a 667x375 phone (${over} points over)`, over <= 1);
  await small.getByTestId("plains-skill-row-tripleclaw").click();
  await small.getByTestId("plains-skill-locked-note").waitFor();
  await expect(small, "the locked note fits a 667x375 phone", inView(small, "plains-skill-locked-note", SMALL));
  await expect(small, "the upgrade's preview fits a 667x375 phone", inView(small, "plains-skill-preview-tripleclaw", SMALL));
  await small.screenshot({ path: `${OUT}/plains-skill-tree-5-small.png` });

  // 4. Every class has upgrades since the Warrior's (PR 5): a Warrior with Cleave at rank 4 sees Cleave's pair locked.
  const warrior = await openSkills(SKILLS_CLASSED, WIDE);
  await warrior.getByTestId("plains-skill-upgrades").waitFor();
  for (const skill of ["crushingblow", "whirlwind"]) {
    const label = (await labelOf(warrior, skill)) ?? "";
    await expect(warrior, `the Warrior's ${skill} is shown locked while Cleave is at rank 4 (got "${label}")`, /, locked/.test(label));
  }
  await warrior.getByTestId("plains-skill-row-whirlwind").click();
  await expect(warrior, "the Warrior's Whirlwind preview winds up and spins", plays(warrior, "whirlwind", "plains-zone-whirlwind"));
  await warrior.screenshot({ path: `${OUT}/plains-skill-tree-5-warrior-whirlwind.png` });
  await shootPreviews(warrior, { crushingblow: "plains-zone-crushingblow", stunningcharge: "plains-dazed", trample: "plains-rush-aura", fortress: "plains-fortress", warcry: "plains-zone-warcry" });

  // 5. The Mage who took Fireball casts it from the Q ring.
  const caster = await openSkills(UPGRADE_CASTER, WIDE);
  await expect(caster, `the caster's Fireball is at rank 3 on Q (got "${await labelOf(caster, "fireball")}")`, /rank 3 of 5/.test((await labelOf(caster, "fireball")) ?? "") && /on Q/.test((await labelOf(caster, "fireball")) ?? ""));
  await caster.getByTestId("plains-skill-row-fireball").click();
  await expect(caster, "a taken Fireball's detail plays its preview too", plays(caster, "fireball", "plains-shot-fireball"));
  await caster.screenshot({ path: `${OUT}/plains-skill-tree-6-fireball-taken.png` });
  await caster.getByTestId("plains-skills-close").click();
  await caster.getByTestId("world-map-open").click();
  await caster.getByTestId("world-map-spot-plains1").click();
  await caster.getByTestId("teleport-yes").click();
  await caster.getByTestId("plains-me").waitFor({ state: "attached" });
  await caster.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await caster.waitForFunction(() => window.seen.me !== null);
  // Watch for the ball and its burst from before the cast: both are gone again within half a second.
  await caster.evaluate(() => {
    window.__fire = { ball: 0, burst: 0 };
    new MutationObserver(() => {
      if (document.querySelector('[data-testid="plains-shot-fireball"]')) window.__fire.ball += 1;
      if (document.querySelector('[data-testid="plains-fireball-burst"]')) window.__fire.burst += 1;
    }).observe(document.body, { childList: true, subtree: true });
  });
  const thrown = await castFireball(caster);
  const cast = thrown.cast;
  if (!cast) console.log(`Fireball: none thrown in ${CAST_WALK_MS / 1000} s; held up: ${JSON.stringify(thrown.held)}; last monster aimed for ${thrown.near ? `${thrown.near.distance.toFixed(1)} off` : "none"}`);
  await expect(caster, "pressing Q with a monster in reach throws a Fireball", cast);
  if (cast) {
    await caster.waitForFunction(() => window.__fire.burst > 0, null, { timeout: 5000 }).catch(() => {});
    await expect(caster, "the Fireball bursts where it lands", (await caster.evaluate(() => window.__fire.burst)) > 0);
    await caster.screenshot({ path: `${OUT}/plains-skill-tree-7-fireball-cast.png` });
  }
  // Leave the map, so the next check's sign-in starts from the Garden.
  await caster.getByTestId("plains-leave").click();
  await caster.getByTestId("plains-leave-garden").click();
  await caster.getByTestId("world-me").waitFor({ state: "attached" });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-skill-tree-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains skill tree: locked upgrades that can be read, the one-path warning, Cancel, choosing Triple Claw, the path not chosen, a small phone, upgrade previews playing, and a Fireball cast in The Plains 1." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

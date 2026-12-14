#!/usr/bin/env node
// The skill tree's second row (SkillsCard.tsx; docs/plains/DESIGN.md "Plan:
// upgrades"): under a class skill that has them, its two upgrades.
//  - A Mage with Twin Claw at rank 4 sees both locked, and can read them.
//  - A Mage with Twin Claw at rank 10 sees both ready, is warned that the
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
const ART_TILT = (768 / 1376) * (24 / 21.6);
// A Mage reaches 4.5 units: stop a little inside it, and not on top of the monster.
const IN_REACH = 4;
const TOO_CLOSE = 2;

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

const signIn = async (who, viewport) => {
  const page = await (await browser.newContext({ ...PINNED, viewport, deviceScaleFactor: 2 })).newPage();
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

const nearest = ({ tilt }) => {
  const field = document.querySelector('[data-testid="plains"]')?.getBoundingClientRect();
  const me = document.querySelector('[data-testid="plains-me"]')?.getBoundingClientRect();
  if (!field || !me) return null;
  const k = window.plainsScale(field.width, field.height);
  const away = [...document.querySelectorAll('[data-testid="plains-monster"], [data-testid="plains-monster-locked"]')].map((node) => {
    const at = node.getBoundingClientRect();
    const dx = (at.left - me.left) / k;
    const dz = (at.top - me.top) / (k * tilt);
    return { dx, dz, distance: Math.hypot(dx, dz) };
  });
  return away.sort((a, b) => a.distance - b.distance)[0] ?? null;
};
const keysToward = (near) => [Math.abs(near.dx) > 0.4 ? (near.dx > 0 ? "ArrowRight" : "ArrowLeft") : null, Math.abs(near.dz) > 0.4 ? (near.dz > 0 ? "ArrowDown" : "ArrowUp") : null].filter(Boolean);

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
  await expect(locked, `a locked Fireball can be read: its name, why it's locked and its rank 1 damage (got "${lockedDetail}")`, /Fireball/.test(lockedDetail) && /Unlocks when Twin Claw reaches rank 10 \(you're at 4\)/.test(lockedDetail) && /310%/.test(lockedDetail));
  await expect(locked, `its tag says Locked (got "${await tagOf(locked)}")`, (await tagOf(locked)) === "Locked");
  await expect(locked, "a locked upgrade has nothing to spend a point on", (await locked.getByTestId("plains-skill-spend").count()) === 0);
  await expect(locked, "a locked Fireball's preview throws its ball", plays(locked, "fireball", "plains-shot-fireball"));
  await expect(locked, "and the ball bursts on the snail", plays(locked, "fireball", "plains-fireball-burst"));
  await locked.screenshot({ path: `${OUT}/plains-skill-tree-1-locked.png` });
  await shootPreviews(locked, { tripleclaw: "plains-shot-claw-third", warp: "plains-zone-warp", novastep: "plains-zone-novastep", sanctuary: "plains-zone-sanctuary", guardianlight: "plains-shield" });

  // 2. Ready to choose: Twin Claw at rank 10, points to spend.
  const chooser = await openSkills(UPGRADE_CHOOSERS[run], PORTRAIT);
  await chooser.getByTestId("plains-skill-upgrades").waitFor();
  const points = await pointsOf(chooser);
  for (const skill of PAIR) {
    const label = (await labelOf(chooser, skill)) ?? "";
    await expect(chooser, `${skill} is ready to choose with Twin Claw at rank 10 (got "${label}")`, /ready to choose/.test(label));
    await expect(chooser, `${skill} carries a Choose tag`, (await chooser.getByTestId(`plains-skill-choose-tag-${skill}`).count()) === 1);
  }
  await chooser.screenshot({ path: `${OUT}/plains-skill-tree-2-ready.png` });
  await chooser.getByTestId("plains-skill-row-tripleclaw").click();
  await chooser.getByTestId("plains-skill-detail-tag").filter({ hasText: "Ready to choose" }).waitFor();
  await expect(chooser, "Triple Claw's preview, ready to choose, lands its third claw", plays(chooser, "tripleclaw", "plains-shot-claw-third"));
  const offered = await detailOf(chooser);
  await expect(chooser, `Triple Claw's rank 1 is shown beside Twin Claw's rank 10 (got "${offered}")`, /2×145%/.test(offered) && /3×110%/.test(offered));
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
  await chooser.getByTestId("plains-skill-level-tripleclaw").filter({ hasText: /^1\/10$/ }).waitFor();
  await chooser.getByTestId("plains-skill-confirm").waitFor({ state: "detached" });
  const taken = (await labelOf(chooser, "tripleclaw")) ?? "";
  const closed = (await labelOf(chooser, "fireball")) ?? "";
  await expect(chooser, `Triple Claw is at rank 1 and has taken Twin Claw's Q key (got "${taken}")`, /rank 1 of 10/.test(taken) && /on Q/.test(taken));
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
  await chooser.getByTestId("plains-skill-level-tripleclaw").filter({ hasText: /^2\/10$/ }).waitFor();

  // 3. A small landscape phone fits the second row.
  const small = await openSkills(UPGRADE_LOCKED, SMALL);
  await small.getByTestId("plains-skill-upgrades").waitFor();
  // Before anything is tapped (a tap scrolls its tile into view): the whole tree at once, with the points on top.
  for (const part of ["plains-skill-points", "plains-skill-basic", ...["twinclaw", "blink", "groupheal", ...PAIR].map((skill) => `plains-skill-row-${skill}`)]) await expect(small, `${part} fits a 667x375 phone without scrolling`, inView(small, part, SMALL));
  await expect(small, "the tree's board is no taller than its window on a 667x375 phone", small.getByTestId("plains-skill-board").evaluate((board) => { const pane = board.parentElement?.parentElement; return pane !== null && pane !== undefined && pane.scrollHeight <= pane.clientHeight + 1; }));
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
  await expect(caster, `the caster's Fireball is at rank 3 on Q (got "${await labelOf(caster, "fireball")}")`, /rank 3 of 10/.test((await labelOf(caster, "fireball")) ?? "") && /on Q/.test((await labelOf(caster, "fireball")) ?? ""));
  await caster.getByTestId("plains-skill-row-fireball").click();
  await expect(caster, "a taken Fireball's detail plays its preview too", plays(caster, "fireball", "plains-shot-fireball"));
  await caster.screenshot({ path: `${OUT}/plains-skill-tree-6-fireball-taken.png` });
  await caster.getByTestId("plains-skills-close").click();
  await caster.getByTestId("world-map-open").click();
  await caster.getByTestId("world-map-spot-plains1").click();
  await caster.getByTestId("teleport-yes").click();
  await caster.getByTestId("plains-me").waitFor({ state: "attached" });
  await caster.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await caster.waitForFunction(nearest, { tilt: ART_TILT });
  // Watch for the ball and its burst from before the cast: both are gone again within half a second.
  await caster.evaluate(() => {
    window.__fire = { ball: 0, burst: 0 };
    new MutationObserver(() => {
      if (document.querySelector('[data-testid="plains-shot-fireball"]')) window.__fire.ball += 1;
      if (document.querySelector('[data-testid="plains-fireball-burst"]')) window.__fire.burst += 1;
    }).observe(document.body, { childList: true, subtree: true });
  });
  let cast = false;
  for (let step = 0; step < 16 && !cast; step++) {
    const near = await caster.evaluate(nearest, { tilt: ART_TILT });
    if (near && near.distance <= IN_REACH && near.distance >= TOO_CLOSE) {
      await caster.keyboard.press("q");
      cast = await caster
        .waitForFunction(() => window.__fire.ball > 0, null, { timeout: 2500 })
        .then(() => true, () => false);
      continue;
    }
    if (!near) continue;
    const keys = near.distance < TOO_CLOSE ? keysToward({ dx: -near.dx, dz: -near.dz }) : keysToward(near);
    for (const key of keys) await caster.keyboard.down(key);
    await caster
      .waitForFunction(
        ({ tilt, low, high, nearestSource }) => {
          const near = new Function(`return (${nearestSource})`)()({ tilt });
          return near !== null && near.distance <= high && near.distance >= low;
        },
        { tilt: ART_TILT, low: TOO_CLOSE, high: IN_REACH, nearestSource: nearest.toString() },
        { timeout: 3000 }
      )
      .catch(() => {});
    for (const key of keys) await caster.keyboard.up(key);
  }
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

#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { HEAL_PAIRS, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-group-heal";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
// Group Heal at rank 1 (the old rank 2), held to full (1.5 s): 28 HP for the Mage, twice that for everyone else in the
// 2.6-unit circle (healCircle in shared/plainsJobs.ts).
const SELF_HEAL = 28;
const OTHERS_HEAL = 56;
const FULL_HOLD_MS = 1700;
const CLOSE_ENOUGH = 1.2;
const OFF_THE_GATE = 3;

mkdirSync(OUT, { recursive: true });
// A fresh pair each run: a heal stays healed, and the same pair's fifth run had no HP left to heal.
const RUNS = `${OUT}/.plains-group-heal-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= HEAL_PAIRS.length) {
  console.log(`✘ run ${run + 1}: the seed has ${HEAL_PAIRS.length} Group Heal pairs, one a run, and each has been healed now. Seed again for more runs.`);
  process.exit(1);
}
const PAIR = HEAL_PAIRS[run];

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const traceFrames = () => {
  window.healSeen = { me: null, others: [], heals: [], hurts: [], charging: null, now: 0 };
  window.healGap = (id) => {
    const { me, others } = window.healSeen;
    const them = others.find((f) => f.id === id);
    return me && them ? { dx: them.x - me.x, dz: them.z - me.z } : null;
  };
  window.plainsTrace = (frame) => {
    const seen = window.healSeen;
    seen.now = frame.now;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z, hp: frame.me.hp };
    seen.others = frame.others.map((f) => ({ id: f.id, x: f.x, z: f.z }));
    seen.charging = frame.skills.charging;
    for (const effect of frame.effects) {
      if (effect.kind !== "heal" || effect.potion || seen.heals.some((h) => h.id === effect.id)) continue;
      seen.heals.push({ id: effect.id, fighter: effect.fighter, amount: effect.amount, at: effect.at });
    }
    // Hits this fighter takes: a snail in The Plains 1 can bump the friend while the heal lands.
    for (const effect of frame.effects) {
      if (effect.kind !== "damage" || !effect.mine || seen.hurts.some((h) => h.id === effect.id)) continue;
      // A hurt of 1,000 or more has a comma (src/world/plains/damageNumber.ts).
      seen.hurts.push({ id: effect.id, damage: Number(effect.text.replace(/,/g, "")) || 0 });
    }
  };
};

const hpText = () => {
  const bars = document.querySelector('[data-testid="plains-bars"]');
  const label = [...(bars?.querySelectorAll("*") ?? [])].find((el) => /^\d+ \/ \d+$/.test(el.textContent ?? ""));
  const match = /^(\d+) \/ (\d+)$/.exec(label?.textContent ?? "");
  return match ? { hp: Number(match[1]), top: Number(match[2]) } : null;
};

// The bar and the hits counted so far, read together once the bar shows the traced frame's HP: read apart, a hit
// between the two is in the bar and is then allowed for again.
const barAndHurts = () => {
  const bar = window.healBar();
  const { me, hurts } = window.healSeen;
  return bar !== null && bar.hp === me?.hp ? { ...bar, hurts: hurts.length } : null;
};

const intoPlains = async (email) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  await context.addInitScript(`window.healBar = ${hpText}`);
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
  await page.waitForFunction(() => window.healSeen.me !== null);
  await page.waitForFunction(hpText);
  // Off the arrival spot, away from the gate back to the Garden (as plains-party does): that spot is 1.7 from the
  // gate, whose pad reaches 0.8, and a snail's bump knocks a fighter 1 back onto it, home 1.5 s later.
  const fromX = await page.evaluate(() => window.healSeen.me.x);
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction(({ fromX, off }) => window.healSeen.me.x - fromX >= off, { fromX, off: OFF_THE_GATE }, { timeout: 8000 }).catch(() => console.log("stepping off the arrival spot stopped short"));
  await page.keyboard.up("ArrowRight");
  return page;
};

// Walks the friend up to the Mage: along whichever axis is further off, holding the key until that axis lines up.
const walkTo = async (page, id) => {
  for (let step = 0; step < 12; step += 1) {
    const gap = await (await page.waitForFunction((id) => window.healGap(id), id)).jsonValue();
    if (Math.hypot(gap.dx, gap.dz) <= CLOSE_ENOUGH) return Math.hypot(gap.dx, gap.dz);
    const axis = Math.abs(gap.dx) >= Math.abs(gap.dz) ? "dx" : "dz";
    const key = axis === "dx" ? (gap.dx > 0 ? "ArrowRight" : "ArrowLeft") : gap.dz > 0 ? "ArrowDown" : "ArrowUp";
    await page.keyboard.down(key);
    await page
      .waitForFunction(({ id, axis, close }) => {
        const gap = window.healGap(id);
        return gap !== null && (Math.abs(gap[axis]) < 0.4 || Math.hypot(gap.dx, gap.dz) <= close);
      }, { id, axis, close: CLOSE_ENOUGH }, { timeout: 6000 })
      .catch(() => console.log(`walking ${key} stopped short`));
    await page.keyboard.up(key);
  }
  throw new Error("the friend didn't reach the Mage in 12 walks");
};

const healRingKey = (page) =>
  page.waitForFunction(() => {
    const ring = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => el.getAttribute("aria-label") === "Group Heal, ready");
    return ring ? ring.getAttribute("data-testid").replace("plains-skill-", "") : null;
  }, undefined, { timeout: 30_000 }).then((handle) => handle.jsonValue());

try {
  const mage = await intoPlains(person(PAIR.mage).email);
  const friend = await intoPlains(person(PAIR.friend).email);
  const [mageId, friendId] = await Promise.all([mage, friend].map((page) => page.evaluate(() => window.healSeen.me.id)));
  console.log(`Mage ${mageId}, friend ${friendId}`);
  const apart = await walkTo(friend, mageId);
  console.log(`the friend stands ${apart.toFixed(2)} units from the Mage`);

  const [mageBefore, friendBefore] = await Promise.all([mage, friend].map((page) => page.waitForFunction(barAndHurts).then((h) => h.jsonValue())));
  console.log(`before: Mage ${mageBefore.hp} / ${mageBefore.top}, friend ${friendBefore.hp} / ${friendBefore.top}`);
  // A defeated fighter can't charge or be healed: say so, rather than time out waiting for the charge.
  if (!(mageBefore.hp > 0 && friendBefore.hp > 0)) throw new Error(`a fighter was defeated before the heal (Mage ${mageBefore.hp}, friend ${friendBefore.hp})`);
  const key = await healRingKey(mage);
  await mage.bringToFront();
  await mage.keyboard.down(key);
  await mage.waitForFunction((ms) => window.healSeen.charging !== null && window.healSeen.now - window.healSeen.charging >= ms, FULL_HOLD_MS);
  await mage.screenshot({ path: `${OUT}/plains-group-heal-charge.png` });
  await mage.keyboard.up(key);

  const healOf = (page, id) => page.waitForFunction((id) => window.healSeen.heals.find((h) => h.fighter === id) ?? null, id, { timeout: 10_000 }).then((h) => h.jsonValue(), () => null);
  const [mageSelf, mageSawFriend, friendSelf] = await Promise.all([healOf(mage, mageId), healOf(mage, friendId), healOf(friend, friendId)]);
  await mage.screenshot({ path: `${OUT}/plains-group-heal-mage.png` });
  await friend.screenshot({ path: `${OUT}/plains-group-heal-friend.png` });
  console.log(`heals: Mage +${mageSelf?.amount}, the Mage sees the friend +${mageSawFriend?.amount}, the friend sees itself +${friendSelf?.amount}`);

  const selfWants = Math.min(SELF_HEAL, mageBefore.top - mageBefore.hp);
  const othersWants = Math.min(OTHERS_HEAL, friendBefore.top - friendBefore.hp);
  await expect(mage, `the Mage heals itself ${selfWants} HP (got ${mageSelf?.amount})`, mageSelf?.amount === selfWants);
  await expect(friend, `the friend in the circle is healed ${othersWants} HP, twice the Mage's ${SELF_HEAL} (got ${friendSelf?.amount})`, friendSelf?.amount === othersWants && othersWants > SELF_HEAL);
  await expect(mage, `the Mage sees the friend's heal as ${othersWants} (got ${mageSawFriend?.amount})`, mageSawFriend?.amount === othersWants);
  // Less whatever hit the friend since its bar was read: a snail's 1 HP bump while the heal landed left the bar at
  // 54 of the 55 wanted (run 48712334833, 11 Dec 2026), with the heal itself right.
  const barRose = await friend
    .waitForFunction(({ was, heal, hurtsBefore }) => {
      const shown = window.healBar()?.hp;
      if (shown === undefined || shown !== window.healSeen.me.hp) return null;
      const hurt = window.healSeen.hurts.slice(hurtsBefore).reduce((sum, h) => sum + h.damage, 0);
      return shown >= was + heal - hurt ? { shown, hurt } : null;
    }, { was: friendBefore.hp, heal: othersWants, hurtsBefore: friendBefore.hurts }, { timeout: 5000 })
    .then((h) => h.jsonValue(), () => null);
  if (barRose?.hurt) console.log(`the friend took ${barRose.hurt} HP of hits as the heal landed; its bar shows ${barRose.shown}`);
  await expect(friend, "the friend's own HP bar rises by the heal", barRose !== null);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-group-heal-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? `Plains Group Heal: a full hold heals the Mage ${SELF_HEAL} HP and the friend standing in the circle ${OTHERS_HEAL}, twice as much.` : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

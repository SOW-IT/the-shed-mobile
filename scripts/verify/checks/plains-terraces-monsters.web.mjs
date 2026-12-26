#!/usr/bin/env node
// The Blossom Terraces' six monsters (docs/plains/plans/new-area.md, the build, PR 2): a Lv. 43 Warrior in each map,
// where the seed last saw it, strikes one of each kind that lives there, stands by it, and waits for its own attack to
// be warned of on the ground. Each warning is photographed. On the first three maps the map's mini boss is met the same
// way: one of it, with its name over it and no banner (docs/plains/DESIGN.md, "Mini bosses"; plains-minis visits only maps
// on the World map).
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { nextOnMeet } from "../../lib/plainsMeet.mjs";
import { keysToward, plainsGround, POTION_KEY } from "../../lib/plainsWalkToGate.mjs";
import { person, TERRACES_FIGHT_PEOPLE } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-terraces-monsters";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PHONE = { width: 874, height: 402 };
const MAPS = ["terraces1", "terraces2", "terraces3", "terraces4"];
/** Each kind is met on the first map it lives on. */
const MEETS = { terraces1: ["blossom-hare", "stray-kite"], terraces2: ["lantern-keeper", "drum-panda"], terraces3: ["tile-gecko"], terraces4: ["petal-mantis"] };
/** The mini boss of each map but the last, which has the Paper Dragon (plains-paper-dragon). It comes 20 s after the room opens. */
const MINIS = { terraces1: { kind: "big-blossom-hare", name: "Big Blossom Hare" }, terraces2: { kind: "big-lantern-keeper", name: "Big Lantern Keeper" }, terraces3: { kind: "big-drum-panda", name: "Big Drum Panda" } };
/** These stomp twice: a ring, then a band whose clear middle is where to stand. Both have to be warned of. */
const TWO_BEATS = ["drum-panda", "big-drum-panda"];
const STEP_MS = 150;
const MEET_WITHIN_MS = 45_000;
const MEET_MINI_WITHIN_MS = 90_000;
const NAMED_WITHIN_MS = 5000;
const DRINK_BELOW_HP = 500;

mkdirSync(OUT, { recursive: true });
const { PLAINS, wayRound } = await plainsGround();

/** From each frame the field draws: where the Warrior stands, and each living monster with the attack it is making. */
const traceFrames = () => {
  window.seen = { me: null, now: 0, monsters: [] };
  window.bannerShown = false;
  new MutationObserver(() => {
    window.bannerShown ||= document.querySelector('[data-testid="plains-boss-banner"]') !== null;
  }).observe(document, { childList: true, subtree: true });
  window.plainsTrace = (frame) => {
    window.seen = {
      now: frame.now,
      me: { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead },
      monsters: frame.monsters.filter((m) => m.hp > 0).map((m) => ({ id: m.id, kind: m.kind, x: m.x, z: m.z, hp: m.hp, attack: m.move ? "move" : typeof m.stompAt !== "number" ? null : m.stompAgain ? "band" : "stomp" })),
    };
  };
};

const browser = await chromium.launch();
const failures = [];
const seen = (page) => page.evaluate(() => window.seen);
const tick = (page, from) => page.waitForFunction((t) => window.seen.now >= t, from + STEP_MS);

/** Strikes one of `kind` and stands by it until it attacks (nextOnMeet). Its own warning is drawn: true. */
const meet = async (page, map, kind) => {
  const until = Date.now() + (kind === MINIS[map]?.kind ? MEET_MINI_WITHIN_MS : MEET_WITHIN_MS);
  let struck = null;
  let ringSeen = false;
  while (Date.now() < until) {
    const now = await seen(page);
    const { me, monsters } = now;
    if (me.dead) return false;
    if (me.hp < DRINK_BELOW_HP) await page.keyboard.press(POTION_KEY);
    for (const m of struck ? monsters.filter((one) => one.id === struck.id && one.attack) : []) {
      // A stomp's ring or band doesn't say whose it is: only with no other monster making one is it this one's.
      if (m.attack !== "move" && monsters.some((one) => one.id !== m.id && one.attack === m.attack)) continue;
      const mark = page.getByTestId({ move: `plains-move-mark-${m.id}`, stomp: "plains-stomp-telegraph", band: "plains-stomp-band" }[m.attack]);
      if ((await mark.count()) === 0) continue;
      ringSeen ||= m.attack === "stomp";
      if (TWO_BEATS.includes(kind) && !(ringSeen && m.attack === "band")) continue;
      await page.screenshot({ path: `${OUT}/plains-${kind}.png` });
      return true;
    }
    const next = nextOnMeet(now, kind, struck);
    const keys = next?.act === "walk" ? keysToward(me, wayRound(PLAINS[map].layout, me, next.near)) : next?.act === "strike" ? ["Space"] : [];
    for (const key of keys) await page.keyboard.down(key);
    await tick(page, now.now);
    for (const key of keys) await page.keyboard.up(key);
    const after = await seen(page);
    const hit = after.monsters.find((m) => m.kind === kind && m.hp < (monsters.find((was) => was.id === m.id)?.hp ?? 0));
    if (hit) struck = { id: hit.id, at: after.now };
  }
  return false;
};

try {
  for (const [n, map] of MAPS.entries()) {
    const email = person(TERRACES_FIGHT_PEOPLE[n]).email;
    const context = await browser.newContext({ ...PINNED, viewport: PHONE, deviceScaleFactor: 2 });
    await context.addInitScript(traceFrames);
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT_MS);
    await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
    await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
    await page.goto(`${BASE}/world`);
    await page.getByTestId("plains-minimap").getByText(PLAINS[map].title, { exact: true }).waitFor();
    await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
    await page.waitForFunction(() => window.seen.me !== null && window.seen.monsters.length > 0);
    const kinds = [...new Set((await seen(page)).monsters.map((m) => m.kind))];
    const mini = MINIS[map];
    // An earlier run on the same backend can have left the map's big one here.
    const living = [...PLAINS[map].monsters, mini?.kind, PLAINS[map].boss?.kind];
    if (!kinds.every((kind) => living.includes(kind))) failures.push(`${PLAINS[map].title} has a monster that doesn't live there (${kinds.join(", ")})`);
    for (const kind of [...MEETS[map], ...(mini ? [mini.kind] : [])]) {
      if (await meet(page, map, kind)) continue;
      failures.push(`the ${kind} on ${PLAINS[map].title} was struck and its attack was warned of on the ground`);
      await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
    }
    if (mini) {
      const big = (await seen(page)).monsters.filter((m) => m.kind.startsWith("big-"));
      if (big.length !== 1) failures.push(`${PLAINS[map].title} has one mini boss, not ${big.length}`);
      const named = await page.getByText(new RegExp(`^${mini.name} Lv\\. \\d+$`)).first().waitFor({ state: "attached", timeout: NAMED_WITHIN_MS }).then(() => true, () => false);
      if (!named) failures.push(`${mini.name} on ${PLAINS[map].title} has its name over it`);
      if (await page.evaluate(() => window.bannerShown)) failures.push(`${mini.name} on ${PLAINS[map].title} came with no banner`);
    }
    await context.close();
  }
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-terraces-monsters-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains terraces monsters: each of the six, and each map's mini boss, was struck and warned of its own attack on the ground." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

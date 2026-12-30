#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { HP_WATCHER, HURT_HP, HURT_PEOPLE, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-player-hp";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const APART_PX = 140;
const NEAR = 0.04;
const MATCH_TRIES = 6;
const MATCH_MS = 5000;
const MAP_SPAN = 24;
const CLEAR_OF_GATE = 4;
/** The seed gives each hurt player this many red potions (HURT_PEOPLE in sweepSeedData.mjs). */
const DRINKS = 2;
/** The phone takes no drink within DRINK_GAP_MS (500, shared/plainsPotions.ts) of the last: past it. */
const DRINK_READY_MS = 600;

mkdirSync(OUT, { recursive: true });
const RUNS = `${OUT}/.plains-player-hp-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= HURT_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: the seed has ${HURT_PEOPLE.length} hurt players, one a run, and each has had a potion now. Seed again for more runs.`);
  process.exit(1);
}
const shown = (who) => ({ ...who, name: who.name.replace(/ (\w)\w*$/, " $1.") });
const hurt = shown(person(HURT_PEOPLE[run]));
const watcher = shown(person(HP_WATCHER));
console.log(`run ${run + 1}: ${watcher.email} watches ${hurt.email} (${hurt.name})`);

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

const hpText = () => {
  const bars = document.querySelector('[data-testid="plains-bars"]');
  const label = [...(bars?.querySelectorAll("*") ?? [])].find((el) => /^\d+ \/ \d+$/.test(el.textContent ?? ""));
  const match = /^(\d+) \/ (\d+)$/.exec(label?.textContent ?? "");
  return match ? { hp: Number(match[1]), top: Number(match[2]) } : null;
};
const ownHp = (page) => page.evaluate(hpText);

const barOf = (name) => {
  const fighter = [...document.querySelectorAll('[data-testid="plains-other"]')].find((el) => el.textContent?.includes(name));
  const track = fighter?.querySelector('[data-testid="plains-fighter-hp"]');
  const fill = track?.firstElementChild;
  if (!fighter || !track || !fill) return { seen: Boolean(fighter), share: null };
  return { seen: true, share: fill.getBoundingClientRect().width / track.getBoundingClientRect().width };
};

/** Another fighter's bar: how many parts its track draws (a fill alone: their bar has no faded part, Daniel 18 Dec 2026). */
const barParts = (name) => {
  const fighter = [...document.querySelectorAll('[data-testid="plains-other"]')].find((el) => el.textContent?.includes(name));
  return fighter?.querySelector('[data-testid="plains-fighter-hp"]')?.childElementCount ?? null;
};

/**
 * From now on, the widest your own bar's faded part gets (as a share of its track), how many frames it was there to
 * read, and whether your HP went down (`hit`): a snail's bump then shows a faded part of its own.
 */
const watchLost = () => {
  const watch = { frames: 0, widest: 0, hit: false };
  window.lostWatch = watch;
  let last = null;
  const look = () => {
    if (window.lostWatch !== watch) return;
    const label = [...(document.querySelector('[data-testid="plains-bars"]')?.querySelectorAll("*") ?? [])].find((el) => /^\d+ \/ \d+$/.test(el.textContent ?? ""));
    const hp = label ? Number(label.textContent.split(" / ")[0]) : last;
    if (last !== null && hp < last) watch.hit = true;
    last = hp;
    const lost = document.querySelector('[data-testid="plains-hp-lost"]');
    const track = lost?.parentElement?.getBoundingClientRect().width ?? 0;
    if (lost && track > 0) {
      watch.frames += 1;
      watch.widest = Math.max(watch.widest, lost.getBoundingClientRect().width / track);
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};

/** Whether a drink pressed now is taken, and your own bar's faded part from the last hit is gone (its hold and fade take 700 ms). */
const readyToDrink = ({ drankAt, readyMs }) => {
  const lost = document.querySelector('[data-testid="plains-hp-lost"]');
  const track = lost?.parentElement?.getBoundingClientRect().width ?? 0;
  return Date.now() >= drankAt + readyMs && Boolean(lost) && track > 0 && lost.getBoundingClientRect().width / track < 0.01;
};

const shareShows = (page, name, share, timeout) =>
  page.waitForFunction(
    ({ name, share, near }) => {
      const fighter = [...document.querySelectorAll('[data-testid="plains-other"]')].find((el) => el.textContent?.includes(name));
      const track = fighter?.querySelector('[data-testid="plains-fighter-hp"]');
      const fill = track?.firstElementChild;
      return Boolean(track && fill && Math.abs(fill.getBoundingClientRect().width / track.getBoundingClientRect().width - share) < near);
    },
    { name, share, near: NEAR },
    { timeout }
  ).then(
    () => true,
    () => false
  );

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

const matchesOwn = async (watching, hurtPage, name) => {
  for (let tries = 0; tries < MATCH_TRIES; tries++) {
    const own = await ownHp(hurtPage);
    if (own && (await shareShows(watching, name, own.hp / own.top, MATCH_MS))) return own;
  }
  throw new Error(`the watcher's bar for ${name} never matched their own HUD`);
};

try {
  const watching = await intoPlains(watcher.email);
  await walkClearOfGate(watching);
  const hurtPage = await intoPlains(hurt.email);
  const before = await ownHp(hurtPage);
  console.log(`hurt player's own HUD: ${JSON.stringify(before)}`);
  await expect(hurtPage, `the hurt player starts short of full HP (got ${JSON.stringify(before)})`, before !== null && before.hp <= HURT_HP && before.hp < before.top);

  // The watcher steps on east until the two stand apart; the hurt player stays where they came in. They come in west
  // of the watcher, so walking them east took them past the watcher and on into The Plains 1's snails, and at 24 HP
  // three bumps put them down before the drink (CI on #972, 15 Dec: "You were defeated" over a timeout here).
  await watching.keyboard.down("d");
  await watching.waitForFunction(
    ({ name, apart }) => {
      const me = document.querySelector('[data-testid="plains-me"]')?.getBoundingClientRect();
      const other = [...document.querySelectorAll('[data-testid="plains-other"]')].find((el) => el.textContent?.includes(name))?.getBoundingClientRect();
      return Boolean(me && other && other.x < me.x - apart);
    },
    { name: hurt.name, apart: APART_PX }
  );
  await watching.keyboard.up("d");
  // The watcher stands in the field from here to the end, for all three runs of a session: a snail that wore them down
  // would fail what follows for another reason. Their defeat card stays up until tapped, so one look here and one at the
  // end cover the whole check.
  const standing = async () => (await watching.getByTestId("plains-defeated").count()) === 0;
  await expect(watching, "the watcher is still standing where they stepped to", standing());

  await matchesOwn(watching, hurtPage, hurt.name);
  const seen = await watching.evaluate(barOf, hurt.name);
  console.log(`watcher sees ${hurt.name}'s bar at ${seen.share}`);
  await watching.screenshot({ path: `${OUT}/plains-player-hp-hurt.png` });
  await expect(watching, `the watcher's bar for the hurt player is part full (got ${seen.share})`, seen.share !== null && seen.share < 0.95);
  const parts = await watching.evaluate(barParts, hurt.name);
  await expect(watching, `another player's bar is its fill alone, with no faded part (got ${parts} parts)`, parts === 1);
  await expect(watching, "the watcher has no bar over their own head", (await watching.locator('[data-testid="plains-me"] [data-testid="plains-fighter-hp"]').count()) === 0);
  await hurtPage.screenshot({ path: `${OUT}/plains-player-hp-hurt-own-hud.png` });

  // A drink a snail bumped into says nothing of the drink (24 + 30 - 8, CI 18 to 21 Dec 2026): the seed has a second.
  let after = null;
  let lost = null;
  let drankAt = 0;
  for (let drink = 0; drink < DRINKS && (lost === null || lost.hit); drink++) {
    await hurtPage.waitForFunction(readyToDrink, { drankAt, readyMs: DRINK_READY_MS });
    const from = (await ownHp(hurtPage))?.hp ?? before.hp;
    await hurtPage.evaluate(watchLost);
    await hurtPage.getByTestId("plains-potions").getByRole("button").first().click();
    drankAt = await hurtPage.evaluate(() => Date.now());
    await hurtPage.waitForFunction((hp) => {
      const label = [...(document.querySelector('[data-testid="plains-bars"]')?.querySelectorAll("*") ?? [])].find((el) => /^\d+ \/ \d+$/.test(el.textContent ?? ""));
      return label !== undefined && Number(label.textContent.split(" / ")[0]) > hp;
    }, from);
    after = await matchesOwn(watching, hurtPage, hurt.name);
    lost = await hurtPage.evaluate(() => window.lostWatch);
  }
  await expect(hurtPage, "one of the drinks had no bump in it", !lost.hit);
  console.log(`own bar's faded part while drinking: ${JSON.stringify(lost)}`);
  await expect(hurtPage, `your own bar's faded part was there to read while you drank (got ${lost.frames} frames)`, lost.frames > 0);
  await expect(hurtPage, `a heal shows no faded part on your own bar (widest ${lost.widest})`, lost.widest < 0.01);
  console.log(`after a red potion: ${JSON.stringify(after)}`);
  const healed = await watching.evaluate(barOf, hurt.name);
  console.log(`watcher sees ${hurt.name}'s bar at ${healed.share}`);
  await expect(watching, `the bar grows when they drink (from ${seen.share} to ${healed.share})`, healed.share !== null && seen.share !== null && healed.share > seen.share);
  await watching.screenshot({ path: `${OUT}/plains-player-hp-drank.png` });

  await hurtPage.getByTestId("plains-leave").click();
  await hurtPage.getByTestId("plains-leave-garden").click();
  await watching.waitForFunction((name) => ![...document.querySelectorAll('[data-testid="plains-other"]')].some((el) => el.textContent?.includes(name)), hurt.name);
  await expect(watching, "no bar is left behind for a player who went to the Garden", !(await watching.evaluate(barOf, hurt.name)).seen);
  await expect(watching, "the watcher is still standing at the end", standing());
  await watching.screenshot({ path: `${OUT}/plains-player-hp-left.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-player-hp-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains player HP: another player's bar shows their HP, grows when they drink, and goes when they leave the map; none over your own head." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

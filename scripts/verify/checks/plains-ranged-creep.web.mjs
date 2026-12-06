#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { CLASSED_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-ranged-creep";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const CREEP_TIMEOUT_MS = 20_000;
const HOPS = [
  ["plains1", "plains2"],
  ["plains2", "plains3"],
  ["plains3", "forest1"],
];
const HOP_TIMEOUT_MS = 40_000;
const ART_TILT = (768 / 1376) * (24 / 21.6);
const IN_REACH = 4.3;
const TOO_CLOSE = 2.5;
const CREEP = 1;
const HP_DROP = 10;

mkdirSync(OUT, { recursive: true });
const email = person(CLASSED_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const sight = ({ tilt, target }) => {
  const field = document.querySelector('[data-testid="plains"]')?.getBoundingClientRect();
  const me = document.querySelector('[data-testid="plains-me"]')?.getBoundingClientRect();
  if (!field || !me) return null;
  const k = Math.max(44, Math.min(84, field.height / 6.5));
  const away = (node) => {
    const at = node.getBoundingClientRect();
    const dx = (at.left - me.left) / k;
    const dz = (at.top - me.top) / (k * tilt);
    const fill = node.querySelector('[style*="width: "][style*="%"]');
    return { dx, dz, distance: Math.hypot(dx, dz), hp: fill ? parseFloat(fill.style.width) : null };
  };
  const monsters = [...document.querySelectorAll(`[data-testid="${target}"]`)].map(away).sort((a, b) => a.distance - b.distance);
  return monsters[0] ?? null;
};

const follow = ({ tilt }) => {
  window.__creepTarget ??= document.querySelector('[data-testid="plains-monster-locked"]');
  const node = window.__creepTarget;
  const field = document.querySelector('[data-testid="plains"]')?.getBoundingClientRect();
  const me = document.querySelector('[data-testid="plains-me"]')?.getBoundingClientRect();
  if (!node || !node.isConnected || node.dataset.testid !== "plains-monster-locked") return { lost: true, distance: Infinity, hp: null };
  if (!field || !me) return null;
  const k = Math.max(44, Math.min(84, field.height / 6.5));
  const at = node.getBoundingClientRect();
  const fill = node.querySelector('[style*="width: "][style*="%"]');
  return { lost: false, distance: Math.hypot((at.left - me.left) / k, (at.top - me.top) / (k * tilt)), hp: fill ? parseFloat(fill.style.width) : null };
};

const creptTo = async (page, { creep, from, hpBelow }) => {
  const seen = await page.waitForFunction(
    ({ tilt, creep, from, hpBelow }) => {
      const sample = window.__creepFollow({ tilt });
      if (!sample) return false;
      if (sample.lost) return sample;
      const closer = sample.distance <= from - creep;
      const hurt = hpBelow === null || (sample.hp !== null && sample.hp < hpBelow);
      return closer && hurt ? sample : false;
    },
    { tilt: ART_TILT, creep, from, hpBelow },
    { timeout: CREEP_TIMEOUT_MS }
  );
  const sample = await seen.jsonValue();
  if (sample.lost) throw new Error("the monster locked on first stopped being the locked one before it walked close enough");
  return sample;
};

const minimapAway = () => {
  if (document.querySelector('[data-testid="plains-portal-timer"]')) return { standing: true };
  const dots = [...(document.querySelector('[data-testid="plains-minimap"]')?.querySelectorAll("div") ?? [])].map((node) => ({ box: node.getBoundingClientRect(), border: parseFloat(getComputedStyle(node).borderTopWidth) }));
  const centre = ({ box }) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
  const me = dots.find((dot) => Math.round(dot.box.width) === 10 && dot.border < 2);
  const portal = dots.filter((dot) => Math.round(dot.box.width) === 9).sort((a, b) => a.box.top - b.box.top)[0];
  if (!me || !portal) return null;
  const from = centre(me);
  const to = centre(portal);
  return { dx: to.x - from.x, dy: to.y - from.y, me: from };
};

const DOT_SLACK_PX = 1.5;

const walkOntoPortal = async (page) => {
  const held = new Set();
  const hold = async (want) => {
    for (const key of [...held])
      if (!want.has(key)) {
        await page.keyboard.up(key);
        held.delete(key);
      }
    for (const key of want)
      if (!held.has(key)) {
        await page.keyboard.down(key);
        held.add(key);
      }
  };
  try {
    for (let step = 0; step < 80; step++) {
      const away = await page.evaluate(minimapAway);
      if (!away || away.standing) return;
      const want = new Set([away.dx > DOT_SLACK_PX ? "ArrowRight" : null, away.dx < -DOT_SLACK_PX ? "ArrowLeft" : null, away.dy > DOT_SLACK_PX ? "ArrowDown" : null, away.dy < -DOT_SLACK_PX ? "ArrowUp" : null].filter(Boolean));
      await hold(want);
      if (want.size === 0) {
        await page.getByTestId("plains-portal-timer").waitFor({ state: "attached", timeout: 5000 }).catch(() => {});
        continue;
      }
      await page
        .waitForFunction(
          ({ was, slack }) => {
            if (document.querySelector('[data-testid="plains-portal-timer"]')) return true;
            const dots = [...(document.querySelector('[data-testid="plains-minimap"]')?.querySelectorAll("div") ?? [])];
            const me = dots.find((node) => Math.round(node.getBoundingClientRect().width) === 10 && parseFloat(getComputedStyle(node).borderTopWidth) < 2)?.getBoundingClientRect();
            return !!me && Math.hypot(me.left + me.width / 2 - was.x, me.top + me.height / 2 - was.y) > slack;
          },
          { was: away.me, slack: DOT_SLACK_PX },
          { timeout: 5000 }
        )
        .catch(() => {});
    }
  } finally {
    await hold(new Set());
  }
};

const keysToward = (near) => [Math.abs(near.dx) > 0.4 ? (near.dx > 0 ? "ArrowRight" : "ArrowLeft") : null, Math.abs(near.dz) > 0.4 ? (near.dz > 0 ? "ArrowDown" : "ArrowUp") : null].filter(Boolean);

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }
  if ((await page.getByTestId("world-map-open").count()) > 0) await page.getByTestId("world-map-open").click();
  else {
    await page.getByTestId("world-title").click();
    await page.getByTestId("world-menu").waitFor();
    await page.getByTestId("world-menu-world-map").click();
  }
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  console.log("in The Plains 1");
  await page.screenshot({ path: `${OUT}/plains-ranged-creep-0-plains1.png` });
  for (const [from, to] of HOPS) {
    await walkOntoPortal(page);
    await page.getByTestId(`plains-portal-${from}`).waitFor({ state: "attached", timeout: HOP_TIMEOUT_MS });
    await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
    console.log(`walked through to ${to}`);
  }
  await page.waitForFunction(sight, { tilt: ART_TILT, target: "plains-monster" });

  for (let step = 0; step < 12; step++) {
    const near = await page.evaluate(sight, { tilt: ART_TILT, target: "plains-monster" });
    if (near && near.distance <= IN_REACH && near.distance >= TOO_CLOSE) break;
    const keys = near && near.distance < TOO_CLOSE ? keysToward({ dx: -near.dx, dz: -near.dz }) : keysToward(near);
    for (const key of keys) await page.keyboard.down(key);
    await page
      .waitForFunction(
        ({ tilt, low, high }) => {
          const field = document.querySelector('[data-testid="plains"]')?.getBoundingClientRect();
          const me = document.querySelector('[data-testid="plains-me"]')?.getBoundingClientRect();
          if (!field || !me) return false;
          const k = Math.max(44, Math.min(84, field.height / 6.5));
          const all = [...document.querySelectorAll('[data-testid="plains-monster"]')].map((node) => {
            const at = node.getBoundingClientRect();
            return Math.hypot((at.left - me.left) / k, (at.top - me.top) / (k * tilt));
          });
          const nearest = Math.min(...all);
          return nearest <= high && nearest >= low;
        },
        { tilt: ART_TILT, low: TOO_CLOSE, high: IN_REACH },
        { timeout: 4000 }
      )
      .catch(() => {});
    for (const key of keys) await page.keyboard.up(key);
  }

  await page.keyboard.down(" ");
  await page.getByTestId("plains-monster-locked").waitFor({ state: "attached" });
  await page.evaluate(`window.__creepFollow = ${follow.toString()}`);
  const start = await page.evaluate(follow, { tilt: ART_TILT });
  console.log(`locked on at ${start.distance.toFixed(2)} units, HP ${start.hp}%`);
  if (start.lost || start.hp === null) throw new Error("couldn't read the locked monster's distance and HP");
  await page.screenshot({ path: `${OUT}/plains-ranged-creep-1-locked.png` });

  const half = await creptTo(page, { creep: CREEP / 2, from: start.distance, hpBelow: null });
  console.log(`halfway: ${half.distance.toFixed(2)} units, HP ${half.hp}%`);
  await page.screenshot({ path: `${OUT}/plains-ranged-creep-2-closer.png` });

  const end = await creptTo(page, { creep: CREEP, from: start.distance, hpBelow: start.hp - HP_DROP });
  console.log(`after: ${end.distance.toFixed(2)} units, HP ${end.hp}%`);
  await page.screenshot({ path: `${OUT}/plains-ranged-creep-3-closest.png` });
  await page.keyboard.up(" ");

  await expect(page, `the locked monster walked ${CREEP} unit closer (from ${start.distance.toFixed(2)} to ${end.distance.toFixed(2)})`, end.distance <= start.distance - CREEP);
  await expect(page, `the Archer's arrows hit it on the way (HP ${start.hp}% to ${end.hp}%)`, start.hp !== null && end.hp !== null && end.hp < start.hp - HP_DROP);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-ranged-creep-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains ranged creep: a monster the Archer keeps shooting still walks closer." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

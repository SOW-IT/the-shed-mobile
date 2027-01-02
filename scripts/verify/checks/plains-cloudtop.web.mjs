#!/usr/bin/env node
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysFor, upIsMinusZ } from "../../lib/plainsBossCheck.mjs";
import { plainsGround, POTION_KEY, traceWalker, walkToGate } from "../../lib/plainsWalkToGate.mjs";
import { CLOUDTOP_PERSON, person } from "../../lib/sweepSeedData.mjs";
import { BASE, finish, outFolder, signInAs, stepExpect } from "../../lib/webCheck.mjs";

const OUT = outFolder("check-plains-cloudtop");
const TIMEOUT_MS = 60_000;
const WALK_MS = 90_000;
const STEP_MS = 150;
const NEAR = 0.45;
const STRIKE_FROM = 1.4;
const OUT_OF_TOUCH = 2.2;
const IN_BOLT_RANGE = 3;
const ATTACK_KEY = "Space";
const ROOMY = { width: 900, height: 700 };
const PORTRAIT = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };
const LINE = [
  { map: "cloudtop", title: "The Cloudtop 1", kinds: ["sky-jelly", "cloud-lamb", "sky-snail"], mini: "big-cloud-lamb" },
  { map: "cloudtop2", title: "The Cloudtop 2", kinds: ["cloud-lamb", "sky-ray", "sky-snail"], mini: "big-sky-ray" },
  { map: "cloudtop3", title: "The Cloudtop 3", kinds: ["sky-ray", "sky-koi", "thunderhead"], mini: "big-thunderhead" },
];
const DRINK_BELOW = 2500;
const GATE_TRIES = 3;

const email = person(CLOUDTOP_PERSON).email;
console.log(`signed in as ${email}`);

const traceFrames = () => {
  window.seen = { me: null, now: 0, kinds: [], ground: null };
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.ground = ground;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead };
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, kind: m.kind, x: m.x, z: m.z, hp: m.hp }));
    for (const m of frame.monsters) if (!seen.kinds.includes(m.kind)) seen.kinds.push(m.kind);
  };
};

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);
const seen = (page) => page.evaluate(() => window.seen);
const inRoom = async (page, title) => {
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => {
    const veil = document.querySelector('[data-testid="world-veil"]');
    return !veil || Number(getComputedStyle(veil).opacity) === 0;
  });
};
const step = async (page, to, minusZ) => {
  const { me, now } = await seen(page);
  const keys = keysFor(to.x - me.x, to.z - me.z, NEAR / 2, minusZ);
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, now + STEP_MS);
  for (const key of keys) await page.keyboard.up(key);
};
const { PLAINS, wayRound } = await plainsGround();
const provoke = async (page, kind, minusZ) => {
  const shot = page.getByTestId("plains-move-shot").first();
  const until = Date.now() + WALK_MS;
  let struck = false;
  while (Date.now() < until) {
    if (struck && (await shot.count()) > 0) {
      await page.screenshot({ path: `${OUT}/plains-cloudtop-${kind}.png` });
      return true;
    }
    const { me, monsters } = await seen(page);
    if (me.dead) return gaveUp(`felled at ${me.x.toFixed(1)}, ${me.z.toFixed(1)}`);
    if (me.hp < DRINK_BELOW) await page.keyboard.press(POTION_KEY);
    const near = monsters.filter((m) => m.kind === kind && m.hp > 0).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
    if (!near) return gaveUp(`no ${kind} left on the map`);
    const off = Math.hypot(near.x - me.x, near.z - me.z);
    if (struck && off < OUT_OF_TOUCH) await step(page, { x: 2 * me.x - near.x, z: 2 * me.z - near.z }, minusZ);
    else if (struck && off <= IN_BOLT_RANGE) await step(page, me, minusZ);
    else if (off > STRIKE_FROM) await step(page, wayRound(PLAINS.cloudtop3.layout, me, near), minusZ);
    else {
      await page.keyboard.press(ATTACK_KEY);
      struck = await page.waitForFunction(([id, hp]) => (window.seen.monsters.find((m) => m.id === id)?.hp ?? 0) < hp, [near.id, near.hp], { timeout: 1000 }).then(() => true, () => false);
    }
  }
  return gaveUp(struck ? `struck a ${kind}, but no bolt came in ${WALK_MS / 1000} s` : `never got within ${STRIKE_FROM} of a ${kind} in ${WALK_MS / 1000} s`);
};
const gaveUp = (why) => {
  console.log(`provoke: ${why}`);
  return false;
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: ROOMY, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  await context.addInitScript(traceWalker);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await signInAs(page, email);
  await page.goto(`${BASE}/world`);
  await inRoom(page, "The Metro 3");
  await page.waitForFunction(() => window.seen.ground && window.seen.me !== null);
  const minusZ = await upIsMinusZ(page);
  await expect(page, "The Metro 3 has stairs up to The Cloudtop 1", page.getByTestId("plains-minimap-portal-cloudtop").waitFor({ state: "attached" }).then(() => true, () => false));
  await page.screenshot({ path: `${OUT}/plains-cloudtop-metro3.png` });

  const visit = async ({ map, title, kinds: own, mini }, from) => {
    await inRoom(page, title);
    await page.waitForFunction((back) => window.seen.ground?.art && document.querySelector(`[data-testid="plains-portal-${back}"]`), from);
    const residents = [...own, mini];
    await page.evaluate(() => (window.seen.kinds = []));
    await page.waitForFunction((want) => want.every((kind) => window.seen.kinds.includes(kind)), residents).catch(() => {});
    const { kinds } = await seen(page);
    await expect(page, `${title} has ${own.join(" and ")}, its mini boss and nothing else (${kinds.join(", ")})`, residents.every((kind) => kinds.includes(kind)) && kinds.every((kind) => residents.includes(kind)));
    await page.screenshot({ path: `${OUT}/plains-${map}.png` });
  };
  const walkOn = async (map, to, tries) => (await walkToGate(page, map, to, `plains-portal-${map}`, { drinkBelow: DRINK_BELOW })) || (tries > 1 && (await page.getByTestId("plains-defeated").count()) === 0 && walkOn(map, to, tries - 1));
  const through = async (map, to) => expect(page, `walked from ${map} through its gate to ${to}`, walkOn(map, to, GATE_TRIES));

  await through("metro3", "cloudtop");
  await visit(LINE[0], "metro3");
  await through("cloudtop", "cloudtop2");
  await visit(LINE[1], "cloudtop");
  await through("cloudtop2", "cloudtop3");
  await visit(LINE[2], "cloudtop2");

  for (const [name, size] of [["portrait", PORTRAIT], ["landscape", LANDSCAPE], ["roomy", ROOMY]]) {
    await page.setViewportSize(size);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.screenshot({ path: `${OUT}/plains-cloudtop3-${name}.png` });
  }
  await expect(page, "struck, a thunderhead throws its bolts", provoke(page, "thunderhead", minusZ));

  await through("cloudtop3", "cloudtop2");
  await inRoom(page, "The Cloudtop 2");
  await through("cloudtop2", "cloudtop");
  await inRoom(page, "The Cloudtop 1");
  await through("cloudtop", "metro3");
  await inRoom(page, "The Metro 3");
  await page.waitForFunction(() => window.seen.ground?.art && document.querySelector('[data-testid="plains-portal-cloudtop"]'));
  const settled = (await seen(page)).now + 2500;
  await page.waitForFunction((at) => window.seen.now >= at, settled);
  await page.screenshot({ path: `${OUT}/plains-cloudtop-back-in-metro3.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-cloudtop-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains cloudtop: up The Metro 3's stairs to The Cloudtop 1, on to 2 and 3, each with its own two kinds, and back down to The Metro 3.");

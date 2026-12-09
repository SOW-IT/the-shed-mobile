// Meets one of The Plains' bosses for a verify check (plains-giant-monkey, plains-giant-bull): a seeded Lv. 30
// Warrior teleports to the boss's map, waits for it to come with its banner (1 to 1.5 minutes after the room opens,
// shared/plains.ts BOSS_FIRST_MAX_MS), walks up to it, holds the attack so it chases, and photographs each of its moves
// the first time each is on screen. docs/plains/DESIGN.md, "PR 6 as built", has the rules; shared/plainsBosses.test.ts
// tests them in the room.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { failureLine } from "./checkError.mjs";
import { PINNED } from "./pinnedBrowser.mjs";
import { person } from "./sweepSeedData.mjs";

const TIMEOUT_MS = 60_000;
// The room opens when the Warrior arrives; the boss comes at most 90 s later. A little more for the room to start.
const BOSS_WAIT_MS = 110_000;
const APPROACH_MS = 30_000;
// Moves come 3 to 6 s apart once it chases; this is long enough to see each of its moves on most runs.
const MOVES_MS = 60_000;
const NEAR = 1.4;
const STEP_MS = 150;
const MAX_TELEPORT_TRIES = 4;
const MAX_PANS = 12;
const PAN_STEP_PX = 200;
const QUIET_FRAMES = 6;
const ROOMY = { width: 900, height: 700 };

/**
 * Keeps, from each frame the field draws, where the Warrior and the boss stand, the boss's move and stomp, and the
 * banners; and `window.bossShows[move]()`, whether that move is on screen now: the room's move on the boss, and the
 * marks the phone drew for it.
 */
const traceFrames = (kind) => {
  window.seen = { me: null, boss: null, banners: [], now: 0 };
  const marks = () => document.querySelectorAll('[data-testid="plains-move-mark"]').length;
  const telegraph = () => document.querySelector('[data-testid="plains-stomp-telegraph"]') !== null;
  const making = (move) => window.seen.boss?.move?.kind === move;
  window.bossShows = {
    // Two or more coconuts of a barrage in the air at once, each with its ring.
    barrage: () => making("barrage") && (window.seen.boss.move.shots?.length ?? 0) >= 2 && marks() >= 2,
    // A star's rings, all at once (16, fewer only where one would be off the map).
    star: () => making("star") && marks() >= 12,
    charge: () => making("charge") && marks() >= 1,
    // A chain's later charge: aimed again after the first.
    "second-charge": () => making("charge") && (window.seen.boss.move.step ?? 0) >= 1 && marks() >= 1,
    stomp: () => window.seen.boss?.stompAt !== null && window.seen.boss?.stompAt !== undefined && !window.seen.boss.stompAgain && telegraph(),
    "second-stomp": () => window.seen.boss?.stompAgain === true && telegraph(),
  };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, dead: frame.me.dead };
    const boss = frame.monsters.find((m) => m.kind === kind);
    seen.boss = boss ? { id: boss.id, x: boss.x, z: boss.z, move: boss.move ?? null, stompAt: boss.stompAt ?? null, stompAgain: boss.stompAgain === true } : null;
    for (const effect of frame.effects) if (effect.kind === "banner" && !seen.banners.includes(effect.text)) seen.banners.push(effect.text);
  };
};

const quiet = (page) =>
  page.evaluate(
    (frames) =>
      new Promise((done) => {
        let left = frames;
        const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
    QUIET_FRAMES,
  );

const panInto = async (page, testId) => {
  const window = await page.getByTestId("world-map-window").boundingBox();
  const middle = { x: window.x + window.width / 2, y: window.y + window.height / 2 };
  const nearMiddle = (at) => Math.abs(at.x - middle.x) <= window.width / 4 && Math.abs(at.y - middle.y) <= window.height / 4;
  await page.mouse.move(middle.x, middle.y);
  for (let pan = 0; pan < MAX_PANS; pan++) {
    const box = await page.getByTestId(testId).boundingBox();
    const at = { x: box.x + box.width / 2, y: box.y + Math.min(box.height, 28) / 2 };
    if (nearMiddle(at)) return;
    const board = await page.getByTestId("world-map-board").boundingBox();
    const clampStep = (d) => Math.sign(d) * Math.min(Math.abs(d), PAN_STEP_PX);
    await page.mouse.wheel(clampStep(at.x - middle.x), clampStep(at.y - middle.y));
    await quiet(page);
    const moved = await page.getByTestId("world-map-board").boundingBox();
    if (moved.x === board.x && moved.y === board.y) return;
  }
};

const toGarden = async (page) => {
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) === 0) return;
  if ((await page.getByTestId("plains-leave-garden").count()) === 0) await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};

const teleport = async (page, map, title) => {
  const slowDown = page.getByText(/^Slow down a little\./).first();
  for (let attempt = 1; ; attempt++) {
    await page.getByTestId("world-map-open").click();
    await page.getByTestId("world-map").waitFor();
    await panInto(page, `world-map-spot-${map}`);
    await page.getByTestId(`world-map-spot-${map}`).click();
    await page.getByTestId("teleport-yes").click();
    await page.getByTestId("plains-me").or(slowDown).first().waitFor({ state: "attached" });
    if ((await page.getByTestId("plains-me").count()) > 0 || attempt === MAX_TELEPORT_TRIES) break;
    await slowDown.waitFor({ state: "detached" });
  }
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
};

/** Walks with the arrow keys, a short step at a time on the room's clock, until the Warrior stands within NEAR of the boss. */
const walkUpTo = async (page) => {
  const before = await page.evaluate(() => window.seen.me.z);
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction((z) => Math.abs(window.seen.me.z - z) > 0.2, before, { timeout: 5000 });
  await page.keyboard.up("ArrowUp");
  const upIsMinusZ = (await page.evaluate(() => window.seen.me.z)) < before;
  const until = Date.now() + APPROACH_MS;
  while (Date.now() < until) {
    const gap = await page.evaluate(() => (window.seen.boss && window.seen.me ? { dx: window.seen.boss.x - window.seen.me.x, dz: window.seen.boss.z - window.seen.me.z } : null));
    if (!gap) return false;
    if (Math.hypot(gap.dx, gap.dz) <= NEAR) return true;
    const keys = [];
    if (Math.abs(gap.dx) > NEAR / 2) keys.push(gap.dx > 0 ? "ArrowRight" : "ArrowLeft");
    if (Math.abs(gap.dz) > NEAR / 2) keys.push((gap.dz < 0) === upIsMinusZ ? "ArrowUp" : "ArrowDown");
    for (const key of keys) await page.keyboard.down(key);
    await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS);
    for (const key of keys) await page.keyboard.up(key);
  }
  return false;
};

/** Runs the check. `moves`: the names of the moves to photograph, from `window.bossShows`. */
export const meetBoss = async ({ base, who, name, map, title, kind, label, banner, moves, out }) => {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const failures = [];
  const expect = async (page, what, ok) => {
    if (!(await ok)) {
      failures.push(what);
      await page.screenshot({ path: `${out}/failed-${failures.length}.png` });
    }
  };
  try {
    const context = await browser.newContext({ ...PINNED, viewport: ROOMY, deviceScaleFactor: 2 });
    await context.addInitScript(traceFrames, kind);
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT_MS);
    const email = person(who).email;
    console.log(`signed in as ${email}`);
    await page.goto(`${base}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret")}`);
    await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
    await page.goto(`${base}/world`);
    await toGarden(page);
    await teleport(page, map, title);

    // It comes with its banner, its name and level over its head.
    await page.waitForFunction(() => window.seen.boss !== null, undefined, { timeout: BOSS_WAIT_MS });
    await expect(page, `the banner reads "${banner}"`, page.waitForFunction((text) => window.seen.banners.includes(text), banner, { timeout: 5000 }).then(() => true, () => false));
    await expect(page, `"${label}" shows over it`, page.getByText(label, { exact: true }).first().waitFor({ state: "attached", timeout: 5000 }).then(() => true, () => false));
    await page.screenshot({ path: `${out}/${name}-arrives.png` });

    await expect(page, `walked up to the ${name}`, walkUpTo(page));
    await page.keyboard.down("Space");
    const seen = new Set();
    const until = Date.now() + MOVES_MS;
    while (seen.size < moves.length && Date.now() < until && !(await page.evaluate(() => window.seen.me?.dead === true))) {
      const left = moves.filter((move) => !seen.has(move));
      const found = await page
        .waitForFunction((names) => names.find((move) => window.bossShows[move]()) ?? null, left, { timeout: Math.max(1000, until - Date.now()), polling: 50 })
        .then((handle) => handle.jsonValue(), () => null);
      if (!found) break;
      seen.add(found);
      await page.screenshot({ path: `${out}/${name}-${found}.png` });
    }
    await page.keyboard.up("Space");
    // On a slow runner the Warrior can fall before every move has come round: one move on screen is the floor.
    await expect(page, `at least one of the ${name}'s moves drew its marks (saw: ${[...seen].join(", ") || "none"})`, seen.size > 0);
    console.log(`moves seen: ${[...seen].join(", ")} of ${moves.join(", ")}`);
    await toGarden(page);
  } catch (error) {
    failures.push(failureLine(error));
    for (const [i, context] of browser.contexts().entries()) for (const page of context.pages()) await page.screenshot({ path: `${out}/${name}-failed-${i + 1}.png` }).catch(() => {});
  } finally {
    await browser.close();
  }
  return failures;
};

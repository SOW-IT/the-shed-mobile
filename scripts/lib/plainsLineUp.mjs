// Lines a Warrior up on a monster straight east or west of it, for the checks that fire a skill along a row
// (plains-awakening, plains-charge, plains-warrior-upgrades): one copy, where three had drifted apart. The page keeps
// the frame trace in `window.seen` (`me`, `monsters`, `now`), as those checks' trace does.
import { drinkIfHurt } from "./plainsFighter.mjs";
import { plainsGround, upIsMinusZ } from "./plainsWalkToGate.mjs";

/** How long each step holds its keys, on the room's clock. */
const STEP_MS = 150;
/** How many steps before giving up. */
const MAX_TRIES = 120;
/** Facing within this of east or west (radians) counts as facing it. */
const FACING = 0.2;
const TURN_MS = 3000;
/** Nearer than this on an axis, a walk round needs no key on it. */
const NEAR = 0.3;

const stepWith = async (page, keys) => {
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS);
  for (const key of keys) await page.keyboard.up(key);
};

const turnFrom = (heading, want) => Math.abs(Math.atan2(Math.sin(heading - want), Math.cos(heading - want)));

/**
 * Which monster to line up on from `me`: the nearest of `near` with no wall between (the room's `clearWay`), or null.
 * One across The Ruins 2's crossed wall can't be lined up on or hit: taking the nearest whatever stood between
 * failed plains-charge, plains-warrior-upgrades and plains-awakening on #947's CI.
 */
export const targetOf = ({ PLAINS, clearWay }, map, me, near) => near.find((monster) => clearWay(PLAINS[map].layout, me, monster)) ?? null;

/**
 * Walks with the arrow keys on `map` until a monster past its first `spawnMs` is straight east or west of the Warrior,
 * within `side` across and between `ahead.min` and `ahead.max` along, and the Warrior faces it. With none in sight past
 * the walls, it walks round toward the nearest by the room's route finder. Returns which way ("ArrowRight" or
 * "ArrowLeft"), or null. With `drinkBelow`, the fighter drinks before a step that starts under that much HP (the trace
 * then keeps `hp` and `dead` in `me`): Awakening's and Arcane Beam's fighters were felled on the way (CI, 18 to 21 Dec 2026).
 */
export const lineUp = async (page, map, { side, ahead, spawnMs, drinkBelow = 0, still = false }) => {
  const ground = await plainsGround();
  const minusZ = await upIsMinusZ(page, () => window.seen.me.z);
  const upOrDown = (dz) => ((dz < 0) === minusZ ? "ArrowUp" : "ArrowDown");
  for (let tries = 0; tries < MAX_TRIES; tries++) {
    if (drinkBelow > 0) await drinkIfHurt(page, drinkBelow);
    const seen = await page.evaluate((spawnMs) => {
      const me = window.seen.me;
      const near = window.seen.monsters.filter((m) => window.seen.now - m.bornAt >= spawnMs).map((m) => ({ x: m.x, z: m.z, dx: m.x - me.x, dz: m.z - me.z })).sort((a, b) => Math.hypot(a.dx, a.dz) - Math.hypot(b.dx, b.dz));
      return { me: { x: me.x, z: me.z }, near, heading: me.heading, moves: window.seen.monsters.some((m) => m.inMove === true) };
    }, spawnMs);
    const m = targetOf(ground, map, seen.me, seen.near);
    if (!m) {
      const to = seen.near[0] ? ground.wayRound(ground.PLAINS[map].layout, seen.me, seen.near[0]) : null;
      const keys = to ? [...(Math.abs(to.x - seen.me.x) > NEAR ? [to.x > seen.me.x ? "ArrowRight" : "ArrowLeft"] : []), ...(Math.abs(to.z - seen.me.z) > NEAR ? [upOrDown(to.z - seen.me.z)] : [])] : [];
      await stepWith(page, keys.length > 0 ? keys : ["ArrowRight"]);
      continue;
    }
    const toward = m.dx > 0 ? "ArrowRight" : "ArrowLeft";
    const away = m.dx > 0 ? "ArrowLeft" : "ArrowRight";
    const along = Math.abs(m.dx);
    if (Math.abs(m.dz) > side) await stepWith(page, [upOrDown(m.dz)]);
    else if (along > ahead.max) await stepWith(page, [toward]);
    else if (along < ahead.min) await stepWith(page, [away]);
    else {
      // In place: east is heading π/2, west −π/2. Turn with a tap toward it if the Warrior faces elsewhere.
      const want = m.dx > 0 ? Math.PI / 2 : -Math.PI / 2;
      const faces = turnFrom(seen.heading, want) < FACING;
      if (faces && !(still && seen.moves)) return toward;
      if (faces) {
        await stepWith(page, []);
        continue;
      }
      await page.keyboard.down(toward);
      await page.waitForFunction(([want, facing]) => Math.abs(Math.atan2(Math.sin(window.seen.me.heading - want), Math.cos(window.seen.me.heading - want))) < facing, [want, FACING], { timeout: TURN_MS }).catch(() => {});
      await page.keyboard.up(toward);
    }
  }
  return null;
};

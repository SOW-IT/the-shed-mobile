// Lines a Warrior up on a monster straight east or west of it, for the checks that fire a skill along a row
// (plains-awakening, plains-charge, plains-warrior-upgrades): one copy, where three had drifted apart. The page keeps
// the frame trace in `window.seen` (`me`, `monsters`, `now`), as those checks' trace does.
import { upIsMinusZ } from "./plainsBossCheck.mjs";
import { drinkIfHurt, failIfDown } from "./plainsFighter.mjs";
import { plainsGround } from "./plainsWalkToGate.mjs";

/** How long each step holds its keys, on the room's clock. */
const STEP_MS = 150;
/** How many steps before giving up. */
const MAX_TRIES = 120;
/** Facing within this of east or west (radians) counts as facing it. */
const FACING = 0.2;
const TURN_MS = 3000;
/** Nearer than this on an axis, a walk round needs no key on it. */
const CLOSE = 0.17;
const TURN_ROOM = 0.35;
const STALLED = 0.05;

const stepWith = async (page, keys) => {
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS);
  for (const key of keys) await page.keyboard.up(key);
};

const turnFrom = (heading, want) => Math.abs(Math.atan2(Math.sin(heading - want), Math.cos(heading - want)));

/**
 * Which monster to line up on from `me`: the nearest of `near` with no wall between (the room's `clearWay`), or null.
 * One across The Ruins 2's crossed wall can't be lined up on or hit: taking the nearest whatever stood between
 * failed plains-charge, plains-warrior-upgrades and plains-awakening on #947's CI. With `room`, one that can be pushed
 * that far too: a mummy at The Ruins 3's west edge had 0.1 to go, and failed plains-arcane-beam on #1050's CI.
 */
export const targetOf = ({ PLAINS, clearWay }, map, me, near, room = 0) =>
  near.find((monster) => clearWay(PLAINS[map].layout, me, monster) && (room === 0 || roomBehind({ PLAINS, clearWay }, map, me, monster, room))) ?? null;

/** Whether `monster` could be pushed `room` further east or west of `me` before the map's edge or a wall. */
const roomBehind = ({ PLAINS, clearWay }, map, me, monster, room) => {
  const { layout } = PLAINS[map];
  const to = { x: monster.x + (monster.x > me.x ? room : -room), z: monster.z };
  return to.x >= layout.edges.minX && to.x <= layout.edges.maxX && clearWay(layout, monster, to);
};

const headingTo = (m) => (m.dx > 0 ? Math.PI / 2 : -Math.PI / 2);
const facesIt = (heading, m) => turnFrom(heading, headingTo(m)) < FACING;

const staysInLine = (before, seen, monster, { side, leadMs }) => {
  const was = before?.near.find((m) => m.id === monster.id);
  if (!was || seen.now <= before.now) return false;
  const pace = (monster.z - was.z) / (seen.now - before.now);
  return Math.abs(monster.dz + pace * leadMs) <= side;
};

const placesBeside = (ground, map, me, near, along, room) => {
  const { layout } = ground.PLAINS[map];
  const { minX, maxX, minZ, maxZ } = layout.edges;
  return near
    .flatMap((m) => [-along, along].map((by) => ({ id: m.id, x: m.x + by, z: Math.min(maxZ, Math.max(minZ, m.z)), monster: m })))
    .filter((spot) => spot.x >= minX && spot.x <= maxX && !ground.isBlocked(layout, spot) && ground.clearWay(layout, spot, spot.monster) && (room === 0 || roomBehind(ground, map, spot, spot.monster, room)))
    .sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
};

/**
 * Walks with the arrow keys on `map` until a monster past its first `spawnMs` is straight east or west of the Warrior,
 * within `side` across and between `ahead.min` and `ahead.max` along, and the Warrior faces it. With none in sight past
 * the walls, it walks round toward the nearest by the room's route finder. Returns which way ("ArrowRight" or
 * "ArrowLeft"), or null. With `drinkBelow`, the fighter drinks before a step that starts under that much HP (the trace
 * then keeps `hp` and `dead` in `me`): Awakening's and Arcane Beam's fighters were felled on the way (CI, 18 to 21 Dec 2026).
 * With `room`, only a monster with that much ground behind it will do; with none of those in sight, it walks toward
 * one past the walls, or else the map's start, and the monsters after it follow it off the edge.
 */
export const lineUp = async (page, map, { side, ahead, spawnMs, drinkBelow = 0, still = false, room = 0, leadMs = 0 }) => {
  const ground = await plainsGround();
  if (drinkBelow > 0) await drinkIfHurt(page, drinkBelow);
  const minusZ = await upIsMinusZ(page);
  const upOrDown = (dz) => ((dz < 0) === minusZ ? "ArrowUp" : "ArrowDown");
  const keysTo = (me, to, close) => [...(Math.abs(to.x - me.x) > close ? [to.x > me.x ? "ArrowRight" : "ArrowLeft"] : []), ...(Math.abs(to.z - me.z) > close ? [upOrDown(to.z - me.z)] : [])];
  const turnRoom = Math.min(TURN_ROOM, (ahead.max - ahead.min) / 2);
  let aim = null;
  let last = null;
  let beforeLast = null;
  let before = null;
  for (let tries = 0; tries < MAX_TRIES; tries++) {
    await failIfDown(page);
    if (drinkBelow > 0) await drinkIfHurt(page, drinkBelow);
    const seen = await page.evaluate((spawnMs) => {
      const me = window.seen.me;
      const near = window.seen.monsters.filter((m) => window.seen.now - m.bornAt >= spawnMs).map((m) => ({ id: m.id, x: m.x, z: m.z, dx: m.x - me.x, dz: m.z - me.z })).sort((a, b) => Math.hypot(a.dx, a.dz) - Math.hypot(b.dx, b.dz));
      return { me: { x: me.x, z: me.z }, near, now: window.seen.now, heading: me.heading, moves: window.seen.monsters.some((m) => m.inMove === true) };
    }, spawnMs);
    const prior = before;
    before = seen;
    const inLine = seen.near.filter((m) => Math.abs(m.dz) <= side && Math.abs(m.dx) >= ahead.min + (facesIt(seen.heading, m) ? 0 : turnRoom) && Math.abs(m.dx) <= ahead.max);
    const m = targetOf(ground, map, seen.me, inLine, room);
    if (!m) {
      const places = placesBeside(ground, map, seen.me, seen.near, ahead.max - turnRoom / 2, room);
      const place = places.find((spot) => spot.id === aim) ?? places[0];
      aim = place?.id ?? null;
      const goal = place ?? ground.PLAINS[map].start;
      const backAt = (spot) => spot !== null && Math.hypot(seen.me.x - spot.x, seen.me.z - spot.z) < STALLED;
      const stalled = backAt(last);
      const swinging = !stalled && backAt(beforeLast);
      beforeLast = last;
      last = seen.me;
      const stop = ground.wayRound(ground.PLAINS[map].layout, seen.me, goal);
      const keys = keysTo(seen.me, stop, stalled ? 0.02 : CLOSE);
      await stepWith(page, swinging ? keysTo(seen.me, goal, CLOSE).slice(0, 1) : keys);
      continue;
    }
    const toward = m.dx > 0 ? "ArrowRight" : "ArrowLeft";
    // In place: east is heading π/2, west −π/2. Turn with a tap toward it if the Warrior faces elsewhere.
    const want = headingTo(m);
    const faces = facesIt(seen.heading, m);
    const stays = leadMs === 0 || staysInLine(prior, seen, m, { side, leadMs });
    if (faces && stays && !(still && seen.moves)) return toward;
    if (faces) {
      await stepWith(page, []);
      continue;
    }
    await page.keyboard.down(toward);
    await page.waitForFunction(([want, facing]) => Math.abs(Math.atan2(Math.sin(window.seen.me.heading - want), Math.cos(window.seen.me.heading - want))) < facing, [want, FACING], { timeout: TURN_MS }).catch(() => {});
    await page.keyboard.up(toward);
  }
  return null;
};

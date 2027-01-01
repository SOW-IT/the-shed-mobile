import { keysToward, plainsGround } from "./plainsWalkToGate.mjs";

export const EAST = Math.PI / 2;
export const ALL_ROUND = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
const ONE_BUMP = 1;
const FULL = 0.05;
const GRID = 0.5;
const ARRIVED = 0.45;
const STEP_MS = 120;
const TAP_MS = 60;

export const runEnd = ({ pushEnd }, map, from, heading, units) => pushEnd(from, { x: Math.sin(heading), z: Math.cos(heading), left: units, speed: 1, wait: 0 }, map);
const ranFrom = (rules, map, from, heading, units) => {
  const end = runEnd(rules, map, from, heading, units);
  return Math.hypot(end.x - from.x, end.z - from.z);
};

export const hasRoom = (rules, map, at, units, headings) =>
  [at, ...ALL_ROUND.filter((_, i) => i % 2 === 0).map((way) => runEnd(rules, map, at, way, ONE_BUMP))].every((from) => headings.every((heading) => ranFrom(rules, map, from, heading, units) > units - FULL));

export const nearestRoom = (rules, map, at, units, headings) => {
  const { edges, blocks } = rules.PLAINS[map].layout;
  const spots = [];
  for (let x = edges.minX + 1; x <= edges.maxX - 1; x += GRID) for (let z = edges.minZ + 1; z <= edges.maxZ - 1; z += GRID) if (!rules.isBlocked({ edges, blocks }, { x, z })) spots.push({ x, z, far: Math.hypot(x - at.x, z - at.z) });
  const spot = spots.sort((a, b) => a.far - b.far).find((one) => hasRoom(rules, map, one, units, headings));
  return spot ? { x: spot.x, z: spot.z } : null;
};

const passes = async (page, ms) => page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + ms);
const press = async (page, keys, ms) => {
  for (const key of keys) await page.keyboard.down(key);
  await passes(page, ms);
  for (const key of keys) await page.keyboard.up(key);
};
const standing = (page) => page.evaluate(() => ({ x: window.seen.me.x, z: window.seen.me.z }));

export const standWithRoom = async (page, map, units, { headings = ALL_ROUND, face = null, ms = 30_000 } = {}) => {
  const rules = await plainsGround();
  const until = Date.now() + ms;
  let to = null;
  while (Date.now() < until) {
    const me = await standing(page);
    if (hasRoom(rules, map, me, units, headings)) {
      if (!face) return true;
      await press(page, [face], TAP_MS);
      if (hasRoom(rules, map, await standing(page), units, headings)) return true;
    }
    if (!to || Math.hypot(to.x - me.x, to.z - me.z) < ARRIVED) to = nearestRoom(rules, map, me, units, headings);
    if (!to) return false;
    const stop = rules.wayRound(rules.PLAINS[map].layout, me, to);
    const keys = keysToward(me, stop);
    await press(page, keys.length > 0 ? keys : [Math.abs(stop.x - me.x) > Math.abs(stop.z - me.z) ? (stop.x > me.x ? "ArrowRight" : "ArrowLeft") : stop.z > me.z ? "ArrowDown" : "ArrowUp"], STEP_MS);
  }
  return false;
};

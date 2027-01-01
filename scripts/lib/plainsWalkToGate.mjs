// Walks a fighter to one of its map's gates with the arrow keys, round the map's walls and thickets by the room's own
// route finder (`wayRound` in shared/plainsGround.ts): docs/plains/plans/map-layouts.md, "Checks that hard-code
// today's spots", the shared `walkToGate` helper. Holding keys in a fixed direction, or steering at the gate's minimap
// dot, stops against the first wall in the way: The Ruins 2's crossed wall stood between its start and its Outpost
// gate, and plains-outpost timed out there on #947's CI.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

/** Nearer than this to the next turn on either axis, that axis needs no key. */
const NEAR = 0.3;
/** Standing on a gate this long with no timer, the walk steps off and back on. */
const ON_GATE_WAIT_MS = 1000;
/** The key that drinks a potion. */
export const POTION_KEY = "1";
/** Off the map, how long the place beyond has to show: a fade lies between them, long on a busy runner. */
const ARRIVE_MS = 30_000;

let loaded = null;
/** The maps, the route finder and its line-of-way test, from the same TypeScript the room and the phone run. */
export const plainsGround = async () => {
  if (!loaded) {
    const { runnerImport } = await import("vite");
    const load = async (file) => (await runnerImport(join(ROOT, file), { configFile: false, logLevel: "silent" })).module;
    const [{ PLAINS, pushEnd, STREAM_WIDE, streamMiddle }, { clearWay, isBlocked, wayRound }] = await Promise.all([load("shared/plains.ts"), load("shared/plainsGround.ts")]);
    loaded = { PLAINS, clearWay, isBlocked, pushEnd, STREAM_WIDE, streamMiddle, wayRound };
  }
  return loaded;
};

/**
 * The arrow keys that walk from `me` toward `to`. The fence is the map's top edge (shared/plainsLayout.ts), so up
 * is toward smaller z, as on every map's camera.
 */
export const keysToward = (me, to) => {
  const keys = [];
  if (to.x - me.x > NEAR) keys.push("ArrowRight");
  if (me.x - to.x > NEAR) keys.push("ArrowLeft");
  if (to.z - me.z > NEAR) keys.push("ArrowDown");
  if (me.z - to.z > NEAR) keys.push("ArrowUp");
  return keys;
};

/** Where to walk next from `me` on `map` to reach its gate to `to`: the gate itself, or the next turn round a block. */
export const nextStop = ({ PLAINS, wayRound }, map, to, me) => {
  const gate = PLAINS[map].portals.find((portal) => portal.to === to);
  if (!gate) throw new Error(`${map} has no gate to ${to}`);
  return wayRound(PLAINS[map].layout, me, gate);
};

/**
 * An init script for the page: keeps where the fighter stands from the dev build's frame trace in `window.walkMe`,
 * and where each living monster stands in `window.walkMonsters`, and hands each frame on to whatever trace the check set before it.
 */
export const traceWalker = () => {
  const before = window.plainsTrace;
  window.walkMe = null;
  window.walkMonsters = [];
  window.plainsTrace = (frame, ground) => {
    window.walkMe = frame.me ? { x: frame.me.x, z: frame.me.z, hp: frame.me.hp } : null;
    window.walkMonsters = (frame.monsters ?? []).filter((m) => m.hp > 0).map((m) => ({ x: m.x, z: m.z }));
    before?.(frame, ground);
  };
};

/**
 * Walks to `map`'s gate to `to` until `arrived` (a test id) shows. Each step holds the keys toward the next stop for
 * `stepMs`; false if `steps` go by without arriving, or the fighter falls or leaves the map, saying which in the log.
 * With `drinkBelow`, the fighter drinks before a step that starts under that much HP: a map's own monsters can fell one
 * who never does (plains-terraces, #1141's CI). The page needs `traceWalker` as an init script.
 */
export const walkToGate = async (page, map, to, arrived, { steps = 400, stepMs = 150, arriveMs = ARRIVE_MS, drinkBelow = 0 } = {}) => {
  const ground = await plainsGround();
  const held = new Set();
  const hold = async (want) => {
    for (const key of [...held]) if (!want.includes(key)) {
      await page.keyboard.up(key);
      held.delete(key);
    }
    for (const key of want) if (!held.has(key)) {
      await page.keyboard.down(key);
      held.add(key);
    }
  };
  let last = "never placed on the map";
  try {
    for (let step = 0; step < steps; step++) {
      if ((await page.getByTestId(arrived).count()) > 0) return true;
      if ((await page.getByTestId("plains-defeated").count()) > 0) {
        console.log(`walkToGate: felled in ${map} on the way to its gate to ${to}, last at ${last}`);
        return false;
      }
      if ((await page.getByTestId("plains-me").count()) === 0) {
        // Through the gate, the map goes before the next place is there (plains-cellar, #1093's CI).
        await hold([]);
        if (await page.getByTestId(arrived).waitFor({ timeout: arriveMs }).then(() => true, () => false)) return true;
        console.log(`walkToGate: off ${map} on the way to its gate to ${to}, last at ${last}`);
        return false;
      }
      const me = await page.evaluate(() => window.walkMe);
      if (!me) {
        await page.waitForTimeout(stepMs);
        continue;
      }
      last = `${me.x.toFixed(1)}, ${me.z.toFixed(1)}`;
      if (me.hp < drinkBelow) await page.keyboard.press(POTION_KEY);
      const stop = nextStop(ground, map, to, me);
      const keys = keysToward(me, stop);
      if (keys.length === 0) {
        // On the gate with no timer: the room starts a gate's wait only for a fighter that walked onto it, not one a
        // monster's push left there (standOnPortal in shared/plains.ts; #952 found it in plains-beach). Wait a moment
        // for the timer, then step off away from the gate and walk back on.
        await hold([]);
        await page.getByTestId(arrived).waitFor({ timeout: ON_GATE_WAIT_MS }).catch(() => {});
        if ((await page.getByTestId(arrived).count()) > 0) return true;
        // Gates stand by the edges: a step toward the map's middle takes you off the pad.
        const off = keysToward(me, { x: 0, z: 0 });
        await hold(off.length > 0 ? off : ["ArrowDown"]);
        await page.waitForTimeout(stepMs);
        continue;
      }
      await hold(keys);
      await page.waitForTimeout(stepMs);
    }
    if ((await page.getByTestId(arrived).count()) > 0) return true;
    console.log(`walkToGate: out of steps in ${map} on the way to its gate to ${to}, last at ${last}`);
    return false;
  } finally {
    await hold([]);
  }
};

const TAKEN_MS = 12_000;
const AT_THE_GATE = 3;
const FIGHT_MS = 12_000;
const SWING_MS = 700;

const nearestBeside = (page) =>
  page.evaluate((within) => {
    const me = window.walkMe;
    const off = (m) => Math.hypot(m.x - me.x, m.z - me.z);
    const near = me ? (window.walkMonsters ?? []).filter((m) => off(m) <= within).sort((a, b) => off(a) - off(b))[0] : null;
    return near ? { me, monster: near } : null;
  }, AT_THE_GATE);

const beatMonstersBeside = async (page, drinkBelow, done) => {
  for (let spent = 0; spent < FIGHT_MS; spent += SWING_MS) {
    const beside = await nearestBeside(page);
    if (!beside || (await done()) || (await page.getByTestId("plains-defeated").count()) > 0) return;
    const { me, monster } = beside;
    if (me.hp < drinkBelow) await page.keyboard.press(POTION_KEY);
    const across = Math.abs(monster.x - me.x) >= Math.abs(monster.z - me.z);
    await page.keyboard.press(across ? (monster.x > me.x ? "ArrowRight" : "ArrowLeft") : monster.z > me.z ? "ArrowDown" : "ArrowUp", { delay: 60 });
    await page.keyboard.down("Space");
    await page.waitForTimeout(SWING_MS);
    await page.keyboard.up("Space");
  }
};

export const walkThroughGate = async (page, map, to, title, { tries = 5, drinkBelow = 0 } = {}) => {
  const there = page.getByTestId("plains-minimap").getByText(title, { exact: true });
  const arrived = async () => (await there.count()) > 0;
  for (let attempt = 1; attempt <= tries; attempt++) {
    if (await arrived()) return true;
    if (!(await walkToGate(page, map, to, "plains-portal-timer", { drinkBelow }))) continue;
    if (await there.waitFor({ timeout: TAKEN_MS }).then(() => true, () => false)) return true;
    if ((await page.getByTestId("plains-me").count()) === 0) return await there.waitFor({ timeout: ARRIVE_MS }).then(() => true, () => false);
    console.log(`walkThroughGate: ${map}'s gate to ${to} didn't open on try ${attempt}${(await nearestBeside(page)) ? "; beating the monster beside it first" : ""}`);
    await beatMonstersBeside(page, drinkBelow, arrived);
  }
  return await arrived();
};

/** The walk through every map of a row, each one's gate leading to the next, from the map at `first`: straight down from the top, else down to the bottom and then up. */
export const wayThroughAll = (maps, first) => {
  const down = maps.slice(0, first + 1).reverse();
  return first === maps.length - 1 ? down : [...down, ...maps.slice(1)];
};

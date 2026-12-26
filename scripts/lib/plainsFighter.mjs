// What a web check's fighter does to stay in a fight and to have something to look at: drink when hurt, and walk up to
// a monster when none is in view. Fighters felled while they lined up failed plains-awakening, plains-arcane-beam and
// plains-rogue-fourth, and maps with no monster by the gate failed plains-ruins and plains-mountains (CI, 18 to
// 21 Dec 2026).
import { keysToward, plainsGround, POTION_KEY } from "./plainsWalkToGate.mjs";

/** How long each step toward a monster holds its keys. */
const STEP_MS = 150;

/**
 * Drinks, as a player would, once the fighter has less than `below` HP. The page's trace keeps the fighter in
 * `window.seen.me` with their `hp` and `dead`; one seeded with no potions has nothing to drink.
 */
export const drinkIfHurt = async (page, below) => {
  const me = await page.evaluate(() => window.seen.me);
  if (me && !me.dead && me.hp < below) await page.keyboard.press(POTION_KEY);
};

export const failIfDown = async (page) => {
  if (await page.evaluate(() => window.seen.me?.dead ?? false)) throw new Error("the fighter was defeated, so the check stopped");
};

/** The arrow keys toward `to` on `map`, by the room's way round its walls. */
export const keysRound = async (map, me, to) => {
  const { PLAINS, wayRound } = await plainsGround();
  return keysToward(me, wayRound(PLAINS[map].layout, me, to));
};

/** The nearest of `monsters` to `me`, or null. */
export const nearestTo = (me, monsters) =>
  monsters.reduce((best, m) => (best === null || Math.hypot(m.x - me.x, m.z - me.z) < Math.hypot(best.x - me.x, best.z - me.z) ? m : best), null);

/**
 * Walks toward the nearest monster on `map`, by the room's way round its walls, until one is drawn. False if `waitMs`
 * goes by first. The page needs `traceWalker` (plainsWalkToGate.mjs) as an init script.
 */
export const monsterInView = async (page, map, { waitMs = 60_000 } = {}) => {
  await plainsGround();
  const drawn = page.getByTestId("plains-monster").or(page.getByTestId("plains-monster-locked")).first();
  const until = Date.now() + waitMs;
  while (Date.now() < until) {
    const { me, monsters } = await page.evaluate(() => ({ me: window.walkMe, monsters: window.walkMonsters ?? [] }));
    const near = me ? nearestTo(me, monsters) : null;
    const keys = near ? await keysRound(map, me, near) : [];
    if ((await drawn.count()) > 0) return true;
    for (const key of keys) await page.keyboard.down(key);
    // One coming into view ends the step early, and counts even when time is up by then.
    const came = await drawn.waitFor({ state: "attached", timeout: STEP_MS }).then(() => true, () => false);
    for (const key of keys) await page.keyboard.up(key);
    if (came) return true;
  }
  return false;
};

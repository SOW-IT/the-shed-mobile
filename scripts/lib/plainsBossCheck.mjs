// Meets one of The Plains' bosses for a verify check (plains-giant-monkey, plains-giant-bull, plains-golem-king, plains-great-yeti,
// plains-crystal-spider): a seeded
// Warrior teleports to the boss's map, waits for it to come with its banner (1 to 1.5 minutes after the room opens,
// shared/plains.ts BOSS_FIRST_MAX_MS), walks up to it, holds the attack so it chases, and photographs each of its moves
// the first time each is on screen. docs/plains/DESIGN.md, "PR 6 as built", has the rules; shared/plainsBosses.test.ts
// tests them in the room.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { failureLine } from "./checkError.mjs";
import { drinkIfHurt, failIfDown } from "./plainsFighter.mjs";
import { plainsGround } from "./plainsWalkToGate.mjs";
import { PINNED } from "./pinnedBrowser.mjs";
import { person } from "./sweepSeedData.mjs";

const TIMEOUT_MS = 60_000;
// The boss comes at most 90 s after the room opens, or after a kill (BOSS_FIRST_MAX_MS, BOSS_RESPAWN_MAX_MS): a run
// after one whose Warrior killed it can wait that long again. A little more for the room to start.
const BOSS_WAIT_MS = 120_000;
// A walk across the map takes up to about 90 steps of STEP_MS plus a page read each, and a slower CI runner, a
// boss that wanders off and a tree to go round take longer still: 30 s ran out (CI and here, 9 Dec).
const APPROACH_MS = 45_000;
// Moves come 3 to 6 s apart once it chases. The rounds (a later one after a defeat) run until this long after the
// check began: every wait in them (the boss's coming, the way back after a defeat, the walk) stops there, and a new
// round starts only with ROUND_MIN_MS left. Leaving the map after (up to about a minute) still fits verify's 300 s.
const RUN_MS = 210_000;
const ROUND_MIN_MS = 30_000;
const ROUNDS = 3;
const NEAR = 1.4;
// Nearer than this to a turn on an axis, the walk round to it needs no key on that axis; at the turn itself, any.
const TURN_CLOSE = 0.17;
const TURN_EXACT = 0.02;
// The Warrior keeps GATE_CLEAR from every gate of the map (the page says where they are, `window.seen.ground`), so
// neither its walk nor a charge's knock carries it off the map (CODING_STANDARDS.md): a pad is 0.8 across and takes
// you only after 1.5 s on it (PORTAL_REACH, PORTAL_STAND_MS), and a step away follows any knock. 3.5 kept the walk
// from a boss that stood by a gate, until its time ran out (9 Dec).
const GATE_CLEAR = 2.2;
const WATCH_SLICE_MS = 1000;
const STEP_MS = 150;
const LEAVE_TRIES = 6;
const LEAVE_TRY_MS = 5_000;
// Less than this in a step is stuck on a tree (a step at walking speed covers about 0.3).
const STUCK_MOVE = 0.03;
const SIDESTEPS = 4;
const MAX_TELEPORT_TRIES = 4;
const MAX_PANS = 12;
const PAN_STEP_PX = 200;
const SPOT_MARGIN_PX = 28;
// Where the Warrior stands for moves made only from further off (the Golem King's barrage, 3 to 7 units): up close a
// boss with a stomp stomps once it can (shared/plains.ts, the stomp before pickMove), so those never come.
const FAR_BAND = { min: 4, max: 6.5 };
// A step away holds its keys until the boss is the band's middle off, judged on the page's own frames, for at most
// HOLD_STEP_MS before it picks its way again. A boss chases at about a unit a second (0.42 to 0.6 of walking pace), and
// a 150 ms step with the page reads round it gained no more than that: it came inside its stomp range (3 to 3.2) by the
// time each move fell due, so every move was a stomp. With the page's CPU slowed 4 times, as on a CI runner, the Great
// Yeti's 31 moves in 3 runs (17 Dec) all began 0.8 to 3.4 units off, 30 of them stomps.
const HOLD_AT = (FAR_BAND.min + FAR_BAND.max) / 2;
const HOLD_STEP_MS = 600;
// A held step that moves the Warrior less than STUCK_MOVE in a STEP_MS is against a tree (wayAway doesn't know them): it
// ends there, and the step away tries the next best way, at most HOLD_TRIES ways in all.
const HOLD_TRIES = 3;
// See traceFrames' `begun`.
const BEGUN_APART_MS = 300;
// What the watch gives back when the boss came inside FAR_BAND rather than a move showing.
const NEARER = "nearer";
// A boss gives up on whoever stays more than 8 units off for 5 s (shared/plains.ts, GIVE_UP_DISTANCE and GIVE_UP_MS),
// and the room doesn't tell phones whom it chases. Held off behind The Caverns 4's rock, the Warrior lost the Crystal
// Spider so and watched it for the rest of the run, no web and no lights out (#951's CI). So with no move begun for
// twice a boss's longest gap between moves (BOSS_MOVE_GAP_MS, 6 s), the Warrior walks back up and hits it again.
const QUIET_MS = 12_000;
// The Warrior drinks below this. While it waits a minute or more for the boss, the map's own monsters hit it again and
// again: a Lv. 50 one could meet the Great Yeti half beaten and fall before a far move came (#920's CI).
const DRINK_BELOW_HP = 400;
// How near both of one corner's edges counts as backed into it. Stepping
// away from the boss, or from the gate by that corner, only pushes into the fence there, and a boss that close makes no
// far move: so the Warrior walks out along the fence until it is OUT_OF_CORNER from the side it was backed against.
const CORNER = 0.5;
const OUT_OF_CORNER = 5.4;
const OUT_OF_CORNER_STEPS = 14;
const QUIET_FRAMES = 6;
// The ground each boss keeps to (shared/plains.ts, PLAINS[map].boss.keep; plainsBossCheck.test.mjs keeps the two
// equal). Its moves come only at someone on it: off it, the breath and the avalanche never start and the boss gives
// up after GIVE_UP_MS. Backing straight off the boss walked the Warrior to that ground's edge or a fence and held it
// there, inside stomp range, where it saw stomps and no far move for the whole run (8 of the great-yeti's, 3 of the
// golem-king's and 7 of the crystal-spider's CI failures, 13 to 16 Dec).
export const BOSS_KEEPS = {
  ruins3: { minX: 3, maxX: 16.25, minZ: -3, maxZ: 6.5 },
  mountains3: { minX: -3.5, maxX: 9, minZ: -8, maxZ: 10 },
  caverns4: { minX: -14, maxX: 0, minZ: -3.75, maxZ: 8.5 },
};
// How far inside its ground (and the fence) a step away must land: a step at walking speed covers about 0.3, and a
// knock up to 1.8.
const KEEP_MARGIN = 0.8;
const STEP_LOOK = 0.5;
// The eight ways the arrow keys walk, as (dx, dz) on the ground.
const KEY_WAYS = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].filter((dz) => dx !== 0 || dz !== 0).map((dz) => ({ dx: dx / Math.hypot(dx, dz), dz: dz / Math.hypot(dx, dz) })));

/**
 * Out of a corner of `box` (where wayAway finds no way further off): the way along an edge, one of the four the arrow
 * keys walk straight, with the most room ahead before the box ends, clear of `gates`; null when none has a step of
 * room. The Warrior keeps to it for a few steps (OUT_OF_CORNER_STEPS): one step at a time, the way back into the corner
 * gains room again and it would only rock there (Fable on #988).
 */
export const wayOutOfCorner = (me, box, gates) => {
  const ahead = (way) => (way.dx > 0 ? box.maxX - me.x : way.dx < 0 ? me.x - box.minX : way.dz > 0 ? box.maxZ - me.z : me.z - box.minZ);
  const ways = [
    { dx: 1, dz: 0 },
    { dx: -1, dz: 0 },
    { dx: 0, dz: 1 },
    { dx: 0, dz: -1 },
  ].filter((way) => ahead(way) >= STEP_LOOK && !gates.some((gate) => Math.hypot(me.x + way.dx * STEP_LOOK - gate.x, me.z + way.dz * STEP_LOOK - gate.z) < GATE_CLEAR));
  return ways.length === 0 ? null : ways.reduce((a, b) => (ahead(b) > ahead(a) ? b : a));
};

/** The box a fighter holds off in: the boss's ground, inside the map's fence, KEEP_MARGIN in from both. */
export const holdBox = (edges, keep) => {
  const box = keep ?? edges;
  return {
    minX: Math.max(edges.minX, box.minX) + KEEP_MARGIN,
    maxX: Math.min(edges.maxX, box.maxX) - KEEP_MARGIN,
    minZ: Math.max(edges.minZ, box.minZ) + KEEP_MARGIN,
    maxZ: Math.min(edges.maxZ, box.maxZ) - KEEP_MARGIN,
  };
};

/**
 * Which way (one of the arrow keys' eight) steps the Warrior at `me` furthest from the boss at `boss` while it stays in
 * `box` and clear of `gates`; null when every way leaves the box, nears a gate or brings it no further off. Off the box
 * already, the way that brings it back in nearest to straight away. `except`: ways a tree just stopped, left out.
 */
export const wayAway = (me, boss, box, gates, except = []) => {
  const inBox = (p) => p.x >= box.minX && p.x <= box.maxX && p.z >= box.minZ && p.z <= box.maxZ;
  const outBy = (p) => Math.max(0, box.minX - p.x, p.x - box.maxX, box.minZ - p.z, p.z - box.maxZ);
  const now = Math.hypot(me.x - boss.x, me.z - boss.z);
  let best = null;
  for (const way of KEY_WAYS) {
    if (except.some((other) => other.dx === way.dx && other.dz === way.dz)) continue;
    const next = { x: me.x + way.dx * STEP_LOOK, z: me.z + way.dz * STEP_LOOK };
    if (gates.some((gate) => Math.hypot(next.x - gate.x, next.z - gate.z) < GATE_CLEAR)) continue;
    const off = Math.hypot(next.x - boss.x, next.z - boss.z);
    // Outside the box, only a way that brings it nearer in counts; then the most room from the boss.
    const score = inBox(me) ? (inBox(next) && off > now ? off : null) : outBy(next) < outBy(me) ? off - 10 * outBy(next) : null;
    if (score !== null && (best === null || score > best.score)) best = { ...way, score };
  }
  return best && { dx: best.dx, dz: best.dz };
};
const ROOMY = { width: 900, height: 700 };

/**
 * Keeps, from each frame the field draws, where the Warrior and the boss stand, the boss's move and stomp, and the
 * banners; and `window.bossShows[move]()`, whether that move is on screen now: the room's move on the boss, and the
 * marks the phone drew for it.
 */
const traceFrames = ({ kind, starMarks, beganApartMs }) => {
  // `begun`: each move the boss began, and how far off the Warrior stood then, for the round's log line.
  window.seen = { me: null, boss: null, banners: [], now: 0, ground: null, begun: [] };
  // The boss's own marks only: an eagle's dive ring in The Mountains 3 is a mark too (CodeRabbit on #880).
  const marks = () => (window.seen.boss ? document.querySelectorAll(`[data-testid="plains-move-mark-${window.seen.boss.id}"]`).length : 0);
  const telegraph = () => document.querySelector('[data-testid="plains-stomp-telegraph"]') !== null;
  const making = (move) => window.seen.boss?.move?.kind === move;
  window.bossShows = {
    // Two or more coconuts of a barrage in the air at once, each with its ring.
    barrage: () => making("barrage") && (window.seen.boss.move.shots?.length ?? 0) >= 2 && marks() >= 2,
    // A star's rings, all at once (the Giant Monkey's 16, the Golem King's 12; fewer only where one would be off the map).
    star: () => making("star") && marks() >= starMarks,
    charge: () => making("charge") && marks() >= 1,
    // The Great Yeti's ice breath: its cone on the ground.
    breath: () => making("breath") && marks() >= 1,
    leap: () => making("leap") && marks() >= 1,
    rocks: () => making("barrage") && marks() >= 1,
    // The Great Yeti's avalanche: a warning lane for each boulder (two or three, as many as fit on the map).
    avalanche: () => making("avalanche") && marks() >= 2,
    // A chain's later charge: aimed again after the first.
    "second-charge": () => making("charge") && (window.seen.boss.move.step ?? 0) >= 1 && marks() >= 1,
    // The Paper Dragon's: the S it will fly along, and its ring of fire.
    ribbon: () => making("ribbon") && marks() >= 1,
    coil: () => making("coil") && marks() >= 1,
    // The Crystal Spider's web: its ring where the web lands.
    web: () => making("throw") && marks() >= 1,
    // The Crystal Spider's lights out: its screech, before it goes up to the roof.
    "lights-out": () => making("screech"),
    // Its drop from the roof: the ring on the ground where it will land.
    drop: () => making("drop") && marks() >= 1,
    stomp: () => window.seen.boss?.stompAt !== null && window.seen.boss?.stompAt !== undefined && !window.seen.boss.stompAgain && telegraph(),
    "second-stomp": () => window.seen.boss?.stompAgain === true && telegraph(),
  };
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.ground = ground;
    seen.now = frame.now;
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead };
    const boss = frame.monsters.find((m) => m.kind === kind);
    // By when each began, not by a frame with none between: a move can follow another, and the second stomp the first,
    // with no such frame (Fable on #990). The phone's times for a move shift a little from frame to frame, so a start
    // counts as new only BEGUN_APART_MS or more from the last (every windup is longer).
    if (boss) {
      const off = Math.hypot(boss.x - frame.me.x, boss.z - frame.me.z).toFixed(1);
      const apart = (at, before) => before === null || before === undefined || Math.abs(at - before) >= beganApartMs;
      if ((boss.stompAt ?? null) !== null && apart(boss.stompAt, seen.boss?.stompAt)) seen.begun.push(`${boss.stompAgain ? "second-stomp" : "stomp"} ${off}`);
      if (boss.move && apart(boss.move.at, seen.boss?.move?.at)) seen.begun.push(`${boss.move.kind} ${off}`);
    }
    seen.boss = boss ? { id: boss.id, x: boss.x, z: boss.z, hp: boss.hp, move: boss.move ?? null, stompAt: boss.stompAt ?? null, stompAgain: boss.stompAgain === true } : null;
    for (const effect of frame.effects) if (effect.kind === "banner" && !seen.banners.includes(effect.text)) seen.banners.push(effect.text);
  };
};

export const quiet = (page) =>
  page.evaluate(
    (frames) =>
      new Promise((done) => {
        let left = frames;
        const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
    QUIET_FRAMES,
  );

/** Pans the World map until the spot `testId` sits near the middle of its window, so a click lands on it (the Ruins and past sit off-screen). */
export const panInto = async (page, testId) => {
  const window = await page.getByTestId("world-map-window").boundingBox();
  const middle = { x: window.x + window.width / 2, y: window.y + window.height / 2 };
  // Near the middle across, and inside the window up and down: the board can't pan up or down while it fits the
  // window's height, as on a phone held upright.
  const nearMiddle = (at) => Math.abs(at.x - middle.x) <= window.width / 4 && at.y >= window.y + SPOT_MARGIN_PX && at.y <= window.y + window.height - SPOT_MARGIN_PX;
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
    // The board is at its edge: the spot is as near the middle as it gets, and inside the window.
    // Within 2 px, not exactly still: a wheel step is whole pixels, so half a pixel off the middle it swings either side for good.
    if (Math.abs(moved.x - board.x) < 2 && Math.abs(moved.y - board.y) < 2) return;
  }
  throw new Error(`${testId} never came into the middle of the World map's window`);
};

/** Back to the Garden: by the Leave menu, or by the defeated card's button when a boss has beaten the Warrior. */
export const toGarden = async (page) => {
  const home = page.getByTestId("world-me");
  const back = page.getByTestId("plains-defeated").getByText("Back to the Garden", { exact: true });
  const leaveGarden = page.getByTestId("plains-leave-garden");
  const leave = page.getByTestId("plains-leave");
  await home.or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  // A monster can still beat the Warrior while it leaves (CI's slower runs spend longer by the boss). Its defeated
  // card then covers Leave, and a Leave dialog already open sits over the card. So each try clicks whichever shows,
  // the topmost first, with a short timeout so a covered button costs one try, then waits a moment for the Garden.
  // The Garden can come between two looks (a leave already on its way), and every Plains control goes with it, so the
  // wait takes the Garden too (CodeRabbit on #874).
  for (let attempt = 1; attempt <= LEAVE_TRIES && (await home.count()) === 0; attempt++) {
    await back.or(leaveGarden).or(leave).or(home).first().waitFor({ state: "attached" });
    if ((await home.count()) > 0) break;
    const button = (await leaveGarden.isVisible()) ? leaveGarden : (await back.isVisible()) ? back : leave;
    await button.click({ timeout: LEAVE_TRY_MS }).catch(() => {});
    await home.waitFor({ state: "attached", timeout: LEAVE_TRY_MS }).catch(() => {});
  }
  await home.waitFor({ state: "attached" });
};

export const teleport = async (page, map, title) => {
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

/** On the room's clock: longer than a knock slides a fighter (KNOCK_MS, shared/plains.ts, 200). */
const KNOCK_OVER_MS = 250;
/**
 * Which way ArrowUp walks on this camera: short steps up and down in turn, until two agree. Against the top fence there
 * is no step up, so the ones down tell. One step isn't enough: a monster's hit in the middle of it knocks the fighter
 * further than the step (KNOCKBACK, shared/plains.ts), and one had plains-metro-3 walk upside down for a whole run (1 of
 * 20, 25 Dec). Each step is KNOCK_OVER_MS after the last, so one knock spoils one step at most and the other two agree.
 */
export const upIsMinusZ = async (page) => {
  const said = { true: 0, false: 0 };
  let stuck = 0;
  for (let key = "ArrowUp"; stuck < 2; key = key === "ArrowUp" ? "ArrowDown" : "ArrowUp") {
    await failIfDown(page);
    const before = await page.evaluate(() => window.seen.me.z);
    await page.keyboard.down(key);
    const moved = await page.waitForFunction((z) => Math.abs(window.seen.me.z - z) > 0.2, before, { timeout: 5000 }).then(() => true, () => false);
    await page.keyboard.up(key);
    stuck = moved ? 0 : stuck + 1;
    if (!moved) continue;
    const up = (await page.evaluate(() => window.seen.me.z)) < before === (key === "ArrowUp");
    if (++said[up] === 2) return up;
    await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + KNOCK_OVER_MS);
  }
  await failIfDown(page);
  throw new Error("neither ArrowUp nor ArrowDown walks the fighter");
};

/** The keys that step the Warrior by (dx, dz), each axis only past `dead`. */
export const keysFor = (dx, dz, dead, minusZ) => {
  const keys = [];
  if (Math.abs(dx) > dead) keys.push(dx > 0 ? "ArrowRight" : "ArrowLeft");
  if (Math.abs(dz) > dead) keys.push((dz < 0) === minusZ ? "ArrowUp" : "ArrowDown");
  return keys;
};

const stepWith = async (page, keys) => {
  await drinkIfHurt(page, DRINK_BELOW_HP);
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS);
  for (const key of keys) await page.keyboard.up(key);
};

const groundOf = (page) => page.evaluate(() => window.seen.ground);

/** The gate the Warrior stands within GATE_CLEAR of, if any. */
const gateNear = (ground, me) => ground.gates.find((gate) => Math.hypot(me.x - gate.x, me.z - gate.z) < GATE_CLEAR);

/** If the Warrior is near a gate, a step straight away from it. Whether it stepped. */
const clearGate = async (page, minusZ) => {
  const me = await page.evaluate(() => window.seen.me);
  const gate = me && gateNear(await groundOf(page), me);
  if (!gate) return false;
  await stepWith(page, keysFor(me.x - gate.x, me.z - gate.z, 0, minusZ));
  return true;
};

const LOOK_AHEAD = 0.45;
/**
 * Which way the walk up steps from `me`, and the `dead` keysFor takes for it: at the boss, or the next turn round what
 * the map's layout has in the way, by the room's own route finder. Straight at it, the Great Tree's stump in The Forest
 * 3 held a Warrior 12 units from the Giant Monkey until its time ran out (CI, 19 Dec; #1184's ran out on its rim too).
 */
export const wayUpTo = ({ PLAINS, wayRound, clearWay }, map, me, boss) => {
  const { layout } = PLAINS[map];
  const stop = wayRound(layout, me, boss);
  const dx = stop.x - me.x;
  const dz = stop.z - me.z;
  const sideways = Math.abs(dx) > Math.abs(dz);
  const openAfter = (x, z) => clearWay(layout, { x: me.x + Math.sign(x) * LOOK_AHEAD, z: me.z + Math.sign(z) * LOOK_AHEAD }, stop);
  const straightOpen = sideways ? openAfter(dx, 0) : openAfter(0, dz);
  const straightOnly = straightOpen && !openAfter(dx, dz);
  const way = { dx: straightOnly && !sideways ? 0 : dx, dz: straightOnly && sideways ? 0 : dz };
  if (stop === boss) return { ...way, dead: straightOpen ? NEAR / 2 : TURN_CLOSE };
  return { ...way, dead: Math.max(Math.abs(dx), Math.abs(dz)) > TURN_CLOSE ? TURN_CLOSE : TURN_EXACT };
};

/**
 * Why the Warrior should walk up to the boss again, or null. A boss chases only whoever hit it: one that wandered `off`
 * before the first hit landed stayed away while the Warrior swung at nothing for the rest of the run (great-yeti and
 * giant-monkey, CI, 21 to 26 Dec). Once hit, see QUIET_MS.
 */
export const whyWalkBack = ({ provoked, attacking, off, quietMs }) => {
  if (!provoked) return attacking && off > NEAR ? `not hit yet and ${off.toFixed(1)} off` : null;
  return quietMs > QUIET_MS ? `no move for ${QUIET_MS / 1000} s` : null;
};

/** Walks with the arrow keys, a short step at a time on the room's clock, until the Warrior stands within NEAR of the boss, never toward a gate. */
const walkUpTo = async (page, map, minusZ, deadline) => {
  const rules = await plainsGround();
  const until = Math.min(Date.now() + APPROACH_MS, deadline);
  const ground = await groundOf(page);
  let side = 1;
  let last = null;
  while (Date.now() < until) {
    if (await clearGate(page, minusZ)) continue;
    const at = await page.evaluate(() => (window.seen.boss && window.seen.me ? { me: window.seen.me, boss: window.seen.boss } : null));
    if (!at) {
      console.log(`walk: stopped, no ${(await page.evaluate(() => window.seen.me)) ? "boss" : "Warrior"} on the field`);
      return false;
    }
    if (at.me.dead) {
      console.log("walk: stopped, the Warrior fell on the way");
      return false;
    }
    last = { me: at.me, boss: at.boss, distance: Math.hypot(at.boss.x - at.me.x, at.boss.z - at.me.z) };
    if (last.distance <= NEAR) return true;
    // A boss standing by a gate: wait for it to wander off rather than follow it there.
    if (gateNear(ground, at.boss)) {
      await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS);
      continue;
    }
    // Toward it, never toward a gate: straight across or along when the slant would graze one. Waiting there instead
    // left a Warrior just clear of The Mountains 3's left gate standing for the whole approach (#933).
    const { dx, dz, dead } = wayUpTo(rules, map, at.me, at.boss);
    const ways = [{ dx, dz }, { dx, dz: 0 }, { dx: 0, dz }].filter((way) => keysFor(way.dx, way.dz, dead, minusZ).length > 0);
    const way = ways.find((option) => !gateNear(ground, { x: at.me.x + Math.sign(option.dx) * 0.5, z: at.me.z + Math.sign(option.dz) * 0.5 }));
    if (!way) {
      await page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + STEP_MS);
      continue;
    }
    await stepWith(page, keysFor(way.dx, way.dz, dead, minusZ));
    // Head-on into a tree (The Ruins 3 has seven) the Warrior doesn't move: go round it, a few steps across the way
    // to the boss, the other side next time.
    const after = await page.evaluate(() => window.seen.me);
    if (after && Math.hypot(after.x - at.me.x, after.z - at.me.z) < STUCK_MOVE) {
      for (let step = 0; step < SIDESTEPS; step++) await stepWith(page, keysFor(-dz * side, dx * side, 0, minusZ));
      side = -side;
    }
  }
  const where = (spot) => `${spot.x.toFixed(1)}, ${spot.z.toFixed(1)}`;
  console.log(last ? `walk: out of time ${last.distance.toFixed(1)} off, Warrior at ${where(last.me)}${last.me.dead ? " (fallen)" : ""}, boss at ${where(last.boss)}` : "walk: out of time");
  return false;
};

const fromSide = (edges, me) => Math.min(me.x - edges.minX, edges.maxX - me.x);
const cornered = (edges, me) => fromSide(edges, me) < CORNER && (me.z - edges.minZ < CORNER || edges.maxZ - me.z < CORNER);

/**
 * Out of a corner the boss has the Warrior backed into, along the fence. Whether it was in one. `look` runs after each
 * step: the way out takes about 2 s, and a Great Yeti's breath comes and goes in 1 (CodeRabbit on #922).
 */
const leaveCorner = async (page, minusZ, look) => {
  const at = await page.evaluate(() => (window.seen.boss && window.seen.me ? { me: window.seen.me, boss: window.seen.boss } : null));
  const { edges } = await groundOf(page);
  if (!at || !cornered(edges, at.me) || Math.hypot(at.boss.x - at.me.x, at.boss.z - at.me.z) >= FAR_BAND.min) return false;
  for (let step = 0; step < OUT_OF_CORNER_STEPS; step++) {
    const me = await page.evaluate(() => window.seen.me);
    if (!me || me.dead || fromSide(edges, me) >= OUT_OF_CORNER) break;
    await stepWith(page, keysFor((edges.minX + edges.maxX) / 2 - me.x, 0, 0, minusZ));
    await look();
  }
  return true;
};

/**
 * Holds the keys that walk `way` until, on the page's frames: the boss is HOLD_AT off; the next STEP_LOOK would leave
 * `box` (or, for a Warrior that started off it, it is back on); it would come near a gate; one of the moves `left` shows
 * (to photograph it); it has gone less than STUCK_MOVE in a STEP_MS (a tree); or `maxMs` of the room's time has gone.
 * Why it stopped: "stuck" for a tree, else "done".
 */
const holdWay = async (page, minusZ, way, box, gates, left, maxMs) => {
  await drinkIfHurt(page, DRINK_BELOW_HP);
  const keys = keysFor(way.dx, way.dz, 0.3, minusZ);
  const from = await page.evaluate(() => window.seen.me && { x: window.seen.me.x, z: window.seen.me.z, now: window.seen.now });
  if (!from || keys.length === 0) return "done";
  const inBox = (p) => p.x >= box.minX && p.x <= box.maxX && p.z >= box.minZ && p.z <= box.maxZ;
  for (const key of keys) await page.keyboard.down(key);
  try {
    const why = await page.waitForFunction(
      ({ way, box, gates, left, holdAt, gateClear, look, endAt, onBox, stepMs, stuckMove, sample }) => {
        const { me, boss } = window.seen;
        if (!me || !boss || me.dead || window.seen.now >= endAt || Math.hypot(boss.x - me.x, boss.z - me.z) >= holdAt) return "done";
        const inside = (p) => p.x >= box.minX && p.x <= box.maxX && p.z >= box.minZ && p.z <= box.maxZ;
        const next = { x: me.x + way.dx * look, z: me.z + way.dz * look };
        // Started off the box: walk until back on it, not until the next step would leave it (Fable on #990).
        if (onBox ? !inside(next) : inside(me)) return "done";
        if (gates.some((gate) => Math.hypot(next.x - gate.x, next.z - gate.z) < gateClear) || left.some((move) => window.bossShows[move]())) return "done";
        const last = (window.holdSample ??= { ...sample });
        if (last.key !== sample.key) Object.assign(last, sample);
        if (window.seen.now - last.now < stepMs) return null;
        if (Math.hypot(me.x - last.x, me.z - last.z) < stuckMove) return "stuck";
        Object.assign(last, { x: me.x, z: me.z, now: window.seen.now });
        return null;
      },
      { way, box, gates, left, holdAt: HOLD_AT, gateClear: GATE_CLEAR, look: STEP_LOOK, endAt: from.now + maxMs, onBox: inBox(from), stepMs: STEP_MS, stuckMove: STUCK_MOVE, sample: { ...from, key: `${from.now}:${way.dx}:${way.dz}` } },
    );
    return await why.jsonValue();
  } finally {
    for (const key of keys) await page.keyboard.up(key);
  }
};

/**
 * Keeps the Warrior FAR_BAND off the boss and on its ground (`keep`): a step away when closer, by whichever way keeps
 * it on that ground (wayAway), held until it is HOLD_AT off (holdWay), toward when further. Whether it stepped. `look`:
 * see leaveCorner. `left`: the moves not seen yet.
 */
const holdOff = async (page, minusZ, look, keep, left) => {
  if (await leaveCorner(page, minusZ, look)) return true;
  if (await clearGate(page, minusZ)) return true;
  const at = await page.evaluate(() => (window.seen.boss && window.seen.me ? { me: window.seen.me, boss: window.seen.boss } : null));
  if (!at) return false;
  const dx = at.boss.x - at.me.x;
  const dz = at.boss.z - at.me.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= FAR_BAND.min && distance <= FAR_BAND.max) return false;
  const ground = await groundOf(page);
  if (distance < FAR_BAND.min) {
    const box = holdBox(ground.edges, keep);
    const blocked = [];
    for (let tries = 0; tries < HOLD_TRIES; tries++) {
      const me = tries === 0 ? at.me : await page.evaluate(() => window.seen.me);
      const way = me && !me.dead ? wayAway(me, at.boss, box, ground.gates, blocked) : null;
      if (!way) break;
      if ((await holdWay(page, minusZ, way, box, ground.gates, left, HOLD_STEP_MS)) !== "stuck") return true;
      blocked.push(way);
    }
    if (blocked.length > 0) return true;
    // Backed into a corner of its ground, where every step further off leaves it: out along the edge with the most room,
    // held as one walk, as far as OUT_OF_CORNER_STEPS steps used to take it.
    const out = wayOutOfCorner(at.me, box, ground.gates);
    if (!out) return false;
    await holdWay(page, minusZ, out, box, ground.gates, left, OUT_OF_CORNER_STEPS * STEP_MS);
    return true;
  }
  const next = { x: at.me.x + Math.sign(dx) * 0.5, z: at.me.z + Math.sign(dz) * 0.5 };
  if (gateNear(ground, next)) return false;
  await stepWith(page, keysFor(dx, dz, 0.3, minusZ));
  return true;
};

/**
 * Runs the check. `moves`: the names of the moves to photograph, from `window.bossShows`. `farMoves`: those of them
 * made only from further off; while any is left, the Warrior keeps FAR_BAND off without attacking, then holds the attack.
 * `lastThere`: the map isn't open yet, so the World map has no spot for it. The seed last saw the Warrior there and the
 * World puts them back, for one round: once fallen there is no way back in.
 */
export const meetBoss = async ({ base, who, name, map, title, kind, label, banner, moves, out, starMarks = 12, farMoves = [], lastThere = false }) => {
  const until = Date.now() + RUN_MS;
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
    await context.addInitScript(traceFrames, { kind, starMarks, beganApartMs: BEGUN_APART_MS });
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT_MS);
    const email = person(who).email;
    console.log(`signed in as ${email}`);
    await page.goto(`${base}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret")}`);
    await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
    await page.goto(`${base}/world`);
    if (lastThere) {
      await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
      await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
    } else {
      await toGarden(page);
      await teleport(page, map, title);
    }

    // It comes with its banner, unless it was already here from an earlier run of the check. The first frame the
    // field draws has the room's monsters, so a boss already here is in it.
    await page.waitForFunction(() => window.seen.me !== null);
    const wasHere = await page.evaluate(() => window.seen.boss !== null);
    const minusZ = await upIsMinusZ(page);
    const waitUntil = Math.min(Date.now() + BOSS_WAIT_MS, until);
    while (!(await page.evaluate(() => window.seen.boss !== null))) {
      if (Date.now() > waitUntil) throw new Error(`no ${name} came within ${BOSS_WAIT_MS / 1000} s`);
      await drinkIfHurt(page, DRINK_BELOW_HP);
      if (!(await clearGate(page, minusZ))) await page.waitForFunction(() => window.seen.boss !== null, undefined, { timeout: WATCH_SLICE_MS }).catch(() => {});
    }
    if (!wasHere) await expect(page, `the banner reads "${banner}" as it comes`, page.waitForFunction((text) => window.seen.banners.includes(text), banner, { timeout: 5000 }).then(() => true, () => false));
    await page.screenshot({ path: `${out}/${name}-arrives.png` });

    const seen = new Set();
    /** Photographs a move on screen now that hasn't been seen yet, if there is one. */
    const look = async () => {
      const left = moves.filter((move) => !seen.has(move));
      const found = await page.evaluate((names) => names.find((move) => window.bossShows[move]()) ?? null, left);
      if (!found) return;
      seen.add(found);
      await page.screenshot({ path: `${out}/${name}-${found}.png` });
    };
    // The Warrior falls to the boss and the monsters round it on most runs (9 Dec: every run here, Giant Bull and
    // Golem King alike), at times before a far move comes round. Then it comes back from the Garden for one more round,
    // only for what the check needs (a move, and a far move where it has them): a second round costs about 2 minutes.
    let walkedUp = false;
    const needMore = () => !walkedUp || seen.size === 0 || (farMoves.length > 0 && !farMoves.some((move) => seen.has(move)));
    for (let round = 1; round <= (lastThere ? 1 : ROUNDS) && (round === 1 || needMore()) && (round === 1 || until - Date.now() >= ROUND_MIN_MS); round++) {
      if (round > 1) {
        await toGarden(page);
        await teleport(page, map, title);
        const back = await page
          .waitForFunction(() => window.seen.me !== null && window.seen.me.dead !== true && window.seen.boss !== null, undefined, { timeout: Math.max(1, until - Date.now()) })
          .then(() => true, () => false);
        if (!back) break;
      }
      // Close up, its name and level are over its head. A walk that doesn't get there (the Warrior beaten on the way,
      // 10 Dec) ends the round like a fall: the next comes back from the Garden.
      if (!(await walkUpTo(page, map, minusZ, until))) {
        console.log(`round ${round}: the walk up didn't get there; moves begun (units off): ${(await page.evaluate(() => window.seen.begun.splice(0))).join(", ") || "none"}`);
        continue;
      }
      if (!walkedUp) await expect(page, `"${label}" shows over it`, page.getByText(label, { exact: true }).first().waitFor({ state: "attached", timeout: 5000 }).then(() => true, () => false));
      walkedUp = true;
      // A boss makes moves only at whoever it chases, and it chases whoever hit it (shared/plains.ts): so a hit first.
      let fullHp = await page.evaluate(() => window.seen.boss?.hp ?? null);
      let provoked = false;
      let attacking = false;
      let lastMoveAt = Date.now();
      while (seen.size < moves.length && Date.now() < until && !(await page.evaluate(() => window.seen.me?.dead === true || window.seen.boss === null))) {
        const left = moves.filter((move) => !seen.has(move));
        await drinkIfHurt(page, DRINK_BELOW_HP);
        const { hp, moving, off } = await page.evaluate(() => {
          const { me, boss } = window.seen;
          return { hp: boss?.hp ?? null, moving: boss?.move != null || boss?.stompAt != null, off: me && boss ? Math.hypot(boss.x - me.x, boss.z - me.z) : 0 };
        });
        if (!provoked && hp !== null && hp < fullHp) {
          provoked = true;
          lastMoveAt = Date.now();
          await page.evaluate(() => window.seen.begun.push("(hit)"));
        }
        if (moving) lastMoveAt = Date.now();
        const why = whyWalkBack({ provoked, attacking, off, quietMs: Date.now() - lastMoveAt });
        if (why) {
          console.log(`${why}: walking back up to hit it`);
          if (attacking) await page.keyboard.up("Space");
          attacking = false;
          if (!(await walkUpTo(page, map, minusZ, until))) break;
          fullHp = await page.evaluate(() => window.seen.boss?.hp ?? null);
          provoked = false;
        }
        // Once hit, far moves first, kept FAR_BAND off and not attacking, while the Warrior is still whole: up close
        // the boss's touch and slam beat it sooner. Then the attack held, so it closes in.
        const holding = provoked && left.some((move) => farMoves.includes(move));
        if (holding) {
          if (attacking) await page.keyboard.up("Space");
          attacking = false;
          if (await holdOff(page, minusZ, look, BOSS_KEEPS[map], left)) {
            // A step blocked by a tree still counts as steering, and a barrage can come and go over a few of them:
            // look for a move after each (CodeRabbit on #874).
            await look();
            continue;
          }
        } else if (!attacking) {
          await page.keyboard.down("Space");
          attacking = true;
        }
        // Held off in the band, the watch ends too once the boss comes inside it, so the step away starts then and not up
        // to a slice (about a unit of its walk) later. Only from in the band: a Warrior with no way further off would
        // otherwise go round this loop with no wait at all.
        const near = holding && (await page.evaluate(() => (window.seen.me && window.seen.boss ? Math.hypot(window.seen.boss.x - window.seen.me.x, window.seen.boss.z - window.seen.me.z) : 0))) >= FAR_BAND.min;
        const found = await page
          .waitForFunction(
            ({ names, near, nearer }) => {
              const shown = names.find((move) => window.bossShows[move]());
              if (shown || near === null) return shown ?? null;
              const { me, boss } = window.seen;
              return me && boss && Math.hypot(boss.x - me.x, boss.z - me.z) < near ? nearer : null;
            },
            { names: left, near: near ? FAR_BAND.min : null, nearer: NEARER },
            { timeout: WATCH_SLICE_MS, polling: 50 },
          )
          .then((handle) => handle.jsonValue(), () => null);
        if (found === NEARER) continue;
        if (found) {
          seen.add(found);
          await page.screenshot({ path: `${out}/${name}-${found}.png` });
        } else await clearGate(page, minusZ);
      }
      await page.keyboard.up("Space");
      const ended = await page.evaluate(() => {
        const { me, boss } = window.seen;
        if (me?.dead === true) return "the Warrior fell";
        return boss === null ? "the boss went" : `watched, the boss ${me ? Math.hypot(boss.x - me.x, boss.z - me.z).toFixed(1) : "?"} off`;
      });
      console.log(`round ${round}: ${ended}, ${Math.max(0, Math.round((until - Date.now()) / 1000))} s left, moves seen so far: ${[...seen].join(", ") || "none"}`);
      // Each move begun this round and how far off the Warrior was then: far moves come only from outside stomp range.
      console.log(`round ${round}: moves begun (units off): ${(await page.evaluate(() => window.seen.begun.splice(0))).join(", ") || "none"}`);
    }
    await expect(page, `walked up to the ${name}`, walkedUp);
    // On a slow runner the Warrior can fall before every move has come round: one move on screen is the floor.
    await expect(page, `at least one of the ${name}'s moves drew its marks (saw: ${[...seen].join(", ") || "none"})`, seen.size > 0);
    // A boss whose far moves never come with the Warrior up close: holding off has to bring one.
    if (farMoves.length > 0) await expect(page, `the ${name} made one of its moves from further off (${farMoves.join(", ")}; saw: ${[...seen].join(", ") || "none"})`, farMoves.some((move) => seen.has(move)));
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

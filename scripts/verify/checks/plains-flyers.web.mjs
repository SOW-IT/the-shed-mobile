#!/usr/bin/env node
// The eagle and the bat fly their own way, not the hawk's (Daniel, 10 Dec; docs/plains/DESIGN.md, "The eagle and the
// bat fly their own way"). One seeded Warrior goes to The Ruins 1 and another to The Mountains 2; each walks up to a bat
// or an eagle, hits it so it takes off after them, and stands still while it circles and dives. From the room's frames it
// checks how each circles (the bat's zig-zag and the eagle's wide steady circle) and that each dives, and photographs
// each circling, winding up and diving. shared/plainsFlyers.test.ts tests the same in the room.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { plainsGround } from "../../lib/plainsWalkToGate.mjs";
import { FLYERS_PEOPLE, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-flyers";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const MAX_TELEPORT_TRIES = 4;
const LEAVE_TRY_MS = 10_000;
const LEAVE_TRIES = 4;
const MAX_PANS = 12;
const PAN_STEP_PX = 200;
const SPOT_MARGIN_PX = 28;
const QUIET_FRAMES = 6;
const ROOMY = { width: 900, height: 700 };
// A step of the walk, on the room's clock, and how close counts as up to the bird (a swing reaches about 1.5).
const STEP_MS = 150;
const NEAR = 1.2;
const APPROACH_MS = 45_000;
// Less than this in a step is stuck on a tree (a step at walking speed covers about 0.3).
const STUCK_MOVE = 0.03;
const SIDESTEPS = 4;
// Stuck this many steps running on one side of a tree, the sidesteps go the other way. Turning on every stuck step
// went left then right round The Ruins 1's tree at (4, -2.4) and never got past it (#947's CI).
const SAME_SIDE_TRIES = 3;
// The walk keeps clear of the map's gates so no step carries the Warrior off the map (a pad takes you after 1.5 s on
// it). Each map has its own (docs/plains/plans/map-layouts.md): they come from the page's trace, where the map draws
// them, and are set on arriving in each map.
let GATES = [];
const GATE_CLEAR = 2.2;
// The bird the Warrior goes for has no other monster this near it, and the Warrior swings only with none this near
// itself: a swing that also caught a skeleton or the other bat (The Ruins 1 has two and a skeleton) brought them down
// on the Warrior and felled it from full HP on #886's CI.
const ALONE = 4;
const CLEAR_TO_SWING = 3;
const TAKE_OFF_WAIT_MS = 15_000;
// The Warrior drinks a grand elixir (400 HP) below this of its 675, as plainsBossCheck.mjs does, so dives never fell it.
const DRINK_BELOW_HP = 400;
const POTION_KEY = "1";
// Birds the Warrior goes for before giving up, when the one it hit goes, or the Warrior is felled or carried off the map.
const BIRD_TRIES = 3;
// Circling watched for each bird's `circleMs` of the room's time, aloft and not diving, to count its turns, from TAKEOFF_MS after
// each take-off; its distance only from each bird's `settleMs` (its climb or dart out from beside the Warrior isn't
// circling yet). A bat dives again 0.7 to 1.9 s after it takes off (its gap less its time on the ground), so its
// circling is gathered over several dives: 6 s of it, some 6 dives, holds 2 or more whole legs.
const CIRCLE_WAIT_MS = 45_000;
const DIVE_WAIT_MS = 20_000;
// Both dive after MOVE_WINDUP_MS of winding up (shared/plains.ts). The dive is photographed this share of the way
// through its flight, when the bird is near the Warrior (the eagle sets off from 6 or more away, off the screen).
const WINDUP_MS = 600;
const DIVE_SHOT_SHARE = 0.6;
// A turn back counts only after a leg that went at least this far round the Warrior (radians, 20 degrees), so a jitter
// or a bob in and out isn't one: the bat's legs go about 40 degrees (shared/plainsFlyers.test.ts).
const MIN_LEG = 0.35;
// A bird is watched from this long after it takes off (TAKEOFF_MS in shared/plains.ts: it rises in place till then).
const TAKEOFF_MS = 400;

const BIRDS = [
  // The bat: a zig-zag round you (shared/plains.ts weave: back the other way every 650 ms), near (its orbit 2.4,
  // swinging 0.6 either side), keeping 1 or more off once settled (1.1 to 2.7 seen; it never sits on you). Its dart out after a dive (1.8 times its pace for 700 ms) is left to the room's test:
  // the drawn bat is too smoothed to time it. Its dives start each leg afresh, so when they come close together 6 s can
  // hold too few whole legs (1 turn counted on 12 Dec 2026): short of 2 turns it is watched on, for 12 s at most.
  { kind: "bat", plural: "bats", seat: 0, circleMs: 6_000, turnsWanted: 2, longestMs: 12_000, map: "ruins1", title: "The Ruins 1", weaves: true, flightMs: 250, settleMs: 1_100, near: 1.0, far: { min: 0, max: 3.6 } },
  // The eagle: its wide circle (orbit 6) one way round. It climbs out to it from beside the Warrior over 4 s or so, so
  // it is watched from just after take-off for 5 s and must get wide without turning back: past 3.5, well out of the
  // hawk's and the bat's 2.4 (a slow climb on CI reached 3.18 in 3 s).
  { kind: "eagle", plural: "eagles", seat: 1, circleMs: 5_000, map: "mountains2", title: "The Mountains 2", weaves: false, flightMs: 500, settleMs: 0, near: 0, far: { min: 3.5, max: 7.5 } },
];

mkdirSync(OUT, { recursive: true });
// A fresh pair of fighters each run, at full HP (as plains-player-hp does): the HP a run loses stays lost.
const RUNS = `${OUT}/.plains-flyers-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
const PAIR = BIRDS.length;
if ((run + 1) * PAIR > FLYERS_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: the seed has ${FLYERS_PEOPLE.length / PAIR} pairs of flyers fighters, one a run, and each has taken its dives now. Seed again for more runs.`);
  process.exit(1);
}

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

/**
 * Keeps, from each frame, where the Warrior stands and every monster of `window.birdKind`: where, its move, whether it
 * is up. And the ids of the monsters that died: a dead one leaves `monsters` at once, and only its corpse tells.
 */
const traceFrames = () => {
  window.seen = { me: null, birds: [], others: [], died: [], now: 0, gates: [] };
  window.birdKind = null;
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.now = frame.now;
    seen.gates = ground.gates.map((gate) => ({ x: gate.x, z: gate.z }));
    seen.me = { x: frame.me.x, z: frame.me.z, hp: frame.me.hp, dead: frame.me.dead };
    for (const e of frame.effects) if (e.kind === "corpse" && !seen.died.includes(e.of)) seen.died.push(e.of);
    seen.others = frame.monsters.filter((m) => m.hp > 0).map((m) => ({ id: m.id, x: m.x, z: m.z }));
    seen.birds = frame.monsters.filter((m) => m.kind === window.birdKind).map((m) => ({ id: m.id, x: m.x, z: m.z, hp: m.hp, move: m.move ?? null, aloft: m.aloftSince !== undefined && m.aloftSince !== null, aloftSince: m.aloftSince ?? null }));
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
    // Within 2 px, not exactly still: a wheel step is whole pixels, so half a pixel off the middle it swings either side for good.
    if (Math.abs(moved.x - board.x) < 2 && Math.abs(moved.y - board.y) < 2) return;
  }
  throw new Error(`${testId} never came into the middle of the World map's window`);
};

const toGarden = async (page) => {
  const home = page.getByTestId("world-me");
  const back = page.getByTestId("plains-defeated").getByText("Back to the Garden", { exact: true });
  const leaveGarden = page.getByTestId("plains-leave-garden");
  const leave = page.getByTestId("plains-leave");
  await home.or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  // A bird can still beat the Warrior while it leaves, and its defeated card then covers Leave: each try clicks
  // whichever shows, the topmost first (as plains-desert does).
  for (let attempt = 1; attempt <= LEAVE_TRIES && (await home.count()) === 0; attempt++) {
    await back.or(leaveGarden).or(leave).or(home).first().waitFor({ state: "attached" });
    if ((await home.count()) > 0) break;
    const button = (await leaveGarden.isVisible()) ? leaveGarden : (await back.isVisible()) ? back : leave;
    await button.click({ timeout: LEAVE_TRY_MS }).catch(() => {});
    await home.waitFor({ state: "attached", timeout: LEAVE_TRY_MS }).catch(() => {});
  }
  await home.waitFor({ state: "attached" });
};

const teleportFromGarden = async (page, map, title) => {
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

/** Waits until the room's clock reaches `at`. */
const roomTime = (page, at, timeout = TIMEOUT_MS) => page.waitForFunction((at) => window.seen.now >= at, at, { timeout });
const now = (page) => page.evaluate(() => window.seen.now);

/** Which way ArrowUp walks on this camera: a short step tells. */
const upIsMinusZ = async (page) => {
  const before = await page.evaluate(() => window.seen.me.z);
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction((z) => Math.abs(window.seen.me.z - z) > 0.2, before, { timeout: 5000 });
  await page.keyboard.up("ArrowUp");
  return (await page.evaluate(() => window.seen.me.z)) < before;
};

const keysFor = (dx, dz, dead, minusZ) => {
  const keys = [];
  if (Math.abs(dx) > dead) keys.push(dx > 0 ? "ArrowRight" : "ArrowLeft");
  if (Math.abs(dz) > dead) keys.push((dz < 0) === minusZ ? "ArrowUp" : "ArrowDown");
  return keys;
};

/** Drinks, as a player would, once the Warrior is hurt enough. */
const drinkIfHurt = async (page) => {
  const me = await page.evaluate(() => window.seen.me);
  if (me && !me.dead && me.hp < DRINK_BELOW_HP) await page.keyboard.press(POTION_KEY);
};

const stepWith = async (page, keys) => {
  await drinkIfHurt(page);
  for (const key of keys) await page.keyboard.down(key);
  await roomTime(page, (await now(page)) + STEP_MS);
  for (const key of keys) await page.keyboard.up(key);
};

/**
 * Whether a step from `me` along (dx, dz) goes in toward a gate. A step leading away is fine however near the gate is:
 * refusing those too left a Warrior that a bump had put 1.3 from the gate standing there for the whole walk, with an
 * eagle in the open (run 48926240889, 12 Dec 2026).
 */
const towardGate = (me, { dx, dz }) => {
  const off = (gate, x, z) => Math.hypot(x - gate.x, z - gate.z);
  return GATES.some((gate) => {
    const then = off(gate, me.x + Math.sign(dx) * 0.5, me.z + Math.sign(dz) * 0.5);
    return then < GATE_CLEAR && then < off(gate, me.x, me.z);
  });
};

/** The next step toward the bird: straight at it, or along one axis when that would go in toward a gate. Null: neither will do. */
const stepToward = (me, dx, dz) => {
  const go = (d) => (Math.abs(d) > NEAR / 2 ? d : 0);
  const ways = [{ dx: go(dx), dz: go(dz) }, { dx: 0, dz: go(dz) }, { dx: go(dx), dz: 0 }];
  return ways.find((way) => (way.dx !== 0 || way.dz !== 0) && !towardGate(me, way)) ?? null;
};

/**
 * A step's wait, or a step clear of a gate this near: waiting beside one, a bump lands the Warrior on its pad, and it
 * spent the walk in The Mountains 1, where there are no eagles (run 48702299444, 11 Dec 2026).
 */
const waitClearOfGates = async (page, me, minusZ) => {
  const gate = me && !me.dead && GATES.find((gate) => Math.hypot(me.x - gate.x, me.z - gate.z) < GATE_CLEAR);
  if (gate) await stepWith(page, keysFor(me.x - gate.x, me.z - gate.z, 0, minusZ));
  else {
    await drinkIfHurt(page);
    await roomTime(page, (await now(page)) + STEP_MS);
  }
};

/** Keeps the Warrior clear of the gates while `watching` runs: it stands still then, and each dive knocks it 1 back. */
const clearOfGatesWhile = async (page, minusZ, watching) => {
  let over = false;
  const watched = watching.finally(() => {
    over = true;
  });
  const keep = async () => {
    while (!over) await waitClearOfGates(page, await page.evaluate(() => window.seen.me), minusZ);
  };
  const [seen] = await Promise.all([watched, keep()]);
  return seen;
};

const birdOf = (page, id) => page.evaluate((id) => window.seen.birds.find((b) => b.id === id) ?? null, id);
const hasDied = (page, id) => page.evaluate((id) => window.seen.died.includes(id), id);

/** Walks up to the nearest perched bird, a short step at a time, never toward a gate. Its id, or null. */
const walkUpToBird = async (page, map, minusZ) => {
  const until = Date.now() + APPROACH_MS;
  const { PLAINS, wayRound } = await plainsGround();
  let side = 1;
  let stuck = 0;
  let last = "nothing seen";
  const where = (spot) => `${spot.x.toFixed(1)}, ${spot.z.toFixed(1)}`;
  while (Date.now() < until) {
    const at = await page.evaluate(({ alone, gates, clear }) => {
      const me = window.seen.me;
      const lonely = (b) => window.seen.others.every((o) => o.id === b.id || Math.hypot(o.x - b.x, o.z - b.z) >= alone);
      // A bird perched by a gate can't be reached without stepping near the gate: wait for one away from them.
      const reachable = (b) => gates.every((g) => Math.hypot(b.x - g.x, b.z - g.z) >= clear);
      const perched = window.seen.birds.filter((b) => !b.aloft && !b.move && b.hp > 0 && lonely(b) && reachable(b));
      if (!me || perched.length === 0) return { me, none: window.seen.birds.map((b) => ({ id: b.id, aloft: b.aloft, hp: b.hp })) };
      const bird = perched.reduce((a, b) => (Math.hypot(a.x - me.x, a.z - me.z) <= Math.hypot(b.x - me.x, b.z - me.z) ? a : b));
      return { me, bird };
    }, { alone: ALONE, gates: GATES, clear: GATE_CLEAR + NEAR });
    if (!at.me || at.me.dead || at.none) {
      last = !at.me ? "no Warrior in the frame" : at.me.dead ? "the Warrior fell" : `no perched bird with nothing else within ${ALONE} and clear of the gates (birds: ${JSON.stringify(at.none)})`;
      await waitClearOfGates(page, at.me, minusZ);
      continue;
    }
    const dx = at.bird.x - at.me.x;
    const dz = at.bird.z - at.me.z;
    if (Math.hypot(dx, dz) <= NEAR) {
      const crowded = await page.evaluate(({ id, clear }) => window.seen.others.some((o) => o.id !== id && Math.hypot(o.x - window.seen.me.x, o.z - window.seen.me.z) < clear), { id: at.bird.id, clear: CLEAR_TO_SWING });
      if (!crowded) return at.bird.id;
      last = `up to bird ${at.bird.id}, but another monster is within ${CLEAR_TO_SWING} of the Warrior`;
      await roomTime(page, (await now(page)) + STEP_MS);
      continue;
    }
    last = `Warrior at ${where(at.me)}, bird ${at.bird.id} at ${where(at.bird)}, ${Math.hypot(dx, dz).toFixed(1)} off`;
    // Round the map's walls by the room's route finder (scripts/lib/plainsWalkToGate.mjs): to the bird, or the next turn.
    const next = wayRound(PLAINS[map].layout, at.me, at.bird);
    const way = stepToward(at.me, next.x - at.me.x, next.z - at.me.z);
    if (way === null) {
      last += " (held back: the step would go near a gate)";
      await waitClearOfGates(page, at.me, minusZ);
      continue;
    }
    await stepWith(page, keysFor(way.dx, way.dz, 0, minusZ));
    const after = await page.evaluate(() => window.seen.me);
    if (after && Math.hypot(after.x - at.me.x, after.z - at.me.z) < STUCK_MOVE) {
      for (let step = 0; step < SIDESTEPS; step++) await stepWith(page, keysFor(-way.dz * side, way.dx * side, 0, minusZ));
      if (++stuck % SAME_SIDE_TRIES === 0) side = -side;
    } else stuck = 0;
  }
  console.log(`walk: out of time, ${last}`);
  return null;
};

/**
 * Watches the bird circle the Warrior, aloft for TAKEOFF_MS and not diving, for `circleMs` of the room's time in all:
 * how many times it turned back the other way round after a leg of MIN_LEG or more, its nearest and furthest once up
 * for `settleMs`, and its speed. A dive in the middle starts the angle afresh, so the dive itself never counts as a turn.
 */
const watchCircling = async (page, id, { settleMs, circleMs, turnsWanted = 0, longestMs = circleMs }) =>
  page.evaluate(
    ({ id, circleMs, turnsWanted, longestMs, waitMs, minLeg, settleMs, takeoffMs }) =>
      new Promise((done) => {
        const started = performance.now();
        let last = null;
        let lastWay = 0;
        let leg = 0;
        let turns = 0;
        let watched = 0;
        let settled = 0;
        let path = 0;
        const gaps = [];
        const tick = () => {
          const me = window.seen.me;
          const bird = window.seen.birds.find((b) => b.id === id);
          const at = window.seen.now;
          if (!bird || !me || me.dead) {
            const why = !me ? "no Warrior in the frame" : me.dead ? "the Warrior fell" : window.seen.died.includes(id) ? `bird ${id} died` : `bird ${id} left the frame (birds now: ${JSON.stringify(window.seen.birds.map((b) => ({ id: b.id, hp: b.hp, aloft: b.aloft })))})`;
            return done({ gone: why, turns, gaps, watched, settled, path });
          }
          if (bird.aloft && !bird.move && at - bird.aloftSince >= takeoffMs) {
            const angle = Math.atan2(bird.x - me.x, bird.z - me.z);
            if (last && at > last.at) {
              const swept = Math.atan2(Math.sin(angle - last.angle), Math.cos(angle - last.angle));
              if (swept !== 0) {
                const way = Math.sign(swept);
                if (lastWay !== 0 && way !== lastWay) {
                  if (Math.abs(leg) >= minLeg) turns++;
                  leg = 0;
                }
                lastWay = way;
                leg += swept;
              }
              watched += at - last.at;
              if (at - bird.aloftSince >= settleMs) {
                settled += at - last.at;
                path += Math.hypot(bird.x - last.x, bird.z - last.z);
              }
            }
            if ((!last || at > last.at) && at - bird.aloftSince >= settleMs) gaps.push(Math.hypot(bird.x - me.x, bird.z - me.z));
            last = { angle, at, x: bird.x, z: bird.z };
          } else {
            last = null;
            lastWay = 0;
            leg = 0;
          }
          if ((watched >= circleMs && turns >= turnsWanted) || watched >= longestMs || performance.now() - started > waitMs) return done({ gone: false, turns, gaps, watched, settled, path });
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    { id, circleMs, turnsWanted, longestMs, waitMs: CIRCLE_WAIT_MS, minLeg: MIN_LEG, settleMs, takeoffMs: TAKEOFF_MS },
  );

try {
  for (const bird of BIRDS) {
    const email = person(FLYERS_PEOPLE[run * PAIR + bird.seat]).email;
    console.log(`signed in as ${email} for the ${bird.kind}`);
    const context = await browser.newContext({ ...PINNED, viewport: ROOMY, deviceScaleFactor: 2 });
    await context.addInitScript(traceFrames);
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT_MS);
    await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
    await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
    await page.goto(`${BASE}/world`);
    await toGarden(page);
    await teleportFromGarden(page, bird.map, bird.title);
    await page.evaluate((kind) => {
      window.birdKind = kind;
    }, bird.kind);
    await page.waitForFunction(() => window.seen.me !== null && window.seen.birds.length > 0 && window.seen.gates.length > 0);
    GATES = await page.evaluate(() => window.seen.gates);
    const minusZ = await upIsMinusZ(page);
    let id = null;
    let circling = null;
    // A Warrior that stands still can be felled (12 Dec 2026, before it drank), and a bump onto a gate takes it to the
    // next map. Neither says how the bird flies, so it goes back in, at full HP if it fell, and tries again.
    const lost = async () => {
      if (await page.evaluate(() => window.seen.me?.dead === true)) return "was felled";
      return (await page.getByTestId("plains-minimap").getByText(bird.title, { exact: true }).count()) === 0 ? "was carried off the map" : null;
    };
    for (let attempt = 1; attempt <= BIRD_TRIES && circling === null; attempt++) {
      const why = await lost();
      if (why) {
        console.log(`the Warrior ${why}; going back to ${bird.title} for try ${attempt} of ${BIRD_TRIES}`);
        await toGarden(page);
        await teleportFromGarden(page, bird.map, bird.title);
        await page.waitForFunction(() => window.seen.me !== null && !window.seen.me.dead && window.seen.birds.length > 0);
      }
      id = await walkUpToBird(page, bird.map, minusZ);
      if (id === null && attempt < BIRD_TRIES && (await lost())) continue;
      if (id === null) {
        const gone = await lost();
        throw new Error(`never got up to a ${bird.kind} in ${bird.title}${gone ? `: the Warrior ${gone}` : ""}`);
      }
      // Hit it once, so it takes off after the Warrior, and no more. Even a critical leaves it alive (FLYERS_ROW in
      // sweepSeedData.mjs). Then stand still and let it circle.
      const hpBefore = (await birdOf(page, id))?.hp;
      // Ids start again in a new room, so only deaths from here on are this bird's.
      await page.evaluate(() => { window.seen.died = []; });
      await page.keyboard.down("Space");
      await page.waitForFunction(({ id, hpBefore }) => { const b = window.seen.birds.find((b) => b.id === id); return !b || b.aloft || b.hp < hpBefore; }, { id, hpBefore }, { timeout: TAKE_OFF_WAIT_MS }).catch(() => {});
      await page.keyboard.up("Space");
      await page.waitForFunction((id) => { const b = window.seen.birds.find((b) => b.id === id); return !b || b.hp <= 0 || b.aloft || window.seen.me?.dead; }, id, { timeout: TAKE_OFF_WAIT_MS }).catch(() => {});
      const upNow = await birdOf(page, id);
      if (!upNow?.aloft) {
        // Say which it was: the bird died, the Warrior did or was carried off, or the bird stayed on the ground. Only the
        // last is about how the bird flies, so it fails at once; the others go for another bird while there are tries.
        const gone = await lost();
        const died = await hasDied(page, id);
        const why = gone
          ? `the Warrior ${gone}`
          : died || (upNow && upNow.hp <= 0)
            ? `the ${bird.kind} died of the hit`
            : upNow
              ? `the ${bird.kind} stayed on the ground (${upNow.hp < hpBefore ? `${upNow.hp} HP left` : "the swing never hurt it"})`
              : `the ${bird.kind} left the frame alive`;
        const what = `${bird.kind} ${id} never took off: ${why} (it had ${hpBefore} HP before the hit)`;
        if (attempt === BIRD_TRIES || (!gone && !died && upNow && upNow.hp > 0)) throw new Error(what);
        console.log(`${what}; going for another`);
        continue;
      }
      const watched = await clearOfGatesWhile(page, minusZ, watchCircling(page, id, bird));
      if (watched.gone && attempt < BIRD_TRIES) {
        console.log(`${bird.kind}: ${watched.gone} after ${Math.round(watched.watched)} ms circling; trying again`);
        continue;
      }
      circling = watched;
    }
    if (circling === null) throw new Error(`each of ${BIRD_TRIES} ${bird.plural} the Warrior hit fell or left, or the Warrior did, before it had circled`);
    await expect(page, `the ${bird.kind}'s distance was seen once it had climbed out`, circling.gaps.length > 0);
    const near = Math.min(...circling.gaps);
    const far = Math.max(...circling.gaps);
    if (circling.gone) console.log(`${bird.kind}: stopped watching: ${circling.gone}`);
    console.log(`${bird.kind}: watched ${circling.watched} ms circling, ${circling.turns} turns back, ${near.toFixed(2)} to ${far.toFixed(2)} off, ${(circling.path / Math.max(circling.settled / 1000, 0.001)).toFixed(2)} a second once settled`);
    await page.screenshot({ path: `${OUT}/plains-flyers-${bird.kind}-circling.png` });
    await expect(page, `the ${bird.kind} circled long enough to judge (${Math.round(circling.watched)} of ${bird.circleMs} ms${circling.gone ? `; ${circling.gone}` : ""})`, !circling.gone && circling.watched >= bird.circleMs);
    if (bird.weaves) await expect(page, `the bat zig-zags: it turned back round the Warrior at least ${bird.turnsWanted} times in ${Math.round(circling.watched)} ms (got ${circling.turns})`, circling.turns >= bird.turnsWanted);
    else await expect(page, `the eagle circles steadily one way round (turned back ${circling.turns} times)`, circling.turns <= 1);
    await expect(page, `the ${bird.kind} keeps ${bird.near} or more off while it circles (nearest ${near.toFixed(2)})`, near >= bird.near);
    await expect(page, `the ${bird.kind} circles out to ${bird.far.min} to ${bird.far.max} off (furthest ${far.toFixed(2)})`, far >= bird.far.min && far <= bird.far.max);

    // Its dive: photographed as it winds up, then in the air.
    const dive = await clearOfGatesWhile(page, minusZ, page.waitForFunction((id) => window.seen.birds.find((b) => b.id === id)?.move?.kind === "dive" ? window.seen.birds.find((b) => b.id === id).move.at : null, id, { timeout: DIVE_WAIT_MS }).then((h) => h.jsonValue(), () => null));
    const after = dive === null ? await page.evaluate((id) => ({ me: window.seen.me, bird: window.seen.birds.find((b) => b.id === id) ?? null }), id) : null;
    await expect(page, `the ${bird.kind} dived at the Warrior${after ? ` (none in ${DIVE_WAIT_MS / 1000} s; then ${JSON.stringify(after)})` : ""}`, dive !== null);
    if (dive !== null) {
      await page.screenshot({ path: `${OUT}/plains-flyers-${bird.kind}-winding-up.png` });
      await roomTime(page, dive + WINDUP_MS + bird.flightMs * DIVE_SHOT_SHARE).catch(() => {});
      await page.screenshot({ path: `${OUT}/plains-flyers-${bird.kind}-diving.png` });
    }
    await toGarden(page);
    await context.close();
  }
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-flyers-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains flyers: the bat zig-zags close; the eagle circles wide and steady; both dive at the Warrior." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

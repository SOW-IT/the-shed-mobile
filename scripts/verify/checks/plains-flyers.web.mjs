#!/usr/bin/env node
// The eagle and the bat fly their own way, not the hawk's (Daniel, 10 Dec; docs/plains/DESIGN.md, "The eagle and the
// bat fly their own way"). One seeded Warrior goes to The Ruins 1 and another to The Mountains 2; each walks up to a bat
// or an eagle, hits it so it takes off after them, and stands still while it circles and dives. From the room's frames it
// checks how each circles (the bat's zig-zag and the eagle's steady circle) and that each dives, and photographs
// each circling, winding up and diving. shared/plainsFlyers.test.ts tests the same in the room.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { FLYERS_PEOPLE, person } from "../../lib/sweepSeedData.mjs";
import { turnCounter, watchRoom } from "../../lib/plainsRoomTurns.mjs";
import { arrowKeys, GATE_CLEAR, headFor, pathTo } from "../../lib/plainsWalk.mjs";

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
// By the wall clock, so a slow machine needs longer for the same walk: at half a second a step, 45 s ran out on the way
// in 27 of 300 simulated walks to an eagle, and 120 s in 1. At full speed the longest took 35 s.
const APPROACH_MS = 120_000;
// Less than this in a step went nowhere (a step at walking speed covers about 0.3): a bump, or the way was wrong.
const STUCK_MOVE = 0.03;
// The walk follows a way planned over the map's own ground (scripts/lib/plainsWalk.mjs), round its trees and walls and
// never in toward a gate (a pad takes you after 1.5 s on it). Before, it walked straight at the bird and sidestepped
// when a step went nowhere, each time to the other side, so a Warrior with a pine between it and the eagle stepped out
// and back for the whole walk (#925); The Ruins 1's new walls and gates (#947) stopped it the same way.
// Swing only when no other monster is this near the Warrior. Catching the skeleton or second bat in
// The Ruins 1 drew them into the fight and felled the Warrior from full HP on #886's CI.
const CLEAR_TO_SWING = 3;
const TAKE_OFF_WAIT_MS = 15_000;
// A sword swing's reach (SWORD_REACH in shared/plains.ts). A bird on the ground hops about, and one that hops out of it
// as the Warrior swings is never hit: the held attack roots the Warrior, so it swung at nothing for the whole wait and
// the check failed (3 of CI's runs, 19 and 20 Dec 2026, the bat a step off at full HP in the photo).
const SWING_REACH = 1.5;
const SWING_LANDS_MS = 1_500;
// The Warrior drinks a grand elixir (400 HP) below this of its 675, as plainsBossCheck.mjs does, so dives never fell it.
const DRINK_BELOW_HP = 400;
const POTION_KEY = "1";
// Birds the Warrior goes for before giving up, when the one it hit goes, or the Warrior is felled or carried off the map,
// or the bird hops out of the swing.
const BIRD_TRIES = 5;
// Circling watched for each bird's `circleMs` of the room's time, aloft and not diving, to count its turns, from TAKEOFF_MS after
// each take-off; its distance only from each bird's `settleMs` (its climb or dart out from beside the Warrior isn't
// circling yet). A bat dives again 0.05 to 1.65 s after it takes off (its gap less its time on the ground), so its
// circling is gathered over several dives: watch for two full turns across the dives.
// CI saw 7.9 s of eligible bat flight in 90 s. Allow the full 12 s sample even with repeated bites.
// Since #984 a bat is up for 0.65 to 2.25 s between bites, and a leg takes 1.05 s, so a slow page sees few whole legs: 1
// turn in 12 s on 2 of CI's runs. In 150 rooms sampled every 300 ms the fewest was 1, the usual 6.
const CIRCLE_WAIT_MS = 45_000;
const BAT_CIRCLE_WAIT_MS = 150_000;
const DIVE_WAIT_MS = 20_000;
// Each dives after its own wind-up (`windupMs`, shared/plains.ts). The dive is photographed this share of the way
// through its flight, when the bird is near the Warrior (the eagle sets off from about 3 away).
const DIVE_SHOT_SHARE = 0.6;
// A turn back counts only after a leg that went at least this far round the Warrior (radians, 20 degrees), so a jitter
// or a bob in and out isn't one: the bat's legs go about 40 degrees (shared/plainsFlyers.test.ts).
const MIN_LEG = 0.35;
// A bird is watched from this long after it takes off (TAKEOFF_MS in shared/plains.ts: it rises in place till then).
const TAKEOFF_MS = 400;
// A take-off this much later than the last one seen is another flight. The page's own delay moves the same one a little.
const NEW_FLIGHT_MS = 1_000;
const DRAWN_WELL_MS = 200;

const BIRDS = [
  // The bat: a zig-zag round you (shared/plains.ts weave: back the other way every 1050 ms), near (its orbit 2.4,
  // swinging 0.36 either side), and mostly well off once settled: the middle of its distances is 1.7 or more in each of
  // 150 simulated rooms (it never sits on you). Its nearest is judged on each flight only once it has got out to its
  // circle (`outAt`), not by the clock: beside the map's edge it can't dart outwards, so it crosses back over the Warrior
  // first, and a late update from the room holds it there on the page while the clock runs on (0.15 off on CI, 25 Dec 2026).
  // In 7,500 simulated rooms beside a gate, updates up to 700 ms late, it stayed 1 or more off once out, and crossing it
  // was nearer than 0.5 for 200 ms at most in a flight. A bat made to hover on the Warrior one flight in three was there
  // for 500 ms or more, so `passMs` fails a flight of 1.5 s or more spent on top of them (Fable on #1150). Its dart out after a dive (1.8 times its pace
  // for 700 ms) is left to the room's test: the drawn bat is too smoothed to time it. Its dives start each leg afresh, so when they come close together 6 s can
  // hold too few whole legs (1 turn counted on 12 Dec 2026): short of 2 turns it is watched on, for 18 s at most.
  { kind: "bat", plural: "bats", seat: 0, circleMs: 6_000, turnsWanted: 2, longestMs: 18_000, map: "ruins1", title: "The Ruins 1", weaves: true, windupMs: 600, flightMs: 250, settleMs: 1_100, outAt: 1.5, nearest: 0.5, passMs: 400, mostly: 1.5, far: { min: 0, max: 3.6 } },
  // The eagle: its circle (orbit 3.2; it was 6 until Daniel, 23 Dec 2026: "I don't want the hawk to fly so far away before
  // it attacks") one way round. It is out there 2.4 s after it takes off, and is watched for 8 s, over two climbs: past
  // 2.6, wider than the hawk's 2.4, and never past 4.4. A tree on its circle turns it back: once in 33 of 300 simulated
  // rooms, twice in 1. The bat's zig-zag turns back every 1.05 s.
  { kind: "eagle", plural: "eagles", seat: 1, circleMs: 8_000, map: "mountains2", title: "The Mountains 2", weaves: false, turnsAtMost: 2, windupMs: 850, flightMs: 650, settleMs: 0, outAt: 0, nearest: 0, passMs: 0, mostly: 0, far: { min: 2.6, max: 4.4 } },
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
 * Keeps, from each frame, the map's ground (its edges, walls, trees and gates), where the Warrior stands and every monster of `window.birdKind`: where, its move, whether it
 * is up. And the ids of the monsters that died: a dead one leaves `monsters` at once, and only its corpse tells.
 */
const traceFrames = () => {
  window.seen = { me: null, birds: [], others: [], died: [], now: 0, ground: null };
  window.birdKind = null;
  window.plainsTrace = (frame, ground) => {
    const seen = window.seen;
    seen.now = frame.now;
    seen.ground = ground;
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
 * A step's wait, or a step clear of a gate this near: waiting beside one, a bump lands the Warrior on its pad, and it
 * spent the walk in The Mountains 1, where there are no eagles (run 48702299444, 11 Dec 2026).
 */
const waitClearOfGates = async (page, me, minusZ) => {
  const gates = (await page.evaluate(() => window.seen.ground?.gates)) ?? [];
  const gate = me && !me.dead && gates.find((gate) => Math.hypot(me.x - gate.x, me.z - gate.z) < GATE_CLEAR);
  if (gate) await stepWith(page, arrowKeys(me.x - gate.x, me.z - gate.z, minusZ));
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

/** Why the last walk ran out of time, for the failure's message: verify passes on only that. */
let heldUp = "";

/**
 * Walks up to the nearest perched bird it has a way to, a short step at a time along a way planned round the map's
 * trees, walls and gates and planned again each step (the bird can hop, and a bump moves the Warrior). Its id, or null.
 */
const walkUpToBird = async (page, minusZ) => {
  const until = Date.now() + APPROACH_MS;
  let last = "nothing seen";
  // Why each pass of the walk went no nearer, counted, so a walk that runs out says what held it up.
  const held = {};
  const hold = (why) => {
    held[why] = (held[why] ?? 0) + 1;
  };
  let walked = 0;
  const where = (spot) => `${spot.x.toFixed(1)}, ${spot.z.toFixed(1)}`;
  while (Date.now() < until) {
    const at = await page.evaluate((clear) => {
      const { me, ground } = window.seen;
      // A bird perched by a gate can't be reached without stepping near the gate: wait for one away from them.
      const reachable = (b) => (ground?.gates ?? []).every((g) => Math.hypot(b.x - g.x, b.z - g.z) >= clear);
      const perched = window.seen.birds.filter((b) => !b.aloft && !b.move && b.hp > 0 && reachable(b));
      if (!me || !ground || perched.length === 0) return { me, ground, none: window.seen.birds.map((b) => ({ id: b.id, aloft: b.aloft, hp: b.hp })) };
      return { me, ground, perched, others: window.seen.others };
    }, GATE_CLEAR + NEAR);
    if (!at.me || at.me.dead || !at.ground || at.none) {
      last = !at.me ? "no Warrior in the frame" : at.me.dead ? "the Warrior fell" : !at.ground ? "no ground in the frame" : `no perched bird clear of the gates (birds: ${JSON.stringify(at.none)})`;
      hold(!at.me ? "no Warrior" : at.me.dead ? "fell" : !at.ground ? "no ground" : "no perched bird clear of gates");
      await waitClearOfGates(page, at.me, minusZ);
      continue;
    }
    // Prefer a clear place to swing at the end of the walk. Waiting for an isolated eagle before taking
    // even the first step left the Warrior stranded across the map for 45 s (#983). When all are crowded,
    // close the distance while they wander. Check the Warrior's actual clearance again before swinging.
    const ways = at.perched.map((bird) => ({ bird, way: pathTo(at.ground, at.me, bird, { near: NEAR }) })).filter(({ way }) => way !== null);
    if (ways.length === 0) {
      last = `Warrior at ${where(at.me)}, no way to any of ${at.perched.length} perched birds`;
      hold("no way");
      await waitClearOfGates(page, at.me, minusZ);
      continue;
    }
    const clear = ways.filter(({ bird, way }) => {
      const end = way.at(-1);
      return at.others.every((o) => o.id === bird.id || Math.hypot(o.x - end.x, o.z - end.z) >= CLEAR_TO_SWING);
    });
    const { bird, way } = (clear.length ? clear : ways).reduce((a, b) => (b.way.length < a.way.length ? b : a));
    if (way.length === 1) {
      const crowded = await page.evaluate(({ id, clear }) => window.seen.others.some((o) => o.id !== id && Math.hypot(o.x - window.seen.me.x, o.z - window.seen.me.z) < clear), { id: bird.id, clear: CLEAR_TO_SWING });
      if (!crowded) return bird.id;
      last = `up to bird ${bird.id}, but another monster is within ${CLEAR_TO_SWING} of the Warrior`;
      hold("crowded at the bird");
      await roomTime(page, (await now(page)) + STEP_MS);
      continue;
    }
    last = `Warrior at ${where(at.me)}, bird ${bird.id} at ${where(bird)}, ${Math.hypot(bird.x - at.me.x, bird.z - at.me.z).toFixed(1)} off, ${way.length - 1} cells of way`;
    const head = headFor(at.ground, way);
    await stepWith(page, arrowKeys(head.x - at.me.x, head.z - at.me.z, minusZ));
    walked++;
    const after = await page.evaluate(() => window.seen.me);
    if (after && Math.hypot(after.x - at.me.x, after.z - at.me.z) < STUCK_MOVE) hold("a step went nowhere");
  }
  heldUp = `${last}; ${walked} steps, held up: ${JSON.stringify(held)}`;
  console.log(`walk: out of time, ${heldUp}`);
  return null;
};

/**
 * Watches the bird circle the Warrior, aloft for TAKEOFF_MS and not diving, for `circleMs` of the room's time in all:
 * how many times it turned back the other way round after a leg of MIN_LEG or more, its distances once up for
 * `settleMs` (`gaps`), those from when it first got `outAt` off on that flight (`outGaps`), the longest it was
 * nearer than `nearest` in one flight, held frames left out (`closeMs`), and its speed. A dive in the middle starts the angle afresh, so the dive itself never counts as a turn.
 */
let onRoomState = () => {};
const watchCircling = async (page, id, { settleMs, outAt, nearest, circleMs, turnsWanted = 0, longestMs = circleMs }) => {
  const turnsSeen = turnCounter(id, { minLeg: MIN_LEG, takeoffMs: TAKEOFF_MS, newFlightMs: NEW_FLIGHT_MS });
  await page.evaluate(() => {
    window.turnsInRoom = 0;
  });
  let told = 0;
  let states = 0;
  onRoomState = (state) => {
    if (state.monsters.some((m) => m.id === id)) states++;
    const turns = turnsSeen(state);
    if (turns === told) return;
    told = turns;
    page.evaluate((turns) => {
      window.turnsInRoom = turns;
    }, turns).catch(() => {});
  };
  const watched = await page.evaluate(
    ({ id, circleMs, turnsWanted, longestMs, waitMs, minLeg, drawnWellMs, settleMs, outAt, nearest, takeoffMs, newFlightMs }) =>
      new Promise((done) => {
        const started = performance.now();
        let last = null;
        let lastWay = 0;
        let leg = 0;
        let drawnTurns = 0;
        let movedAt = 0;
        let worstStall = 0;
        let watched = 0;
        let settled = 0;
        let path = 0;
        let out = false;
        let close = 0;
        let closeMs = 0;
        const gaps = [];
        const outGaps = [];
        const tick = () => {
          const turns = window.turnsInRoom;
          const me = window.seen.me;
          const bird = window.seen.birds.find((b) => b.id === id);
          const at = window.seen.now;
          if (!bird || !me || me.dead) {
            const why = !me ? "no Warrior in the frame" : me.dead ? "the Warrior fell" : window.seen.died.includes(id) ? `bird ${id} died` : `bird ${id} left the frame (birds now: ${JSON.stringify(window.seen.birds.map((b) => ({ id: b.id, hp: b.hp, aloft: b.aloft })))})`;
            return done({ gone: why, turns, gaps, outGaps, closeMs, watched, settled, path });
          }
          // Down, diving or taking off, or up on another flight: the frames between can be missed on a slow page.
          const flying = bird.aloft && !bird.move && at - bird.aloftSince >= takeoffMs;
          if (!flying || (last && bird.aloftSince - last.aloftSince > newFlightMs)) {
            last = null;
            out = false;
            close = 0;
            lastWay = 0;
            leg = 0;
          }
          if (flying) {
            const angle = Math.atan2(bird.x - me.x, bird.z - me.z);
            const gap = Math.hypot(bird.x - me.x, bird.z - me.z);
            // A late update from the room holds every monster where it was drawn while the clock runs on. Time held so
            // isn't time the bird spent there (Fable on #1150).
            const drawn = window.seen.others.map((m) => `${m.x},${m.z}`).join(" ");
            if (last && at > last.at) {
              worstStall = Math.max(worstStall, at - movedAt);
              const swept = Math.atan2(Math.sin(angle - last.angle), Math.cos(angle - last.angle));
              if (swept !== 0) {
                const way = Math.sign(swept);
                if (lastWay !== 0 && way !== lastWay) {
                  if (Math.abs(leg) >= minLeg) drawnTurns++;
                  leg = 0;
                }
                lastWay = way;
                leg += swept;
              }
              watched += at - last.at;
              if (at - bird.aloftSince >= settleMs) {
                settled += at - last.at;
                path += Math.hypot(bird.x - last.x, bird.z - last.z);
                if (gap < nearest && last.gap < nearest && drawn !== last.drawn) close += at - last.at;
                closeMs = Math.max(closeMs, close);
              }
            }
            if ((!last || at > last.at) && at - bird.aloftSince >= settleMs) {
              gaps.push(gap);
              out ||= gap >= outAt;
              if (out) outGaps.push(gap);
            }
            if (!last || bird.x !== last.x || bird.z !== last.z) movedAt = at;
            last = { angle, at, gap, drawn, aloftSince: bird.aloftSince, x: bird.x, z: bird.z };
          }
          const drawnWell = worstStall <= drawnWellMs;
          if ((watched >= circleMs && turns >= turnsWanted && (!drawnWell || drawnTurns >= turnsWanted)) || watched >= longestMs || performance.now() - started > waitMs) return done({ gone: false, turns, drawnTurns, drawnWell, worstStall, gaps, outGaps, closeMs, watched, settled, path });
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    { id, circleMs, turnsWanted, longestMs, waitMs: turnsWanted ? BAT_CIRCLE_WAIT_MS : CIRCLE_WAIT_MS, minLeg: MIN_LEG, drawnWellMs: DRAWN_WELL_MS, settleMs, outAt, nearest, takeoffMs: TAKEOFF_MS, newFlightMs: NEW_FLIGHT_MS },
  ).finally(() => {
    onRoomState = () => {};
  });
  return { ...watched, states };
};

try {
  for (const bird of BIRDS) {
    const email = person(FLYERS_PEOPLE[run * PAIR + bird.seat]).email;
    console.log(`signed in as ${email} for the ${bird.kind}`);
    const context = await browser.newContext({ ...PINNED, viewport: ROOMY, deviceScaleFactor: 2 });
    await context.addInitScript(traceFrames);
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT_MS);
    await watchRoom(page, (state) => onRoomState(state));
    await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
    await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
    await page.goto(`${BASE}/world`);
    await toGarden(page);
    await teleportFromGarden(page, bird.map, bird.title);
    await page.evaluate((kind) => {
      window.birdKind = kind;
    }, bird.kind);
    await page.waitForFunction(() => window.seen.me !== null && window.seen.birds.length > 0);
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
      id = await walkUpToBird(page, minusZ);
      if (id === null && attempt < BIRD_TRIES && (await lost())) continue;
      if (id === null) {
        const gone = await lost();
        throw new Error(`never got up to a ${bird.kind} in ${bird.title}${gone ? `: the Warrior ${gone}` : ""} (${heldUp})`);
      }
      // Hit it once, so it takes off after the Warrior, and no more. Even a critical leaves it alive (FLYERS_ROW in
      // sweepSeedData.mjs). Then stand still and let it circle.
      const hpBefore = (await birdOf(page, id))?.hp;
      // Ids start again in a new room, so only deaths from here on are this bird's.
      await page.evaluate(() => { window.seen.died = []; });
      await page.keyboard.down("Space");
      await page.waitForFunction(({ id, hpBefore, reach }) => { const b = window.seen.birds.find((b) => b.id === id); const me = window.seen.me; return !b || b.aloft || b.hp < hpBefore || !me || Math.hypot(b.x - me.x, b.z - me.z) > reach; }, { id, hpBefore, reach: SWING_REACH }, { timeout: TAKE_OFF_WAIT_MS }).catch(() => {});
      await page.keyboard.up("Space");
      // A swing already on its way can still land on a bird that has just hopped off, so it gets a moment either way.
      const struck = await page.waitForFunction(({ id, hpBefore }) => { const b = window.seen.birds.find((b) => b.id === id); return !b || b.aloft || b.hp < hpBefore; }, { id, hpBefore }, { timeout: SWING_LANDS_MS }).then(() => true, () => false);
      if (struck) await page.waitForFunction((id) => { const b = window.seen.birds.find((b) => b.id === id); return !b || b.hp <= 0 || b.aloft || window.seen.me?.dead; }, id, { timeout: TAKE_OFF_WAIT_MS }).catch(() => {});
      const upNow = await birdOf(page, id);
      if (!upNow?.aloft) {
        // Say which it was: the bird died, the Warrior did or was carried off, or the bird stayed on the ground. Only a
        // bird that was hit and stayed down is about how it flies, so that fails at once; the others, and a swing that
        // missed, go again while there are tries.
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
        const stayedDown = !gone && !died && upNow && upNow.hp > 0 && upNow.hp < hpBefore;
        if (attempt === BIRD_TRIES || stayedDown) throw new Error(what);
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
    await expect(page, `the ${bird.kind} got out to its circle, ${bird.outAt} or more off`, circling.outGaps.length > 0);
    const near = Math.min(...circling.outGaps);
    const middle = [...circling.gaps].sort((a, b) => a - b)[Math.floor(circling.gaps.length / 2)] ?? 0;
    const far = Math.max(...circling.gaps);
    if (circling.gone) console.log(`${bird.kind}: stopped watching: ${circling.gone}`);
    console.log(`${bird.kind}: watched ${circling.watched} ms circling, ${circling.turns} turns back (${circling.drawnTurns} drawn, longest stall ${Math.round(circling.worstStall)} ms), ${circling.outGaps.length > 0 ? near.toFixed(2) : "never out"} to ${far.toFixed(2)} off (${Math.min(...circling.gaps).toFixed(2)} on its way out, under ${bird.nearest} for ${Math.round(circling.closeMs)} ms of a flight, mostly ${middle.toFixed(2)}), ${(circling.path / Math.max(circling.settled / 1000, 0.001)).toFixed(2)} a second once settled`);
    await page.screenshot({ path: `${OUT}/plains-flyers-${bird.kind}-circling.png` });
    await expect(page, `the ${bird.kind} circled long enough to judge (${Math.round(circling.watched)} of ${bird.circleMs} ms${circling.gone ? `; ${circling.gone}` : ""})`, !circling.gone && circling.watched >= bird.circleMs);
    await expect(page, `the room's messages named this ${bird.kind}`, circling.states > 0);
    if (bird.weaves && circling.drawnWell) await expect(page, `the bat is drawn turning back at least ${bird.turnsWanted} times (got ${circling.drawnTurns})`, circling.drawnTurns >= bird.turnsWanted);
    if (bird.weaves) await expect(page, `the bat zig-zags: it turned back round the Warrior at least ${bird.turnsWanted} times in ${Math.round(circling.watched)} ms (got ${circling.turns})`, circling.turns >= bird.turnsWanted);
    else await expect(page, `the eagle circles steadily one way round (turned back ${circling.turns} times)`, circling.turns <= bird.turnsAtMost);
    if (circling.outGaps.length > 0) await expect(page, `the ${bird.kind} never sits on the Warrior: ${bird.nearest} or more off once it is out on its circle (nearest ${near.toFixed(2)})`, near >= bird.nearest);
    await expect(page, `the ${bird.kind} only passes over the Warrior on its way out: nearer than ${bird.nearest} for ${bird.passMs} ms or less of a flight (longest ${Math.round(circling.closeMs)} ms)`, circling.closeMs <= bird.passMs);
    await expect(page, `the ${bird.kind} is mostly ${bird.mostly} or more off while it circles (the middle of its distances: ${middle.toFixed(2)}, nearest ${Math.min(...circling.gaps).toFixed(2)})`, middle >= bird.mostly);
    await expect(page, `the ${bird.kind} circles out to ${bird.far.min} to ${bird.far.max} off (furthest ${far.toFixed(2)})`, far >= bird.far.min && far <= bird.far.max);

    // Its dive: photographed as it winds up, then in the air.
    const dive = await clearOfGatesWhile(page, minusZ, page.waitForFunction((id) => window.seen.birds.find((b) => b.id === id)?.move?.kind === "dive" ? window.seen.birds.find((b) => b.id === id).move.at : null, id, { timeout: DIVE_WAIT_MS }).then((h) => h.jsonValue(), () => null));
    const after = dive === null ? await page.evaluate((id) => ({ me: window.seen.me, bird: window.seen.birds.find((b) => b.id === id) ?? null }), id) : null;
    await expect(page, `the ${bird.kind} dived at the Warrior${after ? ` (none in ${DIVE_WAIT_MS / 1000} s; then ${JSON.stringify(after)})` : ""}`, dive !== null);
    if (dive !== null) {
      await page.screenshot({ path: `${OUT}/plains-flyers-${bird.kind}-winding-up.png` });
      await roomTime(page, dive + bird.windupMs + bird.flightMs * DIVE_SHOT_SHARE).catch(() => {});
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
console.log(failures.length === 0 ? "Plains flyers: the bat zig-zags close; the eagle circles close and steady; both dive at the Warrior." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

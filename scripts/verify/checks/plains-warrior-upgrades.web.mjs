#!/usr/bin/env node
// The Warrior's six upgrades, cast in The Plains 1 (docs/plains/DESIGN.md
// "Plan: upgrades"; shared/plainsWarriorUpgrades.test.ts has the rules). Two
// seeded Warriors, each at rank 2 of what they took:
//  - Fortress: the heavier guard is drawn on the Warrior.
//  - Crushing Blow: holding shows the blow's reach, letting go brings it down.
//  - Stunning Charge: in The Ruins 2, whose skeletons and mummies live through the charge, the Warrior lines up on one,
//    rushes into it, and stars circle its head.
//  - War Cry: the shout rolls out as far as its reach, and the guard is drawn on the Warrior.
//  - Whirlwind: holding shows the circle, letting go sweeps all the way round.
//  - Trample: the Warrior rushes on, as far as its reach, leaving a rush trail.
// The Skills window shows each Warrior's three pairs: one taken, one not chosen.
import { chromium } from "playwright";
import { failureLine } from "../../lib/checkError.mjs";
import { person, UPGRADE_CRUSHER, UPGRADE_WHIRLER } from "../../lib/sweepSeedData.mjs";
import { panInto } from "../../lib/plainsBossCheck.mjs";
import { lineUp } from "../../lib/plainsLineUp.mjs";
import { EAST, runEnd, standWithRoom } from "../../lib/plainsRoomToRun.mjs";
import { plainsGround } from "../../lib/plainsWalkToGate.mjs";
import { finish, outFolder, stepExpect } from "../../lib/webCheck.mjs";
import { backToGarden, drew, holdAndLetGo, ringKey, signIntoWorld, walkEast, zoneOf } from "../../lib/plainsSteps.mjs";

const OUT = outFolder("check-plains-warrior-upgrades");
// Rank 2 (JOB_SKILL_TABLE in shared/plainsJobs.ts): Crushing Blow's reach, Whirlwind's circle at the longest hold,
// War Cry's reach and Trample's run.
const CRUSH_UNITS = 2.8;
const WHIRL_UNITS = 3.2;
const CRY_UNITS = 3.33;
const TRAMPLE_UNITS = 4.33;
// Cleave's upgrades grow to their full size in 1.2 s of holding.
const FULL_HOLD_MS = 1200;
// Charge's rush hits the first monster straight ahead (pierceTarget in shared/plains.ts): at rank 2 up to 1.2 units
// on and PIERCE_STOP (0.55) past that, and no more than PIERCE_WIDTH (0.6) to the side.
const CHARGE_AHEAD = { min: 0.7, max: 1.6 };
const CHARGE_SIDE = 0.35;

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

// Keeps what each frame drew: where the Warrior and the monsters stand, every zone and trail by its id, and which test
// ids were ever in the page (a swing is gone again in under a second).
const traceFrames = () => {
  window.seen = { me: null, monsters: [], zones: [], trails: [], ids: {}, charging: null, now: 0 };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z, heading: frame.me.heading };
    seen.monsters = frame.monsters.map((m) => ({ id: m.id, x: m.x, z: m.z, bornAt: m.bornAt }));
    seen.now = frame.now;
    seen.charging = frame.skills.charging;
    for (const effect of frame.effects) {
      if (effect.kind === "zone" && !seen.zones.some((zone) => zone.id === effect.id)) seen.zones.push({ id: effect.id, skill: effect.skill, x: effect.x, z: effect.z, size: effect.size });
      if (effect.kind === "trail" && !seen.trails.some((trail) => trail.id === effect.id)) seen.trails.push({ id: effect.id, skill: effect.skill });
    }
    for (const id of ["plains-zone-crushingblow", "plains-zone-whirlwind", "plains-zone-warcry", "plains-fortress", "plains-iron-wall", "plains-dazed", "plains-cleave-area", "plains-whirlwind-area"]) if (document.querySelector(`[data-testid="${id}"]`)) seen.ids[id] = true;
  };
};

const signIn = (who) => signIntoWorld(browser, person(who).email, traceFrames);
const labelOf = (page, skill) => page.getByTestId(`plains-skill-row-${skill}`).getAttribute("aria-label");
/** The Skills window: `taken` are at rank 2, `closed` weren't chosen. */
const readTree = async (page, who, taken, closed) => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skill-board").waitFor();
  for (const skill of taken) await expect(page, `${who}'s ${skill} is at rank 2 (got "${await labelOf(page, skill)}")`, /rank 2 of 5/.test((await labelOf(page, skill)) ?? ""));
  for (const skill of closed) await expect(page, `${who}'s ${skill} is marked not chosen (got "${await labelOf(page, skill)}")`, /not chosen/.test((await labelOf(page, skill)) ?? ""));
  await page.getByTestId(`plains-skill-row-${taken[0]}`).click();
  await page.getByTestId("plains-skill-detail").waitFor();
};
const intoPlains = async (page, map = "plains1") => {
  await page.getByTestId("plains-skills-close").click();
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await panInto(page, `world-map-spot-${map}`);
  await page.getByTestId(`world-map-spot-${map}`).click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
};
/** Waits `ms` on the room's clock from now. */
const landed = async (page, ms) => page.waitForFunction((at) => window.seen.now >= at, (await page.evaluate(() => window.seen.now)) + ms);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/**
 * What the room tells this page about its own fighter, read off the room's socket: who it is (welcome), the casts it
 * made (cast events, with where each began and the run's end) and where the room has it, each state. The phone draws
 * its own rush from its prediction (usePlainsRoom's own trail, and fieldEffects skips its own cast events), so only
 * these say what the room did.
 */
const watchRoom = (page) => {
  const room = { me: null, casts: [], spots: [], waiters: new Set() };
  page.on("websocket", (socket) =>
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string" || !payload.startsWith('{"t":')) return;
      const message = JSON.parse(payload);
      if (message.t === "welcome") room.me = message.you;
      if (message.t !== "state" || room.me === null) return;
      for (const event of message.events ?? []) if (event.kind === "cast" && event.fighter === room.me) room.casts.push(event);
      const mine = message.fighters.find((fighter) => fighter.id === room.me);
      if (mine && (mine.x !== undefined || mine.z !== undefined)) {
        const last = room.spots.at(-1);
        room.spots.push({ now: message.now, x: mine.x ?? last?.x, z: mine.z ?? last?.z });
      }
      for (const waiter of room.waiters) waiter();
    })
  );
  return room;
};
/** Resolves with `test(room)` once it is truthy after a frame from the room, or null after `ms`. */
const roomShows = (room, test, ms) =>
  new Promise((done) => {
    const check = () => {
      const value = test(room);
      if (!value) return;
      room.waiters.delete(check);
      clearTimeout(deadline);
      done(value);
    };
    const deadline = setTimeout(() => {
      room.waiters.delete(check);
      done(null);
    }, ms);
    room.waiters.add(check);
    check();
  });
/**
 * Presses `key` for a rush and reads the run the room made of it: the room's cast event says where the run began and
 * where it ends, and the room's own spots for the Warrior must reach that end. Measured from where the run began, not
 * from where the Warrior stood at the press. Whirlwind's sweep sets the snails it hit chasing the Warrior, and a snail's
 * bump knocks a fighter back by up to KNOCKBACK (1 unit): a bump just before the run (a press can wait while Whirlwind's
 * cast is busy) came off the measure. CI read about 3.6 and failed "Trample rushes the Warrior on about 4.22 units"
 * (on #971 and #960, 15 Dec; both runs went straight east, at 415 of 425 HP).
 */
const rushes = async (page, room, skill, key, ms = 3000) => {
  const before = room.casts.length;
  await page.keyboard.press(key);
  const cast = await roomShows(room, () => room.casts.slice(before).find((event) => event.skill === skill && event.to), ms);
  if (!cast) return { cast: null, reached: false };
  const reached = await roomShows(room, () => room.spots.some((spot) => spot.now >= cast.at && Math.hypot(spot.x - cast.to.x, spot.z - cast.to.z) <= RUSH_END_NEAR), ms);
  return { cast, reached: reached === true };
};
// Spots come from the room rounded to 0.01, so a run's two ends are each up to 0.005 off on both axes.
const RUN_SLACK = 0.05;
// How near the end of its run the room must have the Warrior (the room sends spots rounded to 0.01).
const RUSH_END_NEAR = 0.05;
// A monster in its first second (SPAWN_MS in shared/plains.ts) can't be targeted: a charge passes over it.
const SPAWN_MS = 1000;

try {
  // 1. Fortress, Crushing Blow and Stunning Charge.
  const crusher = await signIn(UPGRADE_CRUSHER);
  await readTree(crusher, "the Crushing Blow Warrior", ["crushingblow", "stunningcharge", "fortress"], ["whirlwind", "trample", "warcry"]);
  await crusher.screenshot({ path: `${OUT}/plains-warrior-upgrades-1-tree-crusher.png` });
  await intoPlains(crusher);
  await walkEast(crusher);

  await crusher.keyboard.press(await ringKey(crusher, "Fortress"));
  await expect(crusher, "Fortress draws its guard on the Warrior", drew(crusher, "plains-fortress"));
  await crusher.screenshot({ path: `${OUT}/plains-warrior-upgrades-2-fortress.png` });

  await holdAndLetGo(crusher, await ringKey(crusher, "Crushing Blow"), FULL_HOLD_MS, `${OUT}/plains-warrior-upgrades-3-crushing-blow-aim.png`);
  const blow = await zoneOf(crusher, "crushingblow");
  // The blow lands 250 ms after the release and is gone again in half a second: the screenshot is taken as it lands.
  await landed(crusher, 280);
  await crusher.screenshot({ path: `${OUT}/plains-warrior-upgrades-4-crushing-blow.png` });
  await expect(crusher, "Crushing Blow comes down", blow !== null);
  if (blow) await expect(crusher, `the blow reaches ${CRUSH_UNITS} units (got ${blow.size})`, Math.abs(blow.size - CRUSH_UNITS) < 0.05);
  await expect(crusher, "the blow is drawn", drew(crusher, "plains-zone-crushingblow"));

  await backToGarden(crusher);
  // A Lv. 30 Warrior's charge kills The Plains 1's snails, and since weapons grow 5% a level from Lv. 20 (#889) The
  // Forest 1's mushrooms too (264 to 294, 441 on a critical hit), before a stun could show. The Ruins 2's skeletons
  // (770 HP) and mummies (1,120) live through it, and none of them flies.
  await readTree(crusher, "the Crushing Blow Warrior", ["crushingblow"], []);
  await intoPlains(crusher, "ruins2");
  // The monster can step out of the way between lining up and the press reaching the room: up to three tries, each
  // from a ready ring.
  let stunned = false;
  for (let tries = 0; tries < 3 && !stunned; tries++) {
    const chargeKey = await ringKey(crusher, "Stunning Charge");
    if ((await lineUp(crusher, "ruins2", { side: CHARGE_SIDE, ahead: CHARGE_AHEAD, spawnMs: SPAWN_MS })) === null) continue;
    await crusher.keyboard.press(chargeKey);
    stunned = await crusher.waitForFunction(() => document.querySelector('[data-testid="plains-dazed"]') !== null, undefined, { timeout: 2000 }).then(() => true, () => false);
  }
  await expect(crusher, "the monster Stunning Charge hits is stunned: stars circle its head", stunned);
  await crusher.screenshot({ path: `${OUT}/plains-warrior-upgrades-5-stunning-charge.png` });
  await expect(crusher, "Stunning Charge leaves a rush trail", crusher.evaluate(() => window.seen.trails.some((trail) => trail.skill === "rush")));
  await backToGarden(crusher);
  await crusher.context().close();

  // 2. War Cry, Whirlwind and Trample.
  const whirler = await signIn(UPGRADE_WHIRLER);
  const whirlerRoom = watchRoom(whirler);
  await readTree(whirler, "the Whirlwind Warrior", ["whirlwind", "trample", "warcry"], ["crushingblow", "stunningcharge", "fortress"]);
  await whirler.screenshot({ path: `${OUT}/plains-warrior-upgrades-6-tree-whirler.png` });
  await intoPlains(whirler);
  await walkEast(whirler);

  await whirler.keyboard.press(await ringKey(whirler, "War Cry"));
  const cry = await zoneOf(whirler, "warcry");
  await expect(whirler, "War Cry shouts", cry !== null);
  if (cry) await expect(whirler, `the shout reaches ${CRY_UNITS} units (got ${cry.size})`, Math.abs(cry.size - CRY_UNITS) < 0.05);
  await expect(whirler, "the shout is drawn", drew(whirler, "plains-zone-warcry"));
  await expect(whirler, "the War Cry's guard is drawn on the Warrior", drew(whirler, "plains-iron-wall"));
  await whirler.screenshot({ path: `${OUT}/plains-warrior-upgrades-7-war-cry.png` });

  await holdAndLetGo(whirler, await ringKey(whirler, "Whirlwind"), FULL_HOLD_MS, `${OUT}/plains-warrior-upgrades-8-whirlwind-aim.png`);
  await expect(whirler, "holding Whirlwind shows its circle", drew(whirler, "plains-whirlwind-area"));
  const whirl = await zoneOf(whirler, "whirlwind");
  // Half way round its sweep, which takes 350 ms.
  await landed(whirler, 200);
  await whirler.screenshot({ path: `${OUT}/plains-warrior-upgrades-9-whirlwind.png` });
  await expect(whirler, "Whirlwind sweeps", whirl !== null);
  if (whirl) await expect(whirler, `the sweep is ${WHIRL_UNITS} units round (got ${whirl.size})`, Math.abs(whirl.size - WHIRL_UNITS) < 0.05);
  await expect(whirler, "the sweep is drawn", drew(whirler, "plains-zone-whirlwind"));

  await expect(whirler, "the Warrior stands where Trample has room to the east", standWithRoom(whirler, "plains1", TRAMPLE_UNITS, { headings: [EAST], face: "ArrowRight" }));
  const run = await rushes(whirler, whirlerRoom, "trample", await ringKey(whirler, "Trample"));
  await whirler.screenshot({ path: `${OUT}/plains-warrior-upgrades-10-trample.png` });
  await expect(whirler, "the room casts Trample", run.cast !== null);
  const ran = run.cast ? gap(run.cast.to, run.cast) : null;
  const open = run.cast ? runEnd(await plainsGround(), "plains1", run.cast, run.cast.heading, TRAMPLE_UNITS) : null;
  const cast = run.cast ? `${ran.toFixed(2)} units, from ${JSON.stringify({ x: run.cast.x, z: run.cast.z, heading: run.cast.heading })} to ${JSON.stringify(run.cast.to)}` : "no run";
  await expect(whirler, `the room's Trample run ends where the map's walls and trees let it (${cast})`, open !== null && gap(run.cast.to, open) < RUN_SLACK);
  await expect(whirler, `the room's Trample run is ${TRAMPLE_UNITS} units long (${cast})`, ran !== null && Math.abs(ran - TRAMPLE_UNITS) < RUN_SLACK);
  await expect(whirler, `the room takes the Warrior to the end of the run (within ${RUSH_END_NEAR} units)`, run.reached);
  await expect(whirler, "Trample leaves a rush trail", whirler.evaluate(() => window.seen.trails.some((trail) => trail.skill === "rush")));
  // Leave the map, so the next check's sign-in starts from the Garden.
  await backToGarden(whirler);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-warrior-upgrades-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains Warrior upgrades: a Fortress guard, a Crushing Blow, a Stunning Charge's stars, a War Cry's shout, a Whirlwind sweep and a Trample run.");

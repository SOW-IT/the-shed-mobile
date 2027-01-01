import { describe, expect, test } from "vitest";
import { GEAR, sellPrice } from "./plainsGear";
import {
  acceptClaim,
  addFighter,
  advance,
  alongOf,
  arrivalSpot,
  BUFFER_DAZE_MS,
  CORNER_STOP_MS,
  cornerAlongs,
  ENGINE_DAZED_TAKES,
  ENGINE_RUNNING_TAKES,
  ENGINE_SPEED,
  engineTakes,
  gaitLift,
  gaitPace,
  gaitTilt,
  inLane,
  LEVER_GAP_MS,
  LEVER_STAND_MS,
  leversSeen,
  levelToEnter,
  loopLength,
  maxHp,
  MONSTERS,
  newField,
  newFighter,
  onLoop,
  PLAINS,
  PLAINS_MAPS,
  POINTS_SET_MS,
  questCount,
  questExp,
  questGoal,
  questOpen,
  questProgress,
  questReady,
  groundPace,
  QUEST_GOALS_BEFORE,
  QUESTS,
  questsAfterKills,
  questsOn,
  recommendedLabel,
  RUNAWAY_ENGINE_KIND,
  spoilPrice,
  STEP_MS,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
} from "./plains";
import { isBlocked } from "./plainsGround";
import { WALK_SPEED } from "./world";

type Spot = { x: number; z: number };

const START = 50_000;
const LEVEL = 74;
const RAILS = PLAINS.metro4.engine ?? { loop: [], lanes: [], spurs: [], levers: [], concourse: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 } };
const [NW, NE] = RAILS.loop;
const NORTH_SPUR = 1;
const NORTH_LEVER = RAILS.levers.findIndex((lever) => lever.spur === NORTH_SPUR);
/** A spot as docs/plains/plans/metro/layouts.mjs gives it, 34 by 20 from the north-west corner, on the field. */
const plan = (x: number, z: number) => ({ x: x - 17, z: z - 8 });
const onMap = (x: number, z: number) => ({ x: x + PLAINS.metro4.layout.edges.minX, z: z + PLAINS.metro4.layout.edges.minZ });
const onAnyRail = (p: Spot) => [...RAILS.lanes, ...RAILS.spurs.map((spur) => spur.track)].some((track) => inLane(track, p));

/** The Metro 4 with "me" at `at`, no monsters but the ones a test puts down, and no boss coming. */
const terminus = (at: Spot) => {
  const field = newField("metro4", START, 7);
  addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, at, field.now));
  field.monsters = [];
  field.respawns = [];
  field.owed = [];
  field.bossAt = null;
  return field;
};

/** A monster of `kind` at `at`, chasing "me", ready to move at once. */
const put = (field: Field, kind: MonsterKind, at: Spot): Monster => {
  const m: Monster = { id: field.nextId++, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: MONSTERS[kind].hp, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: START - 10_000, nextMoveAt: 0 };
  field.monsters.push(m);
  return m;
};

/** The engine at `along` round its loop, throwing no coal (the tests that want it say so). */
const engineAt = (field: Field, along: number) => {
  const m = put(field, RUNAWAY_ENGINE_KIND, onLoop(RAILS.loop, along).spot);
  m.nextMoveAt = START + 10_000_000;
  return m;
};

/** Holds "me" mid-lunge (Pierce's moment, `piercing`) through every step. */
const lunging = (field: Field) => () => {
  field.fighters.me.cast = { skill: "pierce", at: field.now, heading: 0, level: 1, landed: true };
};

/** Swings at `target`, held standing, until a hit lands on it; that hit. */
const swingUntilHit = (field: Field, target: Monster) => {
  for (let t = 0; t < 4000; t += STEP_MS) {
    field.fighters.me.input = { stick: null, walkTo: null, attack: true };
    target.moving = false;
    target.nextMoveAt = field.now + 10_000;
    const hit = advance(field, field.now + STEP_MS).find((e): e is Extract<FieldEvent, { kind: "hit" }> => e.kind === "hit" && e.monster === target.id);
    if (hit) return hit;
  }
  return undefined;
};

/** Steps on with everyone standing still, nobody new coming; `keep` runs after each step. */
const wait = (field: Field, ms: number, keep: () => void = () => undefined) => {
  const events: FieldEvent[] = [];
  const placed = new Set(field.monsters);
  for (let t = 0; t < ms; t += STEP_MS) {
    for (const f of Object.values(field.fighters)) f.input = { stick: null, walkTo: null, attack: false };
    events.push(...advance(field, field.now + STEP_MS));
    field.monsters = field.monsters.filter((m) => placed.has(m) || !PLAINS[field.map].monsters.includes(m.kind));
    field.respawns = [];
    field.owed = [];
    keep();
  }
  return events;
};

describe("The Metro 4, \"The Terminus\" (docs/plains/plans/metro.md, build plan, 4)", () => {
  test("in from The Metro 3's east gate, Lv. 73-75, teleport from Lv. 73; you arrive on open ground off the rails, by the signpost", () => {
    expect(PLAINS.metro3.portals.find((p) => p.to === "metro4")).toMatchObject({ side: "E", title: "The Metro 4" });
    expect(PLAINS.metro4.portals).toEqual([expect.objectContaining({ to: "metro3", side: "E", title: "The Metro 3" })]);
    expect(recommendedLabel("metro4")).toBe("Lv. 73-75");
    expect(levelToEnter("metro4")).toBe(73);
    for (const [map, from] of [["metro4", "metro3"], ["metro3", "metro4"]] as const) {
      const arrived = arrivalSpot(map, from);
      expect([isBlocked(PLAINS[map].layout, arrived), onAnyRail(arrived)], `${map} from ${from}`).toEqual([false, false]);
    }
    expect([isBlocked(PLAINS.metro4.layout, PLAINS.metro4.start), onAnyRail(PLAINS.metro4.start)]).toEqual([false, false]);
    expect(questsOn("metro4")).toEqual(["lost-luggage", "blown-fuse", "end-of-the-road"]);
  });

  test("a strip of platform at least 2.5 wide between the barrier and the loop, so you never step from the gate onto the engine's track", () => {
    const { edges } = PLAINS.metro4.layout;
    const lane = RAILS.lanes[1];
    for (let z = lane.minZ + 2.5; z < lane.maxZ - 2.5; z += 0.25) for (let x = lane.maxX; x < lane.maxX + 2.5; x += 0.25) expect(isBlocked(PLAINS.metro4.layout, { x, z }), `${x}, ${z}`).toBe(false);
    const through = Array.from({ length: Math.round((edges.maxZ - edges.minZ) * 10) }, (_, i) => edges.minZ + i / 10).filter((z) => !isBlocked(PLAINS.metro4.layout, { x: RAILS.concourse.minX, z }));
    expect(through.at(-1)).toBeDefined();
    expect((through.at(-1) ?? 0) - through[0]).toBeCloseTo(through.length / 10 - 0.1, 6);
    expect(through.length / 10).toBeGreaterThan(6);
  });

  test("the booking hall in the middle is solid, the loop round it and both spurs are open ground, and each lever stands off the rails", () => {
    const hall = { x: (NW.x + NE.x) / 2, z: (NW.z + RAILS.loop[2].z) / 2 };
    expect(isBlocked(PLAINS.metro4.layout, hall)).toBe(true);
    for (let along = 0; along < loopLength(RAILS.loop); along += 0.5) expect(isBlocked(PLAINS.metro4.layout, onLoop(RAILS.loop, along).spot), `along ${along}`).toBe(false);
    for (const spur of RAILS.spurs) expect([isBlocked(PLAINS.metro4.layout, spur.buffer), isBlocked(PLAINS.metro4.layout, spur.junction)]).toEqual([false, false]);
    for (const lever of RAILS.levers) expect([isBlocked(PLAINS.metro4.layout, lever), onAnyRail(lever)]).toEqual([false, false]);
  });

  test("the engine laps clockwise, venting and standing CORNER_STOP_MS at each corner, a lap in about 16 s of running", () => {
    expect(loopLength(RAILS.loop) / ENGINE_SPEED).toBeGreaterThan(15);
    expect(loopLength(RAILS.loop) / ENGINE_SPEED).toBeLessThan(17);
    const field = terminus({ x: 15, z: 7 });
    const engine = engineAt(field, 0.5);
    const toCorner = ((cornerAlongs(RAILS.loop)[1] - 0.5) / ENGINE_SPEED) * 1000;
    // It ran east along the north side and stopped at the north-east corner, venting.
    wait(field, toCorner + 200);
    expect(Math.hypot(engine.x - NE.x, engine.z - NE.z)).toBeLessThan(0.01);
    expect(engine.moving).toBe(false);
    // Standing still the rest of its stop, then off south down the east side.
    wait(field, CORNER_STOP_MS - 200 - STEP_MS * 2);
    expect(Math.hypot(engine.x - NE.x, engine.z - NE.z)).toBeLessThan(0.01);
    wait(field, 600);
    expect(engine.x).toBeCloseTo(NE.x, 5);
    expect(engine.z).toBeGreaterThan(NE.z);
  });

  test("it vents as it stops at a corner: everyone near it is hurt", () => {
    // Inside the loop's corner, off both its sides: the vent reaches, the engine doesn't run you over.
    const field = terminus({ x: NE.x - 1.6, z: NE.z + 1.6 });
    const before = field.fighters.me.hp;
    engineAt(field, cornerAlongs(RAILS.loop)[1] - 0.2);
    const events = wait(field, 1600);
    expect(events.some((e) => e.kind === "stomp")).toBe(true);
    expect(field.fighters.me.hp).toBeLessThan(before);
  });

  test("it takes a quarter of a hit running, all of it standing, and twice dazed at a buffer stop", () => {
    expect(engineTakes({ moving: true }, 0)).toBe(ENGINE_RUNNING_TAKES);
    expect(engineTakes({ moving: false }, 0)).toBe(1);
    expect(engineTakes({ moving: false, dazedUntil: 10 }, 0)).toBe(ENGINE_DAZED_TAKES);
    expect([ENGINE_RUNNING_TAKES, ENGINE_DAZED_TAKES]).toEqual([0.25, 2]);
  });

  test("anyone in its band near it as it runs is run over and thrown off the rails", () => {
    const me = { x: NW.x + 6, z: NW.z };
    const field = terminus(me);
    const before = field.fighters.me.hp;
    engineAt(field, 2);
    const events = wait(field, 2500);
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "me")).toBe(true);
    expect(field.fighters.me.hp).toBeLessThan(before);
    expect(onAnyRail(field.fighters.me)).toBe(false);
  });

  test("standing on a lever LEVER_STAND_MS sets its spur's points for POINTS_SET_MS, and it can't be thrown again for LEVER_GAP_MS", () => {
    const lever = RAILS.levers[NORTH_LEVER];
    const field = terminus(lever);
    let events = wait(field, LEVER_STAND_MS - STEP_MS * 2);
    expect(events.filter((e) => e.kind === "lever")).toEqual([]);
    events = wait(field, STEP_MS * 3);
    expect(events.filter((e) => e.kind === "lever")).toEqual([{ kind: "lever", lever: NORTH_LEVER, by: "me" }]);
    expect(Object.keys(leversSeen(field) ?? {})).toEqual([String(NORTH_LEVER)]);
    // Still standing on it: the points run out, and staying there never throws it again, gap or no (Fable on #985).
    events = wait(field, POINTS_SET_MS + 100);
    expect(leversSeen(field)).toBeNull();
    events = wait(field, LEVER_GAP_MS * 2);
    expect(events.filter((e) => e.kind === "lever")).toEqual([]);
    // Off and on again throws it.
    field.fighters.me.x += 2;
    wait(field, STEP_MS * 2);
    field.fighters.me.x = lever.x;
    field.fighters.me.z = lever.z;
    events = wait(field, LEVER_STAND_MS + STEP_MS * 2);
    expect(events.filter((e) => e.kind === "lever")).toHaveLength(1);
  });

  test("a push onto a lever doesn't throw it, as a push onto a gate doesn't start its wait", () => {
    const field = terminus(RAILS.levers[NORTH_LEVER]);
    field.fighters.me.shoved = true;
    const events = wait(field, LEVER_STAND_MS * 3, () => {
      field.fighters.me.shoved = true;
    });
    expect(events.filter((e) => e.kind === "lever")).toEqual([]);
  });

  test("with the points set it runs out along the spur, hits the buffer stop dazed for BUFFER_DAZE_MS, backs out and goes on round", () => {
    const lever = RAILS.levers[NORTH_LEVER];
    const spur = RAILS.spurs[NORTH_SPUR];
    const field = terminus(lever);
    const engine = engineAt(field, 0.5);
    let events = wait(field, LEVER_STAND_MS + 200);
    expect(events.some((e) => e.kind === "lever")).toBe(true);
    // Off the lever, so its gap doesn't matter and nobody is in the way.
    field.fighters.me.x += 3;
    const toJunction = ((alongOf(RAILS.loop, spur.junction) - engine.x + NW.x) / ENGINE_SPEED) * 1000;
    const toBuffer = (Math.hypot(spur.buffer.x - spur.junction.x, spur.buffer.z - spur.junction.z) / ENGINE_SPEED) * 1000;
    events = wait(field, toJunction + toBuffer + 300);
    expect(events.filter((e) => e.kind === "buffer")).toHaveLength(1);
    expect(Math.hypot(engine.x - spur.buffer.x, engine.z - spur.buffer.z)).toBeLessThan(0.01);
    expect(engineTakes(engine, field.now)).toBe(ENGINE_DAZED_TAKES);
    // The points went back as it took them.
    expect(leversSeen(field)).toBeNull();
    wait(field, BUFFER_DAZE_MS - 500);
    expect(Math.hypot(engine.x - spur.buffer.x, engine.z - spur.buffer.z)).toBeLessThan(0.01);
    // Backing out, then on round the loop east.
    wait(field, 500 + 3000);
    expect(engine.z).toBeCloseTo(NW.z, 5);
    expect(engine.x).toBeGreaterThan(spur.junction.x);
  });

  test("with the points not set it runs straight past the junction", () => {
    const spur = RAILS.spurs[NORTH_SPUR];
    const field = terminus({ x: NE.x + 3, z: NE.z + 4 });
    const engine = engineAt(field, 0.5);
    const events = wait(field, ((alongOf(RAILS.loop, spur.junction) + 1.5) / ENGINE_SPEED) * 1000);
    expect(events.filter((e) => e.kind === "buffer")).toEqual([]);
    expect(engine.z).toBeCloseTo(NW.z, 5);
    expect(engine.x).toBeGreaterThan(spur.junction.x);
  });

  test("it throws coal at the nearest of those 5 to 12 away, from its rails", () => {
    const field = terminus({ x: NW.x + 5, z: NW.z + 7 });
    // Too near to throw at, and too far.
    addFighter(field, newFighter("near", { level: LEVEL, exp: 0 }, plan(5.5, 7.5), field.now));
    addFighter(field, newFighter("far", { level: LEVEL, exp: 0 }, plan(31, 17), field.now));
    const engine = engineAt(field, 0.5);
    engine.nextMoveAt = 0;
    const events = wait(field, 2000);
    expect(events.some((e) => e.kind === "landed" && e.monster === engine.id && e.move === "throw")).toBe(true);
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "far")).toBe(false);
    expect(Math.abs(engine.z - NW.z)).toBeLessThan(0.01);
  });

  test("no coal for anyone east of the barrier: you arrive and read the signpost in peace (Fable on #985)", () => {
    const sign = PLAINS.metro4.signpost ?? PLAINS.metro4.start;
    expect(sign.x).toBeGreaterThanOrEqual(RAILS.concourse.minX);
    for (const spot of [PLAINS.metro4.start, sign]) {
      const field = terminus(spot);
      // Down the east side of its loop, 5 to 12 from you all the while.
      const engine = engineAt(field, alongOf(RAILS.loop, NE) + 5);
      engine.nextMoveAt = 0;
      const events = wait(field, 3000);
      expect(events.filter((e) => e.kind === "landed" && e.monster === engine.id && e.move === "throw")).toEqual([]);
    }
    // On the strip west of the barrier it throws.
    const field = terminus(plan(26, 1));
    const engine = engineAt(field, alongOf(RAILS.loop, NE) + 5);
    engine.nextMoveAt = 0;
    const events = wait(field, 3000);
    expect(events.some((e) => e.kind === "landed" && e.monster === engine.id && e.move === "throw")).toBe(true);
  });

  test("coal landing by the barrier's gap hurts nobody east of the barrier (CodeRabbit on #985)", () => {
    const me = onMap(28.7, 11.6);
    const field = terminus(me);
    const them = onMap(29.6, 11.6);
    const { concourse } = RAILS;
    expect(them.x >= concourse.minX && them.x <= concourse.maxX && them.z >= concourse.minZ && them.z <= concourse.maxZ).toBe(true);
    expect(Math.hypot(them.x - me.x, them.z - me.z)).toBeLessThan(MONSTERS[RUNAWAY_ENGINE_KIND].move?.radius ?? 0);
    addFighter(field, newFighter("them", { level: LEVEL, exp: 0 }, them, field.now));
    const engine = engineAt(field, alongOf(RAILS.loop, NE));
    engine.nextMoveAt = 0;
    const events = wait(field, 3000, () => {
      Object.assign(field.fighters.me, me);
      Object.assign(field.fighters.them, them);
    });
    expect(events.some((e) => e.kind === "landed" && e.monster === engine.id && e.move === "throw")).toBe(true);
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "me")).toBe(true);
    expect(events.filter((e) => e.kind === "hurt" && e.fighter === "them")).toEqual([]);
  });

  test("a steady fighter walking along its lane under it is hit once, however long it stays under it (CodeRabbit on #985)", () => {
    const me = { x: NW.x + 6, z: NW.z };
    const field = terminus(me);
    const engine = engineAt(field, 2);
    // Fortress: never pushed, walking east at 2.2 while it comes on at 3.25, so under it for 3 s.
    const start = field.now;
    Object.assign(field.fighters.me, { x: engine.x + 1.5 });
    const events = wait(field, 3000, () => {
      const under = field.fighters.me;
      under.push = null;
      Object.assign(under, { x: engine.x + 1.5 - (1.05 * (field.now - start)) / 1000, z: me.z });
    });
    expect(events.filter((e) => e.kind === "hurt" && e.fighter === "me")).toHaveLength(1);
  });

  test("a bump's guard doesn't let you stand in its lane, Blink's moment does, and it hits you once a pass (Fable on #985)", () => {
    const me = { x: NW.x + 6, z: NW.z };
    const field = terminus(me);
    engineAt(field, 2);
    let events = wait(field, 2500, () => {
      // Bumped all the while, and back in its lane each step: the guard is up the whole pass.
      field.fighters.me.guardUntil = field.now + 1000;
      Object.assign(field.fighters.me, me);
    });
    expect(events.filter((e) => e.kind === "hurt" && e.fighter === "me")).toHaveLength(1);
    const blinker = terminus(me);
    engineAt(blinker, 2);
    events = wait(blinker, 2500, () => {
      blinker.fighters.me.blinkedAt = blinker.now;
    });
    expect(events.filter((e) => e.kind === "hurt" && e.fighter === "me")).toEqual([]);
    // Nor does it run over a Rogue mid-lunge, as no monster hurts one (CodeRabbit on #985).
    const rogue = terminus(me);
    engineAt(rogue, 2);
    lunging(rogue)();
    events = wait(rogue, 2500, lunging(rogue));
    expect(events.filter((e) => e.kind === "hurt" && e.fighter === "me")).toEqual([]);
  });

  test("it runs you over on a spur, going out and backing in", () => {
    const spur = RAILS.spurs[NORTH_SPUR];
    const lever = RAILS.levers[NORTH_LEVER];
    const mid = { x: (spur.junction.x + spur.buffer.x) / 2, z: (spur.junction.z + spur.buffer.z) / 2 };
    const hurtBy = (field: Field, onSpur: () => boolean) => {
      for (let t = 0; t < 10_000; t += STEP_MS) {
        const me = field.fighters.me;
        me.input = { stick: null, walkTo: null, attack: false };
        if (onSpur()) Object.assign(me, mid);
        const events = advance(field, field.now + STEP_MS);
        field.respawns = [];
        if (events.some((e) => e.kind === "hurt" && e.fighter === "me")) return true;
        if (!onSpur()) Object.assign(me, { x: lever.x + 3, z: lever.z });
      }
      return false;
    };
    // Out: on the spur from the moment the lever is thrown.
    const out = terminus(lever);
    const engine = engineAt(out, 0.5);
    wait(out, LEVER_STAND_MS + 200);
    expect(leversSeen(out)).not.toBeNull();
    expect(hurtBy(out, () => true)).toBe(true);
    expect(engine.rail?.spur?.back).toBe(false);
    // Back: off it until the engine has hit the buffer stop, then onto it.
    const back = terminus(lever);
    const engine2 = engineAt(back, 0.5);
    wait(back, LEVER_STAND_MS + 200);
    expect(hurtBy(back, () => engine2.rail?.spur?.back === true)).toBe(true);
  });

  test("a real hit on it running, coal in the air, is a quarter's and drawn as a shell's; standing, it is whole", () => {
    const field = terminus({ x: NW.x + 6, z: NW.z + 1.4 });
    const me = field.fighters.me;
    // Someone 5 to 12 off wherever it is, to throw coal at.
    for (const [i, at] of [plan(4, 1.5), plan(26, 1), plan(4, 18.5), plan(26, 18.5)].entries()) addFighter(field, newFighter(`far${i}`, { level: LEVEL, exp: 0 }, at, field.now));
    const engine = engineAt(field, 6);
    engine.nextMoveAt = 0;
    const middle = { x: (RAILS.loop[0].x + RAILS.loop[2].x) / 2, z: (RAILS.loop[0].z + RAILS.loop[2].z) / 2 };
    let hit: { shell: boolean; moving: boolean } | undefined;
    for (let t = 0; t < 30_000 && !hit; t += STEP_MS) {
      const coal = engine.move !== undefined && engine.move !== null;
      // Alongside it, just off its lane on the loop's inside, swinging only while its coal is in the air.
      const side = { x: Math.cos(engine.heading), z: -Math.sin(engine.heading) };
      const inward = side.x * (middle.x - engine.x) + side.z * (middle.z - engine.z) > 0 ? 1 : -1;
      Object.assign(me, { x: engine.x + side.x * 1.4 * inward, z: engine.z + side.z * 1.4 * inward, hp: maxHp(LEVEL) });
      me.input = { stick: null, walkTo: null, attack: coal };
      for (const f of Object.values(field.fighters)) f.hp = maxHp(LEVEL);
      for (const e of advance(field, field.now + STEP_MS)) if (e.kind === "hit" && e.monster === engine.id && coal && engine.moving) hit = { shell: e.shell === true, moving: engine.moving };
      field.respawns = [];
    }
    expect(hit).toEqual({ shell: true, moving: true });
    const stand = terminus({ x: NW.x + 6, z: NW.z + 1.4 });
    const standing = engineAt(stand, 6);
    // Held at a stop, as at a corner, so it stands by you rather than lapping away (CodeRabbit on #985).
    standing.rail = { along: 6, stopUntil: START + 10_000_000 };
    // Facing it, north: a swing the other way misses.
    stand.fighters.me.heading = Math.PI;
    const standingHit = swingUntilHit(stand, standing);
    expect(standingHit).toBeDefined();
    expect(standingHit?.shell).toBeUndefined();
  });

  test("a claim on The Metro 4 keeps an Engineer's plate, a Runaway Engine kill and its Engine whistle", () => {
    const saved = { level: LEVEL, exp: 0, credit: 30, creditAt: START, batch: 0 };
    const exp = MONSTERS[RUNAWAY_ENGINE_KIND].exp;
    const after = acceptClaim("metro4", saved, { batch: 1, exp, kills: 1, killsBy: { [RUNAWAY_ENGINE_KIND]: 1 }, spoils: { "engine-whistle": 1 }, gear: { "engineers-plate": 1 }, died: false }, START);
    expect(after.killsBy).toEqual({ [RUNAWAY_ENGINE_KIND]: 1 });
    expect(after.gear).toEqual({ "engineers-plate": 1 });
    expect(after.spoils).toEqual({ "engine-whistle": 1 });
    expect(after.gained).toBe(exp);
    // Its ordinary drop and the plate can both land on one kill: both are kept (CodeRabbit on #985).
    const both = acceptClaim("metro4", saved, { batch: 1, exp, kills: 1, killsBy: { [RUNAWAY_ENGINE_KIND]: 1 }, spoils: {}, gear: { "railsteel-plate": 1, "engineers-plate": 1 }, died: false }, START);
    expect(both.gear).toEqual({ "railsteel-plate": 1, "engineers-plate": 1 });
    // The same for the Crystal Spider's helmet in The Caverns 4.
    const spider = PLAINS.caverns4.boss;
    if (!spider?.prize) throw new Error("The Caverns 4 has its prize");
    const both4 = acceptClaim("caverns4", saved, { batch: 1, exp: 1, kills: 1, killsBy: { [spider.kind]: 1 }, spoils: {}, gear: { [spider.drops[0]]: 1, [spider.prize.item]: 1 }, died: false }, START);
    expect(both4.gear).toEqual({ [spider.drops[0]]: 1, [spider.prize.item]: 1 });
    // A porter's kill still keeps one gear.
    const porter = acceptClaim("metro4", saved, { batch: 1, exp: MONSTERS["clockwork-porter"].exp, kills: 1, killsBy: { "clockwork-porter": 1 }, spoils: {}, gear: { "railsteel-plate": 1, "engineers-plate": 1 }, died: false }, START);
    expect(Object.values(porter.gear).reduce((sum, n) => sum + (n ?? 0), 0)).toBe(1);
  });

  test("its prizes: Railsteel helmet and plate at the boss's odds, Lv. 70 weapons, and the Engineer's plate, 1 in 20 to the top damage dealer", () => {
    expect(PLAINS.metro4.boss).toMatchObject({ kind: RUNAWAY_ENGINE_KIND, drops: ["railsteel-helmet", "railsteel-plate"], weaponLevel: 70, prize: { item: "engineers-plate", chance: 1 / 20 } });
    expect(GEAR["engineers-plate"]).toMatchObject({ slot: "body", level: 75, tier: 12, defence: 29, unsold: true });
    expect(GEAR["engineers-plate"].defence).toBeGreaterThan(GEAR["railsteel-plate"].defence);
    expect(sellPrice("engineers-plate")).toBe(sellPrice("railsteel-plate"));
  });
});

describe("The Metro 4's monsters", () => {
  test("a clockwork porter winds down after every third move: dazed 2.5 s, the time to hit it", () => {
    // In the concourse, east of the barrier.
    const me = plan(31, 3);
    const field = terminus(me);
    const porter = put(field, "clockwork-porter", plan(31, 7));
    let charges = 0;
    let dazedAfterThird = false;
    for (let t = 0; t < 30_000 && !dazedAfterThird; t += STEP_MS) {
      for (const e of wait(field, STEP_MS, () => {
        field.fighters.me.hp = maxHp(LEVEL);
      })) if (e.kind === "landed" && e.monster === porter.id) charges++;
      if (charges === 3) dazedAfterThird = (porter.dazedUntil ?? 0) >= field.now + 2000;
      if (charges < 3) expect(porter.dazedUntil, `after ${charges}`).toBeUndefined();
    }
    expect(dazedAfterThird).toBe(true);
  });

  test("a suitcase mimic flings three boots, each where you stand as it throws: stand still and the first and the third hit you, the second coming inside the bump's guard", () => {
    const field = terminus(plan(31, 3));
    const mimic = put(field, "suitcase-mimic", plan(31.5, 6));
    const events = wait(field, 2800, () => {
      field.fighters.me.hp = maxHp(LEVEL);
    });
    expect(events.filter((e) => e.kind === "landed" && e.monster === mimic.id && e.move === "barrage")).toHaveLength(3);
    expect(events.filter((e) => e.kind === "hurt" && e.fighter === "me")).toHaveLength(2);
  });

  test("walk on at your own pace and all three boots land on your path behind you, where you were when each was thrown, so none hits", () => {
    const from = plan(30.5, 2);
    const field = terminus(from);
    const mimic = put(field, "suitcase-mimic", plan(33.5, 7));
    const walked = () => from.z + ((field.now - START) / 1000) * WALK_SPEED;
    const landings: { x: number; z: number; meZ: number }[] = [];
    let hurt = 0;
    for (let t = 0; t < 4000; t += STEP_MS) {
      for (const e of wait(field, STEP_MS, () => Object.assign(field.fighters.me, { hp: maxHp(LEVEL), x: from.x, z: walked(), push: null }))) {
        if (e.kind === "landed" && e.monster === mimic.id) landings.push({ x: e.x, z: e.z, meZ: field.fighters.me.z });
        if (e.kind === "hurt" && e.fighter === "me") hurt++;
      }
    }
    const { radius = 0, flightMs = 0 } = MONSTERS["suitcase-mimic"].move ?? {};
    expect(landings).toHaveLength(3);
    for (const { x, z, meZ } of landings) {
      expect(Math.abs(x - from.x)).toBeLessThan(0.01);
      expect(Math.abs(meZ - z - (WALK_SPEED * flightMs) / 1000)).toBeLessThan(0.15);
      expect(meZ - z).toBeGreaterThan(radius);
    }
    expect(hurt).toBe(0);
  });

  test("a suitcase mimic clatters: four quick hops in the first half of every 1.4 s, rocking one way then the other, then it sits", () => {
    const id = 0;
    const at = (share: number) => 1_400_000 + share * 1400;
    for (const share of [0.55, 0.7, 0.9]) expect([gaitPace("suitcase-mimic", id, at(share)), gaitLift("suitcase-mimic", id, at(share)), gaitTilt("suitcase-mimic", id, at(share))]).toEqual([0, 0, 0]);
    const hops = [0.0625, 0.1875, 0.3125, 0.4375].map(at);
    expect(hops.map((now) => gaitPace("suitcase-mimic", id, now))).toEqual([2, 2, 2, 2]);
    expect(hops.map((now) => Math.round(gaitLift("suitcase-mimic", id, now) * 100) / 100)).toEqual([1, 1, 1, 1]);
    expect(hops.map((now) => Math.sign(gaitTilt("suitcase-mimic", id, now)))).toEqual([1, -1, 1, -1]);
  });

  test("Lv. 73, the level The Metro 4 had no monster of, on the sky ray's HP, EXP, touch and spoil odds: the same curves, no richer", () => {
    const { level, hp, exp, touch, spoil } = MONSTERS["suitcase-mimic"];
    const ray = MONSTERS["sky-ray"];
    expect({ level, hp, exp, touch, chance: spoil.chance }).toEqual({ level: 73, hp: ray.hp, exp: ray.exp, touch: ray.touch, chance: ray.spoil.chance });
    expect(spoilPrice("odd-boot")).toBe(2);
    expect([...new Set(PLAINS.metro4.monsters.map((kind) => MONSTERS[kind].level))].sort()).toEqual([73, 74, 75]);
    expect(PLAINS_MAPS.filter((map) => PLAINS[map].monsters.includes("suitcase-mimic"))).toEqual(["metro4"]);
  });

  test("a fuse sprite's shock jumps to everyone within 2 units of the one it hurt, and no further", () => {
    const me = plan(31, 3);
    const field = terminus(me);
    addFighter(field, newFighter("near", { level: LEVEL, exp: 0 }, plan(31, 4.5), field.now));
    addFighter(field, newFighter("far", { level: LEVEL, exp: 0 }, plan(31, 6.1), field.now));
    put(field, "fuse-sprite", plan(31.5, 2.6));
    const events = wait(field, 3000);
    const arcs = events.filter((e) => e.kind === "arc");
    expect(arcs.length).toBeGreaterThan(0);
    expect(arcs.every((e) => e.kind === "arc" && e.from === "me" && e.to === "near")).toBe(true);
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "far")).toBe(false);
  });

  test("its shock passes by someone mid-lunge (CodeRabbit on #985)", () => {
    const field = terminus(plan(31, 4.5));
    addFighter(field, newFighter("hit", { level: LEVEL, exp: 0 }, plan(31, 3), field.now));
    put(field, "fuse-sprite", plan(31.5, 2.6)).chasing = "hit";
    lunging(field)();
    const events = wait(field, 3000, lunging(field));
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "hit")).toBe(true);
    expect(events.filter((e) => e.kind === "arc")).toEqual([]);
  });
});

test("a centipede that wandered in from The Metro 3 still runs fast along The Metro 4's spurs", () => {
  const spur = PLAINS.metro4.engine?.spurs[0]?.track;
  expect(spur).toBeDefined();
  if (!spur) return;
  expect(groundPace("metro4", { kind: "rust-centipede", x: (spur.minX + spur.maxX) / 2, z: (spur.minZ + spur.maxZ) / 2 })).toBe(MONSTERS["rust-centipede"].rails?.on);
});

describe("Lost luggage asks for the suitcase mimic", () => {
  const T = 1_000;
  const FIRST_GOAL = { "rust-centipede": 10, "clockwork-porter": 6, "fuse-sprite": 3 };
  const killsAfter = (quest: Parameters<typeof questReady>[1], killsBy: Record<string, number>) => questsAfterKills({ "lost-luggage": quest }, killsBy, undefined, "metro4", []);

  test("since 31 Dec 2026 The Metro 4's own three kinds, the lowest most, still 19 kills; 4 coins and the same EXP", () => {
    expect(QUESTS["lost-luggage"].goal).toEqual({ "suitcase-mimic": 11, "clockwork-porter": 4, "fuse-sprite": 4 });
    expect(QUEST_GOALS_BEFORE["lost-luggage"]).toEqual({ "rust-centipede": 8, "suitcase-mimic": 6, "clockwork-porter": 5 });
    expect([questCount("lost-luggage"), QUESTS["lost-luggage"].coins, questExp("lost-luggage")]).toEqual([19, 4, 255075]);
    expect(questGoal("lost-luggage")).toBe("Beat 11 suitcase mimics, 4 clockwork porters and 4 fuse sprites in The Metro 4");
  });

  test("part-way through when the release lands: the kills so far count toward the new goal in proportion, and the rest are to beat", () => {
    const partWay = { kills: 10, killsBy: { "rust-centipede": 8, "suitcase-mimic": 2, "clockwork-porter": 0 }, acceptedAt: T };
    expect(questProgress("lost-luggage", partWay, {})).toEqual({ "suitcase-mimic": 6, "clockwork-porter": 2, "fuse-sprite": 2 });
    expect(questReady("lost-luggage", partWay)).toBe(false);
    const { quests, ready } = killsAfter(partWay, { "suitcase-mimic": 6, "clockwork-porter": 2, "fuse-sprite": 2 });
    expect(ready).toEqual(["lost-luggage"]);
    expect(quests["lost-luggage"]).toMatchObject({ kills: 19, killsBy: { "rust-centipede": 8, "suitcase-mimic": 6, "clockwork-porter": 5 }, progress: { "suitcase-mimic": 11, "clockwork-porter": 4, "fuse-sprite": 4 } });
  });

  test("a quest taken under its first goal counts by the one before this, and stays unfinished until more are beaten", () => {
    const metFirst = { kills: 19, killsBy: FIRST_GOAL, acceptedAt: T };
    expect(questProgress("lost-luggage", metFirst, {})).toEqual({ "suitcase-mimic": 7, "clockwork-porter": 3, "fuse-sprite": 3 });
    expect(questReady("lost-luggage", metFirst)).toBe(false);
    expect(killsAfter(metFirst, { "suitcase-mimic": 3, "clockwork-porter": 1, "fuse-sprite": 1 }).ready).toEqual([]);
    expect(killsAfter(metFirst, { "suitcase-mimic": 4, "clockwork-porter": 1, "fuse-sprite": 1 }).ready).toEqual(["lost-luggage"]);
  });

  test("already claimed: it stays done, nothing more to count, and Blown fuse stays open", () => {
    const claimed = { kills: 19, killsBy: FIRST_GOAL, acceptedAt: T, doneAt: T + 1 };
    expect(questReady("lost-luggage", claimed)).toBe(false);
    expect(questProgress("lost-luggage", claimed, {})).toEqual(QUESTS["lost-luggage"].goal);
    expect(killsAfter(claimed, { "suitcase-mimic": 6 }).quests["lost-luggage"]).toBe(claimed);
    expect(questOpen("blown-fuse", { "lost-luggage": claimed })).toBe(true);
  });
});

describe("spoil prices", () => {
  test("every spoil sells as the dearest map it drops on says, a boss's too: the Engine whistle for 2 (Fable on #985)", () => {
    const priced = new Map<string, number>();
    for (const map of PLAINS_MAPS) {
      const spec = PLAINS[map];
      const kinds: MonsterKind[] = [...spec.monsters, ...(spec.drains?.length ? (["drain-eel"] as const) : []), ...(spec.boss ? [spec.boss.kind] : [])];
      for (const kind of kinds) {
        const id = MONSTERS[kind].spoil.id;
        priced.set(id, Math.max(priced.get(id) ?? 1, spec.recommended[0] < 30 ? 1 : 2));
      }
    }
    for (const [id, price] of priced) expect(spoilPrice(id as Parameters<typeof spoilPrice>[0]), id).toBe(price);
    expect(spoilPrice("engine-whistle")).toBe(2);
  });
});

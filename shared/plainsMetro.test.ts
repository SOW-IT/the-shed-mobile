import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  arrivalSpot,
  gaitPace,
  gaitTilt,
  hasMeadow,
  hasSky,
  inBounds,
  inLane,
  levelToEnter,
  maxHp,
  MONSTERS,
  newField,
  newFighter,
  offTrack,
  PLAINS,
  questsOn,
  recommendedLabel,
  PORTAL_STAND_MS,
  STEP_MS,
  TRACK_WIDTH,
  tooLowFor,
  TRAIN_GAP_MS,
  TRAIN_HURT_SHARE,
  TRAIN_MONSTER_SHARE,
  TRAIN_PASS_MS,
  TRAIN_WARN_MS,
  trainsSeen,
  type Field,
  type FieldEvent,
  type Monster,
  type Track,
} from "./plains";
import { isBlocked } from "./plainsGround";

const START = 50_000;
const LEVEL = 66;
const RAT = 999;
const TRACK = (() => {
  const track = PLAINS.metro1.tracks?.[0];
  if (!track) throw new Error("The Metro 1 has a track");
  return track;
})();
const ON_LINE = { x: 0, z: (TRACK.minZ + TRACK.maxZ) / 2 };
const BESIDE = { x: 0, z: TRACK.maxZ + 2 };

const rat = (at: { x: number; z: number }, hp = MONSTERS["tunnel-rat"].hp): Monster => ({
  id: RAT,
  kind: "tunnel-rat",
  x: at.x,
  z: at.z,
  heading: 0,
  moving: false,
  hp,
  chasing: null,
  farSince: null,
  wanderTo: null,
  restUntil: Number.POSITIVE_INFINITY,
  damage: {},
  hitAt: 0,
  stunUntil: 0,
  push: null,
  bornAt: START - 5000,
});

/** The Metro 1 with "me" at `at`, its spawned monsters cleared and the first train at `START + 10 s`. */
const station = (at: { x: number; z: number } = ON_LINE, id = "me") => {
  const field = newField("metro1", START, 5);
  addFighter(field, newFighter(id, { level: LEVEL, exp: 0 }, at, field.now));
  field.monsters = [];
  field.respawns = [];
  field.trains = [{ at: START + 10_000 }];
  return field;
};

/** On to the step the first train comes out of its tunnel, keeping "me" where they stand and anyone else as placed. */
const toTrain = (field: Field) => {
  const at = field.trains?.[0].at ?? 0;
  const events: FieldEvent[] = [];
  while (field.now < at) {
    for (const f of Object.values(field.fighters)) f.input = { stick: null, walkTo: null, attack: false };
    events.push(...advance(field, field.now + STEP_MS));
  }
  return events;
};

describe("The Metro 1 (docs/plains/plans/metro.md, build plan, 2)", () => {
  test("stairs on The Desert 3's north edge lead down to The Metro 1's south platform, and back; Lv. 65-67, teleport from Lv. 65", () => {
    const into = PLAINS.desert3.portals.find((p) => p.to === "metro1");
    const back = PLAINS.metro1.portals.find((p) => p.to === "desert3");
    expect(into).toMatchObject({ side: "N", title: "The Metro 1" });
    expect(back).toMatchObject({ side: "S", title: "The Desert 3" });
    expect(PLAINS.metro1.portals.map((p) => p.to)).toEqual(["desert3", "metro2"]);
    expect(recommendedLabel("metro1")).toBe("Lv. 65-67");
    expect(levelToEnter("metro1")).toBe(65);
    // You arrive a step inside each gate, on open ground, and The Metro 1's arrival is on the south platform.
    for (const [map, from] of [["metro1", "desert3"], ["desert3", "metro1"]] as const) {
      const spot = arrivalSpot(map, from);
      expect(isBlocked(PLAINS[map].layout, spot), map).toBe(false);
      expect(inBounds(spot, map)).toEqual(spot);
    }
    expect(arrivalSpot("metro1", "desert3").z).toBeGreaterThan(TRACK.maxZ);
  });

  test("the stairs take anyone down, a Lv. 1 too: a gate opens at any level, only teleport needs Lv. 65 (Daniel, 6 Dec, Q89)", () => {
    const into = PLAINS.desert3.portals.find((p) => p.to === "metro1");
    if (!into) throw new Error("The Desert 3 has stairs");
    const portalAfter = (level: number) => {
      const field = newField("desert3", START, 5);
      field.monsters = [];
      field.respawns = [];
      addFighter(field, newFighter("me", { level, exp: 0 }, { x: into.x, z: into.z + 1.2 }, field.now));
      const f = field.fighters.me;
      const events: FieldEvent[] = [];
      // Walks onto the stairs itself (a push never starts the wait), then stands there.
      f.input = { stick: null, walkTo: { x: into.x, z: into.z }, attack: false };
      for (let t = 0; t < PORTAL_STAND_MS + 3000; t += STEP_MS) events.push(...advance(field, field.now + STEP_MS));
      return events.filter((e) => e.kind === "portal");
    };
    for (const level of [1, 64, 65]) expect(portalAfter(level), `Lv. ${level}`).toContainEqual({ kind: "portal", fighter: "me", to: "metro1" });
    expect([tooLowFor(64, "metro1"), tooLowFor(65, "metro1")]).toEqual([true, false]);
  });

  test("one line, 2.5 units wide, edge to edge across the middle, with a platform of open ground on each side", () => {
    const { edges } = PLAINS.metro1.layout;
    expect(PLAINS.metro1.tracks).toHaveLength(1);
    expect(TRACK.along).toBe("x");
    expect(TRACK.maxZ - TRACK.minZ).toBe(TRACK_WIDTH);
    expect([TRACK.minX <= edges.minX, TRACK.maxX >= edges.maxX]).toEqual([true, true]);
    for (const z of [TRACK.minZ - 1, TRACK.maxZ + 1]) expect(isBlocked(PLAINS.metro1.layout, { x: 0, z }), `z ${z}`).toBe(false);
    // The track is walkable ground: nothing blocks it.
    for (let x = edges.minX; x <= edges.maxX; x += 0.5) expect(isBlocked(PLAINS.metro1.layout, { x, z: ON_LINE.z })).toBe(false);
  });

  test("the tunnel rat (Lv. 66), which scurries in short dashes, six to each pigeon; three quests at its signpost", () => {
    expect(PLAINS.metro1.monsters).toEqual(["tunnel-rat", "tunnel-rat", "tunnel-rat", "tunnel-rat", "tunnel-rat", "tunnel-rat", "pigeon", "stalagmite"]);
    expect(MONSTERS["tunnel-rat"]).toMatchObject({ level: 66, gait: "scurry", spoil: { id: "chewed-ticket" } });
    // Two dashes and a stop to sniff, at the same pace on average as a walk.
    const paces = Array.from({ length: 1500 }, (_, ms) => gaitPace("tunnel-rat", 0, ms));
    expect(paces.filter((pace) => pace === 0).length / paces.length).toBeCloseTo(0.7, 1);
    expect(paces.reduce((a, b) => a + b, 0) / paces.length).toBeCloseTo(1, 1);
    // It sniffs (tilts its head) only in the stop after its dashes, never mid-dash.
    const tilts = Array.from({ length: 1500 }, (_, ms) => gaitTilt("tunnel-rat", 0, ms));
    expect(tilts.slice(0, 600).every((tilt) => tilt === 0)).toBe(true);
    expect(Math.max(...tilts.slice(600).map(Math.abs))).toBeGreaterThan(2);
    // A tiled platform under ground: no grass, flowers, butterflies or birds.
    expect([hasMeadow("metro1"), hasSky("metro1"), hasSky("desert3")]).toEqual([false, false, true]);
    expect(questsOn("metro1")).toEqual(["mind-the-gap", "rat-run", "end-of-the-line"]);
  });
});

describe("The Metro's trains (docs/plains/plans/metro.md, \"Trains\")", () => {
  test("a train every 20 to 30 s on each track, shown to phones from its warning, 2.5 s before it comes out, until it has passed", () => {
    const field = newField("metro1", START, 9);
    const first = field.trains?.[0].at ?? 0;
    expect(first - START).toBeGreaterThanOrEqual(TRAIN_GAP_MS.min);
    expect(first - START).toBeLessThanOrEqual(TRAIN_GAP_MS.max);
    advance(field, first - TRAIN_WARN_MS - STEP_MS);
    expect(trainsSeen(field)).toBeNull();
    advance(field, first - TRAIN_WARN_MS);
    expect(trainsSeen(field)).toEqual({ "0": first });
    advance(field, first + TRAIN_PASS_MS - STEP_MS);
    expect(trainsSeen(field)).toEqual({ "0": first });
    advance(field, first + TRAIN_PASS_MS);
    expect(trainsSeen(field)).toBeNull();
    // From one train's coming to the next's, over many trains: 20 to 30 s, and the warning never starts before the last
    // has passed.
    let last = first;
    for (let n = 0; n < 30; n++) {
      const next = field.trains?.[0].at ?? 0;
      expect(next - last).toBeGreaterThanOrEqual(TRAIN_GAP_MS.min);
      expect(next - last).toBeLessThanOrEqual(TRAIN_GAP_MS.max);
      expect(next - TRAIN_WARN_MS).toBeGreaterThan(last + TRAIN_PASS_MS);
      advance(field, next + TRAIN_PASS_MS);
      last = next;
    }
    // A map with no tracks has no trains.
    expect(newField("caverns1", START, 9).trains).toBeUndefined();
  });

  test("caught in the lane, you lose 20% of your most HP once, however long the train takes, and are thrown off onto the nearest platform", () => {
    const field = station({ x: 0, z: TRACK.maxZ - 0.4 });
    const me = field.fighters.me;
    const most = maxHp(LEVEL, me.job);
    const events = toTrain(field);
    const hurts = events.filter((e) => e.kind === "hurt");
    expect(hurts).toEqual([{ kind: "hurt", fighter: "me", damage: Math.round(most * TRAIN_HURT_SHARE), train: true }]);
    expect(me.hp).toBe(most - Math.round(most * TRAIN_HURT_SHARE));
    const later = advance(field, field.now + TRAIN_PASS_MS);
    expect(later.filter((e) => e.kind === "hurt")).toEqual([]);
    // Off the lane, on the south platform it was nearest, on open ground.
    expect(inLane(TRACK, me)).toBe(false);
    expect(me.z).toBeGreaterThan(TRACK.maxZ);
    expect(isBlocked(PLAINS.metro1.layout, me)).toBe(false);
  });

  test("a train never takes your last point of HP, so it never kills you or costs you EXP; at 1 HP it only throws you off", () => {
    const field = station();
    const me = field.fighters.me;
    me.hp = 5;
    const events = toTrain(field);
    expect(events.filter((e) => e.kind === "hurt")).toEqual([{ kind: "hurt", fighter: "me", damage: 4, train: true }]);
    expect(me.hp).toBe(1);
    me.hp = 1;
    me.hurtAt = 0;
    Object.assign(me, ON_LINE, { push: null });
    field.trains = [{ at: field.now + 10_000 }];
    const again = toTrain(field);
    // At 1 HP it takes nothing, so no "0" shows and the World map's teleport isn't held: it still throws you off.
    expect(again.filter((e) => e.kind === "hurt")).toEqual([]);
    expect([me.hp, me.dead, me.hurtAt, me.push !== null]).toEqual([1, false, 0, true]);
    expect(again.some((e) => e.kind === "died")).toBe(false);
  });

  test("off the lane you are safe, and so is anyone mid-Dodge or just Blinked, idle on a stalled link, or dead; the guard after a bump is no help", () => {
    const beside = station(BESIDE);
    expect(toTrain(beside).filter((e) => e.kind === "hurt")).toEqual([]);
    const dodging = station();
    dodging.fighters.me.safe = { from: dodging.trains?.[0].at ?? 0, until: (dodging.trains?.[0].at ?? 0) + 500 };
    expect(toTrain(dodging).filter((e) => e.kind === "hurt")).toEqual([]);
    // Blink lands at once and sets no `safe`: one this recent is Blink's moment, which the train spares.
    const blinkedBefore = (ago: number) => {
      const field = station();
      const at = field.trains?.[0].at ?? 0;
      while (field.now < at - ago) {
        field.fighters.me.input = { stick: null, walkTo: null, attack: false };
        advance(field, field.now + STEP_MS);
      }
      field.fighters.me.blinkedAt = field.now;
      return toTrain(field).filter((e) => e.kind === "hurt");
    };
    expect(blinkedBefore(STEP_MS)).toEqual([]);
    expect(blinkedBefore(2000)).toHaveLength(1);
    const away = station();
    away.fighters.me.away = true;
    expect(toTrain(away).filter((e) => e.kind === "hurt")).toEqual([]);
    const guarded = station();
    guarded.fighters.me.guardUntil = (guarded.trains?.[0].at ?? 0) + 1000;
    expect(toTrain(guarded).filter((e) => e.kind === "hurt")).toHaveLength(1);
  });

  test("a rat's bump in the same step as the train doesn't take the place of the throw: you still end up off the line", () => {
    const field = station();
    const at = field.trains?.[0].at ?? 0;
    const me = field.fighters.me;
    while (field.now < at - STEP_MS) {
      me.input = { stick: null, walkTo: null, attack: false };
      advance(field, field.now + STEP_MS);
    }
    // A rat right beside you along the line, still, arriving the step before the train: it bumps you in the train's step.
    field.monsters = [{ ...rat({ x: me.x - 0.5, z: me.z }), bornAt: START - 60_000 }];
    me.guardUntil = 0;
    const events: FieldEvent[] = [];
    for (let t = 0; t < 1500; t += STEP_MS) {
      me.input = { stick: null, walkTo: null, attack: false };
      events.push(...advance(field, field.now + STEP_MS));
    }
    expect(events.filter((e) => e.kind === "hurt" && e.train)).toHaveLength(1);
    expect(inLane(TRACK, me), `${me.x}, ${me.z}`).toBe(false);
  });

  test("a steady fighter (Rage) takes the 20% but isn't thrown: it stays in the lane, and the train still hits it only once", () => {
    const field = station();
    const me = field.fighters.me;
    me.ultimate = { skill: "rage", at: START, until: START + 60_000 };
    const events = toTrain(field);
    expect(events.filter((e) => e.kind === "hurt")).toHaveLength(1);
    expect(me.push).toBeNull();
    expect(inLane(TRACK, me)).toBe(true);
    expect(advance(field, field.now + TRAIN_PASS_MS).filter((e) => e.kind === "hurt")).toEqual([]);
  });

  test("a monster caught loses 30% of its most HP, by nobody, and is thrown off the line", () => {
    const field = station(BESIDE);
    field.monsters = [rat(ON_LINE)];
    const events = toTrain(field);
    const hit = Math.round(MONSTERS["tunnel-rat"].hp * TRAIN_MONSTER_SHARE);
    expect(events.filter((e) => e.kind === "run-over" && e.monster === RAT)).toEqual([{ kind: "run-over", monster: RAT, damage: hit, x: ON_LINE.x, z: ON_LINE.z, left: MONSTERS["tunnel-rat"].hp - hit }]);
    expect(events.some((e) => e.kind === "hit")).toBe(false);
    const caught = field.monsters.find((m) => m.id === RAT);
    expect(caught?.damage).toEqual({});
    advance(field, field.now + 500);
    expect(caught && inLane(TRACK, caught)).toBe(false);
  });

  test("a monster a train finishes pays as any kill does: EXP split by the damage fighters dealt, its spoil roll to the top damage dealer; one nobody hit pays nothing", () => {
    const hitBefore = station(BESIDE);
    hitBefore.monsters = [{ ...rat(ON_LINE, 100), damage: { me: 5000 } }];
    const paid = toTrain(hitBefore).find((e) => e.kind === "kill");
    expect(paid).toMatchObject({ kind: "kill", monster: RAT, monsterKind: "tunnel-rat" });
    expect(paid?.kind === "kill" ? paid.exp : null).toEqual({ me: MONSTERS["tunnel-rat"].exp });
    expect(hitBefore.monsters.some((m) => m.id === RAT)).toBe(false);
    expect(hitBefore.owed).toEqual(["tunnel-rat"]);

    const untouched = station(BESIDE);
    untouched.monsters = [rat(ON_LINE, 100)];
    const events = toTrain(untouched);
    const kill = events.find((e) => e.kind === "kill");
    expect(kill).toMatchObject({ kind: "kill", monster: RAT });
    // Exactly nothing: a subset match would take `{ me: 1670 }` for `{}` (CodeRabbit on #967).
    expect(kill?.kind === "kill" ? kill.exp : null).toEqual({});
    expect(events.some((e) => e.kind === "spoil" || e.kind === "gear")).toBe(false);
  });

  test("off the track: the nearest open ground straight out from the lane, on either side, never back on it", () => {
    const track: Track = TRACK;
    expect(offTrack(track, { x: 0, z: track.minZ + 0.2 }, "metro1").z).toBeLessThan(track.minZ);
    expect(offTrack(track, { x: 0, z: track.maxZ - 0.2 }, "metro1").z).toBeGreaterThan(track.maxZ);
    for (let x = -14.5; x <= 14.5; x += 1) {
      const to = offTrack(track, { x, z: ON_LINE.z }, "metro1");
      expect(inLane(track, to), `x ${x}`).toBe(false);
      expect(isBlocked(PLAINS.metro1.layout, to), `x ${x}`).toBe(false);
    }
  });
});

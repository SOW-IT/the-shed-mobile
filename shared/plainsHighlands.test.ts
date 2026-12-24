import { describe, expect, test } from "vitest";
import {
  STRAFE_SKIM,
  acceptClaim,
  addFighter,
  advance,
  gapAfter,
  FIELD_TOP,
  askCast,
  gaitLift,
  gaitPace,
  HAWK_HIGH,
  HIT_AT_MS,
  hawkHeight,
  inMoveMark,
  isPlainsMap,
  isSpoilId,
  levelToEnter,
  maxHp,
  MONSTERS,
  MOVE_WINDUP_MS,
  newField,
  newFighter,
  ORBIT_RADIUS,
  outOfReach,
  PLAINS,
  PORTAL_STAND_MS,
  portalAt,
  questBefore,
  questExp,
  questGoal,
  questsAfterKills,
  questsOn,
  questTargets,
  QUESTS,
  reachPastTrees,
  recommendedLabel,
  removeFighter,
  shutGateAt,
  spoilPrice,
  STEP_MS,
  TAKEOFF_MS,
  TREE_TRUNK,
  tooLowFor,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
  type PlainsMap,
} from "./plains";
import { filterStateFor, parseRoomPath, seenMonster } from "./plainsRoom";
import { isBlocked } from "./plainsGround";
import { isPlace } from "./world";

const START = 50_000;
const LEVEL = 24;
const HIGHLANDS = ["highlands1", "highlands2", "highlands3"] as const satisfies readonly PlainsMap[];
const KINDS: readonly MonsterKind[] = ["deer", "boar", "hawk", "bull"];

const ofKind = <K extends FieldEvent["kind"]>(events: readonly FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const moveOf = (kind: MonsterKind) => {
  const spec = MONSTERS[kind].move;
  if (!spec) throw new Error(`${kind} has no special move`);
  return spec;
};

const monster = (kind: MonsterKind, at: { x: number; z: number }, chasing: string | null, extra: Partial<Monster> = {}): Monster => ({
  id: 7,
  kind,
  x: at.x,
  z: at.z,
  heading: 0,
  moving: false,
  hp: MONSTERS[kind].hp,
  chasing,
  farSince: null,
  wanderTo: null,
  restUntil: START + 60_000,
  damage: {},
  hitAt: 0,
  stunUntil: 0,
  push: null,
  bornAt: START - 5000,
  ...extra,
});

const fieldWith = (map: PlainsMap, fighters: { id: string; at: { x: number; z: number } }[], m: Monster | null) => {
  const field = newField(map, START, 3);
  for (const f of fighters) addFighter(field, newFighter(f.id, { level: LEVEL, exp: 0 }, f.at, START));
  field.monsters = m ? [m] : [];
  field.respawns = [];
  // Past the ids given here, so what fills the map beside them never shares one.
  field.nextId = 100;
  field.bossAt = null;
  return field;
};

const stepTo = (field: Field, until: number) => {
  const events: FieldEvent[] = [];
  while (field.now + STEP_MS <= until) events.push(...advance(field, field.now + STEP_MS));
  return events;
};

describe("The Highlands 1 to 3 (round 11's PR 4)", () => {
  test("The Forest 3's far gate leads to The Highlands 1, then on to 2 and 3 and back, Lv. 18-21, 21-24 and 24-27", () => {
    expect(PLAINS.forest3.portals.map((p) => p.to)).toEqual(["forest2", "highlands1"]);
    expect(PLAINS.highlands1.portals.map((p) => p.to)).toEqual(["forest3", "highlands2"]);
    expect(PLAINS.highlands2.portals.map((p) => p.to)).toEqual(["highlands1", "highlands3", "ruins1"]);
    expect(PLAINS.highlands3.portals.map((p) => p.to)).toEqual(["highlands2", "outpost"]);
    expect(HIGHLANDS.map(recommendedLabel)).toEqual(["Lv. 18-21", "Lv. 21-24", "Lv. 24-27"]);
    expect(HIGHLANDS.map(levelToEnter)).toEqual([18, 21, 24]);
    expect(tooLowFor(17, "highlands1")).toBe(true);
    expect(tooLowFor(18, "highlands1")).toBe(false);
    expect(HIGHLANDS.map((map) => PLAINS[map].title)).toEqual(["The Highlands 1", "The Highlands 2", "The Highlands 3"]);
    for (const map of HIGHLANDS) expect(PLAINS[map]).toMatchObject({ maxKillsPerMinute: 20, signpost: { quests: map } });
  });

  test("two of the easier monster spawn for each harder one: deer and boars, boars and hawks, hawks and bulls", () => {
    expect(PLAINS.highlands1.monsters).toEqual(["deer", "deer", "boar"]);
    expect(PLAINS.highlands2.monsters).toEqual(["boar", "boar", "hawk"]);
    expect(PLAINS.highlands3.monsters).toEqual(["hawk", "hawk", "bull"]);
    for (const map of HIGHLANDS) {
      const [easy, , hard] = PLAINS[map].monsters;
      expect(MONSTERS[hard].level - MONSTERS[easy].level, map).toBeGreaterThanOrEqual(2);
      expect(MONSTERS[hard].level, map).toBeLessThanOrEqual(PLAINS[map].recommended[1] ?? 0);
    }
  });

  test("pines and round trees alternate along the edges, none near a gate", () => {
    for (const map of HIGHLANDS) {
      expect(new Set(PLAINS[map].trees.map((t) => t.kind))).toEqual(new Set(["pine", "round"]));
      for (const tree of PLAINS[map].trees) for (const gate of PLAINS[map].portals) expect(distance(tree, gate), `${map} ${tree.id}`).toBeGreaterThanOrEqual(2.2);
    }
  });

  test("the ladder: deer 19, boar 21, hawk 23, bull 26, each touching harder and paying more; the hawk has less HP than the boar because it is only in reach part of the time", () => {
    expect(KINDS.map((kind) => MONSTERS[kind].level)).toEqual([19, 21, 23, 26]);
    for (let i = 1; i < KINDS.length; i++) {
      expect(MONSTERS[KINDS[i]].touch.min).toBeGreaterThan(MONSTERS[KINDS[i - 1]].touch.min);
      expect(MONSTERS[KINDS[i]].exp).toBeGreaterThan(MONSTERS[KINDS[i - 1]].exp);
    }
    expect(MONSTERS.deer.hp).toBeLessThan(MONSTERS.boar.hp);
    expect(MONSTERS.boar.hp).toBeLessThan(MONSTERS.bull.hp);
    expect(MONSTERS.hawk.hp).toBeLessThan(MONSTERS.boar.hp);
    expect(MONSTERS.monkey.level).toBeLessThan(MONSTERS.deer.level);
  });

  test("the deer bounds: quick low hops, moving only while in the air", () => {
    const samples = Array.from({ length: 200 }, (_, i) => ({ at: i * 10, pace: gaitPace("deer", 3, i * 10), lift: gaitLift("deer", 3, i * 10) }));
    expect(samples.filter((s) => s.pace === 0).length).toBeGreaterThan(0);
    expect(Math.max(...samples.map((s) => s.pace))).toBeCloseTo(1 / 0.6);
    expect(Math.max(...samples.map((s) => s.lift))).toBeLessThanOrEqual(1);
    expect(Math.max(...samples.map((s) => s.lift))).toBeGreaterThan(0.9);
    for (const { at, pace, lift } of samples) {
      if (pace === 0) expect(lift, `grounded at ${at} ms`).toBe(0);
      else if (lift === 0) expect(gaitLift("deer", 3, at + 5), `a bound starting at ${at} ms`).toBeGreaterThan(0);
      else expect(pace, `in the air at ${at} ms`).toBeGreaterThan(0);
    }
    expect(MONSTERS.boar.gait).toBe("trot");
    expect(MONSTERS.bull.gait).toBe("trot");
    expect(MONSTERS.hawk.gait).toBe("hop");
  });
});

describe("the bull charges", () => {
  /** Lanes run down the open pasture across the top of The Highlands 3, clear of its cliff and trees. */
  const P = -6;

  test("it paws for 600 ms without moving, then crosses 5 units in 450 ms, hitting the fighter in its lane once and not the one beside it", () => {
    const m = monster("bull", { x: 0, z: P }, "target");
    const field = fieldWith("highlands3", [{ id: "target", at: { x: 0, z: P + 2 } }, { id: "side", at: { x: 1, z: P + 1 } }], m);
    const spec = moveOf("bull");
    stepTo(field, START + STEP_MS);
    const began = START + STEP_MS;
    expect(m.move).toMatchObject({ kind: "charge", at: began, from: { x: 0, z: P } });
    expect(m.move?.to.z).toBeCloseTo(P + 5);
    stepTo(field, began + MOVE_WINDUP_MS);
    expect(m.z).toBe(P);
    expect(field.fighters.target.hp).toBe(maxHp(LEVEL));
    const midway = stepTo(field, began + MOVE_WINDUP_MS + spec.flightMs / 2);
    expect(m.z).toBeGreaterThan(P + 2);
    expect(m.z).toBeLessThan(P + 5);
    expect(ofKind(midway, "landed")).toHaveLength(0);
    expect(ofKind(midway, "hurt").filter((e) => e.fighter === "target")).toHaveLength(1);
    const events = stepTo(field, began + MOVE_WINDUP_MS + spec.flightMs);
    expect(m.z).toBeCloseTo(P + 5);
    expect(ofKind([...midway, ...events], "hurt").filter((e) => e.fighter === "target")).toHaveLength(1);
    expect(field.fighters.side.hp).toBe(maxHp(LEVEL));
    expect(ofKind(events, "landed")).toEqual([{ kind: "landed", monster: 7, move: "charge", x: 0, z: P + 5, radius: spec.radius }]);
    expect(m.stunUntil).toBe(field.now + 600);
    expect(m.nextMoveAt).toBe(field.now + gapAfter(spec.gapMs, 7, field.now));
  });

  test("a Warrior's Charge stun that outlasts the bull's recovery isn't cut short when its charge lands (CodeRabbit on #895)", () => {
    const m = monster("bull", { x: 0, z: P }, "target");
    const field = fieldWith("highlands3", [{ id: "target", at: { x: 3, z: P + 3 } }], m);
    const spec = moveOf("bull");
    stepTo(field, START + STEP_MS);
    const began = START + STEP_MS;
    expect(m.move).toMatchObject({ kind: "charge" });
    // Stunned for 2 s as it runs: longer than the 600 ms it rests after landing.
    m.dazedUntil = began + 2000;
    m.stunUntil = m.dazedUntil;
    stepTo(field, began + MOVE_WINDUP_MS + spec.flightMs);
    expect(m.stunUntil).toBe(began + 2000);
  });

  test("it throws whoever it runs over aside, off its lane, not on ahead of it", () => {
    const m = monster("bull", { x: 0, z: P }, "target");
    const field = fieldWith("highlands3", [{ id: "target", at: { x: 0, z: P + 2 } }, { id: "beside", at: { x: 0.4, z: P + 3 } }], m);
    const spec = moveOf("bull");
    stepTo(field, START + STEP_MS + MOVE_WINDUP_MS + spec.flightMs + 600);
    expect(field.fighters.target.hp).toBeLessThan(maxHp(LEVEL));
    expect(field.fighters.beside.hp).toBeLessThan(maxHp(LEVEL));
    expect(Math.abs(field.fighters.target.x)).toBeGreaterThan(1);
    expect(field.fighters.target.z).toBeCloseTo(P + 2, 0);
    expect(field.fighters.beside.x).toBeGreaterThan(1.4);
    expect(field.fighters.beside.z).toBeCloseTo(P + 3, 0);
  });

  test("whoever stands right at its horns as it sets off is thrown aside too, not along the lane", () => {
    const m = monster("bull", { x: 0, z: P }, "close");
    const field = fieldWith("highlands3", [{ id: "close", at: { x: 0.05, z: P + 0.6 } }], m);
    const spec = moveOf("bull");
    stepTo(field, START + STEP_MS + MOVE_WINDUP_MS + spec.flightMs + 600);
    expect(field.fighters.close.hp).toBeLessThan(maxHp(LEVEL));
    expect(Math.abs(field.fighters.close.x)).toBeGreaterThan(1);
    expect(field.fighters.close.z).toBeCloseTo(P + 0.6, 0);
  });

  test("a fighter who steps out of the lane during the wind-up isn't hit", () => {
    const m = monster("bull", { x: 0, z: P }, "target");
    const field = fieldWith("highlands3", [{ id: "target", at: { x: 0, z: P + 2 } }], m);
    stepTo(field, START + STEP_MS);
    field.fighters.target.x = 2;
    stepTo(field, START + STEP_MS + MOVE_WINDUP_MS + moveOf("bull").flightMs + STEP_MS);
    expect(field.fighters.target.hp).toBe(maxHp(LEVEL));
  });

  test("a fighter who walks into the lane mid-charge is hit once", () => {
    const m = monster("bull", { x: 0, z: P }, "target");
    const field = fieldWith("highlands3", [{ id: "target", at: { x: 0, z: P + 2 } }, { id: "crosser", at: { x: 3, z: P + 4 } }], m);
    stepTo(field, START + STEP_MS);
    field.fighters.target.x = 3;
    stepTo(field, START + STEP_MS + MOVE_WINDUP_MS + 100);
    field.fighters.crosser.x = 0;
    const events = stepTo(field, START + STEP_MS + MOVE_WINDUP_MS + moveOf("bull").flightMs + STEP_MS);
    expect(ofKind(events, "hurt").filter((e) => e.fighter === "crosser")).toHaveLength(1);
  });

  test("a charge at the map's edge stops at the edge", () => {
    // Down the leg of the L, toward the bottom edge.
    const { maxZ } = PLAINS.highlands3.layout.edges;
    const m = monster("bull", { x: 6, z: maxZ - 3 }, "target");
    const field = fieldWith("highlands3", [{ id: "target", at: { x: 6, z: maxZ - 1 } }], m);
    stepTo(field, START + STEP_MS);
    expect(m.move?.to.z).toBeLessThanOrEqual(maxZ);
    stepTo(field, START + STEP_MS + MOVE_WINDUP_MS + moveOf("bull").flightMs + STEP_MS);
    expect(m.z).toBeLessThanOrEqual(maxZ);
  });

  test("its mark is a lane, and its body doesn't hurt on touch while it paws", () => {
    const lane = { kind: "charge" as const, from: { x: 0, z: P }, to: { x: 0, z: P + 5 } };
    expect(inMoveMark(lane, 0.75, { x: 0.7, z: P + 3 })).toBe(true);
    expect(inMoveMark(lane, 0.75, { x: 0.8, z: P + 3 })).toBe(false);
    const m = monster("bull", { x: 0, z: P }, "target");
    const field = fieldWith("highlands3", [{ id: "target", at: { x: 0, z: P + 0.5 } }], m);
    stepTo(field, START + STEP_MS);
    expect(m.move).not.toBeNull();
    stepTo(field, START + MOVE_WINDUP_MS);
    expect(field.fighters.target.hp).toBe(maxHp(LEVEL));
  });
});

describe("the hawk dives", () => {
  test("a perched hawk is hit by a swing, and takes off as it is struck", () => {
    const m = monster("hawk", { x: 0, z: 0 }, null);
    const field = fieldWith("highlands2", [{ id: "hitter", at: { x: 0, z: 1 } }], m);
    field.fighters.hitter.heading = Math.PI;
    field.fighters.hitter.input.attack = true;
    let hitAt: number | null = null;
    while (hitAt === null && field.now < START + 1000) {
      if (ofKind(advance(field, field.now + STEP_MS), "hit").length > 0) hitAt = field.now;
    }
    expect(hitAt).not.toBeNull();
    expect(m.chasing).toBe("hitter");
    expect(m.aloftSince).toBe(hitAt);
    expect(m.push).toBeNull();
  });

  test("after taking off it circles as long as it does between dives before its first one", () => {
    const spec = moveOf("hawk");
    const m = monster("hawk", { x: 0, z: 0 }, "target");
    const field = fieldWith("highlands2", [{ id: "target", at: { x: 0, z: 2 } }], m);
    advance(field, START + STEP_MS);
    const tookOff = START + STEP_MS;
    expect(m.aloftSince).toBe(tookOff);
    const circle = gapAfter(spec.gapMs, 7, tookOff) - (spec.lowMs ?? 0);
    expect(m.nextMoveAt).toBe(tookOff + circle);
    while (field.now + STEP_MS < tookOff + circle) {
      field.fighters.target.x = 0;
      field.fighters.target.z = 2;
      advance(field, field.now + STEP_MS);
    }
    expect(m.move ?? null).toBeNull();
    advance(field, field.now + STEP_MS);
    expect(m.move?.kind).toBe("charge");
  });

  test("a swing rewound to before takeoff that lands after it hurts the hawk but doesn't push it, so nothing slides it once it lands", () => {
    const m = monster("hawk", { x: 0, z: 0.9 }, "hitter", { aloftSince: START + 400, nextMoveAt: START + 60_000 });
    const field = fieldWith("highlands2", [{ id: "hitter", at: { x: 0, z: 1.9 } }], m);
    field.fighters.hitter.heading = Math.PI;
    field.fighters.hitter.rewind = 350;
    field.fighters.hitter.input.attack = true;
    const hits = ofKind(stepTo(field, START + 700), "hit");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].at).toBeGreaterThanOrEqual(START + 400);
    expect(m.hp).toBeLessThan(MONSTERS.hawk.hp);
    expect(m.push).toBeNull();
  });

  test("aloft, a swing hits it and stuns it in the air without pushing it or bringing it down, and standing under it doesn't hurt", () => {
    const m = monster("hawk", { x: 0, z: 0.9 }, "hitter", { aloftSince: START - TAKEOFF_MS, nextMoveAt: START + 60_000 });
    const field = fieldWith("highlands2", [{ id: "hitter", at: { x: 0, z: 1.6 } }, { id: "under", at: { x: 0, z: 0.9 } }], m);
    field.fighters.hitter.heading = Math.PI;
    field.fighters.hitter.input.attack = true;
    const events = stepTo(field, START + STEP_MS + HIT_AT_MS + STEP_MS);
    field.fighters.hitter.input.attack = false;
    expect(ofKind(events, "hit").length).toBeGreaterThan(0);
    expect(m.hp).toBeLessThan(MONSTERS.hawk.hp);
    expect(m.push).toBeNull();
    expect(m.aloftSince).toBe(START - TAKEOFF_MS);
    const stunnedTill = m.stunUntil;
    expect(stunnedTill).toBeGreaterThan(field.now + 4 * STEP_MS);
    const held = { x: m.x, z: m.z };
    stepTo(field, field.now + 4 * STEP_MS);
    expect({ x: m.x, z: m.z }).toEqual(held);
    stepTo(field, stunnedTill + 300);
    expect(distance(m, held)).toBeGreaterThan(0);
    expect(m.aloftSince).toBe(START - TAKEOFF_MS);
    expect(field.fighters.under.hp).toBe(maxHp(LEVEL));
  });

  test("Fan of Knives and an Arrow Rain volley hit a hawk in the air as they do one on the ground", () => {
    const fan = (aloft: boolean) => {
      const field = newField("highlands2", START, 3);
      addFighter(field, newFighter("r", { level: LEVEL, exp: 0 }, { x: 0, z: 0 }, START, undefined, {}, [], "rogue", [{ id: "fanofknives", level: 1 }]));
      field.monsters = [monster("hawk", { x: 0, z: 1 }, aloft ? "r" : null, aloft ? { aloftSince: START } : {})];
      field.respawns = [];
      field.bossAt = null;
      askCast(field, "r", "fanofknives", "cast", null);
      return ofKind(stepTo(field, START + TAKEOFF_MS - STEP_MS), "hit").length;
    };
    expect(fan(true)).toBeGreaterThan(0);
    expect(fan(false)).toBeGreaterThan(0);
    const rain = (aloft: boolean) => {
      const field = fieldWith("highlands2", [{ id: "archer", at: { x: -5, z: 0 } }], monster("hawk", { x: 0, z: 0 }, aloft ? "archer" : null, aloft ? { aloftSince: START, nextMoveAt: START + 60_000 } : {}));
      field.fighters.archer.volley = { x: 0, z: 0, at: START, every: 100, ticks: 3, landed: 0, radius: 1.5, share: 0.5 };
      return ofKind(stepTo(field, START + TAKEOFF_MS - STEP_MS), "hit").length;
    };
    expect(rain(true)).toBeGreaterThan(0);
    expect(rain(false)).toBeGreaterThan(0);
  });

  // Fable on #984: a strafe from inside a block goes nowhere and would set the hawk down in it.
  test("it never strafes from over a block: it waits until it is over open ground", () => {
    const block = PLAINS.highlands2.layout.blocks[0];
    const over = "minX" in block ? { x: (block.minX + block.maxX) / 2, z: (block.minZ + block.maxZ) / 2 } : { x: block.x, z: block.z };
    const m = monster("hawk", over, "target", { aloftSince: START - 1000, nextMoveAt: START });
    const field = fieldWith("highlands2", [{ id: "target", at: { x: over.x + 2, z: over.z } }], m);
    // Past its wait and in range, over the block: it starts nothing, only drifts on.
    for (let i = 0; i < 3; i++) {
      advance(field, field.now + STEP_MS);
      expect(isBlocked(PLAINS.highlands2.layout, m)).toBe(true);
      expect(m.move ?? null).toBeNull();
    }
    // Shown over open ground the same way, it strafes at once.
    const open = monster("hawk", { x: 0, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START });
    const clear = fieldWith("highlands2", [{ id: "target", at: { x: 2, z: 0 } }], open);
    advance(clear, clear.now + STEP_MS);
    expect(open.move?.kind).toBe("charge");
  });

  // Daniel, 19 Dec 2026 7:18am: "there's like swooping and attacking in a straight line instead of a circle, etc.".
  test("aloft, it hangs 2.4 units off whoever it chases on the side it is on, eyes on them, and doesn't circle round", () => {
    const m = monster("hawk", { x: ORBIT_RADIUS, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 60_000 });
    const field = fieldWith("highlands2", [{ id: "target", at: { x: 0, z: 0 } }], m);
    stepTo(field, START + 3000);
    expect(distance(m, field.fighters.target)).toBeCloseTo(moveOf("hawk").hover ?? 0, 1);
    expect(Math.abs(Math.atan2(m.z, m.x))).toBeLessThan(0.05);
    expect(Math.sin(m.heading)).toBeLessThan(-0.99);
    // They walk off: it keeps the same distance, on the same side, following.
    field.fighters.target.x = 0;
    field.fighters.target.z = 2;
    stepTo(field, START + 6000);
    expect(distance(m, field.fighters.target)).toBeCloseTo(moveOf("hawk").hover ?? 0, 1);
    expect(field.fighters.target.hp).toBe(maxHp(LEVEL));
  });

  // Daniel, 19 Dec 2026: "have more different flying patterns and attack patterns based on the monster's type".
  test("it strafes once nextMoveAt passes: hangs where it is through the wind-up, then a low pass in a straight line through the target and 0.6 on, hurting whoever it flies through and shoving them out of its path", () => {
    const m = monster("hawk", { x: ORBIT_RADIUS, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START });
    const field = fieldWith("highlands2", [{ id: "target", at: { x: 0, z: 0 } }, { id: "near", at: { x: 1, z: 0.6 } }, { id: "far", at: { x: 0, z: -1.3 } }], m);
    const spec = moveOf("hawk");
    expect(spec).toMatchObject({ kind: "charge", windupMs: 600, flightMs: 600, reach: 5, past: 0.6, radius: 0.75 });
    const began = START + STEP_MS;
    stepTo(field, began);
    expect(m.move).toMatchObject({ kind: "charge", at: began, from: { x: ORBIT_RADIUS, z: 0 } });
    const to = m.move?.to ?? { x: 0, z: 0 };
    expect(to.x).toBeCloseTo(-0.6);
    expect(to.z).toBeCloseTo(0);
    // The wind-up: it hangs in the air where it is, sinking to skim height, and nobody is hurt yet.
    stepTo(field, began + spec.windupMs);
    expect(m.x).toBeCloseTo(ORBIT_RADIUS);
    expect(hawkHeight(m, field.now)).toBeCloseTo(STRAFE_SKIM);
    expect(field.fighters.target.hp).toBe(maxHp(LEVEL));
    // It reaches the target 2.4 of its 3 units in, and hurts it as it passes.
    const hitTarget = ofKind(stepTo(field, began + spec.windupMs + 0.85 * spec.flightMs), "hurt").filter((hurt) => hurt.fighter === "target");
    expect(hitTarget).toHaveLength(1);
    expect(Math.abs(field.fighters.target.push?.z ?? 0)).toBeGreaterThan(Math.abs(field.fighters.target.push?.x ?? 0));
    const events = stepTo(field, began + spec.windupMs + spec.flightMs);
    expect(ofKind(events, "landed")).toEqual([{ kind: "landed", monster: 7, move: "charge", x: to.x, z: to.z, radius: spec.radius }]);
    expect(field.fighters.near.hp).toBeLessThan(maxHp(LEVEL));
    expect(field.fighters.near.z).toBeGreaterThan(0.6);
    expect(field.fighters.far.hp).toBe(maxHp(LEVEL));
    expect(m.aloftSince).toBeNull();
    expect(m.lowUntil).toBe(field.now + 2500);
    expect(m.nextMoveAt).toBe(field.now + gapAfter(spec.gapMs, 7, field.now));
    expect(m.x).toBeCloseTo(to.x);
    expect(m.z).toBeCloseTo(to.z);
  });

  test("its strafe never hurts a phone from before 19 Dec, which is sent no move for it and so draws no lane", () => {
    const m = monster("hawk", { x: ORBIT_RADIUS, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 500 });
    const field = fieldWith("highlands2", [{ id: "target", at: { x: 0, z: 0 } }, { id: "old", at: { x: 0.2, z: 0 } }], m);
    field.fighters.old.flyersBefore = true;
    stepTo(field, START + 500 + 1200);
    expect(field.fighters.target.hp).toBeLessThan(maxHp(LEVEL));
    expect(field.fighters.old.hp).toBe(maxHp(LEVEL));
  });

  test("taking off after a dive keeps the gap picked when it landed", () => {
    const m = monster("hawk", { x: ORBIT_RADIUS, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 500 });
    const field = fieldWith("highlands2", [{ id: "target", at: { x: 0, z: 0 } }], m);
    const spec = moveOf("hawk");
    stepTo(field, START + 500 + spec.windupMs + spec.flightMs);
    const landed = field.now;
    const deadline = landed + gapAfter(spec.gapMs, 7, landed);
    expect(m.nextMoveAt).toBe(deadline);
    field.fighters.target.x = 3;
    stepTo(field, landed + (spec.lowMs ?? 0) + STEP_MS);
    expect(m.aloftSince).not.toBeNull();
    expect(m.nextMoveAt).toBe(deadline);
  });

  test("low after a dive, a swing lands, a hit doesn't keep it down past lowUntil, and then it takes off again", () => {
    const m = monster("hawk", { x: 0, z: 0 }, "hitter", { aloftSince: null, lowUntil: START + 500, nextMoveAt: START + 60_000 });
    const field = fieldWith("highlands2", [{ id: "hitter", at: { x: 0, z: 1 } }], m);
    field.fighters.hitter.heading = Math.PI;
    field.fighters.hitter.input.attack = true;
    const events = stepTo(field, START + 450);
    expect(ofKind(events, "hit").length).toBeGreaterThan(0);
    expect(m.stunUntil).toBeGreaterThan(START + 500);
    expect(m.aloftSince ?? null).toBeNull();
    field.fighters.hitter.input.attack = false;
    stepTo(field, START + 500);
    expect(m.aloftSince).toBe(START + 500);
    expect("lowUntil" in m).toBe(false);
  });

  test("told to give up (its target 9 units off for 5 s), it lands and perches", () => {
    const m = monster("hawk", { x: -10.5, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 60_000 });
    const field = fieldWith("highlands2", [{ id: "target", at: { x: -1.5, z: 0 } }], m);
    while (field.now < START + 5200) {
      field.fighters.target.x = m.x + 9;
      field.fighters.target.z = m.z;
      advance(field, field.now + STEP_MS);
    }
    expect(m.chasing).toBeNull();
    expect(m.aloftSince).toBeNull();
  });

  test("after giving up it rests, then hops about on the ground as a hawk not yet hit does, and only a hit takes it up again", () => {
    const m = monster("hawk", { x: 0, z: 0 }, null, { aloftSince: null, restUntil: START + 1000, nextMoveAt: START + 60_000 });
    const field = fieldWith("highlands2", [{ id: "hitter", at: { x: 8, z: 8 } }], m);
    stepTo(field, START + 900);
    expect(m.x).toBe(0);
    expect(m.z).toBe(0);
    let hopped = false;
    while (field.now < START + 6000) {
      advance(field, field.now + STEP_MS);
      if (m.moving) hopped = true;
      expect(m.aloftSince ?? null).toBeNull();
    }
    expect(hopped).toBe(true);
    m.chasing = "hitter";
    advance(field, field.now + STEP_MS);
    expect(m.aloftSince).toBe(field.now);
  });

  test("when whoever it chases falls, it lands where it is", () => {
    const m = monster("hawk", { x: 1, z: 1 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 60_000 });
    const field = fieldWith("highlands2", [{ id: "target", at: { x: 0, z: 0 } }], m);
    field.fighters.target.dead = true;
    advance(field, START + STEP_MS);
    expect(m.chasing).toBeNull();
    expect(m.aloftSince).toBeNull();
    expect(m.moving).toBe(false);
  });

  test("outOfReach from the moment it takes off; a swing rewound to before then still lands", () => {
    expect(outOfReach({ aloftSince: 1000 }, 999)).toBe(false);
    expect(outOfReach({ aloftSince: 1000 }, 1000)).toBe(true);
    expect(outOfReach({ aloftSince: null }, 5000)).toBe(false);
    expect(outOfReach({}, 5000)).toBe(false);
    const m = monster("hawk", { x: 0, z: 0.9 }, "hitter", { aloftSince: START + 300 });
    const field = fieldWith("highlands2", [{ id: "hitter", at: { x: 0, z: 1.9 } }], m);
    field.fighters.hitter.heading = Math.PI;
    field.fighters.hitter.rewind = 200;
    field.fighters.hitter.input.attack = true;
    const events = stepTo(field, START + 450);
    expect(ofKind(events, "hit").length).toBeGreaterThan(0);
  });

  test("a swing landing just after the hawk lands hits it, rewound to while it was still diving or not", () => {
    const spec = moveOf("hawk");
    const swingAt = (rewind: number, landsAt: (hitFrame: number) => number) => {
      const probe = fieldWith("highlands2", [{ id: "hitter", at: { x: 0, z: 1.9 } }], monster("hawk", { x: 0, z: 0.9 }, null, { nextMoveAt: START + 60_000 }));
      probe.fighters.hitter.heading = Math.PI;
      probe.fighters.hitter.input.attack = true;
      const hitFrame = ofKind(stepTo(probe, START + 2000), "hit")[0].at;
      const landing = landsAt(hitFrame);
      const diveAt = landing - spec.windupMs - spec.flightMs;
      const m = monster("hawk", { x: 0, z: 0.9 }, "hitter", { aloftSince: START - 1000, move: { kind: "charge", at: diveAt, from: { x: 0, z: 0.9 }, to: { x: 0, z: 0.9 } }, nextMoveAt: START + 60_000 });
      const field = fieldWith("highlands2", [{ id: "hitter", at: { x: 0, z: 1.9 } }], m);
      field.fighters.hitter.heading = Math.PI;
      field.fighters.hitter.rewind = rewind;
      field.fighters.hitter.input.attack = true;
      const hits = ofKind(stepTo(field, hitFrame), "hit");
      return { hits, landing, hitFrame, m };
    };
    const rewound = swingAt(200, (hitFrame) => hitFrame - STEP_MS);
    expect(rewound.landing).toBeLessThan(rewound.hitFrame);
    expect(rewound.m.aloftSince ?? null).toBeNull();
    expect(rewound.hits).toHaveLength(1);
    expect(swingAt(0, (hitFrame) => hitFrame - STEP_MS).hits).toHaveLength(1);
  });

  test("a dive whose target falls mid-flight ends where the hawk is: no landing at the old mark, nobody standing there hurt", () => {
    const spec = moveOf("hawk");
    const mark = { x: 0, z: 0 };
    const m = monster("hawk", { x: 4, z: 0 }, "target", { aloftSince: START - 1000, move: { kind: "charge", at: START, from: { x: 4, z: 0 }, to: mark }, nextMoveAt: START + 60_000 });
    const field = fieldWith("highlands2", [{ id: "target", at: { x: 6, z: 0 } }, { id: "bystander", at: mark }], m);
    field.fighters.bystander.input.attack = false;
    stepTo(field, START + spec.windupMs + STEP_MS);
    const cutAt = { x: m.x, z: m.z };
    expect(cutAt.x).toBeLessThan(4);
    field.fighters.target.dead = true;
    const hp = field.fighters.bystander.hp;
    const cancelled = stepTo(field, START + spec.windupMs + 2 * STEP_MS);
    expect(m.move ?? null).toBeNull();
    expect({ x: m.x, z: m.z }).toEqual(cutAt);
    const events = [...cancelled, ...stepTo(field, START + spec.windupMs + spec.flightMs + 1000)];
    expect(m.aloftSince ?? null).toBeNull();
    expect(ofKind(events, "landed")).toHaveLength(0);
    expect(m.x).toBeGreaterThan(1);
    expect(field.fighters.bystander.hp).toBe(hp);
  });

  test("a dive whose target falls ends even when it chases someone else by then", () => {
    const spec = moveOf("hawk");
    const mark = { x: 0, z: 0 };
    const m = monster("hawk", { x: 4, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 60_000 });
    const field = fieldWith("highlands2", [{ id: "target", at: mark }, { id: "other", at: { x: 8, z: 0 } }, { id: "bystander", at: { x: 0.3, z: 0 } }], m);
    m.nextMoveAt = START;
    advance(field, START + STEP_MS);
    expect(m.move?.kind).toBe("charge");
    stepTo(field, field.now + spec.windupMs);
    field.fighters.target.dead = true;
    m.chasing = "other";
    const hp = field.fighters.bystander.hp;
    const events = stepTo(field, START + spec.windupMs + spec.flightMs + 1000);
    expect(ofKind(events, "landed")).toHaveLength(0);
    expect(field.fighters.bystander.hp).toBe(hp);
  });

  test("a swing aimed after the hawk landed stuns it even when the room's wider rewind still reaches back to its flight", () => {
    const lead = 3 * STEP_MS;
    const probe = fieldWith("highlands2", [{ id: "hitter", at: { x: 0, z: 1.9 } }], monster("hawk", { x: 0, z: 0.9 }, null, { nextMoveAt: START + 60_000 }));
    probe.fighters.hitter.heading = Math.PI;
    probe.fighters.hitter.lead = lead;
    probe.fighters.hitter.input.attack = true;
    const hitFrame = ofKind(stepTo(probe, START + 2000), "hit")[0].at;
    const m = monster("hawk", { x: 0, z: 0.9 }, null, { nextMoveAt: START + 60_000, lowUntil: hitFrame + 1000 });
    const field = fieldWith("highlands2", [{ id: "hitter", at: { x: 0, z: 1.9 } }], m);
    field.fighters.hitter.heading = Math.PI;
    field.fighters.hitter.rewind = 6 * STEP_MS;
    field.fighters.hitter.lead = lead;
    field.fighters.hitter.input.attack = true;
    stepTo(field, hitFrame - 4 * STEP_MS);
    field.trail[field.trail.length - 1].aloft = new Set([m.id]);
    const hits = ofKind(stepTo(field, hitFrame), "hit");
    expect(hits).toHaveLength(1);
    expect(m.stunUntil).toBeGreaterThan(hitFrame);
    expect(m.push).not.toBeNull();
  });

  test("a late touch report only counts contact while the hawk was on the ground", () => {
    const touchedOnlyAloft = (aloft: boolean) => {
      const m = monster("hawk", { x: 0, z: 0 }, null, { nextMoveAt: START + 60_000 });
      const field = fieldWith("highlands2", [{ id: "toucher", at: { x: 5, z: 0 } }], m);
      const f = field.fighters.toucher;
      f.reportsTouch = true;
      f.guardUntil = 0;
      stepTo(field, START + 5 * STEP_MS);
      for (const t of field.trail.slice(-3, -1)) {
        t.fighters.set("toucher", { x: 0, z: 0.3 });
        if (aloft) t.aloft = new Set([m.id]);
      }
      f.rewind = 0;
      f.reported = m.id;
      const hp = f.hp;
      advance(field, field.now + STEP_MS);
      return f.hp < hp;
    };
    expect(touchedOnlyAloft(false)).toBe(true);
    expect(touchedOnlyAloft(true)).toBe(false);
  });

  test("a dive ends when its target leaves the room, even if the same person joins again at once", () => {
    const spec = moveOf("hawk");
    const mark = { x: 0, z: 0 };
    const m = monster("hawk", { x: 4, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START });
    const field = fieldWith("highlands2", [{ id: "target", at: mark }, { id: "bystander", at: { x: 0.3, z: 0 } }], m);
    advance(field, START + STEP_MS);
    expect(m.move?.kind).toBe("charge");
    stepTo(field, field.now + spec.windupMs);
    removeFighter(field, "target");
    expect(m.move ?? null).toBeNull();
    expect(m.aloftSince ?? null).toBeNull();
    addFighter(field, newFighter("target", { level: LEVEL, exp: 0 }, mark, field.now));
    const hp = field.fighters.bystander.hp;
    const events = stepTo(field, START + spec.windupMs + spec.flightMs + 1000);
    expect(ofKind(events, "landed")).toHaveLength(0);
    expect(field.fighters.bystander.hp).toBe(hp);
    expect(field.fighters.target.hp).toBe(maxHp(LEVEL));
  });

  test("a dive goes on to its own mark when the fighter it has since turned on falls", () => {
    const spec = moveOf("hawk");
    const mark = { x: 0, z: 0 };
    const m = monster("hawk", { x: 4, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START });
    const field = fieldWith("highlands2", [{ id: "target", at: mark }, { id: "other", at: { x: 8, z: 0 } }], m);
    advance(field, START + STEP_MS);
    expect(m.move?.kind).toBe("charge");
    stepTo(field, field.now + spec.windupMs);
    m.chasing = "other";
    field.fighters.other.dead = true;
    const events = stepTo(field, START + spec.windupMs + spec.flightMs + 2 * STEP_MS);
    expect(ofKind(events, "landed")).toHaveLength(1);
    expect(field.fighters.target.hp).toBeLessThan(maxHp(LEVEL));
  });

  test("a rewound swing on a hawk that took off and came down before it resolved hurts and stuns it, but doesn't push it", () => {
    const probe = fieldWith("highlands2", [{ id: "hitter", at: { x: 0, z: 1.9 } }], monster("hawk", { x: 0, z: 0.9 }, null, { nextMoveAt: START + 60_000 }));
    probe.fighters.hitter.heading = Math.PI;
    probe.fighters.hitter.input.attack = true;
    const hitFrame = ofKind(stepTo(probe, START + 2000), "hit")[0].at;
    const swing = (aloftBetween: boolean) => {
      const m = monster("hawk", { x: 0, z: 0.9 }, null, { nextMoveAt: START + 60_000, lowUntil: hitFrame + 1000 });
      const field = fieldWith("highlands2", [{ id: "hitter", at: { x: 0, z: 1.9 } }], m);
      field.fighters.hitter.heading = Math.PI;
      field.fighters.hitter.rewind = 6 * STEP_MS;
      field.fighters.hitter.input.attack = true;
      stepTo(field, hitFrame - 3 * STEP_MS);
      if (aloftBetween) field.trail[field.trail.length - 1].aloft = new Set([m.id]);
      const hits = ofKind(stepTo(field, hitFrame), "hit");
      return { hits, m };
    };
    const grounded = swing(false);
    expect(grounded.hits).toHaveLength(1);
    expect(grounded.m.stunUntil).toBeGreaterThan(hitFrame);
    expect(grounded.m.push).not.toBeNull();
    const hopped = swing(true);
    expect(hopped.hits).toHaveLength(1);
    expect(hopped.m.hp).toBeLessThan(MONSTERS.hawk.hp);
    expect(hopped.m.stunUntil).toBeGreaterThan(hitFrame);
    expect(hopped.m.push).toBeNull();
    expect(hopped.m.x).toBe(0);
    expect(hopped.m.z).toBe(0.9);
  });

  test("how high a phone draws it: rising over TAKEOFF_MS, at HAWK_HIGH while circling, coming down through the dive", () => {
    const spec = moveOf("hawk");
    expect(hawkHeight({ kind: "hawk", aloftSince: null }, 0)).toBe(0);
    expect(hawkHeight({ kind: "hawk", aloftSince: 1000 }, 1000 + TAKEOFF_MS / 2)).toBeCloseTo(HAWK_HIGH / 2);
    expect(hawkHeight({ kind: "hawk", aloftSince: 1000 }, 5000)).toBe(HAWK_HIGH);
    const move = { kind: "dive" as const, at: 1000, from: { x: 0, z: 0 }, to: { x: 1, z: 0 } };
    expect(hawkHeight({ kind: "hawk", aloftSince: 500, move }, 1000 + spec.windupMs)).toBe(HAWK_HIGH);
    expect(hawkHeight({ kind: "hawk", aloftSince: 500, move }, 1000 + spec.windupMs + spec.flightMs)).toBe(0);
    expect(hawkHeight({ kind: "boar", aloftSince: 500 }, 5000)).toBe(0);
  });

  test("the room tells phones when it took off and when its low window ends", () => {
    const aloft = monster("hawk", { x: 0, z: 0 }, "a", { aloftSince: 1234 });
    expect(seenMonster(aloft)).toMatchObject({ aloftSince: 1234 });
    expect(seenMonster(aloft).lowUntil).toBeUndefined();
    const low = monster("hawk", { x: 0, z: 0 }, "a", { aloftSince: null, lowUntil: 4321 });
    expect(seenMonster(low)).toMatchObject({ lowUntil: 4321 });
    expect("aloftSince" in seenMonster(low)).toBe(false);
    const state = filterStateFor("2.17.0", { t: "state", now: 0, fighters: [], monsters: [seenMonster(aloft)], events: [] }, new Map([[7, "hawk"]]));
    expect(state.monsters[0]).toMatchObject({ aloftSince: 1234 });
  });
});

describe("the bull and the trees", () => {
  test("a charge that starts against a trunk and heads into it stops there, and one heading away runs free", () => {
    const trunk = PLAINS.highlands3.trees.find((t) => t.x === 10.6 && t.z === -0.2);
    expect(trunk).toBeDefined();
    const against = { x: 10.6 - TREE_TRUNK, z: -0.2 };
    expect(reachPastTrees(against, 1, 0, 5, "highlands3")).toBeCloseTo(0, 9);
    expect(reachPastTrees(against, -1, 0, 5, "highlands3")).toBe(5);
    expect(reachPastTrees({ x: 7.8, z: -0.2 }, 1, 0, 5, "highlands3")).toBeCloseTo(10.6 - TREE_TRUNK - 7.8, 9);
    const spec = moveOf("bull");
    const m = monster("bull", against, "target", { nextMoveAt: START });
    const field = fieldWith("highlands3", [{ id: "target", at: { x: 11.4, z: -0.2 } }], m);
    const events = stepTo(field, START + STEP_MS + spec.windupMs + spec.flightMs);
    expect(ofKind(events, "landed").map((e) => e.move)).toEqual(["charge"]);
    expect(m.x).toBeLessThanOrEqual(10.6 - TREE_TRUNK + 1e-9);
    expect(ofKind(events, "hurt").filter((e) => e.fighter === "target")).toHaveLength(0);
  });
});

describe("the Highlands and the fence along the top", () => {
  test("a charge toward the top stops at the bound", () => {
    const spec = moveOf("bull");
    const m = monster("bull", { x: 0, z: -4 }, "target", { nextMoveAt: START });
    const field = fieldWith("highlands3", [{ id: "target", at: { x: 0, z: FIELD_TOP } }], m);
    advance(field, START + STEP_MS);
    expect(m.move?.kind).toBe("charge");
    expect(m.move?.to.z).toBeCloseTo(FIELD_TOP, 9);
    for (let t = 0; t < spec.windupMs + spec.flightMs + 600; t += STEP_MS) {
      advance(field, field.now + STEP_MS);
      expect(m.z).toBeGreaterThanOrEqual(FIELD_TOP);
    }
    expect(m.z).toBeCloseTo(FIELD_TOP, 9);
  });

  test("a dive at someone past the bound lands on the bound", () => {
    const spec = moveOf("hawk");
    const m = monster("hawk", { x: 0, z: FIELD_TOP + 2 }, "target", { aloftSince: START - 1000, nextMoveAt: START });
    const field = fieldWith("highlands2", [{ id: "target", at: { x: 0, z: FIELD_TOP } }], m);
    field.fighters.target.z = FIELD_TOP - 1.5;
    advance(field, START + STEP_MS);
    expect(m.move?.kind).toBe("charge");
    expect(m.move?.to.z).toBeCloseTo(FIELD_TOP, 9);
    const landed = ofKind(stepTo(field, START + STEP_MS + spec.windupMs + spec.flightMs), "landed");
    expect(landed).toHaveLength(1);
    expect(landed[0].z).toBeGreaterThanOrEqual(FIELD_TOP);
    expect(m.z).toBeGreaterThanOrEqual(FIELD_TOP);
  });

  test("every Highlands gate, the signpost and the start stand in front of the fence", () => {
    for (const map of HIGHLANDS) {
      const spec = PLAINS[map];
      for (const spot of [...spec.portals, spec.start, ...(spec.signpost ? [spec.signpost] : []), ...(spec.shut ? [spec.shut] : [])]) expect(spot.z, map).toBeGreaterThanOrEqual(-7.4);
    }
  });
});

describe("The Highlands 2's branch gate", () => {
  test("it leads to The Ruins 1 at any level, from the south end of the crossroads, and nothing is shut there", () => {
    const gate = PLAINS.highlands2.portals.find((p) => p.to === "ruins1");
    if (!gate) throw new Error("The Highlands 2 has a gate to The Ruins 1");
    expect(gate).toMatchObject({ side: "S", title: "The Ruins 1" });
    expect(PLAINS.highlands2.shut).toBeUndefined();
    expect(portalAt("highlands2", gate)).toMatchObject({ to: "ruins1", title: "The Ruins 1" });
    expect(shutGateAt("highlands2", gate)).toBeNull();
    const field = fieldWith("highlands2", [{ id: "me", at: { x: gate.x, z: gate.z } }], null);
    field.fighters.me.level = 1;
    const events = stepTo(field, START + 5000);
    expect(ofKind(events, "portal")[0]).toMatchObject({ fighter: "me", to: "ruins1" });
    expect(PORTAL_STAND_MS).toBeLessThan(5000);
    for (const tree of PLAINS.highlands2.trees) expect(distance(tree, gate)).toBeGreaterThanOrEqual(2.2);
  });

  test("\"ruins\" alone is still not a map, a place or a room", () => {
    expect(isPlainsMap("ruins")).toBe(false);
    expect(isPlace("ruins")).toBe(false);
    expect(parseRoomPath("/rooms/ruins/1")).toBeNull();
    expect(parseRoomPath("/rooms/ruins1/1")).toEqual({ map: "ruins1", copy: 1 });
  });
});

/** Quests that pay the same as the one before them: the 30% cuts of 15 and 23 Dec, rounded down, made them equal. */
const SAME_COINS = new Set(["tusks-and-antlers", "the-hills-are-alive", "hawkeye"]);

describe("Highlands quests and spoils", () => {
  test("three quests on each signpost, each after the one before, coins never falling along it and more all told each map", () => {
    for (const map of HIGHLANDS) {
      const ids = questsOn(map);
      expect(ids).toHaveLength(3);
      expect(questBefore(ids[0])).toBeNull();
      for (let i = 1; i < ids.length; i++) {
        expect(questBefore(ids[i])).toBe(ids[i - 1]);
        if (SAME_COINS.has(ids[i])) expect(QUESTS[ids[i]].coins, ids[i]).toBe(QUESTS[ids[i - 1]].coins);
        else expect(QUESTS[ids[i]].coins, ids[i]).toBeGreaterThan(QUESTS[ids[i - 1]].coins);
        expect(questExp(ids[i])).toBeGreaterThan(questExp(ids[i - 1]));
        for (const [kind, count] of questTargets(ids[i])) expect(count).toBeGreaterThan(questTargets(ids[i - 1]).find(([k]) => k === kind)?.[1] ?? Infinity);
      }
      for (const id of ids) expect(new Set(questTargets(id).map(([kind]) => kind))).toEqual(new Set(PLAINS[map].monsters));
    }
    expect(HIGHLANDS.map((map) => questsOn(map).map((id) => QUESTS[id].coins))).toEqual([
      [2, 2, 2],
      [2, 2, 3],
      [2, 3, 4],
    ]);
    expect(questExp("oh-deer")).toBeGreaterThan(questExp("monkey-business"));
    expect(questExp("boar-hunt")).toBeGreaterThan(questExp("oh-deer"));
    expect(questExp("seeing-red")).toBeGreaterThan(questExp("boar-hunt"));
    expect(questGoal("oh-deer")).toBe("Beat 10 deer and 5 boars in The Highlands 1");
    expect(questGoal("top-of-the-world")).toBe("Beat 32 hawks and 16 bulls in The Highlands 3");
  });

  test("a quest counts only kills saved in its own map", () => {
    const started = { "boar-hunt": { kills: 0, acceptedAt: 0 } };
    expect(questsAfterKills(started, { boar: 3 }, undefined, "highlands1").quests).toEqual(started);
    expect(questsAfterKills(started, { boar: 3 }, undefined, "highlands2").quests["boar-hunt"]).toMatchObject({ kills: 3 });
  });

  test("four new 1-coin spoils (Lv. 18-27, under 30), and Convex keeps a map's own kills only", () => {
    expect(KINDS.map((kind) => MONSTERS[kind].spoil.id)).toEqual(["antler", "boar-tusk", "hawk-feather", "bull-horn"]);
    for (const kind of KINDS) {
      const id = MONSTERS[kind].spoil.id;
      expect(isSpoilId(id)).toBe(true);
      expect(spoilPrice(id)).toBe(1);
      expect(MONSTERS[kind].spoil.chance).toBe(0.025);
    }
    const saved = { level: 24, exp: 0, credit: 30, creditAt: START, batch: 0 };
    const after = acceptClaim("highlands3", saved, { batch: 1, exp: 400, kills: 5, killsBy: { hawk: 3, bull: 1, deer: 1 }, spoils: { "bull-horn": 1 }, died: false }, START);
    expect(after.killsBy).toEqual({ hawk: 3, bull: 1 });
    // The map's best kill is its boss's, the Giant Bull, as The Plains 3's is the Giant Snail's: its EXP before 10 Dec
    // (960), kept as the ceiling while rooms on the old numbers finish (LEGACY_EXP_PER_KILL).
    expect(acceptClaim("highlands3", saved, { batch: 1, exp: 99_999, kills: 2, spoils: {}, died: false }, START).gained).toBe(2 * Math.max(MONSTERS["giant-bull"].exp, 960));
  });
});

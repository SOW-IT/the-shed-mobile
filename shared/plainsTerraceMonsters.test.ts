import { describe, expect, test } from "vitest";
import { addFighter, advance, crossLanes, fanMarks, gaitPace, gaitTilt, inBounds, MONSTERS, newField, newFighter, PLAINS, questsOn, STEP_MS, sweepAim, TOUCH_RANGE, type Field, type FieldEvent, type Monster, type MonsterKind, type PlainsMap } from "./plains";
import { isBlocked } from "./plainsGround";
import { WALK_SPEED } from "./world";

type Spot = { x: number; z: number };
const T0 = 1_000_000;
const moveOf = (kind: MonsterKind) => {
  const { move } = MONSTERS[kind];
  if (!move) throw new Error(`${kind} has no move`);
  return move;
};
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
// Open ground on each map, clear of walls, water and trees for 4 units round.
const OPEN: Record<"terraces1" | "terraces2" | "terraces3" | "terraces4", Spot> = { terraces1: { x: -2, z: 5 }, terraces2: { x: 0.5, z: 5 }, terraces3: { x: 6, z: 5 }, terraces4: { x: 0, z: 1.5 } };

const fieldOn = (map: PlainsMap, kind: MonsterKind, at: Spot, me: Spot): { field: Field; m: Monster } => {
  const field = newField(map, T0, 11);
  addFighter(field, newFighter("me", { level: 42, exp: 0 }, me, T0));
  const m: Monster = { id: 100, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: 10_000_000, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: { me: 1 }, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity };
  field.monsters = [m];
  field.respawns = [];
  field.owed = [];
  return { field, m };
};
/** Runs the field for `ms`, holding the fighter where `stand` says (their own spot unless given), and healed. */
const run = (field: Field, ms: number, stand?: (now: number) => Spot, seen?: (m: Monster) => void) => {
  const hurt: number[] = [];
  const events: FieldEvent[] = [];
  const held = { x: field.fighters.me.x, z: field.fighters.me.z };
  for (let t = 0; t < ms; t += STEP_MS) {
    Object.assign(field.fighters.me, stand?.(field.now) ?? held, { hp: 1000, dead: false, push: null });
    const now = advance(field, field.now + STEP_MS);
    events.push(...now);
    if (now.some((e) => e.kind === "hurt")) hurt.push(field.now);
    field.respawns = [];
    field.owed = [];
    seen?.(field.monsters[0]);
  }
  return { hurt, events };
};
/** One attack, begun now, on someone standing `off` from the monster; no other attack follows in time. */
const attack = (map: keyof typeof OPEN, kind: MonsterKind, aim: Spot, stand: Spot | ((now: number) => Spot), ms = 7000) => {
  const at = OPEN[map];
  const spec = moveOf(kind);
  const place = (p: Spot) => ({ x: at.x + p.x, z: at.z + p.z });
  const where = typeof stand === "function" ? stand : () => place(stand);
  const { field, m } = fieldOn(map, kind, at, where(T0));
  m.move = { kind: spec.kind, at: T0, from: at, to: place(aim) };
  m.trampled = [];
  return run(field, Math.min(ms, spec.windupMs + spec.flightMs + STEP_MS), where);
};

test("the four maps hold their kinds, two of the first to one of the last, and three quests each", () => {
  expect(PLAINS.terraces1.monsters).toEqual(["stone-golem", "blossom-hare", "blossom-hare", "stray-kite"]);
  expect(PLAINS.terraces2.monsters).toEqual(["lantern-keeper", "stray-kite", "drum-panda"]);
  expect(PLAINS.terraces3.monsters).toEqual(["drum-panda", "drum-panda", "drum-panda", "drum-panda", "tile-gecko", "tile-gecko", "paper-parasol"]);
  expect(PLAINS.terraces4.monsters).toEqual(["petal-mantis", "petal-mantis", "petal-mantis", "petal-mantis", "tile-gecko", "tile-gecko", "dango"]);
  for (const map of ["terraces1", "terraces2", "terraces3", "terraces4"] as const) expect(questsOn(map)).toHaveLength(3);
});

test("the blossom hare thumps, then springs away from whoever it thumped at", () => {
  const at = OPEN.terraces1;
  const { field, m } = fieldOn("terraces1", "blossom-hare", at, { x: at.x + 1.2, z: at.z });
  m.stompAt = T0;
  const { hurt } = run(field, 1000 + 2 * STEP_MS);
  expect(hurt).toHaveLength(1);
  run(field, 500);
  expect(gap(field.monsters[0], field.fighters.me)).toBeGreaterThan(3);
});

describe("the stray kite", () => {
  test("never leaves its string, and whoever is past the end of it is safe until it gives up", () => {
    const post = OPEN.terraces2;
    const { field } = fieldOn("terraces2", "stray-kite", post, { x: post.x - 5.9, z: post.z });
    let far = 0;
    const { hurt } = run(field, 12_000, undefined, (m) => (far = Math.max(far, gap(m, post))));
    expect(hurt).toEqual([]);
    expect(far).toBeGreaterThan(4);
    expect(far).toBeLessThanOrEqual(5.01);
    expect(field.monsters[0].chasing).toBeNull();
  });

  test("swoops at someone in reach, then is snapped back towards its post", () => {
    const post = OPEN.terraces2;
    const { field, m } = fieldOn("terraces2", "stray-kite", post, { x: post.x + 3, z: post.z });
    m.nextMoveAt = T0;
    const { hurt } = run(field, 1500);
    expect(hurt).toHaveLength(1);
    run(field, 400);
    expect(gap(field.monsters[0], post)).toBeLessThan(2);
  });

  test("a hard knock doesn't break the string", () => {
    const post = OPEN.terraces2;
    const { field, m } = fieldOn("terraces2", "stray-kite", post, { x: post.x - 5, z: post.z });
    m.post = { ...post };
    m.push = { x: 1, z: 0, speed: 12, left: 9, wait: 0 };
    let far = 0;
    run(field, 1500, undefined, (it) => (far = Math.max(far, gap(it, post))));
    expect(far).toBeLessThanOrEqual(5.01);
  });
});

describe("the lantern keeper's flame", () => {
  const spec = moveOf("lantern-keeper");
  const { x, z } = OPEN.terraces2;
  const move = { at: T0, from: { x, z }, to: { x: x + spec.reach, z } };
  test("burns someone who stands still, once", () => {
    expect(attack("terraces2", "lantern-keeper", { x: spec.reach, z: 0 }, { x: 2, z: 0 }).hurt).toHaveLength(1);
  });

  test("never catches someone walking round ahead of it, at less than walking pace", () => {
    const ahead = (now: number): Spot => {
      const aim = sweepAim(move, spec, now);
      const angle = Math.atan2(aim.x - x, aim.z - z) - 0.7;
      return { x: x + 2 * Math.sin(angle), z: z + 2 * Math.cos(angle) };
    };
    expect(attack("terraces2", "lantern-keeper", { x: spec.reach, z: 0 }, ahead).hurt).toEqual([]);
    expect((2 * (spec.turn ?? 0)) / (spec.flightMs / 1000)).toBeLessThan(2.2);
  });

  test("turns clockwise on screen: from the right, down towards you", () => {
    expect(sweepAim(move, spec, T0 + spec.windupMs + 500).z).toBeGreaterThan(z);
  });
});

test("the drum panda's beats: a ring, then a band. Step in after the first and both miss; stand still and one lands", () => {
  const at = OPEN.terraces3;
  const beats = (first: number, second: number) => {
    const { field, m } = fieldOn("terraces3", "drum-panda", at, { x: at.x + first, z: at.z });
    m.stompAt = T0;
    return run(field, 2100 + 2 * STEP_MS, (now) => ({ x: at.x + (now < T0 + 1100 + STEP_MS ? first : second), z: at.z })).hurt.length;
  };
  expect(beats(1.5, 1.5)).toBe(1);
  expect(beats(3, 3)).toBe(1);
  expect(beats(3, 1.5)).toBe(0);
  expect(beats(1.5, 3)).toBe(2);
});

describe("the tile gecko", () => {
  test("three tiles in a fan: each hits, and between them is safe", () => {
    const angled = (angle: number, far: number) => ({ x: far * Math.sin(angle), z: far * Math.cos(angle) });
    const aim = Math.PI / 2;
    const at = OPEN.terraces4;
    const spec = moveOf("tile-gecko");
    for (const far of [2.5, 4]) {
      expect(fanMarks(spec, { from: at, to: { x: at.x + far, z: at.z } }, "terraces4")).toHaveLength(3);
      for (const off of [-0.75, 0, 0.75]) expect(attack("terraces4", "tile-gecko", { x: far, z: 0 }, angled(aim + off, far)).hurt, `${far} ${off}`).toHaveLength(1);
      for (const off of [-0.375, 0.375]) expect(attack("terraces4", "tile-gecko", { x: far, z: 0 }, angled(aim + off, far)).hurt, `${far} ${off}`).toEqual([]);
    }
  });

  test("a tile whose ring falls off the map as phones are sent it hits nobody", () => {
    const from = { x: 12.7955, z: 2 };
    const to = { x: 12.7955, z: 4.5 };
    const spec = moveOf("tile-gecko");
    const off = { x: from.x + 2.5 * Math.sin(0.75), z: from.z + 2.5 * Math.cos(0.75) };
    const sent = (p: Spot) => ({ x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 });
    expect(fanMarks(spec, { from, to }, "terraces4").some((mark) => gap(mark, off) < 0.01)).toBe(true);
    expect(fanMarks(spec, { from: sent(from), to: sent(to) }, "terraces4").some((mark) => gap(mark, off) < 0.1)).toBe(false);
    const { field, m } = fieldOn("terraces4", "tile-gecko", from, off);
    m.move = { kind: spec.kind, at: T0, from, to };
    expect(run(field, spec.windupMs + spec.flightMs + STEP_MS).hurt).toEqual([]);
  });

  test("flicks at someone right beside it, who can step out of the fan half a second late", () => {
    const { field } = fieldOn("terraces4", "tile-gecko", OPEN.terraces4, { x: OPEN.terraces4.x + TOUCH_RANGE, z: OPEN.terraces4.z });
    let flicked = false;
    run(field, 10_000, undefined, (m) => {
      flicked ||= m.move?.kind === "fan";
    });
    expect(flicked).toBe(true);

    const at = OPEN.terraces4;
    const walkedBack = (now: number) => ({ x: at.x + TOUCH_RANGE + (WALK_SPEED * Math.max(0, now - T0 - 500)) / 1000, z: at.z });
    // The three rings fall round your own spot: stood in, they hit; a step straight back is out of them all.
    expect(attack("terraces4", "tile-gecko", { x: TOUCH_RANGE, z: 0 }, { x: TOUCH_RANGE, z: 0 }).hurt).toHaveLength(1);
    expect(attack("terraces4", "tile-gecko", { x: TOUCH_RANGE, z: 0 }, walkedBack).hurt).toEqual([]);
  });

  test("runs straight over a terrace wall, but flicks nothing off the top of one", () => {
    const from = { x: 6, z: -4 };
    const me = { x: 6, z: 4 };
    const { field } = fieldOn("terraces3", "tile-gecko", from, me);
    let crossed = false;
    run(field, 12_000, undefined, (m) => {
      const on = isBlocked(PLAINS.terraces3.layout, m);
      crossed ||= on;
      if (on) expect(m.move ?? null).toBeNull();
    });
    expect(crossed).toBe(true);
  });
});

test("the petal mantis's cuts make an X: its arms hit, and in front, behind and either side are safe", () => {
  const spec = moveOf("petal-mantis");
  const at = OPEN.terraces4;
  const aim = { x: 3, z: 0 };
  expect(crossLanes(spec, { from: at, to: { x: at.x + 3, z: at.z } })).toHaveLength(2);
  for (const [x, z] of [[0, 0], [1.2, 1.2], [-1.2, 1.2], [1.2, -1.2], [-1.2, -1.2]]) expect(attack("terraces4", "petal-mantis", aim, { x: 3 + x, z }).hurt, `${x},${z}`).toHaveLength(1);
  for (const [x, z] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) expect(attack("terraces4", "petal-mantis", aim, { x: 3 + x, z }).hurt, `${x},${z}`).toEqual([]);
});

test.each([
  { kind: "drum-panda", most: 8, rocksAs: "walks" },
  { kind: "petal-mantis", most: 6, rocksAs: "stands" },
] as const)("the $kind rocks to both sides while it $rocksAs, and is level the rest of the time", ({ kind, most, rocksAs }) => {
  const looks = Array.from({ length: 500 }, (_, n) => T0 + n * 10).map((now) => ({ walks: gaitPace(kind, 3, now) > 0, tilt: gaitTilt(kind, 3, now) }));
  const rocking = looks.filter(({ walks }) => walks === (rocksAs === "walks")).map(({ tilt }) => tilt);
  const level = looks.filter(({ walks }) => walks !== (rocksAs === "walks")).map(({ tilt }) => tilt);
  expect(Math.max(...rocking)).toBeCloseTo(most, 1);
  expect(Math.min(...rocking)).toBeCloseTo(-most, 1);
  expect(level.length).toBeGreaterThan(0);
  expect(level.every((tilt) => tilt === 0)).toBe(true);
});

test("the spots these tests stand on are open ground", () => {
  for (const [map, at] of Object.entries(OPEN)) expect(inBounds(at, map as PlainsMap), map).toEqual(at);
});

import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { CURVED } from "../test/plainsCurvedMap";
import { addFighter, advance, inBounds, moveTo, newField, newFighter, PLAINS, steer, STEP_MS, walkSpeed, walkToward, type PlainsMap } from "./plains";
import { smoothLoop } from "./plainsCurve";
import { canWalk, clearWay, glide, groundShare, isBlocked, isClearBy, outOfBlocks, reachPastBlocks, wayRound } from "./plainsGround";
import { drawnLayout, type Block, type MapLayout, type Spot } from "./plainsLayout";

const MAP: PlainsMap = "ruins3";
const { layout, at } = CURVED;
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const onMap = ({ edges }: MapLayout, p: Spot) => p.x >= edges.minX && p.x <= edges.maxX && p.z >= edges.minZ && p.z <= edges.maxZ;
const stands = (on: MapLayout, p: Spot) => onMap(on, p) && !isBlocked(on, p);
const pointsOf = (block: Block) => ("points" in block ? block.points : []);

const TIGHT = drawnLayout({
  round: 9,
  w: 30,
  d: 20,
  outline: [[0, 4], [6, 0], [12.5, 0], [15, 8.5], [17.5, 0], [26, 1], [30, 8], [25, 14], [30, 20], [18, 17], [6, 20], [0, 14], [4, 9]],
  curves: [[[8, 6], [12, 5], [11, 8], [11.5, 12], [8, 11]], [[22, 20], [24, 14.5], [27, 20]], [[18, 9], [21, 7], [22, 10], [20, 12]]],
  boxes: [[20, 9, 6, 1.5]],
  ovals: [[9, 13, 2, 1.5]],
});
const MAPS = [["the made-up map", CURVED], ["a tight one with shapes across each other, the edge and the fence", TIGHT]] as const;

const spotsOn = (on: MapLayout, count: number, seed: number) => {
  const random = seeded(seed);
  const spots: Spot[] = [];
  while (spots.length < count) {
    const p = { x: on.edges.minX + random() * (on.edges.maxX - on.edges.minX), z: on.edges.minZ + random() * (on.edges.maxZ - on.edges.minZ) };
    if (!isBlocked(on, p)) spots.push(p);
  }
  return spots;
};

const deepest = (on: MapLayout, from: Spot, to: Spot) => {
  const steps = Math.ceil(apart(from, to) / 0.02);
  let most = 0;
  for (let i = 1; i < steps; i++) {
    const p = { x: from.x + (i / steps) * (to.x - from.x), z: from.z + (i / steps) * (to.z - from.z) };
    if (isBlocked(on, p)) most = Math.max(most, apart(p, outOfBlocks(on, p)));
  }
  return most;
};

describe("smoothing", () => {
  test("goes through every point drawn, whichever way round they are given, with no corner sharper than 45 degrees", () => {
    const drawn = [[7, 8], [9, 6], [12, 7], [13, 9], [10, 10]].map(([x, z]) => ({ x, z }));
    for (const points of [drawn, [...drawn].reverse()]) {
      const loop = smoothLoop(points);
      for (const p of points) expect(Math.min(...loop.map((q) => apart(p, q)))).toBeLessThan(1e-9);
      for (const [i, b] of loop.entries()) {
        const [a, c] = [loop[(i + loop.length - 1) % loop.length], loop[(i + 1) % loop.length]];
        const turn = ((b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z)) / (apart(a, b) * apart(b, c));
        expect(turn).toBeGreaterThan(Math.SQRT1_2);
      }
    }
  });

  test("a curved map keeps to about ten points a shape and a hundred round the outline", () => {
    const counts = layout.blocks.map((block) => pointsOf(block).length);
    expect(Math.max(...counts)).toBeLessThan(140);
    expect(counts.slice(0, -1).every((count) => count < 45)).toBe(true);
  });

  test("two points, or the same one twice in a row, is a mistake in the drawing", () => {
    expect(() => smoothLoop([{ x: 0, z: 0 }, { x: 1, z: 0 }])).toThrow("three points");
    expect(() => smoothLoop([{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 0 }])).toThrow("same point twice");
  });
});

describe("a drawn curve", () => {
  test("is open ground on one side and solid on the other, and carries on past the edge it touches", () => {
    expect(isBlocked(layout, at(10, 8))).toBe(true);
    expect(isBlocked(layout, at(10, 12))).toBe(false);
    expect(isBlocked(layout, at(22, 1))).toBe(true);
    expect(isBlocked(layout, at(0.05, 9))).toBe(false);
    expect(isBlocked(layout, at(31, 0.05))).toBe(false);
    expect(isBlocked(layout, at(0.2, 0.2))).toBe(true);
    expect(isBlocked(layout, at(33.4, 11))).toBe(false);
    expect(isBlocked(layout, at(36, 11))).toBe(true);
  });

  test("isClearBy is the distance to the nearest curve", () => {
    const random = seeded(3);
    for (const p of spotsOn(layout, 300, 5)) {
      const by = random() * 3;
      let touched = false;
      for (let i = 0; i < 180; i++) {
        const near = { x: p.x + Math.cos((i * Math.PI) / 90) * by, z: p.z + Math.sin((i * Math.PI) / 90) * by };
        touched ||= onMap(layout, near) && isBlocked(layout, near);
      }
      if (isClearBy(layout, p, by)) expect(touched).toBe(false);
      if (isClearBy(layout, p, by + 0.1)) expect(isClearBy(layout, p, by)).toBe(true);
      if (touched) expect(isClearBy(layout, p, by)).toBe(false);
    }
  });

  test("ground counts what is open, counted on a fine grid", () => {
    for (const [, drawn] of MAPS) {
      const { edges } = drawn.layout;
      let open = 0;
      for (let x = edges.minX + 0.05; x < edges.maxX; x += 0.1) for (let z = edges.minZ + 0.05; z < edges.maxZ; z += 0.1) if (!isBlocked(drawn.layout, { x, z })) open += 0.01;
      expect((groundShare(drawn.layout) * 22.8 * 17.3) / open).toBeCloseTo(1, 2);
    }
  });
});

describe.each(MAPS)("walking %s", (_, drawn) => {
  const on = drawn.layout;

  test("from anywhere at all you come back onto open ground, and open ground is left alone", () => {
    for (let x = on.edges.minX - 3; x <= on.edges.maxX + 3; x += 0.23) {
      for (let z = on.edges.minZ - 3; z <= on.edges.maxZ + 3; z += 0.23) {
        const held = { x: Math.max(on.edges.minX, Math.min(on.edges.maxX, x)), z: Math.max(on.edges.minZ, Math.min(on.edges.maxZ, z)) };
        const back = outOfBlocks(on, held);
        expect(stands(on, back), `${x}, ${z}`).toBe(true);
        if (stands(on, held)) expect(back).toEqual(held);
        expect(outOfBlocks(on, back)).toEqual(back);
      }
    }
  });

  test("no push, however hard, ends inside a shape, off the map, or on the far side of a wall", () => {
    const random = seeded(11);
    for (const from of spotsOn(on, 1500, 7)) {
      const angle = random() * 2 * Math.PI;
      const far = random() ** 2 * 30;
      const to = { x: from.x + Math.cos(angle) * far, z: from.z + Math.sin(angle) * far };
      let me = from;
      const strides = Math.max(1, Math.ceil(far / 0.25));
      for (let i = 0; i < strides; i++) {
        const next = glide(on, me, { x: me.x + (to.x - from.x) / strides, z: me.z + (to.z - from.z) / strides });
        if (!stands(on, next)) throw new Error(`left the ground at ${next.x}, ${next.z}`);
        const through = deepest(on, me, next);
        if (through > 0.18) throw new Error(`cut ${through} through a wall from ${me.x}, ${me.z} to ${next.x}, ${next.z}`);
        me = next;
      }
      const once = glide(on, from, to);
      if (!stands(on, once)) throw new Error(`left the ground at ${once.x}, ${once.z}`);
      expect(apart(once, me)).toBeLessThan(0.3);
    }
  });

  test("a lunge stops at the first wall, to within a hair", () => {
    const random = seeded(23);
    for (const from of spotsOn(on, 1500, 13)) {
      const angle = random() * 2 * Math.PI;
      const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
      const { edges } = on;
      const toEdge = (from: number, step: number, low: number, high: number) => ((step > 0 ? high : low) - from) / step;
      const reach = Math.min(random() * 20, toEdge(from.x, dx, edges.minX, edges.maxX), toEdge(from.z, dz, edges.minZ, edges.maxZ));
      const got = reachPastBlocks(on, from, dx, dz, reach);
      const spot = (along: number) => ({ x: from.x + dx * along, z: from.z + dz * along });
      for (let along = 0; along < got - 1e-6; along += 0.05) if (isBlocked(on, spot(along))) throw new Error(`blocked ${along} of ${got} from ${from.x}, ${from.z} angle ${angle}`);
      if (got < reach) expect(isBlocked(on, spot(got + 1e-5))).toBe(true);
      expect(clearWay(on, from, spot(got))).toBe(true);
    }
  });

  test("pressed into a wall from every side, you slide along it and come to rest: no shaking, no sticking", () => {
    for (const from of spotsOn(on, 200, 29)) {
      for (let i = 0; i < 8; i++) {
        const [dx, dz] = [Math.cos((i * Math.PI) / 4) * 0.15, Math.sin((i * Math.PI) / 4) * 0.15];
        let me = from;
        const trail: Spot[] = [];
        for (let step = 0; step < 700; step++) {
          me = glide(on, me, { x: me.x + dx, z: me.z + dz });
          trail.push(me);
        }
        const last = trail.slice(-20);
        const walked = last.slice(1).reduce((sum, p, n) => sum + apart(p, last[n]), 0);
        expect(walked - apart(last[0], last[last.length - 1]), `from ${from.x}, ${from.z} way ${i}`).toBeLessThan(0.02);
      }
    }
  }, 30_000);

  test("everywhere open has a way to everywhere else, and tapping walks it", () => {
    const real = PLAINS[MAP];
    PLAINS[MAP] = { ...real, layout: on, trees: [], start: real.start };
    try {
      const spots = spotsOn(on, 24, 31);
      for (const from of spots) {
        for (const to of spots) {
          expect(canWalk(on, from, to), `${from.x}, ${from.z} to ${to.x}, ${to.z}`).toBe(true);
          const me = { ...from, heading: 0 };
          let left = 1200;
          while (!walkToward(me, to, 0.15, MAP)) {
            if (isBlocked(on, me)) throw new Error(`in a wall at ${me.x}, ${me.z}`);
            if (--left === 0) throw new Error(`stuck at ${me.x}, ${me.z} from ${from.x}, ${from.z} to ${to.x}, ${to.z}`);
          }
        }
      }
    } finally {
      PLAINS[MAP] = real;
    }
  });
});

test("walking along a curved wall into it at a slant keeps most of your pace", () => {
  const pond = layout.blocks[3];
  if (pond.shape !== "curve") throw new Error("the fourth shape is a curve");
  let me: Spot = { x: (pond.minX + pond.maxX) / 2, z: pond.minZ - 0.5 };
  let slowest = Infinity;
  for (let i = 0; i < 60; i++) {
    const next = glide(layout, me, { x: me.x + 0.15 * Math.SQRT1_2, z: me.z + 0.15 * Math.SQRT1_2 });
    slowest = Math.min(slowest, apart(me, next));
    me = next;
  }
  expect(slowest).toBeGreaterThan(0.02);
  expect(me.z).toBeGreaterThan(pond.maxZ);
});

test("the way round a crescent goes round its horns, hardly further than the shortest", () => {
  const inside = at(33.6, 11);
  const behind = at(41, 11);
  let me: Spot = inside;
  let walked = 0;
  for (let hop = 0; hop < 20 && me !== behind; hop++) {
    const via = wayRound(layout, me, behind);
    walked += apart(me, via);
    me = via;
  }
  expect(me).toBe(behind);
  const overTop = apart(inside, at(31, 7.8)) + apart(at(31, 7.8), at(31.8, 5.8)) + apart(at(31.8, 5.8), at(37, 6.8)) + apart(at(37, 6.8), behind);
  expect(walked).toBeLessThan(overTop * 1.12);
});

describe("a field on a curved map", () => {
  const real = PLAINS[MAP];
  beforeEach(() => {
    PLAINS[MAP] = { ...real, layout, trees: [], start: at(9, 12), portals: [{ to: "ruins2", ...at(31, 0.6), title: "The Ruins 2", side: "N" }], signpost: undefined, boss: undefined };
  });
  afterEach(() => {
    PLAINS[MAP] = real;
  });

  test("nobody, person or monster, ever stands in a wall or off the ground, and the phone's walk is the room's", () => {
    const T0 = 1_000_000;
    const field = newField(MAP, T0, 17);
    const random = seeded(41);
    const start = at(9, 12);
    addFighter(field, newFighter("me", { level: 50, exp: 0 }, start, T0));
    const me = { ...start, heading: 0 };
    let to = at(40, 24);
    for (let i = 0; i < 3000; i++) {
      const fighter = field.fighters.me;
      if (i % 200 === 0) {
        to = spotsOn(layout, 1, Math.floor(random() * 1e6) + 1)[0];
        steer(field, "me", { stick: null, walkTo: to, attack: false });
        Object.assign(me, { x: fighter.x, z: fighter.z });
      }
      Object.assign(fighter, { hp: 1e6, push: null });
      advance(field, field.now + STEP_MS);
      for (const m of field.monsters) if (!m.aloftSince && isBlocked(layout, m)) throw new Error(`${m.kind} in a wall at ${m.x}, ${m.z}`);
      expect(stands(layout, fighter)).toBe(true);
    }
    expect(moveTo(me, at(22, 2), MAP)).toEqual(inBounds(moveTo(me, at(22, 2), MAP), MAP));

    const alone = newField(MAP, T0, 3);
    alone.respawns = Array.from({ length: 40 }, () => Infinity);
    addFighter(alone, newFighter("me", { level: 50, exp: 0 }, start, T0));
    steer(alone, "me", { stick: null, walkTo: at(40, 24), attack: false });
    const phone = { ...start, heading: 0 };
    for (let i = 0; i < 500; i++) {
      advance(alone, alone.now + STEP_MS);
      walkToward(phone, at(40, 24), (walkSpeed() * STEP_MS) / 1000, MAP);
      expect(apart(phone, alone.fighters.me)).toBeLessThan(1e-6);
    }
    expect(apart(phone, at(40, 24))).toBeLessThan(1e-6);
  });
});

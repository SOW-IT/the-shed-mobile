// The shapes Daniel approved (docs/plains/plans/map-layouts/layouts.mjs), run through the rules in shared/plainsGround.ts
// before any map in the game has one: you can tap from every gate to every other, a monster can chase you there, and
// nobody is ever left standing in a wall. It guards the drawings too: a later change to one is walked here first.
import { afterEach, describe, expect, test } from "vitest";
import { LAYOUTS, walkable } from "../../docs/plains/plans/map-layouts/layouts.mjs";
import { addFighter, advance, arrivalSpot, inBounds, newField, newFighter, PLAINS, portalAt, STEP_MS, walkToward } from "../../shared/plains";
import { groundShare, isBlocked, wayRound } from "../../shared/plainsGround";
import { drawnLayout } from "../../shared/plainsLayout";
import { CURVED_DRAWING } from "../../test/plainsCurvedMap";
import { isCurvedDrawing, layoutOf } from "./drawnMap.mjs";

const T0 = 1_000_000;
const STRIDE = 0.15;
const MOST_HOPS = 40;
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const real = { ...PLAINS };
afterEach(() => Object.assign(PLAINS, real));

/** Puts the drawing on its map, with no trees (their spots are for the old shape), and hands back the spots on it. */
const draw = (map) => {
  const { layout, at } = layoutOf(map, drawnLayout);
  const portals = map.gates.map((gate, i) => ({ to: `gate-${i}`, title: gate.to, side: gate.side, ...at(gate.x, gate.z) }));
  const signpost = map.signpost ? at(map.signpost.x, map.signpost.z) : undefined;
  PLAINS[map.id] = { ...real[map.id], layout, portals, trees: [], keeper: undefined, signpost, start: arrivalFor(map.id, layout, portals) };
  return { layout, portals, signpost, boss: map.boss ? at(map.boss.x, map.boss.z) : undefined };
};
const arrivalFor = (id, layout, portals) => {
  PLAINS[id] = { ...real[id], layout, portals, trees: [] };
  return arrivalSpot(id, portals[0].to);
};

/** How long the way is from one spot to another, by the turns the route finder gives. */
const lengthOfWay = (layout, from, to) => {
  let at = from;
  let length = 0;
  for (let hop = 0; hop < MOST_HOPS; hop++) {
    const via = wayRound(layout, at, to);
    length += apart(at, via);
    if (via === to) return length;
    at = via;
  }
  throw new Error(`no way in ${MOST_HOPS} turns`);
};

const CURVED_MAP = { ...CURVED_DRAWING, id: "ruins3" };

describe.each([...LAYOUTS, CURVED_MAP])("$title as drawn", (map) => {
  test("its gates, arrivals, signpost and boss stand on open ground, and arriving is not on a gate", () => {
    const { layout, portals, signpost, boss } = draw(map);
    for (const spot of [...portals, signpost, boss].filter(Boolean)) {
      const { x, z } = spot;
      expect(inBounds({ x, z }, map.id)).toEqual({ x, z });
    }
    for (const portal of portals) {
      const spot = arrivalSpot(map.id, portal.to);
      expect(isBlocked(layout, spot)).toBe(false);
      expect(portalAt(map.id, spot)).toBeNull();
    }
  });

  test.skipIf(isCurvedDrawing(map))("its ground is what the drawing says", () => {
    const { layout } = draw(map);
    expect(groundShare(layout) * 22.8 * 17.3).toBeCloseTo(map.id === "ruins2" ? walkable(map) + crossedTwice(map) : walkable(map), 6);
  });

  test("one tap walks from every gate, the signpost and the boss to every other, without going the long way", () => {
    const { layout, portals, signpost, boss } = draw(map);
    const spots = [...portals.map((p) => arrivalSpot(map.id, p.to)), signpost, boss].filter(Boolean);
    for (const from of spots) {
      for (const to of spots) {
        if (from === to) continue;
        const me = { ...from, heading: 0 };
        const most = (lengthOfWay(layout, from, to) / STRIDE) * 1.25 + 2;
        let steps = 0;
        while (!walkToward(me, to, STRIDE, map.id)) {
          if (++steps > most) throw new Error(`tapping ${to.x}, ${to.z} from ${from.x}, ${from.z} got to ${me.x}, ${me.z} and no nearer`);
          if (isBlocked(layout, me)) throw new Error(`stood in a block at ${me.x}, ${me.z}`);
        }
        expect(apart(me, to)).toBeLessThan(1e-6);
      }
    }
  });

  test("a monster chases someone from every gate to every other", () => {
    const { layout, portals } = draw(map);
    for (const from of portals) {
      for (const to of portals) {
        if (from === to) continue;
        const field = newField(map.id, T0, 11);
        field.bossAt = null;
        field.respawns = Array.from({ length: 40 }, () => Infinity);
        const there = arrivalSpot(map.id, to.to);
        addFighter(field, newFighter("me", { level: 50, exp: 0 }, there, T0));
        const start = arrivalSpot(map.id, from.to);
        // A skeleton: nothing but a walk. The War Cry holds it on them however far off they are.
        field.monsters.push({ id: 1, kind: "skeleton", ...start, heading: 0, moving: false, hp: 1e9, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: T0 - 5000, nextMoveAt: Infinity, taunt: { fighter: "me", until: Infinity } });
        let nearest = Infinity;
        for (let t = 0; t < 90_000 && nearest > 1; t += STEP_MS) {
          Object.assign(field.fighters.me, { hp: 1e6, ...there });
          advance(field, field.now + STEP_MS);
          const m = field.monsters[0];
          if (isBlocked(layout, m)) throw new Error(`stood in a block at ${m.x}, ${m.z}`);
          nearest = Math.min(nearest, apart(m, there));
        }
        expect(nearest, `${from.title} to ${to.title}`).toBeLessThanOrEqual(1);
      }
    }
  });

  test("from anywhere someone could stand today, they end up on open ground", () => {
    const { layout } = draw(map);
    for (let x = -11.4; x <= 11.4; x += 0.6) for (let z = -8; z <= 9.3; z += 0.6) expect(isBlocked(layout, inBounds({ x, z }, map.id)), `${x}, ${z}`).toBe(false);
  });
});

test.each(LAYOUTS.filter(({ crystals }) => crystals))("$title's crystals are drawn where the game has them", ({ id, w, crystals }) => {
  const places = PLAINS[id].cave.crystals.map(({ x, z }) => [x + w / 2, z - PLAINS[id].layout.edges.minZ]);
  expect(places).toHaveLength(crystals.length);
  crystals.forEach((crystal, i) => crystal.forEach((v, axis) => expect(places[i][axis]).toBeCloseTo(v, 9)));
});

/** The drawing takes the middle of The Ruins 2's crossed wall off twice: once for each wall. */
const crossedTwice = ({ blocks }) => {
  const across = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z));
  return blocks.reduce((sum, a, i) => sum + blocks.slice(i + 1).reduce((more, b) => more + across(a, b), 0), 0);
};

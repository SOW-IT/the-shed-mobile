import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { addFighter, advance, arrivalSpot, avalancheLanes, inBounds, moveTo, newField, newFighter, PLAINS, starMarks, steer, STEP_MS, walkSpeed, walkToward, type Field, type Monster, type MonsterKind, type PlainsMap } from "./plains";
import { clearWay, glide, groundShare, isBlocked, outOfBlocks, reachPastBlocks, wayRound } from "./plainsGround";
import { drawnLayout, FIRST_LAYOUT } from "./plainsLayout";

const T0 = 1_000_000;
type Spot = { x: number; z: number };
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * A map only these tests have, drawn over The Ruins 3 (it has fliers, a boss that throws, and walkers): 30 by 20, a
 * wall down the middle with one doorway at the south end, a crossed wall in the east room and a pond in the west.
 *
 *   N gate at (8, 0.6)    wall x 14 to 15.5, z 0 to 14    cross round (23, 8)    pond at (7, 10)
 */
const MAP: PlainsMap = "ruins3";
const { layout: ROOMS, at } = drawnLayout({
  round: 9,
  w: 30,
  d: 20,
  boxes: [
    [14, 0, 1.5, 14],
    [22.25, 5, 1.5, 6],
    [20, 7.25, 6, 1.5],
  ],
  ovals: [[7, 10, 2, 1.5]],
});
const WEST = at(12, 4);
const EAST = at(18, 4);
const KEEP = { minX: at(16, 0).x, maxX: at(30, 0).x, minZ: at(0, 0).z, maxZ: at(0, 20).z };
const WOKE = at(28, 16);

const real = PLAINS[MAP];
const realBoss = real.boss;
beforeEach(() => {
  if (!realBoss) throw new Error(`${MAP} has no boss`);
  PLAINS[MAP] = {
    ...real,
    layout: ROOMS,
    trees: [],
    start: at(4, 4),
    portals: [{ to: "ruins2", ...at(8, 0.6), title: "The Ruins 2", side: "N" }],
    signpost: undefined,
    boss: { ...realBoss, at: WOKE, keep: KEEP, doorGap: 0 },
  };
});
afterEach(() => {
  PLAINS[MAP] = real;
});

const open = (p: Spot) => !isBlocked(ROOMS, p);

describe("a drawn layout in the game's units", () => {
  test("is centred across, hangs from the fence, and its picture covers a little more", () => {
    expect(ROOMS.edges).toEqual({ minX: -15, maxX: 15, minZ: -8, maxZ: 12 });
    expect(ROOMS.art).toEqual({ minX: -15.6, maxX: 15.6, minZ: -12, maxZ: 12.3 });
    expect(at(15, 8)).toEqual({ x: 0, z: 0 });
  });

  test("a wall against the fence has no gap to walk through along it", () => {
    expect(isBlocked(ROOMS, at(14.7, 0))).toBe(true);
    expect(glide(ROOMS, at(13, 0), at(17, 0)).x).toBeCloseTo(at(14, 0).x, 9);
  });

  test("a block in any corner runs past both edges", () => {
    for (const [x, z] of [[0, 0], [20, 0], [0, 12], [20, 12]] as const) {
      const corner = drawnLayout({ round: 1, w: 30, d: 20, boxes: [[x, z, 10, 8]] });
      expect(isBlocked(corner.layout, corner.at(x === 0 ? 0 : 30, z === 0 ? 0 : 20))).toBe(true);
    }
  });
});

describe("staying out of blocks", () => {
  test("a map with none hands every spot straight back", () => {
    const to = { x: 99, z: -99 };
    expect(outOfBlocks(FIRST_LAYOUT, to)).toBe(to);
    expect(glide(FIRST_LAYOUT, WEST, to)).toBe(to);
    expect(wayRound(FIRST_LAYOUT, WEST, to)).toBe(to);
    expect(reachPastBlocks(FIRST_LAYOUT, WEST, 1, 0, 50)).toBe(50);
  });

  test("a spot in a wall or a pond goes to the nearest open ground", () => {
    expect(outOfBlocks(ROOMS, at(14.2, 5)).x).toBeCloseTo(at(14, 5).x, 9);
    expect(outOfBlocks(ROOMS, at(15.3, 5)).x).toBeCloseTo(at(15.5, 5).x, 9);
    const shore = outOfBlocks(ROOMS, at(8, 10));
    expect(shore.x).toBeCloseTo(at(9, 10).x, 9);
    expect(outOfBlocks(ROOMS, at(7, 10))).toEqual(at(7, 11.5));
  });

  test("the middle of a crossed wall, and everywhere else in it, comes out on open ground", () => {
    for (let x = 19; x <= 27; x += 0.25) for (let z = 4; z <= 12; z += 0.25) expect(open(outOfBlocks(ROOMS, at(x, z))), `${x}, ${z}`).toBe(true);
  });

  test("two blocks that overlap, where out of one is into the other and back, still come out on open ground (CodeRabbit on #932)", () => {
    const pair = drawnLayout({ round: 1, w: 30, d: 20, boxes: [[10, 10, 6, 1.5], [12, 7, 1.5, 3.5]] });
    const spot = pair.at(12.75, 10);
    expect(isBlocked(pair.layout, spot)).toBe(true);
    expect(outOfBlocks(pair.layout, spot)).toEqual(pair.at(12, 10));
  });

  test("walking into a wall at an angle slides along it, head-on it stops, and a corner holds you", () => {
    const slid = glide(ROOMS, at(13, 4), at(15, 6));
    expect(slid.x).toBeCloseTo(at(14, 0).x, 9);
    expect(slid.z).toBeCloseTo(at(0, 6).z, 9);
    expect(glide(ROOMS, at(13, 4), at(15, 4))).toEqual({ x: at(14, 4).x, z: at(14, 4).z });
    const corner = glide(ROOMS, at(21, 6), at(23, 8));
    expect(corner.x).toBeCloseTo(at(22.25, 0).x, 9);
    expect(corner.z).toBeCloseTo(at(0, 7.25).z, 9);
  });

  test("a teleport never comes out beyond a wall, however far it goes", () => {
    for (let far = 0.5; far <= 12; far += 0.5) expect(moveTo(at(13.8, 4), at(13.8 + far, 4), MAP).x).toBeLessThanOrEqual(at(14, 0).x + 1e-9);
  });

  test("nothing walking anywhere, in any direction, ends a step in a block or off the map", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let spot = WEST;
    for (let i = 0; i < 20_000; i++) {
      const angle = random() * Math.PI * 2;
      const far = random() * (i % 10 === 0 ? 5 : 0.3);
      spot = moveTo(spot, { x: spot.x + Math.sin(angle) * far, z: spot.z + Math.cos(angle) * far }, MAP);
      if (!open(spot) || spot.x < -15 || spot.x > 15 || spot.z < -8 || spot.z > 12) throw new Error(`step ${i} ended at ${spot.x}, ${spot.z}`);
    }
  });

  test("a lunge runs up to the first block and no further, and away from one it touches at full reach", () => {
    expect(reachPastBlocks(ROOMS, WEST, 1, 0, 10)).toBeCloseTo(2, 9);
    expect(reachPastBlocks(ROOMS, at(14, 4), 1, 0, 10)).toBe(0);
    expect(reachPastBlocks(ROOMS, at(14, 4), -1, 0, 5)).toBe(5);
    expect(reachPastBlocks(ROOMS, at(14, 4), 0, 1, 5)).toBe(5);
    expect(reachPastBlocks(ROOMS, at(2, 10), 1, 0, 10)).toBeCloseTo(3, 9);
    expect(reachPastBlocks(ROOMS, at(2, 10), -1, 0, 1)).toBe(1);
    expect(reachPastBlocks(ROOMS, at(2, 4), 1, 0, 8)).toBe(8);
  });
});

describe("finding the way round", () => {
  test("straight there when nothing is between", () => {
    expect(clearWay(ROOMS, WEST, at(2, 2))).toBe(true);
    expect(wayRound(ROOMS, WEST, at(2, 2))).toEqual(at(2, 2));
    expect(clearWay(ROOMS, WEST, WEST)).toBe(true);
  });

  test("a tap beyond the wall walks to the doorway and through it, hardly further than the shortest way", () => {
    const me = { ...WEST, heading: 0 };
    let walked = 0;
    for (let i = 0; i < 2000; i++) {
      const was = { x: me.x, z: me.z };
      const there = walkToward(me, EAST, 0.15, MAP);
      walked += apart(was, me);
      if (there) break;
    }
    expect(apart(me, EAST)).toBeLessThan(1e-6);
    const shortest = apart(WEST, at(14, 14)) + 1.5 + apart(at(15.5, 14), EAST);
    expect(walked).toBeLessThan(shortest * 1.1);
  });

  test("from a spot right on a turn it goes on to the next one", () => {
    const turn = wayRound(ROOMS, WEST, EAST);
    const next = wayRound(ROOMS, turn, EAST);
    expect(apart(turn, at(13.5, 14.5))).toBeLessThan(1e-9);
    expect(apart(next, at(16, 14.5))).toBeLessThan(1e-9);
  });

  test("somewhere with no way to it is walked at straight", () => {
    const shut = drawnLayout({ round: 1, w: 30, d: 20, boxes: [[14, 0, 1.5, 20]] });
    expect(wayRound(shut.layout, shut.at(4, 4), shut.at(26, 4))).toEqual(shut.at(26, 4));
    const full = drawnLayout({ round: 1, w: 10, d: 10, boxes: [[0, 0, 10, 10]] });
    expect(outOfBlocks(full.layout, full.at(5, 5))).toEqual(full.at(5, 5));
  });
});

describe("ground and gates", () => {
  test("ground counts what you can walk on: a wall by the fence only inside the map, a crossed wall once", () => {
    expect(groundShare(FIRST_LAYOUT)).toBe(1);
    const walkable = 30 * 20 - 1.5 * 14 - (1.5 * 6 + 6 * 1.5 - 1.5 * 1.5) - Math.PI * 2 * 1.5;
    expect(groundShare(ROOMS)).toBeCloseTo(walkable / (22.8 * 17.3), 9);
    expect(groundShare(ROOMS)).toBe(groundShare(ROOMS));
  });

  test("you arrive a step in from a gate, whichever side it is on", () => {
    const gate = at(8, 10.5);
    const sides = { W: { x: 1.7, z: 0 }, E: { x: -1.7, z: 0 }, N: { x: 0, z: 1.7 }, S: { x: 0, z: -1.7 } } as const;
    const bare = drawnLayout({ round: 1, w: 30, d: 20 }).layout;
    for (const side of ["W", "E", "N", "S"] as const) {
      PLAINS[MAP] = { ...PLAINS[MAP], layout: bare, portals: [{ to: "ruins2", ...gate, title: "The Ruins 2", side }] };
      expect(arrivalSpot(MAP, "ruins2"), side).toEqual({ x: gate.x + sides[side].x, z: gate.z + sides[side].z });
    }
  });
});

const quiet = (people: Record<string, Spot>): Field => {
  const field = newField(MAP, T0, 5);
  // Every monster's respawn is owed and never due, so only those a test puts there are there.
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  for (const [id, spot] of Object.entries(people)) addFighter(field, newFighter(id, { level: 50, exp: 0 }, spot, T0));
  field.bossAt = null;
  return field;
};
const put = (field: Field, kind: MonsterKind, spot: Spot, more: Partial<Monster> = {}) => {
  const monster: Monster = { id: field.nextId++, kind, ...spot, heading: 0, moving: false, hp: 1e9, chasing: null, farSince: null, wanderTo: null, restUntil: T0 + 1e9, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: T0 - 5000, ...more };
  field.monsters.push(monster);
  return monster;
};
/** Steps the room, keeping everyone whole; `each` sees every step. */
const run = (field: Field, ms: number, each: () => void = () => undefined) => {
  const until = field.now + ms;
  while (field.now < until) {
    for (const f of Object.values(field.fighters)) f.hp = 1e6;
    advance(field, field.now + STEP_MS);
    each();
  }
};

describe("a field on a map with blocks", () => {
  test("monsters never spawn on a block, and there are as many as the ground is big, or the kinds' least and a spare for each kind but one", () => {
    const field = newField(MAP, T0, 3);
    addFighter(field, newFighter("me", { level: 50, exp: 0 }, at(2, 18), T0));
    expect(field.monsters).toHaveLength(Math.max(Math.round(5 * groundShare(ROOMS)), 14));
    for (let seed = 0; seed < 60; seed++) {
      const another = newField(MAP, T0, seed);
      addFighter(another, newFighter("me", { level: 50, exp: 0 }, at(2, 18), T0));
      for (const m of another.monsters) expect(open(m), `seed ${seed}`).toBe(true);
    }
  });

  test("with no open ground to draw, a monster spawns where people start", () => {
    // Open only along the edges, where nothing is drawn.
    const path = drawnLayout({ round: 1, w: 30, d: 20, boxes: [[1, 1, 28, 18]] });
    PLAINS[MAP] = { ...PLAINS[MAP], layout: path.layout, start: at(0.5, 0.5) };
    const field = newField(MAP, T0, 3);
    addFighter(field, newFighter("me", { level: 50, exp: 0 }, at(0, 20), T0));
    expect(field.monsters.length).toBeGreaterThan(0);
    for (const m of field.monsters) expect({ x: m.x, z: m.z }).toEqual(at(0.5, 0.5));
  });

  test("a chasing monster comes round by the doorway, never through the wall", () => {
    const field = quiet({ me: at(13, 12) });
    const m = put(field, "mummy", at(17, 12), { chasing: "me" });
    let nearest = Infinity;
    run(field, 12_000, () => {
      expect(open(m)).toBe(true);
      nearest = Math.min(nearest, apart(m, field.fighters.me));
    });
    expect(nearest).toBeLessThan(1);
  });

  test("a goat doesn't charge at someone on the other side of a wall", () => {
    const field = quiet({ me: at(13, 4) });
    const m = put(field, "mountain-goat", at(16, 4), { chasing: "me" });
    const charged: Spot[] = [];
    run(field, 1500, () => {
      if (m.move) charged.push(m.move.from);
    });
    expect(charged).toEqual([]);
  });

  test("a goat's charge at someone in sight ends at the wall behind them", () => {
    const field = quiet({ me: at(13.4, 4) });
    const m = put(field, "mountain-goat", at(11, 4), { chasing: "me", nextMoveAt: 0 });
    run(field, STEP_MS);
    expect(m.move?.to.x).toBeCloseTo(at(14, 0).x, 9);
  });

  test("a bat crosses the wall in the air, and left alone over a block comes down beside it", () => {
    const field = quiet({ me: at(12.8, 4) });
    const m = put(field, "bat", at(17.4, 4), { chasing: "me" });
    let over = 0;
    run(field, 6000, () => {
      if (isBlocked(ROOMS, m)) over++;
    });
    expect(over).toBeGreaterThan(0);
    expect(m.x).toBeLessThan(at(15.5, 0).x);

    for (const move of [null, { kind: "dive", at: T0, from: at(17, 4), to: at(12, 4), chases: "gone" }] as const) {
      const alone = quiet({ me: at(2, 18) });
      const bat = put(alone, "bat", at(14.8, 4), { aloftSince: T0 - 5000, ...(move ? { move: { ...move } } : {}) });
      run(alone, STEP_MS);
      expect(bat.aloftSince).not.toBeNull();
      run(alone, 1500);
      expect(bat.aloftSince).toBeNull();
      expect(open(bat)).toBe(true);
    }
  });

  test("a bat that gives up the chase over a block comes down beside it too", () => {
    const field = quiet({ me: at(2, 18) });
    const m = put(field, "bat", at(14.8, 3), { chasing: "me", aloftSince: T0 - 5000, farSince: T0 - 10_000 });
    run(field, STEP_MS);
    expect(m.chasing).toBeNull();
    run(field, 1500);
    expect(m.aloftSince).toBeNull();
    expect(open(m)).toBe(true);
  });

  test("star rings on a block, and avalanche lanes one stands in, are left out", () => {
    const rays = { count: 4, at: [2, 4] };
    const marks = starMarks({ rays }, { from: at(12.5, 4), to: at(13, 4) }, MAP);
    expect(marks).toHaveLength(7);
    for (const mark of marks) expect(open(mark)).toBe(true);
    const lanes = avalancheLanes({ lanes: { count: 3, every: 3 } }, { to: at(17.5, 4) }, MAP);
    expect(lanes.map((x) => x + 15)).toEqual([17.5]);
  });
});

describe("a boss that keeps to its ground", () => {
  const bossIn = (field: Field) => {
    const boss = field.monsters.find((m) => m.kind === "golem-king");
    if (!boss) throw new Error("no boss");
    return boss;
  };
  const inKeep = (p: Spot) => p.x >= KEEP.minX && p.x <= KEEP.maxX;

  test("wakes where the map says, wanders inside, and won't follow anyone out", () => {
    const field = quiet({ me: at(17, 18) });
    field.bossAt = T0;
    run(field, STEP_MS);
    const boss = bossIn(field);
    expect({ x: boss.x, z: boss.z }).toEqual(WOKE);
    run(field, 60_000, () => {
      expect(inKeep(boss)).toBe(true);
    });

    field.fighters.me.x = at(12, 0).x;
    field.fighters.me.z = at(0, 17).z;
    Object.assign(boss, { ...at(17, 17), chasing: "me", farSince: null, move: null, stompAt: null, nextMoveAt: field.now + 1e9, nextStompAt: field.now + 1e9 });
    run(field, 3000, () => {
      expect(inKeep(boss)).toBe(true);
    });
    expect(boss.chasing).toBe("me");
    run(field, 3000);
    expect(boss.chasing).toBeNull();
    run(field, 20_000, () => {
      expect(inKeep(boss)).toBe(true);
    });
  });

  test("still throws at someone who stands outside it, in range", () => {
    const field = quiet({ me: at(13, 17) });
    const boss = put(field, "golem-king", at(17, 17), { chasing: "me", nextMoveAt: 0, nextStompAt: T0 + 1e9, stompAt: null });
    run(field, STEP_MS);
    expect(boss.move).toBeTruthy();
  });

  test("going round a trunk by its edge, it takes the side that keeps it inside (CodeRabbit on #932)", () => {
    // Its near side, going down past it, is outside the keep (x 16).
    const tree = at(16.3, 12);
    PLAINS[MAP] = { ...PLAINS[MAP], trees: [{ id: "edge", kind: "round", ...tree }] };
    const field = quiet({ me: at(16.2, 17) });
    const boss = put(field, "golem-king", at(16.2, 6), { chasing: "me", nextMoveAt: T0 + 1e9, nextStompAt: T0 + 1e9, stompAt: null });
    let nearest = Infinity;
    let widest = 0;
    run(field, 20_000, () => {
      widest = Math.max(widest, boss.x);
      expect(inKeep(boss)).toBe(true);
      nearest = Math.min(nearest, apart(boss, field.fighters.me));
    });
    expect(nearest).toBeLessThan(1);
    // Round by the far side: the near one is outside.
    expect(widest).toBeGreaterThan(tree.x + 0.45);
  });

  test("a burrow comes up inside it", () => {
    if (!realBoss) throw new Error("no boss");
    PLAINS[MAP] = { ...PLAINS[MAP], boss: { ...realBoss, kind: "sand-wyrm", at: WOKE, keep: KEEP } };
    const field = quiet({ me: at(11, 17) });
    const boss = put(field, "sand-wyrm", at(19, 17), { chasing: "me", nextMoveAt: 0, nextStompAt: T0 + 1e9, stompAt: null });
    let burrowed = 0;
    run(field, 30_000, () => {
      boss.chasing = "me";
      if (boss.move?.kind === "burrow") burrowed++;
      expect(inKeep(boss)).toBe(true);
    });
    expect(burrowed).toBeGreaterThan(0);
  });
});

test("the phone's walk and the room's are the same walk, round a wall", () => {
  const field = quiet({ me: WEST });
  const me = { ...WEST, heading: 0 };
  steer(field, "me", { stick: null, walkTo: EAST, attack: false });
  for (let i = 0; i < 400; i++) {
    run(field, STEP_MS);
    walkToward(me, EAST, (walkSpeed() * STEP_MS) / 1000, MAP);
    expect(apart(me, field.fighters.me)).toBeLessThan(1e-6);
  }
  expect(apart(me, EAST)).toBeLessThan(1e-6);
  expect(inBounds(EAST, MAP)).toEqual(EAST);
});

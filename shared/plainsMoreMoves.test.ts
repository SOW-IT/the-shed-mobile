import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  edgesOf,
  maxHp,
  MONSTERS,
  moveSpecOf,
  newField,
  newFighter,
  askCast,
  CHILLED_PACE,
  PLAINS,
  PLAINS_MAPS,
  SPAWN_MS,
  spot2,
  starMarks,
  steer,
  STEP_MS,
  STOMP_RADIUS,
  STOMP_WINDUP_MS,
  stompOf,
  strengthOf,
  treesOf,
  TREE_TRUNK,
  type Field,
  type FieldEvent,
  type Fighter,
  type Monster,
  type MonsterKind,
  type MoveKind,
  type PlainsMap,
} from "./plains";
import { isBlocked } from "./plainsGround";
import { JOB_IDS } from "./plainsJobs";
import { seenMonster } from "./plainsRoom";
import { WALK_SPEED } from "./world";

type Spot = { x: number; z: number };

const START = 500_000;
const TOUGH = 1_000_000;

const fieldWith = (map: PlainsMap, at: Spot, level: number, seed = 5) => {
  const field = newField(map, START, seed);
  field.bossAt = null;
  const me = newFighter("me", { level, exp: 0 }, at, START);
  me.hp = TOUGH;
  addFighter(field, me);
  field.monsters = [];
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  return { field, me };
};

const put = (field: Field, kind: MonsterKind, at: Spot, extra: Partial<Monster> = {}) => {
  const m: Monster = {
    id: 77,
    kind,
    x: at.x,
    z: at.z,
    heading: 0,
    moving: false,
    hp: MONSTERS[kind].hp,
    chasing: "me",
    farSince: null,
    wanderTo: null,
    restUntil: Infinity,
    damage: {},
    hitAt: 0,
    stunUntil: 0,
    push: null,
    bornAt: field.now - SPAWN_MS - 1000,
    stompAt: null,
    nextStompAt: Infinity,
    nextMoveAt: 0,
    ...extra,
  };
  field.monsters = [m];
  return m;
};

const started = (map: PlainsMap, kind: MonsterKind, move: MoveKind, from: Spot, at: Spot) => {
  for (let seed = 1; seed <= 60; seed++) {
    const { field, me } = fieldWith(map, at, MONSTERS[kind].level, seed);
    const m = put(field, kind, from, { id: 100 + seed });
    advance(field, field.now + STEP_MS);
    if (m.move?.kind === move) return { field, me, m };
  }
  throw new Error(`${kind} never made its ${move}`);
};

const playOut = (field: Field, me: Fighter, m: Monster, stand: Spot) => {
  Object.assign(me, stand);
  const events: FieldEvent[] = [];
  let steps = 0;
  while (m.move) {
    if (steps++ > 200) throw new Error("the move never ended");
    events.push(...advance(field, field.now + STEP_MS));
    if (m.move) Object.assign(me, stand);
  }
  return events.flatMap((e) => (e.kind === "hurt" && e.fighter === "me" ? [e.damage] : []));
};

const O = { x: 0, z: 0 };
const OPEN: PlainsMap = "plains1";

const NEW_MOVES: { kind: MonsterKind; move: MoveKind; off: number; clear: Spot; chills?: true }[] = [
  { kind: "giant-snail", move: "throw", off: 4, clear: { x: 2, z: 4 }, chills: true },
  { kind: "giant-bull", move: "barrage", off: 5, clear: { x: 3, z: 5 } },
  { kind: "great-yeti", move: "leap", off: 5, clear: { x: 3, z: 5 } },
  { kind: "sand-wyrm", move: "breath", off: 4, clear: { x: 4, z: 1 }, chills: true },
  { kind: "crystal-spider", move: "charge", off: 5, clear: { x: 2.5, z: 5 } },
  { kind: "lobster", move: "lunge", off: 1.8, clear: { x: 1.8, z: 1.4 } },
  { kind: "boar", move: "charge", off: 3, clear: { x: 1.8, z: 3 } },
  { kind: "skeleton", move: "throw", off: 4, clear: { x: 2, z: 4 } },
  { kind: "mummy", move: "breath", off: 2, clear: { x: 2, z: 0 }, chills: true },
  { kind: "wolf", move: "lunge", off: 2.4, clear: { x: 1.8, z: 2 } },
  { kind: "glow-worm", move: "throw", off: 4, clear: { x: 2, z: 4 } },
  { kind: "tunnel-rat", move: "lunge", off: 2, clear: { x: 1.8, z: 2 } },
  { kind: "fuse-sprite", move: "star", off: 1.7, clear: { x: 1.2, z: 3 } },
];

describe("the moves added to bosses and to monsters that only walked at you", () => {
  test.each(NEW_MOVES)("$kind makes its $move, which hurts whoever is still in the mark", ({ kind, move, off, chills }) => {
    const at = { x: 0, z: off };
    const { field, me, m } = started(OPEN, kind, move, O, at);
    const hurts = playOut(field, me, m, at);
    const { damage } = moveSpecOf(kind, move) ?? { damage: { min: NaN, max: NaN } };
    expect(hurts.length).toBeGreaterThan(0);
    for (const hurt of hurts) {
      expect(hurt).toBeGreaterThanOrEqual(Math.floor(damage.min * strengthOf(kind)));
      expect(hurt).toBeLessThanOrEqual(Math.ceil(damage.max * strengthOf(kind)));
    }
    expect((me.chilledUntil ?? 0) > field.now).toBe(chills === true);
  });

  test.each(NEW_MOVES.filter(({ move }) => move !== "barrage"))("$kind's $move spares whoever has stepped out of it", ({ kind, move, off, clear }) => {
    const { field, me, m } = started(OPEN, kind, move, O, { x: 0, z: off });
    expect(playOut(field, me, m, clear)).toEqual([]);
    expect(me.hp).toBe(TOUGH);
    expect(me.chilledUntil).toBeUndefined();
  });

  test("the fuse sprite's sparks miss whoever stands between two of them, or right beside it", () => {
    const spec = moveSpecOf("fuse-sprite", "star");
    if (!spec) throw new Error("no star");
    const { field, m, me } = started(OPEN, "fuse-sprite", "star", O, { x: 0, z: 1.7 });
    if (!m.move) throw new Error("no move");
    expect(starMarks(spec, m.move, OPEN)).toHaveLength(5);
    const between = Math.PI / 5;
    expect(playOut(field, me, m, { x: Math.sin(between) * 1.7, z: Math.cos(between) * 1.7 })).toEqual([]);
    const beside = started(OPEN, "fuse-sprite", "star", O, { x: 0, z: 1.7 });
    expect(playOut(beside.field, beside.me, beside.m, { x: 0, z: 0.7 })).toEqual([]);
  });

  test("the Giant Bull's rocks are three, each at where you stand as it kicks it", () => {
    const { field, me, m } = started(OPEN, "giant-bull", "barrage", O, { x: 0, z: 5 });
    const aimed: Spot[] = [];
    let shots = 0;
    while (m.move) {
      const now = m.move.shots?.length ?? 0;
      if (now > shots) {
        shots = now;
        aimed.push({ ...(m.move.shots?.at(-1)?.to ?? O) });
        me.x += 1.5;
      }
      advance(field, field.now + STEP_MS);
    }
    expect(aimed).toHaveLength(3);
    expect(aimed[1].x - aimed[0].x).toBeCloseTo(1.5);
    expect(aimed[2].x - aimed[1].x).toBeCloseTo(1.5);
    expect(me.hp).toBe(TOUGH);
  });

  test("the Giant Monkey stomps whoever is up close, with the ring and wind-up phones that don't know it fall back to", () => {
    expect(stompOf("giant-monkey")).toMatchObject({ windupMs: STOMP_WINDUP_MS, radius: STOMP_RADIUS });
    const stompAt = (stand: Spot) => {
      const { field, me } = fieldWith(OPEN, { x: 0, z: 1 }, 19);
      const m = put(field, "giant-monkey", O, { nextStompAt: 0 });
      advance(field, field.now + STEP_MS);
      expect(m.stompAt).not.toBeNull();
      const events: FieldEvent[] = [];
      while (m.stompAt !== null) {
        Object.assign(me, stand);
        events.push(...advance(field, field.now + STEP_MS));
      }
      return events.filter((e) => e.kind === "hurt").length;
    };
    expect(stompAt({ x: 0, z: 1.5 })).toBe(1);
    expect(stompAt({ x: 0, z: 3 })).toBe(0);
  });

  test.each([
    ["giant-snail", "throw"],
    ["giant-bull", "barrage"],
    ["great-yeti", "leap"],
    ["sand-wyrm", "breath"],
    ["crystal-spider", "charge"],
  ] as const)("up close, the %s takes its stomp and its %s by turns", (kind, move) => {
    const { field, me } = fieldWith(OPEN, { x: 0, z: 1.5 }, MONSTERS[kind].level);
    const m = put(field, kind, O, { nextStompAt: 0 });
    const made: string[] = [];
    let last = 0;
    for (let steps = 0; steps < 4000 && made.length < 8; steps++) {
      if (!m.move && m.stompAt === null) Object.assign(m, O);
      Object.assign(me, { x: 0, z: 1.5, hp: TOUGH });
      m.chasing = "me";
      m.nextLightsOutAt = Infinity;
      advance(field, field.now + STEP_MS);
      const began = (m.move ? !m.move.step && m.move.at : !m.stompAgain && m.stompAt) || 0;
      if (began > last) {
        last = began;
        made.push(m.move ? m.move.kind : "stomp");
      }
    }
    expect(made).toEqual(["stomp", move, "stomp", move, "stomp", move, "stomp", move]);
  });
});

type Box = { minX: number; maxX: number; minZ: number; maxZ: number };

const standingBox = (map: PlainsMap): Box => {
  const boss = PLAINS[map].boss;
  if (!boss?.keep || boss.doorGap === undefined) throw new Error("no keep");
  const { keep, doorGap, door } = boss;
  const gapAt = (side: "N" | "S" | "E" | "W", shortOfEdge: boolean) => ((door === undefined ? shortOfEdge : door === side) ? doorGap : 0);
  const edges = edgesOf(map);
  return {
    minX: keep.minX + gapAt("W", keep.minX > edges.minX),
    maxX: keep.maxX - gapAt("E", keep.maxX < edges.maxX),
    minZ: keep.minZ + gapAt("N", keep.minZ > edges.minZ),
    maxZ: keep.maxZ - gapAt("S", keep.maxZ < edges.maxZ),
  };
};
const inBox = (box: Box, p: Spot) => p.x >= box.minX - 1e-6 && p.x <= box.maxX + 1e-6 && p.z >= box.minZ - 1e-6 && p.z <= box.maxZ + 1e-6;

const openSpots = (map: PlainsMap, box: Box, every: number) => {
  const spots: Spot[] = [];
  const edges = edgesOf(map);
  for (let x = Math.max(box.minX, edges.minX); x <= Math.min(box.maxX, edges.maxX) + 1e-9; x += every)
    for (let z = Math.max(box.minZ, edges.minZ); z <= Math.min(box.maxZ, edges.maxZ) + 1e-9; z += every)
      if (!isBlocked(PLAINS[map].layout, { x, z }) && treesOf(map).every((tree) => Math.hypot(tree.x - x, tree.z - z) >= TREE_TRUNK)) spots.push({ x, z });
  return spots;
};

const leapAt = (at: Spot, from: Spot) => {
  for (let id = 100; id < 200; id++) {
    const { field, me } = fieldWith("mountains3", at, 48, id);
    const m = put(field, "great-yeti", from, { id });
    advance(field, field.now + STEP_MS);
    if (m.move?.kind === "leap") return { field, me, m };
  }
  return null;
};

describe("a boss's new move that carries it keeps it on its ground", () => {
  test.each([
    ["mountains3", "great-yeti", "leap"],
    ["caverns4", "crystal-spider", "charge"],
  ] as const)("%s: the %s's %s ends inside it, off the rock, wherever its target stands", (map, kind, move) => {
    const boss = PLAINS[map].boss;
    if (!boss?.keep || boss.doorGap === undefined) throw new Error("no keep");
    const { keep } = boss;
    const within = (p: Spot) => inBox(standingBox(map), p);
    let made = 0;
    let byTheEdge = 0;
    for (let x = keep.minX; x <= keep.maxX; x += 2) {
      for (let z = keep.minZ; z <= keep.maxZ; z += 2) {
        for (let turn = 0; turn < 8; turn++) {
          const from = { x, z };
          const at = { x: x + Math.sin((turn * Math.PI) / 4) * 5, z: z + Math.cos((turn * Math.PI) / 4) * 5 };
          if (!within(from) || isBlocked(PLAINS[map].layout, from) || isBlocked(PLAINS[map].layout, at)) continue;
          const { field, me } = fieldWith(map, at, MONSTERS[kind].level, made + 1);
          const m = put(field, kind, from, { id: 100 + turn });
          advance(field, field.now + STEP_MS);
          if (m.move?.kind !== move) continue;
          made++;
          if (!within(at)) byTheEdge++;
          while (m.move) {
            advance(field, field.now + STEP_MS);
            Object.assign(me, at);
            expect(within(m)).toBe(true);
          }
          expect(isBlocked(PLAINS[map].layout, m)).toBe(false);
        }
      }
    }
    expect(made).toBeGreaterThan(20);
    expect(byTheEdge).toBeGreaterThan(0);
  });

  test("the Great Yeti lands on its standing ground, off every block and trunk, wherever on its shelf its target stands", () => {
    const { keep } = PLAINS.mountains3.boss ?? {};
    if (!keep) throw new Error("no keep");
    const ground = standingBox("mountains3");
    const beside = [
      ...treesOf("mountains3").flatMap((tree) => Array.from({ length: 12 }, (_, n) => ({ x: tree.x + Math.sin((n * Math.PI) / 6) * (TREE_TRUNK + 0.02), z: tree.z + Math.cos((n * Math.PI) / 6) * (TREE_TRUNK + 0.02) }))),
      ...openSpots("mountains3", { ...keep, maxX: ground.minX + 0.2 }, 0.2),
    ];
    const spots = [...openSpots("mountains3", keep, 0.6), ...beside].filter((p) => inBox(keep, p) && inBox(edgesOf("mountains3"), p) && !isBlocked(PLAINS.mountains3.layout, p));
    const middle = { x: (ground.minX + ground.maxX) / 2, z: (ground.minZ + ground.maxZ) / 2 };
    const across = { x: ground.maxX - 1, z: middle.z };
    let made = 0;
    let inTheGap = 0;
    for (const at of spots) {
      for (const from of [middle, across, { x: ground.minX, z: at.z }]) {
        const off = Math.hypot(at.x - from.x, at.z - from.z);
        if (off > 7 || off < 0.8 || isBlocked(PLAINS.mountains3.layout, from)) continue;
        const leapt = leapAt(at, from);
        if (!leapt) continue;
        const { field, me, m } = leapt;
        made++;
        if (!inBox(ground, at)) inTheGap++;
        const to = { ...(m.move?.to ?? O) };
        while (m.move) {
          Object.assign(me, at);
          advance(field, field.now + STEP_MS);
          expect(inBox(ground, m)).toBe(true);
        }
        expect(Math.hypot(m.x - to.x, m.z - to.z)).toBeLessThan(1e-6);
        expect(isBlocked(PLAINS.mountains3.layout, m)).toBe(false);
        for (const tree of treesOf("mountains3")) expect(Math.hypot(tree.x - m.x, tree.z - m.z)).toBeGreaterThanOrEqual(TREE_TRUNK - 1e-6);
      }
    }
    expect(made).toBeGreaterThan(500);
    expect(inTheGap).toBeGreaterThan(50);
  });

  test("the Great Yeti's ring is where it lands, for the phone as for the room", () => {
    const ground = standingBox("mountains3");
    const leapt = leapAt({ x: ground.minX - 1.2, z: 1 }, { x: ground.minX + 4, z: 1 });
    if (!leapt) throw new Error("no leap");
    const { field, m } = leapt;
    const told = seenMonster(m).move;
    const events: FieldEvent[] = [];
    while (m.move) events.push(...advance(field, field.now + STEP_MS));
    const landed = events.flatMap((e) => (e.kind === "landed" ? [e] : []));
    expect(landed).toHaveLength(1);
    expect(landed[0]).toMatchObject({ move: "leap", radius: moveSpecOf("great-yeti", "leap")?.radius });
    expect(told?.to).toEqual(spot2(landed[0]));
    expect(spot2(m)).toEqual(spot2(landed[0]));
    expect(landed[0].x).toBeCloseTo(ground.minX);
  });

  test("the Great Yeti's landing hurts and pushes nobody in the pass, though its ring runs a little past the shelf's edge", () => {
    const keep = PLAINS.mountains3.boss?.keep;
    const spec = moveSpecOf("great-yeti", "leap");
    if (!keep || !spec) throw new Error("no keep");
    const edge = keep.minX;
    const leapt = leapAt({ x: edge + 0.2, z: 1 }, { x: edge + 5, z: 1 });
    if (!leapt) throw new Error("no leap");
    const { field, me, m } = leapt;
    const passer = newFighter("passer", { level: 48, exp: 0 }, { x: edge - 0.2, z: 1 }, field.now);
    passer.hp = TOUGH;
    addFighter(field, passer);
    const stand = { x: edge - 0.2, z: 1 };
    const events: FieldEvent[] = [];
    while (m.move) {
      Object.assign(me, { x: edge + 0.2, z: 1 });
      Object.assign(passer, stand);
      events.push(...advance(field, field.now + STEP_MS));
    }
    expect(Math.hypot(m.x - stand.x, m.z - stand.z)).toBeLessThan(spec.radius);
    expect(events.flatMap((e) => (e.kind === "hurt" ? [e.fighter] : []))).toEqual(["me"]);
    expect(passer.hp).toBe(TOUGH);
    expect(passer.push ?? null).toBeNull();
    expect({ x: passer.x, z: passer.z }).toEqual(stand);
  });

  test("in the air the Great Yeti can be hit and isn't put off, touches nobody, and lands with no stomp or breath half done", () => {
    const from = { x: standingBox("mountains3").minX + 4, z: 1 };
    const leapt = leapAt({ x: from.x + 5, z: 1 }, from);
    if (!leapt) throw new Error("no leap");
    const { field, me, m } = leapt;
    const spec = moveSpecOf("great-yeti", "leap");
    if (!spec || !m.move) throw new Error("no spec");
    const lands = m.move.at + spec.windupMs + spec.flightMs;
    advance(field, m.move.at + spec.windupMs + 50);
    expect(m.x).toBeGreaterThan(from.x);
    expect(m.x).toBeLessThan(from.x + 1);
    Object.assign(me, { x: from.x + 4, z: m.z, heading: -Math.PI / 2, guardUntil: 0 });
    const before = m.hp;
    steer(field, "me", { attack: true });
    const events = advance(field, lands - STEP_MS);
    steer(field, "me", { attack: false });
    expect(m.hp).toBeLessThan(before);
    expect(m.push).toBeNull();
    expect(events.filter((e) => e.kind === "hurt")).toEqual([]);
    expect(m.move?.kind).toBe("leap");
    Object.assign(me, { x: from.x - 1, z: 1 });
    advance(field, lands + STEP_MS);
    expect(m.move).toBeNull();
    expect(m.stompAt).toBeNull();
    expect(m.stompAgain).toBeUndefined();
    expect(m.stunUntil - field.now).toBeGreaterThan(500);
    expect((m.nextMoveAt ?? 0) - field.now).toBeGreaterThan(2500);
    expect(m.nextStompAt).toBeGreaterThanOrEqual(m.nextMoveAt ?? Infinity);
  });

  test("both of the Great Yeti's stomps land before it leaps", () => {
    const { field, me } = fieldWith("mountains3", { x: 5, z: 1 }, 48);
    const m = put(field, "great-yeti", { x: 5, z: 2.5 }, { nextStompAt: 0 });
    const made: string[] = [];
    for (let steps = 0; steps < 3000 && made.filter((what) => what === "leap").length < 3; steps++) {
      Object.assign(me, { x: m.x, z: m.z > 2 ? m.z - 1.5 : m.z + 1.5, hp: TOUGH });
      m.chasing = "me";
      for (const e of advance(field, field.now + STEP_MS)) if (e.kind === "stomp" || e.kind === "landed") made.push(e.kind === "stomp" ? "stomp" : e.move);
    }
    expect(made.join(" ")).toBe("stomp stomp leap stomp stomp leap stomp stomp leap");
  });

  test("the Crystal Spider's charge at someone in the tunnel or the antechamber ends on its standing ground, from everywhere it can reach them", () => {
    const { layout, boss } = PLAINS.caverns4;
    if (!boss?.keep || !boss.at) throw new Error("no keep");
    const { keep } = boss;
    const middle = boss.at;
    const ground = standingBox("caverns4");
    const edges = edgesOf("caverns4");
    const outside = openSpots("caverns4", { minX: keep.maxX + 0.1, maxX: edges.maxX, minZ: edges.minZ, maxZ: edges.maxZ }, 1);
    const sides = new Set<string>();
    let made = 0;
    let furthest = -Infinity;
    for (const from of openSpots("caverns4", ground, 1.1)) {
      for (const at of outside) {
        if (Math.hypot(at.x - from.x, at.z - from.z) > 8) continue;
        const { field, me } = fieldWith("caverns4", at, 66, made + 1);
        const m = put(field, "crystal-spider", from, { id: 100 + (made % 40), nextLightsOutAt: Infinity });
        advance(field, field.now + STEP_MS);
        if (m.move?.kind !== "charge") continue;
        made++;
        sides.add(from.z < middle.z - 1 ? "north" : from.z > middle.z + 1 ? "south" : "level");
        while (m.move) {
          Object.assign(me, at);
          advance(field, field.now + STEP_MS);
          expect(inBox(ground, m)).toBe(true);
        }
        furthest = Math.max(furthest, m.x);
        expect(isBlocked(layout, m)).toBe(false);
      }
    }
    expect(made).toBeGreaterThan(45);
    expect([...sides].sort()).toEqual(["level", "north", "south"]);
    expect(furthest).toBeCloseTo(ground.maxX, 1);
    expect(furthest).toBeLessThan(keep.maxX - 1);
  });

  test("the Crystal Spider's charge at its hollow's edge runs over whoever is inside it and nobody just outside", () => {
    const keep = PLAINS.caverns4.boss?.keep;
    if (!keep) throw new Error("no keep");
    const run = (stand: Spot) => {
      for (let id = 100; id < 200; id++) {
        const { field, me } = fieldWith("caverns4", { x: keep.maxX + 0.5, z: 1 }, 66, id);
        const m = put(field, "crystal-spider", { x: keep.maxX - 5, z: 1 }, { id, nextLightsOutAt: Infinity });
        advance(field, field.now + STEP_MS);
        if (m.move?.kind !== "charge") continue;
        return { hurts: playOut(field, me, m, stand).length, x: m.x };
      }
      throw new Error("no charge");
    };
    expect(run({ x: keep.maxX - 0.2, z: 1 }).hurts).toBe(1);
    const outside = run({ x: keep.maxX + 0.05, z: 1 });
    expect(outside.x).toBeCloseTo(standingBox("caverns4").maxX);
    expect(outside.hurts).toBe(0);
  });

  test("a lights-out that falls due in the Crystal Spider's charge waits for it to end, and its next charge waits for its drop", () => {
    const from = { ...(PLAINS.caverns4.boss?.at ?? O) };
    const at = { x: from.x, z: from.z + 4 };
    const { field, me, m } = (() => {
      for (let id = 100; id < 200; id++) {
        const set = fieldWith("caverns4", at, 66, id);
        const spider = put(set.field, "crystal-spider", from, { id, nextLightsOutAt: set.field.now + 400 });
        advance(set.field, set.field.now + STEP_MS);
        if (spider.move?.kind === "charge") return { ...set, m: spider };
      }
      throw new Error("no charge");
    })();
    const saw: string[] = [];
    let charging = 0;
    let landedAt = 0;
    for (let steps = 0; steps < 4000 && charging < 2; steps++) {
      const overlap = m.move?.kind === "charge" && ((m.aloftSince ?? null) !== null || m.stompAt !== null);
      expect(overlap).toBe(false);
      if (m.move && saw.at(-1) !== m.move.kind) {
        saw.push(m.move.kind);
        if (m.move.kind === "charge") charging++;
        if (m.move.kind === "charge" && landedAt > 0) {
          expect(field.now - landedAt).toBeGreaterThanOrEqual(2900);
          expect(m.trampled).toEqual([]);
        }
      }
      if (!m.move && (m.aloftSince ?? null) === null) Object.assign(me, { x: m.x, z: m.z > from.z ? m.z - 2 : m.z + 2, hp: TOUGH });
      m.nextStompAt = Infinity;
      if (landedAt > 0) m.nextLightsOutAt = Infinity;
      for (const e of advance(field, field.now + STEP_MS)) if (e.kind === "landed" && e.move === "drop") landedAt = field.now;
    }
    expect(saw.slice(0, 3)).toEqual(["charge", "screech", "drop"]);
    expect(saw.slice(3)).toContain("charge");
    expect(m.aloftSince ?? null).toBeNull();
  });

  test("the Great Yeti never leaps at someone down in the pass", () => {
    const keep = PLAINS.mountains3.boss?.hall;
    if (!keep) throw new Error("no keep");
    const edges = edgesOf("mountains3");
    const spots = [
      { x: keep.minX - 0.5, z: (keep.minZ + keep.maxZ) / 2 },
      { x: keep.maxX + 0.5, z: (keep.minZ + keep.maxZ) / 2 },
      { x: (keep.minX + keep.maxX) / 2, z: keep.minZ - 0.5 },
      { x: (keep.minX + keep.maxX) / 2, z: keep.maxZ + 0.5 },
    ].filter((p) => p.x > edges.minX && p.x < edges.maxX && p.z > edges.minZ && p.z < edges.maxZ);
    expect(spots.length).toBeGreaterThan(0);
    for (const at of spots) {
      const inward = { x: Math.max(keep.minX + 2, Math.min(keep.maxX - 2, at.x)), z: Math.max(keep.minZ + 2, Math.min(keep.maxZ - 2, at.z)) };
      for (let seed = 1; seed <= 20; seed++) {
        const { field } = fieldWith("mountains3", at, 48, seed);
        const m = put(field, "great-yeti", inward, { id: 100 + seed });
        advance(field, field.now + STEP_MS);
        expect(m.move ?? null).toBeNull();
      }
    }
  });
});

describe("the new moves stay in line with what the monster already did", () => {
  test.each([...NEW_MOVES, { kind: "giant-monkey" as const, move: null }])("$kind: one hit and a touch together leave any class of its map's level standing", ({ kind, move }) => {
    const spec = move ? moveSpecOf(kind, move) : stompOf(kind);
    if (!spec) throw new Error("no spec");
    const entry = Math.max(1, Math.min(...PLAINS_MAPS.filter((map) => PLAINS[map].monsters.includes(kind) || PLAINS[map].boss?.kind === kind).map((map) => PLAINS[map].recommended[0])));
    const most = Math.ceil((spec.damage.max + MONSTERS[kind].touch.max) * strengthOf(kind));
    for (const job of entry < 10 ? [undefined] : JOB_IDS) expect(most).toBeLessThan(maxHp(entry, job));
  });
});

describe("slowed by a new move, there is still time to walk out of what comes next", () => {
  const moveOf = (m: Monster) => m.move ?? null;

  const SLOWS: { kind: MonsterKind; move: MoveKind; level: number }[] = [
    { kind: "giant-snail", move: "throw", level: 6 },
    { kind: "sand-wyrm", move: "breath", level: 57 },
    { kind: "mummy", move: "breath", level: 27 },
  ];

  test.each(SLOWS)("the $kind's slow is over before its next attack can begin, and it is slower than a slowed walk", ({ kind, move }) => {
    const spec = moveSpecOf(kind, move);
    if (!spec) throw new Error("no spec");
    expect(spec.chillMs).toBeGreaterThan(0);
    expect(spec.gapMs.min).toBeGreaterThanOrEqual(spec.chillMs ?? Infinity);
    expect(MONSTERS[kind].chaseSpeed).toBeLessThan(WALK_SPEED * CHILLED_PACE);
  });

  test.each(SLOWS.flatMap((slow) => [1, 2, 3, 4, 5, 6].filter((off) => off <= (moveSpecOf(slow.kind, slow.move)?.triggerRange ?? 0)).map((off) => ({ ...slow, off }))))("the $kind's $move from $off off: whoever walks away from the next warning is not hurt by it", ({ kind, move, level, off }) => {
    const nexts = new Set<string>();
    for (let seed = 1; seed <= 24; seed++) {
      const at = { x: 0, z: off };
      const { field, me } = fieldWith(OPEN, at, level, seed);
      const m = put(field, kind, O, { id: 100 + seed, nextStompAt: 0, slammedLast: true });
      advance(field, field.now + STEP_MS);
      if (m.move?.kind !== move) continue;
      while (m.move) {
        Object.assign(me, at);
        advance(field, field.now + STEP_MS);
      }
      expect((me.chilledUntil ?? 0) > field.now).toBe(true);
      while (!m.move && m.stompAt === null && field.now < START + 30_000) {
        Object.assign(m, O);
        Object.assign(me, { ...at, hp: TOUGH });
        advance(field, field.now + STEP_MS);
      }
      const next = moveOf(m)?.kind ?? (m.stompAt !== null ? "stomp" : "none");
      nexts.add(next);
      const events: FieldEvent[] = [];
      while (m.move || m.stompAt !== null) {
        const now = moveOf(m);
        const from = now?.kind === "burrow" ? now.to : m;
        const dx = me.x - from.x;
        const dz = me.z - from.z;
        const length = Math.hypot(dx, dz);
        const way = now?.kind === "breath" ? { x: Math.cos(m.heading), z: -Math.sin(m.heading) } : length > 1e-6 ? { x: dx / length, z: dz / length } : { x: 1, z: 0 };
        steer(field, "me", { walkTo: { x: me.x + way.x * 3, z: me.z + way.z * 3 } });
        events.push(...advance(field, field.now + STEP_MS));
      }
      expect(events.filter((e) => e.kind === "hurt"), `${kind} ${next}, seed ${seed}`).toEqual([]);
    }
    expect(nexts.size).toBeGreaterThan(0);
    expect(nexts.has("none")).toBe(false);
    const expected = [...(off <= (stompOf(kind)?.triggerRange ?? 0) ? ["stomp"] : []), ...(kind === "sand-wyrm" && off > 3 ? ["burrow"] : [])];
    for (const what of expected) expect(nexts).toContain(what);
  });

  test.each([1, 2, 2.8])("a Mummy's dust from %s off: whoever walks away slowed is never touched", (off) => {
    const at = { x: 0, z: off };
    const { field, me, m } = started(OPEN, "mummy", "breath", O, at);
    playOut(field, me, m, at);
    expect((me.chilledUntil ?? 0) > field.now).toBe(true);
    steer(field, "me", { walkTo: { x: 0, z: 9 } });
    const events: FieldEvent[] = [];
    while (field.now < (me.chilledUntil ?? 0)) events.push(...advance(field, field.now + STEP_MS));
    expect(events.filter((e) => e.kind === "hurt")).toEqual([]);
  });
});

describe("a pack turns on you without all lunging at once", () => {
  test("wolves called by one that was hit begin their lunges in their own time", () => {
    let begun = 0;
    let together = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { field, me } = fieldWith(OPEN, { x: 0, z: 2 }, 39, seed);
      const leader = put(field, "wolf", O, { id: 100 + seed * 10, chasing: null, hp: 1e6 });
      const pack = [1, 2, 3, 4].map((n) => ({ ...leader, id: leader.id + n, x: Math.sin(n) * 1.2, z: 2 + Math.cos(n) * 2.4, damage: {} }));
      field.monsters = [leader, ...pack];
      Object.assign(me, { heading: Math.PI });
      steer(field, "me", { attack: true });
      const first = new Map<number, number>();
      for (let steps = 0; steps < 100; steps++) {
        Object.assign(me, { x: 0, z: 2, hp: TOUGH });
        advance(field, field.now + STEP_MS);
        steer(field, "me", { attack: false });
        for (const m of pack) if (m.move && !first.has(m.id)) first.set(m.id, m.move.at);
      }
      expect(pack.every((m) => m.chasing === "me")).toBe(true);
      const times = [...first.values()].sort((a, b) => a - b);
      begun += times.length;
      together += times.filter((t, n) => n > 0 && t - times[n - 1] < 500).length;
    }
    expect(begun).toBeGreaterThan(60);
    expect(together / begun).toBeLessThan(0.35);
  });
});

describe("a Warrior's Charge stuns a monster in the middle of its new move", () => {
  test.each([
    ["skeleton", "throw"],
    ["mummy", "breath"],
  ] as const)("the %s mid-%s", (kind, move) => {
    for (let seed = 1; seed <= 60; seed++) {
      const field = newField("ruins2", START, seed);
      field.bossAt = null;
      const start = PLAINS.ruins2.start;
      addFighter(field, newFighter("me", { level: 30, exp: 0 }, start, START, undefined, {}, [], "warrior", [{ id: "rush", level: 5 }]));
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      const me = field.fighters.me;
      const m = put(field, kind, { x: start.x, z: start.z + (kind === "skeleton" ? 2.7 : 2) }, { id: 100 + seed });
      advance(field, field.now + STEP_MS);
      if (m.move?.kind !== move) continue;
      if (kind === "skeleton") advance(field, field.now + 500);
      me.heading = 0;
      askCast(field, "me", "rush", "cast", null);
      const events = advance(field, field.now + 2 * STEP_MS);
      expect(events.some((e) => e.kind === "hit" && e.monster === m.id)).toBe(true);
      expect(m.move?.kind).toBe(move);
      expect((m.dazedUntil ?? 0) > field.now).toBe(true);
      expect((seenMonster(m).dazedUntil ?? 0) > field.now).toBe(true);
      return;
    }
    throw new Error(`${kind} never made its ${move}`);
  });
});

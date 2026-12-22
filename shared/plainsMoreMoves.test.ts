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
  PLAINS,
  PLAINS_MAPS,
  SPAWN_MS,
  starMarks,
  STEP_MS,
  STOMP_RADIUS,
  STOMP_WINDUP_MS,
  stompOf,
  strengthOf,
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

describe("a boss's new move that carries it keeps it on its ground", () => {
  test.each([
    ["mountains3", "great-yeti", "leap"],
    ["caverns4", "crystal-spider", "charge"],
  ] as const)("%s: the %s's %s ends inside it, off the rock, wherever its target stands", (map, kind, move) => {
    const boss = PLAINS[map].boss;
    if (!boss?.keep || boss.doorGap === undefined) throw new Error("no keep");
    const { keep, doorGap } = boss;
    const edges = edgesOf(map);
    const ground = {
      minX: keep.minX > edges.minX ? keep.minX + doorGap : keep.minX,
      maxX: keep.maxX < edges.maxX ? keep.maxX - doorGap : keep.maxX,
      minZ: keep.minZ > edges.minZ ? keep.minZ + doorGap : keep.minZ,
      maxZ: keep.maxZ < edges.maxZ ? keep.maxZ - doorGap : keep.maxZ,
    };
    const within = (p: Spot) => p.x >= ground.minX - 1e-6 && p.x <= ground.maxX + 1e-6 && p.z >= ground.minZ - 1e-6 && p.z <= ground.maxZ + 1e-6;
    let made = 0;
    let byTheEdge = 0;
    for (let x = keep.minX; x <= keep.maxX; x += 2.5) {
      for (let z = keep.minZ; z <= keep.maxZ; z += 2.5) {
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

  test("the Great Yeti never leaps at someone down in the pass", () => {
    const keep = PLAINS.mountains3.boss?.keep;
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

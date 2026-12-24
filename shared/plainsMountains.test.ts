import { describe, expect, test } from "vitest";
import {
  acceptClaim,
  addFighter,
  advance,
  askCast,
  climbMs,
  TAKEOFF_MS,
  BOSS_FIRST_MAX_MS,
  BOSS_FIRST_MIN_MS,
  bossDropFor,
  bossDrops,
  BUMP_GUARD_MS,
  GATE_SPOTS,
  GREAT_YETI_BANNER,
  GREAT_YETI_KIND,
  isBossKind,
  isPlainsMap,
  levelToEnter,
  maxHp,
  MONSTERS,
  MONSTERS_BEFORE,
  monsterExp,
  moveSpecOf,
  newField,
  newFighter,
  removeFighter,
  ORBIT_RADIUS,
  PACK_APART_MS,
  PLAINS,
  PORTAL_STAND_MS,
  portalAt,
  questExp,
  questGoal,
  questsAfterKills,
  questsOn,
  QUESTS,
  recommendedLabel,
  saveDue,
  shutGateAt,
  SIGNPOST_REACH,
  spoilPrice,
  steer,
  STEP_MS,
  tooLowFor,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
  type PlainsMap,
} from "./plains";
import { upgradeFrom } from "./plainsJobs";
import { isPlace, WALK_SPEED } from "./world";

const START = 50_000;
const LEVEL = 43;
const MOUNTAINS = ["mountains1", "mountains2", "mountains3"] as const satisfies readonly PlainsMap[];
const KINDS: readonly MonsterKind[] = ["mountain-goat", "wolf", "eagle", "yeti"];

const ofKind = <K extends FieldEvent["kind"]>(events: readonly FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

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

const fieldWith = (map: PlainsMap, fighters: { id: string; at: { x: number; z: number } }[], monsters: Monster[]) => {
  const field = newField(map, START, 3);
  for (const f of fighters) addFighter(field, newFighter(f.id, { level: LEVEL, exp: 0 }, f.at, START));
  field.monsters = monsters;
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

const swingUntilHit = (field: Field, who: string, until: number) => {
  steer(field, who, { attack: true });
  while (field.now < until) {
    if (ofKind(advance(field, field.now + STEP_MS), "hit").length > 0) return true;
  }
  return false;
};

// The Outpost's gate up to The Mountains 1, wherever its drawing puts it (docs/plains/plans/map-layouts.md).
const OUTPOST_TO_MOUNTAINS = PLAINS.outpost.portals.find((p) => p.to === "mountains1") ?? { x: NaN, z: NaN };

describe("The Mountains 1 to 3 (guide #862, work item 3)", () => {
  test("The Outpost's far gate leads to The Mountains 1, then on to 2 and 3 and back, and The Mountains 3 on to The Desert 1, Lv. 35-39, 39-43 and 43-47 (Daniel, 10 Dec)", () => {
    expect(PLAINS.outpost.portals.find((p) => p.to === "mountains1")).toMatchObject({ side: "N", title: "The Mountains 1" });
    expect(PLAINS.ruins3.portals.some((p) => p.to === "mountains1")).toBe(false);
    expect(PLAINS.mountains1.portals.map((p) => p.to)).toEqual(["outpost", "mountains2"]);
    expect(PLAINS.mountains2.portals.map((p) => p.to)).toEqual(["mountains1", "mountains3"]);
    expect(PLAINS.mountains3.portals.map((p) => p.to)).toEqual(["mountains2", "desert1", "caverns1"]);
    expect(PLAINS.mountains3.portals.find((p) => p.to === "desert1")).toMatchObject({ side: "N", title: "The Desert 1" });
    expect(MOUNTAINS.map(recommendedLabel)).toEqual(["Lv. 35-39", "Lv. 39-43", "Lv. 43-47"]);
    expect(MOUNTAINS.map(levelToEnter)).toEqual([35, 39, 43]);
    expect(tooLowFor(34, "mountains1")).toBe(true);
    expect(tooLowFor(35, "mountains1")).toBe(false);
    expect(tooLowFor(42, "mountains3")).toBe(true);
    expect(MOUNTAINS.map((map) => PLAINS[map].title)).toEqual(["The Mountains 1", "The Mountains 2", "The Mountains 3"]);
    for (const map of MOUNTAINS) expect(PLAINS[map]).toMatchObject({ maxKillsPerMinute: 20, signpost: { quests: map } });
    for (const map of MOUNTAINS) expect(isPlace(map)).toBe(true);
    expect(isPlainsMap("mountains")).toBe(false);
  });

  test("no gate is shut any more: The Outpost's far gate is a portal, and no map has a shut gate", () => {
    expect(portalAt("outpost", OUTPOST_TO_MOUNTAINS)?.to).toBe("mountains1");
    for (const map of Object.keys(PLAINS) as PlainsMap[]) {
      expect(PLAINS[map].shut, map).toBeUndefined();
      for (const gate of GATE_SPOTS) expect(shutGateAt(map, gate), map).toBeNull();
    }
  });

  test("a Lv. 1 fighter on The Outpost's far gate is taken to The Mountains 1: portals take anyone", () => {
    const field = fieldWith("outpost", [{ id: "me", at: OUTPOST_TO_MOUNTAINS }], []);
    field.fighters.me.level = 1;
    expect(ofKind(stepTo(field, START + PORTAL_STAND_MS + 100), "portal")[0]).toMatchObject({ fighter: "me", to: "mountains1" });
  });

  test("two of the easier monster spawn for each harder one: goats and wolves, wolves and eagles, eagles and yetis (Q6)", () => {
    expect(PLAINS.mountains1.monsters).toEqual(["mountain-goat", "mountain-goat", "wolf"]);
    expect(PLAINS.mountains2.monsters).toEqual(["wolf", "wolf", "eagle"]);
    expect(PLAINS.mountains3.monsters).toEqual(["eagle", "eagle", "yeti"]);
    for (const map of MOUNTAINS) {
      const [easy, , hard] = PLAINS[map].monsters;
      expect(MONSTERS[hard].level - MONSTERS[easy].level, map).toBeGreaterThanOrEqual(2);
      expect(MONSTERS[hard].level, map).toBeLessThanOrEqual(PLAINS[map].recommended[1] ?? 0);
    }
  });

  test("pines along the edges, none near a gate, the signpost or the start", () => {
    for (const map of MOUNTAINS) {
      const spec = PLAINS[map];
      // The Mountains 1 has none: its ledges are too narrow for a trunk to keep clear of the rock (plains.ts, PASS_ROAD).
      expect(spec.trees.length > 0, map).toBe(map !== "mountains1");
      for (const tree of spec.trees) {
        expect(tree.kind).toBe("pine");
        for (const gate of spec.portals) expect(distance(tree, gate), `${map} ${tree.id}`).toBeGreaterThanOrEqual(2.2);
        expect(distance(tree, spec.start), `${map} ${tree.id}`).toBeGreaterThanOrEqual(2.2);
        if (spec.signpost) expect(distance(tree, spec.signpost), `${map} ${tree.id}`).toBeGreaterThan(SIGNPOST_REACH);
      }
    }
  });

  test("the ladder: goat 36, wolf 38, eagle 42, yeti 46, each with more HP, touching harder and paying monsterExp of its level", () => {
    expect(KINDS.map((kind) => MONSTERS[kind].level)).toEqual([36, 38, 42, 46]);
    for (let i = 0; i < KINDS.length; i++) {
      expect(MONSTERS_BEFORE[KINDS[i]].exp).toBe(monsterExp(MONSTERS[KINDS[i]].level));
      expect(isBossKind(KINDS[i])).toBe(false);
      if (i === 0) {
        expect(MONSTERS[KINDS[i]].hp).toBeGreaterThan(MONSTERS["stone-golem"].hp);
        expect(MONSTERS[KINDS[i]].touch.min).toBeGreaterThan(MONSTERS["stone-golem"].touch.min);
        continue;
      }
      expect(MONSTERS[KINDS[i]].hp).toBeGreaterThan(MONSTERS[KINDS[i - 1]].hp);
      expect(MONSTERS[KINDS[i]].touch.min).toBeGreaterThan(MONSTERS[KINDS[i - 1]].touch.min);
      expect(MONSTERS[KINDS[i]].exp).toBeGreaterThan(MONSTERS[KINDS[i - 1]].exp);
    }
  });
});

describe("the mountain goat butts (Q6: \"Goats butt (bull charge)\")", () => {
  const butt = moveSpecOf("mountain-goat", "charge");

  test("a bull's charge, but a short slow one: 3.5 units in 520 ms, harder than its touch", () => {
    const bull = moveSpecOf("bull", "charge");
    if (!butt || !bull) throw new Error("expected charges");
    expect(butt.reach).toBeLessThan(bull.reach);
    expect(butt.flightMs).toBe(520);
    expect(butt.reach / butt.flightMs).toBeLessThan(bull.reach / bull.flightMs);
    expect(butt.triggerRange).toBeLessThan(bull.triggerRange);
    expect(butt.damage.min).toBeGreaterThan(MONSTERS["mountain-goat"].touch.max);
  });

  test("it lowers its head for 1.1 s, then runs 3.5 units, hitting the fighter in its lane once and not the one beside it", () => {
    if (!butt) throw new Error("expected a butt");
    const m = monster("mountain-goat", { x: 0, z: 0 }, "target");
    const field = fieldWith("mountains1", [{ id: "target", at: { x: 0, z: 2 } }, { id: "side", at: { x: 1, z: 1 } }], [m]);
    stepTo(field, START + STEP_MS);
    const began = START + STEP_MS;
    expect(m.move).toMatchObject({ kind: "charge", at: began, from: { x: 0, z: 0 } });
    expect(m.move?.to.z).toBeCloseTo(3.5);
    stepTo(field, began + butt.windupMs);
    expect(m.z).toBe(0);
    // 520 ms lands on the next 50 ms step.
    const events = stepTo(field, began + butt.windupMs + Math.ceil(butt.flightMs / STEP_MS) * STEP_MS);
    expect(m.z).toBeCloseTo(3.5);
    expect(ofKind(events, "hurt").filter((e) => e.fighter === "target")).toHaveLength(1);
    expect(field.fighters.side.hp).toBe(maxHp(LEVEL));
    expect(m.stunUntil).toBe(field.now + 900);
  });

  test("someone 4 units off is out of its reach: it walks closer first", () => {
    const m = monster("mountain-goat", { x: 0, z: 0 }, "target");
    const field = fieldWith("mountains1", [{ id: "target", at: { x: 0, z: 4 } }], [m]);
    stepTo(field, START + STEP_MS);
    expect(m.move ?? null).toBeNull();
    expect(m.moving).toBe(true);
  });
});

// Daniel, 23 Dec 2026: "make the mountains mobs wolf and the other mobs less aggressive with their moves, take a bit
// longer, and make the other mob slower than the wolf and even charging have a longer charge time and slower charge".
describe("calmer monsters in The Mountains (Daniel, 23 Dec 2026)", () => {
  test("every Mountains monster is slower than the wolf", () => {
    const kinds = new Set(MOUNTAINS.flatMap((map) => [...PLAINS[map].monsters]));
    expect([...kinds].sort()).toEqual([...KINDS].sort());
    for (const kind of kinds) if (kind !== "wolf") expect(MONSTERS[kind].chaseSpeed, kind).toBeLessThan(MONSTERS.wolf.chaseSpeed);
  });

  test("their paces, warnings, attacks and gaps", () => {
    const pace = (kind: MonsterKind) => MONSTERS[kind].chaseSpeed / WALK_SPEED;
    expect(KINDS.map(pace).map((share) => Number(share.toFixed(2)))).toEqual([0.55, 0.7, 0.6, 0.45]);
    expect(MONSTERS["mountain-goat"].move).toMatchObject({ windupMs: 1100, flightMs: 520, recoverMs: 900, gapMs: { min: 5000, max: 8000 } });
    expect(MONSTERS.wolf.move).toMatchObject({ windupMs: 850, flightMs: 340, gapMs: { min: 7000, max: 10_000 } });
    expect(MONSTERS.eagle.move).toMatchObject({ windupMs: 850, flightMs: 650, gapMs: { min: 5000, max: 7500 } });
    expect(MONSTERS.yeti.stomp).toMatchObject({ windupMs: 1700, gapMs: { min: 6000, max: 9000 } });
  });

  test("a pack ready to lunge at the same moment goes one at a time, 0.9 s apart or more", () => {
    const pack = [0, 1, 2, 3, 4].map((n) => monster("wolf", { x: Math.sin(n * 1.25) * 2, z: 4.2 + Math.cos(n * 1.25) * 2 }, "me", { id: n + 1, nextMoveAt: START }));
    const field = fieldWith("mountains2", [{ id: "me", at: { x: 0, z: 4.2 } }], pack);
    const begun = new Map<number, number>();
    while (field.now < START + 7000) {
      Object.assign(field.fighters.me, { x: 0, z: 4.2, hp: 100_000, push: null });
      advance(field, field.now + STEP_MS);
      for (const m of pack) if (m.move && !begun.has(m.id)) begun.set(m.id, m.move.at);
    }
    const times = [...begun.values()].sort((a, b) => a - b);
    expect(times).toHaveLength(5);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(PACK_APART_MS);
  });

  test("a wolf still waits when the packmate lunging at the same fighter has lost them (a Smoke Screen; CodeRabbit on #1055)", () => {
    const spec = MONSTERS.wolf.move;
    if (!spec) throw new Error("expected the wolf's lunge");
    const lunged = (chases: string) => {
      const mate = monster("wolf", { x: 3, z: 0 }, null, { id: 1, move: { kind: "lunge", at: START, from: { x: 3, z: 0 }, to: { x: 1, z: 0 }, chases } });
      const wolf = monster("wolf", { x: -2, z: 0 }, "me", { id: 2, nextMoveAt: START });
      const field = fieldWith("mountains1", [{ id: "me", at: { x: 0, z: 0 } }, { id: "other", at: { x: 9, z: 5 } }], [mate, wolf]);
      for (let t = 0; t < PACK_APART_MS - 2 * STEP_MS; t += STEP_MS) {
        Object.assign(field.fighters.me, { x: 0, z: 0, hp: 100_000, push: null });
        advance(field, field.now + STEP_MS);
        if (wolf.move) return true;
      }
      return false;
    };
    expect(lunged("me")).toBe(false);
    expect(lunged("other")).toBe(true);
  });
});

describe("wolves hunt in packs (Daniel, 9 Dec, 5:31pm: \"wolf packs\")", () => {
  test("the wolf you hit turns on you, and so does every idle wolf within 5 units of it; one further off, or chasing someone else, doesn't", () => {
    const hit = monster("wolf", { x: 0, z: 0 }, null, { id: 1 });
    const near = monster("wolf", { x: 3, z: -2 }, null, { id: 2 });
    const far = monster("wolf", { x: -5.5, z: -2 }, null, { id: 3 });
    const busy = monster("wolf", { x: 2, z: -1 }, "other", { id: 4 });
    const goat = monster("mountain-goat", { x: 1, z: -1 }, null, { id: 5 });
    const field = fieldWith("mountains1", [{ id: "me", at: { x: 0, z: 1 } }, { id: "other", at: { x: 6, z: 5 } }], [hit, near, far, busy, goat]);
    field.fighters.me.heading = Math.PI;
    expect(swingUntilHit(field, "me", START + 1000)).toBe(true);
    expect(hit.chasing).toBe("me");
    expect(near.chasing).toBe("me");
    expect(far.chasing).toBeNull();
    expect(busy.chasing).toBe("other");
    expect(goat.chasing).toBeNull();
  });

  test("a wolf already chasing you doesn't call the pack again when hit", () => {
    const hit = monster("wolf", { x: 0, z: 0 }, "me", { id: 1 });
    const near = monster("wolf", { x: 2, z: -1 }, null, { id: 2 });
    const field = fieldWith("mountains1", [{ id: "me", at: { x: 0, z: 1 } }], [hit, near]);
    field.fighters.me.heading = Math.PI;
    expect(swingUntilHit(field, "me", START + 1000)).toBe(true);
    expect(near.chasing).toBeNull();
  });

  test("a wolf that has only just appeared isn't pulled in", () => {
    const hit = monster("wolf", { x: 0, z: 0 }, null, { id: 1 });
    const fresh = monster("wolf", { x: 2, z: -1 }, null, { id: 2, bornAt: START });
    const field = fieldWith("mountains1", [{ id: "me", at: { x: 0, z: 1 } }], [hit, fresh]);
    field.fighters.me.heading = Math.PI;
    expect(swingUntilHit(field, "me", START + 400)).toBe(true);
    expect(fresh.chasing).toBeNull();
  });

  test("wolves spawn near each other: each new wolf beside one already there, unless that is too close to someone", () => {
    for (const seed of [1, 7, 42, 99, 2024]) {
      const field = newField("mountains2", START, seed);
      addFighter(field, newFighter("a", { level: LEVEL, exp: 0 }, PLAINS.mountains2.start, START));
      const wolves = field.monsters.filter((m) => m.kind === "wolf");
      expect(wolves.length, `seed ${seed}`).toBeGreaterThanOrEqual(3);
      const alone = wolves.filter((w) => !wolves.some((other) => other !== w && distance(w, other) <= 2.4 + 1e-9));
      expect(alone.length, `seed ${seed}`).toBeLessThanOrEqual(1);
    }
    const eagles = newField("mountains3", START, 7);
    addFighter(eagles, newFighter("a", { level: LEVEL, exp: 0 }, PLAINS.mountains3.start, START));
    expect(eagles.monsters.some((m) => m.kind === "wolf")).toBe(false);
  });
});

describe("the eagle dives from much further than the hawk (Daniel, 9 Dec, 5:31pm)", () => {
  const eagle = moveSpecOf("eagle", "dive");

  test("it circles 6 units out (the hawk 2.4) and dives from up to 7 units (the hawk 6), harder than its touch", () => {
    const hawk = moveSpecOf("hawk", "dive");
    if (!eagle || !hawk) throw new Error("expected dives");
    expect(eagle.orbit).toBe(6);
    expect(hawk.orbit).toBeUndefined();
    expect(ORBIT_RADIUS).toBe(2.4);
    expect(eagle.triggerRange).toBeGreaterThan(hawk.triggerRange);
    expect(eagle.damage.min).toBeGreaterThan(MONSTERS.eagle.touch.max);
  });

  test("aloft, it circles whoever it chases at about 6 units", () => {
    const m = monster("eagle", { x: 0, z: 3 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 60_000 });
    const field = fieldWith("mountains2", [{ id: "target", at: { x: 0, z: 0 } }], [m]);
    field.fighters.target.hp = 100_000;
    stepTo(field, START + 4000);
    expect(distance(m, field.fighters.target)).toBeGreaterThan(5.2);
    expect(distance(m, field.fighters.target)).toBeLessThan(6.8);
  });

  test("after a dive it stays low, then climbs back out to its orbit before it dives again (CodeRabbit on #877)", () => {
    if (!eagle) throw new Error("expected a dive");
    const m = monster("eagle", { x: 0, z: 0.5 }, "target", { aloftSince: null, lowUntil: START + 100, nextMoveAt: START + 1000, restUntil: 0 });
    const field = fieldWith("mountains2", [{ id: "target", at: { x: 0, z: 0 } }], [m]);
    field.fighters.target.hp = 100_000;
    const diving = (): Monster["move"] => m.move;
    let from: { x: number; z: number } | null = null;
    let at = 0;
    while (from === null && field.now < START + 20_000) {
      advance(field, field.now + STEP_MS);
      const move = diving();
      if (move) {
        from = move.from;
        at = field.now;
      }
    }
    if (!from) throw new Error("no dive");
    expect(at - (START + 100)).toBeGreaterThanOrEqual(climbMs("eagle", eagle.orbit ?? 0) - STEP_MS);
    expect(distance(from, field.fighters.target)).toBeGreaterThan(4.5);
  });

  test("pinned just after it takes off, it still climbs out to its orbit before it dives again (CodeRabbit on #877)", () => {
    if (!eagle) throw new Error("expected a dive");
    const m = monster("eagle", { x: 0, z: 0.5 }, "target", { aloftSince: null, lowUntil: START + 100, nextMoveAt: START + 1000, restUntil: 0 });
    const field = fieldWith("mountains2", [{ id: "target", at: { x: 0, z: 0 } }], [m]);
    field.fighters.target.hp = 100_000;
    const diving = (): Monster["move"] => m.move;
    while (m.aloftSince === null || m.aloftSince === undefined) advance(field, field.now + STEP_MS);
    // Pinned for 3 s (Pinning Shot at rank 10) once it is off the ground.
    advance(field, (m.aloftSince ?? 0) + TAKEOFF_MS + STEP_MS);
    m.pinnedUntil = field.now + 3000;
    let from: { x: number; z: number } | null = null;
    while (from === null && field.now < START + 20_000) {
      advance(field, field.now + STEP_MS);
      from = diving()?.from ?? null;
    }
    if (!from) throw new Error("no dive");
    expect(distance(from, field.fighters.target)).toBeGreaterThan(4.5);
  });

  test("landed on someone in a corner of the field, it still climbs away before it dives again (CodeRabbit on #877)", () => {
    if (!eagle) throw new Error("expected a dive");
    const corner = { x: PLAINS.mountains2.layout.edges.maxX, z: PLAINS.mountains2.layout.edges.maxZ };
    const m = monster("eagle", corner, "target", { aloftSince: null, lowUntil: START + 100, nextMoveAt: START + 1000, restUntil: 0 });
    const field = fieldWith("mountains2", [{ id: "target", at: corner }], [m]);
    field.fighters.target.hp = 100_000;
    const diving = (): Monster["move"] => m.move;
    while (m.aloftSince === null || m.aloftSince === undefined) advance(field, field.now + STEP_MS);
    let from: { x: number; z: number } | null = null;
    while (from === null && field.now < START + 20_000) {
      advance(field, field.now + STEP_MS);
      from = diving()?.from ?? null;
    }
    if (!from) throw new Error("no dive");
    expect(distance(from, field.fighters.target)).toBeGreaterThan(4.5);
  });

  test("from 6 units off it dives to where its target stands and hurts whoever is still in the ring; its shock wave then throws out whoever stood near, and it stays low", () => {
    if (!eagle?.wave) throw new Error("expected a dive with a shock wave");
    // Under the spur, where The Mountains 2's road bends round (its middle is rock).
    const at = { x: 0, z: 4.2 };
    const m = monster("eagle", { x: at.x + 6, z: at.z }, "target", { aloftSince: START - 1000, nextMoveAt: START + 100 });
    const near = { x: at.x - 1.5, z: at.z - 1 };
    const field = fieldWith("mountains2", [{ id: "target", at }, { id: "near", at: near }, { id: "clear", at: { x: at.x - 2.6, z: at.z + 0.4 } }], [m]);
    stepTo(field, START + 100);
    expect(m.move).toMatchObject({ kind: "dive", to: at });
    expect(distance(m.move?.from ?? m, at)).toBeGreaterThan(5.5);
    const landing = START + 100 + eagle.windupMs + eagle.flightMs;
    const events = stepTo(field, landing);
    expect(ofKind(events, "landed")).toEqual([{ kind: "landed", monster: 7, move: "dive", x: at.x, z: at.z, radius: eagle.radius }]);
    const hit = field.fighters.target.hp;
    expect(hit).toBeLessThan(maxHp(LEVEL));
    expect(field.fighters.near.hp).toBe(maxHp(LEVEL));
    // Not done yet: it waits on the mark for its wave, low and not taking off.
    expect(m.move).not.toBeNull();
    expect(m).toMatchObject({ x: at.x, z: at.z });
    const wave = stepTo(field, landing + eagle.wave.ms);
    expect(ofKind(wave, "landed")).toEqual([{ kind: "landed", monster: 7, move: "dive", x: at.x, z: at.z, radius: eagle.wave.radius }]);
    expect(field.fighters.target.hp).toBe(hit);
    expect(field.fighters.near.hp).toBeLessThan(maxHp(LEVEL));
    const push = field.fighters.near.push;
    expect((push?.x ?? 0) * (near.x - at.x) + (push?.z ?? 0) * (near.z - at.z)).toBeGreaterThan(0);
    expect(field.fighters.clear.hp).toBe(maxHp(LEVEL));
    expect(m.move).toBeNull();
    expect(m.lowUntil).toBe(field.now + (eagle.lowMs ?? 0));
  });
});

// CodeRabbit on #984: an eagle down on its mark still sends out its wave when whoever it dived at leaves.
test("the eagle's shock wave still goes out once it has landed, when whoever it dived at leaves the map", () => {
  const eagle = MONSTERS.eagle.move;
  if (!eagle?.wave) throw new Error("expected a dive with a shock wave");
  const at = { x: 0, z: 4.2 };
  const m = monster("eagle", { x: at.x + 6, z: at.z }, "target", { aloftSince: START - 1000, nextMoveAt: START + 100 });
  const field = fieldWith("mountains2", [{ id: "target", at }, { id: "near", at: { x: at.x - 1.5, z: at.z - 1 } }], [m]);
  const landing = START + 100 + eagle.windupMs + eagle.flightMs;
  stepTo(field, landing);
  expect(m.move?.landed).toBe(1);
  removeFighter(field, "target");
  const wave = stepTo(field, landing + eagle.wave.ms);
  expect(ofKind(wave, "landed")).toHaveLength(1);
  expect(field.fighters.near.hp).toBeLessThan(maxHp(LEVEL));
});

// Fable on #984: from the ring's first frame, someone standing on the mark has to be able to get clear of the wave too.
test("the eagle's shock wave can be outwalked: its target, setting off a quarter second after the ring shows, at deep snow's pace, is hurt by nothing", () => {
  const eagle = MONSTERS.eagle.move;
  if (!eagle?.wave) throw new Error("expected a dive with a shock wave");
  const at = { x: 0, z: 4.2 };
  const m = monster("eagle", { x: at.x + 6, z: at.z }, "target", { aloftSince: START - 1000, nextMoveAt: START + 100 });
  const field = fieldWith("mountains2", [{ id: "target", at }], [m]);
  stepTo(field, START + 100);
  expect(m.move).toMatchObject({ kind: "dive", to: at });
  const me = field.fighters.target;
  const pace = 0.7 * WALK_SPEED;
  const end = START + 100 + eagle.windupMs + eagle.flightMs + eagle.wave.ms;
  while (field.now < end) {
    advance(field, field.now + STEP_MS);
    if (field.now >= START + 100 + 250) me.x -= (pace * STEP_MS) / 1000;
  }
  expect(distance(me, at)).toBeGreaterThan(eagle.wave.radius);
  expect(me.hp).toBe(maxHp(LEVEL));
});

describe("the pack also answers a War Cry and the end of a Smoke Bomb (CodeRabbit on #877)", () => {
  test("a War Cry that turns one wolf brings the wolf beside it, outside the cry's reach, too", () => {
    const field = fieldWith("mountains1", [], [monster("wolf", { x: 0, z: 2 }, null), { ...monster("wolf", { x: 0, z: 5.5 }, null), id: 8 }]);
    addFighter(field, newFighter("w", { level: LEVEL, exp: 0 }, { x: 0, z: 0 }, START, undefined, {}, [], "warrior", [{ id: upgradeFrom("warcry") ?? "warcry", level: 10 }, { id: "warcry", level: 1 }]));
    askCast(field, "w", "warcry", "cast", null);
    advance(field, field.now + STEP_MS);
    expect(field.monsters.slice(0, 2).map((m) => m.chasing)).toEqual(["w", "w"]);
    expect(field.monsters[1].taunt).toBeUndefined();
  });

  test("a wolf that finds the Rogue again as the smoke clears calls the wolf beside it", () => {
    const lost = { fighter: "a", until: START + STEP_MS };
    const field = fieldWith("mountains1", [{ id: "a", at: { x: 0, z: 0 } }], [monster("wolf", { x: 3, z: 0 }, null, { lost }), { ...monster("wolf", { x: 6, z: 0 }, null), id: 8 }]);
    advance(field, field.now + STEP_MS);
    advance(field, field.now + STEP_MS);
    expect(field.monsters.slice(0, 2).map((m) => m.chasing)).toEqual(["a", "a"]);
  });
});

describe("the yeti slams (Q6: \"yeti big slow area slam\")", () => {
  test("up close it stands still for 1.7 s over a 2.4 ring, then hurts whoever is still in it", () => {
    const slam = MONSTERS.yeti.stomp;
    if (!slam) throw new Error("expected a slam");
    expect(slam.radius).toBeGreaterThan(MONSTERS["stone-golem"].stomp?.radius ?? 0);
    expect(slam.windupMs).toBeGreaterThan(MONSTERS["stone-golem"].stomp?.windupMs ?? 0);
    expect(slam.damage.min).toBeGreaterThan(MONSTERS.yeti.touch.max);
    const m = monster("yeti", { x: 0, z: 0 }, "target", { restUntil: 0, nextStompAt: 0 });
    const field = fieldWith("mountains3", [{ id: "target", at: { x: 0, z: 1.5 } }, { id: "out", at: { x: 2.6, z: 0 } }], [m]);
    for (const f of Object.values(field.fighters)) f.hp = 10_000;
    advance(field, field.now + STEP_MS);
    const began = m.stompAt ?? 0;
    expect(began).toBe(field.now);
    expect(ofKind(stepTo(field, began + slam.windupMs - STEP_MS), "stomp")).toHaveLength(0);
    const events = stepTo(field, began + slam.windupMs);
    expect(ofKind(events, "stomp")).toEqual([{ kind: "stomp", monster: 7, x: 0, z: 0, radius: 2.4 }]);
    expect(ofKind(events, "hurt").map((e) => e.fighter)).toEqual(["target"]);
    expect(field.fighters.out.hp).toBe(10_000);
  });

  test("it is the slowest walker of the Mountains", () => {
    for (const kind of ["mountain-goat", "wolf", "eagle"] as const) expect(MONSTERS.yeti.chaseSpeed).toBeLessThan(MONSTERS[kind].chaseSpeed);
  });
});

describe("the Great Yeti (Q7, Q16)", () => {
  const yeti = MONSTERS[GREAT_YETI_KIND];

  test("Lv. 48, one above The Mountains 3, with the yeti's EXP per HP, harder than the Golem King; it comes to The Mountains 3 with its banner", () => {
    expect(yeti.level).toBe((PLAINS.mountains3.recommended[1] ?? 0) + 1);
    // The HP and EXP as agreed; MONSTERS grows the HP with the 17 Dec curve (`monsterHp`) and cuts the EXP (`killExpShare`).
    expect(MONSTERS_BEFORE[GREAT_YETI_KIND].exp).toBe(Math.round((MONSTERS_BEFORE[GREAT_YETI_KIND].hp * MONSTERS_BEFORE.yeti.exp) / MONSTERS_BEFORE.yeti.hp / 10) * 10);
    expect(yeti.hp).toBeGreaterThan(MONSTERS["golem-king"].hp);
    expect(yeti.touch.min).toBeGreaterThan(MONSTERS["golem-king"].touch.max);
    expect(yeti.steady).toBe(true);
    expect(isBossKind(GREAT_YETI_KIND)).toBe(true);
    expect(yeti.spoil).toEqual({ id: "yeti-fur", chance: 0.2 });
    expect(PLAINS.mountains3.boss).toMatchObject({ kind: GREAT_YETI_KIND, banner: GREAT_YETI_BANNER, dropChance: 0.1, weaponLevel: 40 });
    for (const map of ["mountains1", "mountains2"] as const) expect(PLAINS[map].boss).toBeUndefined();
  });

  test("it first comes 1 to 1.5 minutes after the room opens, once", () => {
    const waits = [1, 7, 42, 99, 2024].map((seed) => (newField("mountains3", START, seed).bossAt ?? 0) - START);
    for (const wait of waits) expect(wait).toBeGreaterThanOrEqual(BOSS_FIRST_MIN_MS);
    for (const wait of waits) expect(wait).toBeLessThanOrEqual(BOSS_FIRST_MAX_MS);
    const field = newField("mountains3", START, 7);
    addFighter(field, newFighter("a", { level: LEVEL, exp: 0 }, PLAINS.mountains3.start, START));
    const events = advance(field, (field.bossAt ?? 0) + STEP_MS);
    expect(ofKind(events, "boss")).toEqual([{ kind: "boss", monsterKind: GREAT_YETI_KIND, message: GREAT_YETI_BANNER }]);
    expect(field.monsters.filter((m) => m.kind === GREAT_YETI_KIND)).toHaveLength(1);
  });

  test("it wakes in the middle of its shelf and keeps to it: it won't follow you through the gap into the pass (map-layouts.md, boss ground)", () => {
    const keep = PLAINS.mountains3.boss?.keep ?? { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };
    const at = PLAINS.mountains3.boss?.at ?? { x: NaN, z: NaN };
    // Its ground starts at the east face of the pass's cliff (the two rock blocks either side of the gap).
    const cliffs = PLAINS.mountains3.layout.blocks.filter((b) => b.shape === "box");
    expect(cliffs).toHaveLength(2);
    for (const cliff of cliffs) expect(cliff.shape === "box" && cliff.maxX).toBe(keep.minX);
    expect([at.x > keep.minX, at.x < keep.maxX, at.z > keep.minZ, at.z < keep.maxZ]).toEqual([true, true, true, true]);
    // Every gate is in the pass, off its shelf.
    for (const gate of PLAINS.mountains3.portals) expect(gate.x).toBeLessThan(keep.minX);
    const field = newField("mountains3", START, 7);
    // You stand in the gap through the pass's cliff, a step and a half off the shelf, and it comes for you walking (its
    // moves and stomp held off, which would stop it short): with no ground of its own it follows you into the pass.
    addFighter(field, newFighter("a", { level: LEVEL, exp: 0 }, { x: keep.minX - 1.5, z: at.z }, START));
    field.fighters.a.hp = 1e9;
    advance(field, (field.bossAt ?? 0) + STEP_MS);
    const great = field.monsters.find((m) => m.kind === GREAT_YETI_KIND);
    if (!great) throw new Error("the Great Yeti came");
    expect([great.x, great.z]).toEqual([at.x, at.z]);
    const walkOnly = () => Object.assign(great, { nextMoveAt: Number.POSITIVE_INFINITY, nextStompAt: Number.POSITIVE_INFINITY });
    Object.assign(great, { chasing: "a" });
    walkOnly();
    let now = field.now;
    for (let i = 0; i < 120; i++) {
      Object.assign(field.fighters.a, { x: keep.minX - 1.5, z: at.z, push: null });
      advance(field, (now += 250));
      walkOnly();
      expect(great.x).toBeGreaterThanOrEqual(keep.minX);
    }
    expect(great.chasing).toBeNull();
  });

  test("with its moves on, it never breathes or brings an avalanche down on someone in the pass (Fable on #955)", () => {
    const keep = PLAINS.mountains3.boss?.keep ?? { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };
    const at = PLAINS.mountains3.boss?.at ?? { x: NaN, z: NaN };
    const field = newField("mountains3", START, 7);
    // In the pass, level with the gap: once the Yeti stands at its cliff face they are 5.5 off, in reach of both.
    const spot = { x: keep.minX - 5.5, z: at.z };
    for (const cliff of PLAINS.mountains3.layout.blocks) expect(cliff.shape === "box" && spot.x < cliff.minX).toBe(true);
    addFighter(field, newFighter("a", { level: LEVEL, exp: 0 }, spot, START));
    field.fighters.a.hp = 1e9;
    advance(field, (field.bossAt ?? 0) + STEP_MS);
    const great = field.monsters.find((m) => m.kind === GREAT_YETI_KIND);
    if (!great) throw new Error("the Great Yeti came");
    // It has followed them to its cliff face, as far as its ground goes.
    Object.assign(great, { x: keep.minX, z: at.z, chasing: "a", farSince: null, nextMoveAt: 0, nextStompAt: 0 });
    const moves = new Set<string>();
    let closest = Infinity;
    let now = field.now;
    for (let i = 0; i < 160; i++) {
      advance(field, (now += 250));
      Object.assign(field.fighters.a, { x: spot.x, z: spot.z });
      if (great.move) moves.add(great.move.kind);
      closest = Math.min(closest, Math.hypot(great.x - spot.x, great.z - spot.z));
    }
    // It came close enough for both, and used neither: nor did anything hurt them.
    expect(closest).toBeLessThanOrEqual(moveSpecOf(GREAT_YETI_KIND, "breath")?.triggerRange ?? 0);
    expect([...moves]).toEqual([]);
    expect(field.fighters.a.hp).toBe(1e9);
  });

  test("back on its shelf as it starts a move, they get a fresh 5 s to come back the next time they leave (CodeRabbit on #955)", () => {
    const keep = PLAINS.mountains3.boss?.keep ?? { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };
    const at = PLAINS.mountains3.boss?.at ?? { x: NaN, z: NaN };
    const field = newField("mountains3", START, 7);
    const pass = { x: keep.minX - 5.5, z: at.z };
    addFighter(field, newFighter("a", { level: LEVEL, exp: 0 }, pass, START));
    field.fighters.a.hp = 1e9;
    advance(field, (field.bossAt ?? 0) + STEP_MS);
    const great = field.monsters.find((m) => m.kind === GREAT_YETI_KIND);
    if (!great) throw new Error("the Great Yeti came");
    Object.assign(great, { x: keep.minX, z: at.z, chasing: "a", farSince: null, nextMoveAt: Number.POSITIVE_INFINITY, nextStompAt: Number.POSITIVE_INFINITY });
    // 4 s in the pass: its 5 s to give up are running.
    let now = field.now;
    for (let i = 0; i < 16; i++) advance(field, (now += 250));
    expect(great.farSince).not.toBeNull();
    expect(great.chasing).toBe("a");
    // They step back onto its shelf, 6 off, and on that step it starts a move at them.
    Object.assign(field.fighters.a, { x: keep.minX + 6, z: at.z });
    Object.assign(great, { x: keep.minX, z: at.z, nextMoveAt: 0 });
    advance(field, (now += STEP_MS));
    expect(great.move).not.toBeNull();
    expect(great.farSince).toBeNull();
  });

  test("back on its shelf during a stomp under way, they get a fresh 5 s too (CodeRabbit on #955)", () => {
    const keep = PLAINS.mountains3.boss?.keep ?? { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };
    const at = PLAINS.mountains3.boss?.at ?? { x: NaN, z: NaN };
    const field = newField("mountains3", START, 7);
    addFighter(field, newFighter("a", { level: LEVEL, exp: 0 }, { x: keep.minX - 1.5, z: at.z }, START));
    field.fighters.a.hp = 1e9;
    advance(field, (field.bossAt ?? 0) + STEP_MS);
    const great = field.monsters.find((m) => m.kind === GREAT_YETI_KIND);
    if (!great) throw new Error("the Great Yeti came");
    Object.assign(great, { x: keep.minX, z: at.z, chasing: "a", farSince: null, nextMoveAt: Number.POSITIVE_INFINITY, nextStompAt: Number.POSITIVE_INFINITY });
    // In the gap, off its shelf, for 2 s: its 5 s to give up are running.
    let now = field.now;
    for (let i = 0; i < 8; i++) {
      advance(field, (now += 250));
      Object.assign(field.fighters.a, { x: keep.minX - 1.5, z: at.z });
    }
    expect(great.farSince).not.toBeNull();
    // A stomp winds up; they step onto its shelf beside it while it does.
    Object.assign(great, { x: keep.minX, z: at.z, stompAt: now });
    Object.assign(field.fighters.a, { x: keep.minX + 1, z: at.z });
    advance(field, (now += STEP_MS));
    expect(great.stompAt).not.toBeNull();
    expect(great.farSince).toBeNull();
  });

  test("it stomps twice in a row, as the Giant Bull does: the second lands as the bump guard ends and hits whoever is back in its ring", () => {
    expect(yeti.stomp?.again).toEqual({ windupMs: BUMP_GUARD_MS });
    const m = monster(GREAT_YETI_KIND, { x: 0, z: 0 }, "a", { restUntil: 0, nextStompAt: 0, nextMoveAt: 0 });
    const field = fieldWith("mountains3", [{ id: "a", at: { x: 0, z: 2 } }], [m]);
    field.fighters.a.hp = 100_000;
    advance(field, field.now + STEP_MS);
    expect(m.stompAt).toBe(field.now);
    const stomps: number[] = [];
    let hurt = 0;
    while (stomps.length < 2 && field.now < START + 6000) {
      const events = advance(field, field.now + STEP_MS);
      if (ofKind(events, "stomp").length > 0) {
        stomps.push(field.now);
        Object.assign(field.fighters.a, { x: 0, z: 2, push: null });
      }
      hurt += ofKind(events, "hurt").length;
    }
    expect(stomps).toEqual([stomps[0], stomps[0] + BUMP_GUARD_MS]);
    expect(hurt).toBe(2);
    expect(m.stompAgain).toBeUndefined();
  });

  test("a 1 in 10 drop of an Obsidian piece or the killer's Lv. 40 class weapon; someone with no class gets an Obsidian piece", () => {
    const pieces = new Map<string, number>();
    let drops = 0;
    for (let id = 0; id < 6000; id++) {
      const warrior = bossDropFor(GREAT_YETI_KIND, id, "top", 1000 + id, "warrior");
      const beginner = bossDropFor(GREAT_YETI_KIND, id, "top", 1000 + id);
      if (warrior === null) {
        expect(beginner).toBeNull();
        continue;
      }
      drops += 1;
      pieces.set(warrior, (pieces.get(warrior) ?? 0) + 1);
      expect(["obsidian-helmet", "obsidian-plate"]).toContain(beginner);
    }
    expect(drops / 6000).toBeGreaterThan(0.08);
    expect(drops / 6000).toBeLessThan(0.12);
    expect([...pieces.keys()].sort()).toEqual(["obsidian-helmet", "obsidian-plate", "warlord-greatsword"]);
    expect(bossDrops(GREAT_YETI_KIND).sort()).toEqual(["elder-staff", "nightfang-dagger", "obsidian-helmet", "obsidian-plate", "storm-bow", "warlord-greatsword"]);
  });

  test("a kill is saved at once, and Convex takes its EXP as The Mountains 3's best kill", () => {
    const pending = { died: false, fled: false, levelled: false, kills: 1, killsBy: { [GREAT_YETI_KIND]: 1 }, spoils: {}, gear: {}, potions: {} };
    expect(saveDue(pending as Parameters<typeof saveDue>[0], START, START)).toBe(true);
    const saved = { level: LEVEL, exp: 0, credit: 30, creditAt: START, batch: 0 };
    // Its EXP before 10 Dec (4600), kept as the ceiling while rooms on the old numbers finish (LEGACY_EXP_PER_KILL).
    expect(acceptClaim("mountains3", saved, { batch: 1, exp: 99_999, kills: 2, spoils: {}, died: false }, START).gained).toBe(2 * Math.max(yeti.exp, 4600));
  });
});


describe("Mountains quests and spoils", () => {
  test("four quests on each signpost (it spans 4 levels, 15 Dec), each after the one before, coins never falling along it and more all told each map, carrying on from The Ruins", () => {
    const total = (map: PlainsMap) => questsOn(map).reduce((sum, id) => sum + QUESTS[id].coins, 0);
    let lastTotal = total("ruins3");
    for (const map of MOUNTAINS) {
      const ids = questsOn(map);
      expect(ids, map).toHaveLength(4);
      expect(QUESTS[ids[0]]).not.toHaveProperty("after");
      expect(QUESTS[ids[1]]).toMatchObject({ after: ids[0] });
      expect(QUESTS[ids[2]]).toMatchObject({ after: ids[1] });
      expect(QUESTS[ids[3]]).toMatchObject({ after: ids[2] });
      const coins = ids.map((id) => QUESTS[id].coins);
      // Four quests share what three paid (Fable on #974), rounded down: neighbours can pay the same.
      for (const i of [1, 2, 3]) expect(coins[i], ids[i]).toBeGreaterThanOrEqual(coins[i - 1]);
      expect(total(map), map).toBeGreaterThan(lastTotal);
      lastTotal = total(map);
      for (const id of ids) expect(QUESTS[id]).not.toHaveProperty("firstQuestExp");
    }
    expect(questsOn("mountains1").map((id) => QUESTS[id].coins)).toEqual([3, 3, 4, 4]);
    expect(questsOn("mountains2").map((id) => QUESTS[id].coins)).toEqual([3, 4, 4, 4]);
    expect(questsOn("mountains3").map((id) => QUESTS[id].coins)).toEqual([4, 4, 4, 4]);
    expect(questExp("old-goats")).toBeGreaterThan(questExp("set-in-stone"));
    expect(questGoal("old-goats")).toBe("Beat 10 mountain goats and 5 wolves in The Mountains 1");
    expect(questGoal("peak-season")).toBe("Beat 32 eagles and 16 yetis in The Mountains 3");
    expect(questGoal("abominable")).toBe("Beat 36 eagles and 18 yetis in The Mountains 3");
  });

  test("a quest counts only kills saved in its own map", () => {
    const started = { "howl-at-the-moon": { kills: 0, acceptedAt: 0 } };
    expect(questsAfterKills(started, { wolf: 3 }, undefined, "mountains1").quests).toEqual(started);
    expect(questsAfterKills(started, { wolf: 3 }, undefined, "mountains2").quests["howl-at-the-moon"]).toMatchObject({ kills: 3 });
  });

  test("four new 2-coin spoils, and Convex keeps a map's own kills only", () => {
    expect(KINDS.map((kind) => MONSTERS[kind].spoil.id)).toEqual(["goat-horn", "wolf-pelt", "eagle-talon", "yeti-fur"]);
    for (const kind of KINDS) {
      expect(spoilPrice(MONSTERS[kind].spoil.id)).toBe(2);
      expect(MONSTERS[kind].spoil.chance).toBe(0.025);
    }
    const saved = { level: LEVEL, exp: 0, credit: 30, creditAt: START, batch: 0 };
    const after = acceptClaim("mountains3", saved, { batch: 1, exp: 3000, kills: 5, killsBy: { eagle: 3, yeti: 1, wolf: 1 }, spoils: { "yeti-fur": 1 }, died: false }, START);
    expect(after.killsBy).toEqual({ eagle: 3, yeti: 1 });
  });
});

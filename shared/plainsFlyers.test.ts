import { describe, expect, test } from "vitest";
import { clearWay } from "./plainsGround";
import { WALK_SPEED } from "./world";
import { addFighter, advance, flightOf, flyHigh, gaitPace, HAWK_HIGH, hawkHeight, markShape, MONSTERS, MONSTERS_BEFORE, moveSpecFor, moveSpecOf, newField, newFighter, ORBIT_RADIUS, orbitNow, STEP_MS, TAKEOFF_MS, type Field, PLAINS, type FieldEvent, type Monster, type MonsterKind, type PlainsMap } from "./plains";

// Daniel, 10 Dec: "also the eagle and the bat should have slightly different moves and animations to the highlands hawk".

const START = 50_000;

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

const fieldWith = (map: PlainsMap, m: Monster, target: { x: number; z: number }) => {
  const field = newField(map, START, 3);
  addFighter(field, newFighter("target", { level: 40, exp: 0 }, target, START));
  field.monsters = [m];
  field.respawns = [];
  // Past the ids given here, so what fills the map beside them never shares one.
  field.nextId = 100;
  field.bossAt = null;
  return field;
};

const stepTo = (field: Field, until: number, each?: () => void) => {
  while (field.now + STEP_MS <= until) {
    advance(field, field.now + STEP_MS);
    each?.();
  }
};

/** A flier's own move, the one it circles and attacks with (`flightOf`). */
const dive = (kind: MonsterKind) => {
  const spec = flightOf(kind);
  if (!spec) throw new Error(`expected ${kind} to fly`);
  return spec;
};

describe("the eagle and the bat fly their own way, not the hawk's", () => {
  test("the hawk keeps its height while it hangs off to one side, and strafes from where it hangs", () => {
    const hawk = dive("hawk");
    expect(hawk).toMatchObject({ kind: "charge", windupMs: 600, flightMs: 600, gapMs: { min: 2900, max: 4300 }, lowMs: 2500, high: HAWK_HIGH });
    expect(hawk.stoop ?? hawk.weave ?? hawk.retreat ?? hawk.glide ?? hawk.orbit).toBeUndefined();
    expect(flyHigh("hawk")).toBe(HAWK_HIGH);
    expect(orbitNow(hawk, 7, START)).toEqual({ orbit: ORBIT_RADIUS, turn: 1 });
  });

  // CodeRabbit on #984: a phone ahead of its room draws only what that room will do.
  test("a flier's dive from a room before 19 Dec (no `flyers` on it) is drawn by its old spec: the eagle's quicker dive, the bat's ring at 1.0", () => {
    expect(moveSpecFor("eagle", { kind: "dive" })).toMatchObject({ windupMs: 600, flightMs: 500 });
    expect(moveSpecFor("bat", { kind: "dive" })).toMatchObject({ radius: 1.0 });
    expect(moveSpecFor("bat", { kind: "dive" })?.chain).toBeUndefined();
    expect(moveSpecFor("eagle", { kind: "dive", flyers: true })).toBe(MONSTERS.eagle.move);
    expect(moveSpecFor("bat", { kind: "dive", flyers: true })).toBe(MONSTERS.bat.move);
    expect(moveSpecFor("hawk", { kind: "charge", flyers: true })).toBe(MONSTERS.hawk.move);
    // The room marks every move a flier starts.
    const m = monster("eagle", { x: 3.2, z: 4.2 }, "target", { aloftSince: START - 1000, nextMoveAt: START });
    const field = fieldWith("mountains2", m, { x: 0, z: 4.2 });
    stepTo(field, START + STEP_MS);
    expect(m.move).toMatchObject({ kind: "dive", flyers: true });
  });

  // Slower and less often since Daniel, 23 Dec 2026: "make the mountains mobs wolf and the other mobs less aggressive with their moves, take a bit longer".
  test("the eagle keeps its stoop; the bat bites three times for less, healing; both keep their HP", () => {
    expect(dive("eagle")).toMatchObject({ windupMs: 850, flightMs: 650, radius: 1.1, damage: { min: 102, max: 115 }, lowMs: 2500 });
    expect(dive("bat")).toMatchObject({ windupMs: 600, gapMs: { min: 3050, max: 4650 }, radius: 0.9, damage: { min: 34, max: 37 }, lowMs: 2400, chain: { count: 3, windupMs: 300 }, drains: 1 / 4 });
    // The HP as agreed; MONSTERS grows it with the 17 Dec curve (`monsterHp`).
    expect([MONSTERS_BEFORE.eagle.hp, MONSTERS_BEFORE.bat.hp]).toEqual([2560, 680]);
  });

  test("the eagle circles higher than the hawk, then stoops: it holds its height most of the dive and drops steeply at the end", () => {
    const eagle = dive("eagle");
    // The hawk's old dive, which a room from before 19 Dec still sends and phones still draw: a straight glide down.
    const hawk = moveSpecOf("hawk", "dive");
    if (!hawk) throw new Error("expected the hawk's old dive");
    expect(flyHigh("eagle")).toBeGreaterThan(flyHigh("hawk"));
    expect(hawkHeight({ kind: "eagle", aloftSince: 0 }, 5000)).toBe(flyHigh("eagle"));
    const at = (kind: MonsterKind, share: number) => {
      const spec = kind === "eagle" ? eagle : hawk;
      const move = { kind: "dive" as const, at: 1000, from: { x: 0, z: 0 }, to: { x: 1, z: 0 }, ...(kind === "eagle" ? { flyers: true as const } : {}) };
      return hawkHeight({ kind, aloftSince: 500, move }, 1000 + spec.windupMs + spec.flightMs * share) / flyHigh(kind);
    };
    // Halfway through, the hawk is halfway down; the eagle is still near the top.
    expect(at("hawk", 0.5)).toBeCloseTo(0.5);
    expect(at("eagle", 0.5)).toBeGreaterThan(0.85);
    // The last fifth of the eagle's dive drops further than the hawk's: steeper at the end.
    expect(at("eagle", 0.8) - at("eagle", 1)).toBeGreaterThan(at("hawk", 0.8) - at("hawk", 1));
    expect(at("eagle", 1)).toBe(0);
  });

  test("the bat flits lower than the hawk and swoops quicker", () => {
    const bat = dive("bat");
    const hawk = dive("hawk");
    expect(flyHigh("bat")).toBeLessThan(flyHigh("hawk"));
    expect(bat.triggerRange).toBeGreaterThan(ORBIT_RADIUS + (bat.weave?.depth ?? 0));
    expect(bat.flightMs).toBeLessThan(hawk.flightMs);
  });

  test("the bat zig-zags: each leg carries it well round whoever it circles before it turns back, nearer and further off by turns", () => {
    const bat = dive("bat");
    const m = monster("bat", { x: ORBIT_RADIUS, z: -2 }, "target", { aloftSince: START - 2000, nextMoveAt: START + 60_000 });
    const field = fieldWith("ruins1", m, { x: 0, z: -2 });
    const target = field.fighters.target;
    let last = Math.atan2(m.x - target.x, m.z - target.z);
    let way = 0;
    let leg = 0;
    const legs: number[] = [];
    const gaps: number[] = [];
    stepTo(field, START + 6000, () => {
      const angle = Math.atan2(m.x - target.x, m.z - target.z);
      const swept = Math.atan2(Math.sin(angle - last), Math.cos(angle - last));
      last = angle;
      if (swept !== 0) {
        if (way !== 0 && Math.sign(swept) !== way) {
          legs.push(Math.abs(leg));
          leg = 0;
        }
        way = Math.sign(swept);
        leg += swept;
      }
      gaps.push(Math.hypot(m.x - target.x, m.z - target.z));
    });
    // A whole leg is how far round it goes before turning back: the first may start part-way through. Each goes more
    // than 30 degrees round, where the first cut went 7 to 10 (a bob in and out, found by the plains-flyers check).
    const whole = legs.slice(1);
    expect(whole.length).toBeGreaterThanOrEqual(5);
    for (const swept of whole) expect(swept).toBeGreaterThan((30 * Math.PI) / 180);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(0.3);
    expect(Math.min(...gaps)).toBeGreaterThan(1.5);
    expect(Math.max(...gaps)).toBeLessThan(bat.triggerRange);
  });

  test("the bat darts back out once it takes off after a dive, faster than it chases; the hawk climbs away at its usual pace", () => {
    const flown = (kind: MonsterKind) => {
      const m = monster(kind, { x: 0.4, z: -2 }, "target", { aloftSince: null, lowUntil: START + 100, nextMoveAt: START + 60_000 });
      const field = fieldWith("ruins1", m, { x: 0, z: -2 });
      stepTo(field, START + 100 + TAKEOFF_MS + STEP_MS);
      let path = 0;
      let from = { x: m.x, z: m.z };
      stepTo(field, field.now + 500, () => {
        path += Math.hypot(m.x - from.x, m.z - from.z);
        from = { x: m.x, z: m.z };
      });
      return path / 0.5 / MONSTERS[kind].chaseSpeed;
    };
    expect(flown("bat")).toBeGreaterThan(1.5);
    expect(flown("hawk")).toBeLessThan(1.05);
  });
});

describe("flight paths in room steps", () => {
  test("a bat banks by at most 18 degrees per 50 ms step, including the turn onto its mark", () => {
    const m = monster("bat", { x: ORBIT_RADIUS, z: -2 }, "target", { heading: Math.PI - 0.01, aloftSince: START - 2000, nextMoveAt: START + 6000 });
    const field = fieldWith("ruins1", m, { x: 0, z: -2 });
    let last = { ...m };
    let peak = 0;
    const checkTurn = () => {
      expect(Math.abs(m.heading)).toBeLessThanOrEqual(Math.PI);
      const diff = m.heading - last.heading;
      peak = Math.max(peak, Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff))));
    };
    const step = MONSTERS.bat.chaseSpeed * STEP_MS / 1000;
    stepTo(field, START + 6600, () => {
      checkTurn();
      expect(Math.hypot(m.x - last.x, m.z - last.z)).toBeLessThanOrEqual(step + 1e-9);
      last = { ...m };
    });
    expect(m.move?.kind).toBe("dive");
    const dx = field.fighters.target.x - m.x;
    const dz = field.fighters.target.z - m.z;
    expect(Math.cos(m.heading - Math.atan2(dx, dz))).toBeCloseTo(1, 6);
    // On through its burst of bites to its landing, then the dart out once it takes off again.
    stepTo(field, field.now + 2000, () => {
      checkTurn();
      // Use the longest legal gap so a second burst cannot cut the dart short.
      if (m.move === null && m.aloftSince === null && m.lowUntil !== undefined) m.nextMoveAt = Math.max(m.nextMoveAt ?? 0, field.now + dive("bat").gapMs.max);
      last = { ...m };
    });
    expect(m.move ?? null).toBeNull();
    const retreat = (m.lowUntil ?? field.now) + TAKEOFF_MS;
    let fastest = 0;
    stepTo(field, retreat + 650, () => {
      checkTurn();
      if (field.now >= retreat + STEP_MS) {
        const ratio = Math.hypot(m.x - last.x, m.z - last.z) / step;
        expect(ratio).toBeLessThanOrEqual(1.8 + 1e-9);
        fastest = Math.max(fastest, ratio);
      }
      last = { ...m };
    });
    expect(fastest).toBeCloseTo(1.8);
    expect(peak * 180 / Math.PI).toBeCloseTo(18, 6);
  });

  // Daniel, 19 Dec 2026 7:18am: "there's like swooping and attacking in a straight line instead of a circle, etc.".
  test("only the eagle circles: the hawk hangs off to one side, the bat zig-zags back and forth, the vulture glides over in passes", () => {
    const swept = (kind: MonsterKind, map: PlainsMap, at: { x: number; z: number }, off: number) => {
      const m = monster(kind, { x: at.x + off, z: at.z }, "target", { aloftSince: START - 2000, nextMoveAt: START + 60_000 });
      const field = fieldWith(map, m, at);
      let last = Math.atan2(m.x - at.x, m.z - at.z);
      let net = 0;
      stepTo(field, START + 8000, () => {
        field.fighters.target.x = at.x;
        field.fighters.target.z = at.z;
        const angle = Math.atan2(m.x - at.x, m.z - at.z);
        // Passing right over the fighter flips the bearing by about pi: that is crossing, not going round.
        const step = Math.atan2(Math.sin(angle - last), Math.cos(angle - last));
        if (Math.abs(step) < 2) net += step;
        last = angle;
      });
      return Math.abs(net);
    };
    // In 8 s the eagle goes over a fifth of the way round (slower since 23 Dec 2026), always the same way; the others go back and forth and end up
    // where they started, give or take.
    expect(swept("eagle", "mountains2", { x: 0, z: 4.2 }, 3.2)).toBeGreaterThan(1.3);
    expect(swept("hawk", "highlands2", { x: 0, z: 0 }, 2.4)).toBeLessThan(0.1);
    expect(swept("bat", "ruins1", { x: 0, z: -2 }, ORBIT_RADIUS)).toBeLessThan(0.6);
    expect(swept("vulture", "desert2", { x: 0, z: 0 }, 3.5)).toBeLessThan(0.6);
  });

  // Each attack runs from as far off as the flier starts it, at a fighter who stands still.
  // On its own map, on open ground with open ground along the way in.
  const GROUND = { hawk: { map: "highlands2", at: { x: 0, z: 0 }, off: 4.35 }, bat: { map: "ruins1", at: { x: 0, z: -2 }, off: 4.45 }, eagle: { map: "mountains2", at: { x: 0, z: 4.2 }, off: 4.35 }, vulture: { map: "desert2", at: { x: 0, z: 0 }, off: 4.95 } } as const;
  const attack = (kind: "hawk" | "bat" | "eagle" | "vulture") => {
    const spec = dive(kind);
    const { map, at, off } = GROUND[kind];
    const m = monster(kind, { x: at.x + off, z: at.z }, "target", { aloftSince: START - 2000, nextMoveAt: START, hp: 100 });
    const field = fieldWith(map, m, at);
    const f = field.fighters.target;
    f.hp = 100_000;
    const points = [{ x: m.x, z: m.z }];
    const events: FieldEvent[] = [];
    while (field.now < START + 6000 && (field.now === START || m.move)) {
      events.push(...advance(field, field.now + STEP_MS));
      // The fighter stands still: no knockback carries them out of the next bite.
      f.x = at.x;
      f.z = at.z;
      f.push = null;
      points.push({ x: m.x, z: m.z });
    }
    return { spec, m, f, points, events, hurts: events.filter((e) => e.kind === "hurt" && e.fighter === "target").length };
  };

  test.each(["hawk", "bat", "eagle", "vulture"] as const)("%s moves under the old phones' 1.5-unit snap in every 100 ms of its attack", (kind) => {
    const { points, m } = attack(kind);
    expect(m.move ?? null).toBeNull();
    for (let i = 2; i < points.length; i++) expect(Math.hypot(points[i].x - points[i - 2].x, points[i].z - points[i - 2].z)).toBeLessThan(1.48);
  });

  // Daniel, 23 Dec 2026: "take a bit longer" (Fable on #1055: the swoop itself, not only the wait before it).
  test("the eagle's swoop takes a second to cross to its mark (it was 0.6 s), and it hangs over the mark before it drops", () => {
    const { points, f } = attack("eagle");
    const off = points.map((p) => Math.hypot(p.x - f.x, p.z - f.z));
    const crossing = off.filter((d, i) => i > 0 && Math.abs(d - off[i - 1]) > 1e-6).length * STEP_MS;
    expect(crossing).toBeGreaterThanOrEqual(1000);
    expect(crossing).toBeLessThanOrEqual(1000 + STEP_MS);
    const landing = points.length - 1;
    expect(off[landing - 200 / STEP_MS]).toBeCloseTo(0, 5);
  });

  // Daniel, 19 Dec 2026: "for #984, have more different flying patterns and attack patterns based on the monster's
  // type / wisp is a good example of a different attacking pattern". No two fliers attack the same way.
  test("every flier attacks its own way: the hawk a lane it strafes, the bat three bites that heal it, the eagle one ring, the vulture three bones as it glides over", () => {
    const hawk = attack("hawk");
    expect(markShape(hawk.spec.kind)).toBe("lane");
    expect(hawk.hurts).toBe(1);
    const bat = attack("bat");
    expect(markShape(bat.spec.kind)).toBe("ring");
    expect(bat.hurts).toBe(3);
    expect(bat.m.hp).toBeGreaterThan(100);
    const eagle = attack("eagle");
    const landings = eagle.events.filter((e): e is Extract<FieldEvent, { kind: "landed" }> => e.kind === "landed").map((e) => e.radius);
    expect(landings).toEqual([eagle.spec.radius]);
    expect(eagle.hurts).toBe(1);
    const vulture = attack("vulture");
    expect(vulture.spec.kind).toBe("barrage");
    expect(vulture.hurts).toBe(3);
    const kinds = new Set([hawk, bat, eagle, vulture].map((a) => `${a.spec.kind}/${a.hurts}`));
    expect(kinds.size).toBe(4);
    expect(new Set([MONSTERS["cave-wisp"].move?.kind, MONSTERS["lamp-moth"].move?.kind])).toEqual(new Set(["throw"]));
  });

  // Daniel, 23 Dec 2026 9:38pm: "I don't want the hawk to fly so far away before it attacks." Closer, not more often: the
  // times between attacks are those of #1055, where the eagle's long climb out to 6 units held it to one each 9.55 s.
  test.each([
    { kind: "hawk", furthest: 2.6, every: { min: 4100, max: 5500 } },
    { kind: "bat", furthest: 3.2, every: { min: 4900, max: 6600 } },
    { kind: "eagle", furthest: 3.5, every: { min: 9550, max: 10_550 } },
    { kind: "vulture", furthest: 3.5, every: { min: 5100, max: 6900 } },
  ] as const)("the $kind stays within $furthest units between its attacks, and attacks no more often than before", ({ kind, furthest, every }) => {
    const { map, at } = GROUND[kind];
    const m = monster(kind, { x: at.x + 1, z: at.z }, "target", { aloftSince: null, lowUntil: START + 100, nextMoveAt: START + 100, restUntil: 0 });
    const field = fieldWith(map, m, at);
    const f = field.fighters.target;
    const begun: number[] = [];
    let far = 0;
    stepTo(field, START + 60_000, () => {
      Object.assign(f, { x: at.x, z: at.z, hp: 100_000, push: null });
      far = Math.max(far, Math.hypot(m.x - f.x, m.z - f.z));
      if (m.move && !m.move.step && m.move.at !== begun.at(-1)) begun.push(m.move.at);
    });
    expect(far).toBeLessThan(furthest);
    const gaps = begun.slice(1).map((began, i) => began - begun[i]);
    expect(gaps.length).toBeGreaterThanOrEqual(5);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(every.min);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(every.max);
  });

  // Daniel, 23 Dec 2026 9:38pm: "I don't like the dotted outlines ... sort of like a warning area. I don't want that. I
  // just want the red circle." With the circle alone drawn, nothing may hurt outside it.
  test("the eagle hurts nobody outside its red circle, then or after, and is done as it lands", () => {
    const spec = dive("eagle");
    const at = GROUND.eagle.at;
    const m = monster("eagle", { x: at.x + 3.2, z: at.z }, "target", { aloftSince: START - 2000, nextMoveAt: START });
    const field = fieldWith("mountains2", m, at);
    addFighter(field, newFighter("beside", { level: 40, exp: 0 }, { x: at.x - spec.radius - 0.05, z: at.z }, START));
    const hp = field.fighters.beside.hp;
    const hurt: string[] = [];
    const end = START + STEP_MS + spec.windupMs + spec.flightMs;
    while (field.now < end + 1500) {
      for (const e of advance(field, field.now + STEP_MS)) if (e.kind === "hurt") hurt.push(e.fighter);
      if (field.now === end) expect(m.move ?? null).toBeNull();
    }
    expect(hurt).toEqual(["target"]);
    expect(field.fighters.beside.hp).toBe(hp);
  });

  // A spot on The Metro 2 with `off` units of open ground in a straight line east of it.
  const metroSpot = (off: number) => {
    const { start, layout } = PLAINS.metro2;
    const { minX, maxX } = layout.edges;
    for (let dz = 0; dz < 12; dz += 0.5) {
      for (let dx = 0; dx < 8; dx += 0.5) {
        const at = { x: start.x + dx, z: start.z + dz };
        if (at.x > minX + 1 && at.x + off < maxX - 1 && clearWay(layout, at, { x: at.x + off, z: at.z })) return at;
      }
    }
    throw new Error("no open ground");
  };

  test("the lamp moth flutters in over its mark as it winds up, and shakes its dust down from right above it", () => {
    const spec = MONSTERS["lamp-moth"].move;
    if (!spec) throw new Error("expected dust");
    const at = metroSpot(4.5);
    const m = monster("lamp-moth", { x: at.x + 4.5, z: at.z }, "target", { nextMoveAt: START, restUntil: 0 });
    const field = fieldWith("metro2", m, at);
    const f = field.fighters.target;
    f.hp = 100_000;
    advance(field, START + STEP_MS);
    expect(m.move).toMatchObject({ kind: "throw", to: at });
    stepTo(field, START + STEP_MS + spec.windupMs, () => {
      f.x = at.x;
      f.z = at.z;
    });
    // At the end of its wind-up it hangs over the ring, so the dust falls from it rather than flying 4.5 units.
    expect(Math.hypot(m.x - at.x, m.z - at.z)).toBeLessThan(0.3);
    expect(Math.hypot((m.move?.from.x ?? 99) - at.x, (m.move?.from.z ?? 99) - at.z)).toBeLessThan(0.3);
    stepTo(field, START + STEP_MS + spec.windupMs + spec.flightMs);
    expect(f.hp).toBeLessThan(100_000);
    expect(f.chilledUntil).toBe(field.now + (spec.chillMs ?? 0));
  });

  test("chasing, the lamp moth jinks off its line every 260 ms, an erratic zig-zag, and still closes in", () => {
    const at = metroSpot(9);
    const m = monster("lamp-moth", { x: at.x + 9, z: at.z }, "target", { nextMoveAt: START + 60_000, restUntil: 0 });
    const field = fieldWith("metro2", m, at);
    const headings: number[] = [];
    stepTo(field, START + 2600, () => {
      if (m.moving) headings.push(m.heading);
    });
    const turns = headings.slice(1).filter((h, i) => Math.abs(Math.atan2(Math.sin(h - headings[i]), Math.cos(h - headings[i]))) > 0.25);
    expect(turns.length).toBeGreaterThanOrEqual(4);
    expect(Math.hypot(m.x - at.x, m.z - at.z)).toBeLessThan(8);
  });

  test("the moth pulses at the same mean pace and dusts a wider patch than the blinking wisp", () => {
    const speeds = Array.from({ length: 52 }, (_, i) => gaitPace("lamp-moth", 7, START + i * STEP_MS));
    expect(Math.max(...speeds)).toBeGreaterThan(1.4);
    expect(Math.max(...speeds) * MONSTERS["lamp-moth"].chaseSpeed).toBeLessThan(WALK_SPEED);
    expect(Math.min(...speeds)).toBeLessThan(0.6);
    expect(speeds.reduce((sum, pace) => sum + pace, 0) / speeds.length).toBeCloseTo(1);
    expect(MONSTERS["lamp-moth"].move).toMatchObject({ kind: "throw", radius: 1.2, chillMs: 3000 });
    expect(MONSTERS["cave-wisp"]).toMatchObject({ blinks: { reach: 4 }, keepsAway: 3.5, move: { kind: "throw", radius: 1 } });
    expect(MONSTERS["cave-wisp"].move?.chillMs).toBeUndefined();
  });
});

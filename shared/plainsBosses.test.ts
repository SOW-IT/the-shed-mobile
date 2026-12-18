import { describe, expect, test } from "vitest";
import {
  acceptClaim,
  addFighter,
  advance,
  BOSS_FIRST_MAX_MS,
  BOSS_FIRST_MIN_MS,
  BUMP_GUARD_MS,
  bossDropFor,
  bossDrops,
  GIANT_BULL_BANNER,
  GIANT_BULL_KIND,
  GIANT_MONKEY_BANNER,
  GIANT_MONKEY_KIND,
  isBossKind,
  layoutRound,
  MONSTERS,
  MONSTERS_BEFORE,
  moveSpecOf,
  newField,
  newFighter,
  PLAINS,
  SAID_BOSSES,
  SPAWN_MS,
  starMarks,
  steer,
  stompOf,
  stompWindupOf,
  STEP_MS,
  unseenBy,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
} from "./plains";
import { BARE } from "./plainsGear";
import { PlainsRoom, seenMonster, type ServerMessage } from "./plainsRoom";
import { randomLook } from "./world";

const ofKind = <K extends FieldEvent["kind"]>(events: readonly FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

const START = 500_000;

const bossAt = (field: Field, kind: MonsterKind, at: { x: number; z: number }, extra: Partial<Monster> = {}): Monster => {
  const boss: Monster = {
    id: 77,
    kind,
    x: at.x,
    z: at.z,
    heading: 0,
    moving: false,
    hp: MONSTERS[kind].hp,
    chasing: null,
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
    nextMoveAt: Infinity,
    ...extra,
  };
  field.monsters = [boss];
  return boss;
};

/** A field with no other monsters and no boss timer, and a tough fighter `a` (who never goes down in these tests). */
const fieldWith = (map: "plains1" | "highlands3", at: { x: number; z: number }, level = 18) => {
  const field = newField(map, START, 5);
  field.bossAt = null;
  const a = newFighter("a", { level, exp: 0 }, at, START);
  a.hp = 1_000_000;
  addFighter(field, a);
  field.monsters = [];
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  return { field, a };
};

/**
 * Where the Giant Monkey's moves are tried: open ground round (0, 0). The Forest 3's middle is the Great Tree now
 * (map-layouts.md), and The Plains 1 keeps the first layout, so the moves land where these tests put them.
 */
const OPEN = "plains1";

describe("the Giant Monkey and the Giant Bull (Daniel, 9 Dec 2026)", () => {
  test("stats, maps and banners as decided (the HP as agreed: MONSTERS grows it with the 17 Dec curve, `monsterHp`)", () => {
    const monkey = MONSTERS_BEFORE[GIANT_MONKEY_KIND];
    const bull = MONSTERS_BEFORE[GIANT_BULL_KIND];
    expect([monkey.level, monkey.hp, monkey.exp, monkey.touch]).toEqual([19, 4500, 580, { min: 46, max: 53 }]);
    expect([bull.level, bull.hp, bull.exp, bull.touch]).toEqual([28, 8100, 830, { min: 64, max: 72 }]);
    // Q4: the EXP per HP of each map's harder monster, to the nearest 10.
    expect(monkey.exp).toBe(Math.round((monkey.hp * MONSTERS_BEFORE.snake.exp) / MONSTERS_BEFORE.snake.hp / 10) * 10);
    expect(bull.exp).toBe(Math.round((bull.hp * MONSTERS_BEFORE.bull.exp) / MONSTERS_BEFORE.bull.hp / 10) * 10);
    expect([monkey.steady, bull.steady]).toEqual([true, true]);
    expect([isBossKind(GIANT_MONKEY_KIND), isBossKind(GIANT_BULL_KIND)]).toEqual([true, true]);
    expect(PLAINS.forest3.boss).toMatchObject({ kind: GIANT_MONKEY_KIND, banner: "Something big stirs in The Forest 3...", weaponLevel: 20 });
    expect(PLAINS.highlands3.boss).toMatchObject({ kind: GIANT_BULL_KIND, banner: "The ground shakes in The Highlands 3...", weaponLevel: 30 });
    expect([monkey.spoil, bull.spoil]).toEqual([{ id: "banana", chance: 0.2 }, { id: "bull-horn", chance: 0.2 }]);
    expect(bull.stomp).toMatchObject({ windupMs: 1200, radius: 3, damage: { min: 95, max: 110 }, again: { windupMs: BUMP_GUARD_MS } });
  });

  test.each([
    ["forest3", GIANT_MONKEY_KIND, GIANT_MONKEY_BANNER],
    ["highlands3", GIANT_BULL_KIND, GIANT_BULL_BANNER],
  ] as const)("%s's boss first comes 1 to 1.5 minutes after the room opens, with its banner", (map, kind, banner) => {
    const waits = [1, 7, 42, 99, 2024].map((seed) => (newField(map, START, seed).bossAt ?? 0) - START);
    for (const wait of waits) expect(wait).toBeGreaterThanOrEqual(BOSS_FIRST_MIN_MS);
    for (const wait of waits) expect(wait).toBeLessThanOrEqual(BOSS_FIRST_MAX_MS);
    const field = newField(map, START, 7);
    addFighter(field, newFighter("a", { level: 20, exp: 0 }, PLAINS[map].start, START));
    const events = advance(field, (field.bossAt ?? 0) + STEP_MS);
    expect(ofKind(events, "boss")).toEqual([{ kind: "boss", monsterKind: kind, message: banner }]);
    expect(field.monsters.filter((m) => m.kind === kind)).toHaveLength(1);
  });

  test("no hit stuns or pushes them, and the killing hit leaves them where they stand (Q6)", () => {
    const { field, a } = fieldWith(OPEN, { x: 0, z: 0 });
    a.gear = { sword: "steel-sword", helmet: null, body: null };
    // Its touch would knock them out of reach: they stand their ground for this test.
    a.guardUntil = Infinity;
    const boss = bossAt(field, GIANT_MONKEY_KIND, { x: 0, z: 0.6 });
    steer(field, "a", { attack: true });
    let hits: FieldEvent[] = [];
    for (let at = field.now + STEP_MS; hits.length === 0 && at < START + 3000; at += STEP_MS) hits = ofKind(advance(field, at), "hit");
    expect(hits.length).toBeGreaterThan(0);
    expect(boss.push).toBeNull();
    expect(boss.stunUntil).toBe(0);
    boss.hp = 1;
    let kills: Extract<FieldEvent, { kind: "kill" }>[] = [];
    for (let at = field.now + STEP_MS; kills.length === 0 && at < START + 8000; at += STEP_MS) kills = ofKind(advance(field, at), "kill");
    expect(kills).toHaveLength(1);
    expect(kills[0].to).toEqual({ x: kills[0].x, z: kills[0].z });
    expect(kills[0].wait).toBe(0);
  });

  test("the barrage throws 5 coconuts 0.35 s apart, each at where its target stands as it throws (Q7)", () => {
    const { field, a } = fieldWith(OPEN, { x: 0, z: 3 });
    const spec = moveSpecOf(GIANT_MONKEY_KIND, "barrage");
    if (!spec?.shots) throw new Error("expected a barrage");
    const at = field.now + STEP_MS;
    bossAt(field, GIANT_MONKEY_KIND, { x: 0, z: 0 }, { chasing: "a", move: { kind: "barrage", at, from: { x: 0, z: 0 }, to: { x: 0, z: 3 }, chases: "a" } });
    // Clear of the trunks, which would move a spot (the room aims at inBounds of where they stand).
    const spots = [-3, -1.5, 0, 1.5, 3].map((x) => ({ x, z: 5 }));
    const landed: { at: number; x: number; z: number }[] = [];
    const until = at + spec.windupMs + 4 * spec.shots.everyMs + spec.flightMs;
    while (field.now < until) {
      // Just before each throw the target steps to the next spot, and stays there until that coconut is thrown.
      const n = Math.floor((field.now + STEP_MS - at - spec.windupMs) / spec.shots.everyMs);
      if (n >= 0 && n < spots.length) Object.assign(a, spots[n], { push: null });
      for (const e of ofKind(advance(field, field.now + STEP_MS), "landed")) landed.push({ at: field.now, x: e.x, z: e.z });
    }
    expect(landed.map(({ x, z }) => ({ x, z }))).toEqual(spots);
    const every = spec.shots.everyMs;
    expect(landed.map((l) => l.at - at)).toEqual([0, 1, 2, 3, 4].map((n) => spec.windupMs + n * every + spec.flightMs));
    expect(field.monsters[0].move).toBeNull();
    expect(field.monsters[0].nextMoveAt).toBeGreaterThanOrEqual(field.now + 3000);
  });

  test("the star lands 16 coconuts on 8 rays at once: in a ring you're hit once, between two rays you're not (Q7)", () => {
    const { field, a } = fieldWith(OPEN, { x: 0, z: 4 });
    const between = newFighter("between", { level: 18, exp: 0 }, { x: Math.sin(Math.PI / 8) * 4, z: Math.cos(Math.PI / 8) * 4 }, START);
    addFighter(field, between);
    field.monsters = [];
    const spec = moveSpecOf(GIANT_MONKEY_KIND, "star");
    if (!spec) throw new Error("expected a star");
    const at = field.now + STEP_MS;
    const move = { kind: "star" as const, at, from: { x: 0, z: 0 }, to: { x: 0, z: 3 } };
    bossAt(field, GIANT_MONKEY_KIND, { x: 0, z: 0 }, { chasing: "a", move: { ...move } });
    const marks = starMarks(spec, move, OPEN);
    expect(marks).toHaveLength(16);
    expect(marks[1].x).toBeCloseTo(0);
    expect(marks[1].z).toBeCloseTo(4);
    const early = advance(field, at + spec.windupMs + spec.flightMs - STEP_MS);
    expect(ofKind(early, "landed")).toHaveLength(0);
    const events = advance(field, at + spec.windupMs + spec.flightMs);
    expect(ofKind(events, "landed")).toHaveLength(16);
    const hurt = ofKind(events, "hurt");
    expect(hurt.map((e) => e.fighter)).toEqual(["a"]);
    expect(a.hp).toBeLessThan(1_000_000);
  });

  test("the charge is made only from 2.5 to 6 units; up close it throws; from further off it picks any of the three (Q9)", () => {
    const kindsAt = (distance: number) => {
      const kinds = new Set<string>();
      for (let id = 1; id <= 60; id++) {
        const { field } = fieldWith(OPEN, { x: 0, z: distance });
        bossAt(field, GIANT_MONKEY_KIND, { x: 0, z: 0 }, { id, chasing: "a", nextMoveAt: 0, restUntil: 0 });
        advance(field, field.now + STEP_MS);
        const made = field.monsters[0].move;
        if (made) kinds.add(made.kind);
      }
      return kinds;
    };
    expect([...kindsAt(1.5)].sort()).toEqual(["barrage", "star"]);
    expect([...kindsAt(4)].sort()).toEqual(["barrage", "charge", "star"]);
    expect([...kindsAt(7)]).toEqual([]);
  });

  test("the Giant Bull charges three times, aiming again before each with a 0.4 s paw, then stands winded 1 s (Q10)", () => {
    const { field, a } = fieldWith("highlands3", { x: 0, z: 4 }, 27);
    const spec = moveSpecOf(GIANT_BULL_KIND, "charge");
    if (!spec?.chain) throw new Error("expected a chained charge");
    const bull = bossAt(field, GIANT_BULL_KIND, { x: 0, z: 0 }, { chasing: "a", nextMoveAt: 0, nextStompAt: 0, restUntil: 0 });
    const landed: number[] = [];
    const steps: (number | undefined)[] = [];
    while (landed.length < 3 && field.now < START + 10_000) {
      // Whoever it chases stands 4 units in front of it each time, so every charge has room to run.
      if (!bull.move) Object.assign(a, { x: bull.x, z: Math.max(-4, bull.z - 4), push: null });
      const events = advance(field, field.now + STEP_MS);
      if (bull.move && !steps.includes(bull.move.step)) steps.push(bull.move.step);
      for (const e of ofKind(events, "landed")) if (e.monster === bull.id) landed.push(field.now);
    }
    expect(landed).toHaveLength(3);
    expect(steps).toEqual([undefined, 1, 2]);
    expect(landed[1] - landed[0]).toBe(spec.chain.windupMs + spec.flightMs);
    expect(landed[2] - landed[1]).toBe(spec.chain.windupMs + spec.flightMs);
    expect(bull.stunUntil).toBe(landed[2] + 1000);
    expect(bull.nextStompAt).toBe(bull.nextMoveAt);
  });

  test("the Giant Bull stomps twice in a row: the second lands 1 s after the first and hits whoever is back in its ring (Q10, 8:52am)", () => {
    const { field, a } = fieldWith("highlands3", { x: 0, z: 2 }, 27);
    const bull = bossAt(field, GIANT_BULL_KIND, { x: 0, z: 0 }, { chasing: "a", nextStompAt: 0, nextMoveAt: 0, restUntil: 0 });
    advance(field, field.now + STEP_MS);
    expect(bull.stompAt).toBe(field.now);
    const stomps: number[] = [];
    let hurt = 0;
    while (stomps.length < 2 && field.now < START + 6000) {
      const events = advance(field, field.now + STEP_MS);
      if (ofKind(events, "stomp").length > 0) {
        stomps.push(field.now);
        // Knocked out of the ring, they walk straight back in.
        Object.assign(a, { x: 0, z: 2, push: null });
      }
      hurt += ofKind(events, "hurt").length;
    }
    expect(stomps).toEqual([stomps[0], stomps[0] + BUMP_GUARD_MS]);
    expect(hurt).toBe(2);
    expect(bull.stompAgain).toBeUndefined();
    expect(bull.nextStompAt).toBeGreaterThanOrEqual(stomps[1] + 3000);
    expect(bull.nextMoveAt).toBe(bull.nextStompAt);
  });

  test("a 1 in 10 drop of the boss's armour or the killer's class weapon; no class gets armour (Q12)", () => {
    const pieces = new Map<string, number>();
    let drops = 0;
    for (let id = 0; id < 6000; id++) {
      const warrior = bossDropFor(GIANT_MONKEY_KIND, id, "top", 1000 + id, "warrior");
      const beginner = bossDropFor(GIANT_MONKEY_KIND, id, "top", 1000 + id);
      const mage = bossDropFor(GIANT_MONKEY_KIND, id, "top", 1000 + id, "mage");
      expect(beginner === null).toBe(warrior === null);
      if (warrior === null) continue;
      drops += 1;
      pieces.set(warrior, (pieces.get(warrior) ?? 0) + 1);
      expect(["gilded-helmet", "gilded-plate"]).toContain(beginner);
      if (warrior === "knight-greatsword") expect(mage).toBe("sage-staff");
      else expect(mage).toBe(warrior);
    }
    expect(drops / 6000).toBeGreaterThan(0.08);
    expect(drops / 6000).toBeLessThan(0.12);
    expect([...pieces.keys()].sort()).toEqual(["gilded-helmet", "gilded-plate", "knight-greatsword"]);
    for (const n of pieces.values()) expect(n / drops).toBeGreaterThan(0.27);
    expect(bossDrops(GIANT_BULL_KIND).sort()).toEqual(["archmage-staff", "champion-greatsword", "phantom-dagger", "ranger-bow", "runed-helmet", "runed-plate"]);
    const saved = { level: 18, exp: 0, credit: 30, creditAt: START, batch: 0 };
    const claim = { batch: 1, exp: 580, kills: 2, killsBy: { [GIANT_MONKEY_KIND]: 1 }, spoils: {}, gear: { "sage-staff": 1, "runed-plate": 1 }, died: false };
    expect(acceptClaim("forest3", saved, claim, START).gear).toEqual({ "sage-staff": 1 });
  });

  test("only phones that say so in their hello see the new bosses, and they never hurt the others", async () => {
    expect(unseenBy("2.17.0")).toEqual([...SAID_BOSSES]);
    expect(unseenBy("2.17.0", true)).toEqual([]);
    let clock = 1_000_000;
    const timers = new Map<number, () => void>();
    let nextTimer = 1;
    const sent: { conn: string; message: ServerMessage }[] = [];
    const look = randomLook(() => 0.4);
    const room = new PlainsRoom<string>("forest3", {
      now: () => clock,
      every: (_ms, run) => {
        const id = nextTimer++;
        timers.set(id, run);
        return id;
      },
      stop: (timer) => timers.delete(timer as number),
      send: (conn, message) => sent.push({ conn, message }),
      close: () => undefined,
      verify: async (token) => token.slice(3),
      join: async (userId) => ({ name: userId, look, level: 18, exp: 0, batch: 0, spoils: {}, equipped: BARE }),
      save: async (_userId, _map, claim) => ({ level: 18, exp: claim.exp, batch: claim.batch, lost: 0, spoils: {} }),
      seed: () => 17,
    });
    room.open("says");
    // Both say The Forest 3's layout round, or the room turns them away; it shows the bosses on `bosses` alone.
    await room.message("says", JSON.stringify({ t: "hello", token: "ok:says", appVersion: "2.17.0", bosses: true, layout: layoutRound("forest3") }));
    room.open("quiet");
    await room.message("quiet", JSON.stringify({ t: "hello", token: "ok:quiet", appVersion: "2.17.0", layout: layoutRound("forest3") }));
    const field = room.current;
    if (!field) throw new Error("expected field");
    expect(field.fighters.says.unseen).toEqual([]);
    expect(field.fighters.quiet.unseen).toEqual([...SAID_BOSSES]);
    field.monsters = [];
    field.respawns = Array.from({ length: 30 }, () => Infinity);
    field.bossAt = clock + STEP_MS;
    for (let i = 0; i < 4; i++) {
      clock += STEP_MS;
      for (const run of [...timers.values()]) run();
    }
    const states = (conn: string) => sent.filter((s) => s.conn === conn && s.message.t === "state").map((s) => s.message as Extract<ServerMessage, { t: "state" }>);
    const saw = (conn: string) => states(conn).some((s) => s.monsters.some((m) => m.kind === GIANT_MONKEY_KIND));
    expect(states("says").some((s) => s.events.some((e) => e.kind === "boss" && e.monsterKind === GIANT_MONKEY_KIND))).toBe(true);
    expect(states("quiet").some((s) => s.events.some((e) => e.kind === "boss"))).toBe(false);
    expect(saw("says")).toBe(true);
    expect(states("quiet").every((s) => s.monsters.every((m) => m.kind !== GIANT_MONKEY_KIND))).toBe(true);
  });
});

describe("what the phone reads of a boss", () => {
  test("each boss's stomp, and the bull's second's wind-up", () => {
    expect(stompOf(GIANT_MONKEY_KIND)).toBeUndefined();
    expect(stompOf(GIANT_BULL_KIND)?.windupMs).toBe(1200);
    expect(stompWindupOf(GIANT_BULL_KIND, false)).toBe(1200);
    expect(stompWindupOf(GIANT_BULL_KIND, true)).toBe(BUMP_GUARD_MS);
  });

  test("a move with no rays makes no star", () => {
    expect(starMarks({}, { from: { x: 0, z: 0 }, to: { x: 1, z: 0 } }, "forest3")).toEqual([]);
  });

  test("the room sends a barrage's coconuts thrown so far, and a stomp's second", () => {
    const monkey: Monster = { id: 1, kind: GIANT_MONKEY_KIND, x: 1.234, z: 0, heading: 0, moving: false, hp: 10, hitAt: 0, bornAt: 0, move: { kind: "barrage", at: 5, from: { x: 1.234, z: 0 }, to: { x: 3, z: 0 }, step: 1, shots: [{ at: 7, to: { x: 2.345, z: 1 } }] } } as Monster;
    expect(seenMonster(monkey).move).toEqual({ kind: "barrage", at: 5, from: { x: 1.23, z: 0 }, to: { x: 3, z: 0 }, step: 1, shots: [{ at: 7, to: { x: 2.35, z: 1 } }] });
    const bull: Monster = { id: 2, kind: GIANT_BULL_KIND, x: 0, z: 0, heading: 0, moving: false, hp: 10, hitAt: 0, bornAt: 0, stompAt: 9, stompAgain: true } as Monster;
    expect(seenMonster(bull)).toMatchObject({ stompAt: 9, stompAgain: true });
  });
});

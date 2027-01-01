import "../test/openMeadow";
import "../test/openHighlands";
import { describe, expect, test } from "vitest";
import {
  acceptClaim,
  addFighter,
  advance,
  askCast,
  BOSS_FIRST_MAX_MS,
  BOSS_FIRST_MIN_MS,
  BUMP_GUARD_MS,
  bossDropFor,
  bossDrops,
  CRYSTAL_SPIDER_KIND,
  GIANT_BULL_BANNER,
  GIANT_BULL_KIND,
  GIANT_MONKEY_BANNER,
  GIANT_MONKEY_KIND,
  GOLEM_KING_KIND,
  GREAT_YETI_KIND,
  edgesOf,
  isBossKind,
  layoutRound,
  lockOn,
  maxHp,
  MONSTERS,
  MONSTERS_BEFORE,
  moveSpecOf,
  newField,
  newFighter,
  PLAINS,
  MONSTER_SET,
  SAID_BOSSES,
  SPAWN_MS,
  starMarks,
  steer,
  stompOf,
  stompWindupOf,
  STEP_MS,
  STOMP_RADIUS,
  STOMP_WINDUP_MS,
  strengthOf,
  isMiniKind,
  unseenBy,
  windupOf,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
} from "./plains";
import { BARE, hitTaken } from "./plainsGear";
import { castAs, isChargeSkill, JOB_IDS, JOB_SKILL_MAX, skillsOfJob, upgradesOf, type Job, type JobSkillId } from "./plainsJobs";
import { ultimateOf } from "./plainsUltimates";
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
    expect([monkey.level, monkey.hp, monkey.exp, monkey.touch]).toEqual([19, 4500, 580, { min: 42, max: 48 }]);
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
    expect(unseenBy("2.17.0", false, true, MONSTER_SET)).toEqual([...SAID_BOSSES, "glow-worm"]);
    expect(unseenBy("2.17.0", true, true, MONSTER_SET)).toEqual(["glow-worm"]);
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
    await room.message("says", JSON.stringify({ t: "hello", token: "ok:says", appVersion: "2.17.0", bosses: true, monsterSet: MONSTER_SET, layout: layoutRound("forest3") }));
    room.open("quiet");
    await room.message("quiet", JSON.stringify({ t: "hello", token: "ok:quiet", appVersion: "2.17.0", monsterSet: MONSTER_SET, layout: layoutRound("forest3") }));
    const field = room.current;
    if (!field) throw new Error("expected field");
    expect(field.fighters.says.unseen?.filter((kind) => !isMiniKind(kind))).toEqual(["glow-worm"]);
    expect(field.fighters.quiet.unseen?.filter((kind) => !isMiniKind(kind))).toEqual([...SAID_BOSSES, "glow-worm"]);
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

describe("the Golem King comes for you and fills the ground with boulders (Daniel, 22 Dec 2026: \"not approaching the player, and not throwing enough of the stones that go around\")", () => {
  const RELEASED_STAR = { kind: "star", windupMs: 1000, flightMs: 650, triggerRange: 7, minRange: 3, reach: 5, radius: 1.0, damage: { min: 90, max: 104 }, knockback: 1.0, rays: { count: 6, at: [2.5, 5] } } as const;

  const backsAway = (id: number, pace: number, ms: number) => {
    const { field, a } = fieldWith(OPEN, { x: -4, z: 0 }, 33);
    const boss = bossAt(field, GOLEM_KING_KIND, { x: 2, z: 0 }, { id, chasing: "a", restUntil: 0, nextMoveAt: field.now, nextStompAt: field.now });
    const start = field.now;
    const edge = edgesOf(OPEN).minX + 0.5;
    let closed = Infinity;
    let slammed = Infinity;
    while (field.now < start + ms && slammed === Infinity) {
      a.x = Math.max(edge, a.x - (pace * STEP_MS) / 1000);
      const events = advance(field, field.now + STEP_MS);
      if (closed === Infinity && Math.hypot(boss.x - a.x, boss.z - a.z) <= 3) closed = field.now - start;
      if (ofKind(events, "stomp").some((e) => Math.hypot(e.x - a.x, e.z - a.z) <= e.radius)) slammed = field.now - start;
    }
    return { closed, slammed, chasing: boss.chasing };
  };

  test("from 6 units off it walks up and slams you, and it catches you backing away at 0.3 units a second", () => {
    for (let id = 70; id < 90; id++) {
      const still = backsAway(id, 0, 30_000);
      expect(still.closed).toBeLessThanOrEqual(7_000);
      expect(still.slammed).toBeLessThanOrEqual(12_000);
      const backing = backsAway(id, 0.3, 30_000);
      expect(backing.chasing).toBe("a");
      expect(backing.closed).toBeLessThanOrEqual(13_000);
      expect(backing.slammed).toBeLessThanOrEqual(25_000);
    }
  });

  test("up close it slams and throws its star by turns, the slam first: a minute toe to toe has at least four stars", () => {
    const { field, a } = fieldWith(OPEN, { x: -1, z: 0 }, 33);
    const boss = bossAt(field, GOLEM_KING_KIND, { x: 0, z: 0 }, { chasing: "a", restUntil: 0, nextMoveAt: field.now, nextStompAt: field.now });
    const made: string[] = [];
    let lastAt = -1;
    for (let at = field.now + STEP_MS; at <= START + 60_000; at += STEP_MS) {
      Object.assign(a, { x: boss.x - 1, z: boss.z, push: null });
      advance(field, at);
      if (boss.stompAt === field.now) made.push("slam");
      if (boss.move && boss.move.at !== lastAt && !boss.move.step) made.push(boss.move.kind);
      if (boss.move) lastAt = boss.move.at;
    }
    expect(made.length).toBeGreaterThanOrEqual(8);
    expect(made).toEqual(made.map((_, n) => (n % 2 === 0 ? "slam" : "star")));
  });

  test("its star throws two volleys of twelve boulders, the second turned half a ray to fill the first's gaps", () => {
    const { field } = fieldWith(OPEN, { x: 0, z: 9 }, 33);
    const spec = moveSpecOf(GOLEM_KING_KIND, "star");
    if (!spec) throw new Error("expected a star");
    expect(spec).toMatchObject({ windupMs: 1000, flightMs: 650, radius: 1, damage: { min: 90, max: 104 }, rays: { count: 6, at: [2.5, 5] }, volleys: 2 });
    const at = field.now + STEP_MS;
    const first = { kind: "star" as const, at, from: { x: 0, z: 0 }, to: { x: 0, z: 3 } };
    const boss = bossAt(field, GOLEM_KING_KIND, { x: 0, z: 0 }, { chasing: "a", move: { ...first } });
    const lands = spec.windupMs + spec.flightMs;
    expect(ofKind(advance(field, at + lands - STEP_MS), "landed")).toHaveLength(0);
    const firstLanded = ofKind(advance(field, at + lands), "landed");
    expect(firstLanded.map(({ x, z }) => ({ x, z }))).toEqual(starMarks(spec, first, OPEN));
    expect(firstLanded).toHaveLength(12);
    const second = boss.move;
    if (!second) throw new Error("expected a second volley");
    expect(second).toMatchObject({ kind: "star", at: at + lands, from: { x: 0, z: 0 }, step: 1 });
    expect(Math.atan2(second.to.x, second.to.z)).toBeCloseTo(Math.PI / 6);
    expect(ofKind(advance(field, second.at + lands - STEP_MS), "landed")).toHaveLength(0);
    const secondLanded = ofKind(advance(field, second.at + lands), "landed");
    expect(secondLanded).toHaveLength(12);
    const gap = Math.min(...secondLanded.flatMap((b) => firstLanded.map((c) => Math.hypot(b.x - c.x, b.z - c.z))));
    expect(gap).toBeCloseTo(2 * 2.5 * Math.sin(Math.PI / 12));
    expect(boss.move).toBeNull();
    expect(boss.nextMoveAt).toBeGreaterThanOrEqual(field.now + 3000);
  });

  const drawnAsLanded = (field: Field, boss: Monster) => {
    const spec = moveSpecOf(GOLEM_KING_KIND, "star");
    if (!spec) throw new Error("expected a star");
    const turns: number[] = [];
    for (const volley of [0, 1]) {
      const sent = seenMonster(boss).move;
      if (!sent || sent.kind !== "star") throw new Error("expected a volley");
      expect(sent.step ?? 0).toBe(volley);
      turns.push(Math.atan2(sent.to.x - sent.from.x, sent.to.z - sent.from.z));
      const drawn = starMarks(RELEASED_STAR, sent, OPEN);
      const lands = sent.at + windupOf(RELEASED_STAR, sent) + RELEASED_STAR.flightMs;
      expect(lands).toBe(sent.at + windupOf(spec, sent) + spec.flightMs);
      const landed = ofKind(advance(field, lands), "landed");
      expect(landed).toHaveLength(drawn.length);
      landed.forEach((b, n) => expect(Math.hypot(b.x - drawn[n].x, b.z - drawn[n].z)).toBeLessThan(1e-9));
    }
    return turns;
  };

  test("an older phone, whose copy of the star has one volley and six rays, draws each volley where its boulders land and when", () => {
    const { field } = fieldWith(OPEN, { x: 0, z: 9 }, 33);
    const at = field.now + STEP_MS;
    const boss = bossAt(field, GOLEM_KING_KIND, { x: 0.123, z: -0.456 }, { chasing: "a", move: { kind: "star", at, from: { x: 0.123, z: -0.456 }, to: { x: 1.2, z: 2.7 } } });
    drawnAsLanded(field, boss);
  });

  test.each([
    ["0.42 units off", { x: 3.004, z: 1.004 }, { x: 3.301, z: 1.301 }],
    ["almost on top of it", { x: 10.004, z: 0.004 }, { x: 10.003, z: 0.003 }],
    ["right on top of it", { x: -2.004, z: 4.006 }, { x: -2.004, z: 4.006 }],
  ])("thrown at someone %s, its star still lands where an older phone draws it", (_, at, standing) => {
    const { field, a } = fieldWith(OPEN, standing, 33);
    const boss = bossAt(field, GOLEM_KING_KIND, at, { chasing: "a", restUntil: 0, nextMoveAt: field.now, nextStompAt: Infinity, heading: 2 });
    a.guardUntil = Infinity;
    advance(field, field.now + STEP_MS);
    expect(boss.move?.kind).toBe("star");
    const aimed = standing.x === at.x && standing.z === at.z ? 2 : Math.atan2(standing.x - at.x, standing.z - at.z);
    const [first, second] = drawnAsLanded(field, boss);
    expect(first).toBeCloseTo(aimed, 2);
    expect(Math.abs(Math.atan2(Math.sin(second - first), Math.cos(second - first)) - Math.PI / 6)).toBeLessThan(0.01);
  });

  test("its second volley turns half a ray even by the edge of the field, so it fills the first's gaps there too", () => {
    const edge = edgesOf(OPEN).maxX;
    const from = { x: edge - 0.2, z: 0 };
    const { field } = fieldWith(OPEN, { x: -9, z: 0 }, 33);
    const at = field.now + STEP_MS;
    const boss = bossAt(field, GOLEM_KING_KIND, from, { chasing: "a", move: { kind: "star", at, from, to: { x: from.x, z: 3 } } });
    const spec = moveSpecOf(GOLEM_KING_KIND, "star");
    if (!spec) throw new Error("expected a star");
    const lands = spec.windupMs + spec.flightMs;
    const firstLanded = ofKind(advance(field, at + lands), "landed");
    const second = seenMonster(boss).move;
    if (!second) throw new Error("expected a second volley");
    expect(Math.atan2(second.to.x - second.from.x, second.to.z - second.from.z)).toBeCloseTo(Math.PI / 6, 2);
    const secondLanded = ofKind(advance(field, second.at + lands), "landed");
    expect(secondLanded.length).toBeGreaterThan(0);
    const gap = Math.min(...secondLanded.flatMap((b) => firstLanded.map((c) => Math.hypot(b.x - c.x, b.z - c.z))));
    expect(gap).toBeGreaterThan(1.2);
  });

  test("a slam it starts exactly 3 units off counts for the turn, whichever far move it might have made there: the next attack up close is its star", () => {
    let barrages = 0;
    for (let id = 70; id < 110; id++) {
      const start = (stompAt: number) => {
        const { field, a } = fieldWith(OPEN, { x: 0, z: 3 }, 33);
        const boss = bossAt(field, GOLEM_KING_KIND, { x: 0, z: 0 }, { id, chasing: "a", restUntil: 0, nextMoveAt: field.now, nextStompAt: stompAt });
        a.guardUntil = Infinity;
        advance(field, field.now + STEP_MS);
        return { field, a, boss };
      };
      if (start(Infinity).boss.move?.kind === "barrage") barrages++;
      const { field, a, boss } = start(0);
      expect(boss.stompAt).toBe(field.now);
      expect(boss.slammedLast).toBe(true);
      let next: string | undefined;
      for (let at = field.now + STEP_MS; next === undefined && at < field.now + 20_000; at += STEP_MS) {
        Object.assign(a, { x: boss.x, z: boss.z + 2, push: null });
        const stomped = boss.stompAt;
        advance(field, at);
        if (boss.move) next = boss.move.kind;
        else if (boss.stompAt !== null && boss.stompAt !== stomped) next = "slam";
      }
      expect(next).toBe("star");
    }
    expect(barrages).toBeGreaterThan(0);
  });

  test("you're hit at most once a volley: standing where both volleys' rings cross costs a fresh Lv. 31 Mage less than her HP", () => {
    const spot = { x: 2.5 * Math.sin(Math.PI / 12), z: 2.5 * Math.cos(Math.PI / 12) };
    const { field, a } = fieldWith(OPEN, spot, 31);
    a.hp = 1_000_000;
    const spec = moveSpecOf(GOLEM_KING_KIND, "star");
    if (!spec) throw new Error("expected a star");
    const at = field.now + STEP_MS;
    bossAt(field, GOLEM_KING_KIND, { x: 0, z: 0 }, { chasing: "a", move: { kind: "star", at, from: { x: 0, z: 0 }, to: { x: 0, z: 3 } } });
    const hurt: number[] = [];
    for (let t = at; t <= at + 2 * (spec.windupMs + spec.flightMs); t += STEP_MS) {
      Object.assign(a, spot, { push: null });
      hurt.push(...ofKind(advance(field, t), "hurt").filter((e) => e.fighter === "a").map((e) => e.damage));
    }
    expect(hurt).toHaveLength(2);
    const most = hitTaken(spec.damage.max, strengthOf(GOLEM_KING_KIND), 0);
    for (const damage of hurt) expect(damage).toBeLessThanOrEqual(most);
    expect(2 * most).toBeLessThan(maxHp(31, "mage"));
  });
});

describe("what the phone reads of a boss", () => {
  test("each boss's stomp, and the bull's second's wind-up", () => {
    expect(stompOf(GIANT_MONKEY_KIND)).toMatchObject({ windupMs: STOMP_WINDUP_MS, radius: STOMP_RADIUS });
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

describe("a boss with a hall of its own stays in it, body and all", () => {
  const HALLS = [
    { map: "ruins3", kind: GOLEM_KING_KIND, doorX: 3, inward: 1, middleZ: 1, drawnHalf: 1.42 },
    { map: "mountains3", kind: GREAT_YETI_KIND, doorX: -3.5, inward: 1, middleZ: 1, drawnHalf: 1.54 },
    { map: "caverns4", kind: CRYSTAL_SPIDER_KIND, doorX: 3, inward: -1, middleZ: 2, drawnHalf: 2.01 },
  ] as const;

  const dice = (seed: number) => {
    let state = seed * 7919 + 17;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 2 ** 32;
    };
  };
  const pick = <T>(roll: () => number, from: readonly T[]) => from[Math.floor(roll() * from.length)];

  const learnedPath = (job: Job, roll: () => number) =>
    skillsOfJob(job).flatMap((base) => {
      const path: JobSkillId[] = [base];
      for (let next = upgradesOf(base); next.length > 0; next = upgradesOf(path[path.length - 1])) path.push(pick(roll, next));
      return path.slice(0, 1 + Math.floor(roll() * path.length)).map((id) => ({ id, level: JOB_SKILL_MAX }));
    });

  const fight = ({ map, kind, doorX, inward, middleZ, drawnHalf }: (typeof HALLS)[number], seed: number, steps: number) => {
    const keep = PLAINS[map].boss?.keep;
    if (!keep) throw new Error(`${map}'s boss has no hall`);
    const roll = dice(seed);
    const field = newField(map, START, seed);
    for (const job of JOB_IDS) addFighter(field, newFighter(job, { level: 70, exp: 0 }, { x: doorX - inward * (1 + roll() * 4), z: middleZ }, START, undefined, {}, [], job, learnedPath(job, roll)));
    field.bossAt = START;
    advance(field, START + STEP_MS);
    const boss = field.monsters.find((m) => m.kind === kind);
    if (!boss) throw new Error("the boss came");
    const skills = new Set<string>();
    let centreOut = -Infinity;
    let bodyOut = -Infinity;
    let bodyOutAt = "";
    const step = () => {
      boss.hp = 1e12;
      for (const event of advance(field, field.now + STEP_MS)) {
        if (event.kind !== "hit" || event.monster !== boss.id) continue;
        if (event.skill) skills.add(event.skill);
      }
      centreOut = Math.max(centreOut, keep.minX - boss.x, boss.x - keep.maxX, keep.minZ - boss.z, boss.z - keep.maxZ);
      const past = inward * (doorX - boss.x) + drawnHalf;
      if (past <= bodyOut) return;
      bodyOut = past;
      bodyOutAt = `seed ${seed}, ${field.now - START} ms in, boss at (${boss.x.toFixed(2)}, ${boss.z.toFixed(2)}), body ${past.toFixed(2)} past the doorway`;
    };
    for (let n = 0; n < steps; n++) {
      for (const job of JOB_IDS) {
        const f = field.fighters[job];
        Object.assign(f, { hp: 1e9, dead: false });
        if (n % 5 !== 0) continue;
        if (roll() < 0.02) Object.assign(f, { x: doorX - inward * roll() * 6, z: middleZ + (roll() - 0.5) * 5, push: null });
        else if (roll() < 0.02) Object.assign(f, { x: doorX + inward * roll() * 9, z: middleZ + (roll() - 0.5) * 9, push: null });
        const lure = { x: doorX - inward * (roll() * 4 - 1), z: middleZ + (roll() - 0.5) * 8 };
        const way = roll() < 0.5 ? { x: lure.x - f.x, z: lure.z - f.z } : { x: roll() * 2 - 1, z: roll() * 2 - 1 };
        const size = Math.max(1, Math.hypot(way.x, way.z));
        if (roll() < 0.4) steer(field, job, { stick: { x: way.x / size, z: way.z / size }, attack: roll() < 0.5 });
        lockOn(field, job, roll() < 0.8 ? boss.id : null);
        const atBoss = { x: boss.x - f.x, z: boss.z - f.z };
        const ultimate = ultimateOf(job);
        if (ultimate && roll() < 0.02) {
          f.ult = 1e9;
          askCast(field, job, ultimate, "cast", atBoss);
        }
        if (roll() >= 0.35) continue;
        const skill = castAs(f, pick(roll, skillsOfJob(job)));
        const aim = roll() < 0.7 ? atBoss : { x: roll() * 6 - 3, z: roll() * 6 - 3 };
        f.readyAt = {};
        if (isChargeSkill(skill)) {
          askCast(field, job, skill, "charge", aim);
          step();
          askCast(field, job, skill, "release", aim, true, 900, aim);
        } else askCast(field, job, skill, "cast", aim, true, undefined, aim);
      }
      step();
    }
    return { centreOut, bodyOut, bodyOutAt, skills };
  };

  test.each(HALLS)("$kind: whatever four classes do from its doorway, no part of it is ever drawn past it", { tags: ["simulation"] }, (hall) => {
    const skills = new Set<string>();
    let nearest = -Infinity;
    for (let seed = 1; seed <= 12; seed++) {
      const fought = fight(hall, seed, 1600);
      expect(fought.centreOut, `seed ${seed}`).toBeLessThanOrEqual(0);
      expect(fought.bodyOut, fought.bodyOutAt).toBeLessThanOrEqual(0);
      nearest = Math.max(nearest, fought.bodyOut);
      for (const skill of fought.skills) skills.add(skill);
    }
    expect(nearest).toBeGreaterThan(-0.2);
    expect(skills.size).toBeGreaterThan(40);
  });

  test.each(HALLS)("$kind: someone just inside its doorway is still in its hall, so it goes on fighting them", ({ map, kind, doorX, inward, middleZ }) => {
    const field = newField(map, START, 7);
    const spot = { x: (PLAINS[map].boss?.keep?.[inward > 0 ? "minX" : "maxX"] ?? doorX) + inward * 0.1, z: middleZ };
    addFighter(field, newFighter("a", { level: 70, exp: 0 }, spot, START));
    field.monsters = [];
    field.respawns = Array.from({ length: 30 }, () => Infinity);
    field.bossAt = START;
    advance(field, START + STEP_MS);
    const boss = field.monsters.find((m) => m.kind === kind);
    if (!boss) throw new Error("the boss came");
    boss.chasing = "a";
    let slams = 0;
    for (let n = 0; n < 600; n++) {
      Object.assign(field.fighters.a, spot, { hp: 1e9, push: null });
      slams += ofKind(advance(field, field.now + STEP_MS), "stomp").length;
      expect(boss.chasing).toBe("a");
    }
    expect(slams).toBeGreaterThan(0);
  });

  test.each([-7, -6, -5, 9, 10, 11])("the Crystal Spider drops from the roof in its hollow, never in the rock by the tunnel, at someone in the antechamber (z %i)", (z) => {
    const keep = PLAINS.caverns4.boss?.keep;
    if (!keep) throw new Error("the spider has no hollow");
    const field = newField("caverns4", START, 7);
    const spot = { x: 8, z };
    addFighter(field, newFighter("a", { level: 60, exp: 0 }, spot, START));
    field.monsters = [];
    field.respawns = Array.from({ length: 30 }, () => Infinity);
    field.bossAt = START;
    advance(field, START + STEP_MS);
    const spider = field.monsters[0];
    Object.assign(spider, { chasing: "a", nextLightsOutAt: 0 });
    let drops = 0;
    for (let n = 0; n < 200; n++) {
      Object.assign(field.fighters.a, spot, { hp: 1e9, push: null });
      advance(field, field.now + STEP_MS);
      if (spider.move?.kind === "drop") drops++;
      expect(spider.x).toBeLessThanOrEqual(keep.maxX);
    }
    expect(drops).toBeGreaterThan(0);
  });
});

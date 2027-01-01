import { describe, expect, test } from "vitest";
import {
  isMiniKind,
  acceptClaim,
  addFighter,
  advance,
  BOSS_FIRST_MAX_MS,
  BOSS_FIRST_MIN_MS,
  BOSS_RESPAWN_MAX_MS,
  BOSS_RESPAWN_MIN_MS,
  bossDropFor,
  expToNext,
  GIANT_SNAIL_BANNER,
  GIANT_SNAIL_DROPS,
  GIANT_SNAIL_KIND,
  layoutRound,
  MONSTERS,
  MONSTERS_BEFORE,
  newField,
  newFighter,
  PLAINS,
  SPAWN_MS,
  steer,
  STEP_MS,
  gapAfter,
  STOMP_GAP_MS,
  STOMP_RADIUS,
  STOMP_WINDUP_MS,
  supports,
  type Claim,
  type FieldEvent,
  type MonsterKind,
  SAID_BOSSES,
  SET_KINDS,
} from "./plains";
import { BARE } from "./plainsGear";
import { filterStateFor, PlainsRoom, type ServerMessage } from "./plainsRoom";
import { randomLook } from "./world";

/** Phones here have The Plains 3 as it is drawn now: the room turns away any other drawing. */
const HOLLOW_ROUND = layoutRound("plains3");

const ofKind = <K extends FieldEvent["kind"]>(events: readonly FieldEvent[], kind: K) =>
  events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

describe("Giant Snail in The Plains 3", () => {
  test("stats match a Lv. 10 mini boss, a bit harder since 9 Dec (Daniel: \"giant snail was a bit too easy\"), and The Plains 3's boss", () => {
    expect(MONSTERS[GIANT_SNAIL_KIND].level).toBe(10);
    // The HP as agreed; MONSTERS grows it with the 17 Dec curve (`monsterHp`).
    expect(MONSTERS_BEFORE[GIANT_SNAIL_KIND].hp).toBe(1050);
    expect(MONSTERS[GIANT_SNAIL_KIND].touch).toEqual({ min: 27, max: 32 });
    expect(MONSTERS[GIANT_SNAIL_KIND].stomp?.damage).toEqual({ min: 40, max: 48 });
    // The same EXP per HP as before the raise (150 for 840).
    expect(MONSTERS[GIANT_SNAIL_KIND].exp).toBe(Math.round((150 * 1050) / 840 / 10) * 10);
    expect(MONSTERS[GIANT_SNAIL_KIND].steady).toBeUndefined();
    expect(PLAINS.plains3.boss?.kind).toBe(GIANT_SNAIL_KIND);
    expect(PLAINS.plains1.boss).toBeUndefined();
    expect(PLAINS.plains2.boss).toBeUndefined();
    expect(PLAINS.forest1.boss).toBeUndefined();
  });

  test("first spawn happens between 1 and 1.5 minutes after room opens (Daniel, 9 Dec), away from portals, at most one alive, with banner", () => {
    const start = 100_000;
    expect([BOSS_FIRST_MIN_MS, BOSS_FIRST_MAX_MS]).toEqual([60_000, 90_000]);
    const waits = [1, 7, 42, 99, 123, 2024, 31337].map((seed) => (newField("plains3", start, seed).bossAt ?? 0) - start);
    for (const wait of waits) {
      expect(wait).toBeGreaterThanOrEqual(BOSS_FIRST_MIN_MS);
      expect(wait).toBeLessThanOrEqual(BOSS_FIRST_MAX_MS);
    }
    expect(new Set(waits).size).toBeGreaterThan(1);

    const field = newField("plains3", start, 7);
    addFighter(field, newFighter("a", { level: 10, exp: 0 }, { x: -9.4, z: 6.4 }, start));
    const spawnAt = field.bossAt ?? 0;

    const before = advance(field, spawnAt - STEP_MS);
    expect(ofKind(before, "boss")).toHaveLength(0);
    expect(field.monsters.filter((m) => m.kind === GIANT_SNAIL_KIND)).toHaveLength(0);

    const atSpawn = advance(field, spawnAt + STEP_MS);
    const banners = ofKind(atSpawn, "boss");
    expect(banners).toEqual([{ kind: "boss", monsterKind: GIANT_SNAIL_KIND, message: GIANT_SNAIL_BANNER }]);
    const bosses = field.monsters.filter((m) => m.kind === GIANT_SNAIL_KIND);
    expect(bosses).toHaveLength(1);
    for (const portal of PLAINS.plains3.portals) {
      expect(Math.hypot(bosses[0].x - portal.x, bosses[0].z - portal.z)).toBeGreaterThanOrEqual(4.5);
    }

    const later = advance(field, spawnAt + BOSS_RESPAWN_MAX_MS + 10_000);
    expect(ofKind(later, "boss")).toHaveLength(0);
    expect(field.monsters.filter((m) => m.kind === GIANT_SNAIL_KIND)).toHaveLength(1);
  });

  test("respawns 1 to 1.5 minutes after dying, as the first spawn does (Daniel, 9 Dec: \"make it 1min to 1.5min for all 3\")", () => {
    expect([BOSS_RESPAWN_MIN_MS, BOSS_RESPAWN_MAX_MS]).toEqual([60_000, 90_000]);
    const start = 10_000;
    const field = newField("plains3", start, 13);
    const hero = newFighter("a", { level: 10, exp: 0 }, { x: 0, z: 0 }, start, { sword: "steel-sword", helmet: null, body: null });
    addFighter(field, hero);
    field.bossAt = null;
    field.monsters = [
      {
        id: 99,
        kind: GIANT_SNAIL_KIND,
        x: 0,
        z: 1,
        heading: 0,
        moving: false,
        hp: 1,
        chasing: null,
        farSince: null,
        wanderTo: null,
        restUntil: Infinity,
        damage: {},
        hitAt: 0,
        stunUntil: 0,
        push: null,
        bornAt: start - SPAWN_MS - 1000,
      },
    ];
    field.respawns = [];
    steer(field, "a", { attack: true });
    const events = advance(field, start + 1000);
    expect(ofKind(events, "kill")).toHaveLength(1);
    expect(field.bossAt).toBeDefined();
    const killedAt = field.now;
    const delay = (field.bossAt ?? 0) - killedAt;
    expect(delay).toBeGreaterThanOrEqual(BOSS_RESPAWN_MIN_MS - 1000);
    expect(delay).toBeLessThanOrEqual(BOSS_RESPAWN_MAX_MS);

    const respawnAt = field.bossAt ?? 0;
    const respawnEvents = advance(field, respawnAt + STEP_MS);
    expect(ofKind(respawnEvents, "boss")).toHaveLength(1);
    expect(field.monsters.filter((m) => m.kind === GIANT_SNAIL_KIND)).toHaveLength(1);
  });

  test("telegraphed stomp winds up for STOMP_WINDUP_MS, hits nearby fighters, misses dodgers, and respects cooldown", () => {
    const start = 50_000;
    const field = newField("plains3", start, 5);
    const close = newFighter("close", { level: 10, exp: 0 }, { x: 0, z: 1.5 }, start);
    const far = newFighter("far", { level: 10, exp: 0 }, { x: 0, z: STOMP_RADIUS + 0.8 }, start);
    const dodging = newFighter("dodging", { level: 10, exp: 0 }, { x: 1.5, z: 0 }, start);
    dodging.safe = { from: start, until: start + 60_000 };
    addFighter(field, close);
    addFighter(field, far);
    addFighter(field, dodging);
    field.bossAt = null;
    const boss = {
      id: 77,
      kind: GIANT_SNAIL_KIND,
      x: 0,
      z: 0,
      heading: 0,
      moving: false,
      hp: 840,
      chasing: "close",
      farSince: null,
      wanderTo: null,
      restUntil: 0,
      damage: { close: 10 },
      hitAt: 0,
      stunUntil: 0,
      push: null,
      bornAt: start - 5000,
      stompAt: null,
      nextStompAt: start,
    };
    field.monsters = [boss];
    field.respawns = [];

    const step1 = advance(field, start + STEP_MS);
    expect(boss.stompAt).toBe(start + STEP_MS);
    expect(ofKind(step1, "stomp")).toHaveLength(0);

    const mid = advance(field, start + STEP_MS + STOMP_WINDUP_MS - STEP_MS);
    expect(boss.stompAt).toBe(start + STEP_MS);
    expect(ofKind(mid, "stomp")).toHaveLength(0);
    expect(close.hp).toBe(140);

    const land = advance(field, start + STEP_MS + STOMP_WINDUP_MS);
    expect(ofKind(land, "stomp")).toEqual([{ kind: "stomp", monster: 77, x: 0, z: 0, radius: STOMP_RADIUS }]);
    expect(boss.stompAt).toBeNull();
    expect(close.hp).toBeLessThan(140);
    expect(far.hp).toBe(140);
    expect(dodging.hp).toBe(140);

    const duringCooldown = advance(field, field.now + STOMP_GAP_MS.min - STEP_MS);
    expect(boss.nextStompAt).toBe(start + STEP_MS + STOMP_WINDUP_MS + gapAfter(STOMP_GAP_MS, 77, start + STEP_MS + STOMP_WINDUP_MS));
    expect(boss.stompAt).toBeNull();
    expect(ofKind(duringCooldown, "stomp")).toHaveLength(0);
  });

  test("drop table is deterministic via hashShare at about 1 in 10 for steel-helmet or steel-plate, at even odds (Daniel, 8 Dec)", () => {
    expect(bossDropFor("red-snail", 1, "a", 1000)).toBeNull();
    let helmets = 0;
    let plates = 0;
    const samples = 5000;
    for (let i = 0; i < samples; i++) {
      const first = bossDropFor(GIANT_SNAIL_KIND, i, "fighter-1", 1_000_000 + i * 50);
      const again = bossDropFor(GIANT_SNAIL_KIND, i, "fighter-1", 1_000_000 + i * 50);
      expect(again).toBe(first);
      if (first !== null) {
        expect(GIANT_SNAIL_DROPS).toContain(first);
        if (first === "steel-helmet") helmets += 1;
        else if (first === "steel-plate") plates += 1;
      }
    }
    const totalDrops = helmets + plates;
    expect(totalDrops / samples).toBeGreaterThan(0.085);
    expect(totalDrops / samples).toBeLessThan(0.115);
    expect(helmets / totalDrops).toBeGreaterThan(0.42);
    expect(helmets / totalDrops).toBeLessThan(0.58);

    const saved = { level: 10, exp: 0, credit: 60, creditAt: 0, batch: 0 };
    expect(
      acceptClaim("plains3", saved, { batch: 1, exp: 15, kills: 1, killsBy: { [GIANT_SNAIL_KIND]: 1 }, spoils: {}, gear: { "steel-helmet": 1 }, died: false }, 1000).gear,
    ).toEqual({ "steel-helmet": 1 });
    expect(
      acceptClaim("plains3", saved, { batch: 1, exp: 15, kills: 1, killsBy: { [GIANT_SNAIL_KIND]: 1 }, spoils: {}, gear: { "steel-plate": 1 }, died: false }, 1000).gear,
    ).toEqual({ "steel-plate": 1 });
    expect(
      acceptClaim("plains1", saved, { batch: 1, exp: 2, kills: 1, spoils: {}, gear: { "steel-plate": 1 }, died: false }, 1000).gear,
    ).toEqual({});
  });

  test("a Giant Snail kill drops its steel or nothing: never a piece from the 1 in 200 roll too", () => {
    const start = 10_000;
    let kills = 0;
    const drops: Extract<FieldEvent, { kind: "gear" }>[] = [];
    for (let id = 1; id <= 400; id++) {
      const field = newField("plains3", start, id);
      addFighter(field, newFighter("a", { level: 10, exp: 0 }, { x: 0, z: 0 }, start));
      field.bossAt = null;
      field.respawns = [];
      field.monsters = [
        { id, kind: GIANT_SNAIL_KIND, x: 0, z: 1, heading: 0, moving: false, hp: 1, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: start - SPAWN_MS - 1000 },
      ];
      steer(field, "a", { attack: true });
      const events = advance(field, start + 1000);
      kills += ofKind(events, "kill").length;
      const gear = ofKind(events, "gear");
      expect(gear.length).toBeLessThanOrEqual(1);
      const killedAt = ofKind(events, "hit").find((hit) => hit.left === 0)?.at ?? NaN;
      const steel = bossDropFor(GIANT_SNAIL_KIND, id, "a", killedAt);
      expect(gear.map((g) => g.item)).toEqual(steel ? [steel] : []);
      drops.push(...gear);
    }
    expect(kills).toBe(400);
    expect(drops.length).toBeGreaterThan(20);
    expect(drops.length).toBeLessThan(60);
  });

  test("all damagers receive Giant Snail credit and milestone saves flush immediately in PlainsRoom", async () => {
    let clock = 1_000_000;
    const timers = new Map<number, () => void>();
    let nextTimer = 1;
    const sent: { conn: string; message: ServerMessage }[] = [];
    const saves: { userId: string; claim: Claim }[] = [];
    const look = randomLook(() => 0.4);
    const room = new PlainsRoom<string>("plains3", {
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
      join: async (userId) => ({ name: userId, look, level: 10, exp: 0, batch: 0, spoils: {}, equipped: BARE }),
      save: async (userId, _map, claim) => {
        saves.push({ userId, claim });
        return { level: 10, exp: claim.exp, batch: claim.batch, lost: 0, spoils: {} };
      },
      seed: () => 11,
    });

    for (const id of ["a", "b"]) {
      room.open(id);
      await room.message(id, JSON.stringify({ t: "hello", layout: HOLLOW_ROUND, token: `ok:${id}`, appVersion: "2.16.0" }));
    }
    const field = room.current;
    if (!field) throw new Error("expected field");
    field.bossAt = null;
    field.fighters.a.x = 0;
    field.fighters.a.z = 0;
    field.fighters.a.heading = 0;
    field.fighters.b.x = 0.2;
    field.fighters.b.z = 0;
    field.fighters.b.heading = 0;
    field.monsters = [
      {
        id: 500,
        kind: GIANT_SNAIL_KIND,
        x: 0,
        z: 1,
        heading: 0,
        moving: false,
        hp: 5,
        chasing: "a",
        farSince: null,
        wanderTo: null,
        restUntil: Infinity,
        damage: { a: 800, b: 35 },
        hitAt: 0,
        stunUntil: 0,
        push: null,
        bornAt: clock - 5000,
      },
    ];
    field.respawns = [];

    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true }));
    for (let i = 0; i < 20; i++) {
      clock += STEP_MS;
      for (const run of [...timers.values()]) run();
    }
    await room.settled;

    const savedA = saves.find((s) => s.userId === "a");
    const savedB = saves.find((s) => s.userId === "b");
    expect(savedA?.claim.killsBy?.[GIANT_SNAIL_KIND]).toBe(1);
    expect(savedB?.claim.killsBy?.[GIANT_SNAIL_KIND]).toBe(1);
    expect(savedA?.claim.killedAt?.[GIANT_SNAIL_KIND]).toHaveLength(1);
    expect(savedB?.claim.killedAt?.[GIANT_SNAIL_KIND]).toHaveLength(1);
  });

  test("supports gates giant-snail on 2.16.0+ while 2.15.6 monster kinds stay supported on every version", () => {
    const legacyKinds: MonsterKind[] = ["green-snail", "blue-snail", "red-snail", "stump", "mushroom", "slime"];
    for (const kind of legacyKinds) {
      for (const version of [undefined, "", "not-a-version", "2.15.0", "2.15.6", "2.16.0"]) {
        expect(supports(version, kind)).toBe(true);
      }
    }
    for (const oldVersion of [undefined, "", "not-a-version", "2.15.0", "2.15.6", "2.15.9"]) {
      expect(supports(oldVersion, GIANT_SNAIL_KIND)).toBe(false);
    }
    for (const newVersion of ["2.16.0", "2.16.1", "3.0.0"]) {
      expect(supports(newVersion, GIANT_SNAIL_KIND)).toBe(true);
    }
  });

  test("old connections never receive giant-snail in state or events while new connections do", async () => {
    let clock = 1_000_000;
    const timers = new Map<number, () => void>();
    let nextTimer = 1;
    const sent: { conn: string; message: ServerMessage }[] = [];
    const look = randomLook(() => 0.4);
    const room = new PlainsRoom<string>("plains3", {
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
      join: async (userId) => ({ name: userId, look, level: 10, exp: 0, batch: 0, spoils: {}, equipped: BARE }),
      save: async (_userId, _map, claim) => ({ level: 10, exp: claim.exp, batch: claim.batch, lost: 0, spoils: {} }),
      seed: () => 17,
    });

    const step = (n: number) => {
      for (let i = 0; i < n; i++) {
        clock += STEP_MS;
        if (clock % 1000 === 0) {
          for (const id of ["missing", "old", "fresh"]) void room.message(id, JSON.stringify({ t: "ping", at: clock }));
        }
        for (const run of [...timers.values()]) run();
      }
    };

    room.open("missing");
    await room.message("missing", JSON.stringify({ t: "hello", layout: HOLLOW_ROUND, token: "ok:missing" }));
    room.open("old");
    await room.message("old", JSON.stringify({ t: "hello", layout: HOLLOW_ROUND, token: "ok:old", appVersion: "2.15.6" }));
    room.open("fresh");
    await room.message("fresh", JSON.stringify({ t: "hello", layout: HOLLOW_ROUND, token: "ok:fresh", appVersion: "2.16.0" }));

    const field = room.current;
    if (!field) throw new Error("expected field");
    field.fighters.missing.x = -8;
    field.fighters.missing.z = -8;
    field.fighters.old.x = -7;
    field.fighters.old.z = -8;
    field.fighters.old.heading = 0;
    field.fighters.fresh.x = 0;
    field.fighters.fresh.z = 0;
    field.fighters.fresh.heading = 0;
    field.monsters = [
      {
        id: 201,
        kind: "red-snail",
        x: -7,
        z: -7,
        heading: 0,
        moving: false,
        hp: 1,
        chasing: null,
        farSince: null,
        wanderTo: null,
        restUntil: Infinity,
        damage: {},
        hitAt: 0,
        stunUntil: 0,
        push: null,
        bornAt: clock - 5000,
      },
    ];
    field.respawns = [];
    field.bossAt = clock + STEP_MS;

    step(2);
    const boss = field.monsters.find((m) => m.kind === GIANT_SNAIL_KIND);
    if (!boss) throw new Error("expected boss to spawn");
    const bossId = boss.id;

    boss.bornAt = clock - 5000;
    boss.x = 0;
    boss.z = 1.2;
    boss.hp = 840;
    boss.chasing = "fresh";
    boss.nextStompAt = clock + STEP_MS;
    boss.nextMoveAt = clock + STEP_MS;

    await room.message("fresh", JSON.stringify({ t: "lock", monster: bossId }));
    await room.message("fresh", JSON.stringify({ t: "input", stick: null, attack: true }));
    step(2);
    await room.message("fresh", JSON.stringify({ t: "input", stick: null, attack: false }));
    step(Math.ceil((STOMP_WINDUP_MS + 1000) / STEP_MS));

    boss.x = 0;
    boss.z = 1;
    boss.hp = 1;
    field.fighters.fresh.x = 0;
    field.fighters.fresh.z = 0;
    field.fighters.fresh.heading = 0;
    field.fighters.fresh.hp = 140;
    field.fighters.fresh.dead = false;
    field.fighters.fresh.push = null;

    await room.message("old", JSON.stringify({ t: "lock", monster: 201 }));
    await room.message("old", JSON.stringify({ t: "input", stick: null, attack: true }));
    await room.message("fresh", JSON.stringify({ t: "input", stick: null, attack: true }));
    step(20);

    const statesOf = (conn: string) =>
      sent.filter((s): s is { conn: string; message: Extract<ServerMessage, { t: "state" }> } => s.conn === conn && s.message.t === "state").map((s) => s.message);

    const freshStates = statesOf("fresh");
    expect(freshStates.some((s) => s.monsters.some((m) => m.kind === GIANT_SNAIL_KIND))).toBe(true);
    expect(freshStates.some((s) => s.events.some((e) => e.kind === "boss" && e.monsterKind === GIANT_SNAIL_KIND))).toBe(true);
    expect(freshStates.some((s) => s.events.some((e) => e.kind === "hit" && e.monster === bossId))).toBe(true);
    expect(freshStates.some((s) => s.events.some((e) => e.kind === "stomp" && e.monster === bossId))).toBe(true);
    expect(freshStates.some((s) => s.events.some((e) => e.kind === "kill" && e.monsterKind === GIANT_SNAIL_KIND))).toBe(true);
    expect(freshStates.some((s) => s.fighters.some((f) => f.id === "fresh" && f.lockedOn === bossId))).toBe(true);

    for (const oldConn of ["missing", "old"]) {
      const states = statesOf(oldConn);
      expect(states.length).toBeGreaterThan(0);
      expect(states.some((s) => s.monsters.some((m) => m.kind === "red-snail"))).toBe(true);
      expect(states.some((s) => s.events.some((e) => e.kind === "hit" && e.monster === 201))).toBe(true);
      expect(states.some((s) => s.events.some((e) => e.kind === "kill" && e.monsterKind === "red-snail"))).toBe(true);
      for (const s of states) {
        expect(s.monsters.some((m) => m.kind === GIANT_SNAIL_KIND || m.id === bossId)).toBe(false);
        expect(s.fighters.some((f) => f.lockedOn === bossId)).toBe(false);
        for (const e of s.events) {
          if (e.kind === "boss" || e.kind === "kill") expect(e.monsterKind).not.toBe(GIANT_SNAIL_KIND);
          if (e.kind === "hit" || e.kind === "stomp") expect(e.monster).not.toBe(bossId);
          if (e.kind === "cast") expect(e.target).not.toBe(bossId);
        }
      }
    }

    room.open("fresh-rejoin");
    await room.message("fresh-rejoin", JSON.stringify({ t: "hello", layout: HOLLOW_ROUND, token: "ok:fresh" }));
    field.bossAt = clock + STEP_MS;
    step(2);
    const rejoinStates = statesOf("fresh-rejoin");
    expect(rejoinStates.length).toBeGreaterThan(0);
    for (const s of rejoinStates) {
      expect(s.monsters.some((m) => m.kind === GIANT_SNAIL_KIND)).toBe(false);
      expect(s.events.some((e) => e.kind === "boss" && e.monsterKind === GIANT_SNAIL_KIND)).toBe(false);
    }
  });

  test("the boss never touches, stomps or chases a fighter on an old phone, and that fighter's swings don't hurt it", async () => {
    let clock = 1_000_000;
    const timers = new Map<number, () => void>();
    let nextTimer = 1;
    const look = randomLook(() => 0.4);
    const room = new PlainsRoom<string>("plains3", {
      now: () => clock,
      every: (_ms, run) => {
        const id = nextTimer++;
        timers.set(id, run);
        return id;
      },
      stop: (timer) => timers.delete(timer as number),
      send: () => undefined,
      close: () => undefined,
      verify: async (token) => token.slice(3),
      join: async (userId) => ({ name: userId, look, level: 10, exp: 0, batch: 0, spoils: {}, equipped: BARE }),
      save: async (_userId, _map, claim) => ({ level: 10, exp: claim.exp, batch: claim.batch, lost: 0, spoils: {} }),
      seed: () => 17,
    });
    const step = (n: number) => {
      for (let i = 0; i < n; i++) {
        clock += STEP_MS;
        if (clock % 1000 === 0) for (const id of ["old", "fresh"]) void room.message(id, JSON.stringify({ t: "ping", at: clock }));
        for (const run of [...timers.values()]) run();
      }
    };
    room.open("old");
    await room.message("old", JSON.stringify({ t: "hello", layout: HOLLOW_ROUND, token: "ok:old", appVersion: "2.15.6" }));
    room.open("fresh");
    await room.message("fresh", JSON.stringify({ t: "hello", layout: HOLLOW_ROUND, token: "ok:fresh", appVersion: "2.16.0" }));
    const field = room.current;
    if (!field) throw new Error("expected field");
    field.monsters = [];
    field.respawns = Array.from({ length: 30 }, () => Infinity);
    field.bossAt = clock + STEP_MS;
    step(2);
    const boss = field.monsters.find((m) => m.kind === GIANT_SNAIL_KIND);
    if (!boss) throw new Error("expected boss to spawn");
    field.monsters = [boss];
    // Neither phone said it knows the newer bosses in its hello, so neither sees them; only the old one misses the snail.
    expect(field.fighters.old.unseen?.filter((kind) => !isMiniKind(kind) && !SET_KINDS.includes(kind))).toEqual([GIANT_SNAIL_KIND, ...SAID_BOSSES, "glow-worm"]);
    expect(field.fighters.fresh.unseen?.filter((kind) => !isMiniKind(kind) && !SET_KINDS.includes(kind))).toEqual([...SAID_BOSSES, "glow-worm"]);
    Object.assign(boss, { bornAt: clock - 5000, x: 0, z: 1, hp: 840, chasing: "fresh", nextStompAt: clock + STEP_MS, restUntil: Infinity });
    Object.assign(field.fighters.fresh, { x: 0, z: 0, heading: 0, hp: 140 });
    Object.assign(field.fighters.old, { x: 0, z: 1.3, heading: Math.PI, hp: 140 });
    await room.message("old", JSON.stringify({ t: "lock", monster: boss.id }));
    await room.message("old", JSON.stringify({ t: "input", stick: null, attack: true }));
    step(Math.ceil((STOMP_WINDUP_MS + 600) / STEP_MS));
    expect(field.fighters.fresh.hp).toBeLessThan(140);
    expect(field.fighters.old.hp).toBe(140);
    expect(field.fighters.old.lockedOn).toBeNull();
    expect(boss.damage.old).toBeUndefined();
    expect(boss.hp).toBe(840);
    expect(boss.chasing).not.toBe("old");
  });

  test("someone who dies in the tick the boss falls gets no boss credit, and their saves match the sim (Daniel, 9 Dec)", async () => {
    let clock = 1_000_000;
    const timers = new Map<number, () => void>();
    let nextTimer = 1;
    const saves: { userId: string; claim: Claim }[] = [];
    const look = randomLook(() => 0.4);
    const start = expToNext(10) - 1;
    const room = new PlainsRoom<string>("plains3", {
      now: () => clock,
      every: (_ms, run) => {
        const id = nextTimer++;
        timers.set(id, run);
        return id;
      },
      stop: (timer) => timers.delete(timer as number),
      send: () => undefined,
      close: () => undefined,
      verify: async (token) => token.slice(3),
      join: async (userId) => ({ name: userId, look, level: 10, exp: userId === "a" ? start : 0, batch: 0, spoils: {}, equipped: BARE }),
      save: async (userId, _map, claim) => {
        saves.push({ userId, claim });
        return { level: 10, exp: 0, batch: claim.batch, lost: 0, spoils: {} };
      },
      seed: () => 11,
    });
    for (const id of ["a", "b"]) {
      room.open(id);
      await room.message(id, JSON.stringify({ t: "hello", layout: HOLLOW_ROUND, token: `ok:${id}`, appVersion: "2.16.0" }));
    }
    const field = room.current;
    if (!field) throw new Error("expected field");
    field.bossAt = null;
    field.respawns = Array.from({ length: 30 }, () => Infinity);
    Object.assign(field.fighters.a, { x: -6, z: -6, hp: 1 });
    Object.assign(field.fighters.b, { x: 0, z: 0, heading: 0 });
    const monster = { heading: 0, moving: false, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, hitAt: 0, stunUntil: 0, push: null, bornAt: clock - 5000 };
    field.monsters = [
      { ...monster, id: 400, kind: "red-snail", x: -6, z: -6, hp: 500, damage: {} },
      { ...monster, id: 500, kind: GIANT_SNAIL_KIND, x: 0, z: 1, hp: 1, damage: { a: 800, b: 35 }, chasing: "b" },
    ];
    await room.message("b", JSON.stringify({ t: "input", stick: null, attack: true }));
    clock += 30 * STEP_MS;
    for (const run of [...timers.values()]) run();
    await room.settled;
    const sim = field.fighters.a;
    expect(sim.dead).toBe(true);
    const claims = saves.filter((s) => s.userId === "a").map((s) => s.claim);
    // Dead when the boss fell, so no boss credit (Daniel, 9 Dec: "only alive, not dead"): only the death is saved.
    expect(claims.map((c) => [c.died, c.killsBy?.[GIANT_SNAIL_KIND] ?? 0])).toEqual([[true, 0]]);
    let saved = { level: 10, exp: start, credit: 100, creditAt: 0, batch: 0 };
    for (const claim of claims) {
      const after = acceptClaim("plains3", saved, claim, clock);
      saved = { ...saved, level: after.level, exp: after.exp, batch: claim.batch };
    }
    expect({ level: saved.level, exp: saved.exp }).toEqual({ level: sim.level, exp: sim.exp });
    expect(saved.level).toBe(10);
  });

  test("an old connection sees a cast aimed at the boss as a cast with no target", () => {
    const cast = { kind: "cast" as const, fighter: "a", skill: "pierce" as const, at: 1, x: 0, z: 0, heading: 0, target: 9 };
    const other = { ...cast, target: 4 };
    const state: Extract<ServerMessage, { t: "state" }> = { t: "state", now: 1, fighters: [], monsters: [], events: [cast, other, { ...cast, target: null }] };
    const kinds = new Map<number, MonsterKind>([[9, GIANT_SNAIL_KIND], [4, "red-snail"]]);
    expect(filterStateFor("2.15.6", state, kinds).events).toEqual([{ ...cast, target: null }, other, { ...cast, target: null }]);
    expect(filterStateFor("2.16.0", state, kinds).events).toEqual(state.events);
  });

  test("boss credits only damagers alive in the map, not the dead or players who already left (Daniel, 9 Dec)", async () => {
    let clock = 1_000_000;
    const timers = new Map<number, () => void>();
    let nextTimer = 1;
    const sent: { conn: string; message: ServerMessage }[] = [];
    const saves: { userId: string; claim: Claim }[] = [];
    const look = randomLook(() => 0.4);
    const room = new PlainsRoom<string>("plains3", {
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
      join: async (userId) => ({ name: userId, look, level: 10, exp: userId === "deadInMap" ? expToNext(10) - 1 : 0, batch: 0, spoils: {}, equipped: BARE }),
      save: async (userId, _map, claim) => {
        saves.push({ userId, claim });
        return { level: 10, exp: claim.exp, batch: claim.batch, lost: 0, spoils: {} };
      },
      seed: () => 23,
    });

    for (const id of ["alive", "deadInMap", "leftMap"]) {
      room.open(id);
      await room.message(id, JSON.stringify({ t: "hello", layout: HOLLOW_ROUND, token: `ok:${id}`, appVersion: "2.16.0" }));
    }
    const field = room.current;
    if (!field) throw new Error("expected field");
    field.bossAt = null;
    field.fighters.alive.x = 0;
    field.fighters.alive.z = 0;
    field.fighters.alive.heading = 0;
    field.fighters.deadInMap.x = 3;
    field.fighters.deadInMap.z = 3;
    field.fighters.deadInMap.dead = true;
    field.fighters.deadInMap.hp = 0;
    field.monsters = [
      {
        id: 600,
        kind: GIANT_SNAIL_KIND,
        x: 0,
        z: 1,
        heading: 0,
        moving: false,
        hp: 5,
        chasing: "alive",
        farSince: null,
        wanderTo: null,
        restUntil: Infinity,
        damage: { deadInMap: 500, alive: 200, leftMap: 135 },
        hitAt: 0,
        stunUntil: 0,
        push: null,
        bornAt: clock - 5000,
      },
    ];
    field.respawns = [];

    await room.message("leftMap", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    saves.length = 0;

    await room.message("alive", JSON.stringify({ t: "input", stick: null, attack: true }));
    for (let i = 0; i < 20; i++) {
      clock += STEP_MS;
      for (const run of [...timers.values()]) run();
    }
    await room.settled;

    const killEvents = sent
      .filter((s) => s.conn === "alive" && s.message.t === "state")
      .flatMap((s) => (s.message.t === "state" ? s.message.events : []))
      .filter((e): e is Extract<FieldEvent, { kind: "kill" }> => e.kind === "kill" && e.monsterKind === GIANT_SNAIL_KIND);
    expect(killEvents).toHaveLength(1);
    // Only whoever is alive in the map when it falls (Daniel, 9 Dec: "only alive, not dead"), however much the dead did.
    expect(Object.keys(killEvents[0].exp)).toEqual(["alive"]);
    expect(killEvents[0].exp.alive).toBe(MONSTERS[GIANT_SNAIL_KIND].exp);
    expect(killEvents[0].exp.leftMap).toBeUndefined();

    expect(field.fighters.deadInMap.dead).toBe(true);
    expect(field.fighters.deadInMap.hp).toBe(0);

    const aliveSave = saves.find((s) => s.userId === "alive" && (s.claim.killsBy?.[GIANT_SNAIL_KIND] ?? 0) > 0);
    const deadSave = saves.find((s) => s.userId === "deadInMap" && (s.claim.killsBy?.[GIANT_SNAIL_KIND] ?? 0) > 0);
    const leftSave = saves.find((s) => s.userId === "leftMap" && (s.claim.killsBy?.[GIANT_SNAIL_KIND] ?? 0) > 0);
    expect(aliveSave?.claim.killsBy?.[GIANT_SNAIL_KIND]).toBe(1);
    expect(aliveSave?.claim.killedAt?.[GIANT_SNAIL_KIND]).toHaveLength(1);
    expect(aliveSave?.claim.exp).toBe(killEvents[0].exp.alive);
    expect(deadSave).toBeUndefined();
    expect(leftSave).toBeUndefined();

    const regularField = newField("plains3", 10_000, 3);
    const livingHero = newFighter("alive", { level: 10, exp: 0 }, { x: 0, z: 0 }, 10_000);
    const deadHero = newFighter("dead", { level: 10, exp: 0 }, { x: 3, z: 3 }, 10_000);
    deadHero.dead = true;
    deadHero.hp = 0;
    addFighter(regularField, livingHero);
    addFighter(regularField, deadHero);
    regularField.bossAt = null;
    regularField.monsters = [
      {
        id: 601,
        kind: "red-snail",
        x: 0,
        z: 1,
        heading: 0,
        moving: false,
        hp: 1,
        chasing: null,
        farSince: null,
        wanderTo: null,
        restUntil: Infinity,
        damage: { dead: 60, alive: 9 },
        hitAt: 0,
        stunUntil: 0,
        push: null,
        bornAt: 5000,
      },
    ];
    regularField.respawns = [];
    steer(regularField, "alive", { attack: true });
    const regularKills = ofKind(advance(regularField, 11_000), "kill");
    expect(regularKills).toHaveLength(1);
    expect(regularKills[0].exp).toEqual({ alive: MONSTERS["red-snail"].exp });
  });

  test("killsByOf counts boss kinds first when capping against per-minute kill credit", () => {
    const saved = { level: 10, exp: 0, credit: 30, creditAt: 1_000_000, batch: 0 };
    const overCap = acceptClaim(
      "plains3",
      saved,
      { batch: 1, exp: 300, kills: 31, killsBy: { stump: 20, "leaf-pile": 10, [GIANT_SNAIL_KIND]: 1 }, spoils: {}, died: false },
      1_000_000,
    );
    expect(overCap.kills).toBe(30);
    expect(overCap.killsBy).toEqual({ [GIANT_SNAIL_KIND]: 1, stump: 20, "leaf-pile": 9 });

    const tightCap = acceptClaim(
      "plains3",
      { ...saved, credit: 1 },
      { batch: 2, exp: 50, kills: 5, killsBy: { stump: 4, [GIANT_SNAIL_KIND]: 1 }, spoils: {}, died: false },
      1_000_000,
    );
    expect(tightCap.kills).toBe(1);
    expect(tightCap.killsBy).toEqual({ [GIANT_SNAIL_KIND]: 1 });

    const zeroCap = acceptClaim(
      "plains3",
      { ...saved, credit: 0 },
      { batch: 3, exp: 15, kills: 1, killsBy: { [GIANT_SNAIL_KIND]: 1 }, spoils: {}, died: false },
      1_000_000,
    );
    expect(zeroCap.kills).toBe(0);
    expect(zeroCap.gained).toBe(0);
    expect(zeroCap.killsBy).toEqual({ [GIANT_SNAIL_KIND]: 1 });

    const zeroCapOrdinary = acceptClaim(
      "plains3",
      { ...saved, credit: 0.5 },
      { batch: 3, exp: 30, kills: 3, killsBy: { stump: 2, [GIANT_SNAIL_KIND]: 1 }, spoils: { "red-snail-shell": 1 }, died: false },
      1_000_000,
    );
    expect(zeroCapOrdinary).toMatchObject({ kills: 0, gained: 0, spoils: {}, killsBy: { [GIANT_SNAIL_KIND]: 1 } });

    const bossClaimedWithoutKills = acceptClaim(
      "plains3",
      { ...saved, credit: 0 },
      { batch: 3, exp: 0, kills: 0, killsBy: { [GIANT_SNAIL_KIND]: 2 }, spoils: {}, died: false },
      1_000_000,
    );
    expect(bossClaimedWithoutKills.killsBy).toEqual({});

    const wrongMap = acceptClaim(
      "plains1",
      { ...saved, credit: 2 },
      { batch: 4, exp: 4, kills: 3, killsBy: { [GIANT_SNAIL_KIND]: 1, "green-snail": 2 }, spoils: {}, died: false },
      1_000_000,
    );
    expect(wrongMap.killsBy).toEqual({ "green-snail": 2 });
  });
});

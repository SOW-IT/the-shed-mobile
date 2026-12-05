import { describe, expect, test } from "vitest";
import {
  acceptClaim,
  addFighter,
  advance,
  BOSS_RESPAWN_MAX_MS,
  BOSS_RESPAWN_MIN_MS,
  bossDropFor,
  GIANT_SNAIL_BANNER,
  GIANT_SNAIL_DROPS,
  GIANT_SNAIL_KIND,
  MONSTERS,
  newField,
  newFighter,
  PLAINS,
  SPAWN_MS,
  steer,
  STEP_MS,
  STOMP_COOLDOWN_MS,
  STOMP_RADIUS,
  STOMP_WINDUP_MS,
  type Claim,
  type FieldEvent,
} from "./plains";
import { BARE } from "./plainsGear";
import { PlainsRoom, type ServerMessage } from "./plainsRoom";
import { randomLook } from "./world";

const ofKind = <K extends FieldEvent["kind"]>(events: readonly FieldEvent[], kind: K) =>
  events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

describe("Giant Snail in The Plains 3", () => {
  test("stats match Lv. 10 mini boss at 12x red snail HP and only plains3 has a boss", () => {
    expect(MONSTERS[GIANT_SNAIL_KIND].level).toBe(10);
    expect(MONSTERS[GIANT_SNAIL_KIND].hp).toBe(MONSTERS["red-snail"].hp * 12);
    expect(PLAINS.plains3.boss?.kind).toBe(GIANT_SNAIL_KIND);
    expect(PLAINS.plains1.boss).toBeUndefined();
    expect(PLAINS.plains2.boss).toBeUndefined();
    expect(PLAINS.forest1.boss).toBeUndefined();
  });

  test("first spawn happens between 3 and 5 minutes after room opens, away from portals, at most one alive, with banner", () => {
    const start = 100_000;
    for (const seed of [1, 7, 42, 99]) {
      const field = newField("plains3", start, seed);
      expect(field.bossAt).toBeDefined();
      const wait = (field.bossAt ?? 0) - start;
      expect(wait).toBeGreaterThanOrEqual(BOSS_RESPAWN_MIN_MS);
      expect(wait).toBeLessThanOrEqual(BOSS_RESPAWN_MAX_MS);
    }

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

  test("respawns 3 to 5 minutes after dying", () => {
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
    addFighter(field, close);
    addFighter(field, far);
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

    const duringCooldown = advance(field, field.now + STOMP_COOLDOWN_MS - STEP_MS);
    expect(boss.stompAt).toBeNull();
    expect(ofKind(duringCooldown, "stomp")).toHaveLength(0);
  });

  test("drop table is deterministic via hashShare at about 1 in 50 for steel-helmet or steel-plate", () => {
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
    expect(totalDrops / samples).toBeGreaterThan(0.012);
    expect(totalDrops / samples).toBeLessThan(0.028);
    expect(helmets).toBeGreaterThan(0);
    expect(plates).toBeGreaterThan(0);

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
      await room.message(id, JSON.stringify({ t: "hello", token: `ok:${id}` }));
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
});

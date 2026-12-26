import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { MAX_LEVEL, acceptClaim, advance, MINI_FIRST_MS, MONSTER_SET, SET_KINDS, setParty, hpKnownBefore, MONSTERS_BEFORE, moveLasts, moveSpecFor, topHp, TOP_HP_MIN_APP_VERSION, type MonsterKind, arrivalSpot, layoutRound, levelToEnter, AWAY_MS, CHECKPOINT_MS, CHAT_MIN_APP_VERSION, supports, BOSS_FIRST_MAX_MS, BOSS_FIRST_MIN_MS, HIT_AT_MS, maxHp, TELEPORT_CALM_MS, MONSTERS, PLAINS, PORTAL_STAND_MS, portalAt, PRESS_KEEP_MS, SIGNPOST_REACH, STEP_MS, SWING_MS, TOUCH_TRUST_MS, type Claim, type FieldEvent, type Monster, type PlainsMap, type QuestId } from "./plains";
import { CLASS_MIN_APP_VERSION, JOB_BASICS, rallyOf, starfallMarks } from "./plainsJobs";
import { DRINK_GAP_MS } from "./plainsPotions";
import { randomLook } from "./world";
import { mergeDelta, NO_KEYS, PROFILE_KEYS, type KnownFields } from "./plainsDelta";
import { BROADCAST_EVERY, filterStateFor, isWhole, type WholeServerMessage, KEEP_LOST_MS, STALE_PRESS_MS, MAX_COPY, parseRoomPath, PlainsRoom, ROOM_CAP, seenMonster, roomPath, SAVE_TRIES, SILENT_MS, SKILLS_GAP_MS, withoutUltimates, type Claimed, type Joined, type ServerMessage, type SeenMonster } from "./plainsRoom";

const shut = vi.hoisted(() => new Set<string>());
vi.mock("./closedPlaces", async (original) => {
  const real = await original<typeof import("./closedPlaces")>();
  return { ...real, isClosed: (place: string) => shut.has(place) || real.isClosed(place) };
});
afterEach(() => shut.clear());

type Conn = string;

const LOOK = randomLook(() => 0.5);

type Gates = { join?: Promise<void>; save?: Promise<void> };

const opened = () => {
  let open = () => undefined as void;
  const gate = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { gate, open };
};

const setup = (options: { admitted?: (userId: string) => Joined | null; joined?: (userId: string) => Joined | null; saved?: boolean | "throw" | "rejected"; savedQuests?: (claim: Claim) => Joined["quests"]; claimed?: (userId: string, map: PlainsMap, quest: QuestId) => Claimed | null; stuckFor?: string; down?: { now: boolean }; gates?: Gates; savedLevel?: number; map?: PlainsMap; opensClosed?: boolean } = {}) => {
  let clock = 1_000_000;
  const timers = new Map<number, () => void>();
  let nextTimer = 1;
  const sent: { conn: Conn; message: ServerMessage }[] = [];
  const closed: { conn: Conn; reason: string }[] = [];
  const saves: { userId: string; claim: Claim }[] = [];
  const claims: { userId: string; map: PlainsMap; quest: QuestId }[] = [];
  const room = new PlainsRoom<Conn>(options.map ?? "plains1", {
    now: () => clock,
    every: (ms, run) => {
      expect(ms).toBe(STEP_MS);
      const id = nextTimer++;
      timers.set(id, run);
      return id;
    },
    stop: (timer) => timers.delete(timer as number),
    send: (conn, message) => sent.push({ conn, message }),
    close: (conn, reason) => closed.push({ conn, reason }),
    verify: async (token) => {
      if (token === "down") throw new Error("JWKS unavailable");
      return token.startsWith("ok:") ? token.slice(3) : null;
    },
    join: async (userId) => {
      await options.gates?.join;
      return options.joined ? options.joined(userId) : { name: `Sweep ${userId}`, look: LOOK, level: 1, exp: 0, batch: 3, spoils: { "green-snail-shell": 2 } };
    },
    ...(options.admitted
      ? {
          admit: async (userId: string) => {
            await options.gates?.join;
            return options.admitted ? options.admitted(userId) : null;
          },
        }
      : {}),
    save: async (userId, _map, claim) => {
      saves.push({ userId, claim });
      await options.gates?.save;
      if (userId === options.stuckFor) await new Promise(() => undefined);
      if (options.saved === "throw" || options.down?.now) throw new Error("Convex is down");
      if (options.saved === "rejected") return "rejected";
      const quests = options.savedQuests?.(claim);
      return options.saved === false ? null : { level: options.savedLevel ?? 1, exp: options.savedLevel ? 0 : claim.exp, batch: claim.batch, lost: 0, spoils: { "green-snail-shell": 2 + (claim.spoils["green-snail-shell"] ?? 0) }, ...(quests ? { quests } : {}) };
    },
    ...(options.claimed
      ? {
          claim: async (userId, map, quest) => {
            claims.push({ userId, map, quest });
            return options.claimed ? options.claimed(userId, map, quest) : null;
          },
        }
      : {}),
    seed: () => 7,
    ...(options.opensClosed ? { opensClosed: true } : {}),
  });
  const talking = new Set<Conn>();
  const quiet = new Set<Conn>();
  // Phones join as the current app, with this map's drawing, unless a test names an older one.
  const join = async (conn: Conn, userId = conn, appVersion: string = CLASS_MIN_APP_VERSION) => {
    room.open(conn);
    talking.add(conn);
    await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${userId}`, appVersion, layout: layoutRound(options.map ?? "plains1") }));
  };
  // Phones ping every second; these keep everyone joined talking unless a test hushes them.
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      clock += STEP_MS;
      if (clock % 1000 === 0) for (const conn of talking) if (!quiet.has(conn)) void room.message(conn, JSON.stringify({ t: "still here" }));
      for (const run of [...timers.values()]) run();
    }
  };
  const field = () => {
    const current = room.current;
    if (!current) throw new Error("the room has no field");
    return current;
  };
  return { room, sent, closed, saves, claims, timers, join, step, field, quiet, to: (conn: Conn) => sent.filter((s) => s.conn === conn).map((s) => s.message).filter(isWhole) };
};

const join2 = async (room: PlainsRoom<Conn>, conn: Conn) => {
  room.open(conn);
  await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}` }));
};

describe("the map room", () => {
  test("a phone older than 2.16.0 sees a class weapon as the starter sword, and a 2.16.0 phone sees the weapon", async () => {
    const { room, join, step, to } = setup({
      joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, ...(id === "archer" ? { job: "archer" as const, equipped: { sword: "apprentice-bow" as const, helmet: "iron-helmet" as const, body: null } } : {}) }),
    });
    await join("archer", "archer", "2.16.0");
    await join("old", "old", "2.15.6");
    await join2(room, "missing");
    await join("fresh", "fresh", "2.16.0");
    step(BROADCAST_EVERY);
    const gearSeenBy = (conn: Conn) => to(conn).flatMap((m) => (m.t === "state" ? m.fighters : [])).find((f) => f.id === "archer" && f.gear !== undefined)?.gear;
    expect(gearSeenBy("old")).toEqual({ sword: "starter-sword", helmet: "iron-helmet", body: null });
    expect(gearSeenBy("missing")).toEqual({ sword: "starter-sword", helmet: "iron-helmet", body: null });
    expect(gearSeenBy("fresh")).toEqual({ sword: "apprentice-bow", helmet: "iron-helmet", body: null });
  });

  test("a bad token or a missing profile is turned away", async () => {
    const { room, sent, closed, join, timers } = setup({ joined: (id) => (id === "ghost" ? null : { name: "A", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {} }) });
    room.open("a");
    await room.message("a", JSON.stringify({ t: "hello", token: "forged" }));
    await join("b", "ghost");
    expect(sent.map((s) => s.message.t)).toEqual(["denied", "denied"]);
    expect(closed.map((c) => c.reason)).toEqual(["denied", "denied"]);
    expect(room.ticking).toBe(false);
    expect(timers.size).toBe(0);
  });

  describe("a map whose shape has changed", () => {
    const { layout } = PLAINS.plains1;
    beforeEach(() => void (PLAINS.plains1.layout = { ...layout, round: 2 }));
    afterEach(() => void (PLAINS.plains1.layout = layout));

    const hello = async (made: ReturnType<typeof setup>, conn: Conn, said: object) => {
      made.room.open(conn);
      await made.room.message(conn, JSON.stringify({ t: "hello", token: "ok:dan", appVersion: CLASS_MIN_APP_VERSION, ...said }));
    };

    test.each([
      ["an app behind it is told to update", { layout: 1 }, "outdated"],
      ["an app from before maps had layouts gets the refusal it knows", {}, "denied"],
      ["a round that isn't a number is an app behind it", { layout: "2" }, "outdated"],
    ])("%s", async (_, said, answer) => {
      const made = setup();
      await hello(made, "old", said);
      expect(made.sent).toEqual([{ conn: "old", message: { t: answer } }]);
      expect(made.closed).toEqual([{ conn: "old", reason: answer }]);
      expect(made.saves).toEqual([]);
      expect(made.room.current).toBeNull();
    });

    test.each(["plains2", "plains3"] as const)("%s, redrawn, turns away every app with the old drawing, while The Plains 1 still takes them", async (map) => {
      PLAINS.plains1.layout = layout;
      for (const [said, answer] of [[{}, "denied"], [{ layout: 0 }, "outdated"]] as const) {
        const changed = setup({ map });
        await hello(changed, "old", said);
        expect(changed.closed).toEqual([{ conn: "old", reason: answer }]);
        const same = setup();
        await hello(same, "old", said);
        expect(same.closed).toEqual([]);
      }
    });

    const MORE_MOVES_ROUNDS: Partial<Record<PlainsMap, number>> = { plains3: 1, forest3: 1, beach2: 1, highlands1: 1, highlands2: 1, highlands3: 1, ruins1: 1, ruins2: 1, ruins3: 1, mountains1: 1, mountains2: 1, mountains3: 1, desert3: 1, caverns1: 3, caverns2: 2, caverns4: 1, metro1: 1, metro2: 1, metro4: 2, terraces1: 3, terraces2: 2, terraces3: 2, terraces4: 3 };

    test.each(Object.entries(MORE_MOVES_ROUNDS) as [PlainsMap, number][])("%s, whose monsters have moves an older app can't draw, tells an app with round %i to update, and takes one of today's", async (map, before) => {
      const made = setup({ map });
      await hello(made, "old", { layout: before });
      expect(made.sent).toEqual([{ conn: "old", message: { t: "outdated" } }]);
      expect(made.closed).toEqual([{ conn: "old", reason: "outdated" }]);
      expect(made.saves).toEqual([]);
      expect(made.room.current).toBeNull();
      await hello(made, "today", { layout: layoutRound(map) });
      expect(made.to("today")[0]).toMatchObject({ t: "welcome", you: "dan" });
      expect(made.closed).toHaveLength(1);
    });

    test("those are every map where a monster or boss got a new move", () => {
      const moved: readonly MonsterKind[] = ["lobster", "boar", "skeleton", "mummy", "wolf", "glow-worm", "tunnel-rat", "fuse-sprite", "giant-snail", "giant-monkey", "giant-bull", "great-yeti", "sand-wyrm", "crystal-spider", "stray-kite", "lantern-keeper", "drum-panda", "tile-gecko", "petal-mantis", "suitcase-mimic"];
      const maps = (Object.keys(PLAINS) as PlainsMap[]).filter((map) => PLAINS[map].monsters.some((kind) => moved.includes(kind)) || moved.some((kind) => kind === PLAINS[map].boss?.kind));
      expect(Object.keys(MORE_MOVES_ROUNDS).sort()).toEqual(maps.sort());
    });

    test("an app ahead of the room is closed without an answer, so it tries again", async () => {
      const made = setup();
      await hello(made, "new", { layout: 3 });
      expect(made.sent).toEqual([]);
      expect(made.closed).toEqual([{ conn: "new", reason: "unavailable" }]);
    });

    test("an app with the room's own layout plays, and the same person's older app turned away beside it changes nothing", async () => {
      const made = setup();
      await hello(made, "phone", { layout: 2 });
      expect(made.to("phone")[0]).toMatchObject({ t: "welcome", you: "dan" });
      await hello(made, "tablet", { layout: 0 });
      expect(made.closed).toEqual([{ conn: "tablet", reason: "outdated" }]);
      made.step(BROADCAST_EVERY);
      expect(Object.keys(made.field().fighters)).toEqual(["dan"]);
      expect(made.saves).toEqual([]);
    });
  });

  test("joining starts the tick and the room sends everyone's state", async () => {
    const { room, join, step, to } = setup();
    await join("a");
    expect(to("a")[0]).toEqual({ t: "welcome", you: "a", now: 1_000_000, bag: 2, potions: {}, skills: [], slots: [null, null, null, null] });
    expect(room.ticking).toBe(true);
    step(BROADCAST_EVERY);
    const state = to("a").find((m) => m.t === "state");
    expect(state?.t === "state" && state.fighters.map((f) => [f.id, f.name])).toEqual([["a", "Sweep a"]]);
    expect(state?.t === "state" && state.monsters.length).toBeGreaterThan(0);
  });

  test("the welcome's bag counts spoils and owned gear, but not the Starter sword everyone has", async () => {
    const { join, to } = setup({ joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 1, exp: 0, batch: 0, spoils: { "green-snail-shell": 2 }, gear: { "starter-sword": 1, "bronze-helmet": 2 } }) });
    await join("a");
    expect(to("a")[0]).toMatchObject({ t: "welcome", bag: 4 });
  });

  test("an empty room stops ticking and forgets its field, so the Durable Object can sleep", async () => {
    const { room, join, step, timers, sent } = setup();
    await join("a");
    await join("b");
    step(4);
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    expect(room.ticking).toBe(true);
    await room.message("b", JSON.stringify({ t: "leave", fled: false }));
    expect(room.ticking).toBe(false);
    expect(timers.size).toBe(0);
    expect(room.current).toBeNull();
    const before = sent.length;
    room.tick();
    expect(sent.length).toBe(before);
  });

  test("in The Plains 3, an emptied room forgets its Giant Snail timer: the next arrival waits 1 to 2 minutes again", async () => {
    const { room, join, step, field } = setup({ map: "plains3" });
    await join("a");
    const first = field();
    expect((first.bossAt ?? 0) - first.now).toBeGreaterThanOrEqual(BOSS_FIRST_MIN_MS);
    step(90_000 / STEP_MS);
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(room.current).toBeNull();
    await join("b");
    const next = field();
    expect(next).not.toBe(first);
    expect((next.bossAt ?? 0) - next.now).toBeGreaterThanOrEqual(BOSS_FIRST_MIN_MS);
    expect((next.bossAt ?? 0) - next.now).toBeLessThanOrEqual(BOSS_FIRST_MAX_MS);
  });

  test("the stick moves you, and messages from anyone not joined are ignored", async () => {
    const { room, join, step, field } = setup();
    await room.message("x", JSON.stringify({ t: "input", stick: { x: 1, z: 0 }, attack: false }));
    await room.message("x", "not json");
    await room.message("x", JSON.stringify({ nope: 1 }));
    await join("a");
    const start = field().fighters.a.x;
    await room.message("a", JSON.stringify({ t: "input", stick: { x: 5, z: 0 }, attack: false }));
    step(10);
    expect(field().fighters.a.x).toBeGreaterThan(start);
    expect(field().fighters.a.input.stick).toEqual({ x: 1, z: 0 });
    await room.message("a", JSON.stringify({ t: "input", stick: { x: "far" }, attack: "yes" }));
    expect(field().fighters.a.input).toEqual({ stick: null, walkTo: null, attack: false });
    await room.message("a", JSON.stringify({ t: "walk", to: { x: 3, z: 2 } }));
    expect(field().fighters.a.input.walkTo).toEqual({ x: 3, z: 2 });
    await room.message("a", JSON.stringify({ t: "walk", to: null }));
    expect(field().fighters.a.input.walkTo).toEqual({ x: 3, z: 2 });
    await room.message("a", JSON.stringify({ t: "auto", on: false }));
    expect(field().fighters.a.autoLock).toBe(false);
    const snail = field().monsters[0].id;
    await room.message("a", JSON.stringify({ t: "lock", monster: snail }));
    expect(field().fighters.a.lockedOn).toBe(snail);
    await room.message("a", JSON.stringify({ t: "lock", monster: "x" }));
    expect(field().fighters.a.lockedOn).toBeNull();
  });

  test("a phone's lead comes with its attack, skill and ping messages, and anything else is ignored", async () => {
    const { room, join, field } = setup();
    await join("a");
    expect(field().fighters.a.lead).toBe(0);
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true, lead: 120 }));
    expect(field().fighters.a.lead).toBe(120);
    await room.message("a", JSON.stringify({ t: "ping", at: 1, lead: 90 }));
    expect(field().fighters.a.lead).toBe(90);
    await room.message("a", JSON.stringify({ t: "skill", skill: "heavy", phase: "cast", lead: 140 }));
    expect(field().fighters.a.lead).toBe(140);
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true, lead: "soon" }));
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true }));
    expect(field().fighters.a.lead).toBe(140);
  });

  test("a kill is saved with a new batch number once the minute is up, and the phone hears the result", async () => {
    const { room, join, step, field, saves, to } = setup();
    await join("a");
    const f = field();
    const me = f.fighters.a;
    f.monsters = [{ ...f.monsters[0], x: me.x, z: me.z + 0.9, hp: 1, bornAt: -Infinity, restUntil: Infinity }];
    me.heading = 0;
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true }));
    step(20);
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: false }));
    await room.settled;
    expect(saves).toEqual([]);
    step(60_000 / STEP_MS);
    await room.settled;
    expect(saves.map((s) => [s.userId, s.claim.batch, s.claim.exp, s.claim.kills, s.claim.died, s.claim.fled])).toEqual([["a", 4, MONSTERS["green-snail"].exp, 1, false, false]]);
    expect(to("a").some((m) => m.t === "saved")).toBe(true);
  });

  test("the gear Convex says you wear sets your damage and Defence, and everyone sees it", async () => {
    const worn = { sword: "steel-sword", helmet: "steel-helmet", body: "steel-plate" } as const;
    const { join, step, field, to } = setup({ joined: () => ({ name: "A", look: LOOK, level: 9, exp: 0, batch: 0, spoils: {}, equipped: worn }) });
    await join("a");
    expect(field().fighters.a.gear).toEqual(worn);
    step(BROADCAST_EVERY);
    const state = to("a").find((m) => m.t === "state");
    expect(state?.t === "state" && state.fighters[0].gear).toEqual(worn);
  });

  test("a join without gear, or with gear the room doesn't know, fights with the Starter sword", async () => {
    const { join, field } = setup({ joined: (id) => ({ name: id, look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, ...(id === "b" ? { equipped: JSON.parse('{"sword":"laser","helmet":null,"body":null}') as Joined["equipped"] } : {}) }) });
    await join("a");
    await join("b");
    expect(field().fighters.a.gear).toEqual({ sword: "starter-sword", helmet: null, body: null });
    expect(field().fighters.b.gear).toEqual({ sword: "starter-sword", helmet: null, body: null });
  });

  test("dropped gear goes in the claim at once, and the phone hears it was saved", async () => {
    const { room, join, step, field, saves, to } = setup();
    await join("a");
    const f = field();
    const me = f.fighters.a;
    f.monsters = [{ ...f.monsters[0], x: me.x, z: me.z + 0.9, hp: 1, bornAt: -Infinity, restUntil: Infinity }];
    me.heading = 0;
    let seed = 0;
    let item = "";
    for (let tries = 1; tries < 40_000; tries++) {
      const copy = structuredClone(f);
      copy.seed = tries;
      copy.fighters.a.input.attack = true;
      const drop = advance(copy, copy.now + 400).find((e) => e.kind === "gear");
      if (drop) {
        seed = tries;
        item = drop.item;
        break;
      }
    }
    f.seed = seed;
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true }));
    step(1_000 / STEP_MS);
    await room.settled;
    expect(saves[0].claim.gear).toEqual({ [item]: 1 });
    expect(to("a").find((m) => m.t === "saved")).toMatchObject({ batchGear: { [item]: 1 }, batchSpoils: saves[0].claim.spoils });
  });

  test("the potions Convex says you hold can be drunk, and leaving saves how many", async () => {
    const { room, join, step, field, saves, to } = setup({ joined: () => ({ name: "A", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, potions: { "red-potion": 3, "mystery-potion": 9 } }) });
    await join("a");
    expect(to("a")[0]).toMatchObject({ t: "welcome", potions: { "red-potion": 3 } });
    const me = field().fighters.a;
    field().monsters = [];
    me.hp = 1;
    await room.message("a", JSON.stringify({ t: "drink", potion: "red-potion" }));
    await room.message("a", JSON.stringify({ t: "drink", potion: "laser" }));
    step(1);
    expect(me.hp).toBe(31);
    const state = to("a").find((m) => m.t === "state" && m.events.some((e) => e.kind === "drink"));
    expect(state?.t === "state" && state.events.find((e) => e.kind === "drink")).toEqual({ kind: "drink", fighter: "a", potion: "red-potion", healed: 30, left: 2 });
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(saves.map((s) => s.claim.potions)).toEqual([{ "red-potion": 1 }]);
  });

  test("potions bought while in the field (Daniel Kim's shop) reach the room on a gear refresh, less any drink not saved yet", async () => {
    let held: Record<string, number> = { "red-potion": 2 };
    const { room, join, step, field, to } = setup({ joined: () => ({ name: "A", look: LOOK, level: 30, exp: 0, batch: 0, spoils: {}, potions: held }) });
    await join("a");
    const me = field().fighters.a;
    field().monsters = [];
    field().respawns = Array.from({ length: 30 }, () => Infinity);
    me.hp = 1;
    await room.message("a", JSON.stringify({ t: "drink", potion: "red-potion" }));
    step(1);
    expect(me.potions).toEqual({ "red-potion": 1 });
    held = { "red-potion": 2, elixir: 6 };
    step(SKILLS_GAP_MS / STEP_MS);
    await room.message("a", JSON.stringify({ t: "gear" }));
    expect(me.potions).toEqual({ "red-potion": 1, elixir: 6 });
    expect(to("a").filter((m) => m.t === "skills")).toMatchObject([{ t: "skills", potions: { "red-potion": 1, elixir: 6 } }]);
  });

  test("a gear refresh while Convex is down counts a drink sent in a claim that hasn't saved, not only the batch being built", async () => {
    const { room, join, step, field } = setup({ saved: "throw", joined: () => ({ name: "A", look: LOOK, level: 30, exp: 0, batch: 0, spoils: {}, potions: { "red-potion": 2, elixir: 6 } }) });
    await join("a");
    const me = field().fighters.a;
    field().monsters = [];
    field().respawns = Array.from({ length: 30 }, () => Infinity);
    me.hp = 1;
    await room.message("a", JSON.stringify({ t: "drink", potion: "red-potion" }));
    step(CHECKPOINT_MS / STEP_MS + 1);
    await room.settled;
    me.potions = { "red-potion": 5 };
    await room.message("a", JSON.stringify({ t: "gear" }));
    expect(me.potions).toEqual({ "red-potion": 1, elixir: 6 });
  });

  test("a gear refresh while a save is in flight leaves potions alone, so a drink that save carries isn't handed back", async () => {
    const { room, join, step, field, to } = setup({ stuckFor: "a", joined: () => ({ name: "A", look: LOOK, level: 30, exp: 0, batch: 0, spoils: {}, potions: { "red-potion": 2 } }) });
    await join("a");
    const me = field().fighters.a;
    field().monsters = [];
    field().respawns = Array.from({ length: 30 }, () => Infinity);
    me.hp = 1;
    await room.message("a", JSON.stringify({ t: "drink", potion: "red-potion" }));
    step(CHECKPOINT_MS / STEP_MS + 1);
    expect(me.potions).toEqual({ "red-potion": 1 });
    await room.message("a", JSON.stringify({ t: "gear" }));
    expect(me.potions).toEqual({ "red-potion": 1 });
    const told = to("a").filter((m) => m.t === "skills");
    expect(told).toHaveLength(1);
    expect(told[0]).not.toHaveProperty("potions");
  });

  test("a map teleport is refused for 6 s after a snail hurts you, then saves you and closes (Daniel, 4 Dec)", async () => {
    const { room, join, step, field, saves, closed, to } = setup();
    await join("a");
    const f = field();
    f.respawns = Array.from({ length: 20 }, () => Infinity);
    const me = f.fighters.a;
    f.monsters = [{ ...f.monsters[0], x: me.x, z: me.z + 0.5, hp: 99, chasing: "a", bornAt: -Infinity, restUntil: Infinity, farSince: null }];
    for (let i = 0; i < 200 && me.hurtAt === null; i++) step();
    expect(me.hurtAt).not.toBeNull();
    f.monsters = [];
    me.level = 3;
    await room.message("a", JSON.stringify({ t: "teleport", to: "plains2" }));
    expect(to("a").filter((m) => m.t === "teleport")).toEqual([{ t: "teleport", to: "plains2", ok: false }]);
    expect(closed).toEqual([]);
    step(TELEPORT_CALM_MS / STEP_MS);
    await room.message("a", JSON.stringify({ t: "teleport", to: "plains1" }));
    expect(to("a").filter((m) => m.t === "teleport").at(-1)).toEqual({ t: "teleport", to: "plains1", ok: false });
    await room.message("a", JSON.stringify({ t: "teleport", to: "garden" }));
    await room.settled;
    expect(to("a").filter((m) => m.t === "teleport").at(-1)).toEqual({ t: "teleport", to: "garden", ok: true });
    expect(saves.length).toBeGreaterThan(0);
    expect(closed).toEqual([{ conn: "a", reason: "left" }]);
  });

  test("a teleport to a map above your level is refused, saying why, and leaves you where you are; at its level a map that isn't a neighbour is fine (Daniel, 5 and 6 Dec)", async () => {
    const { room, join, field, to, closed } = setup();
    await join("a");
    field().fighters.a.level = 5;
    await room.message("a", JSON.stringify({ t: "teleport", to: "plains3" }));
    expect(to("a").filter((m) => m.t === "teleport")).toEqual([{ t: "teleport", to: "plains3", ok: false, why: "level" }]);
    expect(closed).toEqual([]);
    expect(field().fighters.a).toBeDefined();
    field().fighters.a.level = 6;
    await room.message("a", JSON.stringify({ t: "teleport", to: "plains3" }));
    await room.settled;
    expect(to("a").filter((m) => m.t === "teleport").at(-1)).toEqual({ t: "teleport", to: "plains3", ok: true });
    expect(closed).toEqual([{ conn: "a", reason: "left" }]);
  });

  test("a teleport to The Outpost is refused below Lv. 30 and taken at 30 (Daniel, 8 Dec, Q13)", async () => {
    const { room, join, field, to, closed } = setup();
    await join("a");
    field().fighters.a.level = 29;
    await room.message("a", JSON.stringify({ t: "teleport", to: "outpost" }));
    expect(to("a").filter((m) => m.t === "teleport")).toEqual([{ t: "teleport", to: "outpost", ok: false, why: "level" }]);
    expect(closed).toEqual([]);
    field().fighters.a.level = 30;
    await room.message("a", JSON.stringify({ t: "teleport", to: "outpost" }));
    await room.settled;
    expect(to("a").filter((m) => m.t === "teleport").at(-1)).toEqual({ t: "teleport", to: "outpost", ok: true });
  });

  test("a Lv. 1 player walks through the portal to a map above their level, though the World map won't teleport them there (Daniel, 6 Dec)", async () => {
    const { room, join, step, field, to, closed } = setup();
    await join("a");
    const f = field();
    f.monsters = [];
    f.respawns = Array.from({ length: 20 }, () => Infinity);
    const me = f.fighters.a;
    expect(me.level).toBe(1);
    await room.message("a", JSON.stringify({ t: "teleport", to: "plains2" }));
    expect(to("a").filter((m) => m.t === "teleport")).toEqual([{ t: "teleport", to: "plains2", ok: false, why: "level" }]);
    expect(closed).toEqual([]);
    const pad = PLAINS.plains1.portals.find((p) => p.to === "plains2");
    if (!pad) throw new Error("no portal to The Plains 2");
    Object.assign(me, { x: pad.x, z: pad.z, push: null });
    step(PORTAL_STAND_MS / STEP_MS + 2);
    const portalEvents = to("a").flatMap((m) => (m.t === "state" ? m.events.filter((e) => e.kind === "portal") : []));
    expect(portalEvents).toEqual([{ kind: "portal", fighter: "a", to: "plains2" }]);
  });

  test("someone already in a map above their level stays in it and can fight there", async () => {
    const { join, step, field, closed } = setup({ map: "forest1" });
    await join("a");
    expect(field().fighters.a.level).toBeLessThan(10);
    step((10 * PORTAL_STAND_MS) / STEP_MS);
    expect(closed).toEqual([]);
    expect(field().fighters.a).toBeDefined();
  });

  test("The Sunken Temple: a teleport there is refused at the top level, and you stay in the room: a party walks in (Fable on #1090)", async () => {
    const { room, join, to, closed, field } = setup({ joined: () => ({ name: "A", look: LOOK, level: MAX_LEVEL, exp: 0, batch: 0, spoils: {} }) });
    await join("a");
    await room.message("a", JSON.stringify({ t: "teleport", to: "temple" }));
    expect(to("a").filter((m) => m.t === "teleport")).toEqual([{ t: "teleport", to: "temple", ok: false }]);
    expect(closed).toEqual([]);
    expect(field().fighters.a).toBeDefined();
  });

  test.each(["terraces1", "terraces2", "terraces3", "terraces4"] as const)("%s, open: a teleport there is answered by your level, and its room takes anyone who walks in", async (map) => {
    const trip = async (level: number) => {
      const { room, join, to } = setup({ joined: () => ({ name: "A", look: LOOK, level, exp: 0, batch: 0, spoils: {} }) });
      await join("a");
      await room.message("a", JSON.stringify({ t: "teleport", to: map }));
      return to("a").filter((m) => m.t === "teleport");
    };
    expect(await trip(levelToEnter(map))).toEqual([{ t: "teleport", to: map, ok: true }]);
    expect(await trip(levelToEnter(map) - 1)).toEqual([{ t: "teleport", to: map, ok: false, why: "level" }]);
    const inside = setup({ map });
    await inside.join("a");
    expect(inside.to("a")[0]).toMatchObject({ t: "welcome" });
    expect(inside.closed).toEqual([]);
  });

  test.each(["terraces1", "terraces4"] as const)("%s, were it closed: a teleport there is refused at the top level, and so is joining its room (Fable on #1090)", async (map) => {
    shut.add(map);
    const { room, join, to, closed } = setup({ joined: () => ({ name: "A", look: LOOK, level: MAX_LEVEL, exp: 0, batch: 0, spoils: {} }) });
    await join("a");
    await room.message("a", JSON.stringify({ t: "teleport", to: map }));
    expect(to("a").filter((m) => m.t === "teleport")).toEqual([{ t: "teleport", to: map, ok: false }]);
    expect(closed).toEqual([]);
    const inside = setup({ map });
    await inside.join("a");
    expect(inside.sent.map((s) => s.message)).toEqual([{ t: "denied" }]);
    expect(inside.closed).toEqual([{ conn: "a", reason: "denied" }]);
    expect(inside.room.current).toBeNull();
    // A check's own room takes its seeded fighters.
    const checked = setup({ map, opensClosed: true });
    await checked.join("a");
    expect(checked.to("a")[0]).toMatchObject({ t: "welcome" });
  });

  test("a teleport with nowhere real to go is refused", async () => {
    const { room, join, to, closed } = setup();
    await join("a");
    await room.message("a", JSON.stringify({ t: "teleport", to: "moon" }));
    expect(to("a").filter((m) => m.t === "teleport")).toEqual([{ t: "teleport", to: "moon", ok: false }]);
    expect(closed).toEqual([]);
  });

  test("leaving right after a kill, by the portal or the menu, saves that kill's EXP in full (Daniel, 4 Dec)", async () => {
    for (const fled of [false, true]) {
      const { room, join, step, field, saves, closed } = setup();
      await join("a");
      const f = field();
      const me = f.fighters.a;
      f.monsters = [{ ...f.monsters[0], x: me.x, z: me.z + 0.9, hp: 1, bornAt: -Infinity, restUntil: Infinity }];
      f.respawns = Array.from({ length: 20 }, () => Infinity);
      me.heading = 0;
      await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true }));
      step(10);
      expect(f.monsters).toEqual([]);
      await room.message("a", JSON.stringify({ t: "leave", fled }));
      await room.settled;
      expect(saves.map((s) => [s.claim.exp, s.claim.kills])).toEqual([[MONSTERS["green-snail"].exp, 1]]);
      expect(acceptClaim("plains1", { level: 1, exp: 0, credit: 60, creditAt: 0, batch: 0 }, saves[0].claim, 60_000)).toMatchObject({ exp: MONSTERS["green-snail"].exp, lost: 0 });
      expect(closed).toEqual([{ conn: "a", reason: "left" }]);
    }
  });

  test("one player's stuck save holds up only their own leave, not anyone else's (agy on #764)", async () => {
    const { room, join, step, field, saves, closed } = setup({ stuckFor: "a", joined: (id) => ({ name: id, look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, hp: 10 }) });
    await join("a");
    await join("b");
    field().monsters = [];
    field().fighters.a.hp = 5;
    field().fighters.b.hp = 5;
    step(1);
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.message("b", JSON.stringify({ t: "leave", fled: false }));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(saves.map((s) => s.userId).sort()).toEqual(["a", "b"]);
    expect(closed).toEqual([{ conn: "b", reason: "left" }]);
  });

  test("you come in with the HP Convex kept, and leaving saves it only when it moved", async () => {
    const hps: Record<string, number | undefined> = { a: 12, b: 999, c: undefined };
    const { room, join, step, field, saves } = setup({ joined: (id) => ({ name: id, look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, ...(hps[id] === undefined ? {} : { hp: hps[id] }) }) });
    await join("a");
    await join("b");
    await join("c");
    field().monsters = [];
    expect([field().fighters.a.hp, field().fighters.b.hp, field().fighters.c.hp]).toEqual([12, 50, 50]);
    step(1);
    await room.message("b", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(saves).toEqual([]);
    field().fighters.a.hp = 7;
    step(1);
    expect(saves).toEqual([]);
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    field().fighters.c.hp = 40;
    room.closed("c");
    await room.settled;
    expect(saves.map((s) => [s.userId, s.claim.kills, s.claim.hp])).toEqual([
      ["a", 0, 7],
      ["c", 0, 40],
    ]);
  });

  test("rejoining before a failed save lands keeps the HP and potions it carries, and a queued death comes back at full HP", async () => {
    const down = { now: true };
    const { room, join, step, field } = setup({ down, joined: () => ({ name: "A", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, hp: 20, potions: { "red-potion": 3 } }) });
    await join("a");
    const snail = field().monsters[0];
    field().monsters = [];
    field().fighters.a.hp = 1;
    await room.message("a", JSON.stringify({ t: "drink", potion: "red-potion" }));
    step(1);
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(room.waitingSaves).toBe(1);
    await join("a2", "a");
    expect([field().fighters.a.hp, field().fighters.a.potions]).toEqual([31, { "red-potion": 2 }]);
    const me = field().fighters.a;
    me.hp = 1;
    field().monsters = [{ ...snail, x: me.x, z: me.z, chasing: "a", restUntil: 0, bornAt: -Infinity }];
    for (let i = 0; i < 400 && !me.dead; i++) step(1);
    expect(me.dead).toBe(true);
    room.closed("a2");
    await room.settled;
    await join("a3", "a");
    expect([field().fighters.a.hp, field().fighters.a.potions]).toEqual([50, { "red-potion": 2 }]);
  });

  test("an old visit's save landing after a rejoin leaves the new visit's potions and HP alone, and the new visit's save only counts its own drinks", async () => {
    const down = { now: true };
    const { room, join, step, field, saves, to } = setup({ down, joined: () => ({ name: "A", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, hp: 20, potions: { "red-potion": 5 } }) });
    await join("a");
    field().monsters = [];
    field().fighters.a.hp = 1;
    await room.message("a", JSON.stringify({ t: "drink", potion: "red-potion" }));
    step(1);
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    const oldBatch = saves[0].claim.batch;
    await join("a2", "a");
    field().monsters = [];
    const me = field().fighters.a;
    expect([me.hp, me.potions]).toEqual([31, { "red-potion": 4 }]);
    me.hp = 5;
    step(DRINK_GAP_MS / STEP_MS + 1);
    await room.message("a2", JSON.stringify({ t: "drink", potion: "red-potion" }));
    step(1);
    expect([me.hp, me.potions]).toEqual([35, { "red-potion": 3 }]);
    down.now = false;
    step(10_000 / STEP_MS);
    await room.settled;
    const oldSaved = to("a2").find((m) => m.t === "saved");
    expect(oldSaved).toMatchObject({ batchExp: 0, batchKills: 0, batchSpoils: {}, batchGear: {} });
    expect(oldSaved && ("potions" in oldSaved || "hp" in oldSaved)).toBe(false);
    expect([me.hp, me.potions]).toEqual([35, { "red-potion": 3 }]);
    await room.message("a2", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    const newer = saves.filter((save) => save.claim.batch > oldBatch);
    expect(newer.map((save) => [save.claim.potions, save.claim.hp])).toEqual([[{ "red-potion": 1 }, 35]]);
  });

  test("a join read while a parked save lands is read again, so the save's HP and potions are what you come back with", async () => {
    const down = { now: true };
    const gates: Gates = {};
    let reads = 0;
    const stale = { name: "A", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, hp: 20, potions: { "red-potion": 3 } };
    const { room, join, step, field, saves } = setup({ down, gates, joined: () => (reads++ === 1 ? stale : { ...stale, batch: saves.at(-1)?.claim.batch ?? 0, hp: 31, potions: { "red-potion": 2 } }) });
    await join("a");
    field().monsters = [];
    field().fighters.a.hp = 1;
    await room.message("a", JSON.stringify({ t: "drink", potion: "red-potion" }));
    step(1);
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    const joining = opened();
    gates.join = joining.gate;
    room.open("a2");
    const hello = room.message("a2", JSON.stringify({ t: "hello", token: "ok:a" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    down.now = false;
    step(10_000 / STEP_MS);
    await room.settled;
    expect(room.waitingSaves).toBe(0);
    joining.open();
    await hello;
    expect(reads).toBe(3);
    expect([field().fighters.a.hp, field().fighters.a.potions]).toEqual([31, { "red-potion": 2 }]);
  });

  test("with visits, a join read again because a parked save landed mid-join is a plain read that keeps the visit Convex gave at admission", async () => {
    const down = { now: true };
    const gates: Gates = {};
    let admits = 0;
    let reads = 0;
    const base = { name: "A", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, hp: 20, potions: { "red-potion": 3 } };
    const { room, join, step, field, saves } = setup({
      down,
      gates,
      admitted: () => {
        admits += 1;
        return { ...base, visit: admits, visits: [{ visit: 1, batch: 0 }, { visit: 2, batch: 0 }].slice(0, admits) };
      },
      joined: () => {
        reads += 1;
        return { ...base, hp: 31, potions: { "red-potion": 2 }, visits: [{ visit: 1, batch: 1 }, { visit: 2, batch: 0 }] };
      },
    });
    await join("a");
    field().monsters = [];
    field().fighters.a.hp = 1;
    await room.message("a", JSON.stringify({ t: "drink", potion: "red-potion" }));
    step(1);
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    const joining = opened();
    gates.join = joining.gate;
    room.open("a2");
    const hello = room.message("a2", JSON.stringify({ t: "hello", token: "ok:a" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    down.now = false;
    step(10_000 / STEP_MS);
    await room.settled;
    joining.open();
    await hello;
    expect([admits, reads]).toEqual([2, 1]);
    expect([field().fighters.a.hp, field().fighters.a.potions]).toEqual([31, { "red-potion": 2 }]);
    await room.message("a2", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    expect(saves.at(-1)?.claim).toMatchObject({ visit: 2, batch: 1, fled: true });
  });

  test("a batch that still fails after its tries is kept and sent again with the same number, and the phone hears what it covered", async () => {
    const down = { now: true };
    const { room, join, step, field, saves, to } = setup({ down });
    await join("a");
    const f = field();
    const me = f.fighters.a;
    f.monsters = [{ ...f.monsters[0], x: me.x, z: me.z + 0.9, hp: 1, bornAt: -Infinity, restUntil: Infinity }];
    me.heading = 0;
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true }));
    step(20);
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: false }));
    step(60_000 / STEP_MS);
    await room.settled;
    expect(saves.map((s) => s.claim.batch)).toEqual(Array(SAVE_TRIES).fill(4));
    expect(to("a").some((m) => m.t === "saved")).toBe(false);
    down.now = false;
    step(10_000 / STEP_MS);
    await room.settled;
    expect(saves.map((s) => s.claim.batch)).toEqual(Array(SAVE_TRIES + 1).fill(4));
    expect(to("a").filter((m) => m.t === "saved")).toEqual([expect.objectContaining({ batchExp: MONSTERS["green-snail"].exp, batchKills: 1 })]);
  });

  test("leaving by the exit saves the flee, a portal or plain disconnect doesn't, and nothing is saved when there's nothing to save", async () => {
    const { room, join, saves, closed } = setup();
    await join("a");
    await room.message("a", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    expect(saves.map((s) => s.claim.fled)).toEqual([true]);
    expect(closed).toEqual([{ conn: "a", reason: "left" }]);
    expect(room.ticking).toBe(false);
    await join("b");
    room.closed("b");
    await room.settled;
    expect(saves.length).toBe(1);
  });

  test("a claim Convex refuses is tried again with the same batch, and a rejoin waits for it and reuses the batch Convex has", async () => {
    const { room, join, saves } = setup({ saved: false });
    await join("a");
    await room.message("a", JSON.stringify({ t: "leave", fled: true }));
    await join("a2", "a");
    await room.message("a2", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    const batch = saves[0].claim.batch;
    expect(saves.map((s) => s.claim.batch)).toEqual(Array(SAVE_TRIES * 2).fill(batch));
  });

  test("a claim Convex refuses outright is dropped after one try, so it never holds up later saves", async () => {
    const { room, join, step, saves } = setup({ saved: "rejected" });
    await join("a");
    await room.message("a", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    await join("a2", "a");
    await room.message("a2", JSON.stringify({ t: "leave", fled: true }));
    step(10_000 / STEP_MS);
    await room.settled;
    const first = saves[0].claim.batch;
    expect(saves.map((s) => s.claim.batch)).toEqual([first, first]);
  });

  test("a socket that never says hello is closed after the wait, and too many waiting at once are turned away", async () => {
    const { room, closed, join } = setup();
    room.open("slow");
    room.expire("slow");
    expect(closed).toEqual([{ conn: "slow", reason: "timeout" }]);
    await join("a");
    room.expire("a");
    expect(closed).toHaveLength(1);
    for (let i = 0; i < 2 * ROOM_CAP; i++) room.open(`w${i}`);
    room.open("one-too-many");
    expect(closed.at(-1)).toEqual({ conn: "one-too-many", reason: "busy" });
    room.closed("w0");
    room.open("room-again");
    expect(closed.at(-1)?.conn).toBe("one-too-many");
  });

  test("a player who leaves while Convex is down still has their last save sent once it's back", async () => {
    const down = { now: true };
    const { room, join, step, saves } = setup({ down });
    await join("a");
    await room.message("a", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    expect(saves).toHaveLength(SAVE_TRIES);
    expect(room.people).toBe(0);
    expect(room.waitingSaves).toBe(1);
    expect(room.ticking).toBe(true);
    down.now = false;
    step(10_000 / STEP_MS);
    await room.settled;
    expect(saves.map((s) => s.claim.batch)).toEqual(Array(SAVE_TRIES + 1).fill(saves[0].claim.batch));
    expect(room.waitingSaves).toBe(0);
    step();
    expect(room.ticking).toBe(false);
  });

  test("a retry still in flight when a departed player's 30 minutes end doesn't start them again", async () => {
    const down = { now: true };
    const gates: Gates = {};
    const { room, join, step, saves } = setup({ down, gates });
    await join("a");
    await room.message("a", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    const saving = opened();
    gates.save = saving.gate;
    step((30 * 60_000) / STEP_MS);
    expect(room.waitingSaves).toBe(0);
    const tried = saves.length;
    saving.open();
    await room.settled;
    expect(room.waitingSaves).toBe(0);
    down.now = false;
    step((60 * 60_000) / STEP_MS);
    await room.settled;
    expect(saves.length - tried).toBe(SAVE_TRIES);
    expect(room.waitingSaves).toBe(0);
  });

  test("a player who came back gets a whole 30 minutes of tries when they leave again", async () => {
    const down = { now: true };
    const { room, join, step } = setup({ down });
    await join("a");
    await room.message("a", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    await join("a2", "a");
    for (let turn = 0; turn < 31 * 6; turn++) {
      await room.message("a2", JSON.stringify({ t: "ping" }));
      step(10_000 / STEP_MS);
    }
    expect(room.people).toBe(1);
    await room.message("a2", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    expect(room.waitingSaves).toBe(1);
    step((29 * 60_000) / STEP_MS);
    await room.settled;
    expect(room.waitingSaves).toBe(1);
    step((2 * 60_000) / STEP_MS);
    await room.settled;
    expect(room.waitingSaves).toBe(0);
  });

  test("rejoining while a parked save is being retried keeps that save, and sends it before anything newer", async () => {
    const down = { now: true };
    const gates: Gates = {};
    const { room, join, step, saves } = setup({ down, gates });
    await join("a");
    await room.message("a", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    const parked = saves[0].claim.batch;
    const joining = opened();
    const saving = opened();
    gates.join = joining.gate;
    gates.save = saving.gate;
    room.open("a2");
    const hello = room.message("a2", JSON.stringify({ t: "hello", token: "ok:a" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    step(10_000 / STEP_MS);
    joining.open();
    saving.open();
    await hello;
    await room.settled;
    expect(room.people).toBe(1);
    expect(room.waitingSaves).toBe(0);
    down.now = false;
    await room.message("a2", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    const after = saves.slice(SAVE_TRIES * 2).map((s) => s.claim.batch);
    expect(after).toEqual([parked, parked + 1]);
  });

  test("a parked save from an earlier visit that lands after a rejoin doesn't clear the new visit's unsaved kills or drops", async () => {
    const down = { now: true };
    const { room, join, step, field, saves, to } = setup({ down });
    await join("a");
    const f = field();
    const me = f.fighters.a;
    f.monsters = [{ ...f.monsters[0], x: me.x, z: me.z + 0.9, hp: 1, bornAt: -Infinity, restUntil: Infinity }];
    me.heading = 0;
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true }));
    step(20);
    await room.message("a", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    expect(saves.at(-1)?.claim.kills).toBe(1);
    await join("a2", "a");
    down.now = false;
    step(10_000 / STEP_MS);
    await room.settled;
    expect(room.waitingSaves).toBe(0);
    expect(to("a2").filter((m) => m.t === "saved")).toEqual([expect.objectContaining({ batchExp: 0, batchKills: 0, batchSpoils: {}, batchGear: {} })]);
  });

  test("an old visit's save landing after a rejoin takes none of the new visit's quest kills off", async () => {
    const down = { now: true };
    const { room, join, step, field, saves, to } = setup({ down });
    await join("a");
    const f = field();
    const me = f.fighters.a;
    f.monsters = [{ ...f.monsters[0], x: me.x, z: me.z + 0.9, hp: 1, bornAt: -Infinity, restUntil: Infinity }];
    me.heading = 0;
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true }));
    step(20);
    await room.message("a", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    expect(saves.at(-1)?.claim.killsBy).toEqual({ "green-snail": 1 });
    // Each kill carries when it happened, so Convex counts towards a quest only the kills after it was accepted.
    expect(saves.at(-1)?.claim.killedAt).toEqual({ "green-snail": [expect.any(Number)] });
    await join("a2", "a");
    down.now = false;
    step(10_000 / STEP_MS);
    await room.settled;
    expect(to("a2").filter((m) => m.t === "saved")).toEqual([expect.objectContaining({ batchKills: 0, batchKillsBy: {} })]);
  });

  test("in The Forest 1 too, an old visit's save landing after a rejoin reports none of its EXP or mushroom kills to the new visit", async () => {
    const down = { now: true };
    const { room, join, step, field, saves, to } = setup({ down, map: "forest1" });
    await join("a");
    const f = field();
    const me = f.fighters.a;
    const mushroom = f.monsters.find((m) => m.kind === "mushroom");
    if (!mushroom) throw new Error("The Forest 1 has no mushroom");
    f.monsters = [{ ...mushroom, x: me.x, z: me.z + 0.9, hp: 1, bornAt: -Infinity, restUntil: Infinity }];
    me.heading = 0;
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true }));
    step(20);
    await room.message("a", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    expect(saves.at(-1)?.claim).toMatchObject({ killsBy: { mushroom: 1 } });
    expect(saves.at(-1)?.claim.exp).toBeGreaterThan(0);
    await join("a2", "a");
    down.now = false;
    step(10_000 / STEP_MS);
    await room.settled;
    expect(to("a2").filter((m) => m.t === "saved")).toEqual([expect.objectContaining({ batchExp: 0, batchKills: 0, batchKillsBy: {} })]);
  });

  test("with visits from Convex, each admission's claims carry its visit from batch 1, a queued claim from the last visit is resent under its own, and the HP it restored is saved again under the new visit", async () => {
    const down = { now: true };
    let visit = 0;
    const { room, join, step, saves, to } = setup({
      down,
      joined: () => {
        visit += 1;
        return { name: "A", look: LOOK, level: 1, exp: 0, batch: 3, spoils: {}, visit, visits: [{ visit: 1, batch: 0 }, { visit: 2, batch: 0 }].slice(0, visit) };
      },
    });
    await join("a");
    await room.message("a", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    expect(saves[0].claim).toMatchObject({ visit: 1, batch: 1 });
    await join("a2", "a");
    down.now = false;
    step(10_000 / STEP_MS);
    await room.settled;
    expect(to("a2").filter((m) => m.t === "saved")).toEqual([expect.objectContaining({ batchExp: 0, batchKills: 0 })]);
    room.closed("a2");
    await room.settled;
    expect(saves.at(-1)?.claim).toMatchObject({ visit: 2, batch: 1, kills: 0 });
    expect(saves.at(-1)?.claim.hp).toBeGreaterThan(0);
  });

  test("a save that fails doesn't stop the room", async () => {
    const { room, join, saves } = setup({ saved: "throw" });
    await join("a");
    await join("b");
    await room.message("a", JSON.stringify({ t: "leave", fled: true }));
    await room.settled;
    expect(saves.map((s) => s.claim.batch)).toEqual(Array(SAVE_TRIES).fill(saves[0].claim.batch));
    expect(room.ticking).toBe(true);
  });

  test("a join that can't be checked closes the socket so the phone tries again, and one closed mid-join never joins", async () => {
    const { room, closed, to, join } = setup();
    room.open("a");
    await room.message("a", JSON.stringify({ t: "hello", token: "down" }));
    expect(closed).toEqual([{ conn: "a", reason: "unavailable" }]);
    expect(to("a")).toEqual([]);
    room.open("b");
    const joining = room.message("b", JSON.stringify({ t: "hello", token: "ok:b" }));
    room.closed("b");
    await joining;
    expect(room.people).toBe(0);
    expect(room.ticking).toBe(false);
    await join("c");
    expect(room.people).toBe(1);
  });

  test("a phone the room stops hearing from is dropped and its kills and HP saved, so nobody fights a ghost", async () => {
    const { room, join, step, closed, quiet, field, saves } = setup();
    await join("a");
    await join("b");
    field().fighters.b.hp -= 5;
    const hp = field().fighters.b.hp;
    quiet.add("b");
    step(SILENT_MS / STEP_MS - 1);
    expect(room.people).toBe(2);
    step(2);
    expect(closed).toEqual([{ conn: "b", reason: "silent" }]);
    expect(room.people).toBe(1);
    expect(field().fighters.b).toBeUndefined();
    await room.settled;
    expect(saves.filter((s) => s.userId === "b").map((s) => s.claim.hp)).toEqual([hp]);
  });

  test("each phone gets a name and look once, then positions only, rounded to a hundredth", async () => {
    const { join, step, to, field } = setup();
    await join("a");
    field().fighters.a.x = 1.23456789;
    step(BROADCAST_EVERY);
    await join("b");
    step(BROADCAST_EVERY);
    const states = (conn: Conn) => to(conn).flatMap((m) => (m.t === "state" ? [m] : []));
    const [first, second] = states("a");
    expect(first.fighters).toEqual([expect.objectContaining({ id: "a", name: "Sweep a", look: LOOK })]);
    expect(second.fighters.map((f) => [f.id, f.name])).toEqual([["a", undefined], ["b", "Sweep b"]]);
    expect(states("b")[0].fighters.map((f) => [f.id, f.name])).toEqual([["a", "Sweep a"], ["b", "Sweep b"]]);
    expect(second.fighters[0].x).toBe(1.23);
    expect(second.monsters.every((m) => Math.round(m.x * 100) / 100 === m.x)).toBe(true);
  });

  test("the state tells a phone which moment of its own clock it matches: its last move, moved on by the room's time since", async () => {
    const { room, join, step, to, field } = setup();
    await join("a");
    await join("b");
    step(BROADCAST_EVERY);
    const last = (conn: Conn) => to(conn).filter((m) => m.t === "state").at(-1);
    expect(last("a")).not.toHaveProperty("ack");
    const heard = field().now;
    await room.message("a", JSON.stringify({ t: "input", stick: { x: 1, z: 0 }, attack: false, at: 500 }));
    step(BROADCAST_EVERY * 3);
    const state = last("a");
    expect(state?.t === "state" && state.ack).toBe(500 + (field().now - heard));
    expect(last("b")).not.toHaveProperty("ack");
  });

  test("a ping from someone in the room is answered with its own time, so the phone can measure the round trip", async () => {
    const { room, join, to } = setup();
    room.open("x");
    await room.message("x", JSON.stringify({ t: "ping", at: 5 }));
    expect(to("x")).toEqual([]);
    await join("a");
    await room.message("a", JSON.stringify({ t: "ping", at: 42 }));
    await room.message("a", JSON.stringify({ t: "ping", at: "soon" }));
    expect(to("a").filter((m) => m.t === "pong")).toEqual([{ t: "pong", at: 42 }]);
  });

  test("a phone that says it reports touches has them checked, and tells the room how far back it sees", async () => {
    const { room, field, step } = setup();
    room.open("a");
    await room.message("a", JSON.stringify({ t: "hello", token: "ok:a", touch: true }));
    await join2(room, "b");
    expect(field().fighters.a.reportsTouch).toBe(true);
    expect(field().fighters.b.reportsTouch).toBe(false);
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: false, rewind: 250 }));
    expect(field().fighters.a.rewind).toBe(250);
    await room.message("a", JSON.stringify({ t: "touch", monster: 7, rewind: 260 }));
    expect(field().fighters.a).toMatchObject({ reported: 7, rewind: 260 });
    step();
    expect(field().fighters.a.reported).toBeNull();
  });

  test("the same person joining again replaces their old connection", async () => {
    const { room, join, closed } = setup();
    await join("phone", "dan");
    await join("web", "dan");
    expect(closed).toEqual([{ conn: "phone", reason: "replaced" }]);
    expect(room.people).toBe(1);
    expect(room.ticking).toBe(true);
    await room.message("phone", JSON.stringify({ t: "hello", token: "ok:dan" }));
    expect(room.people).toBe(1);
  });

  test(`a room holds ${ROOM_CAP} people, then says it's full without asking Convex to admit anyone`, async () => {
    let admitted = 0;
    const { room, join, to } = setup({
      joined: () => {
        admitted += 1;
        return { name: "A", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {} };
      },
    });
    for (let i = 0; i < ROOM_CAP; i++) await join(`p${i}`);
    await join("late");
    expect(to("late")).toEqual([{ t: "full" }]);
    expect(room.people).toBe(ROOM_CAP);
    expect(admitted).toBe(ROOM_CAP);
  });

  test("the last place in a room goes to whichever admission lands first, and the other is told it's full", async () => {
    const gates: Gates = {};
    const { room, join, to } = setup({ gates });
    for (let i = 0; i < ROOM_CAP - 1; i++) await join(`p${i}`);
    const joining = opened();
    gates.join = joining.gate;
    const first = join("x");
    const second = join("y");
    joining.open();
    await Promise.all([first, second]);
    expect(room.people).toBe(ROOM_CAP);
    expect(to("y")).toEqual([{ t: "full" }]);
  });

  test("when two admissions of one person land out of order, the older visit is turned away and the newer one stays", async () => {
    const gates: Gates = {};
    const replies: number[] = [];
    let visit = 0;
    const { room, closed, to } = setup({
      gates,
      joined: () => {
        visit += 1;
        return { name: "A", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, visit: replies.shift() ?? visit, visits: [] };
      },
    });
    replies.push(2, 1);
    const joining = opened();
    gates.join = joining.gate;
    room.open("phone");
    room.open("tablet");
    const phone = room.message("phone", JSON.stringify({ t: "hello", token: "ok:a" }));
    const tablet = room.message("tablet", JSON.stringify({ t: "hello", token: "ok:a" }));
    joining.open();
    await Promise.all([phone, tablet]);
    expect(room.people).toBe(1);
    expect(to("phone")[0]).toMatchObject({ t: "welcome" });
    expect(closed).toEqual([{ conn: "tablet", reason: "replaced" }]);
  });

  test("you arrive beside the portal you came through, or at the start", async () => {
    const { room, join, field } = setup();
    room.open("a");
    await room.message("a", JSON.stringify({ t: "hello", token: "ok:a", from: "plains2" }));
    await join("b");
    expect({ x: field().fighters.a.x, z: field().fighters.a.z }).toEqual(arrivalSpot("plains1", "plains2"));
    expect({ x: field().fighters.b.x, z: field().fighters.b.z }).toEqual(PLAINS.plains1.start);
  });

  test("a kill's kind goes in the claim, and a save that levels you up (a quest's EXP) fills your HP and bursts for everyone", async () => {
    const { room, join, step, field, saves, to } = setup({ savedLevel: 2 });
    await join("a");
    await join("b");
    const f = field();
    const me = f.fighters.a;
    f.monsters = [{ ...f.monsters[0], x: me.x, z: me.z + 0.9, hp: 1, bornAt: -Infinity, restUntil: Infinity }];
    me.heading = 0;
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true }));
    step(20);
    await room.message("a", JSON.stringify({ t: "auto", on: false }));
    await room.message("a", JSON.stringify({ t: "input", stick: null, attack: false }));
    step(60_000 / STEP_MS);
    await room.settled;
    expect(saves.find((s) => s.userId === "a")?.claim.killsBy).toEqual({ "green-snail": 1 });
    expect(to("a").find((m) => m.t === "saved")).toMatchObject({ batchKills: 1, batchKillsBy: { "green-snail": 1 } });
    expect(field().fighters.a).toMatchObject({ level: 2, hp: maxHp(2) });
    step(BROADCAST_EVERY);
    const bursts = to("b").flatMap((m) => (m.t === "state" ? m.events.filter((e) => e.kind === "level") : []));
    expect(bursts).toEqual([{ kind: "level", fighter: "a", level: 2 }]);
  });

  test("a skill's cooldown is saved when the player leaves and comes back with the next join, at the same clock time", async () => {
    let stored: unknown;
    const { room, join, step, field, saves, to } = setup({ joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 3, exp: 0, batch: 0, spoils: {}, skills: [{ id: "dash", level: 1 }], ...(stored === undefined ? {} : { combat: stored }) }) });
    await join("a");
    expect(to("a")[0]).not.toHaveProperty("readyAt");
    await room.message("a", JSON.stringify({ t: "skill", skill: "dash", phase: "cast", aim: { x: 1, z: 0 } }));
    step(1);
    const ready = field().fighters.a.readyAt.dash;
    expect(ready).toBeGreaterThan(field().now);
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(saves).toHaveLength(1);
    expect(saves[0].claim).toMatchObject({ kills: 0, combat: { readyAt: { dash: ready } } });
    stored = saves[0].claim.combat;
    step(5);
    await join("a2", "a");
    expect(to("a2")[0]).toMatchObject({ t: "welcome", readyAt: { dash: ready } });
    expect(field().fighters.a.readyAt).toEqual({ dash: ready });
    await room.message("a2", JSON.stringify({ t: "skill", skill: "dash", phase: "cast", aim: { x: 1, z: 0 } }));
    step(1);
    expect(field().fighters.a.cast).toBeNull();
  });

  test("leaving writes nothing when no cooldown has moved since the join, and an expired one is dropped", async () => {
    const { room, join, step, field, saves, to } = setup({ joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 3, exp: 0, batch: 0, spoils: {}, skills: [{ id: "dash", level: 1 }], combat: { readyAt: { dash: 1_000_000 + 2000, heavy: 1_000_000 - 1, bogus: 1_000_000 + 2000 } } }) });
    await join("a");
    expect(to("a")[0]).toMatchObject({ readyAt: { dash: 1_002_000 } });
    expect(field().fighters.a.readyAt).toEqual({ dash: 1_002_000 });
    step(1);
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(saves).toEqual([]);
  });

  test("a cooldown whose leaving save failed still holds when the player comes back before it lands", async () => {
    const down = { now: false };
    const { room, join, step, field, to } = setup({ down, joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 3, exp: 0, batch: 0, spoils: {}, skills: [{ id: "dash", level: 1 }] }) });
    await join("a");
    await room.message("a", JSON.stringify({ t: "skill", skill: "dash", phase: "cast", aim: { x: 1, z: 0 } }));
    step(1);
    const ready = field().fighters.a.readyAt.dash;
    down.now = true;
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(room.waitingSaves).toBe(1);
    down.now = false;
    await join("a2", "a");
    expect(to("a2")[0]).toMatchObject({ t: "welcome", readyAt: { dash: ready } });
    expect(field().fighters.a.readyAt).toEqual({ dash: ready });
  });

  test("an older unsent cooldown never shortens a later one saved from another map", async () => {
    const down = { now: false };
    let stored: unknown;
    const { room, join, step, field, to } = setup({ down, joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 3, exp: 0, batch: 0, spoils: {}, skills: [{ id: "dash", level: 1 }], ...(stored === undefined ? {} : { combat: stored }) }) });
    await join("a");
    await room.message("a", JSON.stringify({ t: "skill", skill: "dash", phase: "cast", aim: { x: 1, z: 0 } }));
    step(1);
    const ready = field().fighters.a.readyAt.dash ?? 0;
    down.now = true;
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(room.waitingSaves).toBe(1);
    down.now = false;
    stored = { readyAt: { dash: ready + 4000 } };
    await join("a2", "a");
    expect(to("a2")[0]).toMatchObject({ t: "welcome", readyAt: { dash: ready + 4000 } });
    expect(field().fighters.a.readyAt).toEqual({ dash: ready + 4000 });
  });

  test("the Ultimate meter is saved once on leaving, comes back with the next join, and a death saves it empty", async () => {
    let stored: unknown;
    const { room, join, step, field, saves } = setup({ joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, job: "warrior", ...(stored === undefined ? {} : { combat: stored }) }) });
    await join("a");
    field().fighters.a.ult = 0.42;
    step(1);
    expect(saves).toEqual([]);
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(saves).toHaveLength(1);
    expect(saves[0].claim.combat).toEqual({ ult: 0.42 });
    stored = saves[0].claim.combat;
    await join("a2", "a");
    expect(field().fighters.a.ult).toBe(0.42);
    await room.message("a2", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(saves).toHaveLength(1);
    await join("a3", "a");
    field().fighters.a.hp = 0;
    field().fighters.a.ult = 0;
    await room.message("a3", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(saves.at(-1)?.claim.combat).toEqual({ ult: 0 });
  });

  test("a death whose save failed empties the meter on a rejoin before the save lands", async () => {
    const down = { now: true };
    const { room, join, step, field } = setup({ down, joined: () => ({ name: "A", look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, job: "warrior", combat: { ult: 0.8 } }) });
    await join("a");
    const me = field().fighters.a;
    expect(me.ult).toBe(0.8);
    const snail = field().monsters[0];
    me.hp = 1;
    field().monsters = [{ ...snail, x: me.x, z: me.z, chasing: "a", restUntil: 0, bornAt: -Infinity }];
    for (let i = 0; i < 400 && !me.dead; i++) step(1);
    expect(me.dead).toBe(true);
    room.closed("a");
    await room.settled;
    expect(room.waitingSaves).toBeGreaterThan(0);
    await join("a2", "a");
    expect(field().fighters.a.ult).toBe(0);
  });

  test("after a rejoin before a failed meter save lands, the next leaving save compares against the queued meter", async () => {
    const down = { now: false };
    const { room, join, field, saves } = setup({ down, joined: () => ({ name: "A", look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, job: "warrior" }) });
    await join("a");
    field().fighters.a.ult = 0.42;
    down.now = true;
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(room.waitingSaves).toBe(1);
    await join("a2", "a");
    expect(field().fighters.a.ult).toBe(0.42);
    down.now = false;
    field().fighters.a.ult = 0;
    await room.message("a2", JSON.stringify({ t: "leave", fled: false }));
    await room.settled;
    expect(saves.at(-1)?.claim.combat).toEqual({ ult: 0 });
  });

  test("a phone that says it knows Ultimates sees them; an older one sees plain hits and no meter", async () => {
    const { room, join, step, field, to } = setup({ joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, job: "warrior" }) });
    room.open("a");
    await room.message("a", JSON.stringify({ t: "hello", token: "ok:a", appVersion: CLASS_MIN_APP_VERSION, ultimates: true }));
    await join("b");
    field().fighters.a.ult = 1;
    await room.message("a", JSON.stringify({ t: "skill", skill: "rage", phase: "cast", aim: null }));
    step(BROADCAST_EVERY);
    const seen = (conn: string) => to(conn).flatMap((m) => (m.t === "state" ? [m] : []));
    const fighterIn = (conn: string) => seen(conn).flatMap((m) => m.fighters.filter((f) => f.id === "a")).at(-1);
    expect(seen("a").some((m) => m.events.some((e) => e.kind === "cast" && e.skill === "rage"))).toBe(true);
    expect(fighterIn("a")).toMatchObject({ ultimate: { skill: "rage" } });
    expect(seen("b").some((m) => m.events.some((e) => e.kind === "cast"))).toBe(false);
    expect(fighterIn("b")).not.toHaveProperty("ultimate");
    expect(fighterIn("b")).not.toHaveProperty("ult");
  });

  test("an Archer holding a Gale Arrow shows to an older phone as not charging", async () => {
    const { room, join, step, field, to } = setup({ joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, job: "archer" }) });
    room.open("a");
    await room.message("a", JSON.stringify({ t: "hello", token: "ok:a", appVersion: CLASS_MIN_APP_VERSION, ultimates: true }));
    await join("b");
    field().fighters.a.ult = 1;
    await room.message("a", JSON.stringify({ t: "skill", skill: "galearrow", phase: "charge", aim: null }));
    step(BROADCAST_EVERY);
    const fighterIn = (conn: string) => to(conn).flatMap((m) => (m.t === "state" ? m.fighters.filter((f) => f.id === "a") : [])).at(-1);
    expect(fighterIn("a")).toMatchObject({ charged: "galearrow" });
    expect(fighterIn("a")?.charging).not.toBeNull();
    expect(fighterIn("b")).not.toHaveProperty("charged");
    expect(fighterIn("b")?.charging).toBeNull();
  });

  test("an Archer holding a Gale Arrow shows to a phone from before class skills as not charging", async () => {
    const { room, join, step, field, to } = setup({ joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, job: "archer" }) });
    room.open("a");
    await room.message("a", JSON.stringify({ t: "hello", token: "ok:a", appVersion: CLASS_MIN_APP_VERSION, ultimates: true }));
    await join("b", "b", "2.15.0");
    field().fighters.a.ult = 1;
    await room.message("a", JSON.stringify({ t: "skill", skill: "galearrow", phase: "charge", aim: null }));
    step(BROADCAST_EVERY);
    const seen = to("b").flatMap((m) => (m.t === "state" ? m.fighters.filter((f) => f.id === "a") : [])).at(-1);
    expect(seen).toBeDefined();
    expect(seen).not.toHaveProperty("charged");
    expect(seen?.charging).toBeNull();
  });

  test("a meter the room counts as full is sent as full, not floored below it", async () => {
    const { room, step, field, to } = setup({ joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, job: "archer" }) });
    room.open("a");
    await room.message("a", JSON.stringify({ t: "hello", token: "ok:a", appVersion: CLASS_MIN_APP_VERSION, ultimates: true }));
    field().fighters.a.ult = 1 - 1e-12;
    step(BROADCAST_EVERY);
    const sentUlt = () => to("a").flatMap((m) => (m.t === "state" ? m.fighters.filter((f) => f.id === "a") : [])).at(-1)?.ult;
    expect(sentUlt()).toBe(1);
    field().fighters.a.ult = 0.999;
    step(BROADCAST_EVERY);
    expect(sentUlt()).toBe(0.99);
  });

  test("Ultimate hits reach an older phone as plain hits", () => {
    const state = { t: "state" as const, now: 0, fighters: [], monsters: [], events: [{ kind: "hit" as const, monster: 1, by: "a", damage: 5, x: 0, z: 0, at: 0, skill: "galearrow" as const }, { kind: "fizzle" as const, fighter: "a", skill: "rage" as const }] };
    expect(withoutUltimates(state).events).toEqual([{ kind: "hit", monster: 1, by: "a", damage: 5, x: 0, z: 0, at: 0 }]);
  });

  test("a dropped socket saves the running cooldowns too", async () => {
    const { room, join, step, saves } = setup({ joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 3, exp: 0, batch: 0, spoils: {}, skills: [{ id: "dash", level: 1 }] }) });
    await join("a");
    await room.message("a", JSON.stringify({ t: "skill", skill: "dash", phase: "cast", aim: { x: 1, z: 0 } }));
    step(1);
    room.closed("a");
    await room.settled;
    expect(saves.map((s) => Object.keys(s.claim.combat?.readyAt ?? {}))).toEqual([["dash"]]);
  });

  test("skills come in with the join, a cast goes through the room, and everyone sees it", async () => {
    let learned: unknown = [{ id: "dash", level: 1 }, { id: "bogus", level: 2 }];
    const { room, join, step, to, field } = setup({ joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 3, exp: 0, batch: 0, spoils: {}, skills: id === "a" ? learned : undefined }) });
    await join("a");
    await join("b");
    expect(to("a")[0]).toMatchObject({ t: "welcome", skills: [{ id: "dash", level: 1 }] });
    expect(to("b")[0]).toMatchObject({ t: "welcome", skills: [] });
    field().monsters = [];
    field().respawns = Array.from({ length: 30 }, () => Infinity);
    await room.message("a", JSON.stringify({ t: "skill", skill: "dash", phase: "cast", aim: { x: 1, z: 0 }, rewind: 100 }));
    await room.message("a", JSON.stringify({ t: "skill", skill: "fly", phase: "cast" }));
    await room.message("a", JSON.stringify({ t: "skill", skill: "dash", phase: "jump" }));
    step(BROADCAST_EVERY);
    const states = to("b").flatMap((m) => (m.t === "state" ? [m] : []));
    const events = states.flatMap((m) => m.events);
    const state = states.find((m) => m.events.some((e) => e.kind === "cast"));
    expect(events.filter((e) => e.kind === "cast")).toMatchObject([{ fighter: "a", skill: "dash" }]);
    expect(events.filter((e) => e.kind === "fizzle")).toHaveLength(0);
    const seen = state?.t === "state" ? state.fighters.find((f) => f.id === "a") : undefined;
    expect(seen?.cast).toMatchObject({ skill: "dash" });
    expect(field().fighters.a.rewind).toBe(100);

    learned = [{ id: "dash", level: 1 }, { id: "heavy", level: 1 }];
    await room.message("a", JSON.stringify({ t: "skills" }));
    await room.message("a", JSON.stringify({ t: "skills" }));
    expect(to("a").filter((m) => m.t === "skills")).toHaveLength(0);
    step(SKILLS_GAP_MS / STEP_MS);
    await new Promise((resolve) => setTimeout(resolve, 0));
    step(SKILLS_GAP_MS / STEP_MS);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(to("a").filter((m) => m.t === "skills")).toEqual([{ t: "skills", skills: [{ id: "dash", level: 1 }, { id: "heavy", level: 1 }], slots: ["dash", "heavy", null, null], potions: {} }]);
    expect(field().fighters.a.skills).toEqual([{ id: "dash", level: 1 }, { id: "heavy", level: 1 }]);
  });

  test("a saved HUD decides which skill each slot fires, and reaches the room the way a learned skill does", async () => {
    const skills = [{ id: "dash", level: 1 }, { id: "heavy", level: 1 }];
    let hud: unknown;
    const { room, join, step, to, field } = setup({ joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 3, exp: 0, batch: 0, spoils: {}, skills, hud }) });
    await join("a");
    expect(to("a")[0]).toMatchObject({ t: "welcome", slots: ["dash", "heavy", null, null] });
    field().monsters = [];
    field().respawns = Array.from({ length: 30 }, () => Infinity);
    hud = { slots: ["heavy", null, "dash", "pierce"] };
    step(SKILLS_GAP_MS / STEP_MS);
    await room.message("a", JSON.stringify({ t: "skills" }));
    const told = to("a").filter((m) => m.t === "skills");
    expect(told).toEqual([{ t: "skills", skills, slots: ["heavy", null, "dash", null], potions: {} }]);
    const firstSlot = told[0]?.t === "skills" ? told[0].slots?.[0] : undefined;
    await room.message("a", JSON.stringify({ t: "skill", skill: firstSlot, phase: "cast", aim: { x: 1, z: 0 } }));
    step(BROADCAST_EVERY);
    const casts = to("a").flatMap((m) => (m.t === "state" ? m.events : [])).filter((e) => e.kind === "cast");
    expect(casts).toMatchObject([{ fighter: "a", skill: "heavy" }]);
  });

  test("a skills refresh that Convex can't answer, or that lands after you've gone, changes nothing", async () => {
    let fail = false;
    const { room, join, step, to } = setup({ joined: (id) => {
      if (fail) throw new Error("down");
      return { name: `Sweep ${id}`, look: LOOK, level: 3, exp: 0, batch: 0, spoils: {}, skills: [{ id: "heavy", level: 1 }] };
    } });
    await join("a");
    step(SKILLS_GAP_MS / STEP_MS);
    fail = true;
    await room.message("a", JSON.stringify({ t: "skills" }));
    expect(to("a").filter((m) => m.t === "skills")).toHaveLength(0);
    fail = false;
    step(SKILLS_GAP_MS / STEP_MS);
    const asked = room.message("a", JSON.stringify({ t: "skills" }));
    room.closed("a");
    await asked;
    expect(to("a").filter((m) => m.t === "skills")).toHaveLength(0);
  });

  test("a classed player's class skills come with the join, beginner skills fizzle, and a charged Group Heal heals another player", async () => {
    const { room, join, step, to, field } = setup({
      joined: (id) =>
        id === "mage"
          ? { name: "Sweep mage", look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, skills: [{ id: "dash", level: 3 }], job: "mage", classRanks: [{ id: "groupheal", level: 1 }, { id: "fireball", level: 1 }] }
          : { name: `Sweep ${id}`, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {} },
    });
    await join("mage", "mage", CLASS_MIN_APP_VERSION);
    await join("friend", "friend", CLASS_MIN_APP_VERSION);
    // Older apps read `jobSkills` in the old ranks (rank r as 2r); `classRanks` is ranks 1 to 5.
    expect(to("mage")[0]).toMatchObject({ t: "welcome", skills: [{ id: "dash", level: 3 }], jobSkills: [{ id: "groupheal", level: 2 }], classRanks: [{ id: "groupheal", level: 1 }] });
    expect(to("friend")[0]).not.toHaveProperty("jobSkills");
    field().monsters = [];
    field().respawns = Array.from({ length: 30 }, () => Infinity);
    const mage = field().fighters.mage;
    const friend = field().fighters.friend;
    friend.x = mage.x + 1.5;
    friend.z = mage.z;
    mage.hp = 20;
    friend.hp = 30;
    await room.message("mage", JSON.stringify({ t: "skill", skill: "dash", phase: "cast", aim: { x: 1, z: 0 } }));
    await room.message("mage", JSON.stringify({ t: "skill", skill: "groupheal", phase: "charge" }));
    step(BROADCAST_EVERY);
    const charging = to("friend").flatMap((m) => (m.t === "state" ? m.fighters : [])).find((f) => f.id === "mage" && f.charging !== null);
    expect(charging).toMatchObject({ charged: "groupheal", chargedRank: 2 });
    step(1600 / STEP_MS);
    await room.message("mage", JSON.stringify({ t: "skill", skill: "groupheal", phase: "release" }));
    step(BROADCAST_EVERY);
    const events = to("friend").flatMap((m) => (m.t === "state" ? m.events : []));
    expect(events.filter((e) => e.kind === "fizzle")).toMatchObject([{ fighter: "mage", skill: "dash" }]);
    expect(events.filter((e) => e.kind === "cast")).toMatchObject([{ fighter: "mage", skill: "groupheal", size: 2.6 }]);
    expect(events.filter((e) => e.kind === "heal")).toEqual([
      { kind: "heal", fighter: "mage", by: "mage", healed: 28 },
      { kind: "heal", fighter: "friend", by: "mage", healed: 56 },
    ]);
    expect(friend.hp).toBe(86);
  });

  test("an unknown class skill or phase from a phone fizzles or is dropped, and the room carries on", async () => {
    const { room, join, step, to, field } = setup({ joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, job: "warrior", jobSkills: [{ id: "ironwall", level: 1 }] }) });
    await join("a", "a", CLASS_MIN_APP_VERSION);
    field().monsters = [];
    field().respawns = Array.from({ length: 30 }, () => Infinity);
    await room.message("a", JSON.stringify({ t: "skill", skill: "meteor", phase: "cast" }));
    await room.message("a", JSON.stringify({ t: "skill", skill: "blink", phase: "cast", aim: { x: 1, z: 0 } }));
    await room.message("a", JSON.stringify({ t: "skill", skill: "ironwall", phase: "release" }));
    step(BROADCAST_EVERY);
    await room.message("a", JSON.stringify({ t: "skill", skill: "ironwall", phase: "cast" }));
    step(BROADCAST_EVERY);
    const events = to("a").flatMap((m) => (m.t === "state" ? m.events : []));
    expect(events.filter((e) => e.kind === "fizzle").map((e) => e.kind === "fizzle" && e.skill)).toEqual(["blink", "ironwall"]);
    expect(events.filter((e) => e.kind === "cast")).toMatchObject([{ skill: "ironwall", lasts: 6300 }]);
    const seen = to("a").flatMap((m) => (m.t === "state" ? m.fighters : [])).at(-1);
    expect(seen?.wallUntil).toBe(field().fighters.a.wall?.until);
    expect(room.ticking).toBe(true);
  });

  test("phones older than 2.16.0 never see class skill ids, class fields or heals, while 2.16.0 phones see them all", async () => {
    const { room, join, step, to, field } = setup({
      joined: (id) => {
        const base = { name: `Sweep ${id}`, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {} };
        if (id === "archer") return { ...base, job: "archer", jobSkills: [{ id: "doubleshot", level: 1 }, { id: "arrowrain", level: 1 }] };
        if (id === "warrior") return { ...base, job: "warrior", jobSkills: [{ id: "ironwall", level: 1 }] };
        if (id === "mage") return { ...base, job: "mage", jobSkills: [{ id: "groupheal", level: 1 }] };
        if (id === "old") return { ...base, job: "rogue", jobSkills: [{ id: "dodge", level: 1 }] };
        return base;
      },
    });
    for (const id of ["archer", "warrior", "mage", "fresh"]) await join(id, id, CLASS_MIN_APP_VERSION);
    await join("old", "old", "2.15.6");
    expect(to("old")[0]).not.toHaveProperty("jobSkills");
    expect(to("mage")[0]).toMatchObject({ jobSkills: [{ id: "groupheal", level: 2 }], classRanks: [{ id: "groupheal", level: 1 }] });
    const spots = { archer: { x: 0, z: 0 }, mage: { x: 0, z: 3 }, warrior: { x: 0, z: -3 }, old: { x: -3, z: 0 }, fresh: { x: -3, z: 1 } };
    for (const [id, at] of Object.entries(spots)) Object.assign(field().fighters[id], at, { heading: 0 });
    field().fighters.mage.hp = 20;
    field().monsters = [{ id: 300, kind: "slime", x: 3, z: 0, heading: 0, moving: false, hp: 5000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity }];
    field().respawns = Array.from({ length: 30 }, () => Infinity);
    await room.message("archer", JSON.stringify({ t: "input", stick: null, attack: true }));
    step(1);
    await room.message("archer", JSON.stringify({ t: "input", stick: null, attack: false }));
    await room.message("warrior", JSON.stringify({ t: "skill", skill: "ironwall", phase: "cast" }));
    await room.message("mage", JSON.stringify({ t: "skill", skill: "groupheal", phase: "charge" }));
    step(1200 / STEP_MS);
    await room.message("archer", JSON.stringify({ t: "skill", skill: "doubleshot", phase: "cast" }));
    step(800 / STEP_MS);
    await room.message("archer", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "charge" }));
    step(1600 / STEP_MS);
    await room.message("mage", JSON.stringify({ t: "skill", skill: "groupheal", phase: "release" }));
    await room.message("archer", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "release" }));
    step(2600 / STEP_MS);
    const seenBy = (conn: Conn) => {
      const states = to(conn).flatMap((m) => (m.t === "state" ? [m] : []));
      return { events: states.flatMap((m) => m.events), fighters: states.flatMap((m) => m.fighters), wire: JSON.stringify(states) };
    };
    const old = seenBy("old");
    const fresh = seenBy("fresh");
    const classSkillOnWire = /"(skill|charged)":"(twinclaw|blink|groupheal|doubleshot|rollshot|arrowrain|twinstab|dodge|fanofknives|cleave|rush|ironwall)"/;
    expect(old.wire).not.toMatch(classSkillOnWire);
    expect(old.wire).not.toMatch(/"(wallUntil|charged|chargedRank|from|spot)":/);
    expect(old.events.some((e) => e.kind === "heal")).toBe(false);
    expect(old.fighters.some((f) => f.id === "mage" && f.charging !== null && f.charging !== undefined)).toBe(false);
    expect(old.events.filter((e) => e.kind === "hit" && e.by === "archer").length).toBeGreaterThanOrEqual(3);
    expect(fresh.wire).toMatch(classSkillOnWire);
    expect(fresh.events.filter((e) => e.kind === "hit" && e.by === "archer" && e.from !== undefined).length).toBeGreaterThanOrEqual(3);
    expect(fresh.events.filter((e) => e.kind === "hit" && e.skill === "doubleshot")).toHaveLength(2);
    expect(fresh.events.filter((e) => e.kind === "cast").map((e) => e.kind === "cast" && e.skill)).toEqual(expect.arrayContaining(["ironwall", "doubleshot", "groupheal", "arrowrain"]));
    expect(fresh.events.find((e) => e.kind === "cast" && e.skill === "arrowrain")).toHaveProperty("spot");
    expect(fresh.events.filter((e) => e.kind === "heal")).toMatchObject([{ fighter: "mage", by: "mage" }]);
    expect(fresh.fighters.some((f) => f.id === "mage" && f.charged === "groupheal")).toBe(true);
    expect(fresh.fighters.some((f) => f.id === "warrior" && f.wallUntil !== undefined)).toBe(true);
  });

  test("an Arrow Rain released with the stick pushed falls where the stick aims; a phone that doesn't say so keeps its lock", async () => {
    const { room, join, step, to, field } = setup({
      joined: (id) => ({ name: `Sweep ${id}`, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, job: "archer", jobSkills: [{ id: "arrowrain", level: 1 }] }),
    });
    await join("new", "new", CLASS_MIN_APP_VERSION);
    await join("old", "old", CLASS_MIN_APP_VERSION);
    Object.assign(field().fighters.new, { x: 0, z: 0, heading: 0 });
    Object.assign(field().fighters.old, { x: 0, z: -4, heading: 0 });
    field().monsters = [{ id: 300, kind: "slime", x: 3, z: 0, heading: 0, moving: false, hp: 5000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity }];
    field().respawns = Array.from({ length: 30 }, () => Infinity);
    for (const id of ["new", "old"]) {
      await room.message(id, JSON.stringify({ t: "lock", monster: 300 }));
      await room.message(id, JSON.stringify({ t: "skill", skill: "arrowrain", phase: "charge" }));
    }
    step(400 / STEP_MS);
    await room.message("new", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "release", aim: { x: -0.5, z: 0 }, steered: true }));
    await room.message("old", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "release", aim: { x: 3, z: 4 } }));
    step(1);
    const casts = to("new").flatMap((m) => (m.t === "state" ? m.events : [])).flatMap((e) => (e.kind === "cast" && e.skill === "arrowrain" ? [e] : []));
    const spotOf = (fighter: string) => casts.find((e) => e.fighter === fighter)?.spot;
    expect(spotOf("new")?.x).toBeCloseTo(-JOB_BASICS.archer.reach, 5);
    expect(spotOf("new")?.z).toBeCloseTo(0, 5);
    expect(spotOf("old")).toEqual({ x: 3, z: 0 });
  });

  test("an Arrow Rain release that sends its spot lands there, clamped to reach in the room; a lock still wins", async () => {
    const { room, join, step, to, field } = setup({
      joined: (id) => ({ name: `Aim ${id}`, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, job: "archer", jobSkills: [{ id: "arrowrain", level: 1 }] }),
    });
    await join("near", "near", CLASS_MIN_APP_VERSION);
    await join("far", "far", CLASS_MIN_APP_VERSION);
    await join("locked", "locked", CLASS_MIN_APP_VERSION);
    Object.assign(field().fighters.near, { x: 0, z: 0, heading: 0 });
    Object.assign(field().fighters.far, { x: 0, z: -4, heading: 0 });
    Object.assign(field().fighters.locked, { x: 0, z: 4, heading: 0 });
    field().monsters = [{ id: 301, kind: "slime", x: 3, z: 4, heading: 0, moving: false, hp: 5000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity }];
    field().respawns = Array.from({ length: 30 }, () => Infinity);
    await room.message("locked", JSON.stringify({ t: "lock", monster: 301 }));
    for (const id of ["near", "far", "locked"]) await room.message(id, JSON.stringify({ t: "skill", skill: "arrowrain", phase: "charge" }));
    step(400 / STEP_MS);
    await room.message("near", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "release", aim: { x: 1.5, z: 0 }, steered: true, spot: { x: 1.5, z: 0 } }));
    await room.message("far", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "release", aim: { x: -30, z: 0 }, steered: true, spot: { x: -30, z: 0 } }));
    await room.message("locked", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "release", aim: { x: 0, z: 1 }, steered: true, spot: { x: 0, z: 1 } }));
    step(1);
    const casts = to("near").flatMap((m) => (m.t === "state" ? m.events : [])).flatMap((e) => (e.kind === "cast" && e.skill === "arrowrain" ? [e] : []));
    const spotOf = (fighter: string) => casts.find((e) => e.fighter === fighter)?.spot;
    expect(spotOf("near")).toEqual({ x: 1.5, z: 0 });
    expect(spotOf("far")?.x).toBeCloseTo(-JOB_BASICS.archer.reach, 5);
    expect(spotOf("far")?.z).toBeCloseTo(-4, 5);
    expect(spotOf("locked")).toEqual({ x: 3, z: 4 });
  });

  test("a Pierce release carries the phone's hold: a short one lunges less far; a phone that sends none still needs the full charge", async () => {
    const { room, join, step, to, field } = setup({
      joined: (id) => ({ name: `Pierce ${id}`, look: LOOK, level: 5, exp: 0, batch: 0, spoils: {}, skills: [{ id: "pierce", level: 1 }] }),
    });
    await join("new", "new", CLASS_MIN_APP_VERSION);
    await join("old", "old", CLASS_MIN_APP_VERSION);
    Object.assign(field().fighters.new, { x: 0, z: 0, heading: 0 });
    Object.assign(field().fighters.old, { x: 0, z: -6, heading: 0 });
    field().monsters = [];
    field().respawns = Array.from({ length: 30 }, () => Infinity);
    for (const id of ["new", "old"]) await room.message(id, JSON.stringify({ t: "skill", skill: "pierce", phase: "charge" }));
    step(400 / STEP_MS);
    await room.message("new", JSON.stringify({ t: "skill", skill: "pierce", phase: "release", aim: { x: 1, z: 0 }, heldMs: 450 }));
    await room.message("old", JSON.stringify({ t: "skill", skill: "pierce", phase: "release", aim: { x: 1, z: 0 } }));
    step(1);
    const events = to("new").flatMap((m) => (m.t === "state" ? m.events : []));
    const cast = events.find((e) => e.kind === "cast" && e.fighter === "new");
    expect(cast?.kind === "cast" ? cast.to?.x : undefined).toBeCloseTo(2.8, 5);
    expect(events.some((e) => e.kind === "fizzle" && e.fighter === "old")).toBe(true);
  });

  test("a phone older than classes is sent a fourth skill's burst as a plain hit too, its burst and where from gone (CodeRabbit on #1025)", () => {
    const burst = { kind: "hit" as const, monster: 7, by: "a", damage: 30, x: 1, z: 2, at: 1, skill: "chainreaction" as const, burst: 1.5, burstFrom: { x: 0, z: 2 }, pushedFrom: { x: 0, z: 2 } };
    const state: Extract<ServerMessage, { t: "state" }> = { t: "state", now: 1, fighters: [], monsters: [], events: [burst] };
    const plain = { kind: "hit", monster: 7, by: "a", damage: 30, x: 1, z: 2, at: 1, pushedFrom: { x: 0, z: 2 } };
    // The room says from each phone's hello whether it knows upgrades at all (`canDraw`), as here.
    const before = (version: string | undefined, capability: Parameters<typeof supports>[1]) => capability !== "upgrades" && supports(version, capability);
    const knows = (version: string | undefined, capability: Parameters<typeof supports>[1]) => capability === "upgrades" || supports(version, capability);
    expect(filterStateFor("2.15.6", state, new Map(), before).events).toEqual([plain]);
    expect(filterStateFor(CLASS_MIN_APP_VERSION, state, new Map(), knows, 9).events).toEqual([plain]);
    expect(filterStateFor(CLASS_MIN_APP_VERSION, state, new Map(), knows, 10).events).toEqual([burst]);
  });

  test("a phone older than classes sees an archer's arrow with no target as a plain miss, and no loosed shots", () => {
    const miss = { kind: "miss" as const, fighter: "a", from: { x: 0, z: 0 }, to: { x: 0, z: 6.5 } };
    const shot = { kind: "shot" as const, fighter: "a", skill: "doubleshot" as const, from: { x: 0, z: 0 }, to: { x: 6.5, z: 0 } };
    const plain = { kind: "miss" as const, fighter: "b" };
    const state: Extract<ServerMessage, { t: "state" }> = { t: "state", now: 1, fighters: [], monsters: [], events: [miss, shot, plain] };
    expect(filterStateFor("2.15.6", state, new Map()).events).toEqual([{ kind: "miss", fighter: "a" }, plain]);
    expect(filterStateFor(CLASS_MIN_APP_VERSION, state, new Map()).events).toEqual(state.events);
  });

  describe("the phone and the room stay in step (Daniel, 5 Dec)", () => {
    const press = (attack: boolean) => JSON.stringify({ t: "input", stick: null, attack });
    const swingsOf = (messages: ServerMessage[], id: string) =>
      messages.flatMap((m) => (m.t === "state" ? m.events : [])).filter((e) => (e.kind === "hit" && e.by === id && !e.skill) || (e.kind === "miss" && e.fighter === id));
    const rejoin = async (room: PlainsRoom<Conn>, conn: Conn, userId: string, back: boolean) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${userId}`, ...(back ? { back: true } : {}) }));
    };

    test("bumped onto a gate, then back after a dropped socket: the gate still doesn't take you until you step on it yourself", async () => {
      const { room, join, step, field, to } = setup();
      await join("a");
      // Keeps the room's field going while a is away.
      await join("b");
      const f = field();
      const snail = { ...f.monsters[0], hp: 100, restUntil: Infinity, bornAt: -Infinity, chasing: null, wanderTo: null };
      f.respawns = Array.from({ length: 20 }, () => Infinity);
      const pad = PLAINS.plains1.portals[0];
      Object.assign(f.fighters.a, { x: pad.x + 1.2, z: pad.z, guardUntil: 0 });
      f.monsters = [{ ...snail, x: pad.x + 1.5, z: pad.z }];
      step(1);
      f.monsters = [];
      step(6);
      expect(portalAt("plains1", f.fighters.a)?.to).toBe("garden");
      room.closed("a");
      await rejoin(room, "a2", "a", true);
      const trips = () => to("a2").flatMap((m) => (m.t === "state" ? m.events.filter((e) => e.kind === "portal") : []));
      expect(portalAt("plains1", field().fighters.a)?.to).toBe("garden");
      step((2 * PORTAL_STAND_MS) / STEP_MS);
      expect(trips()).toEqual([]);
      await room.message("a2", JSON.stringify({ t: "input", stick: { x: -1, z: 0 }, attack: false }));
      step(1);
      await room.message("a2", JSON.stringify({ t: "input", stick: null, attack: false }));
      step(PORTAL_STAND_MS / STEP_MS + 1);
      expect(trips()).toEqual([{ kind: "portal", fighter: "a", to: "garden" }]);
    });

    // The phone's own rule (usePlainsRoom.ts): it travels only when the message that says `portal` has you on a gate.
    test.each(PLAINS.outpost.portals.map((gate) => gate.to))("standing anywhere on the rim of The Outpost's gate to %s, the phone travels on the first bar or is shown none", async (gateTo) => {
      const { join, step, field, sent } = setup({ map: "outpost" });
      await join("a");
      const gate = PLAINS.outpost.portals.find((portal) => portal.to === gateTo);
      if (!gate) throw new Error(`no gate to ${gateTo}`);
      const seen = { travelled: 0, noBar: 0, stuck: [] as string[] };
      for (let spot = 0; spot < 720; spot++) {
        const reach = 0.794 + (spot % 12) / 1000;
        const at = { x: gate.x + Math.sin(spot) * reach, z: gate.z + Math.cos(spot) * reach };
        Object.assign(field().fighters.a, { ...at, portalSince: null, shoved: false });
        const before = sent.length;
        step(PORTAL_STAND_MS / STEP_MS + BROADCAST_EVERY);
        const states = sent.slice(before).flatMap(({ message }) => (message.t === "state" && isWhole(message) ? [message] : []));
        const travels = states.some((state) => state.events.some((e) => e.kind === "portal") && state.fighters.some((f) => portalAt("outpost", f) !== null));
        const bar = states.some((state) => state.fighters.some((f) => f.portalSince !== null));
        if (travels) seen.travelled += 1;
        else if (bar) seen.stuck.push(`${at.x}, ${at.z}`);
        else seen.noBar += 1;
      }
      expect(seen.stuck).toEqual([]);
      expect(seen.travelled).toBeGreaterThan(100);
      expect(seen.noBar).toBeGreaterThan(100);
    });

    test("a tap whose press and release reach the room inside one step is still a swing", async () => {
      const { room, join, step, to } = setup();
      await join("a");
      step(2);
      for (let i = 0; i < 5; i++) {
        await room.message("a", press(true));
        await room.message("a", press(false));
        step(SWING_MS / STEP_MS + 2);
      }
      expect(swingsOf(to("a"), "a")).toHaveLength(5);
    });

    test("a tap that sat in a stalled link isn't swung when the backlog arrives; one sent on time after it is", async () => {
      const { room, join, step, to } = setup();
      await join("a");
      step(2);
      // The phone's clock runs 5 s ahead of the room's; its messages usually take 40 ms.
      const at = (sentAgo: number) => 1_000_000 + 2 * STEP_MS + 5000 - 40 - sentAgo;
      const tap = async (sentAgo: number) => {
        await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true, at: at(sentAgo + 80) }));
        await room.message("a", JSON.stringify({ t: "input", stick: null, attack: false, at: at(sentAgo) }));
      };
      await room.message("a", JSON.stringify({ t: "ping", at: at(0) }));
      // Sent three seconds ago, here only now.
      await tap(3000);
      step(SWING_MS / STEP_MS + 2);
      expect(swingsOf(to("a"), "a")).toHaveLength(0);
      // A little late is still a swing: mobile data bunches messages by a few hundred ms all the time.
      await tap((SWING_MS / STEP_MS + 2) * -STEP_MS + 300);
      step(SWING_MS / STEP_MS + 2);
      expect(swingsOf(to("a"), "a")).toHaveLength(1);
      expect(STALE_PRESS_MS).toBeGreaterThan(300);
    });

    test("a press in the last moments of a swing starts the next one; an earlier press doesn't", async () => {
      const { room, join, step, to } = setup();
      await join("a");
      step(2);
      await room.message("a", press(true));
      step(1);
      await room.message("a", press(false));
      // 100 ms before that swing ends: kept until it does.
      step((SWING_MS - 100) / STEP_MS - 1);
      await room.message("a", press(true));
      await room.message("a", press(false));
      step(SWING_MS / STEP_MS + 2);
      expect(swingsOf(to("a"), "a")).toHaveLength(2);
      // Half a second before the end is a mash the phone ignores too.
      await room.message("a", press(true));
      step(1);
      await room.message("a", press(false));
      step((SWING_MS - 500) / STEP_MS - 1);
      expect(500).toBeGreaterThan(PRESS_KEEP_MS + 150);
      await room.message("a", press(true));
      await room.message("a", press(false));
      step(SWING_MS / STEP_MS + 2);
      expect(swingsOf(to("a"), "a")).toHaveLength(3);
    });

    test("a phone whose socket drops comes back to the same snails, as hurt as it left them, where it stood", async () => {
      const { room, join, step, field, to } = setup();
      await join("a");
      step(30);
      const hurt = field().monsters[0];
      hurt.hp = 5;
      Object.assign(field().fighters.a, { x: 3, z: 2, heading: 1 });
      step(1);
      const ids = field().monsters.map((m) => m.id);
      room.closed("a");
      expect(room.ticking).toBe(true);
      step(20);
      await rejoin(room, "a2", "a", true);
      expect(to("a2")[0]).toMatchObject({ t: "welcome", you: "a" });
      expect(field().monsters.map((m) => m.id)).toEqual(ids);
      expect(field().monsters.find((m) => m.id === hurt.id)?.hp).toBe(5);
      expect(field().fighters.a).toMatchObject({ x: 3, z: 2, heading: 1 });
    });

    test("the same person's new socket taking over one the room still thought open keeps the field and the place too", async () => {
      const { room, join, step, field, closed } = setup();
      await join("a");
      step(30);
      field().monsters[0].hp = 5;
      const id = field().monsters[0].id;
      Object.assign(field().fighters.a, { x: 3, z: 2 });
      step(1);
      await rejoin(room, "a2", "a", true);
      expect(closed).toEqual([{ conn: "a", reason: "replaced" }]);
      expect(field().monsters.find((m) => m.id === id)?.hp).toBe(5);
      expect(field().fighters.a).toMatchObject({ x: 3, z: 2 });
    });

    test("a phone that doesn't say it's back, or comes back as someone else did, arrives at the gate; the field is still kept", async () => {
      const { room, join, step, field } = setup();
      await join("a");
      step(30);
      field().monsters[0].hp = 5;
      const id = field().monsters[0].id;
      Object.assign(field().fighters.a, { x: 3, z: 2 });
      step(1);
      room.closed("a");
      await rejoin(room, "a2", "a", false);
      const gate = arrivalSpot("plains1", undefined);
      expect(field().fighters.a).toMatchObject({ x: gate.x, z: gate.z });
      expect(field().monsters.find((m) => m.id === id)?.hp).toBe(5);
      // The place was used up by that hello: a later "back" finds nothing to go back to.
      await room.message("a2", JSON.stringify({ t: "leave", fled: false }));
      await rejoin(room, "a3", "a", true);
      expect(field().fighters.a).toMatchObject({ x: gate.x, z: gate.z });
    });

    test("a dropped phone that never comes back is forgotten, and the empty room sleeps", async () => {
      const { room, join, step, timers } = setup();
      await join("a");
      step(30);
      room.closed("a");
      step(KEEP_LOST_MS / STEP_MS - 1);
      expect(room.ticking).toBe(true);
      expect(room.current).not.toBeNull();
      step(1);
      expect(room.ticking).toBe(false);
      expect(timers.size).toBe(0);
      expect(room.current).toBeNull();
    });

    test("a fighter killed before its socket dropped arrives at the gate as after any death", async () => {
      const { room, join, step, field } = setup();
      await join("a");
      step(30);
      Object.assign(field().fighters.a, { x: 3, z: 2, dead: true });
      room.closed("a");
      await rejoin(room, "a2", "a", true);
      const gate = arrivalSpot("plains1", undefined);
      expect(field().fighters.a).toMatchObject({ x: gate.x, z: gate.z, dead: false });
    });

    test("a phone the room hasn't heard from stops walking and swinging blind, and bumps don't hurt it until it's back", async () => {
      const { room, join, step, field, quiet } = setup();
      await join("a");
      step(30);
      const me = field().fighters.a;
      Object.assign(me, { x: 0, z: 0 });
      field().monsters = field().monsters.slice(0, 1);
      field().respawns = Array.from({ length: 30 }, () => Infinity);
      const snail = field().monsters[0];
      Object.assign(snail, { x: 6, z: 6, chasing: null, wanderTo: null, restUntil: Infinity });
      await room.message("a", JSON.stringify({ t: "input", stick: { x: 1, z: 0 }, attack: true }));
      quiet.add("a");
      step(AWAY_MS / STEP_MS - 2);
      expect(me.away).toBe(false);
      expect(me.x).toBeGreaterThan(0);
      step(4);
      expect(me.away).toBe(true);
      // What it was last told is kept, not acted on.
      expect(me.input).toEqual({ stick: { x: 1, z: 0 }, walkTo: null, attack: true });
      step(SWING_MS / STEP_MS);
      const stood = { x: me.x, z: me.z };
      const hp = me.hp;
      Object.assign(snail, { x: me.x, z: me.z });
      step((2 * TOUCH_TRUST_MS) / STEP_MS);
      expect({ x: me.x, z: me.z }).toEqual(stood);
      expect(me.swingAt).toBeNull();
      expect(me.hp).toBe(hp);
      // Heard again, from a ping alone (its phone may never have known it was away): the snail on top of it counts
      // from now, and it carries on walking and swinging with the stick and attack it had (Greptile on #774).
      quiet.delete("a");
      await room.message("a", JSON.stringify({ t: "ping", at: 1 }));
      step(1);
      expect(me.away).toBe(false);
      step(TOUCH_TRUST_MS / STEP_MS + 1);
      expect(me.hp).toBeLessThan(hp);
      expect(me.swingAt).not.toBeNull();
      step(2000 / STEP_MS);
      expect(me.x).toBeGreaterThan(stood.x + 1);
    });

    test("going away drops a tap-to-walk target, a kept press and an unlanded swing; a knockback under way finishes", async () => {
      const { room, join, step, field, quiet } = setup();
      await join("a");
      step(30);
      field().monsters = [];
      field().respawns = Array.from({ length: 30 }, () => Infinity);
      const me = field().fighters.a;
      Object.assign(me, { x: 0, z: 0 });
      await room.message("a", JSON.stringify({ t: "walk", to: { x: 8, z: 0 } }));
      quiet.add("a");
      step(AWAY_MS / STEP_MS - 2);
      expect(me.away).toBe(false);
      // The step that marks it away: a swing just started, a press kept and a knockback sliding.
      Object.assign(me, { swingAt: field().now, swingLanded: false, pressedAt: field().now, push: { x: 0, z: 1, speed: 5, left: 1, wait: 0 } });
      const z = me.z;
      step(3);
      expect(me.away).toBe(true);
      expect(me.input.walkTo).toBeNull();
      expect(me.swingAt).toBeNull();
      expect(me.pressedAt).toBeNull();
      expect(me.z).toBeGreaterThan(z);
    });
  });

  test("room paths name a map in the fields and a copy from 1", () => {
    expect(roomPath("plains1", 2)).toBe("/rooms/plains1/2");
    expect(parseRoomPath("/rooms/plains1/2")).toEqual({ map: "plains1", copy: 2 });
    expect(parseRoomPath("/rooms/plains1/0")).toBeNull();
    expect(parseRoomPath(`/rooms/plains1/${MAX_COPY}`)).toEqual({ map: "plains1", copy: MAX_COPY });
    expect(parseRoomPath(`/rooms/plains1/${MAX_COPY + 1}`)).toBeNull();
    expect(parseRoomPath("/rooms/plains1/999")).toBeNull();
    expect(parseRoomPath("/rooms/beach/1")).toBeNull();
    expect(roomPath("forest1", 1)).toBe("/rooms/forest1/1");
    expect(parseRoomPath("/rooms/forest1/1")).toEqual({ map: "forest1", copy: 1 });
    expect(parseRoomPath("/elsewhere")).toBeNull();
  });

  describe("claiming quests at the signpost", () => {
    const sign = PLAINS.plains1.signpost ?? { x: 0, z: 0 };

    test("refuses claims away from the signpost, for another map's quest, or before the quest is ready", async () => {
      const { room, join, field, claims, to } = setup({
        joined: () => ({ name: "Anna", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, quests: { "snail-trouble": { kills: 12, acceptedAt: 1 } } }),
        claimed: () => ({ level: 1, exp: 8, coins: 3, expGained: 8, levelled: false }),
      });
      await join("a");
      Object.assign(field().fighters.a, { x: sign.x + SIGNPOST_REACH + 1, z: sign.z });
      await room.message("a", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      expect(claims).toHaveLength(0);
      expect(to("a").at(-1)).toEqual({ t: "claimed", quest: "snail-trouble", ok: false });

      Object.assign(field().fighters.a, { x: sign.x, z: sign.z });
      await room.message("a", JSON.stringify({ t: "claim", quest: "feeling-blue" }));
      expect(claims).toHaveLength(0);
      expect(to("a").at(-1)).toEqual({ t: "claimed", quest: "feeling-blue", ok: false });

      await room.message("a", JSON.stringify({ t: "claim", quest: "not-a-quest" }));
      expect(claims).toHaveLength(0);
      expect(to("a").at(-1)).toEqual({ t: "claimed", quest: "not-a-quest", ok: false });
    });

    test("refuses when the quest is not ready yet", async () => {
      const { room, join, field, claims, to } = setup({
        joined: () => ({ name: "Anna", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, quests: { "snail-trouble": { kills: 11, acceptedAt: 1 } } }),
        claimed: () => ({ level: 1, exp: 8, coins: 3, expGained: 8, levelled: false }),
      });
      await join("a");
      Object.assign(field().fighters.a, { x: sign.x, z: sign.z });
      await room.message("a", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      expect(claims).toHaveLength(0);
      expect(to("a").at(-1)).toEqual({ t: "claimed", quest: "snail-trouble", ok: false });
    });

    test("at the signpost, pays a ready quest, applies the new level and EXP, fills HP and broadcasts a level up", async () => {
      const { room, join, step, field, claims, to } = setup({
        joined: () => ({ name: "Anna", look: LOOK, level: 1, exp: 75, hp: 20, batch: 0, spoils: {}, quests: { "snail-trouble": { kills: 12, acceptedAt: 1 } } }),
        claimed: () => ({
          level: 2,
          exp: 3,
          coins: 3,
          expGained: 8,
          levelled: true,
          quests: { "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 2000 } },
        }),
      });
      await join("a");
      await join("b");
      const me = field().fighters.a;
      Object.assign(me, { x: sign.x + 1, z: sign.z, hp: 20 });
      await room.message("a", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      expect(claims).toEqual([{ userId: "a", map: "plains1", quest: "snail-trouble" }]);
      expect(me).toMatchObject({ level: 2, exp: 3, hp: maxHp(2) });
      expect(to("a").at(-1)).toEqual({ t: "claimed", quest: "snail-trouble", ok: true, coins: 3, exp: 8, level: 2 });
      step(1);
      const statesForB = to("b").filter((m): m is Extract<WholeServerMessage, { t: "state" }> => m.t === "state");
      expect(statesForB.some((s) => s.events.some((e) => e.kind === "level" && e.fighter === "a" && e.level === 2))).toBe(true);
      await room.message("a", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      expect(claims).toHaveLength(1);
      expect(to("a").at(-1)).toEqual({ t: "claimed", quest: "snail-trouble", ok: false });
    });

    test("refuses when Convex refuses or fails the claim", async () => {
      let reply: "refuse" | "throw" = "refuse";
      const { room, join, field, claims, to } = setup({
        joined: () => ({ name: "Anna", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, quests: { "snail-trouble": { kills: 12, acceptedAt: 1 } } }),
        claimed: () => {
          if (reply === "throw") throw new Error("down");
          return null;
        },
      });
      await join("a");
      Object.assign(field().fighters.a, { x: sign.x, z: sign.z });
      await room.message("a", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      expect(to("a").at(-1)).toEqual({ t: "claimed", quest: "snail-trouble", ok: false });
      reply = "throw";
      await room.message("a", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      expect(claims).toHaveLength(2);
      expect(to("a").at(-1)).toEqual({ t: "claimed", quest: "snail-trouble", ok: false });
    });

    test("refuses when the fighter walks off the signpost before the claim goes out", async () => {
      const { room, join, field, claims, to } = setup({
        joined: () => ({ name: "Anna", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, quests: { "snail-trouble": { kills: 12, acceptedAt: 1 } } }),
        claimed: () => ({ level: 1, exp: 8, coins: 3, expGained: 8, levelled: false }),
      });
      await join("a");
      const me = field().fighters.a;
      Object.assign(me, { x: sign.x, z: sign.z });
      const claiming = room.message("a", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      Object.assign(me, { x: sign.x + SIGNPOST_REACH + 1 });
      await claiming;
      expect(claims).toHaveLength(0);
      expect(to("a").at(-1)).toEqual({ t: "claimed", quest: "snail-trouble", ok: false });
    });

    test("sends nothing when the player leaves while the claim is out", async () => {
      let leave = (): void => undefined;
      const { room, join, field, claims, to } = setup({
        joined: () => ({ name: "Anna", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, quests: { "snail-trouble": { kills: 12, acceptedAt: 1 } } }),
        claimed: () => {
          leave();
          return { level: 1, exp: 8, coins: 3, expGained: 8, levelled: false };
        },
      });
      await join("a");
      Object.assign(field().fighters.a, { x: sign.x, z: sign.z });
      leave = () => room.closed("a");
      const sent = to("a").length;
      await room.message("a", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      expect(claims).toHaveLength(1);
      expect(to("a")).toHaveLength(sent);

      await join("b");
      Object.assign(field().fighters.b, { x: sign.x, z: sign.z });
      const claiming = room.message("b", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      const sentB = to("b").length;
      room.closed("b");
      await claiming;
      expect(claims).toHaveLength(1);
      expect(to("b")).toHaveLength(sentB);
    });

    test("a save queued while a levelling claim is out does not write back the HP from before the refill", async () => {
      let leave = (): void => undefined;
      const { room, join, field, saves, to } = setup({
        joined: () => ({ name: "Anna", look: LOOK, level: 1, exp: 75, hp: 20, batch: 0, spoils: {}, quests: { "snail-trouble": { kills: 12, acceptedAt: 1 } } }),
        claimed: () => {
          leave();
          return { level: 2, exp: 3, coins: 3, expGained: 8, levelled: true };
        },
      });
      await join("a");
      Object.assign(field().fighters.a, { x: sign.x, z: sign.z, hp: 15 });
      leave = () => room.closed("a");
      const sent = to("a").length;
      await room.message("a", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      await Promise.resolve();
      expect(to("a")).toHaveLength(sent);
      expect(saves).toHaveLength(1);
      expect(saves[0].claim.hp).toBeUndefined();
    });

    test("a reply without quests still marks the quest claimed in the room", async () => {
      const { room, join, field, claims, to } = setup({
        joined: () => ({ name: "Anna", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, quests: { "snail-trouble": { kills: 12, acceptedAt: 1 } } }),
        claimed: () => ({ level: 1, exp: 8, coins: 3, expGained: 8, levelled: false }),
      });
      await join("a");
      Object.assign(field().fighters.a, { x: sign.x, z: sign.z });
      await room.message("a", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      expect(to("a").at(-1)).toEqual({ t: "claimed", quest: "snail-trouble", ok: true, coins: 3, exp: 8, level: 1 });
      await room.message("a", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      expect(claims).toHaveLength(1);
      expect(to("a").at(-1)).toEqual({ t: "claimed", quest: "snail-trouble", ok: false });
    });

    test("flushes pending kills before claiming so a freshly finished quest claims immediately", async () => {
      const { room, join, step, field, saves, claims, to } = setup({
        joined: () => ({ name: "Anna", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, quests: { "snail-trouble": { kills: 11, acceptedAt: 1 } } }),
        savedQuests: (claim) => ({ "snail-trouble": { kills: Math.min(12, 11 + claim.kills), acceptedAt: 1 } }),
        claimed: () => ({ level: 1, exp: 10, coins: 3, expGained: 8, levelled: false, quests: { "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 2 } } }),
      });
      await join("a");
      step(25);
      const me = field().fighters.a;
      Object.assign(me, { x: sign.x, z: sign.z, heading: Math.PI / 2 });
      field().monsters = field().monsters.slice(0, 1);
      field().respawns = Array.from({ length: 20 }, () => Infinity);
      Object.assign(field().monsters[0], { x: sign.x + 0.8, z: sign.z, hp: 1, bornAt: 0, restUntil: Infinity });
      await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true }));
      step(Math.ceil((HIT_AT_MS + STEP_MS) / STEP_MS));
      await room.message("a", JSON.stringify({ t: "input", stick: null, attack: false }));
      expect(saves).toHaveLength(0);
      await room.message("a", JSON.stringify({ t: "claim", quest: "snail-trouble" }));
      expect(saves).toHaveLength(1);
      expect(claims).toHaveLength(1);
      expect(to("a").at(-1)).toEqual({ t: "claimed", quest: "snail-trouble", ok: true, coins: 3, exp: 8, level: 1 });
    });

    test("other players see the fighter hold facing through a swing after a locked kill", async () => {
      const { room, join, step, field, to } = setup();
      await join("a");
      await join("b");
      step(25);
      const me = field().fighters.a;
      Object.assign(me, { x: 0, z: 0, heading: -Math.PI / 2 });
      field().monsters = field().monsters.slice(0, 1);
      field().respawns = Array.from({ length: 20 }, () => Infinity);
      const snail = field().monsters[0];
      Object.assign(snail, { x: 1, z: 0, hp: 1, bornAt: 0, restUntil: Infinity });
      await room.message("a", JSON.stringify({ t: "lock", monster: snail.id }));
      await room.message("a", JSON.stringify({ t: "input", stick: { x: -1, z: 0 }, attack: true }));
      step(1);
      await room.message("a", JSON.stringify({ t: "input", stick: { x: -1, z: 0 }, attack: false }));
      step(HIT_AT_MS / STEP_MS + 2);
      const midSwing = to("b").filter((m): m is Extract<WholeServerMessage, { t: "state" }> => m.t === "state").at(-1);
      const seenMid = midSwing?.fighters.find((f) => f.id === "a");
      expect(seenMid?.swingAt).not.toBeNull();
      expect(seenMid?.heading).toBeCloseTo(Math.PI / 2, 1);
      step(SWING_MS / STEP_MS);
      const afterSwing = to("b").filter((m): m is Extract<WholeServerMessage, { t: "state" }> => m.t === "state").at(-1);
      const seenAfter = afterSwing?.fighters.find((f) => f.id === "a");
      expect(seenAfter?.swingAt).toBeNull();
      expect(seenAfter?.heading).toBeCloseTo(-Math.PI / 2, 1);
    });
  });

  describe("apps before classes and signpost claims", () => {
    const settle = async () => {
      for (let i = 0; i < 10; i++) await new Promise((done) => setTimeout(done, 0));
    };
    const ready = { "snail-trouble": { kills: 12, acceptedAt: 1 } };

    test("the room claims a ready quest for an app that can't, once, and leaves a current app to claim at the signpost", async () => {
      const { join, claims } = setup({
        joined: () => ({ name: "Anna", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, quests: ready }),
        claimed: () => ({ level: 1, exp: 8, coins: 3, expGained: 8, levelled: false, quests: { "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 2 } } }),
      });
      await join("old", "old", "2.15.6");
      await join("fresh", "fresh", CLASS_MIN_APP_VERSION);
      await settle();
      expect(claims).toEqual([{ userId: "old", map: "plains1", quest: "snail-trouble" }]);
    });

    test("the room claims for an app that can't when a save finishes the quest, and only once", async () => {
      const { room, join, step, field, claims } = setup({
        joined: () => ({ name: "Anna", look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, quests: { "snail-trouble": { kills: 11, acceptedAt: 1 } } }),
        savedQuests: (claim) => (claims.length > 0 ? { "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 2 } } : { "snail-trouble": { kills: Math.min(12, 11 + claim.kills), acceptedAt: 1 } }),
        claimed: () => ({ level: 1, exp: 8, coins: 3, expGained: 8, levelled: false, quests: { "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 2 } } }),
      });
      await join("a", "a", "2.15.6");
      step(25);
      const me = field().fighters.a;
      Object.assign(me, { x: 0, z: 0, heading: Math.PI / 2 });
      field().monsters = field().monsters.slice(0, 1);
      field().respawns = Array.from({ length: 20 }, () => Infinity);
      Object.assign(field().monsters[0], { x: 0.8, z: 0, hp: 1, bornAt: 0, restUntil: Infinity });
      await room.message("a", JSON.stringify({ t: "input", stick: null, attack: true }));
      step(Math.ceil((HIT_AT_MS + STEP_MS) / STEP_MS));
      await room.message("a", JSON.stringify({ t: "input", stick: null, attack: false }));
      expect(claims).toHaveLength(0);
      step(Math.ceil(60_000 / STEP_MS) + 1);
      await settle();
      expect(claims).toEqual([{ userId: "a", map: "plains1", quest: "snail-trouble" }]);
      step(Math.ceil(60_000 / STEP_MS) + 1);
      await settle();
      expect(claims).toHaveLength(1);
    });

    test("an app before classes plays a classed account as a beginner, without class speed or skills", async () => {
      const { join, field, to } = setup({
        joined: () => ({ name: "Rogue A", look: LOOK, level: 12, exp: 0, batch: 0, spoils: {}, job: "rogue", jobSkills: [{ id: "twin-claw", level: 1 }] }),
      });
      await join("old", "old", "2.15.6");
      await join("fresh", "fresh", CLASS_MIN_APP_VERSION);
      expect(field().fighters.old.job).toBeUndefined();
      expect(field().fighters.old.hp).toBe(maxHp(12));
      expect(field().fighters.fresh.job).toBe("rogue");
      const welcomeOf = (conn: Conn) => to(conn).find((m): m is Extract<ServerMessage, { t: "welcome" }> => m.t === "welcome");
      expect(welcomeOf("old")?.jobSkills).toBeUndefined();
      expect(welcomeOf("fresh")?.jobSkills).toBeDefined();
    });
  });

  describe("classes in the room", () => {
    test("join accepts Joined with and without job, and SentFighter carries job", async () => {
      const { join, step, field, to } = setup({
        joined: (id) =>
          id === "a"
            ? { name: "Warrior A", look: LOOK, level: 10, exp: 0, batch: 1, spoils: {}, job: "warrior", jobSkills: [], jobSince: 900_000 }
            : { name: "Beginner B", look: LOOK, level: 10, exp: 0, batch: 1, spoils: {} },
      });
      await join("a");
      await join("b");
      expect(field().fighters.a.job).toBe("warrior");
      expect(field().fighters.a.hp).toBe(maxHp(10, "warrior"));
      expect(field().fighters.b.job).toBeUndefined();
      expect(field().fighters.b.hp).toBe(maxHp(10));
      step(BROADCAST_EVERY);
      const stateForB = to("b").filter((m): m is Extract<WholeServerMessage, { t: "state" }> => m.t === "state").at(-1);
      const seenA = stateForB?.fighters.find((f) => f.id === "a");
      const seenB = stateForB?.fighters.find((f) => f.id === "b");
      expect(seenA?.job).toBe("warrior");
      expect(seenB?.job).toBeUndefined();
      expect("job" in (seenB ?? {})).toBe(false);
    });

    test("relearn after job reset clears job, updates gear and clamps HP to the new cap", async () => {
      let current: Joined = {
        name: "Warrior A",
        look: LOOK,
        level: 10,
        exp: 0,
        batch: 1,
        spoils: {},
        equipped: { sword: "steel-sword", helmet: "steel-helmet", body: null },
        job: "warrior",
        jobSkills: [],
        jobSince: 900_000,
      };
      const { room, join, step, field, to } = setup({
        joined: (id) => (id === "a" ? current : { name: "Observer B", look: LOOK, level: 10, exp: 0, batch: 1, spoils: {} }),
      });
      await join("a");
      await join("b");
      expect(field().fighters.a.hp).toBe(175);
      step(BROADCAST_EVERY);
      const before = to("b").filter((m): m is Extract<WholeServerMessage, { t: "state" }> => m.t === "state").at(-1);
      expect(before?.fighters.find((f) => f.id === "a")?.job).toBe("warrior");

      current = {
        name: "Warrior A",
        look: LOOK,
        level: 10,
        exp: 0,
        batch: 1,
        spoils: {},
        equipped: { sword: "starter-sword", helmet: null, body: null },
      };
      step(Math.ceil(SKILLS_GAP_MS / STEP_MS));
      await room.message("a", JSON.stringify({ t: "skills" }));
      expect(field().fighters.a.job).toBeUndefined();
      expect(field().fighters.a.hp).toBe(140);
      expect(field().fighters.a.gear).toEqual({ sword: "starter-sword", helmet: null, body: null });
      step(BROADCAST_EVERY);
      const after = to("b").filter((m): m is Extract<WholeServerMessage, { t: "state" }> => m.t === "state").at(-1);
      const refreshedA = after?.fighters.find((f) => f.id === "a");
      expect(refreshedA?.name).toBe("Warrior A");
      expect(refreshedA?.job).toBeUndefined();
      expect("job" in (refreshedA ?? {})).toBe(false);
      expect(refreshedA?.hp).toBe(140);
      expect(refreshedA?.gear).toEqual({ sword: "starter-sword", helmet: null, body: null });
    });

    test("a slow refresh that read the profile before a class reset doesn't undo it", async () => {
      const warrior: Joined = { name: "Warrior A", look: LOOK, level: 10, exp: 0, batch: 1, spoils: {}, equipped: { sword: "steel-sword", helmet: null, body: null }, job: "warrior", jobSkills: [], jobSince: 900_000 };
      const reset: Joined = { name: "Warrior A", look: LOOK, level: 10, exp: 0, batch: 1, spoils: {}, equipped: { sword: "starter-sword", helmet: null, body: null } };
      let current = warrior;
      const gates: Gates = {};
      const { room, join, step, field } = setup({ gates, joined: () => current });
      await join("a");
      let letSlowOneThrough = () => {};
      gates.join = new Promise<void>((resolve) => (letSlowOneThrough = resolve));
      step(Math.ceil(SKILLS_GAP_MS / STEP_MS));
      const slow = room.message("a", JSON.stringify({ t: "skills" }));
      gates.join = undefined;
      current = reset;
      step(Math.ceil(SKILLS_GAP_MS / STEP_MS));
      await room.message("a", JSON.stringify({ t: "skills" }));
      expect(field().fighters.a.job).toBeUndefined();
      current = warrior;
      letSlowOneThrough();
      await slow;
      expect(field().fighters.a.job).toBeUndefined();
      expect(field().fighters.a.gear).toEqual({ sword: "starter-sword", helmet: null, body: null });
    });

    test("gear equipped from the Bag mid-visit reaches the fighter and everyone's view on the phone's word, read from the profile", async () => {
      let current: Joined = {
        name: "Warrior A",
        look: LOOK,
        level: 10,
        exp: 0,
        batch: 1,
        spoils: {},
        equipped: { sword: "steel-sword", helmet: "steel-helmet", body: null },
        skills: [{ id: "dash", level: 1 }],
        job: "warrior",
        jobSkills: [],
        jobSince: 900_000,
      };
      const { room, join, step, field, to } = setup({
        joined: () => current,
      });
      await join("a");
      await join("b");
      expect(field().fighters.a.gear).toEqual({ sword: "steel-sword", helmet: "steel-helmet", body: null });

      current = { ...current, equipped: { sword: "bronze-sword", helmet: null, body: "padded-tunic" } };
      step(Math.ceil(SKILLS_GAP_MS / STEP_MS));
      await room.message("a", JSON.stringify({ t: "gear", equipped: { sword: "mithril-sword" } }));
      expect(field().fighters.a.gear).toEqual({ sword: "bronze-sword", helmet: null, body: "padded-tunic" });
      expect(field().fighters.a.job).toBe("warrior");
      expect(field().fighters.a.skills).toEqual([{ id: "dash", level: 1 }]);
      step(BROADCAST_EVERY);
      const after = to("b").filter((m): m is Extract<WholeServerMessage, { t: "state" }> => m.t === "state").at(-1);
      expect(after?.fighters.find((f) => f.id === "a")?.gear).toEqual({ sword: "bronze-sword", helmet: null, body: "padded-tunic" });

      current = { ...current, equipped: { sword: "steel-sword", helmet: "steel-helmet", body: null } };
      await room.message("a", JSON.stringify({ t: "gear" }));
      expect(field().fighters.a.gear).toEqual({ sword: "bronze-sword", helmet: null, body: "padded-tunic" });
      step(Math.ceil(SKILLS_GAP_MS / STEP_MS));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(field().fighters.a.gear).toEqual({ sword: "steel-sword", helmet: "steel-helmet", body: null });
    });

    test("a gear refresh whose profile read fails tries again after the gap, but a profile Convex refuses is not asked for again", async () => {
      let current: Joined | null | "down" = { name: "A", look: LOOK, level: 9, exp: 0, batch: 1, spoils: {}, equipped: { sword: "starter-sword", helmet: null, body: null } };
      let reads = 0;
      const { room, join, step, field } = setup({
        joined: () => {
          reads += 1;
          if (current === "down") throw new Error("join failed (502)");
          return current;
        },
      });
      await join("a");
      step(Math.ceil(SKILLS_GAP_MS / STEP_MS));

      current = "down";
      await room.message("a", JSON.stringify({ t: "gear" }));
      expect(field().fighters.a.gear).toEqual({ sword: "starter-sword", helmet: null, body: null });

      current = { name: "A", look: LOOK, level: 9, exp: 0, batch: 1, spoils: {}, equipped: { sword: "bronze-sword", helmet: null, body: null } };
      step(Math.ceil(SKILLS_GAP_MS / STEP_MS));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(field().fighters.a.gear).toEqual({ sword: "bronze-sword", helmet: null, body: null });

      current = null;
      step(Math.ceil(SKILLS_GAP_MS / STEP_MS));
      await room.message("a", JSON.stringify({ t: "gear" }));
      const refused = reads;
      step(3 * Math.ceil(SKILLS_GAP_MS / STEP_MS));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(reads).toBe(refused);
      expect(field().fighters.a.gear).toEqual({ sword: "bronze-sword", helmet: null, body: null });
    });
  });
});

// Daniel, 19 Dec 2026: every flier its own attack (#984). A phone from before draws only the fliers' old dives.
describe("the fliers' own attacks, on the states the room sends", () => {
  test("a phone that says it draws them is sent every move; one that doesn't is sent no move for a strafe, bones or a burst's later bites, no landing for them", async () => {
    const { room, sent, step, field } = setup();
    for (const conn of ["new", "old"]) {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: TOP_HP_MIN_APP_VERSION, delta: true, bosses: true, ...(conn === "new" ? { flyers: true } : {}), layout: layoutRound("plains1") }));
    }
    step(1);
    expect(field().fighters.new.flyersBefore).toBeUndefined();
    expect(field().fighters.old.flyersBefore).toBe(true);
    const like = field().monsters[0];
    const far = Date.now() + 3_600_000_000;
    // Moves that start far off, on a fighter still there, so none ends while the states are sent.
    const at = far;
    const flier = (id: number, kind: MonsterKind, move: Monster["move"]): Monster => ({ ...like, id, kind, x: 30, z: 30, stunUntil: far, restUntil: far, chasing: "new", wanderTo: null, move: move && { ...move, chases: "new" } });
    const spot = { x: 30, z: 30 };
    field().monsters = [
      flier(20_001, "hawk", { kind: "charge", at, from: spot, to: spot }),
      flier(20_002, "vulture", { kind: "barrage", at, from: spot, to: spot, shots: [] }),
      flier(20_003, "bat", { kind: "dive", at, from: spot, to: spot }),
      flier(20_004, "bat", { kind: "dive", at, from: spot, to: spot, step: 1 }),
      flier(20_005, "eagle", { kind: "dive", at, from: spot, to: spot }),
    ];
    const from = sent.length;
    step(BROADCAST_EVERY);
    const moves = (conn: string) => {
      const known: KnownFields = new Map();
      const shown = new Map<number, string | undefined>();
      for (const state of sent.slice(from).filter((s) => s.conn === conn && s.message.t === "state").map((s) => s.message)) {
        if (state.t !== "state" || !("d" in state)) throw new Error("expected a state of changes");
        for (const m of mergeDelta<SeenMonster>(known, state.monsters, NO_KEYS)) if (m.id > 20_000) shown.set(m.id, m.move ? `${m.move.kind}${m.move.step ? `:${m.move.step}` : ""}` : undefined);
      }
      return Object.fromEntries(shown);
    };
    expect(moves("new")).toEqual({ 20001: "charge", 20002: "barrage", 20003: "dive", 20004: "dive:1", 20005: "dive" });
    expect(moves("old")).toEqual({ 20001: undefined, 20002: undefined, 20003: "dive", 20004: undefined, 20005: "dive" });
  });

  test("landings: an older phone keeps the eagle's ring landing and the bat's first bite, and loses the bat's later bites, a strafe's end and the vulture's bones", () => {
    const eagle = MONSTERS.eagle.move;
    if (!eagle) throw new Error("expected the eagle's dive");
    const landed = (monster: number, move: FieldEvent extends infer E ? (E extends { kind: "landed"; move: infer K } ? K : never) : never, radius: number): FieldEvent => ({ kind: "landed", monster, move, x: 0, z: 0, radius });
    const bat = MONSTERS.bat.move?.radius ?? 0;
    const events = [landed(1, "dive", eagle.radius), landed(4, "dive", bat), landed(2, "charge", 0.75), landed(3, "barrage", 0.95), { ...landed(4, "dive", bat), step: 1 }, { ...landed(4, "dive", bat), step: 2 }];
    const kinds = new Map<number, MonsterKind>([[1, "eagle"], [2, "hawk"], [3, "vulture"], [4, "bat"]]);
    const state = { t: "state" as const, now: 0, fighters: [], monsters: [], events };
    const shown = (flyers: boolean) => filterStateFor(TOP_HP_MIN_APP_VERSION, state, kinds, (version, capability) => (capability === "flyers" ? flyers : supports(version, capability))).events;
    expect(shown(true)).toEqual(events);
    expect(shown(false)).toEqual([events[0], events[1]]);
  });
});

describe("monster HP bars, on the states the room sends (Daniel, 18 Dec 2026: the bar showed only the last 20-30% of a monster's HP)", () => {
  test("every monster's bar reads full at full HP and half at half, on an app that reads top HP and on one from before it", async () => {
    const { room, sent, step, field } = setup();
    const phones = [
      { conn: "current", appVersion: TOP_HP_MIN_APP_VERSION },
      { conn: "older", appVersion: "2.17.182" },
    ];
    for (const { conn, appVersion } of phones) {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion, delta: true, bosses: true, minis: true, monsterSet: MONSTER_SET, layout: layoutRound("plains1") }));
    }
    step(1);
    const kinds = Object.keys(MONSTERS) as MonsterKind[];
    const like = field().monsters[0];
    const far = Date.now() + 3_600_000_000;
    field().monsters = kinds.flatMap((kind, n) =>
      [1, 0.5].map((share, half): Monster => ({ ...like, id: 10_000 + 2 * n + half, kind, hp: Math.round(MONSTERS[kind].hp * share), stunUntil: far, restUntil: far, chasing: null, wanderTo: null, move: null })),
    );
    const from = sent.length;
    step(BROADCAST_EVERY);
    for (const { conn } of phones) {
      const known: KnownFields = new Map();
      const states = sent.slice(from).filter((s) => s.conn === conn && s.message.t === "state").map((s) => s.message);
      expect(states.length, conn).toBeGreaterThan(0);
      for (const state of states) {
        if (state.t !== "state" || !("d" in state)) throw new Error("expected a state of changes");
        const monsters = mergeDelta<SeenMonster>(known, state.monsters, NO_KEYS);
        for (const kind of kinds) {
          // An app from 2.17.183 on reads `topHp`; an older one its own table, from before 17 Dec 2026.
          const shareOf = (m: SeenMonster) => m.hp / (conn === "current" ? topHp(m.kind, m.top) : MONSTERS_BEFORE[m.kind].hp);
          const [full, half] = [0, 1].map((h) => monsters.find((m) => m.id === 10_000 + 2 * kinds.indexOf(kind) + h));
          if (!full || !half) throw new Error(`${conn} was sent no ${kind}`);
          // The top each app is sent, not just one `topHp` would fall back to: a current app's own table goes stale at the next HP retune (Fable on #1016).
          for (const m of [full, half]) expect(m.top, `${conn} ${kind}`).toBe(conn === "current" ? MONSTERS[kind].hp : MONSTERS_BEFORE[kind].hp);
          if (conn === "current") expect(full.hp, kind).toBe(MONSTERS[kind].hp);
          expect(shareOf(full), `${conn} ${kind}`).toBe(1);
          expect(Math.abs(shareOf(half) - 0.5), `${conn} ${kind}`).toBeLessThanOrEqual(1 / MONSTERS_BEFORE[kind].hp);
        }
      }
    }
  });

  test("a hit's HP left is sent to an app from before top HP as a share of the HP it knows, and as it is to a current one", () => {
    const hit: FieldEvent = { kind: "hit", monster: 7, by: "a", damage: 100, x: 0, z: 0, at: 0, left: Math.round(MONSTERS.boar.hp / 4) };
    const train: FieldEvent = { kind: "run-over", monster: 7, damage: 100, x: 0, z: 0, left: Math.round(MONSTERS.boar.hp / 4) };
    const state = { t: "state" as const, now: 0, fighters: [], monsters: [], events: [hit, train] };
    const kinds = new Map<number, MonsterKind>([[7, "boar"]]);
    const left = (version: string) => filterStateFor(version, state, kinds).events.map((e) => (e.kind === "hit" || e.kind === "run-over" ? e.left : null));
    expect(left(TOP_HP_MIN_APP_VERSION)).toEqual([hit.left, train.left]);
    expect(left("2.17.182")).toEqual([hpKnownBefore("boar", hit.left ?? 0), hpKnownBefore("boar", train.left)]);
    expect(Math.abs((hpKnownBefore("boar", hit.left ?? 0) / MONSTERS_BEFORE.boar.hp) - 0.25)).toBeLessThan(0.01);
  });

  test("a hit on a monster whose kind the room no longer knows is sent to an app from before top HP with no HP left, never one in the wrong scale (Fable on #1016)", () => {
    const hit: FieldEvent = { kind: "hit", monster: 8, by: "a", damage: 100, x: 0, z: 0, at: 0, left: 1000 };
    const state = { t: "state" as const, now: 0, fighters: [], monsters: [], events: [hit] };
    const [older] = filterStateFor("2.17.182", state, new Map()).events;
    expect(older).toEqual({ kind: "hit", monster: 8, by: "a", damage: 100, x: 0, z: 0, at: 0 });
    expect(filterStateFor(TOP_HP_MIN_APP_VERSION, state, new Map()).events).toEqual([hit]);
  });

  test("the room keeps a monster's kind from its last broadcast, so a hit on one that left the field since is still scaled for an app from before top HP", async () => {
    const { room, sent, step, field } = setup();
    room.open("older");
    await room.message("older", JSON.stringify({ t: "hello", token: "ok:older", appVersion: "2.17.182", layout: layoutRound("plains1") }));
    step(BROADCAST_EVERY);
    const gone = field().monsters[0];
    field().monsters = field().monsters.slice(1);
    // A hit that lands as it leaves: pushed into the room's events for the next broadcast, as `advance` does.
    const events: unknown = Reflect.get(room, "events");
    if (!Array.isArray(events)) throw new Error("expected the room's events");
    events.push({ kind: "hit", monster: gone.id, by: "older", damage: 1, x: 0, z: 0, at: 0, left: MONSTERS[gone.kind].hp });
    const from = sent.length;
    step(1);
    const hits = sent.slice(from).flatMap((s) => (s.message.t === "state" ? s.message.events : [])).filter((e) => e.kind === "hit" && e.monster === gone.id);
    expect(hits).toEqual([expect.objectContaining({ left: MONSTERS_BEFORE[gone.kind].hp })]);
  });
});

describe("a phone that asks for changes only", () => {
  test("puts together the same states a phone sent them whole sees, through a fight and a player coming and going", async () => {
    const { room, sent, join, step } = setup();
    await join("fighter");
    for (const [conn, delta] of [["whole", false], ["changes", true]] as const) {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, delta }));
    }
    for (let second = 0; second < 8; second++) {
      if (second === 2) await join("visitor");
      if (second === 5) room.closed("visitor");
      await room.message("fighter", JSON.stringify({ t: "input", stick: { x: Math.cos(second), z: Math.sin(second) }, attack: true }));
      for (const conn of ["whole", "changes"]) await room.message(conn, JSON.stringify({ t: "ping", at: second }));
      step(1000 / STEP_MS);
    }
    const known: { fighters: KnownFields; monsters: KnownFields } = { fighters: new Map(), monsters: new Map() };
    const whole = sent.filter((s) => s.conn === "whole" && s.message.t === "state").map((s) => s.message);
    const changes = sent.filter((s) => s.conn === "changes" && s.message.t === "state").map((s) => s.message);
    expect(changes.length).toBe(whole.length);
    expect(changes.length).toBeGreaterThan(50);
    expect(changes.every((m) => "d" in m)).toBe(true);
    expect(whole.some((m) => "d" in m)).toBe(false);
    const counts = whole.map((m) => (m.t === "state" ? m.fighters.length : 0));
    expect(Math.max(...counts)).toBeGreaterThan(counts.at(-1) ?? 0);
    let smaller = 0;
    for (const [n, m] of changes.entries()) {
      const w = whole[n];
      if (m.t !== "state" || w.t !== "state" || !("d" in m) || "d" in w) throw new Error("expected a state each");
      const merged = { fighters: mergeDelta<object>(known.fighters, m.fighters, PROFILE_KEYS), monsters: mergeDelta<object>(known.monsters, m.monsters, NO_KEYS) };
      expect(merged.monsters).toEqual(w.monsters);
      expect(merged.fighters).toEqual(w.fighters);
      expect(m.events).toEqual(w.events);
      if (JSON.stringify(m).length < JSON.stringify(w).length) smaller += 1;
    }
    expect(smaller).toBeGreaterThan(changes.length * 0.9);
  });

  test("a phone that loses its socket and says hello again with back: true puts together the same states as a whole-state phone back at the same moment", async () => {
    const { room, sent, join, step } = setup();
    await join("fighter");
    const hello = async (conn: string, delta: boolean, back = false) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, delta, ...(back ? { back: true } : {}) }));
    };
    await hello("whole", false);
    await hello("changes", true);
    const fight = async (seconds: number) => {
      for (let second = 0; second < seconds; second++) {
        await room.message("fighter", JSON.stringify({ t: "input", stick: { x: Math.cos(second), z: Math.sin(second) }, attack: true }));
        for (const conn of ["whole", "changes"]) await room.message(conn, JSON.stringify({ t: "ping", at: second }));
        step(1000 / STEP_MS);
      }
    };
    await fight(3);
    const before = sent.filter((s) => s.conn === "changes" && s.message.t === "state").map((s) => s.message);
    const lastBefore = before.at(-1);
    if (!lastBefore || lastBefore.t !== "state" || !("d" in lastBefore)) throw new Error("expected delta states before the drop");
    room.closed("changes");
    room.closed("whole");
    step(4);
    const mark = sent.length;
    await hello("whole", false, true);
    await hello("changes", true, true);
    await fight(3);
    const after = sent.slice(mark);
    const whole = after.filter((s) => s.conn === "whole" && s.message.t === "state").map((s) => s.message);
    const changes = after.filter((s) => s.conn === "changes" && s.message.t === "state").map((s) => s.message);
    expect(changes.length).toBeGreaterThan(20);
    expect(changes.length).toBe(whole.length);
    const known: { fighters: KnownFields; monsters: KnownFields } = { fighters: new Map(), monsters: new Map() };
    for (const [n, m] of changes.entries()) {
      const w = whole[n];
      if (m.t !== "state" || w.t !== "state" || !("d" in m) || "d" in w) throw new Error("expected a state each");
      expect({ fighters: mergeDelta<object>(known.fighters, m.fighters, PROFILE_KEYS), monsters: mergeDelta<object>(known.monsters, m.monsters, NO_KEYS) }).toEqual({ fighters: w.fighters, monsters: w.monsters });
    }
    expect(whole.every((w) => w.t === "state" && w.fighters.some((f) => f.id === "changes"))).toBe(true);
    const stoodAt = (m: ServerMessage | undefined) => (m?.t === "state" ? m.fighters.find((f) => f.id === "changes") : undefined);
    const lastWholeBefore = sent.slice(0, mark).filter((s) => s.conn === "whole" && s.message.t === "state").at(-1)?.message;
    expect({ x: stoodAt(whole[0])?.x, z: stoodAt(whole[0])?.z }).toEqual({ x: stoodAt(lastWholeBefore)?.x, z: stoodAt(lastWholeBefore)?.z });
  });

  test("an older phone that doesn't ask is sent every state whole", async () => {
    const { join, step, sent } = setup();
    await join("old", "old", "2.16.0");
    step(BROADCAST_EVERY * 3);
    const states = sent.filter((s) => s.conn === "old" && s.message.t === "state");
    expect(states.length).toBeGreaterThan(0);
    expect(states.some((s) => "d" in s.message)).toBe(false);
  });
});

describe("the World member on a fighter", () => {
  const withMember = (id: string): Joined => ({ name: `Sweep ${id}`, look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, member: `member-${id}` });
  const membersSeenBy = (messages: WholeServerMessage[]) => new Map(messages.flatMap((m) => (m.t === "state" ? m.fighters : [])).flatMap((f) => (f.name === undefined ? [] : [[f.id, f.member]] as const)));

  test("a phone from CHAT_MIN_APP_VERSION is sent each fighter's member with their profile, and an older phone is not", async () => {
    const { room, join, step, to } = setup({ joined: withMember });
    await join("fresh", "fresh", CHAT_MIN_APP_VERSION);
    await join("old", "old", CLASS_MIN_APP_VERSION);
    await join2(room, "missing");
    step(BROADCAST_EVERY);
    expect(membersSeenBy(to("fresh"))).toEqual(new Map([["fresh", "member-fresh"], ["old", "member-old"], ["missing", "member-missing"]]));
    expect([...membersSeenBy(to("old")).values()]).toEqual([undefined, undefined, undefined]);
    expect([...membersSeenBy(to("missing")).values()]).toEqual([undefined, undefined, undefined]);
  });

  test("a room whose Convex sends no member leaves it off, and the fighter is still drawn", async () => {
    const { join, step, to } = setup();
    await join("fresh", "fresh", CHAT_MIN_APP_VERSION);
    step(BROADCAST_EVERY);
    const seen = to("fresh").flatMap((m) => (m.t === "state" ? m.fighters : [])).find((f) => f.name !== undefined);
    expect(seen).toBeDefined();
    expect(seen && "member" in seen).toBe(false);
  });

  test("a changes-only phone puts together the same fighters, member and all, as a whole-state phone", async () => {
    const { room, sent, join, step } = setup({ joined: withMember });
    await join("fighter", "fighter", CHAT_MIN_APP_VERSION);
    for (const [conn, delta] of [["whole", false], ["changes", true]] as const) {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CHAT_MIN_APP_VERSION, delta }));
    }
    for (let second = 0; second < 3; second++) {
      await room.message("fighter", JSON.stringify({ t: "input", stick: { x: 1, z: 0 }, attack: false }));
      step(1000 / STEP_MS);
    }
    const known: KnownFields = new Map();
    const whole = sent.filter((s) => s.conn === "whole" && s.message.t === "state").map((s) => s.message);
    const changes = sent.filter((s) => s.conn === "changes" && s.message.t === "state").map((s) => s.message);
    expect(changes.length).toBe(whole.length);
    for (const [n, m] of changes.entries()) {
      const w = whole[n];
      if (m.t !== "state" || w.t !== "state" || !("d" in m) || "d" in w) throw new Error("expected a state each");
      expect(mergeDelta<object>(known, m.fighters, PROFILE_KEYS)).toEqual(w.fighters);
    }
    expect(whole.flatMap((m) => (m.t === "state" ? m.fighters : [])).filter((f) => f.member === "member-fighter").length).toBeGreaterThan(0);
  });
});

describe("chat over fighters", () => {
  test("is known from CHAT_MIN_APP_VERSION on, and not by 2.16.x apps before it or by a phone that sent no version", () => {
    expect(supports(CHAT_MIN_APP_VERSION, "chat")).toBe(true);
    expect(supports("2.17.0", "chat")).toBe(true);
    expect(supports(CLASS_MIN_APP_VERSION, "chat")).toBe(false);
    expect(supports("2.16.19", "chat")).toBe(false);
    expect(supports(undefined, "chat")).toBe(false);
  });
});

describe("upgrades in the room (docs/adr/0026)", () => {
  type State = Extract<WholeServerMessage, { t: "state" }>;
  const MAGE: Joined = { name: "Mage A", look: LOOK, level: 20, exp: 0, batch: 1, spoils: {}, job: "mage", jobSkills: [{ id: "twinclaw", level: 10 }], jobUpgrades: [{ id: "tripleclaw", level: 2 }], jobSince: 900_000 };
  const WATCHER: Joined = { name: "Watcher", look: LOOK, level: 20, exp: 0, batch: 1, spoils: {} };
  const statesOf = (messages: WholeServerMessage[]) => messages.filter((m): m is State => m.t === "state");
  // A profile saved before ranks went to 5 keeps its ranks up to 5; the room sends them to every phone in the old ranks, r as 2r.
  const inOldRanks = (learned: unknown) => (Array.isArray(learned) ? learned.map(({ id, level }: { id: string; level: number }) => ({ id, level: level * 2 })) : undefined);
  const slime = (id: number, x: number): Monster => ({ id, kind: "slime", x, z: 0, heading: 0, moving: false, hp: 5000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity });
  // A phone that knows upgrades says so in its hello; one from before them doesn't. On The Plains 1, which keeps the
  // first layout, as a phone that old has no layout round and a redrawn map turns it away.
  const hello = async (room: PlainsRoom<Conn>, conn: Conn, upgrades: boolean) => {
    room.open(conn);
    await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...(upgrades ? { upgrades: true } : {}) }));
  };
  const seated = async () => {
    const made = setup({ map: "plains1", joined: (id) => (id === "a" || id === "old" ? MAGE : WATCHER) });
    await hello(made.room, "a", true);
    await hello(made.room, "new", true);
    await hello(made.room, "before", false);
    const field = made.field();
    for (const id of ["a", "new", "before"]) Object.assign(field.fighters[id], { x: 0, z: id === "a" ? 0 : 6, hp: 9999 });
    field.monsters = [slime(900, 4)];
    field.respawns = Array.from({ length: 30 }, () => Infinity);
    return made;
  };

  test("the welcome sends the class skills every app knows, and the upgrades beside them", async () => {
    const { room, to } = setup({ joined: () => MAGE });
    await hello(room, "a", true);
    const welcome = to("a").find((m) => m.t === "welcome");
    expect(welcome).toMatchObject({ jobSkills: [{ id: "twinclaw", level: 10 }], jobUpgrades: [{ id: "tripleclaw", level: 4 }], classRanks: [{ id: "twinclaw", level: 5 }, { id: "tripleclaw", level: 2 }] });
  });

  test("a class with no upgrade is sent no upgrades field", async () => {
    const { room, to } = setup({ joined: () => ({ ...MAGE, jobUpgrades: undefined }) });
    await hello(room, "a", true);
    const welcome = to("a").find((m) => m.t === "welcome");
    expect(welcome).toMatchObject({ jobSkills: [{ id: "twinclaw", level: 10 }] });
    expect(welcome && "jobUpgrades" in welcome).toBe(false);
  });

  test("a Triple Claw cast reaches a phone that knows upgrades by its name, and one from before them as Twin Claw, with every hit", async () => {
    const { room, step, to } = await seated();
    await room.message("a", JSON.stringify({ t: "skill", skill: "tripleclaw", phase: "cast" }));
    step(20);
    const seenBy = (conn: Conn) => {
      const events = statesOf(to(conn)).flatMap((state) => state.events);
      const casting = statesOf(to(conn)).flatMap((state) => state.fighters.filter((f) => f.id === "a" && f.cast).map((f) => f.cast?.skill));
      return { casts: events.filter((e) => e.kind === "cast").map((e) => e.skill), hits: events.filter((e) => e.kind === "hit").map((e) => e.skill), casting: [...new Set(casting)] };
    };
    expect(seenBy("new")).toEqual({ casts: ["tripleclaw"], hits: ["tripleclaw", "tripleclaw", "tripleclaw"], casting: ["tripleclaw"] });
    expect(seenBy("before")).toEqual({ casts: ["twinclaw"], hits: ["twinclaw", "twinclaw", "twinclaw"], casting: ["twinclaw"] });
    // The caster's own phone is told the upgrade's name.
    expect(seenBy("a").casts).toEqual(["tripleclaw"]);
  });

  test("a phone from before upgrades presses Twin Claw and casts the Triple Claw taken on another device", async () => {
    const made = setup({ map: "plains1", joined: () => MAGE });
    await hello(made.room, "old", false);
    const field = made.field();
    Object.assign(field.fighters.old, { x: 0, z: 0, hp: 9999 });
    field.monsters = [slime(900, 4)];
    field.respawns = Array.from({ length: 30 }, () => Infinity);
    // Its welcome still lists Twin Claw at rank 10, so its slot stays.
    expect(made.to("old").find((m) => m.t === "welcome")).toMatchObject({ jobSkills: [{ id: "twinclaw", level: 10 }] });
    // Nothing it is sent names an upgrade, in any message.
    expect(made.sent.filter((s) => s.conn === "old").some((s) => /tripleclaw|fireball|jobUpgrades/.test(JSON.stringify(s.message)))).toBe(false);
    await made.room.message("old", JSON.stringify({ t: "skill", skill: "twinclaw", phase: "cast" }));
    made.step(20);
    const events = statesOf(made.to("old")).flatMap((state) => state.events);
    expect(events.filter((e) => e.kind === "cast").map((e) => e.skill)).toEqual(["twinclaw"]);
    expect(events.filter((e) => e.kind === "hit")).toHaveLength(3);
    expect(field.fighters.old.readyAt.tripleclaw).toBeGreaterThan(0);
    expect(made.sent.filter((s) => s.conn === "old").some((s) => /tripleclaw|fireball|jobUpgrades/.test(JSON.stringify(s.message)))).toBe(false);
  });

  test("filterStateFor renames an upgrade for a phone that can't draw it, in events and on the fighter, and leaves the rest alone", () => {
    const fighter = { id: "a", x: 0, z: 0, heading: 0, walking: false, level: 20, exp: 0, hp: 100, swingAt: null, guardUntil: 0, lockedOn: null, portalSince: null, dead: false, cast: { skill: "fireball" as const, at: 1, heading: 0 }, charging: null };
    const events: FieldEvent[] = [
      { kind: "cast", fighter: "a", skill: "fireball", at: 1, x: 0, z: 0, heading: 0, target: 7 },
      { kind: "hit", monster: 7, by: "a", damage: 30, x: 3, z: 0, at: 2, skill: "fireball", from: { x: 0, z: 0 }, burst: 1.5 },
      { kind: "hit", monster: 8, by: "a", damage: 9, x: 4, z: 0, at: 2, skill: "fireball" },
      { kind: "fizzle", fighter: "a", skill: "tripleclaw" },
      { kind: "hit", monster: 7, by: "b", damage: 5, x: 3, z: 0, at: 2, skill: "doubleshot", from: { x: 0, z: 0 } },
      { kind: "hit", monster: 7, by: "b", damage: 5, x: 3, z: 0, at: 2 },
    ];
    const state: State = { t: "state", now: 3, fighters: [fighter], monsters: [], events };
    const knows = filterStateFor(CLASS_MIN_APP_VERSION, state, new Map(), (version, capability) => capability === "upgrades" || supports(version, capability));
    expect(knows.events).toEqual(events);
    expect(knows.fighters[0].cast?.skill).toBe("fireball");
    const before = filterStateFor(CLASS_MIN_APP_VERSION, state, new Map(), (version, capability) => capability !== "upgrades" && supports(version, capability));
    expect(before.events.map((e) => ("skill" in e ? e.skill : undefined))).toEqual(["twinclaw", "twinclaw", "twinclaw", "twinclaw", "doubleshot", undefined]);
    expect(before.events[1]).toMatchObject({ kind: "hit", damage: 30, from: { x: 0, z: 0 } });
    expect(before.fighters[0].cast).toEqual({ skill: "twinclaw", at: 1, heading: 0 });
    // The state the room keeps isn't changed by what one phone is sent.
    expect(events[0]).toMatchObject({ skill: "fireball" });
  });

  // The second round (Warp, Nova Step, Sanctuary, Guardian Light): a phone says which round it can draw, and the
  // first build with upgrades (2.17.38), which says only `upgrades: true`, knows round 1.
  describe("the second round of upgrades", () => {
    const BLINKER: Joined = { ...MAGE, jobSkills: [{ id: "twinclaw", level: 10 }, { id: "blink", level: 10 }, { id: "groupheal", level: 10 }], jobUpgrades: [{ id: "tripleclaw", level: 2 }, { id: "warp", level: 3 }, { id: "guardianlight", level: 1 }] };
    const says = async (room: PlainsRoom<Conn>, conn: Conn, extra: Record<string, unknown>) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...extra }));
    };
    const room3 = async () => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? BLINKER : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 2 });
      await says(made.room, "two", { upgrades: true, upgradeSet: 2 });
      await says(made.room, "one", { upgrades: true });
      await says(made.room, "none", {});
      const field = made.field();
      for (const id of ["a", "two", "one", "none"]) Object.assign(field.fighters[id], { x: 0, z: id === "a" ? 0 : -6, hp: 9999 });
      field.fighters.a.heading = 0;
      field.monsters = [slime(900, 1.2)];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      return made;
    };
    const skillsSeen = (messages: WholeServerMessage[]) => {
      const events = statesOf(messages).flatMap((state) => state.events);
      return { casts: events.filter((e) => e.kind === "cast").map((e) => e.skill), hits: [...new Set(events.filter((e) => e.kind === "hit").map((e) => e.skill))] };
    };

    test("the welcome lists only the upgrades that phone can draw", async () => {
      for (const [extra, upgrades] of [
        [{ upgrades: true, upgradeSet: 2 }, [{ id: "tripleclaw", level: 2 }, { id: "warp", level: 3 }, { id: "guardianlight", level: 1 }]],
        // A later build that knows a third round is sent all of these.
        [{ upgrades: true, upgradeSet: 3 }, [{ id: "tripleclaw", level: 2 }, { id: "warp", level: 3 }, { id: "guardianlight", level: 1 }]],
        [{ upgrades: true }, [{ id: "tripleclaw", level: 2 }]],
        // A round that isn't a number, or below the first, is the first.
        [{ upgrades: true, upgradeSet: "2" }, [{ id: "tripleclaw", level: 2 }]],
        [{ upgrades: true, upgradeSet: 0 }, [{ id: "tripleclaw", level: 2 }]],
        [{ upgrades: true, upgradeSet: 2.9 }, [{ id: "tripleclaw", level: 2 }, { id: "warp", level: 3 }, { id: "guardianlight", level: 1 }]],
      ] as const) {
        const { room, to } = setup({ joined: () => BLINKER });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        expect(welcome, JSON.stringify(extra)).toMatchObject({ jobSkills: BLINKER.jobSkills, jobUpgrades: inOldRanks(upgrades) });
      }
      // A round without `upgrades` is a phone from before them.
      const { room, to } = setup({ joined: () => BLINKER });
      await says(room, "a", { upgradeSet: 2 });
      const welcome = to("a").find((m) => m.t === "welcome");
      expect(welcome && "jobUpgrades" in welcome).toBe(false);
    });

    test("a phone on the first build with upgrades whose every upgrade is from the second round is sent no upgrades field", async () => {
      const { room, to } = setup({ joined: () => ({ ...BLINKER, jobUpgrades: [{ id: "warp", level: 3 }] }) });
      await says(room, "a", { upgrades: true });
      const welcome = to("a").find((m) => m.t === "welcome");
      expect(welcome).toMatchObject({ jobSkills: BLINKER.jobSkills });
      expect(welcome && "jobUpgrades" in welcome).toBe(false);
    });

    test("a Warp reaches a phone on this build by its name, and older ones as Blink, its drag as a push the first build plays", async () => {
      const { room, step, to } = await room3();
      await room.message("a", JSON.stringify({ t: "skill", skill: "warp", phase: "cast" }));
      step(20);
      expect(skillsSeen(to("two"))).toEqual({ casts: ["warp"], hits: ["warp"] });
      expect(skillsSeen(to("a"))).toEqual({ casts: ["warp"], hits: ["warp"] });
      expect(skillsSeen(to("one"))).toEqual({ casts: ["blink"], hits: ["blink"] });
      expect(skillsSeen(to("none"))).toEqual({ casts: ["blink"], hits: ["blink"] });
      const firstHit = (conn: Conn) => statesOf(to(conn)).flatMap((state) => state.events).find((e) => e.kind === "hit");
      expect(firstHit("two")).toMatchObject({ pull: { x: 0, z: 0 } });
      expect(firstHit("two")).not.toHaveProperty("pushedFrom");
      // The slime at (1.2, 0) is dragged toward (0, 0): to the older phone, pushed from its far side.
      const told = firstHit("one");
      expect(told).not.toHaveProperty("pull");
      expect(told).toMatchObject({ kind: "hit", pushedFrom: { x: 2.4, z: 0 } });
      // Nothing an older phone is sent names an upgrade it can't draw.
      for (const conn of ["one", "none"]) expect(to(conn).some((m) => /warp|novastep|sanctuary|guardianlight|"pull"/.test(JSON.stringify(m)))).toBe(false);
    });

    test("a phone on the first build with upgrades presses Blink and Group Heal and casts the Warp and Guardian Light taken on another device", async () => {
      const made = setup({ map: "plains1", joined: () => BLINKER });
      await says(made.room, "old", { upgrades: true });
      const field = made.field();
      Object.assign(field.fighters.old, { x: 0, z: 0, hp: 50 });
      field.monsters = [];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      await made.room.message("old", JSON.stringify({ t: "skill", skill: "blink", phase: "cast" }));
      made.step(3);
      // Group Heal is held and let go on that phone: the letting go is Guardian Light's press.
      await made.room.message("old", JSON.stringify({ t: "skill", skill: "groupheal", phase: "charge" }));
      made.step(8);
      await made.room.message("old", JSON.stringify({ t: "skill", skill: "groupheal", phase: "release", held: 400 }));
      made.step(3);
      expect(skillsSeen(made.to("old")).casts).toEqual(["blink", "groupheal"]);
      expect(field.fighters.old.readyAt.warp).toBeGreaterThan(0);
      expect(field.fighters.old.readyAt.guardianlight).toBeGreaterThan(0);
      expect(field.fighters.old.hp).toBe(50 + 66);
      expect(made.sent.filter((s) => s.conn === "old").some((s) => /warp|guardianlight/.test(JSON.stringify(s.message)))).toBe(false);
      // Its own Triple Claw, from the round it knows, it is still told by name.
      expect(made.to("old").find((m) => m.t === "welcome")).toMatchObject({ jobUpgrades: [{ id: "tripleclaw", level: 4 }] });
    });

    test("a cooldown already running on an upgrade is told to an older phone on the skill it comes from", async () => {
      const now = 1_000_000;
      const combat = { readyAt: { warp: now + 4000, tripleclaw: now + 900, guardianlight: now + 8000 } };
      for (const [extra, readyAt] of [
        [{ upgrades: true, upgradeSet: 2 }, combat.readyAt],
        [{ upgrades: true }, { blink: now + 4000, tripleclaw: now + 900, groupheal: now + 8000 }],
        [{}, { blink: now + 4000, twinclaw: now + 900, groupheal: now + 8000 }],
      ] as const) {
        const { room, to } = setup({ map: "plains1", joined: () => ({ ...BLINKER, combat }) });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        expect(welcome && "readyAt" in welcome ? welcome.readyAt : undefined, JSON.stringify(extra)).toEqual(readyAt);
      }
    });

    test("a Guardian Light's shield is told on the fighter while it lasts, to phones that know classes", async () => {
      const { room, step, to, field } = await room3();
      field().monsters = [];
      await room.message("a", JSON.stringify({ t: "skill", skill: "guardianlight", phase: "cast" }));
      step(3);
      const shielded = (conn: Conn) => statesOf(to(conn)).flatMap((state) => state.fighters).filter((f) => f.id === "a" && f.shieldUntil !== undefined);
      expect(shielded("two").length).toBeGreaterThan(0);
      expect(shielded("two")[0].shieldUntil).toBe(field().fighters.a.shield?.until);
      // An older phone that knows classes is sent it too, and ignores a field it doesn't know.
      expect(shielded("one").length).toBeGreaterThan(0);
      step(Math.ceil(5000 / STEP_MS) + 2);
      const last = statesOf(to("two")).at(-1)?.fighters.find((f) => f.id === "a");
      expect(last && "shieldUntil" in last).toBe(false);
    });

    test("filterStateFor renames by the phone's round: a round-1 phone keeps Fireball and is told Blink and Group Heal", () => {
      const fighter = { id: "a", x: 0, z: 0, heading: 0, walking: false, level: 20, exp: 0, hp: 100, swingAt: null, guardUntil: 0, lockedOn: null, portalSince: null, dead: false, cast: { skill: "sanctuary" as const, at: 1, heading: 0 }, charging: null, charged: "sanctuary" as const, shieldUntil: 9 };
      const resting = { ...fighter, id: "b", cast: null, charged: undefined, shieldUntil: undefined };
      const events: FieldEvent[] = [
        { kind: "cast", fighter: "a", skill: "sanctuary", at: 1, x: 0, z: 0, heading: 0, spot: { x: 2, z: 0 }, size: 3.4, lasts: 6000 },
        { kind: "cast", fighter: "a", skill: "novastep", at: 1, x: 0, z: 0, heading: 0, to: { x: 0, z: 5 }, size: 1.5 },
        { kind: "hit", monster: 7, by: "a", damage: 30, x: 3, z: 4, at: 2, skill: "warp", pull: { x: 1, z: 1 } },
        { kind: "hit", monster: 7, by: "a", damage: 30, x: 3, z: 4, at: 2, skill: "warp" },
        { kind: "fizzle", fighter: "a", skill: "guardianlight" },
        { kind: "hit", monster: 7, by: "a", damage: 30, x: 3, z: 0, at: 2, skill: "fireball", from: { x: 0, z: 0 }, burst: 1.5 },
        { kind: "heal", fighter: "b", by: "a", healed: 24 },
      ];
      const state: State = { t: "state", now: 3, fighters: [fighter, resting], monsters: [], events };
      const knowsUpgrades = (version: string | undefined, capability: Parameters<typeof supports>[1]) => capability === "upgrades" || supports(version, capability);
      // This build's round, and the default: as it is.
      expect(filterStateFor(CLASS_MIN_APP_VERSION, state, new Map(), knowsUpgrades)).toMatchObject({ events, fighters: [fighter, resting] });
      expect(filterStateFor(CLASS_MIN_APP_VERSION, state, new Map(), knowsUpgrades, 2).events).toEqual(events);
      const one = filterStateFor(CLASS_MIN_APP_VERSION, state, new Map(), knowsUpgrades, 1);
      expect(one.events.map((e) => ("skill" in e ? e.skill : undefined))).toEqual(["groupheal", "blink", "blink", "blink", "groupheal", "fireball", undefined]);
      expect(one.events[2]).toEqual({ kind: "hit", monster: 7, by: "a", damage: 30, x: 3, z: 4, at: 2, skill: "blink", pushedFrom: { x: 5, z: 7 } });
      expect(one.events[3]).not.toHaveProperty("pushedFrom");
      expect(one.fighters[0]).toMatchObject({ cast: { skill: "groupheal", at: 1, heading: 0 }, charged: "groupheal", shieldUntil: 9 });
      // A fighter with nothing to rename is the same object.
      expect(one.fighters[1]).toBe(resting);
      // A phone from before upgrades is told the class skill for both rounds.
      const none = filterStateFor(CLASS_MIN_APP_VERSION, state, new Map(), (version, capability) => capability !== "upgrades" && supports(version, capability), 2);
      expect(none.events.map((e) => ("skill" in e ? e.skill : undefined))).toEqual(["groupheal", "blink", "blink", "blink", "groupheal", "twinclaw", undefined]);
      // A phone from before classes is sent no shield.
      const beginner = filterStateFor("2.15.0", state, new Map());
      expect("shieldUntil" in beginner.fighters[0]).toBe(false);
      expect(events[2]).toMatchObject({ skill: "warp", pull: { x: 1, z: 1 } });
    });
  });

  // The third round (the Archer's six): a phone on the build with the Mage's second round (upgradeSet: 2) knows them
  // by the skill they come from, as do the first build with upgrades and every phone before them.
  describe("the third round of upgrades", () => {
    const ARCHER: Joined = { name: "Archer A", look: LOOK, level: 20, exp: 0, batch: 1, spoils: {}, job: "archer", jobSkills: [{ id: "doubleshot", level: 10 }, { id: "rollshot", level: 10 }, { id: "arrowrain", level: 10 }], jobUpgrades: [{ id: "piercingarrow", level: 2 }, { id: "pinningshot", level: 1 }, { id: "fallingstar", level: 4 }], jobSince: 900_000 };
    const says = async (room: PlainsRoom<Conn>, conn: Conn, extra: Record<string, unknown>) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...extra }));
    };
    const room4 = async () => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? ARCHER : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 3 });
      await says(made.room, "three", { upgrades: true, upgradeSet: 3 });
      await says(made.room, "two", { upgrades: true, upgradeSet: 2 });
      await says(made.room, "one", { upgrades: true });
      await says(made.room, "none", {});
      const field = made.field();
      for (const id of ["a", "three", "two", "one", "none"]) Object.assign(field.fighters[id], { x: id === "a" ? 0 : -6, z: 0, hp: 9999 });
      field.fighters.a.heading = Math.PI / 2;
      field.monsters = [slime(900, 2), slime(901, 3.5)];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      return made;
    };
    const eventsOf = (messages: WholeServerMessage[]) => statesOf(messages).flatMap((state) => state.events);
    const named = (messages: WholeServerMessage[], kind: "cast" | "hit" | "shot") => [...new Set(eventsOf(messages).flatMap((e) => (e.kind === kind ? [e.skill] : [])))];

    test("the welcome lists the Archer's upgrades only to a phone that knows the third round", async () => {
      for (const [extra, upgrades] of [
        [{ upgrades: true, upgradeSet: 3 }, ARCHER.jobUpgrades],
        [{ upgrades: true, upgradeSet: 4 }, ARCHER.jobUpgrades],
        [{ upgrades: true, upgradeSet: 2 }, undefined],
        [{ upgrades: true }, undefined],
        [{}, undefined],
      ] as const) {
        const { room, to } = setup({ joined: () => ARCHER });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        expect(welcome, JSON.stringify(extra)).toMatchObject({ jobSkills: ARCHER.jobSkills });
        expect(welcome && "jobUpgrades" in welcome ? welcome.jobUpgrades : undefined, JSON.stringify(extra)).toEqual(inOldRanks(upgrades));
      }
    });

    test("a Piercing Arrow reaches a phone on this build by its name, and older ones as Double Shot, its arrow and every hit", async () => {
      const { room, step, to } = await room4();
      await room.message("a", JSON.stringify({ t: "skill", skill: "doubleshot", phase: "cast" }));
      step(20);
      for (const conn of ["a", "three"]) expect([named(to(conn), "cast"), named(to(conn), "shot"), named(to(conn), "hit")], conn).toEqual([["piercingarrow"], ["piercingarrow"], ["piercingarrow"]]);
      for (const conn of ["two", "one", "none"]) expect([named(to(conn), "cast"), named(to(conn), "shot"), named(to(conn), "hit")], conn).toEqual([["doubleshot"], ["doubleshot"], ["doubleshot"]]);
      // Both slimes in the line are hit, and every phone is told both.
      for (const conn of ["three", "two", "none"]) expect(eventsOf(to(conn)).flatMap((e) => (e.kind === "hit" ? [e.monster] : [])).sort()).toEqual([900, 901]);
      for (const conn of ["two", "one", "none"]) expect(to(conn).some((m) => /tripleshot|piercingarrow|pinningshot|scattershot|arrowstorm|fallingstar/.test(JSON.stringify(m)))).toBe(false);
    });

    test("a Falling Star pressed as Arrow Rain on an older phone lands as one, and is told to it as Arrow Rain", async () => {
      const { room, step, to, field } = await room4();
      await room.message("a", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "charge" }));
      step(8);
      await room.message("a", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "release", held: 400, spot: { x: 2, z: 0 } }));
      step(30);
      expect(named(to("three"), "cast")).toEqual(["fallingstar"]);
      expect(named(to("three"), "hit")).toEqual(["fallingstar"]);
      expect(named(to("two"), "cast")).toEqual(["arrowrain"]);
      expect(named(to("two"), "hit")).toEqual(["arrowrain"]);
      expect(field().fighters.a.readyAt.fallingstar).toBeGreaterThan(0);
    });

    test("a Pinning Shot's pin is sent on the monster while it lasts", async () => {
      const { room, step, to, field } = await room4();
      await room.message("a", JSON.stringify({ t: "skill", skill: "rollshot", phase: "cast" }));
      step(10);
      const pinnedUntil = field().monsters.find((m) => m.id === 900)?.pinnedUntil;
      expect(pinnedUntil).toBeGreaterThan(0);
      const seen = statesOf(to("three")).flatMap((state) => state.monsters).filter((m) => m.id === 900 && m.pinnedUntil !== undefined);
      expect(seen.at(-1)?.pinnedUntil).toBe(pinnedUntil);
      expect(seen.at(-1)?.pinnedAt).toBe(field().monsters.find((m) => m.id === 900)?.pinnedAt);
      expect(seen.at(-1)?.pinnedAt).toBeGreaterThan(0);
    });

    test("a cooldown already running on an Archer's upgrade is told to an older phone on the skill it comes from", async () => {
      const now = 1_000_000;
      const combat = { readyAt: { piercingarrow: now + 4000, pinningshot: now + 900, fallingstar: now + 8000 } };
      for (const [extra, readyAt] of [
        [{ upgrades: true, upgradeSet: 3 }, combat.readyAt],
        [{ upgrades: true, upgradeSet: 2 }, { doubleshot: now + 4000, rollshot: now + 900, arrowrain: now + 8000 }],
        [{}, { doubleshot: now + 4000, rollshot: now + 900, arrowrain: now + 8000 }],
      ] as const) {
        const { room, to } = setup({ map: "plains1", joined: () => ({ ...ARCHER, combat }) });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        expect(welcome && "readyAt" in welcome ? welcome.readyAt : undefined, JSON.stringify(extra)).toEqual(readyAt);
      }
    });
  });

  // The fourth round (the Rogue's six): a phone on the build with the Archer's third round (upgradeSet: 3) knows them
  // by the skill they come from, as does every phone before it.
  describe("the fourth round of upgrades", () => {
    const ROGUE: Joined = { name: "Rogue R", look: LOOK, level: 20, exp: 0, batch: 1, spoils: {}, job: "rogue", jobSkills: [{ id: "twinstab", level: 10 }, { id: "dodge", level: 10 }, { id: "fanofknives", level: 10 }], jobUpgrades: [{ id: "backstab", level: 2 }, { id: "shadowstep", level: 1 }, { id: "bladestorm", level: 3 }], jobSince: 900_000 };
    const says = async (room: PlainsRoom<Conn>, conn: Conn, extra: Record<string, unknown>) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...extra }));
    };
    const room5 = async () => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? ROGUE : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 4 });
      await says(made.room, "four", { upgrades: true, upgradeSet: 4 });
      await says(made.room, "three", { upgrades: true, upgradeSet: 3 });
      await says(made.room, "one", { upgrades: true });
      await says(made.room, "none", {});
      const field = made.field();
      for (const id of ["a", "four", "three", "one", "none"]) Object.assign(field.fighters[id], { x: id === "a" ? 0 : -6, z: 0, hp: 9999 });
      field.fighters.a.heading = Math.PI / 2;
      field.monsters = [slime(900, 2), slime(901, 3.5)];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      return made;
    };
    const eventsOf = (messages: WholeServerMessage[]) => statesOf(messages).flatMap((state) => state.events);
    const named = (messages: WholeServerMessage[], kind: "cast" | "hit") => [...new Set(eventsOf(messages).flatMap((e) => (e.kind === kind ? [e.skill] : [])))];
    const ROGUE_UPGRADES = /triplestab|backstab|shadowstep|smokebomb|bladestorm|daggervolley/;

    test("the welcome lists the Rogue's upgrades only to a phone that knows the fourth round", async () => {
      for (const [extra, upgrades] of [
        [{ upgrades: true, upgradeSet: 4 }, ROGUE.jobUpgrades],
        [{ upgrades: true, upgradeSet: 3 }, undefined],
        [{ upgrades: true }, undefined],
        [{}, undefined],
      ] as const) {
        const { room, to } = setup({ joined: () => ROGUE });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        expect(welcome, JSON.stringify(extra)).toMatchObject({ jobSkills: ROGUE.jobSkills });
        expect(welcome && "jobUpgrades" in welcome ? welcome.jobUpgrades : undefined, JSON.stringify(extra)).toEqual(inOldRanks(upgrades));
      }
    });

    test("a Backstab held and let go as Twin Stab on an older phone lands, and is told to older phones as Twin Stab", async () => {
      const { room, step, to, field } = await room5();
      await room.message("a", JSON.stringify({ t: "skill", skill: "twinstab", phase: "charge" }));
      step(8);
      await room.message("a", JSON.stringify({ t: "skill", skill: "twinstab", phase: "release", heldMs: 400 }));
      step(10);
      for (const conn of ["a", "four"]) expect([named(to(conn), "cast"), named(to(conn), "hit")], conn).toEqual([["backstab"], ["backstab"]]);
      for (const conn of ["three", "one", "none"]) expect([named(to(conn), "cast"), named(to(conn), "hit")], conn).toEqual([["twinstab"], ["twinstab"]]);
      for (const conn of ["three", "one", "none"]) expect(to(conn).some((m) => ROGUE_UPGRADES.test(JSON.stringify(m))), conn).toBe(false);
      // The Rogue stands behind the slime it stabbed.
      expect(field().fighters.a.x).toBeCloseTo(2.9, 1);
      expect(field().fighters.a.readyAt.backstab).toBeGreaterThan(0);
    });

    test("a Shadow Step's primed stab is sent on the fighter while it lasts, but not to a phone from before classes", async () => {
      const { room, step, to } = await room5();
      await room.message("a", JSON.stringify({ t: "skill", skill: "dodge", phase: "cast" }));
      step(4);
      for (const conn of ["four", "three"]) {
        const seen = statesOf(to(conn)).flatMap((state) => state.fighters).filter((f) => f.id === "a" && f.primedUntil !== undefined);
        expect(seen.length, conn).toBeGreaterThan(0);
      }
      const beginner = setup({ map: "plains1", joined: (id) => (id === "a" ? ROGUE : WATCHER) });
      await says(beginner.room, "a", { upgrades: true, upgradeSet: 4 });
      beginner.room.open("old");
      await beginner.room.message("old", JSON.stringify({ t: "hello", token: "ok:old", appVersion: "2.15.0" }));
      await beginner.room.message("a", JSON.stringify({ t: "skill", skill: "dodge", phase: "cast" }));
      beginner.step(4);
      expect(statesOf(beginner.to("old")).flatMap((state) => state.fighters).some((f) => f.id === "a" && f.primedUntil !== undefined)).toBe(false);
    });
  });

  // The fifth round (the Warrior's six): a phone on the build with the Rogue's fourth round (upgradeSet: 4) knows them
  // by the skill they come from, as does every phone before it.
  describe("the fifth round of upgrades", () => {
    const WARRIOR: Joined = { name: "Warrior W", look: LOOK, level: 20, exp: 0, batch: 1, spoils: {}, job: "warrior", jobSkills: [{ id: "cleave", level: 10 }, { id: "rush", level: 10 }, { id: "ironwall", level: 10 }], jobUpgrades: [{ id: "crushingblow", level: 2 }, { id: "stunningcharge", level: 1 }, { id: "fortress", level: 3 }], jobSince: 900_000 };
    const says = async (room: PlainsRoom<Conn>, conn: Conn, extra: Record<string, unknown>) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...extra }));
    };
    const room5 = async () => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? WARRIOR : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 5 });
      await says(made.room, "five", { upgrades: true, upgradeSet: 5 });
      await says(made.room, "four", { upgrades: true, upgradeSet: 4 });
      await says(made.room, "one", { upgrades: true });
      await says(made.room, "none", {});
      const field = made.field();
      for (const id of ["a", "five", "four", "one", "none"]) Object.assign(field.fighters[id], { x: id === "a" ? 0 : -6, z: 0, hp: 9999 });
      field.fighters.a.heading = Math.PI / 2;
      field.monsters = [slime(900, 1.5), slime(901, 6)];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      return made;
    };
    const eventsOf = (messages: WholeServerMessage[]) => statesOf(messages).flatMap((state) => state.events);
    const named = (messages: WholeServerMessage[], kind: "cast" | "hit") => [...new Set(eventsOf(messages).flatMap((e) => (e.kind === kind ? [e.skill] : [])))];
    const WARRIOR_UPGRADES = /crushingblow|whirlwind|stunningcharge|trample|fortress|warcry/;

    test("the welcome lists the Warrior's upgrades only to a phone that knows the fifth round", async () => {
      for (const [extra, upgrades] of [
        [{ upgrades: true, upgradeSet: 5 }, WARRIOR.jobUpgrades],
        [{ upgrades: true, upgradeSet: 4 }, undefined],
        [{ upgrades: true }, undefined],
        [{}, undefined],
      ] as const) {
        const { room, to } = setup({ joined: () => WARRIOR });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        expect(welcome, JSON.stringify(extra)).toMatchObject({ jobSkills: WARRIOR.jobSkills });
        expect(welcome && "jobUpgrades" in welcome ? welcome.jobUpgrades : undefined, JSON.stringify(extra)).toEqual(inOldRanks(upgrades));
      }
    });

    test("a Crushing Blow held and let go as Cleave on an older phone lands, and is told to older phones as Cleave", async () => {
      const { room, step, to, field } = await room5();
      await room.message("a", JSON.stringify({ t: "skill", skill: "cleave", phase: "charge" }));
      step(8);
      await room.message("a", JSON.stringify({ t: "skill", skill: "cleave", phase: "release", heldMs: 1200 }));
      step(14);
      for (const conn of ["a", "five"]) expect([named(to(conn), "cast"), named(to(conn), "hit")], conn).toEqual([["crushingblow"], ["crushingblow"]]);
      for (const conn of ["four", "one", "none"]) expect([named(to(conn), "cast"), named(to(conn), "hit")], conn).toEqual([["cleave"], ["cleave"]]);
      for (const conn of ["four", "one", "none"]) expect(to(conn).some((m) => WARRIOR_UPGRADES.test(JSON.stringify(m))), conn).toBe(false);
      expect(field().fighters.a.readyAt.crushingblow).toBeGreaterThan(0);
    });

    test("a Stunning Charge pressed as Charge stuns its slime, which every phone is sent as stunned", async () => {
      const { room, step, to, field } = await room5();
      await room.message("a", JSON.stringify({ t: "skill", skill: "rush", phase: "cast" }));
      step(4);
      expect(field().monsters.find((m) => m.id === 900)?.dazedUntil).toBeGreaterThan(field().now);
      for (const conn of ["five", "four", "none"]) {
        expect(statesOf(to(conn)).flatMap((state) => state.monsters).some((m) => m.id === 900 && m.dazedUntil !== undefined), conn).toBe(true);
        if (conn !== "five") expect(named(to(conn), "cast"), conn).toEqual(["rush"]);
      }
    });

    test("Fortress is sent on the fighter, steady, while it lasts, but not to a phone from before classes", async () => {
      const { room, step, to } = await room5();
      await room.message("a", JSON.stringify({ t: "skill", skill: "ironwall", phase: "cast" }));
      step(4);
      for (const conn of ["five", "four"]) {
        const seen = statesOf(to(conn)).flatMap((state) => state.fighters).filter((f) => f.id === "a" && f.steady === true && f.wallUntil !== undefined);
        expect(seen.length, conn).toBeGreaterThan(0);
      }
      const beginner = setup({ map: "plains1", joined: (id) => (id === "a" ? WARRIOR : WATCHER) });
      await says(beginner.room, "a", { upgrades: true, upgradeSet: 5 });
      beginner.room.open("old");
      await beginner.room.message("old", JSON.stringify({ t: "hello", token: "ok:old", appVersion: "2.15.0" }));
      await beginner.room.message("a", JSON.stringify({ t: "skill", skill: "ironwall", phase: "cast" }));
      beginner.step(4);
      expect(statesOf(beginner.to("old")).flatMap((state) => state.fighters).some((f) => f.id === "a" && (f.steady !== undefined || f.wallUntil !== undefined))).toBe(false);
    });
  });

  describe("the sixth round: the Mage's layer 3", () => {
    // Twin Claw, Fireball and Pyroblast; Blink, Warp and Singularity; all at rank 5 but the layer 3s at 1.
    const PATHS: Joined = { name: "Mage M", look: LOOK, level: 30, exp: 0, batch: 1, spoils: {}, job: "mage", classRanks: [{ id: "twinclaw", level: 5 }, { id: "blink", level: 5 }, { id: "fireball", level: 5 }, { id: "warp", level: 5 }, { id: "pyroblast", level: 1 }, { id: "singularity", level: 1 }], jobSince: 900_000 };
    const says = async (room: PlainsRoom<Conn>, conn: Conn, extra: Record<string, unknown>) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...extra }));
    };
    const room6 = async () => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? PATHS : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 6 });
      await says(made.room, "six", { upgrades: true, upgradeSet: 6 });
      await says(made.room, "five", { upgrades: true, upgradeSet: 5 });
      await says(made.room, "one", { upgrades: true });
      await says(made.room, "none", {});
      const field = made.field();
      for (const id of ["a", "six", "five", "one", "none"]) Object.assign(field.fighters[id], { x: id === "a" ? 0 : -6, z: 0, hp: 9999 });
      field.fighters.a.heading = Math.PI / 2;
      field.monsters = [slime(900, 2), slime(901, 2.6)];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      return made;
    };
    const eventsOf = (messages: WholeServerMessage[]) => statesOf(messages).flatMap((state) => state.events);
    const named = (messages: WholeServerMessage[], kind: "cast" | "hit") => [...new Set(eventsOf(messages).flatMap((e) => (e.kind === kind ? [e.skill] : [])))];
    const LAYER3 = /clawbarrage|pyroblast|singularity|shockstep|hallowedground|lifeward/;

    test("the welcome lists a layer 3 only to a phone that knows the sixth round; others get the upgrade it grows from", async () => {
      for (const [extra, upgrades] of [
        [{ upgrades: true, upgradeSet: 6 }, ["fireball", "warp", "pyroblast", "singularity"]],
        [{ upgrades: true, upgradeSet: 5 }, ["fireball", "warp"]],
        [{ upgrades: true }, ["fireball"]],
        [{}, undefined],
      ] as const) {
        const { room, to } = setup({ joined: () => PATHS });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        const sent = welcome && "jobUpgrades" in welcome ? welcome.jobUpgrades?.map((entry) => entry.id) : undefined;
        expect(sent, JSON.stringify(extra)).toEqual(upgrades);
      }
    });

    test("a Pyroblast pressed as Twin Claw lands with its burn, told as a Fireball to rounds 1 to 5 and as Twin Claw before upgrades; its burn's ticks to them as plain hits", async () => {
      const { room, step, to, field } = await room6();
      await room.message("a", JSON.stringify({ t: "skill", skill: "twinclaw", phase: "cast" }));
      // The ball lands 550 ms in, and the three burns a second apart after it.
      step(90);
      expect(field().fighters.a.readyAt.pyroblast).toBeGreaterThan(0);
      for (const conn of ["a", "six"]) expect([named(to(conn), "cast"), named(to(conn), "hit")], conn).toEqual([["pyroblast"], ["pyroblast"]]);
      // A phone before the `burn` flag (round 6) plays a knockback for any of its own hits that names a skill: it is told
      // each tick as a plain hit, a number with no push (Fable on #1020).
      for (const conn of ["five", "one"]) expect([named(to(conn), "cast"), named(to(conn), "hit")], conn).toEqual([["fireball"], ["fireball", undefined]]);
      expect([named(to("none"), "cast"), named(to("none"), "hit")], "none").toEqual([["twinclaw"], ["twinclaw", undefined]]);
      const ticks = eventsOf(to("five")).filter((e) => e.kind === "hit" && e.monster === 900);
      expect(ticks.map((e) => e.kind === "hit" && [e.skill, e.burn])).toEqual([["fireball", undefined], [undefined, undefined], [undefined, undefined], [undefined, undefined]]);
      for (const conn of ["five", "one", "none"]) expect(to(conn).some((m) => LAYER3.test(JSON.stringify(m))), conn).toBe(false);
      // The burn's ticks are hits on the first slime after the ball's: no shot is drawn for them.
      const burns = eventsOf(to("six")).filter((e) => e.kind === "hit" && e.monster === 900);
      expect(burns).toHaveLength(4);
      expect(burns.map((e) => e.kind === "hit" && e.from !== undefined)).toEqual([true, false, false, false]);
    });

    test("a Singularity pressed as Blink keeps its drag for a phone that draws Warp's, and is a push from the far side before that", async () => {
      const { room, step, to } = await room6();
      await room.message("a", JSON.stringify({ t: "skill", skill: "blink", phase: "cast" }));
      step(80);
      const hits = (conn: Conn) => eventsOf(to(conn)).filter((e): e is Extract<typeof e, { kind: "hit" }> => e.kind === "hit");
      expect(named(to("five"), "cast")).toEqual(["warp"]);
      expect(hits("five").some((hit) => hit.pull !== undefined)).toBe(true);
      expect(named(to("one"), "cast")).toEqual(["blink"]);
      expect(hits("one").every((hit) => hit.pull === undefined)).toBe(true);
      expect(hits("one").some((hit) => hit.pushedFrom !== undefined)).toBe(true);
    });
  });
  describe("the eighth round: the Rogue's layer 3", () => {
    // Fan of Knives, Blade Storm and Cyclone; Fan of Knives, Dagger Volley and Barbed Volley.
    const ROGUE = (third: "cyclone" | "barbedvolley"): Joined => ({ name: "Rogue A", look: LOOK, level: 30, exp: 0, batch: 1, spoils: {}, job: "rogue", classRanks: [{ id: "twinstab", level: 5 }, { id: "dodge", level: 5 }, { id: "fanofknives", level: 5 }, { id: third === "cyclone" ? "bladestorm" : "daggervolley", level: 5 }, { id: third, level: 1 }], jobSince: 900_000 });
    const says = async (room: PlainsRoom<Conn>, conn: Conn, extra: Record<string, unknown>) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...extra }));
    };
    const room8 = async (third: "cyclone" | "barbedvolley") => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? ROGUE(third) : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 8 });
      await says(made.room, "eight", { upgrades: true, upgradeSet: 8 });
      await says(made.room, "seven", { upgrades: true, upgradeSet: 7 });
      await says(made.room, "none", {});
      const field = made.field();
      for (const id of ["a", "eight", "seven", "none"]) Object.assign(field.fighters[id], { x: id === "a" ? 0 : -6, z: 0, hp: 9999 });
      field.fighters.a.heading = Math.PI / 2;
      field.monsters = [slime(900, 1.5)];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      return made;
    };
    const statesFor = (messages: WholeServerMessage[]) => statesOf(messages);
    const named = (messages: WholeServerMessage[], kind: "cast" | "hit") => [...new Set(statesFor(messages).flatMap((state) => state.events).flatMap((e) => (e.kind === kind ? [e.skill] : [])))];
    const LAYER3 = /flurry|assassinate|twinshadows|smokescreen|cyclone|barbedvolley/;

    test("the welcome lists a layer 3 only to a phone that knows the eighth round; others get the upgrade it grows from", async () => {
      for (const [extra, upgrades] of [
        [{ upgrades: true, upgradeSet: 8 }, ["bladestorm", "cyclone"]],
        [{ upgrades: true, upgradeSet: 7 }, ["bladestorm"]],
        [{}, undefined],
      ] as const) {
        const { room, to } = setup({ joined: () => ROGUE("cyclone") });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        const sent = welcome && "jobUpgrades" in welcome ? welcome.jobUpgrades?.map((entry) => entry.id) : undefined;
        expect(sent, JSON.stringify(extra)).toEqual(upgrades);
      }
    });

    test("a Cyclone pressed as Fan of Knives is told as a Blade Storm to round 7 and as Fan of Knives before upgrades", async () => {
      const { room, step, to } = await room8("cyclone");
      await room.message("a", JSON.stringify({ t: "skill", skill: "fanofknives", phase: "cast" }));
      step(30);
      for (const conn of ["a", "eight"]) expect([named(to(conn), "cast"), named(to(conn), "hit")], conn).toEqual([["cyclone"], ["cyclone"]]);
      expect([named(to("seven"), "cast"), named(to("seven"), "hit")]).toEqual([["bladestorm"], ["bladestorm"]]);
      expect([named(to("none"), "cast"), named(to("none"), "hit")]).toEqual([["fanofknives"], ["fanofknives"]]);
      for (const conn of ["seven", "none"]) expect(to(conn).some((m) => LAYER3.test(JSON.stringify(m))), conn).toBe(false);
    });

    test("a torn barb is told to a phone from before the `burn` flag as a plain hit, which it plays no push for", async () => {
      const made = await room8("barbedvolley");
      const { room, step, to } = made;
      await says(room, "five", { upgrades: true, upgradeSet: 5 });
      Object.assign(made.field().fighters.five, { x: -6, z: 0, hp: 9999 });
      // Close, so the Rogue's stabs reach it after the volley's push.
      made.field().monsters[0].x = 0.8;
      await room.message("a", JSON.stringify({ t: "skill", skill: "fanofknives", phase: "cast" }));
      step(12);
      made.field().fighters.a.input.attack = true;
      step(30);
      const hits = (conn: string) => statesFor(to(conn)).flatMap((state) => state.events).filter((e): e is Extract<typeof e, { kind: "hit" }> => e.kind === "hit" && e.by === "a");
      const torn = hits("eight").filter((e) => e.torn);
      expect(torn.length).toBeGreaterThanOrEqual(1);
      expect(torn.every((e) => e.burn && e.skill === "barbedvolley")).toBe(true);
      const plain = hits("five").filter((e) => e.at === torn[0].at && e.damage === torn[0].damage);
      expect(plain).toHaveLength(1);
      expect([plain[0].skill, plain[0].burn, plain[0].torn]).toEqual([undefined, undefined, undefined]);
      // Round 7 knows `burn`: it keeps the hit, told as the Dagger Volley it knows.
      expect(hits("seven").filter((e) => e.torn).map((e) => e.skill)).toEqual(torn.map(() => "daggervolley"));
    });

    test("a barb travels on the monster it is in (`barbedUntil`), which an older phone ignores", async () => {
      const { room, step, to } = await room8("barbedvolley");
      await room.message("a", JSON.stringify({ t: "skill", skill: "fanofknives", phase: "cast" }));
      step(12);
      const seen = statesFor(to("seven")).flatMap((state) => state.monsters ?? []).find((m) => m.id === 900 && m.barbedUntil !== undefined);
      expect(seen?.barbedUntil).toBeGreaterThan(0);
      expect(named(to("seven"), "hit")).toEqual(["daggervolley"]);
    });
  });

  describe("the ninth round: the Warrior's layer 3", () => {
    // Cleave, Whirlwind and Tempest; Iron Wall, War Cry and Rallying Cry.
    const WARRIOR: Joined = { name: "Warrior A", look: LOOK, level: 30, exp: 0, batch: 1, spoils: {}, job: "warrior", classRanks: [{ id: "cleave", level: 5 }, { id: "rush", level: 5 }, { id: "ironwall", level: 5 }, { id: "whirlwind", level: 5 }, { id: "tempest", level: 1 }, { id: "warcry", level: 5 }, { id: "rallyingcry", level: 1 }], jobSince: 900_000 };
    const says = async (room: PlainsRoom<Conn>, conn: Conn, extra: Record<string, unknown>) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...extra }));
    };
    const room9 = async () => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? WARRIOR : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 9 });
      await says(made.room, "nine", { upgrades: true, upgradeSet: 9 });
      await says(made.room, "eight", { upgrades: true, upgradeSet: 8 });
      await says(made.room, "none", {});
      const field = made.field();
      for (const id of ["a", "nine", "eight", "none"]) Object.assign(field.fighters[id], { x: id === "a" ? 0 : -6, z: 0, hp: 9999 });
      field.monsters = [slime(900, 1.5)];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      return made;
    };
    const named = (messages: WholeServerMessage[], kind: "cast" | "hit") => [...new Set(statesOf(messages).flatMap((state) => state.events).flatMap((e) => (e.kind === kind ? [e.skill] : [])))];
    const LAYER3 = /staggerblow|tempest|juggernaut|batteringram|thornwall|rallyingcry/;

    test("the welcome lists a layer 3 only to a phone that knows the ninth round; others get the upgrade it grows from", async () => {
      for (const [extra, upgrades] of [
        [{ upgrades: true, upgradeSet: 9 }, ["whirlwind", "warcry", "tempest", "rallyingcry"]],
        [{ upgrades: true, upgradeSet: 8 }, ["whirlwind", "warcry"]],
        [{}, undefined],
      ] as const) {
        const { room, to } = setup({ joined: () => WARRIOR });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        const sent = welcome && "jobUpgrades" in welcome ? welcome.jobUpgrades?.map((entry) => entry.id) : undefined;
        expect(sent, JSON.stringify(extra)).toEqual(upgrades);
      }
    });

    test("a Tempest held as Cleave hits while held, told as a Whirlwind to round 8 and as Cleave before upgrades, held and hitting alike", async () => {
      const { room, step, to } = await room9();
      await room.message("a", JSON.stringify({ t: "skill", skill: "cleave", phase: "charge" }));
      step(20);
      for (const conn of ["a", "nine"]) expect(named(to(conn), "hit"), conn).toEqual(["tempest"]);
      expect(named(to("eight"), "hit")).toEqual(["whirlwind"]);
      expect(named(to("none"), "hit")).toEqual(["cleave"]);
      const charged = (conn: string) => [...new Set(statesOf(to(conn)).flatMap((state) => state.fighters).flatMap((f) => (f.id === "a" && f.charged !== undefined ? [f.charged] : [])))];
      expect([charged("nine"), charged("eight"), charged("none")]).toEqual([["tempest"], ["whirlwind"], ["cleave"]]);
      for (const conn of ["eight", "none"]) expect(to(conn).some((m) => LAYER3.test(JSON.stringify(m))), conn).toBe(false);
    });

    test("a Rallying Cry pressed as Iron Wall: the players near it are told their lift, with when it ends", async () => {
      const made = await room9();
      const { room, step, to } = made;
      Object.assign(made.field().fighters.nine, { x: 2, z: 0 });
      await room.message("a", JSON.stringify({ t: "skill", skill: "ironwall", phase: "cast" }));
      step(4);
      const seen = statesOf(to("nine")).flatMap((state) => state.fighters).filter((f) => f.id === "nine" && f.rally !== undefined);
      expect(seen.length).toBeGreaterThan(0);
      expect(seen[0].rally).toBeCloseTo(rallyOf(1), 5);
      expect(seen[0].rallyUntil).toBeGreaterThan(made.field().now);
      expect(named(to("eight"), "cast")).toEqual(["warcry"]);
    });

    // Fable on #1023: a phone from before round 9 doesn't predict the lift's pace, so the room doesn't give it one.
    test("a player whose phone is from before round 9 is lifted in damage, not pace; one on round 9 in both", async () => {
      const made = await room9();
      const field = made.field();
      Object.assign(field.fighters.nine, { x: 2, z: 0 });
      Object.assign(field.fighters.eight, { x: 0, z: 2 });
      await made.room.message("a", JSON.stringify({ t: "skill", skill: "ironwall", phase: "cast" }));
      made.step(4);
      expect(field.fighters.nine.rally?.walk).toBeUndefined();
      expect(field.fighters.eight.rally).toMatchObject({ more: rallyOf(1), walk: false });
    });
  });

  describe("the tenth round: the Mage's fourth skill", () => {
    // Twin Claw, Blink, Group Heal at the top; Arcane Orb from Lv. 20, Orb Explosion under it.
    const MAGE: Joined = { name: "Mage A", look: LOOK, level: 30, exp: 0, batch: 1, spoils: {}, job: "mage", classRanks: [{ id: "twinclaw", level: 5 }, { id: "blink", level: 5 }, { id: "groupheal", level: 5 }, { id: "arcaneorb", level: 5 }, { id: "orbexplosion", level: 1 }], jobSince: 900_000 };
    const says = async (room: PlainsRoom<Conn>, conn: Conn, extra: Record<string, unknown>) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...extra }));
    };
    const ORB = /arcaneorb|meteororb|orbexplosion|meteorshower|chainreaction/;

    test("the welcome lists Arcane Orb and Orb Explosion only to a phone that knows the tenth round", async () => {
      for (const [extra, knows] of [
        [{ upgrades: true, upgradeSet: 10 }, true],
        [{ upgrades: true, upgradeSet: 9 }, false],
        [{}, false],
      ] as const) {
        const { room, to } = setup({ joined: () => MAGE });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        expect(ORB.test(JSON.stringify(welcome)), JSON.stringify(extra)).toBe(knows);
        expect(JSON.stringify(welcome), JSON.stringify(extra)).toContain("groupheal");
      }
    });

    test("an orb is told only to a phone that knows the tenth round; to the others its hits are plain hits", async () => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? MAGE : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 10 });
      await says(made.room, "ten", { upgrades: true, upgradeSet: 10 });
      await says(made.room, "nine", { upgrades: true, upgradeSet: 9 });
      await says(made.room, "none", {});
      const field = made.field();
      for (const id of ["a", "ten", "nine", "none"]) Object.assign(field.fighters[id], { x: id === "a" ? 0 : -6, z: 0, heading: 0, hp: 9999 });
      field.monsters = [{ ...slime(900, 0), z: 2 }];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      await made.room.message("a", JSON.stringify({ t: "skill", skill: "arcaneorb", phase: "cast" }));
      made.step(40);
      const hitsTo = (conn: string) => statesOf(made.to(conn)).flatMap((state) => state.events).filter((e) => e.kind === "hit" && e.monster === 900);
      for (const conn of ["ten", "nine", "none"]) expect(hitsTo(conn).length, conn).toBeGreaterThan(0);
      expect(ORB.test(JSON.stringify(made.to("ten")))).toBe(true);
      for (const conn of ["nine", "none"]) expect(ORB.test(JSON.stringify(made.to(conn))), conn).toBe(false);
      // No `from`, or an older phone draws each as a claw flying from the Mage.
      for (const conn of ["nine", "none"]) expect(hitsTo(conn).every((e) => !("from" in e)), conn).toBe(true);
    });

    test("a Mage holding a Meteor Shower is sent to an older phone as holding nothing, and to a round-10 phone as holding it", async () => {
      const SHOWER: Joined = { ...MAGE, classRanks: [{ id: "twinclaw", level: 5 }, { id: "blink", level: 5 }, { id: "groupheal", level: 5 }, { id: "arcaneorb", level: 5 }, { id: "meteororb", level: 5 }, { id: "meteorshower", level: 1 }] };
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? SHOWER : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 10 });
      await says(made.room, "ten", { upgrades: true, upgradeSet: 10 });
      await says(made.room, "nine", { upgrades: true, upgradeSet: 9 });
      const field = made.field();
      for (const id of ["a", "ten", "nine"]) Object.assign(field.fighters[id], { x: id === "a" ? 0 : -6, z: 0, hp: 9999 });
      field.monsters = [];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      await made.room.message("a", JSON.stringify({ t: "skill", skill: "arcaneorb", phase: "charge" }));
      made.step(5);
      const held = (conn: string) => statesOf(made.to(conn)).flatMap((state) => state.fighters).filter((f) => f.id === "a");
      expect(held("ten").some((f) => f.charged === "meteorshower" && f.charging !== null)).toBe(true);
      expect(held("nine").length).toBeGreaterThan(0);
      expect(held("nine").every((f) => f.charged === undefined && f.chargedRank === undefined && (f.charging ?? null) === null)).toBe(true);
    });
  });

  test("the welcome lists a mastery only to a phone that knows the fourteenth round", async () => {
    const MASTER: Joined = { name: "Mage M", look: LOOK, level: 75, exp: 0, batch: 1, spoils: {}, job: "mage", classRanks: [{ id: "twinclaw", level: 5 }, { id: "tripleclaw", level: 5 }, { id: "clawbarrage", level: 5 }, { id: "endlessclaws", level: 2 }], gear: {}, equipped: { sword: "starter-sword", helmet: null, body: null } };
    for (const [upgradeSet, knows] of [[14, true], [13, false]] as const) {
      const { room, to } = setup({ joined: () => MASTER });
      room.open("a");
      await room.message("a", JSON.stringify({ t: "hello", token: "ok:a", appVersion: CLASS_MIN_APP_VERSION, upgrades: true, upgradeSet }));
      const welcome = JSON.stringify(to("a").find((m) => m.t === "welcome"));
      expect(welcome.includes("endlessclaws"), String(upgradeSet)).toBe(knows);
      expect(welcome).toContain("clawbarrage");
    }
  });

  describe("the thirteenth round: the Warrior's fourth skill", () => {
    // Cleave, Charge, Iron Wall at the top; Leap from Lv. 20, Guardian Leap and Last Stand under it.
    const WARRIOR: Joined = { name: "Warrior W", look: LOOK, level: 30, exp: 0, batch: 1, spoils: {}, job: "warrior", classRanks: [{ id: "cleave", level: 5 }, { id: "rush", level: 5 }, { id: "ironwall", level: 5 }, { id: "leap", level: 5 }, { id: "guardianleap", level: 5 }, { id: "laststand", level: 1 }], jobSince: 900_000 };
    const says = async (room: PlainsRoom<Conn>, conn: Conn, extra: Record<string, unknown>) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...extra }));
    };
    const LEAPS = /"(leap|earthquake|aftershock|guardianleap|laststand)"/;

    test("the welcome lists Leap and its upgrades only to a phone that knows the thirteenth round", async () => {
      for (const [extra, knows] of [
        [{ upgrades: true, upgradeSet: 13 }, true],
        [{ upgrades: true, upgradeSet: 12 }, false],
        [{}, false],
      ] as const) {
        const { room, to } = setup({ joined: () => WARRIOR });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        expect(LEAPS.test(JSON.stringify(welcome)), JSON.stringify(extra)).toBe(knows);
        expect(JSON.stringify(welcome), JSON.stringify(extra)).toContain("ironwall");
      }
    });

    test("a Last Stand's leap and steadiness are told only to a phone that knows the thirteenth round; to the others its landing is plain hits", async () => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? WARRIOR : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 13 });
      await says(made.room, "thirteen", { upgrades: true, upgradeSet: 13 });
      await says(made.room, "twelve", { upgrades: true, upgradeSet: 12 });
      await says(made.room, "none", {});
      const field = made.field();
      for (const id of ["a", "thirteen", "twelve", "none"]) Object.assign(field.fighters[id], { x: id === "a" ? 0 : -6, z: 0, heading: 0, hp: 9999 });
      field.monsters = [{ ...slime(900, 0), z: 3.3, hp: 500_000 }];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      await made.room.message("a", JSON.stringify({ t: "skill", skill: "laststand", phase: "charge" }));
      made.step(8);
      await made.room.message("a", JSON.stringify({ t: "skill", skill: "laststand", phase: "release", heldMs: 400, spot: { x: 0, z: 3 } }));
      made.step(20);
      expect(field.fighters.a.steadyUntil ?? 0).toBeGreaterThan(field.now);
      const hitsTo = (conn: string) => statesOf(made.to(conn)).flatMap((state) => state.events).filter((e) => e.kind === "hit" && e.monster === 900);
      for (const conn of ["thirteen", "twelve", "none"]) expect(hitsTo(conn).length, conn).toBeGreaterThan(0);
      const fightersTo = (conn: string) => statesOf(made.to(conn)).flatMap((state) => state.fighters).filter((f) => f.id === "a");
      expect(fightersTo("thirteen").some((f) => f.steadyUntil !== undefined)).toBe(true);
      expect(LEAPS.test(JSON.stringify(made.to("thirteen")))).toBe(true);
      for (const conn of ["twelve", "none"]) {
        expect(LEAPS.test(JSON.stringify(made.to(conn))), conn).toBe(false);
        expect(fightersTo(conn).every((f) => f.steadyUntil === undefined), conn).toBe(true);
      }
    });

    test("who is away is told only to a phone that knows the thirteenth round, which picks Guardian Leap's friend as the room does (Fable on #1032)", async () => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? WARRIOR : WATCHER) });
      for (const [conn, extra] of [["a", { upgrades: true, upgradeSet: 13 }], ["thirteen", { upgrades: true, upgradeSet: 13 }], ["twelve", { upgrades: true, upgradeSet: 12 }], ["none", {}]] as const) await says(made.room, conn, extra);
      made.quiet.add("a");
      made.step(AWAY_MS / STEP_MS + 4);
      expect(made.field().fighters.a.away).toBe(true);
      const awayTo = (conn: string) => statesOf(made.to(conn)).flatMap((state) => state.fighters).filter((f) => f.id === "a").map((f) => f.away);
      expect(awayTo("thirteen")).toContain(true);
      for (const conn of ["twelve", "none"]) {
        expect(awayTo(conn).length, conn).toBeGreaterThan(0);
        expect(awayTo(conn).every((away) => away === undefined), conn).toBe(true);
      }
    });
  });

  describe("the twelfth round: the Rogue's fourth skill", () => {
    // Twin Stab, Dodge, Fan of Knives at the top; Shadow Clone from Lv. 20, Split Shade under it.
    const ROGUE: Joined = { name: "Rogue R", look: LOOK, level: 30, exp: 0, batch: 1, spoils: {}, job: "rogue", classRanks: [{ id: "twinstab", level: 5 }, { id: "dodge", level: 5 }, { id: "fanofknives", level: 5 }, { id: "shadowclone", level: 5 }, { id: "splitshade", level: 1 }], jobSince: 900_000 };
    const says = async (room: PlainsRoom<Conn>, conn: Conn, extra: Record<string, unknown>) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...extra }));
    };
    const SHADOWS = /shadowclone|twinfang|splitshade|shadowdance|shadowarmy/;

    test("the welcome lists Shadow Clone and Split Shade only to a phone that knows the twelfth round", async () => {
      for (const [extra, knows] of [
        [{ upgrades: true, upgradeSet: 12 }, true],
        [{ upgrades: true, upgradeSet: 11 }, false],
        [{}, false],
      ] as const) {
        const { room, to } = setup({ joined: () => ROGUE });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        expect(SHADOWS.test(JSON.stringify(welcome)), JSON.stringify(extra)).toBe(knows);
        expect(JSON.stringify(welcome), JSON.stringify(extra)).toContain("fanofknives");
      }
    });

    test("shadows are told only to a phone that knows the twelfth round; to the others their copies are plain hits", async () => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? ROGUE : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 12 });
      await says(made.room, "twelve", { upgrades: true, upgradeSet: 12 });
      await says(made.room, "eleven", { upgrades: true, upgradeSet: 11 });
      await says(made.room, "none", {});
      const field = made.field();
      for (const id of ["a", "twelve", "eleven", "none"]) Object.assign(field.fighters[id], { x: id === "a" ? 0 : -6, z: 0, heading: 0, hp: 9999 });
      field.monsters = [{ ...slime(900, 0), z: 1.2, hp: 500_000 }];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      await made.room.message("a", JSON.stringify({ t: "skill", skill: "shadowclone", phase: "cast" }));
      made.step(8);
      // A hit of the Rogue's for the shadows to copy, as `strike` queues it.
      field.copies = [{ by: "a", monster: field.monsters[0], struck: 1000, plain: 1000, crit: false, onTarget: true }];
      made.step(8);
      const hitsTo = (conn: string) => statesOf(made.to(conn)).flatMap((state) => state.events).filter((e) => e.kind === "hit" && e.monster === 900);
      for (const conn of ["twelve", "eleven", "none"]) expect(hitsTo(conn).length, conn).toBeGreaterThan(0);
      const fightersTo = (conn: string) => statesOf(made.to(conn)).flatMap((state) => state.fighters).filter((f) => f.id === "a");
      expect(fightersTo("twelve").some((f) => f.shadows?.skill === "splitshade")).toBe(true);
      expect(SHADOWS.test(JSON.stringify(made.to("twelve")))).toBe(true);
      for (const conn of ["eleven", "none"]) {
        expect(SHADOWS.test(JSON.stringify(made.to(conn))), conn).toBe(false);
        expect(fightersTo(conn).every((f) => f.shadows === undefined), conn).toBe(true);
      }
    });
  });

  describe("the eleventh round: the Archer's fourth skill", () => {
    // Double Shot, Roll Shot, Arrow Rain at the top; Hawk Companion from Lv. 20, Scout Hawk under it.
    const ARCHER: Joined = { name: "Archer A", look: LOOK, level: 30, exp: 0, batch: 1, spoils: {}, job: "archer", classRanks: [{ id: "doubleshot", level: 5 }, { id: "rollshot", level: 5 }, { id: "arrowrain", level: 5 }, { id: "hawkcompanion", level: 5 }, { id: "scouthawk", level: 1 }], jobSince: 900_000 };
    const says = async (room: PlainsRoom<Conn>, conn: Conn, extra: Record<string, unknown>) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...extra }));
    };
    const HAWK = /hawkcompanion|raptor|scouthawk|skyhunter|eagleeye/;

    test("the welcome lists Hawk Companion and Scout Hawk only to a phone that knows the eleventh round", async () => {
      for (const [extra, knows] of [
        [{ upgrades: true, upgradeSet: 11 }, true],
        [{ upgrades: true, upgradeSet: 10 }, false],
        [{}, false],
      ] as const) {
        const { room, to } = setup({ joined: () => ARCHER });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        expect(HAWK.test(JSON.stringify(welcome)), JSON.stringify(extra)).toBe(knows);
        expect(JSON.stringify(welcome), JSON.stringify(extra)).toContain("arrowrain");
      }
    });

    test("a hawk is told only to a phone that knows the eleventh round; to the others its pecks are plain hits", async () => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? ARCHER : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 11 });
      await says(made.room, "eleven", { upgrades: true, upgradeSet: 11 });
      await says(made.room, "ten", { upgrades: true, upgradeSet: 10 });
      await says(made.room, "none", {});
      const field = made.field();
      for (const id of ["a", "eleven", "ten", "none"]) Object.assign(field.fighters[id], { x: id === "a" ? 0 : -6, z: 0, heading: 0, hp: 9999 });
      field.monsters = [{ ...slime(900, 0), z: 2, hp: 500_000 }];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      await made.room.message("a", JSON.stringify({ t: "skill", skill: "hawkcompanion", phase: "cast" }));
      made.step(1);
      // As though the Archer had just shot it (the call forgets hits before it).
      field.fighters.a.lastHit = { id: 900, at: field.now };
      made.step(60);
      const hitsTo = (conn: string) => statesOf(made.to(conn)).flatMap((state) => state.events).filter((e) => e.kind === "hit" && e.monster === 900);
      for (const conn of ["eleven", "ten", "none"]) expect(hitsTo(conn).length, conn).toBeGreaterThan(0);
      const fightersTo = (conn: string) => statesOf(made.to(conn)).flatMap((state) => state.fighters).filter((f) => f.id === "a");
      expect(fightersTo("eleven").some((f) => f.hawk?.skill === "scouthawk" && f.hawk.on === 900)).toBe(true);
      expect(HAWK.test(JSON.stringify(made.to("eleven")))).toBe(true);
      for (const conn of ["ten", "none"]) {
        expect(HAWK.test(JSON.stringify(made.to(conn))), conn).toBe(false);
        expect(fightersTo(conn).every((f) => f.hawk === undefined), conn).toBe(true);
      }
      // Scout Hawk's mark is on the monster for everyone: a phone that doesn't know it draws nothing for it.
      const seen = statesOf(made.to("eleven")).flatMap((state) => state.monsters).filter((m) => m.id === 900);
      expect(seen.some((m) => m.spottedUntil !== undefined && m.spottedUntil > 0)).toBe(true);
    });
  });

  describe("the seventh round: the Archer's layer 3", () => {
    // Double Shot, Piercing Arrow and Ballista Bolt; Arrow Rain, Arrow Storm and Storm Wall, and Falling Star's way too.
    const ARCHER = (third: "stormwall" | "starfall"): Joined => ({ name: "Archer A", look: LOOK, level: 30, exp: 0, batch: 1, spoils: {}, job: "archer", classRanks: [{ id: "doubleshot", level: 5 }, { id: "arrowrain", level: 5 }, { id: "piercingarrow", level: 5 }, { id: third === "stormwall" ? "arrowstorm" : "fallingstar", level: 5 }, { id: "ballistabolt", level: 1 }, { id: third, level: 1 }], jobSince: 900_000 });
    const says = async (room: PlainsRoom<Conn>, conn: Conn, extra: Record<string, unknown>) => {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, ...extra }));
    };
    const room7 = async (third: "stormwall" | "starfall" = "stormwall") => {
      const made = setup({ map: "plains1", joined: (id) => (id === "a" ? ARCHER(third) : WATCHER) });
      await says(made.room, "a", { upgrades: true, upgradeSet: 7 });
      await says(made.room, "seven", { upgrades: true, upgradeSet: 7 });
      await says(made.room, "six", { upgrades: true, upgradeSet: 6 });
      await says(made.room, "none", {});
      const field = made.field();
      for (const id of ["a", "seven", "six", "none"]) Object.assign(field.fighters[id], { x: id === "a" ? 0 : -6, z: 0, hp: 9999 });
      field.fighters.a.heading = Math.PI / 2;
      field.monsters = [slime(900, 2), slime(901, 4)];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      return made;
    };
    const eventsOf = (messages: WholeServerMessage[]) => statesOf(messages).flatMap((state) => state.events);
    const casts = (messages: WholeServerMessage[]) => eventsOf(messages).filter((e): e is Extract<typeof e, { kind: "cast" }> => e.kind === "cast");
    const named = (messages: WholeServerMessage[], kind: "cast" | "hit") => [...new Set(eventsOf(messages).flatMap((e) => (e.kind === kind ? [e.skill] : [])))];
    const LAYER3 = /deadeye|ballistabolt|nailingshot|suppressingfire|stormwall|starfall/;

    test("the welcome lists a layer 3 only to a phone that knows the seventh round; others get the upgrade it grows from", async () => {
      for (const [extra, upgrades] of [
        [{ upgrades: true, upgradeSet: 7 }, ["piercingarrow", "arrowstorm", "ballistabolt", "stormwall"]],
        [{ upgrades: true, upgradeSet: 6 }, ["piercingarrow", "arrowstorm"]],
        [{}, undefined],
      ] as const) {
        const { room, to } = setup({ joined: () => ARCHER("stormwall") });
        await says(room, "a", extra);
        const welcome = to("a").find((m) => m.t === "welcome");
        const sent = welcome && "jobUpgrades" in welcome ? welcome.jobUpgrades?.map((entry) => entry.id) : undefined;
        expect(sent, JSON.stringify(extra)).toEqual(upgrades);
      }
    });

    test("a Ballista Bolt pressed as Double Shot goes through both slimes, told as a Piercing Arrow to round 6 and as Double Shot before upgrades", async () => {
      const { room, step, to } = await room7();
      await room.message("a", JSON.stringify({ t: "skill", skill: "doubleshot", phase: "cast" }));
      step(20);
      for (const conn of ["a", "seven"]) expect([named(to(conn), "cast"), named(to(conn), "hit")], conn).toEqual([["ballistabolt"], ["ballistabolt"]]);
      expect([named(to("six"), "cast"), named(to("six"), "hit")]).toEqual([["piercingarrow"], ["piercingarrow"]]);
      expect([named(to("none"), "cast"), named(to("none"), "hit")]).toEqual([["doubleshot"], ["doubleshot"]]);
      for (const conn of ["six", "none"]) expect(to(conn).some((m) => LAYER3.test(JSON.stringify(m))), conn).toBe(false);
      expect(eventsOf(to("seven")).filter((e) => e.kind === "hit").map((e) => e.kind === "hit" && e.monster)).toEqual([900, 901]);
    });

    test("a Storm Wall told as an Arrow Storm is drawn as a circle half the wall's length across", async () => {
      const { room, step, to } = await room7();
      await room.message("a", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "charge" }));
      step(8);
      // On the first slime, 2 ahead: the wall runs square to the aim through it.
      await room.message("a", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "release", heldMs: 400, spot: { x: 2, z: 0 } }));
      step(70);
      const [wall] = casts(to("seven"));
      const [storm] = casts(to("six"));
      expect([wall.skill, wall.size]).toEqual(["stormwall", 6]);
      expect([storm.skill, storm.size]).toEqual(["arrowstorm", 3]);
      expect(named(to("six"), "hit")).toEqual(["arrowstorm"]);
    });

    test("a Starfall told as a Falling Star lands that phone's one star with the first of the three", async () => {
      const { room, step, to } = await room7("starfall");
      await room.message("a", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "charge" }));
      step(8);
      await room.message("a", JSON.stringify({ t: "skill", skill: "arrowrain", phase: "release", heldMs: 400, spot: { x: 3, z: 0 } }));
      step(50);
      const [fall] = casts(to("seven"));
      const [star] = casts(to("six"));
      expect([fall.skill, fall.lasts]).toEqual(["starfall", 1800]);
      expect([star.skill, star.lasts]).toEqual(["fallingstar", 800]);
      // Its star shows on the first mark, nearest the Archer, where the first of the three lands (CodeRabbit on #1017).
      expect(fall.kind === "cast" && fall.spot).toBeTruthy();
      if (fall.kind === "cast" && fall.spot && star.kind === "cast") expect(star.spot).toEqual(starfallMarks(fall.spot, fall.heading, 3)[0]);
    });
  });
});

describe("The Metro's trains", () => {
  test("a phone hears of a train from its warning until it has passed, by track, and of nothing on a map with no line", async () => {
    const metro = setup({ map: "metro1", joined: () => ({ name: "Rider", look: LOOK, level: 66, exp: 0, batch: 3, spoils: {} }) });
    await metro.join("a");
    const first = metro.field().trains?.[0]?.at ?? 0;
    expect(first).toBeGreaterThan(metro.field().now);
    const heard = () => metro.to("a").flatMap((m) => (m.t === "state" && m.trains ? [m.trains] : []));
    metro.step(Math.ceil((first - metro.field().now - 3000) / STEP_MS));
    expect(heard()).toEqual([]);
    metro.step(Math.ceil(4000 / STEP_MS));
    expect(heard().length).toBeGreaterThan(0);
    expect(heard().every((trains) => trains["0"] === first)).toBe(true);
    const plains = setup();
    await plains.join("b");
    plains.step(BROADCAST_EVERY * 4);
    expect(plains.to("b").some((m) => m.t === "state" && m.trains !== undefined)).toBe(false);
  });
});

// Daniel, 23 Dec 2026: The Mountains' attacks take longer. A phone from before times each mark by its own shorter copy.
describe("The Mountains' longer attacks, on the states the room sends", () => {
  const LASTED = { "mountain-goat": 900, wolf: 860, eagle: 1100, yeti: 1400 } as const;
  const at = 100_000;
  const spot = { x: 0, z: 0 };
  const seen = (id: number, kind: MonsterKind): SeenMonster => {
    const move = MONSTERS[kind].move;
    return { id, kind, x: 0, z: 0, heading: 0, moving: false, hp: 1, top: 1, hitAt: 0, bornAt: 0, ...(move ? { move: { kind: move.kind, at, from: spot, to: spot } } : { stompAt: at }) };
  };
  const monsters = [seen(1, "mountain-goat"), seen(2, "wolf"), seen(3, "eagle"), seen(4, "yeti"), seen(5, "bull"), { ...seen(6, "wolf"), move: null }];
  const kinds = new Map(monsters.map((m) => [m.id, m.kind] as const));
  const sentTo = (calm: boolean, flyers: boolean, events: FieldEvent[] = []) =>
    filterStateFor(TOP_HP_MIN_APP_VERSION, { t: "state", now: 0, fighters: [], monsters, events }, kinds, (version, capability) => (capability === "calm-mountains" ? calm : capability === "flyers" ? flyers : supports(version, capability)));
  const shown = (calm: boolean) => sentTo(calm, true).monsters;

  test("a phone that has the new times is sent each attack as it began", () => {
    expect(shown(true)).toEqual(monsters);
  });

  test("an older phone is told each began later, so its own shorter mark ends as the hit lands; other monsters are untouched", () => {
    const old = shown(false);
    for (const [n, kind] of (["mountain-goat", "wolf", "eagle", "yeti"] as const).entries()) {
      const { move, stomp } = MONSTERS[kind];
      const lands = at + (move ? moveLasts(move, {}) : (stomp?.windupMs ?? NaN));
      expect((old[n].move?.at ?? old[n].stompAt ?? NaN) + LASTED[kind], kind).toBe(lands);
    }
    expect(old.slice(4)).toEqual(monsters.slice(4));
  });

  test("a phone from before 19 Dec too: its eagle's dive began later and lands with the room's", () => {
    const eagle = MONSTERS.eagle.move;
    if (!eagle) throw new Error("expected the eagle's dive");
    const landed: FieldEvent = { kind: "landed", monster: 3, move: "dive", x: 0, z: 0, radius: eagle.radius };
    const { monsters: old, events } = sentTo(false, false, [landed]);
    // Its own dive: 600 ms winding up and 500 in the air.
    expect((old[2].move?.at ?? NaN) + 600 + 500).toBe(at + eagle.windupMs + eagle.flightMs);
    expect(events).toEqual([landed]);
  });

  test("the room sends an eagle's dive with its flag, so a phone keeps the mark until the hit lands (CodeRabbit on #1055)", async () => {
    const spec = MONSTERS.eagle.move;
    const { room, step, field } = setup();
    room.open("new");
    await room.message("new", JSON.stringify({ t: "hello", token: "ok:new", appVersion: TOP_HP_MIN_APP_VERSION, flyers: true, calmMountains: true, layout: layoutRound("plains1") }));
    step(1);
    const move = seenMonster({ ...field().monsters[0], kind: "eagle", move: { kind: "dive", at, from: { x: 0, z: 0 }, to: { x: 1, z: 0 }, flyers: true } }).move;
    if (!move) throw new Error("expected its dive");
    expect(moveSpecFor("eagle", move)).toBe(spec);
    // A room from before 19 Dec sends no flag: its dive is still drawn as the old one.
    expect(moveSpecFor("eagle", { kind: "dive" })).not.toBe(spec);
  });

  test("the room asks the phone's hello, not its version", async () => {
    const { room, sent, step, field } = setup();
    for (const conn of ["new", "old"]) {
      room.open(conn);
      await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: TOP_HP_MIN_APP_VERSION, flyers: true, ...(conn === "new" ? { calmMountains: true } : {}), layout: layoutRound("plains1") }));
    }
    step(1);
    const far = Date.now() + 3_600_000_000;
    field().monsters = [{ ...field().monsters[0], id: 20_001, kind: "wolf", x: 30, z: 30, stunUntil: far, restUntil: far, chasing: "new", wanderTo: null, move: { kind: "lunge", at: far, from: { x: 30, z: 30 }, to: { x: 30, z: 30 } } }];
    const from = sent.length;
    step(BROADCAST_EVERY);
    const began = (conn: string) => sent.slice(from).flatMap(({ conn: to, message }) => (to === conn && message.t === "state" ? (message.monsters as SeenMonster[]).filter((m) => m.id === 20_001).map((m) => m.move?.at) : [])).at(-1);
    expect(began("new")).toBe(far);
    expect(began("old")).toBe(far + 330);
  });
});

test("a phone that doesn't know the dungeon prizes is shown gear it does know in their place", async () => {
  const { room, sent, step } = setup({ joined: (id) => ({ name: id, look: LOOK, level: 60, exp: 0, batch: 0, spoils: {}, equipped: id === "winner" ? { sword: "steel-sword", helmet: "idol-mask", body: "lamplighters-coat" } : { sword: "steel-sword", helmet: "runed-helmet", body: null } }) });
  for (const [conn, said] of [["winner", { prizes: true }], ["old", {}]] as const) {
    room.open(conn);
    await room.message(conn, JSON.stringify({ t: "hello", token: `ok:${conn}`, appVersion: TOP_HP_MIN_APP_VERSION, layout: layoutRound("plains1"), ...said }));
  }
  step(BROADCAST_EVERY);
  const gearSentTo = (conn: string, of: string) => sent.flatMap(({ conn: to, message }) => (to === conn && message.t === "state" ? message.fighters.flatMap((f) => (f.id === of && f.gear ? [f.gear] : [])) : [])).at(-1);
  expect(gearSentTo("winner", "winner")).toMatchObject({ helmet: "idol-mask", body: "lamplighters-coat" });
  expect(gearSentTo("old", "winner")).toMatchObject({ sword: "steel-sword", helmet: "runed-helmet", body: "dragonscale-plate" });
  expect(gearSentTo("old", "old")).toMatchObject({ helmet: "runed-helmet", body: null });
});

describe("the new monsters of The Plains 1 to 3 and a phone from before them", () => {
  const RELEASED = { bosses: true, minis: true, flyers: true, calmMountains: true, prizes: true, upgrades: true, upgradeSet: 1, delta: true, party: true };
  const helloWith = (userId: string, said: Record<string, unknown>) => JSON.stringify({ t: "hello", token: `ok:${userId}`, appVersion: CLASS_MIN_APP_VERSION, layout: layoutRound("plains1"), ...RELEASED, ...said });
  const messagesTo = (sent: readonly { conn: string; message: ServerMessage }[], conn: string) => sent.filter((s) => s.conn === conn).map((s) => s.message);

  test("a phone that doesn't say the set joins The Plains 1 as before, is never sent a sprout, can't hit one and is never hurt by one", async () => {
    const { room, sent, step, field, closed } = setup({ map: "plains1", joined: (id) => ({ name: id, look: LOOK, level: 2, exp: 0, batch: 0, spoils: {} }) });
    for (const [conn, said] of [["fresh", { monsterSet: MONSTER_SET }], ["old", {}]] as const) {
      room.open(conn);
      await room.message(conn, helloWith(conn, said));
    }
    expect(closed).toEqual([]);
    const ping = (steps: number) => {
      for (let i = 0; i < steps; i++) {
        for (const conn of ["fresh", "old"]) void room.message(conn, JSON.stringify({ t: "still here" }));
        step(1);
      }
    };
    ping(2);
    const sprout = field().monsters.find((m) => m.kind === "sprout");
    if (!sprout) throw new Error("a sprout is on The Plains 1");
    const { fresh, old } = field().fighters;
    expect(old.unseen).toEqual(expect.arrayContaining(SET_KINDS));
    expect(fresh.unseen?.some((kind) => SET_KINDS.includes(kind))).toBe(false);
    field().monsters = [sprout];
    field().respawns = [];
    field().owed = [];
    Object.assign(fresh, { x: sprout.x + 3, z: sprout.z, hp: 1_000_000 });
    const hp = old.hp;
    for (let i = 0; i < 80; i++) {
      Object.assign(old, { x: sprout.x, z: sprout.z - 0.6, heading: 0 });
      Object.assign(sprout, { chasing: "old" });
      old.input.attack = true;
      ping(1);
    }
    expect(old.hp).toBe(hp);
    expect(sprout.hp).toBe(MONSTERS.sprout.hp);
    expect(JSON.stringify(messagesTo(sent, "fresh"))).toContain("sprout");
    expect(JSON.stringify(messagesTo(sent, "old"))).not.toContain("sprout");
  });

  test("an older phone is never told a spoil only the new monsters drop, a party mate's or its own", () => {
    const spoils: FieldEvent[] = SET_KINDS.map((kind) => ({ kind: "spoil", item: MONSTERS[kind].spoil.id, to: "old", x: 0, z: 0 }));
    const shell: FieldEvent = { kind: "spoil", item: "green-snail-shell", to: "old", x: 0, z: 0 };
    const state = { t: "state" as const, now: 0, fighters: [], monsters: [], events: [...spoils, shell] };
    const before = (_version: string | undefined, capability: string) => !SET_KINDS.some((kind) => kind === capability);
    expect(filterStateFor(CLASS_MIN_APP_VERSION, state, new Map(), before, undefined, "old").events).toEqual([shell]);
    expect(filterStateFor(CLASS_MIN_APP_VERSION, state, new Map(), () => true, undefined, "old").events).toEqual([...spoils, shell]);
  });

  test("The Plains 1 to 3 keep their drawings, so no phone is asked to update to go in", () => {
    expect((["plains1", "plains2", "plains3"] as const).map(layoutRound)).toEqual([0, 1, 2]);
  });
});

describe("mini bosses and a phone from before them (Fable on #1069)", () => {
  const helloWith = (map: PlainsMap, userId: string, said: Record<string, unknown>) =>
    JSON.stringify({ t: "hello", token: `ok:${userId}`, appVersion: CLASS_MIN_APP_VERSION, layout: layoutRound(map), bosses: true, ...said });
  const messagesTo = (sent: readonly { conn: string; message: ServerMessage }[], conn: string) => sent.filter((s) => s.conn === conn).map((s) => s.message);
  const eventsTo = (sent: readonly { conn: string; message: ServerMessage }[], conn: string) => messagesTo(sent, conn).flatMap((m) => (m.t === "state" && m.events ? m.events : []));

  test("it is never sent one in any message, loses no HP in its way, and is told a party mate's kill as its monster's", async () => {
    const { room, sent, step, field } = setup({ map: "forest1", joined: (id) => ({ name: id, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {} }) });
    for (const [conn, said] of [["fresh", { minis: true }], ["old", {}]] as const) {
      room.open(conn);
      await room.message(conn, helloWith("forest1", conn, said));
    }
    const pinging = (steps: number) => {
      for (let i = 0; i < steps; i += 20) {
        for (const conn of ["fresh", "old"]) void room.message(conn, JSON.stringify({ t: "still here" }));
        step(20);
      }
    };
    const { fresh, old } = field().fighters;
    // Off to the side, so only the mini boss is near them once it has come.
    pinging(Math.ceil((MINI_FIRST_MS + 1000) / STEP_MS));
    const big = field().monsters.find((m) => m.kind === "big-slime");
    if (!big) throw new Error("the Big Slime has come");
    field().monsters = [big];
    field().respawns = [];
    field().owed = [];
    // The old phone's fighter stands on it while it hunts the other: no touch and no hop hurts them.
    Object.assign(fresh, { hp: 1_000_000, x: big.x + 2, z: big.z, dead: false });
    Object.assign(old, { x: big.x, z: big.z, dead: false });
    Object.assign(big, { chasing: "fresh", nextMoveAt: 0 });
    const hp = old.hp;
    for (let i = 0; i < 60; i++) {
      Object.assign(old, { x: big.x, z: big.z });
      field().monsters = field().monsters.filter((m) => m === big);
      pinging(1);
    }
    expect(eventsTo(sent, "fresh").some((e) => e.kind === "landed" && e.monster === big.id)).toBe(true);
    expect(old.hp).toBeGreaterThanOrEqual(hp);

    // In a party, and the new phone beats it: both are paid.
    for (const id of ["fresh", "old"]) setParty(field(), id, { id: "pair", leader: "fresh", members: ["fresh", "old"] });
    Object.assign(big, { hp: 1, move: null, damage: { fresh: MONSTERS["big-slime"].hp }, bornAt: 0, stunUntil: field().now + 60_000, x: 0, z: 0 });
    Object.assign(fresh, { x: 0, z: -1, heading: 0, stunUntil: 0 });
    fresh.input.attack = true;
    pinging(40);
    const killsTo = (conn: string) => eventsTo(sent, conn).flatMap((e) => (e.kind === "kill" && e.monster === big.id ? [e] : []));
    expect(killsTo("fresh")).toMatchObject([{ monsterKind: "big-slime" }]);
    expect(killsTo("old")).toMatchObject([{ monsterKind: "slime" }]);
    expect(killsTo("old")[0].exp.old).toBeGreaterThan(0);

    expect(JSON.stringify(messagesTo(sent, "fresh"))).toContain("big-slime");
    expect(JSON.stringify(messagesTo(sent, "old"))).not.toContain("big-");
    const seenByOld = messagesTo(sent, "old").flatMap((m) => (m.t === "state" ? m.monsters.map((one) => one.id) : []));
    expect(seenByOld).not.toContain(big.id);
  });

  test("a kill it wasn't paid for isn't told to it at all", () => {
    const kill: FieldEvent = { kind: "kill", monster: 9, monsterKind: "big-slime", x: 0, z: 0, exp: { someone: 90 } };
    const state = { t: "state" as const, now: 0, fighters: [], monsters: [], events: [kill] };
    const can = (_version: string | undefined, capability: string) => !capability.startsWith("big-");
    expect(filterStateFor("2.17.231", state, new Map(), can, undefined, "old").events).toEqual([]);
    expect(filterStateFor("2.17.231", state, new Map(), can, undefined, "someone").events).toEqual([{ ...kill, monsterKind: "slime" }]);
  });

  test("leaving an emptied map and coming back is no quicker than waiting for it", async () => {
    const { room, step, field } = setup({ map: "forest1", joined: (id) => ({ name: id, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {} }) });
    room.open("a");
    await room.message("a", helloWith("forest1", "a", { minis: true }));
    step(1);
    const due = field().now + 33_000;
    field().miniAt = due;
    room.closed("a");
    // The room halts once its last save is in and nobody is held for a lost socket.
    for (let i = 0; i < 640 && room.current !== null; i++) {
      await Promise.resolve();
      step(1);
    }
    expect(room.current).toBeNull();
    room.open("a");
    await room.message("a", helloWith("forest1", "a", { minis: true }));
    expect(field().miniAt).toBe(due);
  });

  test("nor is going out through a portal and back, though its socket closes after the room has halted", async () => {
    const { room, step, field } = setup({ map: "forest1", joined: (id) => ({ name: id, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {} }) });
    room.open("a");
    await room.message("a", helloWith("forest1", "a", { minis: true }));
    step(1);
    const due = field().now + 33_000;
    field().miniAt = due;
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    for (let i = 0; i < 640 && room.current !== null; i++) {
      await Promise.resolve();
      step(1);
    }
    expect(room.current).toBeNull();
    room.closed("a");
    room.open("a");
    await room.message("a", helloWith("forest1", "a", { minis: true }));
    expect(field().miniAt).toBe(due);
  });

  test("nor slower: one that came due while the map was empty is there at once", async () => {
    const { room, step, field } = setup({ map: "forest1", joined: (id) => ({ name: id, look: LOOK, level: 12, exp: 0, batch: 0, spoils: {} }) });
    room.open("a");
    await room.message("a", helloWith("forest1", "a", { minis: true }));
    step(1);
    const due = field().now + 2000;
    field().miniAt = due;
    await room.message("a", JSON.stringify({ t: "leave", fled: false }));
    for (let i = 0; i < 640 && room.current !== null; i++) {
      await Promise.resolve();
      step(1);
    }
    expect(room.current).toBeNull();
    room.closed("a");
    step(60);
    room.open("a");
    await room.message("a", helloWith("forest1", "a", { minis: true }));
    expect(field().miniAt).toBe(due);
    expect(field().now).toBeGreaterThan(due);
    step(2);
    expect(field().monsters.filter((m) => m.kind === "big-slime")).toHaveLength(1);
  });
});

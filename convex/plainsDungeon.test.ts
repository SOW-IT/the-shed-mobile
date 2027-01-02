import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { sydneyDayKey } from "../shared/calendar";
import { leaveRun, dungeonRoom } from "./plainsDungeon";
import { homeBackTo } from "./world";
import type { Id } from "./_generated/dataModel";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { reachLevel } from "../test/plainsLevel";
import { CHECKPOINT_MS, expToNext, layoutRound, type Field, maxHp, PLAINS, STEP_MS } from "../shared/plains";
import { DUNGEON_GATHER_MS, DUNGEON_MASK, DUNGEON_ONWARD_MS, DUNGEON_READY_MS, DUNGEON_SPECS, DUNGEON_WON_MS, IDOL_KIND, bossExp, KETTLE_KIND, LANTERN_KIND, winDungeon, type DungeonKit, type DungeonRun } from "../shared/plainsDungeon";
import { signedHeaders } from "../shared/plainsSignature";
import { KEEP_RUN_MS, PlainsRoom, type Saved, type ServerMessage } from "../shared/plainsRoom";

const SECRET = "room-secret";

type Person = "anna" | "ben" | "cara";
const PEOPLE: readonly Person[] = ["anna", "ben", "cara"];
const emailOf = (who: Person) => `${who}@sow.org.au`;
const LEVELS: Record<Person, number> = { anna: 45, ben: 40, cara: 50 };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(PINNED_NOW);
  process.env.PLAINS_SERVER_SECRET = SECRET;
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.PLAINS_SERVER_SECRET;
});

const atTheOutpost = async (people: readonly Person[] = ["anna", "ben"], levels: Partial<Record<Person, number>> = {}) => {
  const t = newConvex();
  const ids = {} as Record<Person, string>;
  const as = {} as Record<Person, ReturnType<typeof asUser>>;
  for (const who of people) {
    as[who] = asUser(t, emailOf(who));
    await as[who].mutation(api.world.join, {});
    await reachLevel(t, emailOf(who), levels[who] ?? LEVELS[who]);
    await as[who].mutation(api.world.travel, { to: "outpost", teleport: true });
    ids[who] = await t.run(async (ctx) => await ctx.db.insert("users", { email: emailOf(who) }));
  }
  for (const guest of people.slice(1)) await t.mutation(internal.plainsParty.joinParty, { host: ids[people[0]], guest: ids[guest] });
  vi.setSystemTime(Date.now() + 60_000);
  const seen = async (who: Person) => await as[who].query(api.plainsDungeon.mine, { day: sydneyDayKey(Date.now()) });
  const runId = async (who: Person): Promise<Id<"plainsDungeonRuns">> => {
    const { run } = await seen(who);
    if (!run) throw new Error("no run");
    return run.id;
  };
  const set = async () => {
    await as[people[0]].mutation(api.plainsDungeon.ask, {});
    for (const who of people.slice(1)) await as[who].mutation(api.plainsDungeon.answer, { run: await runId(who), ready: true });
  };
  return { t, ids, as, seen, runId, set };
};

const later = async (t: T, ms: number) => {
  vi.advanceTimersByTime(ms);
  await t.finishInProgressScheduledFunctions();
};

const saveSigned = async (t: T, claim: unknown) => {
  const body = JSON.stringify(claim);
  const res = await t.fetch("/plains/milestone", { method: "POST", headers: await signedHeaders(SECRET, body, Date.now()), body });
  expect(res.status).toBe(200);
  return (await res.json()) as Saved | null;
};

const win = (t: T, userId: string, batch: number, visit: number, exp: number, more: { run?: string; at?: number } = {}) =>
  saveSigned(t, { userId, map: "temple", visit, batch, exp, kills: 1, ...(more.run === undefined ? {} : { run: more.run }), ...(more.at === undefined ? {} : { killedAt: { [IDOL_KIND]: [more.at] } }), killsBy: { [IDOL_KIND]: 1 }, spoils: {}, gear: { [DUNGEON_MASK]: 1 }, died: false });

describe("starting a run", () => {
  test("everyone is asked, and it starts once the last one is ready", async () => {
    const { as, seen, runId, ids } = await atTheOutpost(PEOPLE);
    await as.anna.mutation(api.plainsDungeon.ask, {});
    const asked = await seen("ben");
    expect(asked.run).toMatchObject({ status: "asking", me: ids.ben, leaderId: ids.anna, expiresAt: Date.now() + DUNGEON_READY_MS });
    expect(asked.run?.members.map((m) => m.ready).sort()).toEqual([false, false, true]);
    await as.ben.mutation(api.plainsDungeon.answer, { run: await runId("ben"), ready: true });
    expect((await seen("anna")).run?.status).toBe("asking");
    await as.cara.mutation(api.plainsDungeon.answer, { run: await runId("cara"), ready: true });
    expect((await seen("anna")).run?.status).toBe("running");
  });

  test("the party is put in one room of its own, and another party in another", async () => {
    const { t, as, set } = await atTheOutpost();
    await set();
    const [a, b] = [await as.anna.mutation(api.world.travel, { to: "temple" }), await as.ben.mutation(api.world.travel, { to: "temple" })];
    if (!a.ok || !b.ok) throw new Error("travel refused");
    expect(a).toMatchObject({ place: "temple", instance: 1 });
    expect(b.roomId).toBe(a.roomId);
    const others = await Promise.all(["dan", "eve"].map(async (name) => await t.run(async (ctx) => await ctx.db.insert("users", { email: `${name}@sow.org.au` }))));
    for (const name of ["dan", "eve"]) {
      await asUser(t, `${name}@sow.org.au`).mutation(api.world.join, {});
      await reachLevel(t, `${name}@sow.org.au`, 60);
      await asUser(t, `${name}@sow.org.au`).mutation(api.world.travel, { to: "outpost", teleport: true });
    }
    await t.mutation(internal.plainsParty.joinParty, { host: others[0], guest: others[1] });
    const [dan, eve] = ["dan", "eve"].map((name) => asUser(t, `${name}@sow.org.au`));
    await dan.mutation(api.plainsDungeon.ask, {});
    const { run } = await eve.query(api.plainsDungeon.mine, { day: "2026-12-24" });
    if (!run) throw new Error("no run");
    await eve.mutation(api.plainsDungeon.answer, { run: run.id, ready: true });
    vi.setSystemTime(Date.now() + 60_000);
    expect(await dan.mutation(api.world.travel, { to: "temple" })).toMatchObject({ ok: true, instance: 2 });
  });

  test("someone not ready calls it off, and the note goes a little later", async () => {
    const { t, as, seen, runId } = await atTheOutpost();
    await as.anna.mutation(api.plainsDungeon.ask, {});
    await as.ben.mutation(api.plainsDungeon.answer, { run: await runId("ben"), ready: false });
    expect((await seen("anna")).run).toMatchObject({ status: "off", off: { why: "calledOff" } });
    await expect(as.anna.mutation(api.world.travel, { to: "temple" })).rejects.toThrow("There's no way to The Sunken Temple");
    await later(t, 15_000);
    expect((await seen("anna")).run).toBeNull();
  });

  test("no answer in 30 seconds calls it off: an app from before the temple never answers", async () => {
    const { t, as, seen } = await atTheOutpost();
    await as.anna.mutation(api.plainsDungeon.ask, {});
    await later(t, DUNGEON_READY_MS + 10);
    expect((await seen("anna")).run).toMatchObject({ status: "off", off: { why: "timedOut" } });
  });

  test("someone who walked off before the last answer calls it off", async () => {
    const { as, seen, runId } = await atTheOutpost(PEOPLE);
    await as.anna.mutation(api.plainsDungeon.ask, {});
    await as.ben.mutation(api.plainsDungeon.answer, { run: await runId("ben"), ready: true });
    await as.ben.mutation(api.world.travel, { to: "garden" });
    await as.cara.mutation(api.plainsDungeon.answer, { run: await runId("cara"), ready: true });
    expect((await seen("anna")).run?.status).toBe("off");
  });

  test.each(["leaves", "is kicked", "led it"] as const)("someone who left the party before the last answer calls it off: %s", async (how) => {
    const { as, ids, seen, runId } = await atTheOutpost(PEOPLE);
    await as.anna.mutation(api.plainsDungeon.ask, {});
    await as.ben.mutation(api.plainsDungeon.answer, { run: await runId("ben"), ready: true });
    if (how === "leaves") await as.ben.mutation(api.plainsParty.leave, {});
    else if (how === "is kicked") await as.anna.mutation(api.plainsParty.kick, { member: ids.ben });
    else await as.anna.mutation(api.plainsParty.leave, {});
    const quitter = (await seen("cara")).run?.members.find((m) => m.userId === (how === "led it" ? ids.anna : ids.ben))?.name;
    await as.cara.mutation(api.plainsDungeon.answer, { run: await runId("cara"), ready: true });
    expect((await seen("cara")).run).toMatchObject({ status: "off", off: { why: "calledOff", name: quitter } });
  });

  test("the server refuses what the card refuses", async () => {
    const { as } = await atTheOutpost();
    await expect(as.ben.mutation(api.plainsDungeon.ask, {})).rejects.toThrow("Only the party leader can");
    await as.ben.mutation(api.world.travel, { to: "garden" });
    await expect(as.anna.mutation(api.plainsDungeon.ask, {})).rejects.toThrow("needs to be at The Outpost");
    const apart = await atTheOutpost(["anna", "ben"], { anna: 30, ben: 46 });
    await expect(apart.as.anna.mutation(api.plainsDungeon.ask, {})).rejects.toThrow("within 15 levels");
  });
});

describe("a run still being asked", () => {
  test("starting again while it waits keeps the same run", async () => {
    const { as, runId } = await atTheOutpost();
    await as.anna.mutation(api.plainsDungeon.ask, {});
    const first = await runId("anna");
    await as.anna.mutation(api.plainsDungeon.ask, {});
    expect(await runId("anna")).toBe(first);
  });

  test("an answer to a run that is over changes nothing", async () => {
    const { as, seen, runId } = await atTheOutpost();
    await as.anna.mutation(api.plainsDungeon.ask, {});
    const run = await runId("ben");
    await as.ben.mutation(api.plainsDungeon.answer, { run, ready: false });
    await as.ben.mutation(api.plainsDungeon.answer, { run, ready: true });
    expect((await seen("anna")).run?.status).toBe("off");
  });

  test("a friend who joins another party's run leaves this one, which then goes away", async () => {
    const { t, as, ids, seen } = await atTheOutpost();
    await as.anna.mutation(api.plainsDungeon.ask, {});
    const dan = asUser(t, "dan@sow.org.au");
    await dan.mutation(api.world.join, {});
    await reachLevel(t, "dan@sow.org.au", 45);
    await dan.mutation(api.world.travel, { to: "outpost", teleport: true });
    const danId = await t.run(async (ctx) => await ctx.db.insert("users", { email: "dan@sow.org.au" }));
    await as.ben.mutation(api.plainsParty.leave, {});
    await t.mutation(internal.plainsParty.joinParty, { host: danId, guest: ids.ben });
    await dan.mutation(api.plainsDungeon.ask, {});
    expect((await seen("ben")).run?.leaderId).toBe(danId);
    await later(t, DUNGEON_READY_MS + 10);
    expect((await seen("anna")).run).toBeNull();
    expect((await seen("ben")).run).toMatchObject({ status: "off", off: { why: "timedOut" } });
  });

  test("someone signed out sees no run", async () => {
    const { t } = await atTheOutpost();
    expect(await t.query(api.plainsDungeon.mine, { day: "2026-12-24" })).toEqual({ fullReward: true, run: null });
  });
});

describe("the temple is shut to everyone else", () => {
  test("no travelling, teleporting or room admission without a run", async () => {
    const { t, as, ids } = await atTheOutpost();
    await expect(as.anna.mutation(api.world.travel, { to: "temple" })).rejects.toThrow("There's no way");
    await expect(as.anna.mutation(api.world.travel, { to: "temple", teleport: true })).rejects.toThrow("There's no way");
    await t.run(async (ctx) => {
      const member = await ctx.db.query("worldMembers").withIndex("by_email", (q) => q.eq("email", emailOf("anna"))).unique();
      if (member) await ctx.db.patch("worldMembers", member._id, { place: "temple" });
    });
    expect(await t.query(internal.plains.joinFor, { userId: ids.anna, map: "temple" })).toBeNull();
  });

  test("leaving ends your run; dropping out of the World and coming back doesn't", async () => {
    const { as, set, seen } = await atTheOutpost();
    await set();
    await as.anna.mutation(api.world.travel, { to: "temple" });
    await as.ben.mutation(api.world.travel, { to: "temple" });
    await as.anna.mutation(api.world.leave, {});
    expect(await as.anna.mutation(api.world.join, {})).toMatchObject({ place: "temple", instance: 1 });
    vi.setSystemTime(Date.now() + 60_000);
    await as.ben.mutation(api.world.travel, { to: "outpost" });
    expect((await seen("ben")).run).toBeNull();
    await expect(as.ben.mutation(api.world.travel, { to: "temple" })).rejects.toThrow("There's no way");
    expect((await seen("anna")).run?.status).toBe("running");
  });

  test("coming back to the World after the run is over puts you at The Outpost", async () => {
    const { t, as, set } = await atTheOutpost();
    await set();
    await as.anna.mutation(api.world.travel, { to: "temple" });
    await as.anna.mutation(api.world.leave, {});
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("plainsDungeonMembers").take(10)) await ctx.db.delete("plainsDungeonMembers", row._id);
    });
    expect(await as.anna.mutation(api.world.join, {})).toMatchObject({ place: "outpost" });
  });
});

describe("the day's full reward", () => {
  test("the first win of a Sydney day is full, the next one isn't, and it comes back at midnight", async () => {
    const { t, as, ids, set, seen } = await atTheOutpost();
    await set();
    await as.anna.mutation(api.world.travel, { to: "temple" });
    const joined = await t.mutation(internal.plains.admitFor, { userId: ids.anna, map: "temple" });
    expect(joined?.dungeon).toMatchObject({ run: { level: 43, size: 2 } });
    expect(joined?.dungeon?.wonOn).toBeUndefined();
    const exp = bossExp(DUNGEON_SPECS.temple, expToNext(43), true);
    const before = await as.anna.query(api.plains.mine, {});
    const saved = await win(t, ids.anna, 1, joined?.visit ?? 0, exp, { run: joined?.dungeon?.run.id });
    expect(saved?.gear?.[DUNGEON_MASK]).toBe(1);
    expect(saved?.wonOn).toBe(sydneyDayKey(Date.now()));
    expect((saved?.level ?? 0) * 1e9 + (saved?.exp ?? 0)).toBeGreaterThan((before?.level ?? 0) * 1e9 + (before?.exp ?? 0));
    expect(await seen("anna")).toMatchObject({ fullReward: false, run: { status: "over" } });
    expect((await seen("ben")).fullReward).toBe(true);
    const again = await t.query(internal.plains.joinFor, { userId: ids.anna, map: "temple" });
    expect(again?.dungeon).toMatchObject({ wonOn: sydneyDayKey(Date.now()), run: { over: true } });
    vi.setSystemTime(Date.now() + 24 * 60 * 60_000);
    expect((await seen("anna")).fullReward).toBe(true);
  });

  test("a save sent twice counts one win", async () => {
    const { t, as, ids, set } = await atTheOutpost();
    await set();
    await as.anna.mutation(api.world.travel, { to: "temple" });
    const joined = await t.mutation(internal.plains.admitFor, { userId: ids.anna, map: "temple" });
    for (let i = 0; i < 2; i++) expect((await win(t, ids.anna, 1, joined?.visit ?? 0, 10))?.wonOn).toBe(sydneyDayKey(Date.now()));
    const row = await t.run(async (ctx) => await ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", emailOf("anna"))).unique());
    expect(row?.temple?.wins).toBe(1);
  });
});

describe("a win that is saved late", () => {
  const profile = async (t: T, who: Person) => await t.run(async (ctx) => await ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", emailOf(who))).unique());

  test("pays, and ends the run it was won in, not the one they are in now", async () => {
    const { t, as, ids, set, seen, runId } = await atTheOutpost();
    await set();
    await as.anna.mutation(api.world.travel, { to: "temple" });
    const joined = await t.mutation(internal.plains.admitFor, { userId: ids.anna, map: "temple" });
    await as.anna.mutation(api.world.travel, { to: "outpost" });
    await as.anna.mutation(api.plainsDungeon.ask, {});
    await as.ben.mutation(api.plainsDungeon.answer, { run: await runId("ben"), ready: true });
    await win(t, ids.anna, 1, joined?.visit ?? 0, 10, { run: joined?.dungeon?.run.id });
    expect((await profile(t, "anna"))?.temple?.wins).toBe(1);
    expect((await seen("anna")).run?.status).toBe("running");
  });

  test("counts for the day it was won, and never rewinds a newer day", async () => {
    const { t, as, ids, set } = await atTheOutpost();
    await set();
    await as.anna.mutation(api.world.travel, { to: "temple" });
    const joined = await t.mutation(internal.plains.admitFor, { userId: ids.anna, map: "temple" });
    const at = Date.now();
    vi.setSystemTime(at + 24 * 60 * 60_000);
    await win(t, ids.anna, 1, joined?.visit ?? 0, 10, { at });
    expect((await profile(t, "anna"))?.temple).toEqual({ day: sydneyDayKey(at), wins: 1 });
    await win(t, ids.anna, 2, joined?.visit ?? 0, 10);
    await win(t, ids.anna, 3, joined?.visit ?? 0, 10, { at });
    expect((await profile(t, "anna"))?.temple).toEqual({ day: sydneyDayKey(Date.now()), wins: 1 });
  });
});

test("one of three leaving for another run calls the ready check off", async () => {
  const { t, as, seen } = await atTheOutpost(PEOPLE);
  await as.anna.mutation(api.plainsDungeon.ask, {});
  await t.run(async (ctx) => {
    await leaveRun(ctx, emailOf("ben"));
  });
  expect((await seen("cara")).run).toMatchObject({ status: "off", off: { why: "calledOff" } });
});

test("a run's room is kept for it while everyone is away, so no other party is put there", async () => {
  const { t, as, set } = await atTheOutpost();
  await set();
  for (const who of ["anna", "ben"] as const) await as[who].mutation(api.world.travel, { to: "temple" });
  for (const who of ["anna", "ben"] as const) await as[who].mutation(api.world.leave, {});
  const temples = await t.run(async (ctx) => await ctx.db.query("worldRooms").withIndex("by_place_and_instance", (q) => q.eq("place", "temple")).take(5));
  expect(temples).toMatchObject([{ instance: 1, memberCount: 0 }]);
});

const winNow = (field: Field, run: DungeonRun) => {
  field.monsters = [];
  Object.assign(run, { stage: "boss", chamber: 3, awake: true, until: null });
  const ground = PLAINS.temple.dungeon;
  if (!ground) throw new Error("no temple");
  const unused = () => {
    throw new Error("a win spawns nothing");
  };
  const kit: DungeonKit = { ground, random: () => 0.99, isOpen: () => true, topHp: () => 100, topOf: () => 1, hpOf: () => 1, bar: 1000, spawn: unused, carry: unused, safe: unused, gearFor: unused };
  return winDungeon(field, run, kit, []);
};

const inTheTemple = async (copy?: number) => {
  const outpost = await atTheOutpost();
  const { t, as, ids, set } = outpost;
  await set();
  for (const who of ["anna", "ben"] as const) await as[who].mutation(api.world.travel, { to: "temple" });
  const sent: { conn: string; message: ServerMessage }[] = [];
  const closed: string[] = [];
  const timers: (() => void)[] = [];
  const saving = { fails: false };
  const room = new PlainsRoom<string>("temple", {
    ...(copy === undefined ? {} : { copy }),
    now: () => Date.now(),
    every: (_ms, run) => {
      timers.push(run);
      return run;
    },
    stop: (timer) => timers.splice(timers.indexOf(timer as () => void), 1),
    send: (conn, message) => sent.push({ conn, message }),
    close: (conn) => closed.push(conn),
    verify: async (token) => token,
    join: async (userId) => await t.query(internal.plains.joinFor, { userId, map: "temple" }),
    admit: async (userId) => await t.mutation(internal.plains.admitFor, { userId, map: "temple" }),
    save: async (userId, map, claim) => saving.fails ? null : (await saveSigned(t, { userId, map, ...claim })) ?? "rejected",
    seed: () => 7,
  });
  const enter = async (who: Person, back = false) => {
    room.open(who);
    await room.message(who, JSON.stringify({ t: "hello", token: ids[who], back, layout: layoutRound("temple") }));
  };
  const pass = (ms: number, here: readonly Person[] = ["anna", "ben"]) => {
    for (let at = 0; at <= ms; at += STEP_MS) {
      vi.setSystemTime(Date.now() + STEP_MS);
      if (at % 1000 === 0) for (const who of here) void room.message(who, JSON.stringify({ t: "ping", at: 0 }));
      for (const run of [...timers]) run();
    }
  };
  const running = () => {
    const field = room.current;
    if (!field?.dungeon) throw new Error("no run in the room");
    return { field, run: field.dungeon };
  };
  return { ...outpost, room, sent, closed, enter, pass, running, saving };
};

test("in the room: the party meets in the first chamber, monsters come at the average level, and a new run starts afresh", async () => {
  const { t, ids, room, sent, closed, enter, pass } = await inTheTemple();
  await enter("anna");
  await enter("ben");
  pass(DUNGEON_GATHER_MS + 200);
  const last = sent.filter((s) => s.conn === "ben").at(-1)?.message;
  if (last?.t !== "state" || "d" in last) throw new Error("no state");
  expect(last.dungeon).toMatchObject({ stage: "chamber", chamber: 0 });
  expect(last.monsters.length).toBeGreaterThan(0);
  expect(new Set(last.monsters.map((m) => m.level))).toEqual(new Set([43]));
  expect(last.fighters).toHaveLength(2);
  const first = room.current?.dungeon?.id;
  await t.run(async (ctx) => {
    const run = await ctx.db.insert("plainsDungeonRuns", { leaderId: ids.ben, level: 60, size: 2, status: "running", expiresAt: Date.now() + 60_000 });
    for (const row of await ctx.db.query("plainsDungeonMembers").take(10)) if (row.userId === ids.ben) await ctx.db.patch("plainsDungeonMembers", row._id, { runId: run });
  });
  await enter("ben");
  expect(room.current?.dungeon?.id).not.toBe(first);
  expect(closed).toContain("anna");
  expect(Object.keys(room.current?.fighters ?? {})).toEqual([ids.ben]);
});

test("in the room: a party sent to another copy never enters this one, so it can't end this one's run", async () => {
  const { t, room, closed, enter } = await inTheTemple(2);
  const visits = async () => (await t.run(async (ctx) => await ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", emailOf("anna"))).unique()))?.visits;
  const before = await visits();
  await enter("anna");
  expect(await visits()).toEqual(before);
  expect(closed).toEqual(["anna"]);
  expect(room.current).toBeNull();
});

test("in the room: someone back after the party went on joins them, not the room they fell off in", async () => {
  const { ids, room, enter, pass, running } = await inTheTemple(1);
  await enter("anna");
  await enter("ben");
  pass(DUNGEON_GATHER_MS + 200);
  room.closed("ben");
  const { field, run } = running();
  field.monsters = [];
  run.wave = DUNGEON_SPECS.temple.waves;
  pass(DUNGEON_ONWARD_MS + 500, ["anna"]);
  expect(run.chamber).toBe(1);
  await enter("ben", true);
  const { anna, ben } = { anna: field.fighters[ids.anna], ben: field.fighters[ids.ben] };
  expect(Math.abs(anna.x - ben.x)).toBeLessThan(8);
});

test("in the room: when every phone drops for a minute the run is still where they left it", async () => {
  const { room, enter, pass, running } = await inTheTemple(1);
  await enter("anna");
  await enter("ben");
  pass(DUNGEON_GATHER_MS + 200);
  running().run.chamber = 2;
  room.closed("anna");
  room.closed("ben");
  pass(60_000, []);
  await enter("anna", true);
  expect(running().run.chamber).toBe(2);
  room.closed("anna");
  pass(KEEP_RUN_MS + 40_000, []);
  expect(room.current).toBeNull();
});

test("a temple room nobody went into goes with its run", async () => {
  const { t, ids, set } = await atTheOutpost();
  await set();
  await t.run(async (ctx) => await dungeonRoom(ctx, emailOf("anna"), "temple", Date.now()));
  const temples = async () => await t.run(async (ctx) => await ctx.db.query("worldRooms").withIndex("by_place_and_instance", (q) => q.eq("place", "temple")).take(5));
  expect(await temples()).toHaveLength(1);
  const run = await t.run(async (ctx) => (await ctx.db.query("plainsDungeonMembers").withIndex("by_email", (q) => q.eq("email", emailOf("anna"))).unique())?.runId);
  if (!run) throw new Error(`no run for ${ids.anna}`);
  await t.mutation(internal.plainsDungeon.clear, { run });
  expect(await temples()).toEqual([]);
});

test("in the room: a phone put away keeps its place in the run, while pressing Leave makes the run smaller", async () => {
  const { ids, room, enter, pass, running } = await inTheTemple(1);
  await enter("anna");
  await enter("ben");
  pass(DUNGEON_GATHER_MS + 200);
  await room.message("ben", JSON.stringify({ t: "leave", fled: false, away: true }));
  expect([running().run.size, Object.keys(running().run.gone)]).toEqual([2, [ids.ben]]);
  await enter("ben", true);
  expect([running().run.size, running().run.gone]).toEqual([2, {}]);
  await room.message("ben", JSON.stringify({ t: "leave", fled: false }));
  expect([running().run.size, running().run.gone]).toEqual([1, {}]);
  await enter("ben", true);
  expect(running().run.size).toBe(2);
});

test("in the room: the idol has the right health for a party of two again once the second is back", async () => {
  const { room, enter, pass, running } = await inTheTemple();
  await enter("anna");
  await enter("ben");
  pass(DUNGEON_GATHER_MS + STEP_MS);
  const { field, run } = running();
  field.monsters = [];
  Object.assign(run, { chamber: 2, wave: 3 });
  pass(DUNGEON_ONWARD_MS + STEP_MS);
  const top = () => field.monsters.find((m) => m.kind === IDOL_KIND)?.top ?? 0;
  const forTwo = top();
  await room.message("ben", JSON.stringify({ t: "leave", fled: false }));
  pass((run.until ?? 0) - field.now + STEP_MS);
  field.monsters = field.monsters.filter((m) => m.kind === IDOL_KIND);
  pass(STEP_MS);
  expect(top()).toBeLessThan(forTwo);
  await enter("ben", true);
  expect(top()).toBe(forTwo);
});

test("in the room: a win pays by the day it happens, and coming back shows what was won without paying again", async () => {
  const { ids, enter, pass, running, sent, room } = await inTheTemple(1);
  await enter("anna");
  await enter("ben");
  const { field, run } = running();
  run.wonOn[ids.anna] = "2000-01-01";
  run.wonOn[ids.ben] = sydneyDayKey(Date.now());
  const rewards = winNow(field, run);
  expect([rewards[ids.anna].first, rewards[ids.ben].first]).toEqual([true, false]);
  room.closed("anna");
  pass(1000, ["ben"]);
  const { exp } = field.fighters[ids.ben];
  await enter("anna", true);
  const welcome = sent.filter((s) => s.conn === "anna").flatMap(({ message }) => (message.t === "welcome" ? [message] : [])).at(-1);
  expect(welcome?.temple).toEqual(rewards[ids.anna]);
  expect(field.fighters[ids.ben].exp).toBe(exp);
});

test("in the room: a party let in before this one can't take its copy back", async () => {
  const { enter, running, closed } = await inTheTemple(1);
  await enter("anna");
  const { run } = running();
  run.id = "a newer run";
  run.since += 1000;
  await enter("ben");
  expect(closed).toEqual(["ben"]);
  expect(running().run.id).toBe("a newer run");
});

test("in the room: pressing Leave while down goes out on 30% HP, not full", async () => {
  const { t, ids, room, enter, running } = await inTheTemple(1);
  await enter("anna");
  await enter("ben");
  const { field, run } = running();
  const fallen = field.fighters[ids.ben];
  fallen.dead = true;
  run.down[ids.ben] = true;
  await room.message("ben", JSON.stringify({ t: "leave", fled: false }));
  await vi.waitFor(async () => {
    const row = await t.run(async (ctx) => await ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", emailOf("ben"))).unique());
    expect(row?.hp).toBe(Math.round(maxHp(LEVELS.ben) * 0.3));
  });
  await enter("ben", true);
  expect(field.fighters[ids.ben].dead).toBe(true);
});

test("in the room: a win still waiting to be saved uses up the day's full reward for the next run", async () => {
  const { ids, room, enter, pass, running, saving } = await inTheTemple(1);
  await enter("anna");
  await enter("ben");
  saving.fails = true;
  const { run } = running();
  const now = Date.now();
  const player = room["players"].get("anna");
  if (!player) throw new Error("anna isn't in the room");
  player.killedAt = { [IDOL_KIND]: [now] };
  player.pending = { ...player.pending, kills: 1, killsBy: { [IDOL_KIND]: 1 } };
  room.closed("anna");
  await vi.waitFor(() => expect(room.waitingSaves).toBe(1));
  expect(run.wonOn[ids.anna]).toBeUndefined();
  await enter("anna", true);
  pass(200);
  expect(run.wonOn[ids.anna]).toBe(sydneyDayKey(now));
});

test("in the room: what was won still shows after everyone left and the room shut down", async () => {
  const { t, ids, room, enter, pass, running, sent } = await inTheTemple(1);
  await enter("anna");
  await enter("ben");
  const { field, run } = running();
  const rewards = winNow(field, run);
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("plainsDungeonRuns").take(5)) await ctx.db.patch("plainsDungeonRuns", row._id, { status: "over" });
  });
  room.closed("anna");
  room.closed("ben");
  pass(KEEP_RUN_MS + 40_000, []);
  expect(room.current).toBeNull();
  await enter("anna", true);
  const welcome = sent.filter((s) => s.conn === "anna").flatMap(({ message }) => (message.t === "welcome" ? [message] : [])).at(-1);
  expect(welcome?.temple).toEqual(rewards[ids.anna]);
});

test("a party asked earlier but let in later isn't older than the one that had its copy before", async () => {
  const { t, ids, as, set } = await atTheOutpost();
  await set();
  const early = await t.run(async (ctx) => (await ctx.db.query("plainsDungeonRuns").take(1))[0]._creationTime);
  vi.setSystemTime(Date.now() + 5_000);
  await as.anna.mutation(api.world.travel, { to: "temple" });
  const joined = await t.query(internal.plains.joinFor, { userId: ids.anna, map: "temple" });
  expect(joined?.dungeon?.run.since).toBeGreaterThanOrEqual(early + 5_000);
});

test("in the room: someone cut off as the idol falls is paid once, even after the room shut down", async () => {
  const { t, ids, room, enter, pass, running } = await inTheTemple(1);
  const profile = async () => await t.run(async (ctx) => await ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", emailOf("ben"))).unique());
  await enter("anna");
  await enter("ben");
  room.closed("ben");
  const { field, run } = running();
  winNow(field, run);
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("plainsDungeonRuns").take(5)) await ctx.db.patch("plainsDungeonRuns", row._id, { status: "over" });
  });
  room.closed("anna");
  pass(KEEP_RUN_MS + 40_000, []);
  expect(room.current).toBeNull();
  for (let i = 0; i < 2; i++) {
    await enter("ben", true);
    pass(200, ["ben"]);
    expect(running().run.rewards[ids.ben]).toMatchObject({ first: true });
    room.closed("ben");
    await vi.waitFor(async () => expect((await profile())?.temple?.wins).toBe(1));
    pass(KEEP_RUN_MS + 40_000, []);
    expect(room.current).toBeNull();
  }
});

test("in the room: any save tells the run of a win that landed from another copy", async () => {
  const { t, ids, room, enter, pass, running } = await inTheTemple(1);
  await enter("anna");
  await enter("ben");
  const { run } = running();
  const day = sydneyDayKey(Date.now());
  await t.run(async (ctx) => {
    const row = await ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", emailOf("anna"))).unique();
    if (row) await ctx.db.patch("plainsProfiles", row._id, { temple: { day, wins: 1 } });
  });
  expect(run.wonOn[ids.anna]).toBeUndefined();
  const player = room["players"].get("anna");
  if (!player) throw new Error("anna isn't in the room");
  player.pending = { ...player.pending, kills: 1, killsBy: { skeleton: 1 } };
  pass(CHECKPOINT_MS + 1000);
  await vi.waitFor(() => expect(run.wonOn[ids.anna]).toBe(day));
});

test("a home's door never leads back into the temple", async () => {
  const { t, as, set } = await atTheOutpost();
  await set();
  await as.anna.mutation(api.world.travel, { to: "temple" });
  await as.anna.mutation(api.world.travel, { to: "home" });
  expect(await t.run(async (ctx) => await homeBackTo(ctx, emailOf("anna")))).toBe("outpost");
});

test("someone leaving a run for good makes it smaller for whoever comes back to it", async () => {
  const { t, as, ids, set } = await atTheOutpost(PEOPLE);
  await set();
  for (const who of PEOPLE) await as[who].mutation(api.world.travel, { to: "temple" });
  vi.setSystemTime(Date.now() + 60_000);
  await as.cara.mutation(api.world.travel, { to: "outpost" });
  const joined = await t.query(internal.plains.joinFor, { userId: ids.anna, map: "temple" });
  expect(joined?.dungeon?.run.size).toBe(2);
});

test("in the room: the last one out comes back to the same run when the trip fails", async () => {
  const { ids, room, enter, pass, running } = await inTheTemple(1);
  await enter("anna");
  pass(DUNGEON_GATHER_MS + 200, ["anna"]);
  const { run } = running();
  run.chamber = 2;
  await room.message("anna", JSON.stringify({ t: "leave", fled: false }));
  pass(5_000, []);
  await enter("anna", true);
  expect(running().run).toBe(run);
  expect([run.chamber, run.size]).toEqual([2, 2]);
  expect(room.current?.fighters[ids.anna]).toBeDefined();
});

test("in the room: someone back a while after the win has time to see what they won", async () => {
  const { ids, room, enter, pass, running } = await inTheTemple(1);
  await enter("anna");
  await enter("ben");
  room.closed("ben");
  const { field, run } = running();
  winNow(field, run);
  await room.message("anna", JSON.stringify({ t: "leave", fled: false }));
  pass(DUNGEON_WON_MS + 10_000, []);
  await enter("ben", true);
  pass(1000, ["ben"]);
  expect(run.rewards[ids.ben]).toBeDefined();
  expect((run.until ?? 0) - Date.now()).toBeGreaterThan(5_000);
});

test("two accounts on one address in a party count as one person in a run, and the run starts", async () => {
  const { t, ids, as, seen, set } = await atTheOutpost();
  const second = await t.run(async (ctx) => await ctx.db.insert("users", { email: emailOf("anna") }));
  await t.mutation(internal.plainsParty.joinParty, { host: ids.ben, guest: second });
  await set();
  const { run } = await seen("anna");
  expect(run).toMatchObject({ status: "running", me: ids.anna });
  expect(run?.members.map((m) => m.userId).sort()).toEqual([ids.anna, ids.ben].sort());
  expect(await as.anna.mutation(api.world.travel, { to: "temple" })).toMatchObject({ ok: true, place: "temple" });
});

describe("The Café Cellar", () => {
  const atTheCafe = async (levels: Partial<Record<Person, number>> = { anna: 10, ben: 20 }) => {
    const t = newConvex();
    const ids = {} as Record<"anna" | "ben", string>;
    const as = {} as Record<"anna" | "ben", ReturnType<typeof asUser>>;
    for (const who of ["anna", "ben"] as const) {
      as[who] = asUser(t, emailOf(who));
      await as[who].mutation(api.world.join, {});
      await reachLevel(t, emailOf(who), levels[who] ?? 10);
      await as[who].mutation(api.world.travel, { to: "cafe" });
      ids[who] = await t.run(async (ctx) => await ctx.db.insert("users", { email: emailOf(who) }));
    }
    await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.ben });
    vi.setSystemTime(Date.now() + 60_000);
    const day = () => sydneyDayKey(Date.now());
    const seen = async (who: "anna" | "ben") => await as[who].query(api.plainsDungeon.mine, { day: day(), dungeon: "cellar" });
    const set = async () => {
      await as.anna.mutation(api.plainsDungeon.ask, { dungeon: "cellar" });
      const { run } = await seen("ben");
      if (!run) throw new Error("no run");
      await as.ben.mutation(api.plainsDungeon.answer, { run: run.id, ready: true });
    };
    return { t, ids, as, seen, set, day };
  };

  test("a party at The Café goes down together at its average level, and comes back up to The Café", async () => {
    const { t, ids, as, set, seen } = await atTheCafe();
    await set();
    const [a, b] = [await as.anna.mutation(api.world.travel, { to: "cellar" }), await as.ben.mutation(api.world.travel, { to: "cellar" })];
    if (!a.ok || !b.ok) throw new Error("travel refused");
    expect(a).toMatchObject({ place: "cellar", instance: 1 });
    expect(b.roomId).toBe(a.roomId);
    expect((await t.query(internal.plains.joinFor, { userId: ids.anna, map: "cellar" }))?.dungeon).toMatchObject({ run: { level: 15, size: 2 } });
    vi.setSystemTime(Date.now() + 60_000);
    expect(await as.ben.mutation(api.world.travel, { to: "cafe" })).toMatchObject({ ok: true, place: "cafe" });
    expect((await seen("ben")).run).toBeNull();
    await as.anna.mutation(api.world.travel, { to: "home" });
    expect(await t.run(async (ctx) => await homeBackTo(ctx, emailOf("anna")))).toBe("cafe");
  });

  test("a run opens its own dungeon only, and an app from before it sees nothing of it", async () => {
    const { as, set, seen, day } = await atTheCafe({ anna: 45, ben: 45 });
    await set();
    expect((await seen("anna")).run?.status).toBe("running");
    expect((await as.anna.query(api.plainsDungeon.mine, { day: day() })).run).toBeNull();
    await as.anna.mutation(api.world.travel, { to: "outpost", teleport: true });
    vi.setSystemTime(Date.now() + 60_000);
    await expect(as.anna.mutation(api.world.travel, { to: "temple" })).rejects.toThrow("There's no way to The Sunken Temple");
  });

  test("a win uses up the Cellar's full reward and leaves the temple's", async () => {
    const { t, ids, as, set, seen, day } = await atTheCafe();
    await set();
    await as.anna.mutation(api.world.travel, { to: "cellar" });
    const joined = await t.mutation(internal.plains.admitFor, { userId: ids.anna, map: "cellar" });
    const saved = await saveSigned(t, { userId: ids.anna, map: "cellar", visit: joined?.visit ?? 0, batch: 1, exp: bossExp(DUNGEON_SPECS.cellar, expToNext(15), true), kills: 1, run: joined?.dungeon?.run.id, killsBy: { [KETTLE_KIND]: 1 }, spoils: {}, gear: {}, died: false });
    expect(saved?.wonOn).toBe(day());
    expect(await seen("anna")).toMatchObject({ fullReward: false, run: { status: "over" } });
    expect((await as.anna.query(api.plainsDungeon.mine, { day: day() })).fullReward).toBe(true);
  });

  test("nobody below Lv. 10, and nobody who isn't at The Café", async () => {
    const low = await atTheCafe({ anna: 10, ben: 9 });
    await expect(low.as.anna.mutation(api.plainsDungeon.ask, { dungeon: "cellar" })).rejects.toThrow("needs to be Lv. 10");
    const { as } = await atTheOutpost();
    await expect(as.anna.mutation(api.plainsDungeon.ask, { dungeon: "cellar" })).rejects.toThrow("needs to be at The Café");
  });
});

test("a Lv. 50 party goes down to The Dark Quarry from The Lantern Camp, and a win leaves the other dungeons' full rewards", async () => {
  const t = newConvex();
  const as = { anna: asUser(t, emailOf("anna")), ben: asUser(t, emailOf("ben")) };
  const ids = {} as Record<"anna" | "ben", string>;
  for (const who of ["anna", "ben"] as const) {
    await as[who].mutation(api.world.join, {});
    await reachLevel(t, emailOf(who), who === "anna" ? 50 : 60);
    await as[who].mutation(api.world.travel, { to: "cavecamp", teleport: true });
    ids[who] = await t.run(async (ctx) => await ctx.db.insert("users", { email: emailOf(who) }));
  }
  await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.ben });
  vi.setSystemTime(Date.now() + 60_000);
  const day = sydneyDayKey(Date.now());
  await as.anna.mutation(api.plainsDungeon.ask, { dungeon: "quarry" });
  const { run } = await as.ben.query(api.plainsDungeon.mine, { day, dungeon: "quarry" });
  if (!run) throw new Error("no run");
  await as.ben.mutation(api.plainsDungeon.answer, { run: run.id, ready: true });
  expect(await as.anna.mutation(api.world.travel, { to: "quarry" })).toMatchObject({ ok: true, place: "quarry", instance: 1 });
  const joined = await t.mutation(internal.plains.admitFor, { userId: ids.anna, map: "quarry" });
  expect(joined?.dungeon?.run).toMatchObject({ level: 55, size: 2 });
  await saveSigned(t, { userId: ids.anna, map: "quarry", visit: joined?.visit ?? 0, batch: 1, exp: bossExp(DUNGEON_SPECS.quarry, expToNext(55), true), kills: 1, run: joined?.dungeon?.run.id, killsBy: { [LANTERN_KIND]: 1 }, spoils: {}, gear: {}, died: false });
  const full = async (dungeon: "temple" | "cellar" | "quarry") => (await as.anna.query(api.plainsDungeon.mine, { day, dungeon })).fullReward;
  expect([await full("temple"), await full("cellar"), await full("quarry")]).toEqual([true, true, false]);
  expect(await as.anna.mutation(api.world.travel, { to: "cavecamp" })).toMatchObject({ ok: true, place: "cavecamp" });
});

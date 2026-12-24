import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { reachLevel } from "../test/plainsLevel";
import { expToNext, layoutRound, STEP_MS } from "../shared/plains";
import { DUNGEON_GATHER_MS, DUNGEON_MASK, DUNGEON_READY_MS, IDOL_KIND, idolExp } from "../shared/plainsDungeon";
import { PlainsRoom, type ServerMessage } from "../shared/plainsRoom";
import { sydneyDayKey } from "../shared/calendar";

type Person = "anna" | "ben" | "cara";
const PEOPLE: readonly Person[] = ["anna", "ben", "cara"];
const emailOf = (who: Person) => `${who}@sow.org.au`;
const LEVELS: Record<Person, number> = { anna: 45, ben: 40, cara: 50 };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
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

const win = (t: T, userId: string, batch: number, visit: number, exp: number) =>
  t.mutation(internal.plains.saveFor, { userId, map: "temple", visit, batch, exp, kills: 1, killsBy: { [IDOL_KIND]: 1 }, spoils: {}, gear: { [DUNGEON_MASK]: 1 }, died: false });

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
    expect(joined?.dungeon).toMatchObject({ first: true, run: { level: 43, size: 2 } });
    const exp = idolExp(expToNext(43), true);
    const before = await as.anna.query(api.plains.mine, {});
    const saved = await win(t, ids.anna, 1, joined?.visit ?? 0, exp);
    expect(saved?.gear?.[DUNGEON_MASK]).toBe(1);
    expect((saved?.level ?? 0) * 1e9 + (saved?.exp ?? 0)).toBeGreaterThan((before?.level ?? 0) * 1e9 + (before?.exp ?? 0));
    expect(await seen("anna")).toMatchObject({ fullReward: false, run: { status: "over" } });
    expect((await seen("ben")).fullReward).toBe(true);
    const again = await t.query(internal.plains.joinFor, { userId: ids.anna, map: "temple" });
    expect(again?.dungeon).toMatchObject({ first: false, run: { over: true } });
    vi.setSystemTime(Date.now() + 24 * 60 * 60_000);
    expect((await seen("anna")).fullReward).toBe(true);
  });

  test("a save sent twice counts one win", async () => {
    const { t, as, ids, set } = await atTheOutpost();
    await set();
    await as.anna.mutation(api.world.travel, { to: "temple" });
    const joined = await t.mutation(internal.plains.admitFor, { userId: ids.anna, map: "temple" });
    for (let i = 0; i < 2; i++) await win(t, ids.anna, 1, joined?.visit ?? 0, 10);
    const row = await t.run(async (ctx) => await ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", emailOf("anna"))).unique());
    expect(row?.temple?.wins).toBe(1);
  });
});

test("in the room: the party meets in the first chamber, monsters come at the average level, and a new run starts afresh", async () => {
  const { t, as, ids, set } = await atTheOutpost();
  await set();
  for (const who of ["anna", "ben"] as const) await as[who].mutation(api.world.travel, { to: "temple" });
  const sent: { conn: string; message: ServerMessage }[] = [];
  const closed: string[] = [];
  const timers: (() => void)[] = [];
  const room = new PlainsRoom<string>("temple", {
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
    save: async (userId, map, claim) => (await t.mutation(internal.plains.saveFor, { userId, map, ...claim })) ?? "rejected",
    seed: () => 7,
  });
  const enter = async (who: Person) => {
    room.open(who);
    await room.message(who, JSON.stringify({ t: "hello", token: ids[who], layout: layoutRound("temple") }));
  };
  await enter("anna");
  await enter("ben");
  for (let ms = 0; ms <= DUNGEON_GATHER_MS + 200; ms += STEP_MS) {
    vi.setSystemTime(Date.now() + STEP_MS);
    if (ms % 1000 === 0) for (const who of ["anna", "ben"]) void room.message(who, JSON.stringify({ t: "ping", at: 0 }));
    for (const run of [...timers]) run();
  }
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

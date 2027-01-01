import "../test/openMeadow";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { MONSTERS, STEP_MS } from "../shared/plains";
import { PARTY_MIN_APP_VERSION, PARTY_RECONNECT_MS } from "../shared/plainsParty";
import { CLASS_MIN_APP_VERSION } from "../shared/plainsJobs";
import { ROOM_CAP } from "../shared/world";
import { PlainsRoom, type ServerMessage } from "../shared/plainsRoom";

const PEOPLE = ["anna", "ben", "cara", "dan", "eve"] as const;
type Person = (typeof PEOPLE)[number];
const emailOf = (who: Person) => `${who}@sow.org.au`;
const SNAIL_EXP = MONSTERS["green-snail"].exp;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const inThePlains = async (people: readonly Person[] = PEOPLE) => {
  const t = newConvex();
  const ids = {} as Record<Person, string>;
  for (const who of people) {
    const caller = asUser(t, emailOf(who));
    await caller.mutation(api.world.join, {});
    await caller.mutation(api.world.travel, { to: "plains1" });
    ids[who] = await t.run(async (ctx) => await ctx.db.insert("users", { email: emailOf(who) }));
  }
  vi.setSystemTime(Date.now() + 60_000);
  return { t, ids };
};

const roomOn = (t: T) => {
  const timers = new Map<number, () => void>();
  let nextTimer = 1;
  const sent: { conn: string; message: ServerMessage }[] = [];
  const room = new PlainsRoom<string>("plains1", {
    now: () => Date.now(),
    every: (_ms, run) => {
      const id = nextTimer++;
      timers.set(id, run);
      return id;
    },
    stop: (timer) => timers.delete(timer as number),
    send: (conn, message) => sent.push({ conn, message }),
    close: () => undefined,
    verify: async (token) => token,
    join: async (userId) => await t.query(internal.plains.joinFor, { userId, map: "plains1" }),
    admit: async (userId) => await t.mutation(internal.plains.admitFor, { userId, map: "plains1" }),
    save: async (userId, map, claim) => (await t.mutation(internal.plains.saveFor, { userId, map, ...claim })) ?? "rejected",
    party: async (asked) => (asked.op === "of" ? { party: await t.query(internal.plainsParty.partyFor, { userId: asked.userId }) } : await t.mutation(internal.plainsParty.joinParty, { host: asked.host, guest: asked.guest })),
    seed: () => 7,
  });
  const conns = new Set<string>();
  const step = (n: number) => {
    for (let i = 0; i < n; i++) {
      vi.setSystemTime(Date.now() + STEP_MS);
      if (i % 20 === 0) for (const conn of conns) void room.message(conn, JSON.stringify({ t: "ping", at: Date.now() }));
      for (const run of [...timers.values()]) run();
    }
  };
  const enter = async (userId: string, appVersion = PARTY_MIN_APP_VERSION) => {
    conns.add(userId);
    room.open(userId);
    await room.message(userId, JSON.stringify({ t: "hello", token: userId, appVersion }));
  };
  const say = (conn: string, message: object) => room.message(conn, JSON.stringify(message));
  const party = async (host: string, guest: string) => {
    await say(host, { t: "party-ask", to: guest, kind: "invite" });
    await say(guest, { t: "party-answer", from: host, accept: true });
  };
  const killOne = async (userId: string) => {
    const field = fieldOf(room);
    const me = field.fighters[userId];
    field.monsters = [{ ...field.monsters[0], kind: "green-snail", x: me.x, z: me.z + 0.9, hp: 1, bornAt: -Infinity, restUntil: Infinity, damage: {} }];
    me.heading = 0;
    await say(userId, { t: "input", stick: null, attack: true });
    step(20);
    await say(userId, { t: "input", stick: null, attack: false });
  };
  return { room, sent, step, enter, say, party, killOne, to: (conn: string) => sent.filter((s) => s.conn === conn).map((s) => s.message) };
};

const fieldOf = (room: PlainsRoom<string>) => {
  const field = room.current;
  if (!field) throw new Error("the room has no field");
  return field;
};

const dropArgs = (scheduled: { name: string; args: unknown[] }[]) => {
  const drop = scheduled.find((s) => s.name.includes("dropGone"));
  if (!drop) throw new Error("no drop was scheduled");
  return drop.args[0] as { member: Id<"plainsPartyMembers">; goneAt: number };
};

const membersOf = (t: T, who: Person) => asUser(t, emailOf(who)).query(api.plainsParty.mine, {});

describe("parties in Convex", () => {
  test("an accepted invite makes a party that the HUD reads, led by whoever invited", async () => {
    const { t, ids } = await inThePlains(["anna", "ben"]);
    const room = roomOn(t);
    await room.enter(ids.anna);
    await room.enter(ids.ben);
    await room.party(ids.anna, ids.ben);
    const shown = await membersOf(t, "ben");
    expect(shown).toMatchObject({ leader: ids.anna, me: ids.ben, members: [{ userId: ids.anna, name: "anna", level: 1, hp: 50, maxHp: 50, place: "plains1", away: false }, { userId: ids.ben, level: 1 }] });
    expect(await t.query(internal.plains.joinFor, { userId: ids.ben, map: "plains1" })).toMatchObject({ party: { leader: ids.anna, members: [ids.anna, ids.ben] } });
  });

  test("a party takes four; a fifth is refused as full", async () => {
    const { t, ids } = await inThePlains();
    const room = roomOn(t);
    for (const who of PEOPLE) await room.enter(ids[who]);
    await room.party(ids.anna, ids.ben);
    await room.party(ids.ben, ids.cara);
    await room.party(ids.anna, ids.dan);
    expect((await membersOf(t, "dan"))?.members.map((m) => m.userId)).toEqual([ids.anna, ids.ben, ids.cara, ids.dan]);
    await room.say(ids.anna, { t: "party-ask", to: ids.eve, kind: "invite" });
    expect(room.to(ids.anna).at(-1)).toMatchObject({ t: "party-answered", with: ids.eve, ok: false, why: "full" });
    expect(await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.eve })).toEqual({ refused: "full" });
    expect(await t.mutation(internal.plainsParty.joinParty, { host: ids.eve, guest: ids.anna })).toEqual({ refused: "busy" });
  });

  test("the leader leaving hands the lead to the longest-standing member, and the last one left disbands", async () => {
    const { t, ids } = await inThePlains(["anna", "ben", "cara"]);
    await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.ben });
    vi.setSystemTime(Date.now() + 1000);
    await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.cara });
    await asUser(t, emailOf("anna")).mutation(api.plainsParty.leave, {});
    expect(await membersOf(t, "anna")).toBeNull();
    expect(await membersOf(t, "cara")).toMatchObject({ leader: ids.ben });
    await asUser(t, emailOf("cara")).mutation(api.plainsParty.leave, {});
    expect(await membersOf(t, "ben")).toBeNull();
    expect(await t.run(async (ctx) => [await ctx.db.query("plainsParties").collect(), await ctx.db.query("plainsPartyMembers").collect()])).toEqual([[], []]);
  });

  test("only the leader can kick, and a kicked member is out", async () => {
    const { t, ids } = await inThePlains(["anna", "ben", "cara"]);
    await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.ben });
    await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.cara });
    await expect(asUser(t, emailOf("ben")).mutation(api.plainsParty.kick, { member: ids.cara })).rejects.toThrow("Only the party's leader can kick.");
    await expect(asUser(t, emailOf("anna")).mutation(api.plainsParty.kick, { member: ids.anna })).rejects.toThrow("They're not in your party.");
    await asUser(t, emailOf("anna")).mutation(api.plainsParty.kick, { member: ids.cara });
    expect(await membersOf(t, "cara")).toBeNull();
    expect((await membersOf(t, "ben"))?.members.map((m) => m.userId)).toEqual([ids.anna, ids.ben]);
  });

  test("leaving the World keeps your place for 5 minutes; coming back in time keeps it", async () => {
    const { t, ids } = await inThePlains(["anna", "ben", "cara"]);
    await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.ben });
    await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.cara });
    await asUser(t, emailOf("ben")).mutation(api.world.leave, {});
    expect((await membersOf(t, "anna"))?.members.find((m) => m.userId === ids.ben)).toMatchObject({ away: true });
    const scheduled = await t.run(async (ctx) => await ctx.db.system.query("_scheduled_functions").collect());
    const drop = scheduled.find((s) => s.name.includes("dropGone"));
    expect(Math.abs((drop?.scheduledTime ?? 0) - (Date.now() + PARTY_RECONNECT_MS))).toBeLessThan(10);
    vi.setSystemTime(Date.now() + PARTY_RECONNECT_MS - 1000);
    await asUser(t, emailOf("ben")).mutation(api.world.join, {});
    expect((await membersOf(t, "anna"))?.members.find((m) => m.userId === ids.ben)).toMatchObject({ away: false });
    await t.mutation(internal.plainsParty.dropGone, dropArgs(scheduled));
    expect((await membersOf(t, "anna"))?.members).toHaveLength(3);
  });

  test("not back within 5 minutes, you drop out, and a leader who drops out hands over the lead", async () => {
    const { t, ids } = await inThePlains(["anna", "ben", "cara"]);
    await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.ben });
    vi.setSystemTime(Date.now() + 1000);
    await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.cara });
    await asUser(t, emailOf("anna")).mutation(api.world.leave, {});
    const scheduled = await t.run(async (ctx) => await ctx.db.system.query("_scheduled_functions").collect());
    vi.setSystemTime(Date.now() + PARTY_RECONNECT_MS);
    await t.mutation(internal.plainsParty.dropGone, dropArgs(scheduled));
    expect(await membersOf(t, "anna")).toBeNull();
    expect(await membersOf(t, "cara")).toMatchObject({ leader: ids.ben, members: [{ userId: ids.ben }, { userId: ids.cara }] });
  });

  test("a party kill pays the mate 35% and counts toward the mate's quest, and Convex accepts both saves", async () => {
    const { t, ids } = await inThePlains(["anna", "ben"]);
    await asUser(t, emailOf("ben")).mutation(api.plains.acceptQuest, { quest: "snail-trouble" });
    const room = roomOn(t);
    await room.enter(ids.anna);
    await room.enter(ids.ben);
    await room.party(ids.anna, ids.ben);
    for (let i = 0; i < 3; i++) await room.killOne(ids.anna);
    await room.say(ids.anna, { t: "leave", fled: false });
    await room.say(ids.ben, { t: "leave", fled: false });
    await room.room.settled;
    const rows = await t.run(async (ctx) => await ctx.db.query("plainsProfiles").collect());
    const anna = rows.find((r) => r.email === emailOf("anna"));
    const ben = rows.find((r) => r.email === emailOf("ben"));
    expect(anna).toMatchObject({ kills: 3, exp: 3 * 3 });
    expect(ben).toMatchObject({ kills: 3, exp: 3 * 1 });
    expect(ben?.quests?.["snail-trouble"]?.kills).toBe(3);
  });

  test("a 2.16 phone with a party saved plays solo: its kill pays only it", async () => {
    const { t, ids } = await inThePlains(["anna", "ben"]);
    await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.ben });
    const room = roomOn(t);
    await room.enter(ids.anna, CLASS_MIN_APP_VERSION);
    await room.enter(ids.ben);
    await room.killOne(ids.anna);
    await room.say(ids.anna, { t: "leave", fled: false });
    await room.say(ids.ben, { t: "leave", fled: false });
    await room.room.settled;
    const rows = await t.run(async (ctx) => await ctx.db.query("plainsProfiles").collect());
    expect(rows.find((r) => r.email === emailOf("anna"))).toMatchObject({ kills: 1, exp: SNAIL_EXP });
    expect(rows.find((r) => r.email === emailOf("ben"))?.kills ?? 0).toBe(0);
  });

  test.each([
    { mateCopyHolds: 1, lands: 2 },
    { mateCopyHolds: ROOM_CAP, lands: 1 },
  ])("travelling to a map lands you in a party mate's copy of it when it has room ($mateCopyHolds there)", async ({ mateCopyHolds, lands }) => {
    const { t, ids } = await inThePlains(["anna", "ben"]);
    await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: ids.ben });
    const anna = await t.run(async (ctx) => await ctx.db.query("worldMembers").withIndex("by_email", (q) => q.eq("email", emailOf("anna"))).unique());
    if (!anna) throw new Error("anna isn't in the World");
    const second = await t.run(async (ctx) => await ctx.db.insert("worldRooms", { place: "plains2", instance: 2, memberCount: mateCopyHolds }));
    await t.run(async (ctx) => await ctx.db.patch("worldMembers", anna._id, { place: "plains2", roomId: second }));
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", emailOf("ben"))).unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 5 });
      else await ctx.db.insert("plainsProfiles", { email: emailOf("ben"), level: 5, exp: 0, kills: 0, deaths: 0, spoils: {}, batch: 0, credit: 0, creditAt: Date.now(), savedAt: Date.now() });
    });
    const travelled = await asUser(t, emailOf("ben")).mutation(api.world.travel, { to: "plains2" });
    expect(travelled).toMatchObject({ ok: true, instance: lands });
  });
});

describe("two accounts on one address", () => {
  const SHARED = "shared@sow.org.au";
  const inTwoParties = async () => {
    const { t, ids } = await inThePlains(["anna", "ben"]);
    const account = async () => {
      const id = await t.run(async (ctx) => await ctx.db.insert("users", { email: SHARED }));
      return { id, as: t.withIdentity({ subject: `${id}|session`, issuer: "test", email: SHARED }) };
    };
    const [google, apple] = [await account(), await account()];
    await google.as.mutation(api.world.join, {});
    await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: google.id });
    await google.as.mutation(api.world.leave, {});
    vi.setSystemTime(Date.now() + 60_000);
    await apple.as.mutation(api.world.join, {});
    await t.mutation(internal.plainsParty.joinParty, { host: ids.ben, guest: apple.id });
    return { t, ids, google, apple };
  };

  test("each sees its own party, and leaves only that one", async () => {
    const { t, ids, google, apple } = await inTwoParties();
    expect(await google.as.query(api.plainsParty.mine, {})).toMatchObject({ me: google.id, leader: ids.anna });
    expect(await apple.as.query(api.plainsParty.mine, {})).toMatchObject({ me: apple.id, leader: ids.ben });
    await apple.as.mutation(api.plainsParty.leave, {});
    expect(await apple.as.query(api.plainsParty.mine, {})).toBeNull();
    expect((await membersOf(t, "anna"))?.members.map((m) => m.userId)).toEqual([ids.anna, google.id]);
  });

  test("one coming back to the World doesn't keep the other's place, and both can leave the World", async () => {
    const { t, google, apple } = await inTwoParties();
    expect((await membersOf(t, "anna"))?.members.find((m) => m.userId === google.id)).toMatchObject({ away: true });
    await apple.as.mutation(api.world.leave, {});
    expect((await membersOf(t, "ben"))?.members.find((m) => m.userId === apple.id)).toMatchObject({ away: true });
    vi.setSystemTime(Date.now() + PARTY_RECONNECT_MS);
    const scheduled = await t.run(async (ctx) => await ctx.db.system.query("_scheduled_functions").collect());
    for (const drop of scheduled.filter((s) => s.name.includes("dropGone"))) await t.mutation(internal.plainsParty.dropGone, drop.args[0] as ReturnType<typeof dropArgs>);
    expect([await membersOf(t, "anna"), await membersOf(t, "ben")]).toEqual([null, null]);
  });
});

test("someone whose email changed while in a party still drops out of it after leaving the World", async () => {
  const { t, ids } = await inThePlains(["anna"]);
  const id = await t.run(async (ctx) => await ctx.db.insert("users", { email: "old@sow.org.au" }));
  const cara = t.withIdentity({ subject: `${id}|session`, issuer: "test" });
  await cara.mutation(api.world.join, {});
  await t.mutation(internal.plainsParty.joinParty, { host: ids.anna, guest: id });
  await t.run(async (ctx) => await ctx.db.patch("users", id, { email: emailOf("cara") }));
  await cara.mutation(api.world.join, {});
  await cara.mutation(api.world.leave, {});
  expect((await membersOf(t, "anna"))?.members.find((m) => m.userId === id)).toMatchObject({ away: true });
});

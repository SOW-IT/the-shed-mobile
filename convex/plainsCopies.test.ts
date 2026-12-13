import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { reachLevel } from "../test/plainsLevel";
import { layoutRound, MONSTERS, STEP_MS, type PlainsMap } from "../shared/plains";
import { PlainsRoom, type ServerMessage } from "../shared/plainsRoom";
import { VISITS_KEPT } from "../shared/plainsVisits";

const ANNA = "anna@sow.org.au";
const SNAIL_EXP = MONSTERS["green-snail"].exp;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

type Admit = "admit" | "join";

const copyOf = (t: T, map: PlainsMap, admit: Admit, saving: { gate?: Promise<void> } = {}) => {
  const timers = new Map<number, () => void>();
  let nextTimer = 1;
  const sent: { conn: string; message: ServerMessage }[] = [];
  const closed: { conn: string; reason: string }[] = [];
  const room = new PlainsRoom<string>(map, {
    now: () => Date.now(),
    every: (_ms, run) => {
      const id = nextTimer++;
      timers.set(id, run);
      return id;
    },
    stop: (timer) => timers.delete(timer as number),
    send: (conn, message) => sent.push({ conn, message }),
    close: (conn, reason) => closed.push({ conn, reason }),
    verify: async (token) => token,
    join: async (userId) => await t.query(internal.plains.joinFor, { userId, map }),
    ...(admit === "admit" ? { admit: async (userId: string) => await t.mutation(internal.plains.admitFor, { userId, map }) } : {}),
    save: async (userId, savedMap, claim) => {
      await saving.gate;
      return (await t.mutation(internal.plains.saveFor, { userId, map: savedMap, ...claim })) ?? "rejected";
    },
    seed: () => 7,
  });
  const talking = new Set<string>();
  // Phones ping every second; this keeps the ones still connected talking, as the room drops a silent one.
  const step = (n: number) => {
    for (let i = 0; i < n; i++) {
      vi.setSystemTime(Date.now() + STEP_MS);
      if (i % 20 === 0) for (const conn of talking) if (!closed.some((c) => c.conn === conn)) void room.message(conn, JSON.stringify({ t: "still here" }));
      for (const run of [...timers.values()]) run();
    }
  };
  const enter = async (conn: string, userId: string) => {
    talking.add(conn);
    room.open(conn);
    // With this map's drawing, as an app of this release says: the room turns any other away.
    await room.message(conn, JSON.stringify({ t: "hello", token: userId, layout: layoutRound(map) }));
  };
  const killOne = async (conn: string, userId: string) => {
    const field = room.current;
    if (!field) throw new Error("the room has no field");
    const me = field.fighters[userId];
    field.monsters = [{ ...field.monsters[0], x: me.x, z: me.z + 0.9, hp: 1, bornAt: -Infinity, restUntil: Infinity }];
    me.heading = 0;
    await room.message(conn, JSON.stringify({ t: "input", stick: null, attack: true }));
    step(20);
    await room.message(conn, JSON.stringify({ t: "input", stick: null, attack: false }));
  };
  return { room, sent, closed, step, enter, killOne };
};

const annaInThePlains = async () => {
  const t = newConvex();
  const anna = asUser(t, ANNA);
  await anna.mutation(api.world.join, {});
  await anna.mutation(api.world.travel, { to: "plains1" });
  vi.setSystemTime(Date.now() + 60_000);
  const userId: Id<"users"> = await t.run(async (ctx) => await ctx.db.insert("users", { email: ANNA }));
  return { t, userId };
};

const profile = (t: T) => t.run(async (ctx) => await ctx.db.query("plainsProfiles").unique());

const bothCopiesFightAndLeave = async (admit: Admit) => {
  const { t, userId } = await annaInThePlains();
  const one = copyOf(t, "plains1", admit);
  const two = copyOf(t, "plains1", admit);
  await one.enter("phone", userId);
  await two.enter("tablet", userId);
  await one.killOne("phone", userId);
  await two.killOne("tablet", userId);
  await one.room.message("phone", JSON.stringify({ t: "leave", fled: false }));
  await one.room.settled;
  await two.room.message("tablet", JSON.stringify({ t: "leave", fled: false }));
  await two.room.settled;
  return { t, one, two };
};

const crossMapsWhileTheOldSaveIsInFlight = async (admit: Admit) => {
  const { t, userId } = await annaInThePlains();
  let land = () => undefined as void;
  const gate = new Promise<void>((resolve) => {
    land = resolve;
  });
  const plains1 = copyOf(t, "plains1", admit, { gate });
  await plains1.enter("phone", userId);
  await plains1.killOne("phone", userId);
  await plains1.room.message("phone", JSON.stringify({ t: "leave", fled: false }));
  // The room keeps the socket open until that last save lands (Greptile on #764); this phone gave up waiting and went on anyway.
  expect(plains1.closed).toEqual([]);
  await reachLevel(t, ANNA, 3);
  await asUser(t, ANNA).mutation(api.world.travel, { to: "plains2" });
  const plains2 = copyOf(t, "plains2", admit);
  await plains2.enter("phone", userId);
  await plains2.killOne("phone", userId);
  await plains2.room.message("phone", JSON.stringify({ t: "leave", fled: false }));
  await plains2.room.settled;
  land();
  await plains1.room.settled;
  expect(plains1.closed).toEqual([{ conn: "phone", reason: "left" }]);
  return t;
};

describe("one account in two map copies", () => {
  test("both copies' kills count once each, though both rooms number their first batch 1", async () => {
    const { t } = await bothCopiesFightAndLeave("admit");
    expect(await profile(t)).toMatchObject({ kills: 2, exp: 2 * SNAIL_EXP, batch: 0, visits: [expect.objectContaining({ visit: 1, batch: 1 }), expect.objectContaining({ visit: 2, batch: 1 })] });
  });

  test("an older room still on the join it had before visits keeps saving by the profile's batch", async () => {
    const { t } = await bothCopiesFightAndLeave("join");
    expect(await profile(t)).toMatchObject({ kills: 1, batch: 1 });
  });

  test("re-reading your skills mid-visit reads the profile without starting a new visit, so your own saves aren't replaced", async () => {
    const { t, userId } = await annaInThePlains();
    const one = copyOf(t, "plains1", "admit");
    await one.enter("phone", userId);
    vi.setSystemTime(Date.now() + 5_000);
    await one.room.message("phone", JSON.stringify({ t: "skills" }));
    expect(one.sent.some((s) => s.message.t === "skills")).toBe(true);
    await one.killOne("phone", userId);
    one.step(60_000 / STEP_MS);
    await one.room.settled;
    expect(one.closed).toEqual([]);
    expect(await profile(t)).toMatchObject({ kills: 1, visits: [expect.objectContaining({ visit: 1, batch: 1 })] });
  });

  test("gear equipped from the Bag mid-visit reaches the fighter when the phone says so: the room reads it from Convex, not from the phone", async () => {
    const { t, userId } = await annaInThePlains();
    await t.run(async (ctx) => {
      await ctx.db.insert("plainsProfiles", { email: ANNA, level: 7, exp: 0, kills: 0, deaths: 0, spoils: {}, batch: 0, credit: 30, creditAt: Date.now(), savedAt: 0, gear: { "iron-sword": 1, "bronze-helmet": 1 }, equipped: { sword: "starter-sword" } });
    });
    const anna = asUser(t, ANNA);
    const one = copyOf(t, "plains1", "admit");
    await one.enter("phone", userId);
    const fighter = () => one.room.current?.fighters[userId];
    expect(fighter()?.gear).toEqual({ sword: "starter-sword", helmet: null, body: null });
    await one.room.message("phone", JSON.stringify({ t: "gear", sword: "steel-sword" }));
    expect(fighter()?.gear).toEqual({ sword: "starter-sword", helmet: null, body: null });
    vi.setSystemTime(Date.now() + 5_000);
    await anna.mutation(api.plains.equip, { slot: "sword", item: "iron-sword" });
    await anna.mutation(api.plains.equip, { slot: "helmet", item: "bronze-helmet" });
    await one.room.message("phone", JSON.stringify({ t: "gear" }));
    expect(fighter()?.gear).toEqual({ sword: "iron-sword", helmet: "bronze-helmet", body: null });
    expect(one.closed).toEqual([]);
  });

  test("crossing maps while the old map's last save is still in flight: the new map's first save and the old map's late one both count", async () => {
    expect(await profile(await crossMapsWhileTheOldSaveIsInFlight("admit"))).toMatchObject({ kills: 2, visits: [expect.objectContaining({ map: "plains1", batch: 1 }), expect.objectContaining({ map: "plains2", batch: 1 })] });
    expect(await profile(await crossMapsWhileTheOldSaveIsInFlight("join"))).toMatchObject({ kills: 1, batch: 1 });
  });

  test("the newer admission wins once it has saved: the older copy's next save still counts, then its socket is told it was replaced", async () => {
    const { t, userId } = await annaInThePlains();
    const one = copyOf(t, "plains1", "admit");
    const two = copyOf(t, "plains1", "admit");
    await one.enter("phone", userId);
    await one.killOne("phone", userId);
    await two.enter("tablet", userId);
    await two.killOne("tablet", userId);
    two.step(60_000 / STEP_MS);
    await two.room.settled;
    one.step(60_000 / STEP_MS);
    await one.room.settled;
    expect(one.closed).toEqual([{ conn: "phone", reason: "replaced" }]);
    expect(one.room.people).toBe(0);
    expect(one.sent.filter((s) => s.message.t === "saved")).toHaveLength(1);
    expect(two.closed).toEqual([]);
    expect(two.room.people).toBe(1);
    expect(await profile(t)).toMatchObject({ kills: 2, exp: 2 * SNAIL_EXP });
  });

  test("an admission that never plays, like a phone that hung up mid-join, doesn't push out the copy you're playing in", async () => {
    const { t, userId } = await annaInThePlains();
    const one = copyOf(t, "plains1", "admit");
    await one.enter("phone", userId);
    await t.mutation(internal.plains.admitFor, { userId, map: "plains1" });
    await one.killOne("phone", userId);
    one.step(60_000 / STEP_MS);
    await one.room.settled;
    expect(one.closed).toEqual([]);
    expect(one.room.people).toBe(1);
    expect(await profile(t)).toMatchObject({ kills: 1 });
  });

  // ADR 0025: Convex keeps the newest VISITS_KEPT visits. Reloading that many
  // times while a slow save is still in flight pushes its visit out, and the
  // save is refused (Plains QA on #763, note 2). Pinned so a change is a choice.
  test(`a save from a visit pushed out by ${VISITS_KEPT} newer admissions is refused, as ADR 0025 says`, async () => {
    const { t, userId } = await annaInThePlains();
    const first = await t.mutation(internal.plains.admitFor, { userId, map: "plains1" });
    if (!first) throw new Error("Anna has no profile");
    for (let i = 0; i < VISITS_KEPT - 1; i++) await t.mutation(internal.plains.admitFor, { userId, map: "plains1" });
    const kept = { userId, map: "plains1", visit: first.visit, batch: 1, exp: SNAIL_EXP, kills: 1, spoils: {}, died: false, fled: false };
    expect(await t.mutation(internal.plains.saveFor, kept)).not.toBeNull();
    await t.mutation(internal.plains.admitFor, { userId, map: "plains1" });
    expect(await t.mutation(internal.plains.saveFor, { ...kept, batch: 2 })).toBeNull();
    expect(await profile(t)).toMatchObject({ kills: 1 });
  });
});

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import {
  addFighter,
  advance,
  CHECKPOINT_MS,
  maxHp,
  newField,
  newFighter,
  NOTHING_PENDING,
  pendingAfter,
  PLAINS,
  QUESTS,
  saveDue,
  STEP_MS,
  type Field,
  type Pending,
} from "../shared/plains";

const ANNA = "anna@sow.org.au";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

const profileRow = (t: T) => t.run(async (ctx) => await ctx.db.query("plainsProfiles").unique());

const userFor = (t: T, email: string) => t.run(async (ctx) => await ctx.db.insert("users", { email }));

type Sent = { map: string; batch: number; exp: number; kills: number; spoils: Record<string, number>; died: boolean; fled?: boolean };

const saver = (t: T, userId: Id<"users">) => (sent: Sent) => t.mutation(internal.plains.saveFor, { userId, ...sent });

const saveOrThrow = async (save: ReturnType<typeof saver>, sent: Sent) => {
  const saved = await save(sent);
  if (!saved) throw new Error("the save was refused");
  return saved;
};

const inThePlains = async () => {
  const t = newConvex();
  const anna = asUser(t, ANNA);
  await anna.mutation(api.world.join, {});
  const went = await anna.mutation(api.world.travel, { to: "plains1" });
  expect(went).toMatchObject({ ok: true, place: "plains1" });
  later(60_000);
  const userId = await userFor(t, ANNA);
  return { t, anna, userId, save: saver(t, userId) };
};

const claim = (batch: number, extra: Partial<{ exp: number; kills: number; spoils: Record<string, number>; died: boolean }> = {}) => ({
  map: "plains1" as const,
  batch,
  exp: 0,
  kills: 0,
  spoils: {},
  died: false,
  ...extra,
});

describe("the gate pad", () => {
  test("goes to The Plains 1 and back, and older apps can still go to the Beach", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.world.join, {});
    expect(await anna.mutation(api.world.travel, { to: "plains1" })).toMatchObject({ ok: true, place: "plains1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "garden" })).toMatchObject({ ok: true, place: "garden" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "beach" })).toMatchObject({ ok: true, place: "beach" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "plains1" })).rejects.toThrow(/no way to The Plains 1/);
  });

  test("coming back into a map tells the chat which map, not that you joined the World", async () => {
    const { t, anna } = await inThePlains();
    await anna.mutation(api.world.leave, {});
    later(10 * 60_000);
    expect(await anna.mutation(api.world.join, {})).toMatchObject({ place: "plains1" });
    const lines = await t.run(async (ctx) => await ctx.db.query("worldChat").collect());
    expect(lines.filter((row) => row.kind === "join").map((row) => row.text)).toEqual(["joined the World", "came to The Plains 1"]);
  });

  test("people in a map can chat there, and the Garden hears it tagged with the map", async () => {
    const { t, anna } = await inThePlains();
    expect(await anna.mutation(api.world.say, { text: "snails!" })).toMatchObject({ ok: true });
    const lines = await t.run(async (ctx) => await ctx.db.query("worldChat").collect());
    expect(lines.filter((row) => row.text === "snails!").map((row) => row.place)).toEqual(["plains1"]);
  });

  test("an older app resumed in The Plains 1 thinks it's in the Garden, and can still go where the Garden goes", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.world.join, {});
    expect(await anna.mutation(api.world.travel, { to: "plains1" })).toMatchObject({ ok: true, place: "plains1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "beach" })).toMatchObject({ ok: true, place: "beach" });
    later(10_000);
    await anna.mutation(api.world.travel, { to: "garden" });
    later(10_000);
    await anna.mutation(api.world.travel, { to: "plains1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "cafe" })).toMatchObject({ ok: true, place: "cafe" });
  });
});

describe("your progress", () => {
  test("is nothing when signed out and level 1 before your first fight", async () => {
    const t = newConvex();
    expect(await t.query(api.plains.mine, {})).toBeNull();
    expect(await asUser(t, ANNA).query(api.plains.mine, {})).toEqual({ level: 1, exp: 0, batch: 0, spoils: {}, quests: {} });
  });

  test("a batch is saved once, and a resent one changes nothing", async () => {
    const { t, anna, save } = await inThePlains();
    const saved = await save(claim(1, { exp: 60, kills: 30, spoils: { "green-snail-shell": 1 } }));
    expect(saved).toEqual({ level: 2, exp: 10, batch: 1, lost: 0, spoils: { "green-snail-shell": 1 } });
    const row = await profileRow(t);
    expect(row).toMatchObject({ level: 2, exp: 10, kills: 30, deaths: 0, batch: 1 });
    later(1000);
    expect(await save(claim(1, { exp: 60, kills: 30 }))).toMatchObject({ level: 2, exp: 10, batch: 1 });
    expect(await profileRow(t)).toEqual(row);
    expect(await anna.query(api.plains.mine, {})).toEqual({ level: 2, exp: 10, batch: 1, spoils: { "green-snail-shell": 1 }, quests: {} });
  });

  test("a death halves the EXP towards the next level and is counted", async () => {
    const { t, save } = await inThePlains();
    await save(claim(1, { exp: 40, kills: 20 }));
    later(30_000);
    expect(await save(claim(2, { exp: 2, kills: 1, died: true }))).toMatchObject({ level: 1, exp: 21, lost: 21 });
    expect(await profileRow(t)).toMatchObject({ deaths: 1, kills: 21 });
  });

  test("leaving by the exit costs a tenth of the EXP gained since the last save, before it levels you up, but not on top of a death", async () => {
    const { t, save } = await inThePlains();
    await save(claim(1, { exp: 40, kills: 20 }));
    later(30_000);
    expect(await save({ ...claim(2), fled: true })).toMatchObject({ level: 1, exp: 40, lost: 0 });
    later(30_000);
    expect(await save({ ...claim(3, { exp: 30, kills: 15 }), fled: true })).toMatchObject({ level: 2, exp: 17, lost: 3 });
    later(30_000);
    expect(await save({ ...claim(4, { exp: 2, kills: 1, died: true }), fled: true })).toMatchObject({ exp: 10, lost: 9 });
    expect(await profileRow(t)).toMatchObject({ exp: 10, deaths: 1 });
  });

  test("more than the map could give in the time is cut back", async () => {
    const { t, save } = await inThePlains();
    await save(claim(1, { exp: 5000, kills: 5000, spoils: { "green-snail-shell": 5000 } }));
    expect(await profileRow(t)).toMatchObject({
      kills: PLAINS.plains1.maxKillsPerMinute,
      spoils: { "green-snail-shell": PLAINS.plains1.maxKillsPerMinute },
      level: 2,
      exp: 70,
    });
  });

  test("only the room saves: an unknown user saves nothing, and only for a map in the fields", async () => {
    const t = newConvex();
    const userId = await userFor(t, ANNA);
    const save = saver(t, userId);
    await expect(save({ ...claim(1, { exp: 2, kills: 1 }), map: "garden" })).rejects.toThrow(/isn't a map/);
    expect(await save(claim(1, { exp: 2, kills: 1 }))).toMatchObject({ level: 1, exp: 2 });
    expect(await t.mutation(internal.plains.saveFor, { userId: "nobody", ...claim(2, { exp: 2, kills: 1 }) })).toBeNull();
  });

  test("joining a room needs someone who is in that map of the World", async () => {
    const { t, userId } = await inThePlains();
    const joined = await t.query(internal.plains.joinFor, { userId, map: "plains1" });
    expect(joined).toMatchObject({ level: 1, exp: 0, batch: 0, spoils: {} });
    expect(joined?.name.length).toBeGreaterThan(0);
    expect(await t.query(internal.plains.joinFor, { userId, map: "garden" })).toBeNull();
    expect(await t.query(internal.plains.joinFor, { userId: "nobody", map: "plains1" })).toBeNull();
    const stranger = await userFor(t, "stranger@sow.org.au");
    expect(await t.query(internal.plains.joinFor, { userId: stranger, map: "plains1" })).toBeNull();
    await saver(t, userId)(claim(1, { exp: 60, kills: 30 }));
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ level: 2, exp: 10, batch: 1 });
  });
});

describe("quests", () => {
  test("Snail trouble: accept it, beat 12 snails over a few saves, and get 3 coins once", async () => {
    const { t, anna, save } = await inThePlains();
    await expect(t.mutation(api.plains.acceptQuest, { quest: "snail-trouble" })).rejects.toThrow(/sign in/);
    await expect(anna.mutation(api.plains.acceptQuest, { quest: "dragons" })).rejects.toThrow(/no such quest/);
    await save(claim(1, { exp: 6, kills: 3 }));
    expect(await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" })).toMatchObject({ kills: 0 });
    expect((await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" }))?.kills).toBe(0);
    later(60_000);
    await save(claim(2, { exp: 14, kills: 7 }));
    expect((await anna.query(api.plains.mine, {}))?.quests["snail-trouble"]).toMatchObject({ kills: 7 });
    const balanceBefore = (await anna.query(api.coins.mine, {}))?.balance ?? 0;
    later(60_000);
    await save(claim(3, { exp: 20, kills: 10 }));
    const quest = (await anna.query(api.plains.mine, {}))?.quests["snail-trouble"];
    expect(quest).toMatchObject({ kills: QUESTS["snail-trouble"].count, doneAt: Date.now() });
    later(60_000);
    await save(claim(4, { exp: 2, kills: 1 }));
    const ledger = await t.run(async (ctx) => await ctx.db.query("coinLedger").collect());
    expect(ledger.filter((row) => row.kind === "quest").map((row) => [row.delta, row.item])).toEqual([[3, "snail-trouble"]]);
    expect((await anna.query(api.coins.mine, {}))?.balance).toBe(balanceBefore + 3);
  });

  test("accepting before your first fight makes your progress row", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" });
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ level: 1, quests: { "snail-trouble": { kills: 0 } } });
  });

  test("a save whose batch isn't a whole number from 1, or whose numbers aren't finite, is turned away and changes nothing", async () => {
    const { t, save } = await inThePlains();
    await save(claim(1, { exp: 2, kills: 1 }));
    const row = await profileRow(t);
    for (const bad of [
      claim(0, { exp: 2, kills: 1 }),
      claim(2.5, { exp: 2, kills: 1 }),
      claim(Infinity, { exp: 2, kills: 1 }),
      claim(NaN, { exp: 2, kills: 1 }),
      claim(2, { exp: NaN, kills: 1 }),
      claim(2, { exp: 2, kills: Infinity }),
      claim(2, { exp: 2, kills: 1, spoils: { "green-snail-shell": NaN } }),
    ]) {
      await expect(save(bad), JSON.stringify(bad)).rejects.toThrow(/doesn't add up/);
    }
    expect(await profileRow(t)).toEqual(row);
    expect(await save(claim(2, { exp: 2, kills: 1 }))).toMatchObject({ level: 1, exp: 4, batch: 2 });
  });
});

describe("Convex budget in the Plains", () => {
  const nearest = (field: Field) => {
    const me = field.fighters.me;
    let best: { x: number; z: number } | null = null;
    for (const m of field.monsters) if (!best || Math.hypot(m.x - me.x, m.z - me.z) < Math.hypot(best.x - me.x, best.z - me.z)) best = m;
    return best;
  };

  test("an hour of fighting at the fastest a bot manages costs about 1 save a minute, and every EXP reaches Convex", async () => {
    const { t, anna, save } = await inThePlains();
    const writes = { saves: 0, travel: 1 };
    const minutes = 60;
    const start = Date.now();
    const field = newField("plains1", start, 11);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, PLAINS.plains1.start, start));
    let pending: Pending = NOTHING_PENDING;
    let lastSaveAt = start;
    let batch = 0;
    let level = 1;
    let exp = 0;
    let resting = false;
    const tick = STEP_MS;
    for (let at = start + tick; at <= start + minutes * 60_000; at += tick) {
      const me = field.fighters.me;
      if (me.dead) throw new Error(`died at ${(at - start) / 60000} min, level ${me.level}`);
      const target = nearest(field);
      const gap = target ? Math.hypot(target.x - me.x, target.z - me.z) : 0;
      if (me.hp < 24) resting = true;
      if (me.hp >= maxHp(me.level)) resting = false;
      if (resting && target) {
        const off = Math.hypot(me.x - target.x, me.z - target.z) || 1;
        const away = { x: (me.x - target.x) / off - me.x / 6, z: (me.z - target.z) / off - me.z / 6 };
        const length = Math.hypot(away.x, away.z) || 1;
        me.input = gap > 10 ? { stick: null, walkTo: null, attack: false } : { stick: { x: away.x / length, z: away.z / length }, walkTo: null, attack: false };
      }
      const stopAt = target && gap > 1.4 ? { x: target.x + ((me.x - target.x) / gap) * 1.2, z: target.z + ((me.z - target.z) / gap) * 1.2 } : null;
      if (resting) {
        pending = pendingAfter(pending, advance(field, at), "me");
        if (!saveDue(pending, lastSaveAt, at)) continue;
        vi.setSystemTime(at);
        batch += 1;
        const saved = await saveOrThrow(save, { map: "plains1", batch, exp: pending.exp, kills: pending.kills, spoils: pending.spoils, died: pending.died });
        writes.saves += 1;
        level = saved.level;
        exp = saved.exp;
        pending = NOTHING_PENDING;
        lastSaveAt = at;
        continue;
      }
      if (target && !stopAt) me.heading = Math.atan2(target.x - me.x, target.z - me.z);
      me.input = { stick: null, walkTo: stopAt, attack: !stopAt };
      pending = pendingAfter(pending, advance(field, at), "me");
      if (!saveDue(pending, lastSaveAt, at)) continue;
      vi.setSystemTime(at);
      batch += 1;
      const saved = await saveOrThrow(save, { map: "plains1", batch, exp: pending.exp, kills: pending.kills, spoils: pending.spoils, died: pending.died });
      writes.saves += 1;
      level = saved.level;
      exp = saved.exp;
      pending = NOTHING_PENDING;
      lastSaveAt = at;
    }
    vi.setSystemTime(start + minutes * 60_000 + STEP_MS);
    if (pending.kills > 0) {
      batch += 1;
      const saved = await saveOrThrow(save, { map: "plains1", batch, exp: pending.exp, kills: pending.kills, spoils: pending.spoils, died: pending.died });
      writes.saves += 1;
      level = saved.level;
      exp = saved.exp;
      pending = NOTHING_PENDING;
    }
    await anna.mutation(api.world.travel, { to: "garden" });
    writes.travel += 1;
    const me = field.fighters.me;
    expect(pending).toEqual(NOTHING_PENDING);
    expect({ level, exp }).toEqual({ level: me.level, exp: me.exp });
    expect(me.level).toBeGreaterThanOrEqual(3);
    const perMinute = (writes.saves + writes.travel) / minutes;
    expect(perMinute).toBeLessThanOrEqual(1.2);
    expect(writes.saves).toBeGreaterThanOrEqual(minutes / 3);
    expect(await profileRow(t)).toMatchObject({ level: me.level, exp: me.exp, batch });
    expect(CHECKPOINT_MS).toBe(60_000);
  }, 120_000);
});

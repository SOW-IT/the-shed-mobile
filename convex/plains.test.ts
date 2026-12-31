import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { reachLevel } from "../test/plainsLevel";
import { START_COINS } from "../shared/coins";
import { currentStaffYear } from "./model";
import {
  addFighter,
  advance,
  askDrink,
  CHECKPOINT_MS,
  expToNext,
  newField,
  newFighter,
  maxHp,
  NOTHING_PENDING,
  pendingAfter,
  PLAINS,
  questCount,
  questExp,
  QUESTS,
  saveDue,
  MONSTERS,
  settledProgress,
  STEP_MS,
  type Field,
  type Pending,
  type Claim,
  type PlainsMap,
  type QuestId,
} from "../shared/plains";
import { GEAR, type GearCatalogue } from "../shared/plainsGear";
import { FOUNTAIN_EVERY_MS, healPerTick } from "../shared/plainsFountain";
import { CLASS_MIN_APP_VERSION, JOB_RESET_COINS, jobPoints } from "../shared/plainsJobs";
import { equippedAfterJobReset } from "./plains";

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

type Sent = { map: string; visit?: number; batch: number; exp: number; kills: number; killsBy?: Record<string, number>; killedAt?: Record<string, number[]>; unseen?: string[]; spoils: Record<string, number>; gear?: Record<string, number>; potions?: Record<string, number>; hp?: number; died: boolean; fled?: boolean; combat?: { readyAt?: Record<string, number>; ult?: number } };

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
  ...((extra.kills ?? 0) > 0 ? { killsBy: { "green-snail": extra.kills ?? 0 } } : {}),
});

describe("the gate pad", () => {
  test("goes to The Plains 1 and back, older apps can still go to the Beach, and the World map reaches The Plains 1 from there", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.world.join, {});
    expect(await anna.mutation(api.world.travel, { to: "plains1" })).toMatchObject({ ok: true, place: "plains1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "garden" })).toMatchObject({ ok: true, place: "garden" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "beach" })).toMatchObject({ ok: true, place: "beach" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "plains1" })).toMatchObject({ ok: true, place: "plains1" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "cafe", teleport: true })).rejects.toThrow(/no way to The Café/);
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
    expect(await asUser(t, ANNA).query(api.plains.mine, {})).toEqual({ level: 1, exp: 0, batch: 0, spoils: {}, quests: {}, gear: {}, equipped: { sword: "starter-sword", helmet: null, body: null }, potions: {}, skills: [] });
  });

  test("a batch is saved once, and a resent one changes nothing", async () => {
    const { t, anna, save } = await inThePlains();
    const saved = await save(claim(1, { exp: 84, kills: 55, spoils: { "green-snail-shell": 1 } }));
    expect(saved).toEqual({ level: 2, exp: 10, batch: 1, lost: 0, spoils: { "green-snail-shell": 1 }, gear: {} });
    const row = await profileRow(t);
    expect(row).toMatchObject({ level: 2, exp: 10, kills: 55, deaths: 0, batch: 1 });
    later(1000);
    expect(await save(claim(1, { exp: 110, kills: 55 }))).toMatchObject({ level: 2, exp: 10, batch: 1 });
    expect(await profileRow(t)).toEqual(row);
    expect(await anna.query(api.plains.mine, {})).toEqual({ level: 2, exp: 10, batch: 1, spoils: { "green-snail-shell": 1 }, quests: {}, gear: {}, equipped: { sword: "starter-sword", helmet: null, body: null }, potions: {}, skills: [] });
  });

  test("a death halves the EXP towards the next level and is counted", async () => {
    const { t, save } = await inThePlains();
    await save(claim(1, { exp: 40, kills: 20 }));
    later(30_000);
    expect(await save(claim(2, { exp: 2, kills: 1, died: true }))).toMatchObject({ level: 1, exp: 21, lost: 21 });
    expect(await profileRow(t)).toMatchObject({ deaths: 1, kills: 21 });
  });

  test("leaving by the exit keeps every EXP (Daniel, 4 Dec), and a death still costs its share", async () => {
    const { t, save } = await inThePlains();
    await save(claim(1, { exp: 70, kills: 35 }));
    later(30_000);
    expect(await save({ ...claim(2), fled: true })).toMatchObject({ level: 1, exp: 70, lost: 0 });
    later(30_000);
    expect(await save({ ...claim(3, { exp: 24, kills: 15 }), fled: true })).toMatchObject({ level: 2, exp: 20, lost: 0 });
    later(30_000);
    expect(await save({ ...claim(4, { exp: 2, kills: 1, died: true }), fled: true })).toMatchObject({ exp: 11, lost: 11 });
    expect(await profileRow(t)).toMatchObject({ exp: 11, deaths: 1 });
  });

  test("more than the map could give in the time is cut back", async () => {
    const { t, save } = await inThePlains();
    await save(claim(1, { exp: 5000, kills: 5000, spoils: { "green-snail-shell": 5000 } }));
    expect(await profileRow(t)).toMatchObject({
      kills: PLAINS.plains1.maxKillsPerMinute,
      spoils: { "green-snail-shell": PLAINS.plains1.maxKillsPerMinute },
      // No more than 60 of the map's best kill, its mini boss.
      ...settledProgress({ level: 1, exp: 60 * MONSTERS["big-green-snail"].exp }),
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
    await saver(t, userId)(claim(1, { exp: 84, kills: 55 }));
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ level: 2, exp: 10, batch: 1 });
  });

  test("the cooldowns a leaving save carries are kept on the profile and come back with the next join until they run out", async () => {
    const { t, userId, save } = await inThePlains();
    const now = Date.now();
    await save({ ...claim(1, { exp: 0, kills: 0 }), combat: { readyAt: { dash: now + 4000, heavy: now - 1, bogus: now + 4000 } } });
    expect((await profileRow(t))?.combat).toEqual({ readyAt: { dash: now + 4000 } });
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ combat: { readyAt: { dash: now + 4000 } } });
    await save(claim(2, { exp: 2, kills: 1 }));
    expect((await profileRow(t))?.combat).toEqual({ readyAt: { dash: now + 4000 } });
    later(5000);
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).not.toHaveProperty("combat");
    expect(await t.mutation(internal.plains.admitFor, { userId, map: "plains1" })).not.toHaveProperty("combat");
  });

  test("the Ultimate meter a leaving save carries is kept beside the cooldowns and comes back with the next join", async () => {
    const { t, userId, save } = await inThePlains();
    const now = Date.now();
    await save({ ...claim(1, { exp: 0, kills: 0 }), combat: { readyAt: { dash: now + 4000 }, ult: 0.6 } });
    await save({ ...claim(2, { exp: 0, kills: 0 }), combat: { ult: 0 } });
    expect((await profileRow(t))?.combat).toEqual({ readyAt: { dash: now + 4000 }, ult: 0 });
    await save({ ...claim(3, { exp: 0, kills: 0 }), combat: { ult: 0.25 } });
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ combat: { ult: 0.25 } });
  });

  test("dying empties the saved Ultimate meter, unless the same save carries the meter filled again since", async () => {
    const { t, save } = await inThePlains();
    const now = Date.now();
    await save({ ...claim(1, { exp: 0, kills: 0 }), combat: { readyAt: { dash: now + 4000 }, ult: 0.6 } });
    await save(claim(2, { died: true }));
    expect((await profileRow(t))?.combat).toEqual({ readyAt: { dash: now + 4000 }, ult: 0 });
    await save({ ...claim(3, { exp: 0, kills: 0 }), combat: { ult: 0.6 } });
    await save({ ...claim(4, { died: true }), combat: { ult: 0.1 } });
    expect((await profileRow(t))?.combat?.ult).toBe(0.1);
  });

  test("a leaving save from another room copy keeps a later cooldown already saved for another skill or the same one", async () => {
    const { t, save } = await inThePlains();
    const now = Date.now();
    await save({ ...claim(1, { exp: 0, kills: 0 }), combat: { readyAt: { dash: now + 9000, heavy: now + 3000 } } });
    await save({ ...claim(2, { exp: 0, kills: 0 }), combat: { readyAt: { dash: now + 4000, heavy: now + 6000 } } });
    expect((await profileRow(t))?.combat).toEqual({ readyAt: { dash: now + 9000, heavy: now + 6000 } });
  });

  test("joining a room names the World member, so phones can put that member's chat and reactions over the fighter", async () => {
    const { t, userId } = await inThePlains();
    const member = await t.run(async (ctx) => (await ctx.db.query("worldMembers").withIndex("by_email", (q) => q.eq("email", ANNA)).unique())?._id);
    expect(member).toBeDefined();
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ member });
    expect(await t.mutation(internal.plains.admitFor, { userId, map: "plains1" })).toMatchObject({ member });
  });

  test("each admission to a room is a new visit with its own batches, and a save names its visit", async () => {
    const { t, userId, save } = await inThePlains();
    expect(await t.mutation(internal.plains.admitFor, { userId, map: "garden" })).toBeNull();
    const first = await t.mutation(internal.plains.admitFor, { userId, map: "plains1" });
    expect(first).toMatchObject({ level: 1, batch: 0, visit: 1, visits: [{ visit: 1, batch: 0 }] });
    expect(await save({ ...claim(1, { exp: 2, kills: 1 }), visit: 1, hp: 17 })).toEqual({ level: 1, exp: 2, batch: 1, lost: 0, spoils: {}, gear: {} });
    expect(await save({ ...claim(1, { exp: 2, kills: 1 }), visit: 1 })).toEqual({ level: 1, exp: 2, batch: 1, lost: 0, spoils: {}, gear: {} });
    expect(await save({ ...claim(1, { exp: 2, kills: 1 }), visit: 9 })).toBeNull();
    expect(await t.mutation(internal.plains.admitFor, { userId, map: "plains1" })).toMatchObject({ visit: 2, exp: 2, visits: [{ visit: 1, batch: 1 }, { visit: 2, batch: 0 }] });
    expect(await save({ ...claim(2, { exp: 2, kills: 1 }), visit: 1, hp: 15 })).toEqual({ level: 1, exp: 4, batch: 2, lost: 0, spoils: {}, gear: {} });
    expect(await profileRow(t)).toMatchObject({ hp: 15 });
    expect(await save({ ...claim(1, { exp: 2, kills: 1 }), visit: 2 })).toEqual({ level: 1, exp: 6, batch: 1, lost: 0, spoils: {}, gear: {} });
    expect(await save({ ...claim(3, { exp: 2, kills: 1 }), visit: 1, hp: 5 })).toEqual({ level: 1, exp: 8, batch: 3, lost: 0, spoils: {}, gear: {}, replaced: true });
    expect(await save({ ...claim(3, { exp: 2, kills: 1 }), visit: 1 })).toMatchObject({ exp: 8, batch: 3, replaced: true });
    expect(await profileRow(t)).toMatchObject({ kills: 4, batch: 0, hp: 15 });
    expect(await save(claim(1, { exp: 2, kills: 1 }))).toMatchObject({ exp: 10, batch: 1 });
  });

  test("EXP saved under the old curve past your level's new bar carries over: shown, joined and saved", async () => {
    const { t, anna, userId, save } = await inThePlains();
    await save(claim(1, { exp: 2, kills: 1 }));
    // The levelling review made the Lv. 8 bar smaller (1,027 to 966): 1,000 saved under the old one is Lv. 9 with 34.
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 8, exp: 1000, hp: 40, restSince: Date.now() });
    });
    const shownCarried = await anna.query(api.plains.mine, {});
    expect(shownCarried).toMatchObject({ level: 9, exp: 228 });
    expect(shownCarried).not.toHaveProperty("hp");
    expect(shownCarried).not.toHaveProperty("restSince");
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ level: 9, exp: 228, hp: 130 });
    expect(await save(claim(1, { exp: 2, kills: 1 }))).toMatchObject({ level: 9, exp: 228, batch: 1 });
    later(60_000);
    expect(await save(claim(2, { exp: 2, kills: 1 }))).toMatchObject({ level: 9, exp: 230 });
    expect(await profileRow(t)).toMatchObject({ level: 9, exp: 230 });
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 10, exp: 0, hp: 40, restSince: undefined });
    });
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ level: 10, exp: 0, hp: 40 });
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ level: 10, exp: 0, hp: 40 });
  });

  test("a row saved under the 8 Dec bars, past the 9 Dec bar for its level, goes up a level with the rest on the next read and save", async () => {
    const { t, anna, userId, save } = await inThePlains();
    await save(claim(1, { exp: 2, kills: 1 }));
    const patch = (level: number, exp: number) =>
      t.run(async (ctx) => {
        const row = await ctx.db.query("plainsProfiles").unique();
        if (row) await ctx.db.patch("plainsProfiles", row._id, { level, exp, hp: 40, restSince: undefined });
      });
    await patch(30, 20546);
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ level: 31, exp: 4109 });
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ level: 31, exp: 4109, hp: 350 });
    later(60_000);
    expect(await save(claim(2, { exp: 4, kills: 1 }))).toMatchObject({ level: 31, exp: 4113 });
    expect(await profileRow(t)).toMatchObject({ level: 31, exp: 4113 });
    await patch(30, 16398);
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ level: 30, exp: 16398, hp: 40 });
    await patch(49, 176962);
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ level: 51, exp: 326 });
  });

  test("someone who was at the old Lv. 50 cap keeps their level and starts filling the bar; at Lv. 75 EXP is dropped (Daniel, 13 Dec: the cap goes up to 65; 15 Dec: to 75)", async () => {
    const { t, anna, save } = await inThePlains();
    await reachLevel(t, ANNA, 50);
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ level: 50, exp: 0 });
    expect(await save(claim(1, { exp: 4, kills: 1 }))).toMatchObject({ level: 50, exp: 4 });
    await reachLevel(t, ANNA, 75);
    later(60_000);
    expect(await save(claim(2, { exp: 4, kills: 1 }))).toMatchObject({ level: 75, exp: 0 });
    expect(await profileRow(t)).toMatchObject({ level: 75, exp: 0 });
  });

  test("someone who was at the old Lv. 65 cap keeps their level and starts filling the bar (Daniel, 15 Dec: The Metro, with the cap at 75)", async () => {
    const { t, save } = await inThePlains();
    await reachLevel(t, ANNA, 65);
    expect(await save(claim(1, { exp: 4, kills: 1 }))).toMatchObject({ level: 65, exp: 4 });
    expect(await profileRow(t)).toMatchObject({ level: 65, exp: 4 });
  });

  test("joining reads the gear you wear, as long as you own it and are at its level", async () => {
    const { t, userId } = await inThePlains();
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ equipped: { sword: "starter-sword", helmet: null, body: null } });
    await saver(t, userId)(claim(1, { exp: 2, kills: 1 }));
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (!row) throw new Error("no profile");
      await ctx.db.patch("plainsProfiles", row._id, { level: 3, gear: { "bronze-sword": 1, "iron-mail": 1 }, equipped: { sword: "bronze-sword", body: "iron-mail", helmet: "leather-cap" } });
    });
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ gear: { "bronze-sword": 1, "iron-mail": 1 }, equipped: { sword: "bronze-sword", helmet: null, body: null } });
  });

  test("a sword dropped in the field is kept, no more than the batch's kills", async () => {
    const { t, anna, save } = await inThePlains();
    expect(await save({ ...claim(1, { exp: 4, kills: 2 }), gear: { "bronze-sword": 5 } })).toMatchObject({ gear: { "bronze-sword": 2 } });
    expect((await profileRow(t))?.gear).toEqual({ "bronze-sword": 2 });
    expect((await anna.query(api.plains.mine, {}))?.gear).toEqual({ "bronze-sword": 2 });
  });
});

describe("skills", () => {
  test("a Lv. 1 player learns one skill with their one point, and that makes the progress row", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await expect(anna.mutation(api.plains.learnSkill, { skill: "fly" })).rejects.toThrow("There's no such skill.");
    expect(await anna.mutation(api.plains.learnSkill, { skill: "dash" })).toEqual([{ id: "dash", level: 1 }]);
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ level: 1, skills: [{ id: "dash", level: 1 }] });
    await expect(anna.mutation(api.plains.learnSkill, { skill: "heavy" })).rejects.toThrow("You have no skill points left");
    await expect(t.mutation(api.plains.learnSkill, { skill: "heavy" })).rejects.toThrow();
  });

  test("one point a level: raise in the order learned, up to Lv. 3 each, and the room hears them", async () => {
    const { t, anna, userId, save } = await inThePlains();
    await save(claim(1, { exp: 2, kills: 1 }));
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 10 });
    });
    for (const skill of ["pierce", "heavy", "pierce", "pierce"]) await anna.mutation(api.plains.learnSkill, { skill });
    await expect(anna.mutation(api.plains.learnSkill, { skill: "pierce" })).rejects.toThrow("Pierce is already at its top level.");
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ skills: [{ id: "pierce", level: 3 }, { id: "heavy", level: 1 }] });
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ skills: [{ id: "pierce", level: 3 }, { id: "heavy", level: 1 }] });
    later(60_000);
    await save(claim(2, { exp: 2, kills: 1 }));
    expect((await profileRow(t))?.skills).toEqual([{ id: "pierce", level: 3 }, { id: "heavy", level: 1 }]);
  });
});

describe("class skills", () => {
  test("learnJobSkill refuses without a class, refuses another class's skill and spends class points in the order learned", async () => {
    const { t, anna, save, userId } = await inThePlains();
    await save(claim(1, { exp: 2, kills: 1 }));
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "meteor" })).rejects.toThrow("There's no such class skill.");
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "blink" })).rejects.toThrow("Choose a class first.");
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 10 });
    });
    await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "mage" });
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "cleave" })).rejects.toThrow("Cleave is a Warrior skill.");
    // It returns the class skills as older apps read them, in the old ranks (rank r as 2r).
    expect(await anna.mutation(api.plains.learnJobSkill, { skill: "blink" })).toEqual([{ id: "blink", level: 2 }]);
    await anna.mutation(api.plains.learnJobSkill, { skill: "twinclaw" });
    await anna.mutation(api.plains.learnJobSkill, { skill: "blink" });
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "groupheal" })).rejects.toThrow("You have no class points left");
    const learned = { jobSkills: [{ id: "blink", level: 4 }, { id: "twinclaw", level: 2 }], classRanks: [{ id: "blink", level: 2 }, { id: "twinclaw", level: 1 }] };
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ job: "mage", ...learned });
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject(learned);
    expect((await profileRow(t))?.classRanks).toEqual(learned.classRanks);
    await expect(t.mutation(api.plains.learnJobSkill, { skill: "blink" })).rejects.toThrow();
  });

  test("an upgrade is refused until its skill is at rank 5, then one of the pair is chosen for a class point and the other is closed for good", async () => {
    const { t, anna, save, userId } = await inThePlains();
    await save(claim(1, { exp: 2, kills: 1 }));
    const patch = async (fields: Partial<Doc<"plainsProfiles">>) =>
      t.run(async (ctx) => {
        const row = await ctx.db.query("plainsProfiles").unique();
        if (row) await ctx.db.patch("plainsProfiles", row._id, fields);
      });
    await patch({ level: 15, job: "mage", jobSkills: [], classRanks: [{ id: "twinclaw", level: 4 }] });
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "tripleclaw" })).rejects.toThrow("Triple Claw unlocks when Twin Claw reaches rank 5.");
    await anna.mutation(api.plains.learnJobSkill, { skill: "twinclaw" });
    // Choosing returns the class skills (in the old ranks), which don't change; the upgrade is saved beside them.
    expect(await anna.mutation(api.plains.learnJobSkill, { skill: "tripleclaw" })).toEqual([{ id: "twinclaw", level: 10 }]);
    expect(await profileRow(t)).toMatchObject({ classRanks: [{ id: "twinclaw", level: 5 }, { id: "tripleclaw", level: 1 }], jobSkills: [{ id: "twinclaw", level: 10 }], jobUpgrades: [{ id: "tripleclaw", level: 2 }] });
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "fireball" })).rejects.toThrow("You chose the other path from Twin Claw. Fireball stays locked.");
    await anna.mutation(api.plains.learnJobSkill, { skill: "tripleclaw" });
    // Lv. 15 has 8 class points: 5 in Twin Claw, 2 in Triple Claw, 1 left.
    await anna.mutation(api.plains.learnJobSkill, { skill: "blink" });
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "tripleclaw" })).rejects.toThrow("You have no class points left");
    const learned = { jobSkills: [{ id: "twinclaw", level: 10 }, { id: "blink", level: 2 }], jobUpgrades: [{ id: "tripleclaw", level: 4 }], classRanks: [{ id: "twinclaw", level: 5 }, { id: "blink", level: 1 }, { id: "tripleclaw", level: 2 }] };
    expect(await anna.query(api.plains.mine, {})).toMatchObject(learned);
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject(learned);
    expect(await anna.query(api.plains.fighterCard, { fighter: userId })).toMatchObject(learned);
  });

  test("an upgrade stops at rank 5, and a class with none has no upgrades field", async () => {
    const { t, anna, save } = await inThePlains();
    await save(claim(1, { exp: 2, kills: 1 }));
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 30, job: "mage", jobSkills: [{ id: "twinclaw", level: 10 }], classRanks: [{ id: "twinclaw", level: 5 }] });
    });
    const before = await anna.query(api.plains.mine, {});
    expect(before && "jobUpgrades" in before).toBe(false);
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { jobUpgrades: [{ id: "fireball", level: 10 }], classRanks: [{ id: "twinclaw", level: 5 }, { id: "fireball", level: 5 }] });
    });
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "fireball" })).rejects.toThrow("Fireball is already at its top rank.");
    expect((await profileRow(t))?.classRanks).toEqual([{ id: "twinclaw", level: 5 }, { id: "fireball", level: 5 }]);
  });

  test("a saved upgrade whose skill isn't at its top rank, or of another class, is not read back", async () => {
    const { t, anna, save } = await inThePlains();
    await save(claim(1, { exp: 2, kills: 1 }));
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 20, job: "mage", jobSkills: [{ id: "twinclaw", level: 4 }], jobUpgrades: [{ id: "fireball", level: 3 }] });
    });
    // A list saved before ranks went to 5 is read in the old ranks: Twin Claw at 4 is short of 10, and rank 4 now.
    const mine = await anna.query(api.plains.mine, {});
    expect(mine).toMatchObject({ jobSkills: [{ id: "twinclaw", level: 8 }], classRanks: [{ id: "twinclaw", level: 4 }] });
    expect(mine && "jobUpgrades" in mine).toBe(false);
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { classRanks: [{ id: "twinclaw", level: 4 }, { id: "fireball", level: 3 }] });
    });
    const after = await anna.query(api.plains.mine, {});
    expect(after?.classRanks).toEqual([{ id: "twinclaw", level: 4 }]);
    expect(after && "jobUpgrades" in after).toBe(false);
  });

  test("a class skill stops at rank 5", async () => {
    const { t, anna, save } = await inThePlains();
    await save(claim(1, { exp: 2, kills: 1 }));
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 15, job: "rogue", jobSkills: [{ id: "dodge", level: 6 }], classRanks: [{ id: "dodge", level: 3 }] });
    });
    expect(await anna.mutation(api.plains.learnJobSkill, { skill: "dodge" })).toEqual([{ id: "dodge", level: 8 }]);
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { jobSkills: [{ id: "dodge", level: 10 }], classRanks: [{ id: "dodge", level: 5 }] });
    });
    await expect(anna.mutation(api.plains.learnJobSkill, { skill: "dodge" })).rejects.toThrow("Dodge is already at its top rank.");
    expect((await profileRow(t))?.classRanks).toEqual([{ id: "dodge", level: 5 }]);
  });
});

describe("the HUD editor's saveHud", () => {
  const spot = { right: 96, bottom: 32 };
  const spots = { skills: [spot, spot, spot, spot], potion: spot };

  test("keeps only skills you've learned, at most four slots, and finite, clamped positions", async () => {
    const { t, anna, userId } = await inThePlains();
    await expect(t.mutation(api.plains.saveHud, { slots: [] })).rejects.toThrow();
    expect(await anna.mutation(api.plains.saveHud, { slots: ["dash"] })).toEqual({ slots: [null, null, null, null] });
    await anna.mutation(api.plains.learnSkill, { skill: "dash" });
    await expect(anna.mutation(api.plains.saveHud, { slots: [null, null, null, null, "dash"] })).rejects.toThrow("A HUD has at most 4 skill slots.");
    await expect(anna.mutation(api.plains.saveHud, { slots: [], spots: { ...spots, potion: { right: Number.NaN, bottom: 0 } } })).rejects.toThrow("That HUD couldn't be saved. Open Edit HUD and try again.");
    await expect(anna.mutation(api.plains.saveHud, { slots: [], spots: { skills: [spot], potion: spot } })).rejects.toThrow("That HUD couldn't be saved. Open Edit HUD and try again.");
    const saved = await anna.mutation(api.plains.saveHud, { slots: ["heavy", null, "dash", "fly"], spots: { ...spots, potion: { right: -40, bottom: 1e9 } } });
    expect(saved).toEqual({ slots: [null, null, "dash", null], spots: { ...spots, potion: { right: 0, bottom: 4096 } } });
    expect((await profileRow(t))?.hud).toEqual(saved);
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ hud: saved });
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ hud: saved });
  });

  test("saves where the attack button was moved to", async () => {
    const { t, anna } = await inThePlains();
    const saved = await anna.mutation(api.plains.saveHud, { slots: [], spots: { ...spots, attack: { right: 48, bottom: 64 } } });
    expect(saved).toEqual({ slots: [null, null, null, null], spots: { ...spots, attack: { right: 48, bottom: 64 } } });
    expect((await profileRow(t))?.hud).toEqual(saved);
  });

  test("a player who never saved one gets no hud, and a skill learned after saving fills the first empty slot", async () => {
    const { t, anna, userId } = await inThePlains();
    await anna.mutation(api.plains.learnSkill, { skill: "dash" });
    expect(await anna.query(api.plains.mine, {})).not.toHaveProperty("hud");
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).not.toHaveProperty("hud");
    await anna.mutation(api.plains.saveHud, { slots: [null, "dash"] });
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 5 });
    });
    await anna.mutation(api.plains.learnSkill, { skill: "dash" });
    expect((await profileRow(t))?.hud?.slots).toEqual([null, "dash", null, null]);
    await anna.mutation(api.plains.learnSkill, { skill: "pierce" });
    expect((await profileRow(t))?.hud?.slots).toEqual(["pierce", "dash", null, null]);
  });
});

describe("potions drunk in a map", () => {
  test("a save takes them from what you hold and never below none, and the room hears what you hold", async () => {
    const { t, save, userId } = await inThePlains();
    await t.run(async (ctx) => {
      await ctx.db.insert("plainsProfiles", { email: ANNA, level: 1, exp: 0, kills: 0, deaths: 0, spoils: {}, batch: 0, credit: 30, creditAt: Date.now(), savedAt: 0, potions: { "red-potion": 5 } });
    });
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ potions: { "red-potion": 5 } });
    await save({ ...claim(1), potions: { "red-potion": 2 } });
    expect((await profileRow(t))?.potions).toEqual({ "red-potion": 3 });
    await save({ ...claim(2), potions: { "red-potion": 7, "gold-potion": 1 } });
    expect((await profileRow(t))?.potions).toEqual({});
    await save(claim(3, { exp: 2, kills: 1 }));
    expect((await profileRow(t))?.potions).toEqual({});
  });

  test("each kind comes off its own count", async () => {
    const { t, save } = await inThePlains();
    await t.run(async (ctx) => {
      await ctx.db.insert("plainsProfiles", { email: ANNA, level: 1, exp: 0, kills: 0, deaths: 0, spoils: {}, batch: 0, credit: 30, creditAt: Date.now(), savedAt: 0, potions: { "red-potion": 10, "greater-potion": 4, "mega-potion": 2 } });
    });
    await save({ ...claim(1), potions: { "greater-potion": 2, "mega-potion": 1 } });
    expect((await profileRow(t))?.potions).toEqual({ "red-potion": 10, "greater-potion": 2, "mega-potion": 1 });
  });
});

describe("the potion slot", () => {
  test("saves the HP potion the player chose, and mine shows it", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    expect((await anna.query(api.plains.mine, {}))?.potionSlot).toBeUndefined();
    expect(await anna.mutation(api.plains.choosePotion, { potion: "mega-potion" })).toBe("mega-potion");
    expect((await anna.query(api.plains.mine, {}))?.potionSlot).toBe("mega-potion");
    expect(await anna.mutation(api.plains.choosePotion, { potion: "greater-potion" })).toBe("greater-potion");
    expect((await profileRow(t))?.potionSlot).toBe("greater-potion");
  });

  test("refuses a blue potion or one it doesn't know, and needs a signed-in player", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await expect(anna.mutation(api.plains.choosePotion, { potion: "blue-potion" })).rejects.toThrow(/can't go in the potion slot/);
    await expect(anna.mutation(api.plains.choosePotion, { potion: "gold-potion" })).rejects.toThrow(/can't go in the potion slot/);
    await expect(t.mutation(api.plains.choosePotion, { potion: "red-potion" })).rejects.toThrow();
    expect(await profileRow(t)).toBeNull();
  });
});

describe("HP between maps and the fountain", () => {
  test("the HP you leave a map with comes back with you; dying or a full bar forgets it", async () => {
    const { t, save, userId } = await inThePlains();
    await save({ ...claim(1), hp: 20 });
    expect((await profileRow(t))?.hp).toBe(20);
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ hp: 20 });
    await save({ ...claim(2), hp: 80 });
    expect((await profileRow(t))?.hp).toBeUndefined();
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ hp: 50 });
    await save({ ...claim(3), hp: 12 });
    await save({ ...claim(4), hp: 0.4 });
    expect((await profileRow(t))?.hp).toBe(1);
    await save(claim(5, { died: true }));
    expect((await profileRow(t))?.hp).toBeUndefined();
    await save({ ...claim(6), hp: 9 });
    await save(claim(7, { exp: 2, kills: 1 }));
    expect((await profileRow(t))?.hp).toBe(9);
  });

  test("resting by the fountain heals 8 HP (12% of your most, at least 8) every 10 s up to your most, settled when you walk off or go into a map", async () => {
    const { t, anna, save, userId } = await inThePlains();
    await save({ ...claim(1), hp: 20 });
    await anna.mutation(api.world.travel, { to: "garden" });
    later(1000);
    await anna.mutation(api.world.move, { toX: 0, toZ: -0.9 });
    const restSince = (await profileRow(t))?.restSince ?? Number.NaN;
    expect(restSince).toBeGreaterThan(Date.now());
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ hp: 20, restSince });
    vi.setSystemTime(restSince + 25_000);
    await anna.mutation(api.world.move, { toX: 1, toZ: -1.5 });
    expect(await profileRow(t)).toMatchObject({ hp: 20, restSince });
    await anna.mutation(api.world.move, { toX: 0, toZ: 5 });
    expect(await profileRow(t)).toMatchObject({ hp: 36 });
    expect((await profileRow(t))?.restSince).toBeUndefined();
    later(60_000);
    expect((await profileRow(t))?.hp).toBe(36);
    await anna.mutation(api.world.move, { toX: 0, toZ: -0.9 });
    const back = (await profileRow(t))?.restSince ?? Number.NaN;
    vi.setSystemTime(back + 15_000);
    await anna.mutation(api.world.travel, { to: "plains1" });
    expect(await profileRow(t)).toMatchObject({ hp: 44 });
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ hp: 44 });
    later(60_000);
    await anna.mutation(api.world.travel, { to: "garden" });
    later(1000);
    await anna.mutation(api.world.move, { toX: 0, toZ: -0.9 });
    later(10 * 60_000);
    await anna.mutation(api.world.leave, {});
    expect((await profileRow(t))?.hp).toBeUndefined();
    expect((await profileRow(t))?.restSince).toBeUndefined();
  });

  test("a save that lands after you reached the fountain keeps the rest, or starts one", async () => {
    const { t, anna, save } = await inThePlains();
    await save({ ...claim(1), hp: 20 });
    await anna.mutation(api.world.travel, { to: "garden" });
    later(1000);
    await anna.mutation(api.world.move, { toX: 0, toZ: -0.9 });
    const restSince = (await profileRow(t))?.restSince;
    expect(restSince).toBeDefined();
    await save({ ...claim(2), hp: 15 });
    expect(await profileRow(t)).toMatchObject({ hp: 15, restSince });
    await save({ ...claim(3), hp: 50 });
    expect((await profileRow(t))?.restSince).toBeUndefined();
    const before = Date.now();
    await save({ ...claim(4), hp: 12 });
    expect((await profileRow(t))?.hp).toBe(12);
    expect((await profileRow(t))?.restSince).toBeGreaterThanOrEqual(before);
    await anna.mutation(api.world.move, { toX: 0, toZ: 5 });
    later(60_000);
    await save({ ...claim(5), hp: 50 });
    later(1000);
    await anna.mutation(api.world.move, { toX: 0, toZ: -0.9 });
    expect((await profileRow(t))?.restSince).toBeUndefined();
    const walkStarted = Date.now();
    await save({ ...claim(6), hp: 10 });
    expect((await profileRow(t))?.restSince).toBeGreaterThan(walkStarted);
  });

  test("a walk that ends by the fountain but goes out of reach on the way settles the rest and starts it again on arrival", async () => {
    const { t, anna, save } = await inThePlains();
    await save({ ...claim(1), hp: 20 });
    await anna.mutation(api.world.travel, { to: "garden" });
    later(1000);
    await anna.mutation(api.world.move, { toX: 0, toZ: -0.9 });
    const restSince = (await profileRow(t))?.restSince ?? Number.NaN;
    vi.setSystemTime(restSince + 25_000);
    const now = Date.now();
    await anna.mutation(api.world.move, { toX: 1, toZ: -1.5, path: [{ x: 0, z: 3 }] });
    const row = await profileRow(t);
    expect(row?.hp).toBe(36);
    expect(row?.restSince).toBeGreaterThan(now);
  });

  test("changing your mind on the way to the fountain moves the rest to the new arrival", async () => {
    const { t, anna, save } = await inThePlains();
    await save({ ...claim(1), hp: 20 });
    await anna.mutation(api.world.travel, { to: "garden" });
    later(1000);
    await anna.mutation(api.world.move, { toX: 0, toZ: -0.9 });
    const first = (await profileRow(t))?.restSince ?? Number.NaN;
    later(500);
    await anna.mutation(api.world.move, { toX: 0, toZ: -3.5 });
    const second = (await profileRow(t))?.restSince ?? Number.NaN;
    expect(second).not.toBe(first);
    expect(second).toBeGreaterThan(Date.now());
    expect((await profileRow(t))?.hp).toBe(20);
  });

  test("coming back to the fountain after leaving starts the rest again", async () => {
    const { t, anna, save } = await inThePlains();
    await save({ ...claim(1), hp: 20 });
    await anna.mutation(api.world.travel, { to: "garden" });
    later(1000);
    await anna.mutation(api.world.move, { toX: 0, toZ: -0.9 });
    const restSince = (await profileRow(t))?.restSince ?? Number.NaN;
    vi.setSystemTime(restSince + 5_000);
    await anna.mutation(api.world.leave, {});
    expect(await profileRow(t)).toMatchObject({ hp: 20 });
    expect((await profileRow(t))?.restSince).toBeUndefined();
    later(5_000);
    const backAt = Date.now();
    expect(await anna.mutation(api.world.join, {})).toMatchObject({ place: "garden" });
    expect((await profileRow(t))?.restSince).toBe(backAt);
    vi.setSystemTime(backAt + 10_000);
    await anna.mutation(api.world.travel, { to: "plains1" });
    expect(await profileRow(t)).toMatchObject({ hp: 28 });
  });

  test("a poke that moves you out of the Garden settles the rest", async () => {
    const { t, anna, save } = await inThePlains();
    await save({ ...claim(1), hp: 20 });
    await anna.mutation(api.world.travel, { to: "garden" });
    later(1000);
    await anna.mutation(api.world.move, { toX: 0, toZ: -0.9 });
    const restSince = (await profileRow(t))?.restSince ?? Number.NaN;
    vi.setSystemTime(restSince + 20_000);
    await t.run(async (ctx) => {
      await ctx.db.insert("worldPokes", { from: "ben@sow.org.au", to: ANNA, place: "cafe", x: 0, z: 0, at: Date.now() });
    });
    const poke = await t.run(async (ctx) => (await ctx.db.query("worldPokes").first())?._id);
    expect(await anna.mutation(api.world.join, { poke })).toMatchObject({ place: "cafe" });
    expect(await profileRow(t)).toMatchObject({ hp: 36 });
    expect((await profileRow(t))?.restSince).toBeUndefined();
  });

  test("a full bar, or no Plains profile yet, never starts a rest", async () => {
    const { t, anna, save } = await inThePlains();
    await anna.mutation(api.world.travel, { to: "garden" });
    later(1000);
    await anna.mutation(api.world.move, { toX: 0, toZ: -0.9 });
    expect(await profileRow(t)).toBeNull();
    await save(claim(1));
    later(1000);
    await anna.mutation(api.world.move, { toX: 0, toZ: 5 });
    later(1000);
    await anna.mutation(api.world.move, { toX: 0, toZ: -0.9 });
    expect((await profileRow(t))?.restSince).toBeUndefined();
  });
});

describe("Daniel Kim in The Outpost (Daniel, 8 Dec, Q11, Q13 and Q15)", () => {
  const inGarden = async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.world.join, {});
    const patchProfile = (patch: Partial<Doc<"plainsProfiles">>) =>
      t.run(async (ctx) => {
        const row = await ctx.db.query("plainsProfiles").unique();
        if (row) await ctx.db.patch("plainsProfiles", row._id, patch);
      });
    return { t, anna, patchProfile };
  };

  test("Wilfred no longer sells Lv. 30 gear or Elixirs, and says who does; a call without a keeper still means Wilfred", async () => {
    const { t, anna, patchProfile } = await inGarden();
    await reachLevel(t, ANNA, 30);
    await patchProfile({ job: "warrior" });
    await expect(anna.mutation(api.plains.buyGear, { item: "runed-helmet" })).rejects.toThrow("Daniel Kim sells that in The Outpost.");
    await expect(anna.mutation(api.plains.buyGear, { item: "champion-greatsword" })).rejects.toThrow("Daniel Kim sells that in The Outpost.");
    await expect(anna.mutation(api.plains.buyPotions, { potion: "elixir", packs: 1 })).rejects.toThrow("Daniel Kim sells that in The Outpost.");
    await expect(anna.mutation(api.plains.buyPotions, { potion: "grand-elixir", packs: 1, keeper: "wilfred" })).rejects.toThrow("Daniel Kim sells that in The Outpost.");
    expect(await anna.mutation(api.plains.buyGear, { item: "gilded-helmet" })).toEqual({ balance: START_COINS - 70, coins: -70 });
    expect(await anna.mutation(api.plains.buyPotions, { potion: "mega-potion", packs: 1 })).toMatchObject({ coins: -1, held: 2 });
    await expect(anna.mutation(api.plains.buyGear, { item: "runed-helmet", keeper: "danielkim" })).rejects.toThrow("Find Daniel Kim in The Outpost to trade.");
    await expect(anna.mutation(api.plains.sellSpoils, { keeper: "danielkim" })).rejects.toThrow("Find Daniel Kim in The Outpost to trade.");
  });

  test("a teleport to The Outpost needs Lv. 30", async () => {
    const { t, anna } = await inGarden();
    await reachLevel(t, ANNA, 29);
    await expect(anna.mutation(api.world.travel, { to: "outpost", teleport: true })).rejects.toThrow("Reach Lv. 30 to go to The Outpost.");
    await reachLevel(t, ANNA, 30);
    expect(await anna.mutation(api.world.travel, { to: "outpost", teleport: true })).toMatchObject({ ok: true, place: "outpost" });
  });

  test("in The Outpost he sells the Lv. 30 gear and the Elixirs at 300 HP a coin, buys spoils and gear, and sends you to Wilfred for the rest", async () => {
    const { t, anna, patchProfile } = await inGarden();
    await reachLevel(t, ANNA, 30);
    await patchProfile({ job: "warrior", spoils: { "bull-horn": 3, "green-snail-shell": 2 }, gear: { "iron-helmet": 1 } });
    expect(await anna.mutation(api.world.travel, { to: "outpost", teleport: true })).toMatchObject({ ok: true, place: "outpost" });
    expect(await anna.mutation(api.plains.buyGear, { item: "runed-helmet", keeper: "danielkim" })).toEqual({ balance: START_COINS - 100, coins: -100 });
    expect(await anna.mutation(api.plains.buyPotions, { potion: "elixir", packs: 1, keeper: "danielkim" })).toEqual({ balance: START_COINS - 105, coins: -5, held: 6 });
    expect(await anna.mutation(api.plains.buyPotions, { potion: "grand-elixir", packs: 2, keeper: "danielkim" })).toEqual({ balance: START_COINS - 113, coins: -8, held: 6 });
    expect(await anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 1, keeper: "danielkim" })).toMatchObject({ coins: -1, held: 10 });
    await expect(anna.mutation(api.plains.buyGear, { item: "steel-helmet", keeper: "danielkim" })).rejects.toThrow("Wilfred Teh sells that in The Garden.");
    await expect(anna.mutation(api.plains.buyGear, { item: "phantom-dagger", keeper: "danielkim" })).rejects.toThrow(/Only Rogues/);
    expect(await anna.mutation(api.plains.sellSpoils, { stack: "bull-horn", keeper: "danielkim" })).toMatchObject({ coins: 3 });
    expect(await anna.mutation(api.plains.sellSpoils, { keeper: "danielkim" })).toMatchObject({ coins: 2 });
    expect(await anna.mutation(api.plains.sellGear, { item: "iron-helmet", keeper: "danielkim" })).toMatchObject({ coins: 12 });
    await expect(anna.mutation(api.plains.buyGear, { item: "steel-helmet" })).rejects.toThrow("Find Wilfred Teh in The Garden to trade.");
    await expect(anna.mutation(api.plains.sellSpoils, {})).rejects.toThrow("Find Wilfred Teh in The Garden to trade.");
    const mine = await anna.query(api.plains.mine, {});
    expect(mine?.potions).toEqual({ elixir: 6, "grand-elixir": 6, "red-potion": 10 });
    expect(mine?.gear).toEqual({ "runed-helmet": 1 });
  });
});

describe("Wilfred in The Lantern Camp (Daniel, 14 Dec 2026: \"have wilfred sell weapons and armour for lvl 60+\")", () => {
  const COINS = 2000;
  const atLevel = async (level: number) => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.world.join, {});
    await reachLevel(t, ANNA, level);
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { job: "warrior", gear: { "iron-helmet": 1 }, spoils: { "mole-claw": 2 } });
      const wallet = await ctx.db.query("worldWallets").withIndex("by_email", (q) => q.eq("email", ANNA)).unique();
      if (wallet) await ctx.db.patch("worldWallets", wallet._id, { balance: COINS });
      else await ctx.db.insert("worldWallets", { email: ANNA, balance: COINS, earnedDay: "2000-01-01", earnedToday: 0, items: {}, wallpapers: [] });
    });
    return { t, anna };
  };

  test("a teleport to the camp needs Lv. 50, and the walk from The Caverns 1 is a trip Convex takes", async () => {
    const { t, anna } = await atLevel(49);
    await expect(anna.mutation(api.world.travel, { to: "cavecamp", teleport: true })).rejects.toThrow("Reach Lv. 50 to go to The Lantern Camp.");
    await reachLevel(t, ANNA, 50);
    expect(await anna.mutation(api.world.travel, { to: "caverns1", teleport: true })).toMatchObject({ ok: true, place: "caverns1" });
    expect(await anna.mutation(api.world.travel, { to: "cavecamp" })).toMatchObject({ ok: true, place: "cavecamp" });
    expect(await anna.mutation(api.world.travel, { to: "caverns2" })).toMatchObject({ ok: true, place: "caverns2" });
  });

  test("there he sells the Lv. 60 weapons and armour and his usual potions, buys spoils and gear, and sends you on for the rest", async () => {
    const { anna } = await atLevel(60);
    expect(await anna.mutation(api.world.travel, { to: "cavecamp", teleport: true })).toMatchObject({ ok: true, place: "cavecamp" });
    expect(await anna.mutation(api.plains.buyGear, { item: "sunforged-greatsword", keeper: "wilfredcamp" })).toEqual({ balance: COINS - 600, coins: -600 });
    expect(await anna.mutation(api.plains.buyGear, { item: "sunforged-plate", keeper: "wilfredcamp" })).toEqual({ balance: COINS - 970, coins: -370 });
    expect(await anna.mutation(api.plains.buyPotions, { potion: "mega-potion", packs: 1, keeper: "wilfredcamp" })).toMatchObject({ coins: -1, held: 2 });
    await expect(anna.mutation(api.plains.buyGear, { item: "dragonscale-helmet", keeper: "wilfredcamp" })).rejects.toThrow("Daniel Kim sells that in The Outpost.");
    await expect(anna.mutation(api.plains.buyGear, { item: "steel-helmet", keeper: "wilfredcamp" })).rejects.toThrow("Wilfred Teh sells that in The Garden.");
    await expect(anna.mutation(api.plains.buyPotions, { potion: "elixir", packs: 1, keeper: "wilfredcamp" })).rejects.toThrow("Daniel Kim sells that in The Outpost.");
    await expect(anna.mutation(api.plains.buyGear, { item: "sunfire-staff", keeper: "wilfredcamp" })).rejects.toThrow(/Only Mages/);
    expect((await anna.mutation(api.plains.sellSpoils, { keeper: "wilfredcamp" })).coins).toBeGreaterThan(0);
    expect(await anna.mutation(api.plains.sellGear, { item: "iron-helmet", keeper: "wilfredcamp" })).toMatchObject({ coins: 12 });
    // The Garden's Wilfred and Daniel Kim are elsewhere.
    await expect(anna.mutation(api.plains.buyGear, { item: "sunforged-helmet" })).rejects.toThrow("Find Wilfred Teh in The Garden to trade.");
    await expect(anna.mutation(api.plains.buyGear, { item: "sunforged-helmet", keeper: "danielkim" })).rejects.toThrow("Find Daniel Kim in The Outpost to trade.");
    const mine = await anna.query(api.plains.mine, {});
    expect(mine?.gear).toEqual({ "sunforged-greatsword": 1, "sunforged-plate": 1 });
  });

  test("anywhere else he can't be traded with", async () => {
    const { anna } = await atLevel(60);
    await expect(anna.mutation(api.plains.buyGear, { item: "sunforged-helmet", keeper: "wilfredcamp" })).rejects.toThrow("Find Wilfred Teh in The Lantern Camp to trade.");
    expect(await anna.mutation(api.world.travel, { to: "outpost", teleport: true })).toMatchObject({ ok: true, place: "outpost" });
    await expect(anna.mutation(api.plains.sellSpoils, { keeper: "wilfredcamp" })).rejects.toThrow("Find Wilfred Teh in The Lantern Camp to trade.");
    // Daniel Kim still sells the Sunforged set.
    expect(await anna.mutation(api.plains.buyGear, { item: "sunforged-helmet", keeper: "danielkim" })).toMatchObject({ coins: -280 });
  });
});

describe("Wilfred Teh", () => {
  const inGarden = async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.world.join, {});
    const balance = async () => (await anna.query(api.coins.mine, {}))?.balance ?? 0;
    const setLevel = (level: number) =>
      t.run(async (ctx) => {
        const row = await ctx.db.query("plainsProfiles").unique();
        if (row) await ctx.db.patch("plainsProfiles", row._id, { level });
      });
    const ledger = () => t.run(async (ctx) => (await ctx.db.query("coinLedger").collect()).filter((r) => r.kind.startsWith("gear") || r.kind === "spoil-sell").map((r) => [r.kind, r.item, r.delta]));
    return { t, anna, balance, setLevel, ledger };
  };

  test("sells red potions 10 a pack for 1 coin, up to 100 carried, and no blue ones", async () => {
    const { t, anna, balance } = await inGarden();
    expect(await anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 1 })).toEqual({ balance: START_COINS - 1, coins: -1, held: 10 });
    expect(await anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 5 })).toEqual({ balance: START_COINS - 6, coins: -5, held: 60 });
    await expect(anna.mutation(api.plains.buyPotions, { potion: "blue-potion", packs: 1 })).rejects.toThrow(/doesn't sell that/);
    await expect(anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 0 })).rejects.toThrow(/how many packs/);
    await expect(anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 1.5 })).rejects.toThrow(/how many packs/);
    await expect(anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 5 })).rejects.toThrow(/carry 100/);
    expect(await anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 4 })).toEqual({ balance: START_COINS - 10, coins: -4, held: 100 });
    await expect(anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 1 })).rejects.toThrow(/carry 100/);
    expect(await balance()).toBe(START_COINS - 10);
    expect((await anna.query(api.plains.mine, {}))?.potions).toEqual({ "red-potion": 100 });
    const rows = await t.run(async (ctx) => (await ctx.db.query("coinLedger").collect()).filter((r) => r.kind === "potion-buy").map((r) => [r.item, r.delta]));
    expect(rows).toEqual([["red-potion", -1], ["red-potion", -5], ["red-potion", -4]]);
    await anna.mutation(api.world.travel, { to: "plains1" });
    await expect(anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 1 })).rejects.toThrow(/Find Wilfred Teh/);
  });

  test("an older app's Buy 50 (10 packs) fills an empty bag with 100 red potions for 10 coins, and is refused once any are held", async () => {
    const { anna } = await inGarden();
    expect(await anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 10 })).toEqual({ balance: START_COINS - 10, coins: -10, held: 100 });
    const other = await inGarden();
    await other.anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 1 });
    await expect(other.anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 10 })).rejects.toThrow(/carry 100/);
  });

  test("sells greater potions 4 a pack and mega potions 2 a pack, each pack 1 coin, each kind up to 100", async () => {
    const { t, anna, balance } = await inGarden();
    expect(await anna.mutation(api.plains.buyPotions, { potion: "greater-potion", packs: 1 })).toEqual({ balance: START_COINS - 1, coins: -1, held: 4 });
    expect(await anna.mutation(api.plains.buyPotions, { potion: "greater-potion", packs: 24 })).toEqual({ balance: START_COINS - 25, coins: -24, held: 100 });
    await expect(anna.mutation(api.plains.buyPotions, { potion: "greater-potion", packs: 1 })).rejects.toThrow(/carry 100/);
    expect(await anna.mutation(api.plains.buyPotions, { potion: "mega-potion", packs: 1 })).toEqual({ balance: START_COINS - 26, coins: -1, held: 2 });
    expect(await anna.mutation(api.plains.buyPotions, { potion: "mega-potion", packs: 49 })).toEqual({ balance: START_COINS - 75, coins: -49, held: 100 });
    await expect(anna.mutation(api.plains.buyPotions, { potion: "mega-potion", packs: 1 })).rejects.toThrow(/carry 100/);
    expect(await anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 1 })).toEqual({ balance: START_COINS - 76, coins: -1, held: 10 });
    expect(await balance()).toBe(START_COINS - 76);
    expect((await anna.query(api.plains.mine, {}))?.potions).toEqual({ "greater-potion": 100, "mega-potion": 100, "red-potion": 10 });
    const rows = await t.run(async (ctx) => (await ctx.db.query("coinLedger").collect()).filter((r) => r.kind === "potion-buy").map((r) => [r.item, r.delta]));
    expect(rows).toEqual([["greater-potion", -1], ["greater-potion", -24], ["mega-potion", -1], ["mega-potion", -49], ["red-potion", -1]]);
  });

  test("sells anything at any time, once, for its price", async () => {
    const { anna, balance, ledger } = await inGarden();
    expect(await anna.mutation(api.plains.buyGear, { item: "steel-sword" })).toEqual({ balance: START_COINS - 60, coins: -60 });
    expect(await balance()).toBe(START_COINS - 60);
    await expect(anna.mutation(api.plains.buyGear, { item: "steel-sword" })).rejects.toThrow(/already have/);
    await expect(anna.mutation(api.plains.buyGear, { item: "starter-sword" })).rejects.toThrow(/doesn't sell/);
    await expect(anna.mutation(api.plains.buyGear, { item: "laser" })).rejects.toThrow(/doesn't sell/);
    await anna.mutation(api.plains.buyGear, { item: "iron-mail" });
    await anna.mutation(api.plains.buyGear, { item: "steel-plate" });
    await expect(anna.mutation(api.plains.buyGear, { item: "steel-helmet" })).rejects.toThrow(/need 20 more SOW coins/);
    expect((await anna.query(api.plains.mine, {}))?.gear).toEqual({ "steel-sword": 1, "iron-mail": 1, "steel-plate": 1 });
    expect(await ledger()).toEqual([["gear-buy", "steel-sword", -60], ["gear-buy", "iron-mail", -30], ["gear-buy", "steel-plate", -45]]);
  });

  test("trades only in the Garden", async () => {
    const { anna } = await inGarden();
    later(60_000);
    await anna.mutation(api.world.travel, { to: "cafe" });
    await expect(anna.mutation(api.plains.buyGear, { item: "leather-cap" })).rejects.toThrow(/Find Wilfred Teh/);
    await expect(anna.mutation(api.plains.sellSpoils, {})).rejects.toThrow(/Find Wilfred Teh/);
    await expect(anna.mutation(api.plains.sellGear, { item: "leather-cap" })).rejects.toThrow(/Find Wilfred Teh/);
  });

  test("a class equips its Lv. 20 and Lv. 30 weapons and armour at their levels, not before (Daniel, 5 Dec)", async () => {
    const { t, anna, setLevel } = await inGarden();
    await reachLevel(t, ANNA, 19);
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { job: "warrior", gear: { "knight-greatsword": 1, "champion-greatsword": 1, "gilded-helmet": 1, "runed-plate": 1 } });
    });
    await expect(anna.mutation(api.plains.equip, { slot: "sword", item: "knight-greatsword" })).rejects.toThrow(/Lv. 20 to equip/);
    await setLevel(20);
    expect(await anna.mutation(api.plains.equip, { slot: "sword", item: "knight-greatsword" })).toMatchObject({ sword: "knight-greatsword" });
    expect(await anna.mutation(api.plains.equip, { slot: "helmet", item: "gilded-helmet" })).toMatchObject({ helmet: "gilded-helmet" });
    await expect(anna.mutation(api.plains.equip, { slot: "sword", item: "champion-greatsword" })).rejects.toThrow(/Lv. 30 to equip/);
    await expect(anna.mutation(api.plains.equip, { slot: "body", item: "runed-plate" })).rejects.toThrow(/Lv. 30 to equip/);
    await setLevel(30);
    expect(await anna.mutation(api.plains.equip, { slot: "sword", item: "champion-greatsword" })).toMatchObject({ sword: "champion-greatsword" });
    expect(await anna.mutation(api.plains.equip, { slot: "body", item: "runed-plate" })).toEqual({ sword: "champion-greatsword", helmet: "gilded-helmet", body: "runed-plate" });
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ level: 30, equipped: { sword: "champion-greatsword", body: "runed-plate" } });
  });

  test("Obsidian and the Lv. 40 weapons go on at Lv. 40, Dragonscale and the Lv. 50 weapons at Lv. 50, Sunforged and the Lv. 60 weapons at Lv. 60, Railsteel and the Lv. 70 weapons at Lv. 70, each class's weapon to that class only (Daniel, 8 Dec, Q9 and Q10)", async () => {
    const { t, anna, setLevel } = await inGarden();
    await reachLevel(t, ANNA, 39);
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { job: "mage", gear: { "elder-staff": 1, "dragonheart-staff": 1, "warlord-greatsword": 1, "obsidian-helmet": 1, "obsidian-plate": 1, "dragonscale-helmet": 1, "dragonscale-plate": 1, "sunfire-staff": 1, "sunforged-greatsword": 1, "sunforged-helmet": 1, "sunforged-plate": 1, "railsteel-staff": 1, "railsteel-greatsword": 1, "railsteel-helmet": 1, "railsteel-plate": 1 } });
    });
    await expect(anna.mutation(api.plains.equip, { slot: "sword", item: "elder-staff" })).rejects.toThrow(/Lv. 40 to equip/);
    await expect(anna.mutation(api.plains.equip, { slot: "helmet", item: "obsidian-helmet" })).rejects.toThrow(/Lv. 40 to equip/);
    await setLevel(40);
    expect(await anna.mutation(api.plains.equip, { slot: "sword", item: "elder-staff" })).toMatchObject({ sword: "elder-staff" });
    await expect(anna.mutation(api.plains.equip, { slot: "sword", item: "warlord-greatsword" })).rejects.toThrow(/Only Warriors can equip that/);
    expect(await anna.mutation(api.plains.equip, { slot: "helmet", item: "obsidian-helmet" })).toMatchObject({ helmet: "obsidian-helmet" });
    expect(await anna.mutation(api.plains.equip, { slot: "body", item: "obsidian-plate" })).toMatchObject({ body: "obsidian-plate" });
    await expect(anna.mutation(api.plains.equip, { slot: "sword", item: "dragonheart-staff" })).rejects.toThrow(/Lv. 50 to equip/);
    await expect(anna.mutation(api.plains.equip, { slot: "body", item: "dragonscale-plate" })).rejects.toThrow(/Lv. 50 to equip/);
    await setLevel(50);
    expect(await anna.mutation(api.plains.equip, { slot: "sword", item: "dragonheart-staff" })).toMatchObject({ sword: "dragonheart-staff" });
    expect(await anna.mutation(api.plains.equip, { slot: "helmet", item: "dragonscale-helmet" })).toMatchObject({ helmet: "dragonscale-helmet" });
    expect(await anna.mutation(api.plains.equip, { slot: "body", item: "dragonscale-plate" })).toEqual({ sword: "dragonheart-staff", helmet: "dragonscale-helmet", body: "dragonscale-plate" });
    await setLevel(59);
    await expect(anna.mutation(api.plains.equip, { slot: "sword", item: "sunfire-staff" })).rejects.toThrow(/Lv. 60 to equip/);
    await expect(anna.mutation(api.plains.equip, { slot: "body", item: "sunforged-plate" })).rejects.toThrow(/Lv. 60 to equip/);
    await setLevel(60);
    await expect(anna.mutation(api.plains.equip, { slot: "sword", item: "sunforged-greatsword" })).rejects.toThrow(/Only Warriors can equip that/);
    expect(await anna.mutation(api.plains.equip, { slot: "sword", item: "sunfire-staff" })).toMatchObject({ sword: "sunfire-staff" });
    await anna.mutation(api.plains.equip, { slot: "helmet", item: "sunforged-helmet" });
    expect(await anna.mutation(api.plains.equip, { slot: "body", item: "sunforged-plate" })).toEqual({ sword: "sunfire-staff", helmet: "sunforged-helmet", body: "sunforged-plate" });
    await setLevel(69);
    await expect(anna.mutation(api.plains.equip, { slot: "sword", item: "railsteel-staff" })).rejects.toThrow(/Lv. 70 to equip/);
    await expect(anna.mutation(api.plains.equip, { slot: "helmet", item: "railsteel-helmet" })).rejects.toThrow(/Lv. 70 to equip/);
    await setLevel(70);
    await expect(anna.mutation(api.plains.equip, { slot: "sword", item: "railsteel-greatsword" })).rejects.toThrow(/Only Warriors can equip that/);
    expect(await anna.mutation(api.plains.equip, { slot: "sword", item: "railsteel-staff" })).toMatchObject({ sword: "railsteel-staff" });
    await anna.mutation(api.plains.equip, { slot: "helmet", item: "railsteel-helmet" });
    expect(await anna.mutation(api.plains.equip, { slot: "body", item: "railsteel-plate" })).toEqual({ sword: "railsteel-staff", helmet: "railsteel-helmet", body: "railsteel-plate" });
  });

  test("you equip a piece from the Bag at its level, anywhere but a map", async () => {
    const { anna, setLevel } = await inGarden();
    await anna.mutation(api.plains.buyGear, { item: "iron-helmet" });
    await expect(anna.mutation(api.plains.equip, { slot: "helmet", item: "iron-helmet" })).rejects.toThrow(/Lv. 6 to equip/);
    await expect(anna.mutation(api.plains.equip, { slot: "helmet", item: "bronze-helmet" })).rejects.toThrow(/don't have/);
    await expect(anna.mutation(api.plains.equip, { slot: "body", item: "iron-helmet" })).rejects.toThrow(/doesn't go there/);
    await setLevel(6);
    expect(await anna.mutation(api.plains.equip, { slot: "helmet", item: "iron-helmet" })).toEqual({ sword: "starter-sword", helmet: "iron-helmet", body: null });
    later(60_000);
    await anna.mutation(api.world.travel, { to: "cafe" });
    expect(await anna.mutation(api.plains.equip, { slot: "helmet", item: null })).toEqual({ sword: "starter-sword", helmet: null, body: null });
    expect(await anna.mutation(api.plains.equip, { slot: "sword", item: null })).toEqual({ sword: "starter-sword", helmet: null, body: null });
    later(60_000);
    await anna.mutation(api.world.travel, { to: "garden" });
    later(60_000);
    await anna.mutation(api.world.travel, { to: "plains1" });
    expect(await anna.mutation(api.plains.equip, { slot: "helmet", item: "iron-helmet" })).toEqual({ sword: "starter-sword", helmet: "iron-helmet", body: null });
    await expect(anna.mutation(api.plains.equip, { slot: "body", item: "iron-mail" })).rejects.toThrow(/don't have/);
    expect(await anna.mutation(api.plains.equip, { slot: "helmet", item: null })).toEqual({ sword: "starter-sword", helmet: null, body: null });
  });

  test("buys gear back for half, but not the Starter sword or what you wear", async () => {
    const { t, anna, balance, ledger } = await inGarden();
    await anna.mutation(api.plains.buyGear, { item: "padded-tunic" });
    await anna.mutation(api.plains.equip, { slot: "body", item: "padded-tunic" });
    await expect(anna.mutation(api.plains.sellGear, { item: "padded-tunic" })).rejects.toThrow(/Take it off/);
    await expect(anna.mutation(api.plains.sellGear, { item: "starter-sword" })).rejects.toThrow(/stays with you/);
    await expect(anna.mutation(api.plains.sellGear, { item: "iron-mail" })).rejects.toThrow(/don't have/);
    await anna.mutation(api.plains.equip, { slot: "body", item: null });
    expect(await anna.mutation(api.plains.sellGear, { item: "padded-tunic" })).toEqual({ balance: START_COINS - 8, coins: 7 });
    expect(await balance()).toBe(START_COINS - 8);
    expect((await profileRow(t))?.gear).toEqual({});
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (!row) throw new Error("no profile");
      await ctx.db.patch("plainsProfiles", row._id, { level: 3, gear: { "bronze-sword": 2 }, equipped: { sword: "bronze-sword" } });
    });
    expect(await anna.mutation(api.plains.sellGear, { item: "bronze-sword" })).toMatchObject({ coins: 10 });
    await expect(anna.mutation(api.plains.sellGear, { item: "bronze-sword" })).rejects.toThrow(/Take it off/);
    expect(await ledger()).toEqual([["gear-buy", "padded-tunic", -15], ["gear-sell", "padded-tunic", 7], ["gear-sell", "bronze-sword", 10]]);
  });

  test("Wilfred buys the new shells and branches for 1 coin each", async () => {
    const { t, anna } = await inGarden();
    await anna.query(api.coins.mine, {});
    await t.run(async (ctx) => {
      await ctx.db.insert("plainsProfiles", { email: ANNA, level: 1, exp: 0, kills: 0, deaths: 0, spoils: { "green-snail-shell": 1, "blue-snail-shell": 2, "red-snail-shell": 1, "tree-branch": 3 }, batch: 0, credit: 0, creditAt: 0, savedAt: 0 });
    });
    expect(await anna.mutation(api.plains.sellSpoils, { stack: "tree-branch" })).toMatchObject({ coins: 3 });
    expect(await anna.mutation(api.plains.sellSpoils, {})).toMatchObject({ coins: 1 + 2 + 1 });
  });

  test("buys every shell for 1 coin, one stack or all", async () => {
    const { t, anna, balance, ledger } = await inGarden();
    await expect(anna.mutation(api.plains.sellSpoils, {})).rejects.toThrow(/Nothing to sell/);
    await anna.query(api.coins.mine, {});
    await t.run(async (ctx) => {
      await ctx.db.insert("plainsProfiles", { email: ANNA, level: 1, exp: 0, kills: 0, deaths: 0, spoils: { "green-snail-shell": 7, "gold-bar": 3 }, batch: 0, credit: 0, creditAt: 0, savedAt: 0 });
    });
    const before = await balance();
    expect(await anna.mutation(api.plains.sellSpoils, { stack: "green-snail-shell" })).toMatchObject({ coins: 7 });
    expect(await balance()).toBe(before + 7);
    expect((await profileRow(t))?.spoils).toEqual({ "gold-bar": 3 });
    await expect(anna.mutation(api.plains.sellSpoils, {})).rejects.toThrow(/Nothing to sell/);
    expect(await ledger()).toEqual([["spoil-sell", "green-snail-shell", 7]]);
  });
});

describe("The Plains 2 and 3", () => {
  test("edge portals lead on and back, and the Garden's only pad is to The Plains 1, and the World map reaches the rest", async () => {
    const { t, anna } = await inThePlains();
    await reachLevel(t, ANNA, 6);
    expect(await anna.mutation(api.world.travel, { to: "plains2" })).toMatchObject({ ok: true, place: "plains2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "plains3" })).toMatchObject({ ok: true, place: "plains3" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "plains2" })).toMatchObject({ ok: true, place: "plains2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "garden" })).toMatchObject({ ok: true, place: "garden" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "plains3" })).toMatchObject({ ok: true, place: "plains3" });
  });

  test("a walk through a portal goes at any level (Daniel, 6 Dec, Q89)", async () => {
    const { anna } = await inThePlains();
    expect(await anna.mutation(api.world.travel, { to: "plains2" })).toMatchObject({ ok: true, place: "plains2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "plains3" })).toMatchObject({ ok: true, place: "plains3" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "forest1", teleport: false })).toMatchObject({ ok: true, place: "forest1" });
  });

  test("a teleport refuses a map above your level and lets you in once you reach it (Daniel, 6 Dec, Q88)", async () => {
    const { t, anna } = await inThePlains();
    await expect(anna.mutation(api.world.travel, { to: "plains2", teleport: true })).rejects.toThrow("Reach Lv. 3 to go to The Plains 2.");
    await reachLevel(t, ANNA, 8);
    expect(await anna.mutation(api.world.travel, { to: "plains2", teleport: true })).toMatchObject({ ok: true, place: "plains2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "plains3", teleport: true })).toMatchObject({ ok: true, place: "plains3" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "forest1", teleport: true })).rejects.toThrow("Reach Lv. 9 to go to The Forest 1.");
    await reachLevel(t, ANNA, 9);
    expect(await anna.mutation(api.world.travel, { to: "forest1", teleport: true })).toMatchObject({ ok: true, place: "forest1" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "forest2", teleport: true })).rejects.toThrow("Reach Lv. 12 to go to The Forest 2.");
    await reachLevel(t, ANNA, 12);
    expect(await anna.mutation(api.world.travel, { to: "forest2", teleport: true })).toMatchObject({ ok: true, place: "forest2" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "forest3", teleport: true })).rejects.toThrow("Reach Lv. 15 to go to The Forest 3.");
    await reachLevel(t, ANNA, 15);
    expect(await anna.mutation(api.world.travel, { to: "forest3", teleport: true })).toMatchObject({ ok: true, place: "forest3" });
  });

  test("The Forest 3's far gate walks to The Highlands 1 at any level, and on through 2 and 3; the World map takes you to each from Lv. 18, 21 and 24", async () => {
    const { t, anna } = await inThePlains();
    await reachLevel(t, ANNA, 15);
    expect(await anna.mutation(api.world.travel, { to: "forest3", teleport: true })).toMatchObject({ ok: true, place: "forest3" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "highlands1" })).toMatchObject({ ok: true, place: "highlands1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "highlands2" })).toMatchObject({ ok: true, place: "highlands2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "highlands3" })).toMatchObject({ ok: true, place: "highlands3" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "highlands2" })).toMatchObject({ ok: true, place: "highlands2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "garden" })).toMatchObject({ ok: true, place: "garden" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "highlands1", teleport: true })).rejects.toThrow("Reach Lv. 18 to go to The Highlands 1.");
    await reachLevel(t, ANNA, 18);
    expect(await anna.mutation(api.world.travel, { to: "highlands1", teleport: true })).toMatchObject({ ok: true, place: "highlands1" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "highlands2", teleport: true })).rejects.toThrow("Reach Lv. 21 to go to The Highlands 2.");
    await reachLevel(t, ANNA, 24);
    expect(await anna.mutation(api.world.travel, { to: "highlands3", teleport: true })).toMatchObject({ ok: true, place: "highlands3" });
    await expect(anna.mutation(api.world.travel, { to: "ruins", teleport: true })).rejects.toThrow();
  });

  test("The Highlands 2's branch gate walks to The Ruins 1 at any level, and on through 2 and 3; the World map takes you to each from Lv. 23, 27 and 31, never to the shut Mountains", async () => {
    const { t, anna } = await inThePlains();
    await reachLevel(t, ANNA, 21);
    expect(await anna.mutation(api.world.travel, { to: "highlands2", teleport: true })).toMatchObject({ ok: true, place: "highlands2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "ruins1" })).toMatchObject({ ok: true, place: "ruins1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "ruins2" })).toMatchObject({ ok: true, place: "ruins2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "ruins3" })).toMatchObject({ ok: true, place: "ruins3" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "ruins2" })).toMatchObject({ ok: true, place: "ruins2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "ruins1" })).toMatchObject({ ok: true, place: "ruins1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "highlands2" })).toMatchObject({ ok: true, place: "highlands2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "garden" })).toMatchObject({ ok: true, place: "garden" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "ruins1", teleport: true })).rejects.toThrow("Reach Lv. 23 to go to The Ruins 1.");
    await reachLevel(t, ANNA, 23);
    expect(await anna.mutation(api.world.travel, { to: "ruins1", teleport: true })).toMatchObject({ ok: true, place: "ruins1" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "ruins2", teleport: true })).rejects.toThrow("Reach Lv. 27 to go to The Ruins 2.");
    await reachLevel(t, ANNA, 27);
    expect(await anna.mutation(api.world.travel, { to: "ruins2", teleport: true })).toMatchObject({ ok: true, place: "ruins2" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "ruins3", teleport: true })).rejects.toThrow("Reach Lv. 31 to go to The Ruins 3.");
    await reachLevel(t, ANNA, 31);
    expect(await anna.mutation(api.world.travel, { to: "ruins3", teleport: true })).toMatchObject({ ok: true, place: "ruins3" });
    await expect(anna.mutation(api.world.travel, { to: "mountains", teleport: true })).rejects.toThrow();
  });

  test("The Ruins 3's far gate walks to The Mountains 1 at any level, and on through 2 and 3; the World map takes you to each from Lv. 35, 39 and 43", async () => {
    const { t, anna } = await inThePlains();
    await reachLevel(t, ANNA, 31);
    expect(await anna.mutation(api.world.travel, { to: "ruins3", teleport: true })).toMatchObject({ ok: true, place: "ruins3" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "mountains1" })).toMatchObject({ ok: true, place: "mountains1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "mountains2" })).toMatchObject({ ok: true, place: "mountains2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "mountains3" })).toMatchObject({ ok: true, place: "mountains3" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "mountains2" })).toMatchObject({ ok: true, place: "mountains2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "mountains1" })).toMatchObject({ ok: true, place: "mountains1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "ruins3" })).toMatchObject({ ok: true, place: "ruins3" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "mountains1", teleport: true })).rejects.toThrow("Reach Lv. 35 to go to The Mountains 1.");
    await reachLevel(t, ANNA, 35);
    expect(await anna.mutation(api.world.travel, { to: "mountains1", teleport: true })).toMatchObject({ ok: true, place: "mountains1" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "mountains2", teleport: true })).rejects.toThrow("Reach Lv. 39 to go to The Mountains 2.");
    await reachLevel(t, ANNA, 39);
    expect(await anna.mutation(api.world.travel, { to: "mountains2", teleport: true })).toMatchObject({ ok: true, place: "mountains2" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "mountains3", teleport: true })).rejects.toThrow("Reach Lv. 43 to go to The Mountains 3.");
    await reachLevel(t, ANNA, 43);
    expect(await anna.mutation(api.world.travel, { to: "mountains3", teleport: true })).toMatchObject({ ok: true, place: "mountains3" });
  });

  test("The Cloudtop 1 is up The Metro 3's south stairs at any level, and on to 2 and 3; the World map takes you to each from Lv. 70, 71 and 73", async () => {
    const { t, anna } = await inThePlains();
    await reachLevel(t, ANNA, 70);
    expect(await anna.mutation(api.world.travel, { to: "metro3", teleport: true })).toMatchObject({ ok: true, place: "metro3" });
    await reachLevel(t, ANNA, 35);
    for (const to of ["cloudtop", "cloudtop2", "cloudtop3", "cloudtop2", "cloudtop", "metro3"] as const) {
      later(10_000);
      expect(await anna.mutation(api.world.travel, { to }), to).toMatchObject({ ok: true, place: to });
    }
    for (const [to, level, title] of [["cloudtop", 70, "The Cloudtop 1"], ["cloudtop2", 71, "The Cloudtop 2"], ["cloudtop3", 73, "The Cloudtop 3"]] as const) {
      later(10_000);
      await reachLevel(t, ANNA, level - 1);
      await expect(anna.mutation(api.world.travel, { to, teleport: true })).rejects.toThrow(`Reach Lv. ${level} to go to ${title}.`);
      await reachLevel(t, ANNA, level);
      expect(await anna.mutation(api.world.travel, { to, teleport: true })).toMatchObject({ ok: true, place: to });
    }
  });

  test("The Mountains 3's far gate walks to The Desert 1, and on through 2 and 3, and The Highlands 3's old way there is kept only for a room still on the old gates (Daniel, 11 Dec); the World map takes you to The Desert 1 from Lv. 47 and to 2 and 3 from Lv. 52 and 57 (the cap was 50 until 13 Dec)", async () => {
    const { t, anna } = await inThePlains();
    await reachLevel(t, ANNA, 24);
    expect(await anna.mutation(api.world.travel, { to: "highlands3", teleport: true })).toMatchObject({ ok: true, place: "highlands3" });
    later(10_000);
    // No gate now, but a room still on the old gates (its deploy can lag Convex's) may send someone through: still
    // accepted (CodeRabbit on #904).
    expect(await anna.mutation(api.world.travel, { to: "desert1" })).toMatchObject({ ok: true, place: "desert1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "highlands3" })).toMatchObject({ ok: true, place: "highlands3" });
    later(10_000);
    await reachLevel(t, ANNA, 43);
    expect(await anna.mutation(api.world.travel, { to: "mountains3", teleport: true })).toMatchObject({ ok: true, place: "mountains3" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "desert1" })).toMatchObject({ ok: true, place: "desert1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "desert2" })).toMatchObject({ ok: true, place: "desert2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "desert3" })).toMatchObject({ ok: true, place: "desert3" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "desert2" })).toMatchObject({ ok: true, place: "desert2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "desert1" })).toMatchObject({ ok: true, place: "desert1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "mountains3" })).toMatchObject({ ok: true, place: "mountains3" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "garden" })).toMatchObject({ ok: true, place: "garden" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "desert1", teleport: true })).rejects.toThrow("Reach Lv. 47 to go to The Desert 1.");
    await reachLevel(t, ANNA, 47);
    expect(await anna.mutation(api.world.travel, { to: "desert1", teleport: true })).toMatchObject({ ok: true, place: "desert1" });
    later(10_000);
    await reachLevel(t, ANNA, 50);
    await expect(anna.mutation(api.world.travel, { to: "desert2", teleport: true })).rejects.toThrow("Reach Lv. 52 to go to The Desert 2.");
    await expect(anna.mutation(api.world.travel, { to: "desert3", teleport: true })).rejects.toThrow("Reach Lv. 57 to go to The Desert 3.");
    await reachLevel(t, ANNA, 52);
    expect(await anna.mutation(api.world.travel, { to: "desert2", teleport: true })).toMatchObject({ ok: true, place: "desert2" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "desert3", teleport: true })).rejects.toThrow("Reach Lv. 57 to go to The Desert 3.");
    await reachLevel(t, ANNA, 57);
    expect(await anna.mutation(api.world.travel, { to: "desert3", teleport: true })).toMatchObject({ ok: true, place: "desert3" });
  });

  test("The Forest 1's branch gate walks to The Beach 1 at any level, The Plains 3 has none; the World map takes you there from Lv. 13 and to The Beach 2 from Lv. 15", async () => {
    const { t, anna } = await inThePlains();
    await reachLevel(t, ANNA, 6);
    expect(await anna.mutation(api.world.travel, { to: "plains3", teleport: true })).toMatchObject({ ok: true, place: "plains3" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "beach1" })).rejects.toThrow("Reach Lv. 13 to go to The Beach 1.");
    expect(await anna.mutation(api.world.travel, { to: "forest1" })).toMatchObject({ ok: true, place: "forest1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "beach1" })).toMatchObject({ ok: true, place: "beach1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "beach2" })).toMatchObject({ ok: true, place: "beach2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "beach1" })).toMatchObject({ ok: true, place: "beach1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "forest1" })).toMatchObject({ ok: true, place: "forest1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "plains3" })).toMatchObject({ ok: true, place: "plains3" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "garden" })).toMatchObject({ ok: true, place: "garden" });
    later(10_000);
    await reachLevel(t, ANNA, 12);
    await expect(anna.mutation(api.world.travel, { to: "beach1", teleport: true })).rejects.toThrow("Reach Lv. 13 to go to The Beach 1.");
    await reachLevel(t, ANNA, 13);
    expect(await anna.mutation(api.world.travel, { to: "beach1", teleport: true })).toMatchObject({ ok: true, place: "beach1" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "beach2", teleport: true })).rejects.toThrow("Reach Lv. 15 to go to The Beach 2.");
    await reachLevel(t, ANNA, 15);
    expect(await anna.mutation(api.world.travel, { to: "beach2", teleport: true })).toMatchObject({ ok: true, place: "beach2" });
  });

  test("a trip no pad joins is a teleport even when an older app doesn't say so, and a teleport goes to any field map", async () => {
    const { t, anna } = await inThePlains();
    expect(await anna.mutation(api.world.travel, { to: "garden" })).toMatchObject({ ok: true, place: "garden" });
    later(10_000);
    await reachLevel(t, ANNA, 5);
    await expect(anna.mutation(api.world.travel, { to: "plains3" })).rejects.toThrow("Reach Lv. 6 to go to The Plains 3.");
    await reachLevel(t, ANNA, 6);
    expect(await anna.mutation(api.world.travel, { to: "plains3" })).toMatchObject({ ok: true, place: "plains3" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "plains1", teleport: true })).toMatchObject({ ok: true, place: "plains1" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "plains3", teleport: true })).toMatchObject({ ok: true, place: "plains3" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "cafe", teleport: true })).rejects.toThrow(/no way to The Café/);
    expect(await anna.mutation(api.world.travel, { to: "garden", teleport: true })).toMatchObject({ ok: true, place: "garden" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "cafe" })).toMatchObject({ ok: true, place: "cafe" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "plains2", teleport: true })).toMatchObject({ ok: true, place: "plains2" });
  });

  test("someone already in a map above their level isn't thrown out, walks on at any level, and can still leave it", async () => {
    const { t, anna } = await inThePlains();
    await reachLevel(t, ANNA, 6);
    expect(await anna.mutation(api.world.travel, { to: "plains2" })).toMatchObject({ ok: true });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "plains3" })).toMatchObject({ ok: true, place: "plains3" });
    later(10_000);
    await reachLevel(t, ANNA, 1);
    expect(await anna.mutation(api.world.travel, { to: "plains3" })).toMatchObject({ ok: true, place: "plains3" });
    later(10_000);
    await expect(anna.mutation(api.world.travel, { to: "plains2", teleport: true })).rejects.toThrow("Reach Lv. 3 to go to The Plains 2.");
    expect(await anna.mutation(api.world.travel, { to: "plains2" })).toMatchObject({ ok: true, place: "plains2" });
    later(10_000);
    expect(await anna.mutation(api.world.travel, { to: "garden" })).toMatchObject({ ok: true, place: "garden" });
  });

});

describe("quests", () => {
  test("Snail trouble: kills cap at the goal and make the quest ready; claiming pays once, and no coins since 10 Dec (1 coin, cut by 30% and rounded down)", async () => {
    const { t, anna, userId, save } = await inThePlains();
    await expect(t.mutation(api.plains.acceptQuest, { quest: "snail-trouble" })).rejects.toThrow(/sign in/);
    await expect(anna.mutation(api.plains.acceptQuest, { quest: "dragons" })).rejects.toThrow(/no such quest/);
    await save(claim(1, { exp: 6, kills: 3 }));
    expect(await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" })).toMatchObject({ kills: 0 });
    expect((await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" }))?.kills).toBe(0);
    later(60_000);
    await save({ ...claim(2, { exp: 14, kills: 7 }), killsBy: { "green-snail": 5, sprout: 2 } });
    expect((await anna.query(api.plains.mine, {}))?.quests["snail-trouble"]).toMatchObject({ kills: 7, progress: { "green-snail": 5, sprout: 2, "blue-snail": 0 } });
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "snail-trouble" })).toBeNull();
    const balanceBefore = (await anna.query(api.coins.mine, {}))?.balance ?? 0;
    later(60_000);
    await save({ ...claim(3, { exp: 20, kills: 10 }), killsBy: { "green-snail": 5, sprout: 3, "blue-snail": 2 } });
    const readyQuest = (await anna.query(api.plains.mine, {}))?.quests["snail-trouble"];
    expect(readyQuest).toMatchObject({ kills: questCount("snail-trouble") });
    expect(readyQuest?.doneAt).toBeUndefined();
    expect((await anna.query(api.coins.mine, {}))?.balance).toBe(balanceBefore);
    later(60_000);
    await save({ ...claim(4, { exp: 2, kills: 1 }), killsBy: { "green-snail": 1 } });
    expect((await anna.query(api.plains.mine, {}))?.quests["snail-trouble"]?.kills).toBe(questCount("snail-trouble"));
    const claimed = await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "snail-trouble" });
    expect(claimed).toMatchObject({ coins: 0, expGained: questExp("snail-trouble"), levelled: true });
    expect((await anna.query(api.plains.mine, {}))?.quests["snail-trouble"]?.doneAt).toBe(Date.now());
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "snail-trouble" })).toBeNull();
    const ledger = await t.run(async (ctx) => await ctx.db.query("coinLedger").collect());
    expect(ledger.filter((row) => row.kind === "quest")).toEqual([]);
    expect((await anna.query(api.coins.mine, {}))?.balance).toBe(balanceBefore);
  });

  test("a quest taken before its goal changed (31 Dec 2026): its kills count toward the new goal in proportion, the save keeps an older app's view in step, and one met under the old goal is paid as it stands", async () => {
    const { t, anna, userId, save } = await inThePlains();
    await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" });
    const asSaved = async (quest: { kills: number; acceptedAt: number }) =>
      await t.run(async (ctx) => {
        const row = await ctx.db.query("plainsProfiles").unique();
        if (row) await ctx.db.patch("plainsProfiles", row._id, { quests: { "snail-trouble": quest } });
      });
    await asSaved({ kills: 6, acceptedAt: Date.now() });
    later(60_000);
    await save({ ...claim(1, { exp: 14, kills: 7 }), killsBy: { "green-snail": 4, sprout: 2, "blue-snail": 1 } });
    expect((await anna.query(api.plains.mine, {}))?.quests["snail-trouble"]).toMatchObject({ kills: 12, progress: { "green-snail": 7, sprout: 3, "blue-snail": 2 } });
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "snail-trouble" })).toMatchObject({ expGained: questExp("snail-trouble") });
    const other = await inThePlains();
    await other.anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" });
    await other.t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { quests: { "snail-trouble": { kills: 12, acceptedAt: Date.now() } } });
    });
    expect(await other.t.mutation(internal.plains.claimQuestFor, { userId: other.userId, map: "plains1", quest: "snail-trouble" })).toMatchObject({ expGained: questExp("snail-trouble") });
  });

  test("a quest whose goal changed keeps an older app's view of it in kills and killsBy, saves its own goal next to its progress, and pays when that goal is met", async () => {
    const { t, anna, userId, save } = await inThePlains();
    await reachLevel(t, ANNA, 13);
    expect(await anna.mutation(api.world.travel, { to: "beach1", teleport: true })).toMatchObject({ ok: true, place: "beach1" });
    await anna.mutation(api.plains.acceptQuest, { quest: "pinch-and-oink" });
    later(60_000);
    await save({ map: "beach1", batch: 1, exp: 300, kills: 15, killsBy: { crab: 10, pig: 5 }, spoils: {}, died: false });
    await t.mutation(internal.plains.claimQuestFor, { userId, map: "beach1", quest: "pinch-and-oink" });
    await anna.mutation(api.plains.acceptQuest, { quest: "snip-snap" });
    later(60_000);
    await save({ map: "beach1", batch: 2, exp: 600, kills: 30, killsBy: { crab: 15, pig: 15 }, spoils: {}, died: false });
    expect((await anna.query(api.plains.mine, {}))?.quests["snip-snap"]).toMatchObject({ kills: 30, killsBy: { crab: 20, pig: 10 }, progress: { crab: 15, pig: 15 }, goal: { crab: 15, pig: 15 } });
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "beach1", quest: "snip-snap" })).toMatchObject({ expGained: questExp("snip-snap") });
  });

  test("a quest a #1294 app took before its goal changed again carries over by share and can still be finished", async () => {
    const { t, anna, userId, save } = await inThePlains();
    await reachLevel(t, ANNA, 13);
    expect(await anna.mutation(api.world.travel, { to: "beach1", teleport: true })).toMatchObject({ ok: true, place: "beach1" });
    await anna.mutation(api.plains.acceptQuest, { quest: "pinch-and-oink", showsSavedGoal: true });
    later(60_000);
    await save({ map: "beach1", batch: 1, exp: 300, kills: 15, killsBy: { crab: 10, pig: 5 }, spoils: {}, died: false });
    await t.mutation(internal.plains.claimQuestFor, { userId, map: "beach1", quest: "pinch-and-oink" });
    const row = await profileRow(t);
    if (!row) throw new Error("no profile");
    await t.run(async (ctx) => await ctx.db.patch("plainsProfiles", row._id, { quests: { ...row.quests, "snip-snap": { kills: 6, killsBy: { crab: 4, pig: 2 }, acceptedAt: Date.now(), progress: { crab: 4, pig: 2 }, goal: { crab: 20, pig: 10 } } } }));
    later(60_000);
    await save({ map: "beach1", batch: 2, exp: 600, kills: 30, killsBy: { crab: 15, pig: 15 }, spoils: {}, died: false });
    expect((await anna.query(api.plains.mine, {}))?.quests["snip-snap"]).toMatchObject({ progress: { crab: 15, pig: 15 }, goal: QUESTS["snip-snap"].goal });
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "beach1", quest: "snip-snap" })).toMatchObject({ expGained: questExp("snip-snap") });
  });

  test("claimQuestFor refuses wrong quest id, wrong map, unaccepted, not ready and already paid", async () => {
    const { t, anna, userId, save } = await inThePlains();
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "dragons" })).toBeNull();
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "garden", quest: "snail-trouble" })).toBeNull();
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "snail-trouble" })).toBeNull();
    await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" });
    await save({ ...claim(1, { exp: 10, kills: 5 }), killsBy: { "green-snail": 5 } });
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "snail-trouble" })).toBeNull();
    later(60_000);
    await save({ ...claim(2, { exp: 14, kills: 7 }), killsBy: { "green-snail": 2, sprout: 3, "blue-snail": 2 } });
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains2", quest: "snail-trouble" })).toBeNull();
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "feeling-blue" })).toBeNull();
    await anna.mutation(api.world.travel, { to: "garden" });
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "snail-trouble" })).toBeNull();
    later(60_000);
    await anna.mutation(api.world.travel, { to: "plains1" });
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "snail-trouble" })).toMatchObject({ coins: 0 });
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "snail-trouble" })).toBeNull();
  });

  test("kills waiting in the room's batch when you accept a quest don't count towards it; the ones after do", async () => {
    const { anna, save } = await inThePlains();
    const before = Date.now() - 30_000;
    await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" });
    const after = Date.now() + 1_000;
    later(60_000);
    const times = [...Array<number>(12).fill(before), after, after];
    await save({ ...claim(1, { exp: 28, kills: 14 }), killsBy: { "green-snail": 14 }, killedAt: { "green-snail": times } });
    expect((await anna.query(api.plains.mine, {}))?.quests["snail-trouble"]).toEqual(expect.objectContaining({ kills: 2 }));
    expect((await anna.query(api.plains.mine, {}))?.quests["snail-trouble"]?.doneAt).toBeUndefined();
    later(60_000);
    await expect(save({ ...claim(2, { exp: 2, kills: 1 }), killedAt: { "green-snail": [after, after] } })).rejects.toThrow(/doesn't add up/);
  });

  test("a claimed quest pays its EXP, and its follow-up opens only after claiming", async () => {
    const { t, anna, userId, save } = await inThePlains();
    await expect(anna.mutation(api.plains.acceptQuest, { quest: "more-snail-trouble" })).rejects.toThrow(/Finish "Snail trouble" first/);
    await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" });
    await save({ ...claim(1, { exp: 24, kills: 12 }), killsBy: { "green-snail": 7, sprout: 3, "blue-snail": 2 } });
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ level: 1, exp: 24 });
    await expect(anna.mutation(api.plains.acceptQuest, { quest: "more-snail-trouble" })).rejects.toThrow(/Finish "Snail trouble" first/);
    await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "snail-trouble" });
    expect(await anna.query(api.plains.mine, {})).toMatchObject(settledProgress({ level: 1, exp: 24 + questExp("snail-trouble") }));
    await anna.mutation(api.plains.acceptQuest, { quest: "more-snail-trouble" });
    later(60_000);
    await save({ ...claim(2, { exp: 40, kills: 20 }), killsBy: { "green-snail": 5, sprout: 10, "blue-snail": 5 } });
    expect((await anna.query(api.plains.mine, {}))?.quests["more-snail-trouble"]).toMatchObject({ kills: 20 });
    later(60_000);
    await save({ ...claim(3, { exp: 8, kills: 4 }), killsBy: { sprout: 4 } });
    expect((await anna.query(api.plains.mine, {}))?.quests["more-snail-trouble"]?.doneAt).toBeUndefined();
    await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "more-snail-trouble" });
    const mine = await anna.query(api.plains.mine, {});
    expect(mine?.quests["more-snail-trouble"]?.doneAt).toBe(Date.now());
    expect(mine).toMatchObject(settledProgress({ level: 1, exp: 24 + 40 + 8 + questExp("snail-trouble") + questExp("more-snail-trouble") }));
    const ledger = await t.run(async (ctx) => await ctx.db.query("coinLedger").collect());
    expect(ledger.filter((row) => row.kind === "quest").map((row) => [row.delta, row.item])).toEqual([]);
  });

  test("claiming a quest whose EXP levels you up fills your HP", async () => {
    const { t, anna, userId, save } = await inThePlains();
    await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" });
    await save({ ...claim(1, { exp: 24, kills: 12 }), killsBy: { "green-snail": 7, sprout: 3, "blue-snail": 2 }, hp: 9 });
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { exp: expToNext(1) - questExp("snail-trouble") });
    });
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "plains1", quest: "snail-trouble" })).toMatchObject({ level: 2, exp: 0, levelled: true });
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ level: 2 });
    expect(await t.query(internal.plains.joinFor, { userId, map: "plains1" })).toMatchObject({ hp: maxHp(2) });
  });

  test("accepting from an app that shows the saved goal keeps the old goal out of it", async () => {
    const { anna } = await inThePlains();
    const newer = await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble", showsSavedGoal: true });
    expect(newer).toMatchObject({ goal: QUESTS["snail-trouble"].goal });
    expect(newer).not.toHaveProperty("oldGoal");
    const other = await inThePlains();
    expect(await other.anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" })).toMatchObject({ oldGoal: true });
  });

  test("in The Plains 2, a quest counts only its own monster's kills", async () => {
    const { t, anna, save } = await inThePlains();
    await reachLevel(t, ANNA, 3);
    expect(await anna.mutation(api.world.travel, { to: "plains2" })).toMatchObject({ ok: true, place: "plains2" });
    await anna.mutation(api.plains.acceptQuest, { quest: "feeling-blue" });
    later(60_000);
    await save({ map: "plains2", batch: 1, exp: 23, kills: 4, killsBy: { "blue-snail": 3, hedgehog: 1 }, unseen: [], spoils: {}, died: false });
    expect((await anna.query(api.plains.mine, {}))?.quests["feeling-blue"]).toMatchObject({ kills: 3 });
  });

  test.each<{ quest: QuestId; map: PlainsMap; level: number; counted: Claim["killsBy"]; other: Claim["killsBy"]; pays: number }>([
    { quest: "oh-deer", map: "highlands1", level: 18, counted: { snake: 9, deer: 3, bagpipe: 3 }, other: { hawk: 1 }, pays: 2880 },
    { quest: "bats-in-the-belfry", map: "ruins1", level: 23, counted: { hawk: 7, bat: 3, haggis: 2 }, other: { mummy: 1 }, pays: 4695 },
    { quest: "old-goats", map: "mountains1", level: 35, counted: { "blossom-hare": 8, "mountain-goat": 3, ptarmigan: 3 }, other: { eagle: 1 }, pays: 10970 },
    { quest: "pinch-and-oink", map: "beach1", level: 13, counted: { crab: 10, pig: 5 }, other: { lobster: 1 }, pays: 1595 },
  ])("$quest in $map counts its own monsters, not another, and pays $pays EXP and no coins at the signpost", async ({ quest, map, level, counted, other, pays }) => {
    const { t, anna, userId, save } = await inThePlains();
    await reachLevel(t, ANNA, level);
    expect(await anna.mutation(api.world.travel, { to: map, teleport: true })).toMatchObject({ ok: true, place: map });
    await anna.mutation(api.plains.acceptQuest, { quest });
    later(60_000);
    await save({ map, batch: 1, exp: 300, kills: 16, killsBy: { ...counted, ...other }, spoils: {}, died: false });
    const saved = (await anna.query(api.plains.mine, {}))?.quests[quest];
    expect(saved?.progress ?? saved?.killsBy).toEqual(counted);
    const balanceBefore = (await anna.query(api.coins.mine, {}))?.balance ?? 0;
    expect(questExp(quest)).toBe(pays);
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map, quest })).toMatchObject({ coins: 0, expGained: pays });
    expect((await anna.query(api.coins.mine, {}))?.balance).toBe(balanceBefore);
  });

  test("Sting operation in The Desert 1 pays its coin once, and the ledger says what for", async () => {
    const { t, anna, userId, save } = await inThePlains();
    await reachLevel(t, ANNA, 47);
    expect(await anna.mutation(api.world.travel, { to: "desert1", teleport: true })).toMatchObject({ ok: true, place: "desert1" });
    await anna.mutation(api.plains.acceptQuest, { quest: "sting-operation" });
    later(60_000);
    await save({ map: "desert1", batch: 1, exp: 4000, kills: 15, killsBy: { scorpion: 9, antlion: 3, tumbleweed: 3 }, spoils: {}, died: false });
    const balanceBefore = (await anna.query(api.coins.mine, {}))?.balance ?? 0;
    const claimed = await t.mutation(internal.plains.claimQuestFor, { userId, map: "desert1", quest: "sting-operation" });
    expect(claimed).toMatchObject({ coins: 1, expGained: questExp("sting-operation") });
    expect(await t.mutation(internal.plains.claimQuestFor, { userId, map: "desert1", quest: "sting-operation" })).toBeNull();
    expect((await anna.query(api.coins.mine, {}))?.balance).toBe(balanceBefore + 1);
    const ledger = await t.run(async (ctx) => await ctx.db.query("coinLedger").collect());
    expect(ledger.filter((row) => row.kind === "quest").map((row) => [row.delta, row.item])).toEqual([[1, "sting-operation"]]);
  });

  test("a quest is taken only in its own map: not from the Garden, and not from another map", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.world.join, {});
    await expect(anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" })).rejects.toThrow(/signpost in The Plains 1/);
    await anna.mutation(api.world.travel, { to: "plains1" });
    await expect(anna.mutation(api.plains.acceptQuest, { quest: "feeling-blue" })).rejects.toThrow(/signpost in The Plains 2/);
  });

  test("accepting before your first fight makes your progress row", async () => {
    const { anna } = await inThePlains();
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
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, PLAINS.plains1.start, start, undefined, { "red-potion": 99 }));
    let pending: Pending = NOTHING_PENDING;
    let lastSaveAt = start;
    let batch = 0;
    const STUCK_MS = 4000;
    const DETOUR_MS = 1500;
    let closest = Infinity;
    let closerAt = start;
    let detourUntil = 0;
    let detourTo = { x: 0, z: 0 };
    let detourSide = 1;
    let level = 1;
    let exp = 0;
    const tick = STEP_MS;
    for (let at = start + tick; at <= start + minutes * 60_000; at += tick) {
      const me = field.fighters.me;
      if (me.dead) throw new Error(`died at ${(at - start) / 60000} min, level ${me.level}`);
      const target = nearest(field);
      const gap = target ? Math.hypot(target.x - me.x, target.z - me.z) : 0;
      if (me.hp < 24) askDrink(field, "me", "red-potion");
      if (gap <= 1.4 || gap < closest - 0.05) {
        closest = gap <= 1.4 ? Infinity : gap;
        closerAt = at;
      }
      if (target && at - closerAt > STUCK_MS) {
        detourSide = -detourSide;
        detourTo = { x: me.x + (detourSide * (target.z - me.z) * 2.5) / gap, z: me.z - (detourSide * (target.x - me.x) * 2.5) / gap };
        detourUntil = at + DETOUR_MS;
        closest = Infinity;
        closerAt = at;
      }
      const stopAt = at < detourUntil ? detourTo : target && gap > 1.4 ? { x: target.x + ((me.x - target.x) / gap) * 1.2, z: target.z + ((me.z - target.z) / gap) * 1.2 } : null;
      if (target && !stopAt) me.heading = Math.atan2(target.x - me.x, target.z - me.z);
      me.input = { stick: null, walkTo: stopAt, attack: !stopAt };
      pending = pendingAfter(pending, advance(field, at), "me");
      if (!saveDue(pending, lastSaveAt, at)) continue;
      vi.setSystemTime(at);
      batch += 1;
      const saved = await saveOrThrow(save, { map: "plains1", batch, exp: pending.exp, kills: pending.kills, spoils: pending.spoils, potions: pending.potions, died: pending.died });
      writes.saves += 1;
      level = saved.level;
      exp = saved.exp;
      pending = NOTHING_PENDING;
      lastSaveAt = at;
    }
    vi.setSystemTime(start + minutes * 60_000 + STEP_MS);
    if (pending.kills > 0) {
      batch += 1;
      const saved = await saveOrThrow(save, { map: "plains1", batch, exp: pending.exp, kills: pending.kills, spoils: pending.spoils, potions: pending.potions, died: pending.died });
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
    expect(me.level).toBeGreaterThanOrEqual(6);
    const perMinute = (writes.saves + writes.travel) / minutes;
    // 1.2 until mini bosses (24 Dec 2026): they drop gear more often, and a piece of gear is saved at once.
    expect(perMinute).toBeLessThanOrEqual(1.25);
    expect(writes.saves).toBeGreaterThanOrEqual(minutes * 0.8);
    expect(await profileRow(t)).toMatchObject({ level: me.level, exp: me.exp, batch });
    expect(CHECKPOINT_MS).toBe(60_000);
  }, 120_000);
});

describe("another fighter's card", () => {
  const BEN = "ben@sow.org.au";

  test("someone in the same map sees their level, kills, quests and skills, and who they are in the World", async () => {
    const { t, anna, save, userId: annaId } = await inThePlains();
    await saveOrThrow(save, claim(1, { exp: 30, kills: 4 }));
    await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" });
    const ben = asUser(t, BEN);
    await ben.mutation(api.world.join, {});
    await ben.mutation(api.world.travel, { to: "plains1" });
    const card = await ben.query(api.plains.fighterCard, { fighter: annaId });
    const annaMember = await t.run(async (ctx) => await ctx.db.query("worldMembers").withIndex("by_email", (q) => q.eq("email", ANNA)).first());
    const mine = await anna.query(api.plains.mine, {});
    expect(card).toEqual({ memberId: annaMember?._id, level: mine?.level, kills: 4, questsDone: 0, skills: [] });
  });

  test("nobody outside that map sees it, and a made-up id shows nothing", async () => {
    const { t, userId: annaId } = await inThePlains();
    const ben = asUser(t, BEN);
    await ben.mutation(api.world.join, {});
    expect(await ben.query(api.plains.fighterCard, { fighter: annaId })).toBeNull();
    await ben.mutation(api.world.travel, { to: "plains1" });
    expect(await ben.query(api.plains.fighterCard, { fighter: "not-a-user" })).toBeNull();
    expect(await t.query(api.plains.fighterCard, { fighter: annaId })).toBeNull();
  });
});

describe("classes: setJobFor and resetJob", () => {
  const BEN = "ben@sow.org.au";

  test("setJobFor refuses below Lv. 10, sets job/jobSince/jobSkills at Lv. 10+, and refuses once classed", async () => {
    const { t, anna, save, userId: annaId } = await inThePlains();
    await expect(t.mutation(internal.plains.setJobFor, { email: ANNA, job: "mage" })).rejects.toThrow(/Lv\. 10/);
    await saveOrThrow(save, claim(1, { exp: 2, kills: 1 }));
    await expect(t.mutation(internal.plains.setJobFor, { email: ANNA, job: "mage" })).rejects.toThrow(/Lv\. 10/);
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 10, exp: 50 });
    });
    const beforeSet = Date.now();
    const set = await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "warrior" });
    expect(set.job).toBe("warrior");
    expect(set.jobSince).toBeGreaterThanOrEqual(beforeSet);
    await expect(t.mutation(internal.plains.setJobFor, { email: ANNA, job: "mage" })).rejects.toThrow(/already have a class/);
    expect(await anna.query(api.plains.mine, {})).toMatchObject({ level: 10, exp: 50, job: "warrior", jobSkills: [], jobSince: set.jobSince });
    expect(await t.query(internal.plains.joinFor, { userId: annaId, map: "plains1" })).toMatchObject({
      level: 10,
      job: "warrior",
      jobSkills: [],
      jobSince: set.jobSince,
      hp: maxHp(10, "warrior"),
    });
    expect(await t.mutation(internal.plains.admitFor, { userId: annaId, map: "plains1" })).toMatchObject({
      level: 10,
      job: "warrior",
      jobSkills: [],
      jobSince: set.jobSince,
      hp: maxHp(10, "warrior"),
    });
    const ben = asUser(t, BEN);
    await ben.mutation(api.world.join, {});
    await ben.mutation(api.world.travel, { to: "plains1" });
    expect(await ben.query(api.plains.fighterCard, { fighter: annaId })).toMatchObject({
      level: 10,
      job: "warrior",
      jobSkills: [],
      jobSince: set.jobSince,
    });
  });

  test("resetJob refuses away from Wilfred, without a class, or with too few coins", async () => {
    const { t, anna, save } = await inThePlains();
    await saveOrThrow(save, claim(1, { exp: 2, kills: 1 }));
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 10, exp: 0 });
    });
    await expect(anna.mutation(api.plains.resetJob, {})).rejects.toThrow(/Wilfred/);
    await anna.mutation(api.world.travel, { to: "garden" });
    await expect(anna.mutation(api.plains.resetJob, {})).rejects.toThrow(/don't have a class/);
    await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "rogue" });
    await expect(anna.mutation(api.plains.resetJob, {})).rejects.toThrow(`You need ${JOB_RESET_COINS - START_COINS} more SOW coins.`);
  });

  test("equippedAfterJobReset strips class-only gear back to starter sword / empty slots and keeps shared gear", () => {
    const catalogue: GearCatalogue = {
      ...GEAR,
      "oak-bow": { slot: "sword", name: "Oak bow", level: 10, price: 80, tier: 3, damage: { min: 22, max: 28 }, job: "archer" },
      "archer-hood": { slot: "helmet", name: "Archer hood", level: 10, price: 40, tier: 3, defence: 4, job: "archer" },
    };
    const owned = { "oak-bow": 1, "archer-hood": 1, "steel-plate": 1 };
    expect(equippedAfterJobReset({ sword: "oak-bow", helmet: "archer-hood", body: "steel-plate" }, owned, 12, catalogue)).toEqual({
      sword: "starter-sword",
      body: "steel-plate",
    });
    expect(owned).toEqual({ "oak-bow": 1, "archer-hood": 1, "steel-plate": 1 });
    expect(equippedAfterJobReset(undefined, owned, 12, catalogue)).toBeUndefined();
  });

  test("resetJob keeps level/EXP, clears job fields, keeps shared gear, clamps HP and logs job-reset", async () => {
    const { t, anna, save } = await inThePlains();
    await saveOrThrow(save, claim(1, { exp: 2, kills: 1 }));
    await anna.mutation(api.world.travel, { to: "garden" });
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) {
        await ctx.db.patch("plainsProfiles", row._id, {
          level: 12,
          exp: 345,
          gear: { "steel-sword": 1, "steel-plate": 1 },
        });
      }
    });
    await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "archer" });
    await anna.mutation(api.plains.equip, { slot: "sword", item: "steel-sword" });
    await anna.mutation(api.plains.equip, { slot: "body", item: "steel-plate" });
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { jobSkills: [{ id: "phantom-arrow", level: 3 }], jobUpgrades: [{ id: "tripleclaw", level: 2 }], hp: 100, combat: { readyAt: { doubleshot: Date.now() + 60_000 }, ult: 0.8 } });
      const wallet = await ctx.db.query("worldWallets").withIndex("by_email", (q) => q.eq("email", ANNA)).unique();
      if (wallet) await ctx.db.patch("worldWallets", wallet._id, { balance: 450 });
      else await ctx.db.insert("worldWallets", { email: ANNA, balance: 450, earnedDay: "2026-12-05", earnedToday: 0, items: {}, wallpapers: [] });
    });

    const res = await anna.mutation(api.plains.resetJob, {});
    expect(res).toEqual({ balance: 250, coins: -JOB_RESET_COINS });
    const afterRow = await profileRow(t);
    expect(afterRow).toMatchObject({
      level: 12,
      exp: 345,
      gear: { "steel-sword": 1, "steel-plate": 1 },
      equipped: { sword: "steel-sword", body: "steel-plate" },
      hp: 100,
    });
    expect(afterRow?.job).toBeUndefined();
    expect(afterRow?.jobSkills).toBeUndefined();
    // The reset is the one way back from a path: the upgrade goes with the class.
    expect(afterRow?.jobUpgrades).toBeUndefined();
    expect(afterRow?.jobSince).toBeUndefined();
    expect(afterRow?.combat?.ult).toBeUndefined();
    expect(afterRow?.combat?.readyAt).toHaveProperty("doubleshot");
    expect(jobPoints(afterRow?.level ?? 0)).toBe(5);
    const mine = await anna.query(api.plains.mine, {});
    expect(mine?.job).toBeUndefined();
    expect(mine?.jobSkills).toBeUndefined();
    expect(mine?.equipped).toEqual({ sword: "steel-sword", helmet: null, body: "steel-plate" });

    await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "warrior" });
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { hp: 190 });
    });
    await anna.mutation(api.plains.resetJob, {});
    expect((await profileRow(t))?.hp).toBeUndefined();

    const ledger = await t.run(async (ctx) =>
      (await ctx.db.query("coinLedger").withIndex("by_email_and_at", (q) => q.eq("email", ANNA)).collect()).filter((r) => r.kind === "job-reset"),
    );
    expect(ledger).toMatchObject([
      { email: ANNA, delta: -JOB_RESET_COINS, kind: "job-reset", item: "archer" },
      { email: ANNA, delta: -JOB_RESET_COINS, kind: "job-reset", item: "warrior" },
    ]);
  });

  test("resetJob and setJobFor keep full HP full, preserve fountain ticks in progress, and keep future restSince", async () => {
    const { t, anna, save } = await inThePlains();
    await saveOrThrow(save, claim(1, { exp: 2, kills: 1 }));
    await anna.mutation(api.world.travel, { to: "garden" });
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { level: 10, exp: 0 });
      const wallet = await ctx.db.query("worldWallets").withIndex("by_email", (q) => q.eq("email", ANNA)).unique();
      if (wallet) await ctx.db.patch("worldWallets", wallet._id, { balance: 2000 });
      else await ctx.db.insert("worldWallets", { email: ANNA, balance: 2000, earnedDay: "2026-12-05", earnedToday: 0, items: {}, wallpapers: [] });
    });

    await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "mage" });
    expect((await profileRow(t))?.hp).toBeUndefined();
    await anna.mutation(api.plains.resetJob, {});
    const afterFullMageReset = await profileRow(t);
    expect(afterFullMageReset?.hp).toBeUndefined();
    expect(afterFullMageReset?.restSince).toBeUndefined();

    const now = Date.now();
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { hp: 130, restSince: now - FOUNTAIN_EVERY_MS });
    });
    await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "warrior" });
    const afterHealedToFull = await profileRow(t);
    expect(afterHealedToFull?.hp).toBeUndefined();
    expect(afterHealedToFull?.restSince).toBeUndefined();

    const midTick = Date.now() - 4000;
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { hp: 60, restSince: midTick - FOUNTAIN_EVERY_MS });
    });
    await anna.mutation(api.plains.resetJob, {});
    const afterResetMidTick = await profileRow(t);
    expect(afterResetMidTick?.hp).toBe(60 + healPerTick(maxHp(10, "warrior")));
    expect(afterResetMidTick?.restSince).toBe(midTick);

    const walkingArrival = Date.now() + 5000;
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { hp: 80, restSince: walkingArrival });
    });
    await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "warrior" });
    const afterSetWalking = await profileRow(t);
    expect(afterSetWalking?.hp).toBe(80);
    expect(afterSetWalking?.restSince).toBe(walkingArrival);

    await anna.mutation(api.plains.resetJob, {});
    const afterResetWalking = await profileRow(t);
    expect(afterResetWalking?.hp).toBe(80);
    expect(afterResetWalking?.restSince).toBe(walkingArrival);

    const setMidTick = Date.now() - 3000;
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { hp: 80, restSince: setMidTick });
    });
    await t.mutation(internal.plains.setJobFor, { email: ANNA, job: "mage" });
    const afterSetMidTick = await profileRow(t);
    expect(afterSetMidTick?.hp).toBe(80);
    expect(afterSetMidTick?.restSince).toBe(setMidTick);

    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { hp: 100, restSince: Date.now() - 2 * FOUNTAIN_EVERY_MS });
    });
    await anna.mutation(api.plains.resetJob, {});
    const afterMageHealedReset = await profileRow(t);
    expect(afterMageHealedReset?.hp).toBeUndefined();
    expect(afterMageHealedReset?.restSince).toBeUndefined();
  });
});

describe("someone's fighter on their World profile", () => {
  const BEN = "ben@sow.org.au";
  const bensRow = (extra: Partial<Doc<"plainsProfiles">> = {}) => ({
    email: BEN, level: 1, exp: 0, kills: 0, deaths: 0, spoils: {}, batch: 0, credit: 0, creditAt: PINNED_NOW, savedAt: PINNED_NOW, ...extra,
  });

  test("someone offline, by staff profile: their saved level and what they wear, only what they own and may wear", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.world.join, {});
    const ben = await t.run(async (ctx) => {
      await ctx.db.insert("plainsProfiles", bensRow({ level: 6, exp: 10, gear: { "iron-sword": 1, "bronze-mail": 1 }, equipped: { sword: "iron-sword", body: "bronze-mail", helmet: "steel-helmet" } }));
      return await ctx.db.insert("staffProfiles", { email: BEN, name: "Ben", year: currentStaffYear() });
    });
    expect(await anna.query(api.plains.fighterOf, { profileId: ben })).toEqual({ entered: true, level: 6, equipped: { sword: "iron-sword", helmet: null, body: "bronze-mail" } });
  });

  test("a class weapon shows only to an app that knows classes; older apps see the Starter sword", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.world.join, {});
    const ben = await t.run(async (ctx) => {
      await ctx.db.insert("plainsProfiles", bensRow({ level: 12, job: "archer", gear: { "apprentice-bow": 1 }, equipped: { sword: "apprentice-bow" } }));
      return await ctx.db.insert("staffProfiles", { email: BEN, name: "Ben", year: currentStaffYear() });
    });
    expect(await anna.query(api.plains.fighterOf, { profileId: ben, appVersion: CLASS_MIN_APP_VERSION })).toMatchObject({ job: "archer", equipped: { sword: "apprentice-bow" } });
    expect(await anna.query(api.plains.fighterOf, { profileId: ben, appVersion: "2.15.9" })).toEqual({ entered: true, level: 12, equipped: { sword: "starter-sword", helmet: null, body: null } });
    expect(await anna.query(api.plains.fighterOf, { profileId: ben })).toEqual({ entered: true, level: 12, equipped: { sword: "starter-sword", helmet: null, body: null } });
  });

  test("someone in the World by member id; someone who has never been in the fields says so, even with a quest taken", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.world.join, {});
    const ben = asUser(t, BEN);
    await ben.mutation(api.world.join, {});
    const benMember = await t.run(async (ctx) => (await ctx.db.query("worldMembers").withIndex("by_email", (q) => q.eq("email", BEN)).first())?._id);
    if (!benMember) throw new Error("Ben isn't in the World");
    expect(await anna.query(api.plains.fighterOf, { memberId: benMember })).toEqual({ entered: false });
    await t.run(async (ctx) => await ctx.db.insert("plainsProfiles", bensRow({ quests: { "snail-trouble": { kills: 0, acceptedAt: PINNED_NOW } } })));
    expect(await anna.query(api.plains.fighterOf, { memberId: benMember })).toEqual({ entered: false });
    await t.run(async (ctx) => {
      const row = await ctx.db.query("plainsProfiles").withIndex("by_email", (q) => q.eq("email", BEN)).unique();
      if (row) await ctx.db.patch("plainsProfiles", row._id, { visits: [{ visit: 1, batch: 0, map: "plains1", at: PINNED_NOW }] });
    });
    expect(await anna.query(api.plains.fighterOf, { memberId: benMember })).toEqual({ entered: true, level: 1, equipped: { sword: "starter-sword", helmet: null, body: null } });
  });

  test("nothing for yourself, signed out, no one named, or across a block", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.world.join, {});
    const ben = asUser(t, BEN);
    await ben.mutation(api.world.join, {});
    const members = await t.run(async (ctx) => await ctx.db.query("worldMembers").collect());
    const annaMember = members.find((m) => m.email === ANNA)?._id;
    const benMember = members.find((m) => m.email === BEN)?._id;
    if (!annaMember || !benMember) throw new Error("both should be in the World");
    await t.run(async (ctx) => await ctx.db.insert("plainsProfiles", bensRow({ kills: 3 })));
    expect(await anna.query(api.plains.fighterOf, { memberId: benMember })).toMatchObject({ entered: true });
    expect(await anna.query(api.plains.fighterOf, { memberId: annaMember })).toBeNull();
    expect(await t.query(api.plains.fighterOf, { memberId: benMember })).toBeNull();
    expect(await anna.query(api.plains.fighterOf, {})).toBeNull();
    await ben.mutation(api.world.block, { memberId: annaMember });
    expect(await anna.query(api.plains.fighterOf, { memberId: benMember })).toBeNull();
  });
});

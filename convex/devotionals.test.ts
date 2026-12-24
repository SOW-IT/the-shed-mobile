import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { asUser, newConvex, PINNED_NOW } from "../test/convexFixture";
import { linkUserProfiles } from "./userLink";
import { shiftDay } from "../shared/calendar";
import { latestDevotionalDate } from "../shared/devotionals";

const ANNA = "anna@sow.org.au";
const BEN = "ben@sow.org.au";
const TOMORROW = shiftDay(latestDevotionalDate(PINNED_NOW), 1);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("devotionals", () => {
  test("requires authentication", async () => {
    const t = newConvex();
    await expect(t.query(api.devotionals.byDate, { date: "2026-11-20" })).rejects.toThrow(/sign in/);
    await expect(t.query(api.devotionals.byMonth, { year: 2026, month: 11 })).rejects.toThrow(/sign in/);
    await expect(
      t.mutation(api.devotionals.save, {
        date: "2026-11-20",
        passage: "Psalm 23",
        notes: "",
        prayerPoints: "",
        base: null,
      })
    ).rejects.toThrow(/sign in/);
  });

  test("saves, updates, formats passages, deletes when cleared, and stays private per owner", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    const ben = asUser(t, BEN);

    const saved = await anna.mutation(api.devotionals.save, {
      date: "2026-11-20",
      passage: "ps 23",
      notes: "The Lord is my shepherd.",
      prayerPoints: "Rest and trust.",
      base: null,
    });
    expect(saved).toMatchObject({ date: "2026-11-20", passage: "Psalm 23", deleted: false });

    const fetched = await anna.query(api.devotionals.byDate, { date: "2026-11-20" });
    expect(fetched).toMatchObject({
      date: "2026-11-20",
      passage: "Psalm 23",
      notes: "The Lord is my shepherd.",
      prayerPoints: "Rest and trust.",
    });
    expect(await ben.query(api.devotionals.byDate, { date: "2026-11-20" })).toBeNull();
    expect(await anna.query(api.devotionals.byDate, { date: "not-a-date" })).toBeNull();

    const updated = await anna.mutation(api.devotionals.save, {
      date: "2026-11-20",
      passage: "john 15:1-17",
      notes: "Abide in me.",
      prayerPoints: "Fruitfulness.",
      base: saved.status === "saved" ? saved.updatedAt : null,
    });
    expect(updated).toMatchObject({ date: "2026-11-20", passage: "John 15:1-17", deleted: false });

    const cleared = await anna.mutation(api.devotionals.save, {
      date: "2026-11-20",
      passage: "   ",
      notes: "",
      prayerPoints: "",
      base: updated.status === "saved" ? updated.updatedAt : null,
    });
    expect(cleared).toMatchObject({ date: "2026-11-20", passage: "", deleted: true });
    expect(await anna.query(api.devotionals.byDate, { date: "2026-11-20" })).toBeNull();

    const clearedAgain = await anna.mutation(api.devotionals.save, {
      date: "2026-11-19",
      passage: "",
      notes: "",
      prayerPoints: "",
      base: null,
    });
    expect(clearedAgain).toMatchObject({ status: "saved", deleted: true });
  });

  test("rejects future days, invalid dates, and invalid Bible references", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);

    await expect(
      anna.mutation(api.devotionals.save, {
        date: TOMORROW,
        passage: "Psalm 23",
        notes: "Tomorrow",
        prayerPoints: "",
        base: null,
      })
    ).rejects.toThrow(/Future days/);

    await expect(
      anna.mutation(api.devotionals.save, {
        date: "2026-02-30",
        passage: "Psalm 23",
        notes: "",
        prayerPoints: "",
        base: null,
      })
    ).rejects.toThrow(/Invalid date/);

    await expect(
      anna.mutation(api.devotionals.save, {
        date: "2026-11-20",
        passage: "John 3:99",
        notes: "",
        prayerPoints: "",
        base: null,
      })
    ).rejects.toThrow(/36 verses/);
  });

  test("pages by month and removes devotionals on account wipe", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    const ben = asUser(t, BEN);

    await anna.mutation(api.devotionals.save, {
      date: "2026-10-31",
      passage: "Genesis 1",
      notes: "Oct",
      prayerPoints: "",
      base: null,
    });
    await anna.mutation(api.devotionals.save, {
      date: "2026-11-01",
      passage: "Psalm 1",
      notes: "Nov 1",
      prayerPoints: "",
      base: null,
    });
    await anna.mutation(api.devotionals.save, {
      date: "2026-11-20",
      passage: "John 15:1-17",
      notes: "Nov 20",
      prayerPoints: "",
      base: null,
    });
    await ben.mutation(api.devotionals.save, {
      date: "2026-11-20",
      passage: "Romans 8",
      notes: "Ben",
      prayerPoints: "",
      base: null,
    });

    const nov = await anna.query(api.devotionals.byMonth, { year: 2026, month: 11 });
    expect(nov.map((r) => r.date)).toEqual(["2026-11-01", "2026-11-20"]);
    const oct = await anna.query(api.devotionals.byMonth, { year: 2026, month: 10 });
    expect(oct.map((r) => r.date)).toEqual(["2026-10-31"]);

    await expect(anna.query(api.devotionals.byMonth, { year: 2026, month: 13 })).rejects.toThrow(
      /Pick a valid month/
    );

    const userId = await t.run((ctx) => ctx.db.insert("users", { email: ANNA, name: "Anna" }));
    await t.mutation(internal.account.wipe, { userId });
    const remaining = await t.run((ctx) => ctx.db.query("devotionals").collect());
    expect(remaining.map((r) => r.email)).toEqual([BEN]);
  });

  test("lets someone in Sydney save today just after midnight, but not tomorrow", async () => {
    vi.setSystemTime(Date.UTC(2026, 10, 24, 13, 5));
    const t = newConvex();
    const anna = asUser(t, ANNA);
    const content = { passage: "Psalm 23", notes: "Just after midnight", prayerPoints: "", base: null };
    expect(await anna.mutation(api.devotionals.save, { date: "2026-11-25", ...content })).toMatchObject({
      status: "saved",
      date: "2026-11-25",
    });
    await expect(anna.mutation(api.devotionals.save, { date: "2026-11-26", ...content })).rejects.toThrow(
      /Future days/
    );
  });

  test("refuses a save based on an older copy, and accepts one that matches", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    const date = "2026-11-20";
    const first = await anna.mutation(api.devotionals.save, {
      date,
      passage: "Psalm 23",
      notes: "Phone",
      prayerPoints: "",
      base: null,
    });
    if (first.status !== "saved") throw new Error("expected a save");

    vi.setSystemTime(PINNED_NOW + 60_000);
    const fromLaptop = await anna.mutation(api.devotionals.save, {
      date,
      passage: "Psalm 23",
      notes: "Laptop",
      prayerPoints: "",
      base: first.updatedAt,
    });
    expect(fromLaptop).toMatchObject({ status: "saved", updatedAt: PINNED_NOW + 60_000 });

    const stalePhone = await anna.mutation(api.devotionals.save, {
      date,
      passage: "Psalm 23",
      notes: "Phone again",
      prayerPoints: "",
      base: first.updatedAt,
    });
    expect(stalePhone).toEqual({ status: "conflict", date });
    expect(await anna.query(api.devotionals.byDate, { date })).toMatchObject({ notes: "Laptop" });

    const offlineNew = await anna.mutation(api.devotionals.save, {
      date,
      passage: "",
      notes: "",
      prayerPoints: "",
      base: null,
    });
    expect(offlineNew).toEqual({ status: "conflict", date });

    const sameText = await anna.mutation(api.devotionals.save, {
      date,
      passage: "ps 23",
      notes: "Laptop",
      prayerPoints: "",
      base: null,
    });
    expect(sameText).toMatchObject({ status: "saved", deleted: false, updatedAt: PINNED_NOW + 60_000 });
  });
});

describe("when someone's email changes", () => {
  const OLD = "anna.old@sow.org.au";
  const entry = (email: string, date: string, notes: string, passage = "Psalm 23") => ({
    email, date, passage, notes, prayerPoints: "", updatedAt: 1000,
  });
  type T = ReturnType<typeof newConvex>;
  const group = (t: T, ownerEmail: string, memberCount: number) =>
    t.run((ctx) =>
      ctx.db.insert("devotionalGroups", {
        name: "Advent", startDate: "2026-11-01", endDate: "2026-12-31", sharingLevel: "passage", ownerEmail, memberCount, createdAt: 1, updatedAt: 1,
      })
    );
  const signInAs = async (t: T, before: string, after: string) => {
    await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", { email: after, name: "Anna" });
      await ctx.db.insert("staffProfiles", { email: before, name: "Anna", year: 2026, userId });
      await linkUserProfiles(ctx, userId);
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(PINNED_NOW);
  });

  test("their devotionals, groups and sharing choice come with them, and nobody else's move", async () => {
    const t = newConvex();
    const days = Array.from({ length: 130 }, (_, i) => shiftDay("2026-06-01", i));
    const groupId = await group(t, OLD, 2);
    await t.run(async (ctx) => {
      for (const date of days) await ctx.db.insert("devotionals", entry(OLD, date, `Day ${date}`));
      await ctx.db.insert("devotionals", entry(BEN, days[0], "Ben's"));
      await ctx.db.insert("devotionalSharingSettings", { email: OLD, level: "count", updatedAt: 1 });
      await ctx.db.insert("devotionalReminderLogs", { email: OLD, date: days[0], sentAt: 1 });
      await ctx.db.insert("devotionalGroupMembers", { groupId, email: OLD, status: "member", invitedAt: 1, sharingLevel: "count" });
      await ctx.db.insert("devotionalGroupMembers", { groupId, email: BEN, status: "member", invitedAt: 1 });
    });

    await signInAs(t, OLD, ANNA);

    const anna = asUser(t, ANNA);
    expect(await anna.query(api.devotionals.byDate, { date: days[0] })).toMatchObject({ notes: `Day ${days[0]}`, updatedAt: 1000 });
    expect(await anna.query(api.devotionals.byDate, { date: days[129] })).not.toBeNull();
    expect(await asUser(t, BEN).query(api.devotionals.byDate, { date: days[0] })).toMatchObject({ notes: "Ben's" });
    await t.run(async (ctx) => {
      expect(JSON.stringify([
        await ctx.db.query("devotionals").take(200),
        await ctx.db.query("devotionalSharingSettings").take(10),
        await ctx.db.query("devotionalReminderLogs").take(10),
        await ctx.db.query("devotionalGroups").take(10),
        await ctx.db.query("devotionalGroupMembers").take(10),
      ])).not.toContain(OLD);
      expect(await ctx.db.get("devotionalGroups", groupId)).toMatchObject({ ownerEmail: ANNA, memberCount: 2 });
      expect(await ctx.db.query("devotionalSharingSettings").first()).toMatchObject({ email: ANNA, level: "count" });
    });
  });

  test("where both emails were used, no words are lost and nothing is shared more widely", async () => {
    const t = newConvex();
    const groupId = await group(t, BEN, 3);
    await t.run(async (ctx) => {
      await ctx.db.insert("devotionals", entry(OLD, "2026-11-20", "From before", ""));
      await ctx.db.insert("devotionals", entry(ANNA, "2026-11-20", "From after", "John 1"));
      await ctx.db.insert("devotionals", entry(OLD, "2026-11-22", "Shepherd"));
      await ctx.db.insert("devotionals", entry(ANNA, "2026-11-22", "Word", "John 1"));
      await ctx.db.insert("devotionals", entry(OLD, "2026-11-21", "Same"));
      await ctx.db.insert("devotionals", entry(ANNA, "2026-11-21", "Same"));
      await ctx.db.insert("devotionalSharingSettings", { email: OLD, level: "count", updatedAt: 1 });
      await ctx.db.insert("devotionalSharingSettings", { email: ANNA, level: "everything", updatedAt: 1 });
      for (const email of [OLD, ANNA, BEN]) {
        await ctx.db.insert("devotionalGroupMembers", { groupId, email, status: "member", invitedAt: 1, sharingLevel: email === OLD ? "count" : "passage" });
      }
    });

    await signInAs(t, OLD, ANNA);

    const anna = asUser(t, ANNA);
    expect(await anna.query(api.devotionals.byDate, { date: "2026-11-20" })).toMatchObject({ passage: "John 1", notes: "From before\n\nFrom after" });
    expect(await anna.query(api.devotionals.byDate, { date: "2026-11-21" })).toMatchObject({ notes: "Same" });
    expect(await anna.query(api.devotionals.byDate, { date: "2026-11-22" })).toMatchObject({ passage: "John 1", notes: "Psalm 23\nShepherd\n\nWord" });
    await t.run(async (ctx) => {
      expect((await ctx.db.query("devotionalSharingSettings").take(10)).map((row) => [row.email, row.level])).toEqual([[ANNA, "count"]]);
      expect((await ctx.db.query("devotionalGroupMembers").take(10)).map((row) => [row.email, row.sharingLevel])).toEqual([[ANNA, "count"], [BEN, "passage"]]);
      expect(await ctx.db.get("devotionalGroups", groupId)).toMatchObject({ memberCount: 2 });
    });
  });

  test("someone who still has an account under the old address keeps their devotionals", async () => {
    const t = newConvex();
    const LEGACY = "sam.lee@sowaustralia.com";
    const SAM = "sam.lee@sow.org.au";
    await t.run(async (ctx) => {
      await ctx.db.insert("users", { email: LEGACY, name: "Sam Lee" });
      await ctx.db.insert("devotionals", entry(LEGACY, "2026-11-20", "Private"));
      await ctx.db.insert("staffProfiles", { email: LEGACY, name: "Sam Lee", year: 2026 });
      await linkUserProfiles(ctx, await ctx.db.insert("users", { email: SAM, name: "Sam Lee" }));
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(await asUser(t, SAM).query(api.devotionals.byDate, { date: "2026-11-20" })).toBeNull();
    expect(await asUser(t, LEGACY).query(api.devotionals.byDate, { date: "2026-11-20" })).toMatchObject({ notes: "Private" });
  });

  test("nothing moves where two accounts have the new address", async () => {
    const t = newConvex();
    await t.run(async (ctx) => {
      await ctx.db.insert("users", { email: ANNA, name: "Another Anna" });
      await ctx.db.insert("devotionals", entry(OLD, "2026-11-20", "From before"));
      await ctx.db.insert("devotionals", entry(ANNA, "2026-11-20", "Another Anna's"));
    });

    await signInAs(t, OLD, ANNA);

    expect(await asUser(t, ANNA).query(api.devotionals.byDate, { date: "2026-11-20" })).toMatchObject({ notes: "Another Anna's" });
    expect(await asUser(t, OLD).query(api.devotionals.byDate, { date: "2026-11-20" })).toMatchObject({ notes: "From before" });
  });

  test("a profile only matched by its name brings nobody's devotionals with it", async () => {
    const t = newConvex();
    const LEGACY = "sam.lee@sowaustralia.com";
    const SAM = "sam.lee@sow.org.au";
    await t.run(async (ctx) => {
      // Their account has moved on to another address, so none has the old one.
      await ctx.db.insert("users", { email: "samuel.lee@sow.org.au", name: "Samuel Lee" });
      await ctx.db.insert("devotionals", entry(LEGACY, "2026-11-20", "Private"));
      await ctx.db.insert("staffProfiles", { email: LEGACY, name: "Sam Lee", year: 2026 });
      await linkUserProfiles(ctx, await ctx.db.insert("users", { email: SAM, name: "Sam Lee" }));
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(await asUser(t, SAM).query(api.devotionals.byDate, { date: "2026-11-20" })).toBeNull();
  });

  test("a group they joined under one address and were only invited to under the other keeps them once, as a member", async () => {
    const t = newConvex();
    const joinedBefore = await group(t, BEN, 2);
    const joinedAfter = await group(t, BEN, 2);
    await t.run(async (ctx) => {
      const row = (groupId: typeof joinedBefore, email: string, status: "member" | "invited") =>
        ctx.db.insert("devotionalGroupMembers", { groupId, email, status, invitedAt: 1 });
      await row(joinedBefore, OLD, "member");
      await row(joinedBefore, ANNA, "invited");
      await row(joinedAfter, OLD, "invited");
      await row(joinedAfter, ANNA, "member");
      await ctx.db.insert("devotionalReminderLogs", { email: OLD, date: "2026-11-20", sentAt: 1 });
      await ctx.db.insert("devotionalReminderLogs", { email: ANNA, date: "2026-11-20", sentAt: 2 });
    });

    await signInAs(t, OLD, ANNA);

    await t.run(async (ctx) => {
      expect((await ctx.db.query("devotionalGroupMembers").take(10)).map((row) => [row.groupId, row.email, row.status])).toEqual([
        [joinedBefore, ANNA, "member"],
        [joinedAfter, ANNA, "member"],
      ]);
      expect(await ctx.db.get("devotionalGroups", joinedBefore)).toMatchObject({ memberCount: 2 });
      expect(await ctx.db.query("devotionalReminderLogs").take(10)).toMatchObject([{ email: ANNA, sentAt: 2 }]);
    });
  });
});

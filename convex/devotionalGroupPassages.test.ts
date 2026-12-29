import { beforeEach, describe, expect, test, vi } from "vitest";
import { asUser, newConvex } from "../test/convexFixture";
import { api } from "./_generated/api";

const [ANNA, BEN, CARA] = ["anna@sow.org.au", "ben@sow.org.au", "cara@gmail.com"];
const TODAY = "2026-11-25";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.UTC(2026, 10, 25, 2, 0));
});

const setup = async () => {
  const t = newConvex();
  await t.run(async (ctx) => {
    for (const email of [ANNA, BEN, CARA]) await ctx.db.insert("users", { email, name: email.split("@")[0] });
  });
  const [anna, ben, cara] = [asUser(t, ANNA), asUser(t, BEN), asUser(t, CARA)];
  const { groupId } = await anna.mutation(api.devotionalGroups.create, { name: "Vine", startDate: "2026-11-20", endDate: "2026-12-10", sharingLevel: "passage" });
  await anna.mutation(api.devotionalGroups.invite, { groupId, email: BEN });
  await ben.mutation(api.devotionalGroups.respondInvite, { groupId, accept: true });
  await anna.mutation(api.devotionalGroups.invite, { groupId, email: CARA });
  const set = (date: string, passage: string, who = anna) => who.mutation(api.devotionalGroupPassages.set, { groupId, date, passage });
  return { t, anna, ben, cara, groupId, set };
};

describe("a group's passage for a day", () => {
  test("the owner chooses it, changes it and removes it; members see it, and someone only invited doesn't", async () => {
    const { ben, cara, groupId, set } = await setup();
    const month = { groupId, year: 2026, month: 11 };
    await set(TODAY, "john 15:1-17");
    expect(await ben.query(api.devotionalGroupPassages.month, month)).toEqual({ [TODAY]: "John 15:1-17" });
    expect(await ben.query(api.devotionalGroupPassages.forMe, { date: TODAY })).toEqual([{ groupId, groupName: "Vine", passage: "John 15:1-17" }]);
    expect(await cara.query(api.devotionalGroupPassages.month, month)).toEqual({});
    expect(await cara.query(api.devotionalGroupPassages.forMe, { date: TODAY })).toEqual([]);
    await set(TODAY, "Psalm 23");
    expect(await ben.query(api.devotionalGroupPassages.month, month)).toEqual({ [TODAY]: "Psalm 23" });
    await set(TODAY, "");
    await set(TODAY, "");
    expect(await ben.query(api.devotionalGroupPassages.forMe, { date: TODAY })).toEqual([]);
  });

  test("only by the owner, for today or later, on one of the group's days, and one the Bible has", async () => {
    const { t, ben, groupId, set } = await setup();
    await expect(set(TODAY, "Psalm 23", ben)).rejects.toThrow(/Only the group owner/);
    await expect(set("2026-11-23", "Psalm 23")).rejects.toThrow(/today or a later day/);
    for (const day of ["2026-12-11", "soon"]) await expect(set(day, "Psalm 23")).rejects.toThrow(/start and end dates/);
    await expect(set(TODAY, "Hezekiah 3")).rejects.toThrow();
    await set("2026-12-01", "Psalm 23");
    expect(await ben.query(api.devotionalGroupPassages.month, { groupId, year: 2026, month: 12 })).toEqual({ "2026-12-01": "Psalm 23" });
    await expect(ben.query(api.devotionalGroupPassages.month, { groupId, year: 2026, month: 13 })).rejects.toThrow(/valid month/);
    expect(await ben.query(api.devotionalGroupPassages.forMe, { date: "soon" })).toEqual([]);
    await t.run((ctx) => ctx.db.patch("devotionalGroups", groupId, { endDate: "2026-11-30" }));
    expect(await ben.query(api.devotionalGroupPassages.forMe, { date: "2026-12-01" })).toEqual([]);
  });

  test("shows for a member with more ended groups than are read at once", async () => {
    const { t, ben, groupId, set } = await setup();
    await set(TODAY, "Psalm 23");
    await t.run(async (ctx) => {
      for (let n = 0; n < 120; n++) {
        await ctx.db.insert("devotionalGroupMembers", { groupId, email: BEN, status: "member", invitedAt: 0, groupEndDate: "2026-01-01" });
      }
    });
    expect(await ben.query(api.devotionalGroupPassages.forMe, { date: TODAY })).toHaveLength(1);
  });

  test("goes with the group", async () => {
    const { t, anna, groupId, set } = await setup();
    await set(TODAY, "Psalm 23");
    await anna.mutation(api.devotionalGroups.removeGroup, { groupId });
    expect(await t.run((ctx) => ctx.db.query("devotionalGroupPassages").collect())).toEqual([]);
    await expect(set(TODAY, "Psalm 23")).rejects.toThrow(/couldn't find that group/);
  });

  test("a group that hasn't started can start on another day", async () => {
    const { anna } = await setup();
    const { groupId } = await anna.mutation(api.devotionalGroups.create, { name: "Next", startDate: "2026-12-01", endDate: "2026-12-20", sharingLevel: "count" });
    await anna.mutation(api.devotionalGroups.update, { groupId, name: "Next", startDate: "2026-12-05", endDate: "2026-12-20", sharingLevel: "count" });
    expect(await anna.query(api.devotionalGroups.getGroup, { groupId, today: TODAY })).toMatchObject({ startDate: "2026-12-05" });
  });
});

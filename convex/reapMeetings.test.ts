import { describe, expect, test } from "vitest";
import { sydneyDayKey } from "../shared/calendar";
import { REAP_LIMITS } from "../shared/reapGroups";
import type { StudyPart } from "../shared/studies";
import { ADMIN, asUser, campusSetup, DAY, LEADER, memberOf, pinClock, STAFF, type T, USYD } from "../test/convexFixture";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

pinClock();

const account = async (t: T, email: string, name: string) => {
  const userId = await t.run((ctx) => ctx.db.insert("users", { email, name, emailVerificationTime: 1 }));
  return t.withIdentity({ subject: `${userId}|session`, issuer: "test" });
};
type Account = Awaited<ReturnType<typeof account>>;
const FIRST = { numItems: 20, cursor: null };
const today = () => sydneyDayKey(Date.now());

const parts: StudyPart[] = [
  { id: "p1", title: "The vine", blocks: [], files: [] },
  { id: "p2", title: "", blocks: [], files: [] },
];

const setup = async () => {
  const t = await campusSetup();
  const leader = await account(t, LEADER, "Lee Leader");
  const admin = await account(t, ADMIN, "Ada Admin");
  const studyId = await t.run(async (ctx) => {
    const id = await ctx.db.insert("studies", {
      title: "Abide",
      summary: "",
      status: "published",
      tagIds: [],
      partCount: 2,
      questionCount: 0,
      revision: 1,
      updatedBy: ADMIN,
      updatedAt: 0,
    });
    await ctx.db.insert("studyContents", { studyId: id, parts });
    return id;
  });
  const groupId = await leader.mutation(api.reapGroups.start, { name: "Monday", campus: USYD, studyId });
  const join = async (name: string, email?: string) => {
    const memberId = await asUser(t, ADMIN).mutation(api.attendanceMembers.create, { name, email });
    await t.run((ctx) => ctx.db.insert("reapGroupPeople", { groupId, memberId, status: "in", isLeader: false }));
    return memberId;
  };
  const [ann, bo] = [await join("Ann Lee", "ann@gmail.com"), await join("Bo Tan")];
  return { t, leader, admin, ann, bo, annAs: await account(t, "ann@gmail.com", "Ann Lee"), groupId, studyId, lee: await memberOf(t, LEADER) };
};
type Base = Awaited<ReturnType<typeof setup>>;

const met = (
  { leader, groupId }: Base,
  came: Id<"attendanceMembers">[],
  { date = today(), covered = null, meetingId = null, as = leader }: Partial<{ date: string; covered: { studyId: Id<"studies">; partId: string } | null; meetingId: Id<"reapMeetings"> | null; as: Account }> = {}
) => as.mutation(api.reapMeetings.save, { groupId, meetingId, date, covered, came });
const listed = async ({ groupId }: Base, who: Account) => (await who.query(api.reapMeetings.list, { groupId, paginationOpts: FIRST })).page;
const formOf = ({ leader, groupId }: Base, meetingId: Id<"reapMeetings"> | null = null) => leader.query(api.reapMeetings.form, { groupId, meetingId });
const tickedOn = async (base: Base, meetingId: Id<"reapMeetings">) => (await formOf(base, meetingId))?.people.filter(({ came }) => came).map(({ name }) => name);
const setParts = (t: T, next: StudyPart[]) =>
  t.run(async (ctx) => {
    for (const content of await ctx.db.query("studyContents").collect()) await ctx.db.patch("studyContents", content._id, { parts: next });
  });

describe("a group's meetings", () => {
  test("a leader adds one with the part it covered and who came, and everyone in the group sees it, newest first", async () => {
    const base = await setup();
    const { leader, annAs, ann, bo, lee, studyId } = base;
    const lastWeek = sydneyDayKey(Date.now() - 7 * DAY);
    await met(base, [ann, lee], { date: lastWeek, covered: { studyId, partId: "p1" } });
    await met(base, [bo]);
    const meetings = [
      { date: today(), study: null, part: null, came: 1 },
      { date: lastWeek, study: "Abide", part: "Part 1: The vine", came: 2 },
    ];
    for (const who of [leader, annAs]) expect(await listed(base, who)).toMatchObject(meetings);
  });

  test("the form lists the group's people and its studies' parts, and only a leader gets it", async () => {
    const base = await setup();
    expect(await formOf(base)).toMatchObject({
      date: null,
      covered: null,
      studies: [{ title: "Abide", parts: [{ partId: "p1", part: "Part 1: The vine" }, { partId: "p2", part: "Part 2" }] }],
      people: [{ name: "Ann Lee", came: false }, { name: "Bo Tan" }, { name: "leader" }],
    });
    expect(await base.annAs.query(api.reapMeetings.form, { groupId: base.groupId, meetingId: null })).toBeNull();
    await expect(met(base, [], { as: base.annAs })).rejects.toThrow(/Only leaders/);
  });

  test("changing one changes who came and keeps someone who has since left", async () => {
    const base = await setup();
    const { t, annAs, ann, bo, groupId } = base;
    const meetingId = await met(base, [ann, bo]);
    expect(await tickedOn(base, meetingId)).toEqual(["Ann Lee", "Bo Tan"]);
    await annAs.mutation(api.reapGroups.leave, { groupId });
    await met(base, [ann], { meetingId });
    expect(await tickedOn(base, meetingId)).toEqual(["Ann Lee"]);
    expect(await listed(base, base.leader)).toMatchObject([{ came: 1 }]);
    expect(await listed(base, annAs)).toEqual([]);
  });

  test("a form left open while someone it ticks is merged can't wipe their attendance", async () => {
    const base = await setup();
    const { t, ann, bo } = base;
    const meetingId = await met(base, [bo]);
    await asUser(t, ADMIN).mutation(api.attendanceMembers.merge, { removeId: bo, keep: { memberId: ann }, resolutions: { name: "keep" } });
    const gone = (await t.run((ctx) => ctx.db.get("attendanceMembers", bo))) === null ? bo : ann;
    await expect(met(base, [gone], { meetingId })).rejects.toThrow(/left the group or been merged/);
    expect(await tickedOn(base, meetingId)).toHaveLength(1);
  });

  test("renaming a part doesn't rewrite the meetings that covered it", async () => {
    const base = await setup();
    const covered = { studyId: base.studyId, partId: "p1" };
    const meetingId = await met(base, [], { covered });
    await setParts(base.t, [{ ...parts[0], title: "Fruit" }]);
    await met(base, [base.bo], { covered, meetingId });
    expect(await listed(base, base.leader)).toMatchObject([{ part: "Part 1: The vine", came: 1 }]);
  });

  test("a part since taken out of the study stays on its meeting, and can't be picked for another", async () => {
    const base = await setup();
    const covered = { studyId: base.studyId, partId: "p1" };
    const meetingId = await met(base, [], { covered });
    await setParts(base.t, [parts[1]]);
    expect((await formOf(base, meetingId))?.studies[0].parts).toEqual([{ partId: "p2", part: "Part 1" }, { partId: "p1", part: "Part 1: The vine" }]);
    await met(base, [base.bo], { covered, meetingId });
    expect(await listed(base, base.leader)).toMatchObject([{ part: "Part 1: The vine", came: 1 }]);
    await expect(met(base, [], { covered })).rejects.toThrow(/isn't in the study any more/);
    await base.t.run(async (ctx) => {
      for (const content of await ctx.db.query("studyContents").collect()) await ctx.db.delete("studyContents", content._id);
      await ctx.db.delete("studies", base.studyId);
    });
    expect((await formOf(base, meetingId))?.studies).toEqual([]);
    expect(await listed(base, base.leader)).toMatchObject([{ study: null, part: "Part 1: The vine" }]);
  });

  test("not on a day to come, a made-up day, in another group, or once the group has ended", async () => {
    const base = await setup();
    const { leader, groupId } = base;
    await expect(met(base, [], { date: sydneyDayKey(Date.now() + DAY) })).rejects.toThrow(/hasn't come yet/);
    await expect(met(base, [], { date: "2026-02-31" })).rejects.toThrow(/Pick the day/);
    const meetingId = await met(base, []);
    const other = await leader.mutation(api.reapGroups.start, { name: "Other", campus: null, studyId: null });
    await expect(leader.mutation(api.reapMeetings.save, { groupId: other, meetingId, date: today(), covered: null, came: [] })).rejects.toThrow(/was deleted/);
    expect(await leader.query(api.reapMeetings.form, { groupId: other, meetingId })).toBeNull();
    await leader.mutation(api.reapMeetings.remove, { groupId: other, meetingId });
    expect(await listed(base, leader)).toHaveLength(1);
    await leader.mutation(api.reapGroups.end, { groupId });
    await expect(met(base, [])).rejects.toThrow(/only be read/);
    expect(await listed(base, leader)).toHaveLength(1);
  });

  test("deleting one takes it off everyone's profile", async () => {
    const base = await setup();
    const meetingId = await met(base, [base.ann]);
    await base.leader.mutation(api.reapMeetings.remove, { groupId: base.groupId, meetingId });
    expect(await listed(base, base.leader)).toEqual([]);
    expect(await base.annAs.query(api.reapMeetings.ofMember, {})).toMatchObject([{ meetings: 0 }]);
  });
});

describe("a member's profile", () => {
  test("has their groups and how many meetings they came to, current ones first, for them and for leaders", async () => {
    const base = await setup();
    const { t, leader, annAs, ann, groupId } = base;
    for (const daysAgo of [0, 7]) await met(base, [ann], { date: sydneyDayKey(Date.now() - daysAgo * DAY) });
    const joinedLater = await leader.mutation(api.reapGroups.start, { name: "Zed", campus: null, studyId: null });
    await t.run(async (ctx) => {
      await ctx.db.insert("reapGroupPeople", { groupId: joinedLater, memberId: ann, status: "in", isLeader: false });
    });
    await annAs.mutation(api.reapGroups.leave, { groupId });
    const groups = [
      { name: "Zed", meetings: 0, inGroup: true, leads: false },
      { name: "Monday", meetings: 2, inGroup: false },
    ];
    expect(await annAs.query(api.reapMeetings.ofMember, {})).toMatchObject(groups);
    expect(await leader.query(api.reapMeetings.ofMember, { memberId: ann })).toMatchObject(groups);
    expect(await annAs.query(api.reapMeetings.ofMember, { memberId: base.bo })).toEqual([]);
    await t.run((ctx) => ctx.db.delete("reapGroups", groupId));
    expect(await annAs.query(api.reapMeetings.ofMember, {})).toHaveLength(1);
  });

  test("follows a merge, counting a meeting both came to once, and goes with a deleted member", async () => {
    const base = await setup();
    const { t, ann, bo } = base;
    const both = await met(base, [ann, bo]);
    const only = await met(base, [bo], { date: sydneyDayKey(Date.now() - DAY) });
    await asUser(t, ADMIN).mutation(api.attendanceMembers.merge, { removeId: bo, keep: { memberId: ann }, resolutions: { name: "keep" } });
    expect([await tickedOn(base, both), await tickedOn(base, only)]).toEqual([["Ann Lee"], ["Ann Lee"]]);
    expect((await listed(base, base.leader)).map(({ came }) => came)).toEqual([1, 1]);
    await t.run((ctx) => ctx.db.delete("reapMeetings", only));
    await asUser(t, ADMIN).mutation(api.attendanceMembers.remove, { memberId: ann });
    expect((await listed(base, base.leader)).map(({ came }) => came)).toEqual([0]);
  });
});

describe("what admins see", () => {
  test("every group by campus, with its leaders, people, study and attendance; nobody else does", async () => {
    const base = await setup();
    const { t, leader, admin, ann, groupId } = base;
    const staff = await account(t, STAFF, "Sam Staff");
    const nowhere = await staff.mutation(api.reapGroups.start, { name: "Anywhere", campus: null, studyId: null });
    await met(base, [base.bo, ann]);
    const all = async (who: Account) => (await who.query(api.reapAdmin.list, { paginationOpts: FIRST })).page;
    expect(await all(admin)).toEqual([
      { _id: nowhere, name: "Anywhere", campus: null, leaders: ["staff"], people: 1, study: null, lastMet: null, ended: false },
      { _id: groupId, name: "Monday", campus: "USYD", leaders: ["leader"], people: 3, study: "Abide", lastMet: today(), ended: false },
    ]);
    const meetings = (who: Account) => who.query(api.reapAdmin.meetings, { groupId, paginationOpts: FIRST });
    expect(await admin.query(api.reapAdmin.get, { groupId })).toMatchObject({ name: "Monday", study: "Abide", canTakeOver: false, people: [{ isLeader: true }, { name: "Ann Lee" }, { name: "Bo Tan" }] });
    expect(await admin.query(api.reapAdmin.get, { groupId: nowhere })).toMatchObject({ study: null });
    expect((await meetings(admin)).page).toMatchObject([{ came: 2, names: ["Ann Lee", "Bo Tan"] }]);
    for (const other of [leader, base.annAs]) {
      expect(await all(other)).toEqual([]);
      expect(await other.query(api.reapAdmin.get, { groupId })).toBeNull();
      expect((await meetings(other)).page).toEqual([]);
    }
    expect(await admin.query(api.reapAdmin.get, { groupId: "nonsense" })).toBeNull();
    await t.run((ctx) => ctx.db.delete("studies", base.studyId));
    expect((await all(admin))[1].study).toBeNull();
    expect(await admin.query(api.reapAdmin.get, { groupId })).toMatchObject({ study: null });
  });

  test("an admin can lead a group nobody in it can, and not one that has a leader or has ended", async () => {
    const base = await setup();
    const { t, leader, admin, groupId } = base;
    const takeOver = (who: Account) => who.mutation(api.reapAdmin.takeOver, { groupId });
    await expect(takeOver(leader)).rejects.toThrow(/Only admins/);
    await expect(takeOver(admin)).rejects.toThrow(/has a leader already/);
    await t.run(async (ctx) => {
      for (const profile of await ctx.db.query("staffProfiles").collect()) if (profile.email === LEADER) await ctx.db.patch("staffProfiles", profile._id, { assignments: [] });
    });
    expect(await admin.query(api.reapAdmin.get, { groupId })).toMatchObject({ canTakeOver: true });
    await takeOver(admin);
    expect(await admin.query(api.reapGroups.get, { groupId })).toMatchObject({ canLead: true });
    await expect(takeOver(admin)).rejects.toThrow(/has a leader already/);
    await admin.mutation(api.reapGroups.end, { groupId });
    await expect(takeOver(admin)).rejects.toThrow(/only be read/);
    await t.run((ctx) => ctx.db.delete("reapGroups", groupId));
    await expect(takeOver(admin)).rejects.toThrow(/couldn't find that group/);
  });

  test("an admin can lead a full group, and counts as its leader", async () => {
    const { t, admin, groupId } = await setup();
    await t.run(async (ctx) => {
      for (const place of await ctx.db.query("reapGroupPeople").collect()) if (place.isLeader) await ctx.db.patch("reapGroupPeople", place._id, { isLeader: false });
      for (let n = 0; n < REAP_LIMITS.people; n++) {
        const memberId = await ctx.db.insert("attendanceMembers", { name: `Person ${n}` });
        await ctx.db.insert("reapGroupPeople", { groupId, memberId, status: "in", isLeader: false });
      }
    });
    await admin.mutation(api.reapAdmin.takeOver, { groupId });
    expect(await admin.query(api.reapAdmin.get, { groupId })).toMatchObject({ canTakeOver: false });
  });

  test("an admin already invited becomes its leader", async () => {
    const { t, admin, groupId } = await setup();
    await admin.mutation(api.reapGroups.start, { name: "Mine", campus: null, studyId: null });
    const memberId = await memberOf(t, ADMIN);
    await t.run(async (ctx) => {
      for (const place of await ctx.db.query("reapGroupPeople").collect()) if (place.isLeader) await ctx.db.delete("reapGroupPeople", place._id);
      await ctx.db.insert("reapGroupPeople", { groupId, memberId, status: "invited", isLeader: false });
    });
    await admin.mutation(api.reapAdmin.takeOver, { groupId });
    expect((await admin.query(api.reapAdmin.get, { groupId }))?.people.filter(({ isLeader }) => isLeader)).toMatchObject([{ memberId }]);
  });
});

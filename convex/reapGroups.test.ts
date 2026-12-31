import { describe, expect, test } from "vitest";
import { groupPath, REAP_LIMITS } from "../shared/reapGroups";
import { ADMIN, asUser, campusSetup, LEADER, MACQ, memberOf, notificationsFor, pinClock, STAFF, type T, USYD, YEAR } from "../test/convexFixture";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { moveReapGroups } from "./reapGroupPeople";

pinClock();

const account = async (t: T, email: string | undefined, name = "Ann Lee", verified = true) => {
  const userId = await t.run((ctx) => ctx.db.insert("users", { email, name, ...(verified ? { emailVerificationTime: 1 } : {}) }));
  return t.withIdentity({ subject: `${userId}|session`, issuer: "test" });
};
type Account = Awaited<ReturnType<typeof account>>;

const member = (t: T, name: string, email?: string) => asUser(t, ADMIN).mutation(api.attendanceMembers.create, { name, email });

const publishedStudy = (t: T, title = "Abide", status: "published" | "retired" | "draft" = "published") =>
  t.run(async (ctx) => {
    const storageId = await ctx.storage.store(new Blob(["%PDF"], { type: "application/pdf" }));
    const studyId = await ctx.db.insert("studies", {
      title,
      summary: "On the vine",
      status,
      tagIds: [],
      partCount: 1,
      questionCount: 1,
      revision: 1,
      updatedBy: ADMIN,
      updatedAt: 0,
    });
    await ctx.db.insert("studyContents", {
      studyId,
      parts: [{ id: "p1", title: "The vine", blocks: [{ type: "question", id: "q1", text: "Why?" }], files: [{ storageId, name: "Handout.pdf" }] }],
    });
    return studyId;
  });

const setup = async () => {
  const t = await campusSetup();
  const [leader, staff] = [await account(t, LEADER, "Lee Leader"), await account(t, STAFF, "Sam Staff")];
  const groupId = await leader.mutation(api.reapGroups.start, { name: "Monday night", campus: USYD, studyId: null });
  return { t, leader, staff, groupId };
};

const seen = async (who: Account, groupId: Id<"reapGroups">) => {
  const group = await who.query(api.reapGroups.get, { groupId });
  if (!group || group.invited) throw new Error("not in the group");
  return group;
};
const linkOf = async (leader: Account, groupId: Id<"reapGroups">) => {
  const { linkToken } = await seen(leader, groupId);
  if (!linkToken) throw new Error("the link is off");
  return linkToken;
};
const membersNow = (t: T) => t.run((ctx) => ctx.db.query("attendanceMembers").collect());

describe("starting a group", () => {
  test("any leader can, at a campus or none, with a published study or none yet", async () => {
    const { t, leader, staff, groupId } = await setup();
    const studyId = await publishedStudy(t);
    expect(await seen(leader, groupId)).toMatchObject({
      name: "Monday night",
      campus: USYD,
      ended: false,
      canLead: true,
      study: null,
      people: [{ isLeader: true, isMe: true, mayLead: true }],
    });
    const second = await staff.mutation(api.reapGroups.start, { name: "Staff", campus: null, studyId });
    expect(await seen(staff, second)).toMatchObject({ campus: null, campusLabel: null, study: { title: "Abide", parts: [{ id: "p1", title: "The vine" }] } });
    expect(await staff.query(api.reapGroups.mine, {})).toEqual({
      canStart: true,
      invitations: [],
      groups: [{ _id: second, name: "Staff", campus: null, study: "Abide", ended: false, news: false }],
    });
  });

  test("the choices are this year's campuses and the published studies, and a leader's own campus comes picked", async () => {
    const { t, leader, staff } = await setup();
    await publishedStudy(t, "Mark");
    await publishedStudy(t, "Acts");
    await publishedStudy(t, "Old", "retired");
    const choices = await leader.query(api.reapGroups.choices, {});
    expect(choices).toMatchObject({ ownCampus: USYD, studies: [{ title: "Acts" }, { title: "Mark" }] });
    expect(choices?.campuses.map(({ value }) => value)).toEqual(expect.arrayContaining([USYD, MACQ]));
    expect(await staff.query(api.reapGroups.choices, {})).toMatchObject({ ownCampus: null });
  });

  test("a guest can't, and nobody can with a made-up campus, a retired study or no name", async () => {
    const { t, leader } = await setup();
    const guest = await account(t, "ann@gmail.com");
    expect(await guest.query(api.reapGroups.choices, {})).toBeNull();
    expect(await guest.query(api.reapGroups.mine, {})).toEqual({ canStart: false, invitations: [], groups: [] });
    expect(await t.query(api.reapGroups.mine, {})).toBeNull();
    const start = { name: "Mine", campus: null, studyId: null };
    await expect(guest.mutation(api.reapGroups.start, start)).rejects.toThrow(/Only leaders/);
    await expect(leader.mutation(api.reapGroups.start, { ...start, campus: "Hogwarts" })).rejects.toThrow(/Pick a campus/);
    await expect(leader.mutation(api.reapGroups.start, { ...start, name: " " })).rejects.toThrow(/Give the group a name/);
    await expect(leader.mutation(api.reapGroups.start, { ...start, studyId: await publishedStudy(t, "Old", "retired") })).rejects.toThrow(/can't be picked/);
  });

  test("a leader who isn't on the member list yet is added to it, and an admin with no role as well", async () => {
    const { t, leader } = await setup();
    await t.run(async (ctx) => {
      for (const profile of await ctx.db.query("staffProfiles").collect()) await ctx.db.patch("staffProfiles", profile._id, { memberId: undefined });
      for (const row of await ctx.db.query("attendanceMembers").collect()) await ctx.db.delete("attendanceMembers", row._id);
      await ctx.db.insert("staffProfiles", { email: "office@sow.org.au", year: YEAR, assignments: [] });
      await ctx.db.insert("admins", { email: "office@sow.org.au", addedBy: ADMIN, addedAt: 0 });
    });
    const office = await account(t, "office@sow.org.au", "Olive Office");
    for (const who of [leader, office]) {
      const groupId = await who.mutation(api.reapGroups.start, { name: "New", campus: null, studyId: null });
      expect((await seen(who, groupId)).people).toHaveLength(1);
    }
    expect(await membersNow(t)).toHaveLength(2);
  });

  test("a leader whose account is gone is told, not half signed in", async () => {
    const { t } = await setup();
    await t.run(async (ctx) => {
      await ctx.db.insert("staffProfiles", { email: "office@sow.org.au", year: YEAR, assignments: [] });
      await ctx.db.insert("admins", { email: "office@sow.org.au", addedBy: ADMIN, addedAt: 0 });
    });
    const start = asUser(t, "office@sow.org.au").mutation(api.reapGroups.start, { name: "New", campus: null, studyId: null });
    await expect(start).rejects.toThrow(/couldn't tell who you are/);
  });
});

describe("the group link", () => {
  test("puts a known member straight in", async () => {
    const { t, leader, groupId } = await setup();
    const memberId = await member(t, "Ann Lee", "ann@gmail.com");
    const ann = await account(t, "ann@gmail.com");
    const token = await linkOf(leader, groupId);
    expect(await ann.query(api.reapGroups.menu, {})).toEqual({ inGroup: false, news: 0 });
    expect(await ann.query(api.reapGroups.joinPage, { token })).toEqual({ name: "Monday night", newHere: null });
    expect(await ann.mutation(api.reapGroups.join, { token })).toBe(groupId);
    await ann.mutation(api.reapGroups.join, { token });
    expect(await ann.query(api.reapGroups.menu, {})).toEqual({ inGroup: true, news: 0 });
    const group = await seen(ann, groupId);
    expect(group).toMatchObject({ canLead: false, linkToken: null, waiting: [] });
    expect(group.people.map((person) => [person.memberId === memberId, person.isLeader, person.mayLead])).toEqual([
      [false, true, false],
      [true, false, false],
    ]);
  });

  test("makes a new member of someone nobody knows, at the group's campus, and keeps their account on them", async () => {
    const { t, leader, groupId } = await setup();
    const before = (await membersNow(t)).length;
    const token = await linkOf(leader, groupId);
    const ann = await account(t, "Ann@Gmail.com", "ann lee");
    expect(await ann.query(api.reapGroups.joinPage, { token })).toMatchObject({ newHere: { name: "Ann Lee", campuses: [] } });
    await ann.mutation(api.reapGroups.join, { token });
    const members = await membersNow(t);
    expect(members).toHaveLength(before + 1);
    expect(members.at(-1)).toMatchObject({ name: "Ann Lee", email: "ann@gmail.com" });
    const user = await t.run(async (ctx) => (await ctx.db.query("users").collect()).at(-1));
    expect(user?.memberId).toBe(members.at(-1)?._id);
  });

  test("a new person's campus is saved, from the group or from what they pick", async () => {
    const { t, leader, groupId } = await setup();
    const fieldId = await t.run((ctx) => ctx.db.insert("attendanceMetadata", { key: "Campus", type: "select", order: 1, values: { "1": USYD } }));
    await (await account(t, "ann@gmail.com")).mutation(api.reapGroups.join, { token: await linkOf(leader, groupId) });
    expect((await membersNow(t)).at(-1)?.metadata).toEqual({ [fieldId]: "1" });
    const anywhere = await leader.mutation(api.reapGroups.start, { name: "Anywhere", campus: null, studyId: null });
    const token = await linkOf(leader, anywhere);
    const bo = await account(t, "bo@gmail.com", "bo");
    const page = await bo.query(api.reapGroups.joinPage, { token });
    expect(page?.newHere?.name).toBeNull();
    expect(page?.newHere?.campuses).toContainEqual({ value: USYD, label: "USYD" });
    await expect(bo.mutation(api.reapGroups.join, { token })).rejects.toThrow(/full name/);
    await expect(bo.mutation(api.reapGroups.join, { token, name: "bo@gmail.com" })).rejects.toThrow(/full name/);
    await bo.mutation(api.reapGroups.join, { token, name: "bo  tan", campus: USYD });
    expect((await membersNow(t)).at(-1)).toMatchObject({ name: "Bo Tan", metadata: { [fieldId]: "1" } });
  });

  test("an email that isn't verified is never saved on the new member", async () => {
    const { t, leader, groupId } = await setup();
    const token = await linkOf(leader, groupId);
    await member(t, "Real Ann", "ann@gmail.com");
    await (await account(t, "ann@gmail.com", "Not Ann", false)).mutation(api.reapGroups.join, { token });
    expect((await membersNow(t)).at(-1)).toMatchObject({ name: "Not Ann" });
    expect((await membersNow(t)).at(-1)?.email).toBeUndefined();
    const short = await account(t, "a@gmail.com", "A");
    expect((await short.query(api.reapGroups.joinPage, { token }))?.newHere?.name).toBeNull();
    const apple = await account(t, undefined, "Apple user");
    expect((await apple.query(api.reapGroups.joinPage, { token }))?.newHere?.name).toBeNull();
    await apple.mutation(api.reapGroups.join, { token, name: "Cy Ng" });
    expect((await seen(apple, groupId)).people.find((person) => person.isMe)?.name).toBe("Cy Ng");
    await apple.mutation(api.reapGroups.markSeen, { groupId });
  });

  test("a leader who isn't on the member list joins as themselves", async () => {
    const { t, leader, groupId } = await setup();
    await t.run(async (ctx) => {
      for (const profile of await ctx.db.query("staffProfiles").collect()) {
        if (profile.email === STAFF) await ctx.db.patch("staffProfiles", profile._id, { memberId: undefined });
      }
    });
    const staff = await account(t, STAFF);
    const token = await linkOf(leader, groupId);
    expect(await staff.query(api.reapGroups.joinPage, { token })).toMatchObject({ newHere: null });
    await staff.mutation(api.reapGroups.join, { token });
    expect((await seen(staff, groupId)).people.find((person) => person.isMe)?.memberId).toBe(await memberOf(t, STAFF));
  });

  test("works only signed in, and stops when a leader turns it off; turning it on again makes a new one", async () => {
    const { t, leader, groupId } = await setup();
    const token = await linkOf(leader, groupId);
    const ann = await account(t, "ann@gmail.com");
    expect(await t.query(api.reapGroups.joinPage, { token })).toBeNull();
    await expect(t.mutation(api.reapGroups.join, { token })).rejects.toThrow(/sign in/);
    expect(await ann.query(api.reapGroups.joinPage, { token: " " })).toBeNull();
    await leader.mutation(api.reapGroups.setLink, { groupId, on: true });
    expect(await linkOf(leader, groupId)).toBe(token);
    await leader.mutation(api.reapGroups.setLink, { groupId, on: false });
    expect(await ann.query(api.reapGroups.joinPage, { token })).toBeNull();
    await expect(ann.mutation(api.reapGroups.join, { token })).rejects.toThrow(/turned off/);
    await leader.mutation(api.reapGroups.setLink, { groupId, on: true });
    expect(await linkOf(leader, groupId)).not.toBe(token);
  });

  test("a full group takes nobody else", async () => {
    const { t, leader, groupId } = await setup();
    await t.run(async (ctx) => {
      for (let n = 1; n < REAP_LIMITS.people; n++) {
        const memberId = await ctx.db.insert("attendanceMembers", { name: `Person ${n}` });
        await ctx.db.insert("reapGroupPeople", { groupId, memberId, status: "in", isLeader: false });
      }
    });
    const join = (await account(t, "ann@gmail.com")).mutation(api.reapGroups.join, { token: await linkOf(leader, groupId) });
    await expect(join).rejects.toThrow(/at most 200 people/);
  });
});

describe("invitations", () => {
  const invited = async () => {
    const base = await setup();
    const memberId = await member(base.t, "Ann Lee", "ann@gmail.com");
    const ann = await account(base.t, "ann@gmail.com");
    expect(await base.leader.mutation(api.reapGroups.addPerson, { groupId: base.groupId, memberId })).toBe("invited");
    return { ...base, memberId, ann };
  };

  test("tell the person, who sees only the group's name and leaders until they join", async () => {
    const { t, leader, groupId, memberId, ann } = await invited();
    expect(await notificationsFor(t, "ann@gmail.com")).toMatchObject([{ title: "REAP group invitation", url: groupPath(groupId), read: false }]);
    expect(await ann.query(api.reapGroups.get, { groupId })).toEqual({ invited: true, name: "Monday night", leaders: [expect.any(String)] });
    expect(await ann.query(api.reapGroups.mine, {})).toMatchObject({ invitations: [{ _id: groupId, name: "Monday night", from: "leader" }], groups: [] });
    expect((await seen(leader, groupId)).waiting).toEqual([{ memberId, name: "Ann Lee" }]);
    await t.run(async (ctx) => {
      for (let n = 0; n < 250; n++) await ctx.db.insert("notifications", { userEmail: "ann@gmail.com", title: "Other", body: "", read: false });
    });
    expect(await ann.query(api.reapGroups.menu, {})).toEqual({ inGroup: true, news: 1 });
    await ann.mutation(api.reapGroups.markSeen, { groupId });
    expect(await ann.query(api.reapGroups.menu, {})).toEqual({ inGroup: true, news: 0 });
    expect((await notificationsFor(t, "ann@gmail.com")).filter(({ read }) => read)).toMatchObject([{ title: "REAP group invitation" }]);
    await ann.mutation(api.reapGroups.answerInvitation, { groupId, join: true });
    await ann.mutation(api.reapGroups.answerInvitation, { groupId, join: true });
    expect((await seen(ann, groupId)).people).toHaveLength(2);
    expect(await leader.mutation(api.reapGroups.addPerson, { groupId, memberId })).toBe("in");
  });

  test("can be turned down, or taken back, and the notice goes with them", async () => {
    const { t, leader, groupId, memberId, ann } = await invited();
    await ann.mutation(api.reapGroups.answerInvitation, { groupId, join: false });
    expect(await ann.query(api.reapGroups.get, { groupId })).toBeNull();
    expect(await notificationsFor(t, "ann@gmail.com")).toEqual([]);
    await leader.mutation(api.reapGroups.addPerson, { groupId, memberId });
    await leader.mutation(api.reapGroups.removePerson, { groupId, memberId });
    await leader.mutation(api.reapGroups.removePerson, { groupId, memberId });
    expect(await notificationsFor(t, "ann@gmail.com")).toEqual([]);
    await expect(ann.mutation(api.reapGroups.answerInvitation, { groupId, join: true })).rejects.toThrow(/taken back/);
  });

  test("the link works for someone who was invited", async () => {
    const { leader, groupId, ann } = await invited();
    await ann.mutation(api.reapGroups.join, { token: await linkOf(leader, groupId) });
    const group = await seen(leader, groupId);
    expect([group.people.length, group.waiting.length]).toEqual([2, 0]);
  });

  test("a member with no account is put in at once, and sees the group when they make one", async () => {
    const { t, leader, groupId } = await setup();
    const memberId = await member(t, "Bo Tan", "bo@gmail.com");
    expect(await leader.mutation(api.reapGroups.addPerson, { groupId, memberId })).toBe("in");
    const bo = await account(t, "bo@gmail.com", "Bo Tan");
    expect((await seen(bo, groupId)).people).toHaveLength(2);
  });

  test("leaders find members by name, with who is in already", async () => {
    const { t, leader, groupId, ann, memberId } = await invited();
    await member(t, "Anna Wu");
    await member(t, "Joanne Lee");
    const find = (who: Account, search: string) => who.query(api.reapGroups.searchPeople, { groupId, search });
    expect((await find(leader, "Ann")).sort((a, b) => a.name.localeCompare(b.name))).toMatchObject([
      { memberId, name: "Ann Lee", campus: null, status: "invited", hasAccount: true },
      { name: "Anna Wu", status: "none", hasAccount: false },
    ]);
    expect(await find(leader, "Anna Lee")).toEqual([]);
    expect(await find(leader, "A")).toEqual([]);
    expect(await find(ann, "Ann")).toEqual([]);
    await t.run((ctx) => ctx.db.delete("attendanceMembers", memberId));
    await expect(leader.mutation(api.reapGroups.addPerson, { groupId, memberId })).rejects.toThrow(/no longer exists/);
  });
});

describe("reading a study", () => {
  test("everyone in the group can, now and after the group moves on, and is told when a new one starts", async () => {
    const { t, leader, groupId } = await setup();
    const [abide, mark] = [await publishedStudy(t), await publishedStudy(t, "Mark")];
    await member(t, "Ann Lee", "ann@gmail.com");
    const ann = await account(t, "ann@gmail.com");
    await ann.mutation(api.reapGroups.join, { token: await linkOf(leader, groupId) });
    await member(t, "Bo Tan");
    for (const studyId of [abide, abide, mark]) await leader.mutation(api.reapGroups.pickStudy, { groupId, studyId });
    expect((await notificationsFor(t, "ann@gmail.com")).map(({ title, body }) => [title, body])).toEqual([
      ["Monday night has a new study", "You're starting Abide."],
      ["Monday night has a new study", "You're starting Mark."],
    ]);
    expect(await notificationsFor(t, LEADER)).toEqual([]);
    expect((await ann.query(api.reapGroups.mine, {}))?.groups).toMatchObject([{ news: true }]);
    expect(await ann.query(api.reapGroups.menu, {})).toEqual({ inGroup: true, news: 1 });
    expect(await seen(ann, groupId)).toMatchObject({ study: { title: "Mark" }, pastStudies: [{ title: "Abide" }] });
    await t.run((ctx) => ctx.db.patch("studies", abide, { status: "retired" }));
    const read = await ann.query(api.reapGroups.study, { groupId, studyId: abide });
    expect(read).toMatchObject({ group: "Monday night", title: "Abide", parts: [{ id: "p1" }] });
    expect(read?.fileUrls[0].url).toMatch(/^https:/);
    await expect(leader.mutation(api.reapGroups.pickStudy, { groupId, studyId: abide })).rejects.toThrow(/can't be picked/);
    await t.run((ctx) => ctx.db.delete("studies", abide));
    expect((await seen(ann, groupId)).pastStudies).toEqual([]);
    expect(await ann.query(api.reapGroups.study, { groupId, studyId: abide })).toBeNull();
  });

  test("nobody reads one the group hasn't picked, or from outside the group", async () => {
    const { t, leader, staff, groupId } = await setup();
    const studyId = await publishedStudy(t);
    expect(await leader.query(api.reapGroups.study, { groupId, studyId })).toBeNull();
    expect(await leader.query(api.reapGroups.study, { groupId, studyId: "nonsense" })).toBeNull();
    await leader.mutation(api.reapGroups.pickStudy, { groupId, studyId });
    expect(await staff.query(api.reapGroups.study, { groupId, studyId })).toBeNull();
    await leader.mutation(api.reapGroups.addPerson, { groupId, memberId: await memberOf(t, STAFF) });
    expect(await staff.query(api.reapGroups.study, { groupId, studyId })).toBeNull();
    expect(await notificationsFor(t, STAFF)).toMatchObject([{ title: "REAP group invitation" }]);
  });

  test("a group can't read studies without end", async () => {
    const { t, leader, groupId } = await setup();
    const studyId = await publishedStudy(t);
    const past = await publishedStudy(t, "Old");
    await t.run((ctx) => ctx.db.patch("reapGroups", groupId, { pastStudyIds: Array.from({ length: REAP_LIMITS.studies }, () => past) }));
    await expect(leader.mutation(api.reapGroups.pickStudy, { groupId, studyId })).rejects.toThrow(/at most 50 studies/);
  });
});

describe("running a group", () => {
  test("a second leader has the same say, and the last one can't step down or leave", async () => {
    const { t, leader, staff, groupId } = await setup();
    const [mine, theirs] = [await memberOf(t, LEADER), await memberOf(t, STAFF)];
    const lead = (who: Account, memberId: Id<"attendanceMembers">, leads: boolean) => who.mutation(api.reapGroups.setLeader, { groupId, memberId, leads });
    await expect(lead(leader, theirs, true)).rejects.toThrow(/join the group first/);
    await staff.mutation(api.reapGroups.join, { token: await linkOf(leader, groupId) });
    await expect(lead(staff, theirs, true)).rejects.toThrow(/Only this group's leaders/);
    await expect(lead(leader, mine, false)).rejects.toThrow(/needs a leader/);
    await expect(leader.mutation(api.reapGroups.leave, { groupId })).rejects.toThrow(/needs a leader/);
    await lead(leader, theirs, true);
    await lead(leader, theirs, true);
    await expect(leader.mutation(api.reapGroups.removePerson, { groupId, memberId: theirs })).rejects.toThrow(/Stop them being/);
    await leader.mutation(api.reapGroups.leave, { groupId });
    await leader.mutation(api.reapGroups.leave, { groupId });
    expect((await seen(staff, groupId)).people).toMatchObject([{ isMe: true, isLeader: true }]);
  });

  test("a leader who has left staff doesn't count as the group's other leader", async () => {
    const { t, leader, staff, groupId } = await setup();
    const theirs = await memberOf(t, STAFF);
    await staff.mutation(api.reapGroups.join, { token: await linkOf(leader, groupId) });
    await leader.mutation(api.reapGroups.setLeader, { groupId, memberId: theirs, leads: true });
    await t.run(async (ctx) => {
      for (const profile of await ctx.db.query("staffProfiles").collect()) {
        if (profile.email === STAFF) await ctx.db.patch("staffProfiles", profile._id, { assignments: [] });
      }
    });
    await expect(leader.mutation(api.reapGroups.leave, { groupId })).rejects.toThrow(/needs a leader/);
  });

  test("when no group leader is a leader in SOW any more, another leader in the group can take over", async () => {
    const { t, leader, staff, groupId } = await setup();
    const theirs = await memberOf(t, STAFF);
    await staff.mutation(api.reapGroups.join, { token: await linkOf(leader, groupId) });
    expect(await seen(staff, groupId)).toMatchObject({ canLead: false });
    await t.run(async (ctx) => {
      for (const profile of await ctx.db.query("staffProfiles").collect()) {
        if (profile.email === LEADER) await ctx.db.patch("staffProfiles", profile._id, { assignments: [] });
      }
    });
    expect(await seen(staff, groupId)).toMatchObject({ canLead: true });
    await staff.mutation(api.reapGroups.setLeader, { groupId, memberId: theirs, leads: true });
    await staff.mutation(api.reapGroups.setLeader, { groupId, memberId: await memberOf(t, LEADER), leads: false });
    expect((await seen(staff, groupId)).people).toMatchObject([{ memberId: theirs, isLeader: true }, { isLeader: false }]);
  });

  test("an admin with no role can be made a group leader, as they can start a group", async () => {
    const { t, leader, groupId } = await setup();
    await t.run(async (ctx) => {
      await ctx.db.insert("staffProfiles", { email: "office@sow.org.au", year: YEAR, assignments: [] });
      await ctx.db.insert("admins", { email: "office@sow.org.au", addedBy: ADMIN, addedAt: 0 });
    });
    const office = await account(t, "office@sow.org.au", "Olive Office");
    await office.mutation(api.reapGroups.join, { token: await linkOf(leader, groupId), name: "Olive Office" });
    const olive = (await seen(leader, groupId)).people.find(({ name }) => name === "Olive Office");
    if (!olive) throw new Error("not in the group");
    expect(olive.mayLead).toBe(true);
    await leader.mutation(api.reapGroups.setLeader, { groupId, memberId: olive.memberId, leads: true });
    await leader.mutation(api.reapGroups.leave, { groupId });
    expect(await seen(office, groupId)).toMatchObject({ canLead: true });
  });

  test("nobody can be in more groups than their list shows", async () => {
    const { t, leader } = await setup();
    const memberId = await memberOf(t, LEADER);
    await t.run(async (ctx) => {
      for (let n = 1; n < REAP_LIMITS.groups; n++) {
        const groupId = await ctx.db.insert("reapGroups", { name: `Group ${n}`, pastStudyIds: [] });
        await ctx.db.insert("reapGroupPeople", { groupId, memberId, status: "in", isLeader: true });
      }
    });
    await expect(leader.mutation(api.reapGroups.start, { name: "One more", campus: null, studyId: null })).rejects.toThrow(/at most 200 REAP groups/);
  });

  test("someone who isn't a leader in SOW can't be made one", async () => {
    const { t, leader, groupId } = await setup();
    const memberId = await member(t, "Bo Tan");
    await leader.mutation(api.reapGroups.addPerson, { groupId, memberId });
    await expect(leader.mutation(api.reapGroups.setLeader, { groupId, memberId, leads: true })).rejects.toThrow(/Only a leader in SOW/);
  });

  test("every group with news is counted once, however many notices each has", async () => {
    const { t, leader, groupId } = await setup();
    const other = await leader.mutation(api.reapGroups.start, { name: "Friday", campus: null, studyId: null });
    await t.run(async (ctx) => {
      for (const reapGroupId of [groupId, other]) {
        for (let n = 0; n < 210; n++) await ctx.db.insert("notifications", { userEmail: LEADER, title: "New", body: "", reapGroupId, read: false });
      }
    });
    expect(await leader.query(api.reapGroups.menu, {})).toEqual({ inGroup: true, news: 2 });
    expect((await leader.query(api.reapGroups.mine, {}))?.groups.map(({ news }) => news)).toEqual([true, true]);
    for (let left = 210; left > 0; left -= REAP_LIMITS.people) await leader.mutation(api.reapGroups.markSeen, { groupId });
    expect(await leader.query(api.reapGroups.menu, {})).toEqual({ inGroup: true, news: 1 });
  });

  test("someone's groups are in order of name", async () => {
    const { leader } = await setup();
    await leader.mutation(api.reapGroups.start, { name: "Friday lunch", campus: null, studyId: null });
    expect((await leader.query(api.reapGroups.mine, {}))?.groups.map(({ name }) => name)).toEqual(["Friday lunch", "Monday night"]);
  });

  test("the name and campus can change, and a campus since taken off the list can stay", async () => {
    const { t, leader, groupId } = await setup();
    await t.run((ctx) => ctx.db.patch("reapGroups", groupId, { campus: "Old Campus" }));
    await leader.mutation(api.reapGroups.update, { groupId, name: "Tuesday", campus: "Old Campus" });
    expect(await seen(leader, groupId)).toMatchObject({ name: "Tuesday", campus: "Old Campus" });
    await leader.mutation(api.reapGroups.update, { groupId, name: "Tuesday", campus: null });
    expect(await seen(leader, groupId)).toMatchObject({ campus: null });
    await expect(leader.mutation(api.reapGroups.update, { groupId, name: "Tuesday", campus: "Hogwarts" })).rejects.toThrow(/Pick a campus/);
  });

  test("an ended group can only be read: the link and invitations go, and nothing changes any more", async () => {
    const { t, leader, groupId } = await setup();
    const studyId = await publishedStudy(t);
    await leader.mutation(api.reapGroups.pickStudy, { groupId, studyId });
    const token = await linkOf(leader, groupId);
    const memberId = await member(t, "Ann Lee", "ann@gmail.com");
    const ann = await account(t, "ann@gmail.com");
    await leader.mutation(api.reapGroups.addPerson, { groupId, memberId });
    await leader.mutation(api.reapGroups.end, { groupId });
    expect(await ann.query(api.reapGroups.get, { groupId })).toBeNull();
    expect(await ann.query(api.reapGroups.joinPage, { token })).toBeNull();
    expect(await seen(leader, groupId)).toMatchObject({ ended: true, canLead: false, linkToken: null });
    expect(await leader.query(api.reapGroups.study, { groupId, studyId })).toMatchObject({ title: "Abide" });
    expect((await leader.query(api.reapGroups.mine, {}))?.groups).toMatchObject([{ ended: true }]);
    for (const change of [
      leader.mutation(api.reapGroups.end, { groupId }),
      leader.mutation(api.reapGroups.leave, { groupId }),
      leader.mutation(api.reapGroups.update, { groupId, name: "x", campus: null }),
      leader.mutation(api.reapGroups.addPerson, { groupId, memberId }),
    ]) {
      await expect(change).rejects.toThrow(/only be read/);
    }
  });

  test("outsiders can't see a group or change it, and neither can someone who has left staff", async () => {
    const { t, leader, staff, groupId } = await setup();
    expect(await staff.query(api.reapGroups.get, { groupId })).toBeNull();
    expect(await staff.query(api.reapGroups.get, { groupId: "nonsense" })).toBeNull();
    await expect(staff.mutation(api.reapGroups.end, { groupId })).rejects.toThrow(/Only this group's leaders/);
    await t.run(async (ctx) => {
      for (const profile of await ctx.db.query("staffProfiles").collect()) {
        if (profile.email === LEADER) await ctx.db.patch("staffProfiles", profile._id, { assignments: [] });
      }
    });
    await expect(leader.mutation(api.reapGroups.end, { groupId })).rejects.toThrow(/Only leaders/);
    expect(await seen(leader, groupId)).toMatchObject({ canLead: false });
    await t.run((ctx) => ctx.db.delete("reapGroups", groupId));
    expect(await leader.query(api.reapGroups.get, { groupId })).toBeNull();
    expect((await leader.query(api.reapGroups.mine, {}))?.groups).toEqual([]);
    await leader.mutation(api.reapGroups.markSeen, { groupId });
    const gone = staff.mutation(api.reapGroups.end, { groupId });
    await expect(gone).rejects.toThrow(/couldn't find that group/);
  });
});

describe("merging and deleting members", () => {
  test("a merge moves someone's groups, and keeps the better of two places in one group", async () => {
    const { t, leader, groupId } = await setup();
    const other = await leader.mutation(api.reapGroups.start, { name: "Other", campus: null, studyId: null });
    const [first, second] = [await member(t, "Ann Lee", "ann@gmail.com"), await member(t, "Anne Lee")];
    await account(t, "ann@gmail.com");
    await leader.mutation(api.reapGroups.addPerson, { groupId, memberId: first });
    await leader.mutation(api.reapGroups.addPerson, { groupId, memberId: second });
    await leader.mutation(api.reapGroups.addPerson, { groupId: other, memberId: second });
    await asUser(t, ADMIN).mutation(api.attendanceMembers.merge, { removeId: second, keep: { memberId: first }, resolutions: { name: "keep" } });
    for (const id of [groupId, other]) {
      const group = await seen(leader, id);
      expect(group.people.filter((person) => !person.isLeader)).toMatchObject([{ memberId: first, name: "Ann Lee" }]);
      expect(group.waiting).toEqual([]);
    }
  });

  test("an invitation keeps its sender's name when the sender is merged", async () => {
    const { t, leader, groupId } = await setup();
    const sender = await memberOf(t, LEADER);
    const copy = await member(t, "Lee Copy");
    await member(t, "Ann Lee", "ann@gmail.com");
    const ann = await account(t, "ann@gmail.com");
    const invited = (await leader.query(api.reapGroups.searchPeople, { groupId, search: "Ann" }))[0].memberId;
    await leader.mutation(api.reapGroups.addPerson, { groupId, memberId: invited });
    await t.run((ctx) => moveReapGroups(ctx, sender, copy));
    expect((await ann.query(api.reapGroups.mine, {}))?.invitations).toMatchObject([{ from: "Lee Copy" }]);
  });

  test("two people who only have invitations are left with one", async () => {
    const { t, leader, groupId } = await setup();
    const [first, second] = [await member(t, "Ann Lee", "ann@gmail.com"), await member(t, "Anne Lee", "anne@gmail.com")];
    for (const email of ["ann@gmail.com", "anne@gmail.com"]) await account(t, email);
    for (const memberId of [first, second]) await leader.mutation(api.reapGroups.addPerson, { groupId, memberId });
    await asUser(t, ADMIN).mutation(api.attendanceMembers.merge, { removeId: second, keep: { memberId: first }, resolutions: { name: "keep", email: "keep" } });
    expect((await seen(leader, groupId)).waiting).toHaveLength(1);
  });

  test("deleting a member takes them out of every group", async () => {
    const { t, leader, groupId } = await setup();
    const memberId = await member(t, "Bo Tan");
    await leader.mutation(api.reapGroups.addPerson, { groupId, memberId });
    await asUser(t, ADMIN).mutation(api.attendanceMembers.remove, { memberId });
    expect((await seen(leader, groupId)).people).toHaveLength(1);
    expect(await t.run((ctx) => ctx.db.query("reapGroupPeople").collect())).toHaveLength(1);
  });
});

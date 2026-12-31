import { describe, expect, test } from "vitest";
import { REAP_LIMITS } from "../shared/reapGroups";
import type { StudyPart } from "../shared/studies";
import { ADMIN, asUser, campusSetup, LEADER, pinClock, type T } from "../test/convexFixture";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

pinClock();

const account = async (t: T, email: string, name: string) => {
  const userId = await t.run((ctx) => ctx.db.insert("users", { email, name, emailVerificationTime: 1 }));
  return { userId, as: t.withIdentity({ subject: `${userId}|session`, issuer: "test" }) };
};

const part: StudyPart = {
  id: "p1",
  title: "The vine",
  files: [],
  blocks: [
    { type: "text", id: "t1", text: "Read it." },
    { type: "question", id: "q1", text: "Why a vine?" },
    { type: "question", id: "q2", text: "What is fruit?" },
  ],
};

const setup = async () => {
  const t = await campusSetup();
  const leader = await account(t, LEADER, "Lee Leader");
  const studyId = await t.run(async (ctx) => {
    const id = await ctx.db.insert("studies", {
      title: "Abide",
      summary: "",
      status: "published",
      tagIds: [],
      partCount: 1,
      questionCount: 2,
      revision: 1,
      updatedBy: ADMIN,
      updatedAt: 0,
    });
    await ctx.db.insert("studyContents", { studyId: id, parts: [part] });
    return id;
  });
  const groupId = await leader.as.mutation(api.reapGroups.start, { name: "Monday", campus: null, studyId });
  const people = [];
  for (const name of ["Ann Lee", "Bo Tan"]) {
    const email = `${name.split(" ")[0].toLowerCase()}@gmail.com`;
    const memberId = await asUser(t, ADMIN).mutation(api.attendanceMembers.create, { name, email });
    await t.run((ctx) => ctx.db.insert("reapGroupPeople", { groupId, memberId, status: "in", isLeader: false }));
    people.push({ memberId, ...(await account(t, email, name)) });
  }
  const [ann, bo] = people;
  return { t, leader, ann, bo, groupId, studyId };
};
type Base = Awaited<ReturnType<typeof setup>>;
type Who = Base["ann"]["as"];

const write = ({ groupId, studyId }: Base, who: Who, text: string, { shared = false, questionId = "q1" } = {}) =>
  who.mutation(api.studyNotes.save, { groupId, studyId, questionId, text, shared });
const read = ({ groupId, studyId }: Base, who: Who) => who.query(api.studyNotes.forStudy, { groupId, studyId });
const stored = (t: T) => t.run((ctx) => ctx.db.query("studyNotes").collect());
const setParts = ({ t, studyId }: Base, parts: StudyPart[]) =>
  t.run(async (ctx) => {
    const content = await ctx.db.query("studyContents").withIndex("by_studyId", (q) => q.eq("studyId", studyId)).unique();
    if (content) await ctx.db.patch("studyContents", content._id, { parts });
  });

describe("private notes", () => {
  test("only the writer sees one, not the group's leader or an admin, until they share it, and again once they stop", async () => {
    const base = await setup();
    const { t, ann, bo, leader } = base;
    await write(base, ann.as, "  Because it grows.  ");
    const mine = { partId: "p1", questionId: "q1", question: "Why a vine?", text: "Because it grows." };
    expect(await read(base, ann.as)).toEqual({ mine: [{ ...mine, shared: false }], shared: [] });
    for (const other of [bo.as, leader.as]) expect(await read(base, other)).toEqual({ mine: [], shared: [] });
    await write(base, ann.as, "Because it grows.", { shared: true });
    expect(await read(base, bo.as)).toMatchObject({ mine: [], shared: [{ ...mine, name: "Ann Lee" }] });
    expect(await read(base, ann.as)).toMatchObject({ mine: [{ shared: true }], shared: [] });
    expect(await read(base, asUser(t, ADMIN))).toBeNull();
    await write(base, ann.as, "Because it grows.");
    expect(await read(base, bo.as)).toEqual({ mine: [], shared: [] });
  });

  test("clearing the text deletes it", async () => {
    const base = await setup();
    await write(base, base.ann.as, " ");
    await write(base, base.ann.as, "Mine");
    await write(base, base.ann.as, "");
    expect(await stored(base.t)).toEqual([]);
  });

  test("what someone shared goes when they leave the group, and is there again if they come back", async () => {
    const base = await setup();
    const { t, ann, bo, groupId } = base;
    await write(base, ann.as, "Shared", { shared: true });
    await ann.as.mutation(api.reapGroups.leave, { groupId });
    expect(await read(base, bo.as)).toEqual({ mine: [], shared: [] });
    expect(await read(base, ann.as)).toBeNull();
    await expect(write(base, ann.as, "Again")).rejects.toThrow(/not in this group/);
    await t.run((ctx) => ctx.db.insert("reapGroupPeople", { groupId, memberId: ann.memberId, status: "in", isLeader: false }));
    expect(await read(base, ann.as)).toMatchObject({ mine: [{ text: "Shared" }] });
  });

  test("can't be too long, about a study the group hasn't read, or about something that isn't a question", async () => {
    const base = await setup();
    await expect(write(base, base.ann.as, "x".repeat(REAP_LIMITS.note + 1))).rejects.toThrow(/at most 4000/);
    for (const questionId of ["t1", "nonsense"]) await expect(write(base, base.ann.as, "Mine", { questionId })).rejects.toThrow(/question was removed/);
    expect(await base.ann.as.query(api.studyNotes.forStudy, { groupId: base.groupId, studyId: "nonsense" })).toBeNull();
    await base.t.run((ctx) => ctx.db.patch("reapGroups", base.groupId, { studyId: undefined }));
    await expect(write(base, base.ann.as, "Mine")).rejects.toThrow(/isn't reading this study/);
  });

  test("a note keeps the words of a question that has since gone, follows one that was reworded, and can still change", async () => {
    const base = await setup();
    await write(base, base.ann.as, "One");
    await write(base, base.ann.as, "Two", { questionId: "q2" });
    await setParts(base, [{ ...part, id: "p2", blocks: [{ type: "question", id: "q2", text: "What fruit?" }] }]);
    await write(base, base.ann.as, "One more", { questionId: "q1" });
    await write(base, base.ann.as, "Two more", { questionId: "q2" });
    expect((await read(base, base.ann.as))?.mine).toEqual([
      { partId: "p1", questionId: "q1", question: "Why a vine?", text: "One more", shared: false },
      { partId: "p2", questionId: "q2", question: "What fruit?", text: "Two more", shared: false },
    ]);
    await base.t.run(async (ctx) => {
      for (const content of await ctx.db.query("studyContents").collect()) await ctx.db.delete("studyContents", content._id);
    });
    await write(base, base.ann.as, "Still here");
    expect((await read(base, base.ann.as))?.mine[0].text).toBe("Still here");
  });

  test("an ended group's notes can be read and not changed", async () => {
    const base = await setup();
    await write(base, base.ann.as, "Mine");
    await base.leader.as.mutation(api.reapGroups.end, { groupId: base.groupId });
    await expect(write(base, base.ann.as, "Changed")).rejects.toThrow(/only be read/);
    expect(await read(base, base.ann.as)).toMatchObject({ mine: [{ text: "Mine" }] });
  });
});

describe("notes belong to the member", () => {
  const merge = (t: T, removeId: Id<"attendanceMembers">, memberId: Id<"attendanceMembers">) =>
    asUser(t, ADMIN).mutation(api.attendanceMembers.merge, { removeId, keep: { memberId }, resolutions: { name: "keep", email: "keep" } });

  test("a merge moves them, and joins two on one question, private unless both were shared", async () => {
    const base = await setup();
    const { t, ann, bo } = base;
    await write(base, ann.as, "From Ann", { shared: true });
    await write(base, bo.as, "From Bo");
    await write(base, bo.as, "Only Bo", { questionId: "q2" });
    await merge(t, bo.memberId, ann.memberId);
    const { mine } = (await read(base, ann.as)) ?? { mine: [] };
    expect(mine.map(({ questionId, text, shared }) => [questionId, text, shared])).toEqual([
      ["q1", "From Ann\n\nFrom Bo", false],
      ["q2", "Only Bo", false],
    ]);
    expect((await read(base, bo.as))?.mine).toEqual(mine);
  });

  test("the same words aren't written twice", async () => {
    const base = await setup();
    await write(base, base.ann.as, "Same", { shared: true });
    await write(base, base.bo.as, "Same");
    await merge(base.t, base.bo.memberId, base.ann.memberId);
    expect((await stored(base.t)).map(({ text }) => text)).toEqual(["Same"]);
  });

  test("deleting the member deletes them, and deleting an account deletes what it wrote", async () => {
    const base = await setup();
    const { t, ann, bo } = base;
    await write(base, ann.as, "Ann's");
    await write(base, bo.as, "Bo's");
    await asUser(t, ADMIN).mutation(api.attendanceMembers.remove, { memberId: ann.memberId });
    expect((await stored(t)).map(({ text }) => text)).toEqual(["Bo's"]);
    await t.mutation(internal.account.wipe, { userId: bo.userId });
    expect(await stored(t)).toEqual([]);
    expect(await t.run((ctx) => ctx.db.get("attendanceMembers", bo.memberId))).toMatchObject({ name: "Bo Tan" });
  });
});

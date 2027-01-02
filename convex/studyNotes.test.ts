import { describe, expect, test, vi } from "vitest";
import { REAP_LIMITS } from "../shared/reapGroups";
import type { StudyPart } from "../shared/studies";
import { ADMIN, asUser, campusSetup, LEADER, pinClock, type T } from "../test/convexFixture";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { NOTES_AT_ONCE } from "./studyNoteData";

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
const read = async ({ groupId, studyId }: Base, who: Who) => {
  const mine = [];
  const merged = [];
  const shared = [];
  for (const questionId of ["q1", "q2"]) {
    const notes = await who.query(api.studyNotes.onQuestion, { groupId, studyId, questionId });
    if (!notes) return null;
    if (notes.mine) mine.push({ questionId, text: notes.mine.text, shared: notes.mine.shared });
    for (const { text, shared } of notes.merged) merged.push({ questionId, text, shared });
    for (const { name, text } of notes.answers) shared.push({ questionId, name, text });
  }
  return { mine, merged, removed: await who.query(api.studyNotes.removedQuestions, { groupId, studyId }), shared };
};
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
    const nothing = { mine: [], merged: [], removed: [], shared: [] };
    await write(base, ann.as, "  Because it grows.  ");
    const text = "Because it grows.";
    expect(await read(base, ann.as)).toEqual({ ...nothing, mine: [{ questionId: "q1", text, shared: false }] });
    for (const other of [bo.as, leader.as]) expect(await read(base, other)).toEqual(nothing);
    await write(base, ann.as, text, { shared: true });
    expect(await read(base, bo.as)).toEqual({ ...nothing, shared: [{ questionId: "q1", name: "Ann Lee", text }] });
    expect(await read(base, ann.as)).toMatchObject({ mine: [{ shared: true }], shared: [] });
    expect(await read(base, asUser(t, ADMIN))).toBeNull();
    await write(base, ann.as, text);
    expect(await read(base, bo.as)).toEqual(nothing);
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
    expect(await read(base, bo.as)).toEqual({ mine: [], merged: [], removed: [], shared: [] });
    expect(await read(base, ann.as)).toBeNull();
    await expect(write(base, ann.as, "Again")).rejects.toThrow(/not in this group/);
    await t.run((ctx) => ctx.db.insert("reapGroupPeople", { groupId, memberId: ann.memberId, status: "in", isLeader: false }));
    expect(await read(base, ann.as)).toMatchObject({ mine: [{ text: "Shared" }] });
  });

  test("can't be too long, about a study the group hasn't read, or about something that isn't a question", async () => {
    const base = await setup();
    await expect(write(base, base.ann.as, "x".repeat(REAP_LIMITS.note + 1))).rejects.toThrow(/at most 4000/);
    for (const questionId of ["t1", "nonsense"]) await expect(write(base, base.ann.as, "Mine", { questionId })).rejects.toThrow(/question was removed/);
    expect(await base.ann.as.query(api.studyNotes.onQuestion, { groupId: base.groupId, studyId: "nonsense", questionId: "q1" })).toBeNull();
    expect(await base.ann.as.query(api.studyNotes.removedQuestions, { groupId: base.groupId, studyId: "nonsense" })).toEqual([]);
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
    expect(await read(base, base.ann.as)).toMatchObject({
      mine: [
        { questionId: "q1", text: "One more" },
        { questionId: "q2", text: "Two more" },
      ],
      removed: [{ partId: "p1", questionId: "q1", question: "Why a vine?" }],
    });
    expect(await stored(base.t)).toMatchObject([{ partId: "p1", question: "Why a vine?" }, { partId: "p2", question: "What fruit?" }]);
    await base.t.run(async (ctx) => {
      for (const content of await ctx.db.query("studyContents").collect()) await ctx.db.delete("studyContents", content._id);
    });
    await write(base, base.ann.as, "Still here");
    expect(await read(base, base.ann.as)).toMatchObject({ mine: [{ text: "Still here" }, {}], removed: [{ questionId: "q1" }, { questionId: "q2" }] });
  });

  test("a removed question shows to the group while someone in it still shares an answer", async () => {
    const base = await setup();
    const { ann, bo, leader, groupId } = base;
    await write(base, ann.as, "Ann's", { shared: true });
    await write(base, bo.as, "Bo's", { shared: true });
    await write(base, bo.as, "Bo's too", { shared: true, questionId: "q2" });
    await setParts(base, []);
    const ids = async () => (await read(base, leader.as))?.removed.map(({ questionId }) => questionId);
    expect(await ids()).toEqual(["q1", "q2"]);
    await ann.as.mutation(api.reapGroups.leave, { groupId });
    expect(await ids()).toEqual(["q1", "q2"]);
    await bo.as.mutation(api.reapGroups.leave, { groupId });
    expect(await ids()).toEqual([]);
  });

  test("an ended group's notes can be read and not changed", async () => {
    const base = await setup();
    await write(base, base.ann.as, "Mine");
    await base.leader.as.mutation(api.reapGroups.end, { groupId: base.groupId });
    await expect(write(base, base.ann.as, "Changed")).rejects.toThrow(/only be read/);
    expect(await read(base, base.ann.as)).toMatchObject({ mine: [{ text: "Mine" }] });
  });
});

describe("a note sent later", () => {
  const send = ({ groupId, studyId }: Base, { as, userId }: Base["ann"], text: string, over: { text: string; shared: boolean }[], shared = false) =>
    as.mutation(api.studyNotes.save, { groupId, studyId, questionId: "q1", text, shared, over, writer: userId });
  const mine = (text: string, shared = false) => ({ questionId: "q1", text, shared });

  test("replaces the words it was typed over, including ones it sent itself", async () => {
    const base = await setup();
    expect(await send(base, base.ann, "One", [{ text: "", shared: false }])).toBeNull();
    await send(base, base.ann, "One two", [{ text: "One ", shared: false }], true);
    await send(base, base.ann, "One two three", [{ text: "", shared: false }, { text: "One two", shared: true }], true);
    await send(base, base.ann, "One two three", [], true);
    expect(await read(base, base.ann.as)).toMatchObject({ mine: [mine("One two three", true)], merged: [] });
    await send(base, base.ann, "", [{ text: "One two three", shared: true }]);
    expect(await stored(base.t)).toEqual([]);
  });

  test("keeps both when the note was changed elsewhere since, each shared or private as it was", async () => {
    const base = await setup();
    await write(base, base.ann.as, "Newer, on the laptop", { shared: true });
    await send(base, base.ann, "Older, on the phone", [{ text: "", shared: false }]);
    const both = { mine: [mine("Older, on the phone")], merged: [mine("Newer, on the laptop", true)] };
    expect(await read(base, base.ann.as)).toMatchObject(both);
    await send(base, base.ann, "", [{ text: "Something else", shared: false }]);
    expect(await read(base, base.ann.as)).toMatchObject(both);
    await setParts(base, []);
    await send(base, base.ann, "On a removed question", [{ text: "Something else", shared: false }]);
    expect((await stored(base.t)).map(({ question }) => question)).toEqual(Array(3).fill("Why a vine?"));
  });

  test("stays private if sharing was turned off elsewhere, or was off where it was typed", async () => {
    const base = await setup();
    await write(base, base.ann.as, "Mine", { shared: false });
    await send(base, base.ann, "Mine and more", [{ text: "Mine", shared: true }], true);
    expect(await read(base, base.ann.as)).toMatchObject({ mine: [mine("Mine and more")], merged: [] });
    await write(base, base.ann.as, "Mine and more", { shared: true });
    await send(base, base.ann, "Private", [{ text: "Mine and more", shared: false }], false);
    expect(await read(base, base.ann.as)).toMatchObject({ mine: [mine("Private")], merged: [] });
  });

  test("is only saved for the account that wrote it", async () => {
    const base = await setup();
    const { ann, bo, t, groupId, studyId } = base;
    const args = { groupId, studyId, questionId: "q1", text: "Ann's", shared: false, over: [], writer: ann.userId };
    expect(await bo.as.mutation(api.studyNotes.save, args)).toBe("otherAccount");
    expect(await t.mutation(api.studyNotes.save, args)).toBe("otherAccount");
    expect(await stored(t)).toEqual([]);
  });
});

describe("notes belong to the member", () => {
  const merge = (t: T, removeId: Id<"attendanceMembers">, memberId: Id<"attendanceMembers">) =>
    asUser(t, ADMIN).mutation(api.attendanceMembers.merge, { removeId, keep: { memberId }, resolutions: { name: "keep", email: "keep" } });

  test("a merge moves them, and keeps both on one question, each shared or private as it was", async () => {
    const base = await setup();
    const { t, ann, bo, leader } = base;
    await write(base, ann.as, "From Ann", { shared: true });
    await write(base, bo.as, "From Bo");
    await write(base, bo.as, "Only Bo", { questionId: "q2" });
    await merge(t, bo.memberId, ann.memberId);
    const both = {
      mine: [
        { questionId: "q1", text: "From Ann", shared: true },
        { questionId: "q2", text: "Only Bo", shared: false },
      ],
      merged: [{ questionId: "q1", text: "From Bo", shared: false }],
    };
    for (const account of [ann.as, bo.as]) expect(await read(base, account)).toMatchObject(both);
    expect((await read(base, leader.as))?.shared).toEqual([{ questionId: "q1", name: "Ann Lee", text: "From Ann" }]);
    await write(base, ann.as, "Ann again", { shared: false });
    await setParts(base, []);
    expect((await read(base, ann.as))?.removed.map(({ questionId }) => questionId)).toEqual(["q1", "q2"]);
    expect((await stored(t)).map(({ text }) => text).sort()).toEqual(["Ann again", "From Bo", "Only Bo"]);
    await t.mutation(internal.account.wipe, { userId: bo.userId });
    expect((await stored(t)).map(({ text }) => text)).toEqual(["Ann again"]);
  });

  test("more notes than fit in one go are all moved, and all deleted", async () => {
    vi.useFakeTimers();
    const base = await setup();
    const { t, ann, bo, groupId, studyId } = base;
    const many = 2 * NOTES_AT_ONCE + 5;
    await t.run(async (ctx) => {
      for (let n = 0; n < many; n++) {
        await ctx.db.insert("studyNotes", { groupId, studyId, memberId: bo.memberId, userId: bo.userId, partId: "p1", questionId: `old${n}`, question: "Old", text: "Mine", shared: false, fromMerge: false });
      }
    });
    await merge(t, bo.memberId, ann.memberId);
    await expect(asUser(t, ADMIN).mutation(api.attendanceMembers.remove, { memberId: ann.memberId })).rejects.toThrow(/still moving/);
    const third = await asUser(t, ADMIN).mutation(api.attendanceMembers.create, { name: "Anne Lee" });
    await expect(merge(t, third, ann.memberId)).rejects.toThrow(/still moving/);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await stored(t)).filter(({ memberId }) => memberId === ann.memberId)).toHaveLength(many);
    await asUser(t, ADMIN).mutation(api.attendanceMembers.remove, { memberId: ann.memberId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await stored(t)).toEqual([]);
  });

  test("the second note can be deleted, by its writer and nobody else, until the group ends", async () => {
    const base = await setup();
    const { t, ann, bo, leader, groupId } = base;
    for (const questionId of ["q1", "q2"]) {
      await write(base, ann.as, "Ann's", { questionId });
      await write(base, bo.as, "Bo's", { questionId });
    }
    await merge(t, bo.memberId, ann.memberId);
    const second = async () => (await stored(t)).filter(({ fromMerge }) => fromMerge).map(({ _id }) => _id);
    const [first, other] = await second();
    const usual = (await stored(t)).find(({ fromMerge }) => !fromMerge);
    if (!usual) throw new Error("no note");
    await leader.as.mutation(api.studyNotes.removeMerged, { noteId: first });
    await ann.as.mutation(api.studyNotes.removeMerged, { noteId: usual._id });
    expect(await stored(t)).toHaveLength(4);
    await ann.as.mutation(api.studyNotes.removeMerged, { noteId: first });
    await ann.as.mutation(api.studyNotes.removeMerged, { noteId: first });
    expect(await second()).toEqual([other]);
    await leader.as.mutation(api.reapGroups.end, { groupId });
    await expect(ann.as.mutation(api.studyNotes.removeMerged, { noteId: other })).rejects.toThrow(/only be read/);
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

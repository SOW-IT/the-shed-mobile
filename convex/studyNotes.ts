import { ConvexError, v } from "convex/values";
import { REAP_LIMITS } from "../shared/reapGroups";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query } from "./_generated/server";
import { type Ctx, optionalUser } from "./model";
import { placesIn } from "./reapGroupPeople";
import { groupForMe, nameOf, requireOpen, studyIdsOf } from "./reapGroups";
import { noteOn, settleStudyNotes } from "./studyNoteData";

type Group = Doc<"reapGroups">;

const questionsOf = async (ctx: Ctx, studyId: Id<"studies">) => {
  const content = await ctx.db
    .query("studyContents")
    .withIndex("by_studyId", (q) => q.eq("studyId", studyId))
    .unique();
  const questions = new Map<string, { partId: string; question: string }>();
  for (const { id: partId, blocks } of content?.parts ?? []) {
    for (const block of blocks) if (block.type === "question") questions.set(block.id, { partId, question: block.text });
  }
  return questions;
};

const groupReading = async (ctx: Ctx, rawGroupId: string, rawStudyId: string) => {
  const seat = await groupForMe(ctx, rawGroupId);
  const studyId = ctx.db.normalizeId("studies", rawStudyId);
  return seat?.place.status === "in" && studyId ? { group: seat.group, me: seat.me, studyId } : null;
};

type Reading = NonNullable<Awaited<ReturnType<typeof groupReading>>>;

const sharedOn = (ctx: Ctx, group: Group, studyId: Id<"studies">, questionId: string) =>
  ctx.db
    .query("studyNotes")
    .withIndex("by_groupId_and_studyId_and_shared_and_questionId", (q) =>
      q.eq("groupId", group._id).eq("studyId", studyId).eq("shared", true).eq("questionId", questionId)
    );

const nextShared = (ctx: Ctx, group: Group, studyId: Id<"studies">, after: string) =>
  ctx.db
    .query("studyNotes")
    .withIndex("by_groupId_and_studyId_and_shared_and_questionId", (q) =>
      q.eq("groupId", group._id).eq("studyId", studyId).eq("shared", true).gt("questionId", after)
    )
    .first();

const nextOwn = (ctx: Ctx, { group, me, studyId }: Reading, fromMerge: boolean, after: string) =>
  ctx.db
    .query("studyNotes")
    .withIndex("by_groupId_and_studyId_and_memberId_and_fromMerge_and_questionId", (q) =>
      q.eq("groupId", group._id).eq("studyId", studyId).eq("memberId", me._id).eq("fromMerge", fromMerge).gt("questionId", after)
    )
    .first();

const firstOnEach = async function* (next: (after: string) => Promise<Doc<"studyNotes"> | null>) {
  for (let note = await next(""); note; note = await next(note.questionId)) yield note;
};

const membersOf = (ctx: Ctx, group: Group) => {
  let members: Promise<Set<Id<"attendanceMembers">>> | undefined;
  return () => (members ??= placesIn(ctx, group._id, "in").then((places) => new Set(places.map(({ memberId }) => memberId))));
};

const noteValidator = v.object({ _id: v.id("studyNotes"), text: v.string(), shared: v.boolean() });
const shownNote = ({ _id, text, shared }: Doc<"studyNotes">) => ({ _id, text, shared });

export const removedQuestions = query({
  args: { groupId: v.string(), studyId: v.string() },
  returns: v.array(v.object({ questionId: v.string(), question: v.string(), partId: v.string() })),
  handler: async (ctx, args) => {
    const reading = await groupReading(ctx, args.groupId, args.studyId);
    if (!reading) return [];
    const { group, studyId } = reading;
    const asked = await questionsOf(ctx, studyId);
    const members = membersOf(ctx, group);
    const removed = new Map<string, Doc<"studyNotes">>();
    for (const fromMerge of [false, true]) {
      for await (const note of firstOnEach((after) => nextOwn(ctx, reading, fromMerge, after))) if (!asked.has(note.questionId)) removed.set(note.questionId, note);
    }
    for await (const { questionId } of firstOnEach((after) => nextShared(ctx, group, studyId, after))) {
      if (asked.has(questionId) || removed.has(questionId)) continue;
      for await (const answer of sharedOn(ctx, group, studyId, questionId)) {
        if (!(await members()).has(answer.memberId)) continue;
        removed.set(questionId, answer);
        break;
      }
    }
    return [...removed.values()].map(({ questionId, question, partId }) => ({ questionId, question, partId }));
  },
});

export const onQuestion = query({
  args: { groupId: v.string(), studyId: v.string(), questionId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      mine: v.union(v.null(), noteValidator),
      merged: v.array(noteValidator),
      answers: v.array(v.object({ _id: v.id("studyNotes"), name: v.string(), text: v.string() })),
    })
  ),
  handler: async (ctx, args) => {
    const reading = await groupReading(ctx, args.groupId, args.studyId);
    if (!reading) return null;
    const { group, me, studyId } = reading;
    const { questionId } = args;
    const mine = await noteOn(ctx, { groupId: group._id, studyId, memberId: me._id, questionId });
    const merged = [];
    for await (const note of ctx.db
      .query("studyNotes")
      .withIndex("by_groupId_and_studyId_and_memberId_and_fromMerge_and_questionId", (q) =>
        q.eq("groupId", group._id).eq("studyId", studyId).eq("memberId", me._id).eq("fromMerge", true).eq("questionId", questionId)
      )) {
      merged.push(shownNote(note));
    }
    const members = membersOf(ctx, group);
    const answers = [];
    for await (const { _id, memberId, text } of sharedOn(ctx, group, studyId, questionId)) {
      const member = memberId !== me._id && (await members()).has(memberId) ? await ctx.db.get("attendanceMembers", memberId) : null;
      if (member) answers.push({ _id, name: await nameOf(ctx, member), text });
    }
    return { mine: mine && shownNote(mine), merged, answers };
  },
});

const wordsValidator = v.object({ text: v.string(), shared: v.boolean() });

export const save = mutation({
  args: {
    groupId: v.id("reapGroups"),
    studyId: v.id("studies"),
    questionId: v.string(),
    ...wordsValidator.fields,
    over: v.optional(v.array(wordsValidator)),
    writer: v.optional(v.id("users")),
  },
  returns: v.union(v.null(), v.literal("otherAccount")),
  handler: async (ctx, { groupId, studyId, questionId, text: raw, shared, over, writer }) => {
    const user = await optionalUser(ctx);
    if (writer !== undefined && user?._id !== writer) return "otherAccount";
    const reading = await groupReading(ctx, groupId, studyId);
    if (!user || !reading) throw new ConvexError("You're not in this group any more, so this can't be saved.");
    requireOpen(reading.group);
    const text = raw.trim();
    if (text.length > REAP_LIMITS.note) throw new ConvexError(`A note can be at most ${REAP_LIMITS.note} characters.`);
    const where = { groupId, studyId, memberId: reading.me._id, questionId };
    const saved = await noteOn(ctx, where);
    const typedOver = over?.filter((words) => words.text.trim() === saved?.text);
    const changedElsewhere = saved !== null && typedOver?.length === 0 && saved.text !== text;
    if (!text) {
      if (saved && !changedElsewhere) await ctx.db.delete("studyNotes", saved._id);
      return null;
    }
    if (!studyIdsOf(reading.group).includes(studyId)) throw new ConvexError("Your group isn't reading this study.");
    const about = (await questionsOf(ctx, studyId)).get(questionId) ?? (saved && { partId: saved.partId, question: saved.question });
    if (!about) throw new ConvexError("That question was removed from the study, so this can't be saved.");
    if (saved && !changedElsewhere) {
      const sharingMoved = typedOver !== undefined && !typedOver.some((words) => words.shared === saved.shared);
      await ctx.db.patch("studyNotes", saved._id, { ...about, text, shared: shared && (saved.shared || !sharingMoved), userId: user._id });
      return null;
    }
    if (saved) await ctx.db.patch("studyNotes", saved._id, { fromMerge: true });
    await ctx.db.insert("studyNotes", { ...where, ...about, text, shared, userId: user._id, fromMerge: false });
    return null;
  },
});

export const removeMerged = mutation({
  args: { noteId: v.id("studyNotes") },
  returns: v.null(),
  handler: async (ctx, { noteId }) => {
    const note = await ctx.db.get("studyNotes", noteId);
    const reading = note && (await groupReading(ctx, note.groupId, note.studyId));
    if (!reading || !note.fromMerge || note.memberId !== reading.me._id) return null;
    requireOpen(reading.group);
    await ctx.db.delete("studyNotes", noteId);
    return null;
  },
});

export const settleRest = internalMutation({
  args: { from: v.id("attendanceMembers"), into: v.union(v.id("attendanceMembers"), v.null()) },
  returns: v.null(),
  handler: async (ctx, { from, into }) => {
    await settleStudyNotes(ctx, from, into);
    return null;
  },
});

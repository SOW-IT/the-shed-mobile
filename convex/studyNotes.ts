import { ConvexError, v } from "convex/values";
import { REAP_LIMITS } from "../shared/reapGroups";
import { STUDY_LIMITS } from "../shared/studies";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { type Ctx, optionalUser } from "./model";
import { placeOf } from "./reapGroupPeople";
import { groupForMe, nameOf, requireOpen, studyIdsOf } from "./reapGroups";
import { noteOn } from "./studyNoteData";

const MINE_MAX = 2 * STUDY_LIMITS.parts * STUDY_LIMITS.blocks;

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

const isIn = async (ctx: Ctx, group: Group, memberId: Id<"attendanceMembers">) => (await placeOf(ctx, group._id, memberId))?.status === "in";

export const mine = query({
  args: { groupId: v.string(), studyId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      notes: v.array(
        v.object({ _id: v.id("studyNotes"), questionId: v.string(), text: v.string(), shared: v.boolean(), fromMerge: v.boolean() })
      ),
      removed: v.array(v.object({ questionId: v.string(), question: v.string(), partId: v.string() })),
    })
  ),
  handler: async (ctx, args) => {
    const reading = await groupReading(ctx, args.groupId, args.studyId);
    if (!reading) return null;
    const { group, me, studyId } = reading;
    const questions = await questionsOf(ctx, studyId);
    const notes = await ctx.db
      .query("studyNotes")
      .withIndex("by_groupId_and_studyId_and_memberId_and_fromMerge_and_questionId", (q) => q.eq("groupId", group._id).eq("studyId", studyId).eq("memberId", me._id))
      .take(MINE_MAX);
    const removed = new Map(notes.flatMap((note) => (questions.has(note.questionId) ? [] : [[note.questionId, note]])));
    for (let note = await nextShared(ctx, group, studyId, ""); note; note = await nextShared(ctx, group, studyId, note.questionId)) {
      if (questions.has(note.questionId) || removed.has(note.questionId)) continue;
      for await (const answer of sharedOn(ctx, group, studyId, note.questionId)) {
        if (!(await isIn(ctx, group, answer.memberId))) continue;
        removed.set(answer.questionId, answer);
        break;
      }
    }
    return {
      notes: notes.map(({ _id, questionId, text, shared, fromMerge }) => ({ _id, questionId, text, shared, fromMerge })),
      removed: [...removed.values()].map(({ questionId, question, partId }) => ({ questionId, question, partId })),
    };
  },
});

export const answers = query({
  args: { groupId: v.string(), studyId: v.string(), questionId: v.string() },
  returns: v.array(v.object({ _id: v.id("studyNotes"), name: v.string(), text: v.string() })),
  handler: async (ctx, args) => {
    const reading = await groupReading(ctx, args.groupId, args.studyId);
    if (!reading) return [];
    const { group, me, studyId } = reading;
    const found = [];
    for await (const { _id, memberId, text } of sharedOn(ctx, group, studyId, args.questionId)) {
      const member = memberId !== me._id && (await isIn(ctx, group, memberId)) ? await ctx.db.get("attendanceMembers", memberId) : null;
      if (member) found.push({ _id, name: await nameOf(ctx, member), text });
    }
    return found;
  },
});

export const save = mutation({
  args: { groupId: v.id("reapGroups"), studyId: v.id("studies"), questionId: v.string(), text: v.string(), shared: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { groupId, studyId, questionId, text: raw, shared }) => {
    const user = await optionalUser(ctx);
    const reading = await groupReading(ctx, groupId, studyId);
    if (!user || !reading) throw new ConvexError("You're not in this group any more, so this can't be saved.");
    requireOpen(reading.group);
    const text = raw.trim();
    if (text.length > REAP_LIMITS.note) throw new ConvexError(`A note can be at most ${REAP_LIMITS.note} characters.`);
    const where = { groupId, studyId, memberId: reading.me._id, questionId };
    const saved = await noteOn(ctx, where);
    if (!text) {
      if (saved) await ctx.db.delete("studyNotes", saved._id);
      return null;
    }
    if (!studyIdsOf(reading.group).includes(studyId)) throw new ConvexError("Your group isn't reading this study.");
    const about = (await questionsOf(ctx, studyId)).get(questionId);
    if (saved) await ctx.db.patch("studyNotes", saved._id, { ...about, text, shared, userId: user._id });
    else if (!about) throw new ConvexError("That question was removed from the study, so this can't be saved.");
    else await ctx.db.insert("studyNotes", { ...where, ...about, text, shared, userId: user._id, fromMerge: false });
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

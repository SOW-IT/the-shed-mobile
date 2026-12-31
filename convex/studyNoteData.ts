import { ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import type { Ctx } from "./model";

type Note = Doc<"studyNotes">;
type MemberId = Id<"attendanceMembers">;

export const NOTES_AT_ONCE = 300;

export const noteOn = (ctx: Ctx, { groupId, studyId, memberId, questionId }: Pick<Note, "groupId" | "studyId" | "memberId" | "questionId">) =>
  ctx.db
    .query("studyNotes")
    .withIndex("by_groupId_and_studyId_and_memberId_and_fromMerge_and_questionId", (q) =>
      q.eq("groupId", groupId).eq("studyId", studyId).eq("memberId", memberId).eq("fromMerge", false).eq("questionId", questionId)
    )
    .unique();

export const requireNotesSettled = (...members: readonly Doc<"attendanceMembers">[]) => {
  if (members.some(({ notesArriving }) => notesArriving)) {
    throw new ConvexError("The last merge is still moving their study notes. Try again in a minute.");
  }
};

export const settleStudyNotes = async (ctx: MutationCtx, from: MemberId, into: MemberId | null) => {
  const notes = await ctx.db
    .query("studyNotes")
    .withIndex("by_memberId", (q) => q.eq("memberId", from))
    .take(NOTES_AT_ONCE);
  for (const note of notes) {
    if (into === null) {
      await ctx.db.delete("studyNotes", note._id);
      continue;
    }
    const taken = !note.fromMerge && (await noteOn(ctx, { ...note, memberId: into })) !== null;
    await ctx.db.patch("studyNotes", note._id, { memberId: into, ...(taken ? { fromMerge: true } : {}) });
  }
  const more = notes.length === NOTES_AT_ONCE;
  if (into !== null) await ctx.db.patch("attendanceMembers", into, { notesArriving: more || undefined });
  if (more) await ctx.scheduler.runAfter(0, internal.studyNotes.settleRest, { from, into });
};

export const deleteStudyNotesBy = async (ctx: MutationCtx, userId: Id<"users">, most: number): Promise<boolean> => {
  const notes = await ctx.db
    .query("studyNotes")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .take(most);
  for (const note of notes) await ctx.db.delete("studyNotes", note._id);
  return notes.length === most;
};

import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import type { Ctx } from "./model";

type Note = Doc<"studyNotes">;
type MemberId = Id<"attendanceMembers">;

const BATCH = 100;

export const noteOn = (ctx: Ctx, { groupId, studyId, memberId, questionId }: Pick<Note, "groupId" | "studyId" | "memberId" | "questionId">) =>
  ctx.db
    .query("studyNotes")
    .withIndex("by_groupId_and_studyId_and_memberId_and_questionId", (q) =>
      q.eq("groupId", groupId).eq("studyId", studyId).eq("memberId", memberId).eq("questionId", questionId)
    )
    .unique();

async function eachNoteOf(ctx: MutationCtx, memberId: MemberId, change: (note: Note) => Promise<void>) {
  const next = () =>
    ctx.db
      .query("studyNotes")
      .withIndex("by_memberId", (q) => q.eq("memberId", memberId))
      .take(BATCH);
  for (let notes = await next(); notes.length > 0; notes = await next()) for (const note of notes) await change(note);
}

export const deleteStudyNotesOf = (ctx: MutationCtx, memberId: MemberId) => eachNoteOf(ctx, memberId, (note) => ctx.db.delete("studyNotes", note._id));

export const moveStudyNotes = (ctx: MutationCtx, from: MemberId, into: MemberId) =>
  eachNoteOf(ctx, from, async (note) => {
    const kept = await noteOn(ctx, { ...note, memberId: into });
    if (!kept) {
      await ctx.db.patch("studyNotes", note._id, { memberId: into });
      return;
    }
    if (kept.text !== note.text) {
      await ctx.db.patch("studyNotes", kept._id, { text: `${kept.text}\n\n${note.text}`, shared: kept.shared && note.shared });
    }
    await ctx.db.delete("studyNotes", note._id);
  });

export const deleteStudyNotesBy = async (ctx: MutationCtx, userId: Id<"users">, most: number): Promise<boolean> => {
  const notes = await ctx.db
    .query("studyNotes")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .take(most);
  for (const note of notes) await ctx.db.delete("studyNotes", note._id);
  return notes.length === most;
};

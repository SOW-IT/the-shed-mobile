import { ConvexError, v } from "convex/values";
import { REAP_LIMITS } from "../shared/reapGroups";
import { STUDY_LIMITS } from "../shared/studies";
import { mutation, query } from "./_generated/server";
import { optionalUser } from "./model";
import { placesIn } from "./reapGroupPeople";
import { groupForMe, nameOf, requireOpen, studyIdsOf } from "./reapGroups";
import { noteOn } from "./studyNoteData";

const MINE_MAX = 2 * STUDY_LIMITS.parts * STUDY_LIMITS.blocks;
const SHARED_MAX = 2000;

const question = { partId: v.string(), questionId: v.string(), question: v.string(), text: v.string() };

export const forStudy = query({
  args: { groupId: v.string(), studyId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      mine: v.array(v.object({ ...question, shared: v.boolean() })),
      shared: v.array(v.object({ ...question, _id: v.id("studyNotes"), name: v.string() })),
    })
  ),
  handler: async (ctx, args) => {
    const seat = await groupForMe(ctx, args.groupId);
    const studyId = ctx.db.normalizeId("studies", args.studyId);
    if (seat?.place.status !== "in" || !studyId) return null;
    const { group, me } = seat;
    const mine = await ctx.db
      .query("studyNotes")
      .withIndex("by_groupId_and_studyId_and_memberId_and_questionId", (q) => q.eq("groupId", group._id).eq("studyId", studyId).eq("memberId", me._id))
      .take(MINE_MAX);
    const rows = await ctx.db
      .query("studyNotes")
      .withIndex("by_groupId_and_studyId_and_shared", (q) => q.eq("groupId", group._id).eq("studyId", studyId).eq("shared", true))
      .take(SHARED_MAX);
    const writers = new Set(rows.map(({ memberId }) => memberId));
    const names = new Map<string, string>();
    for (const { memberId } of await placesIn(ctx, group._id, "in")) {
      const member = memberId !== me._id && writers.has(memberId) ? await ctx.db.get("attendanceMembers", memberId) : null;
      if (member) names.set(memberId, await nameOf(ctx, member));
    }
    return {
      mine: mine.map(({ partId, questionId, question, text, shared }) => ({ partId, questionId, question, text, shared })),
      shared: rows.flatMap(({ _id, memberId, partId, questionId, question, text }) => {
        const name = names.get(memberId);
        return name === undefined ? [] : [{ _id, name, partId, questionId, question, text }];
      }),
    };
  },
});

export const save = mutation({
  args: { groupId: v.id("reapGroups"), studyId: v.id("studies"), questionId: v.string(), text: v.string(), shared: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { groupId, studyId, questionId, text: raw, shared }) => {
    const user = await optionalUser(ctx);
    const seat = await groupForMe(ctx, groupId);
    if (!user || seat?.place.status !== "in") throw new ConvexError("You're not in this group any more, so this can't be saved.");
    requireOpen(seat.group);
    const text = raw.trim();
    if (text.length > REAP_LIMITS.note) throw new ConvexError(`A note can be at most ${REAP_LIMITS.note} characters.`);
    const where = { groupId, studyId, memberId: seat.me._id, questionId };
    const saved = await noteOn(ctx, where);
    if (!text) {
      if (saved) await ctx.db.delete("studyNotes", saved._id);
      return null;
    }
    if (!studyIdsOf(seat.group).includes(studyId)) throw new ConvexError("Your group isn't reading this study.");
    const content = await ctx.db
      .query("studyContents")
      .withIndex("by_studyId", (q) => q.eq("studyId", studyId))
      .unique();
    const asked = (content?.parts ?? [])
      .flatMap((part) => part.blocks.map((block) => ({ partId: part.id, block })))
      .find(({ block }) => block.type === "question" && block.id === questionId);
    const about = asked?.block.type === "question" ? { partId: asked.partId, question: asked.block.text } : {};
    if (saved) await ctx.db.patch("studyNotes", saved._id, { ...about, text, shared, userId: user._id });
    else if (about.partId === undefined) throw new ConvexError("That question was removed from the study, so this can't be saved.");
    else await ctx.db.insert("studyNotes", { ...where, ...about, text, shared, userId: user._id });
    return null;
  },
});

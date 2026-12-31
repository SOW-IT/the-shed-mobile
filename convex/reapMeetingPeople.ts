import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import type { Ctx } from "./model";

type MemberId = Id<"attendanceMembers">;

const BATCH = 200;

export const cameTo = (ctx: Ctx, meetingId: Id<"reapMeetings">, memberId: MemberId) =>
  ctx.db
    .query("reapMeetingPeople")
    .withIndex("by_meetingId_and_memberId", (q) => q.eq("meetingId", meetingId).eq("memberId", memberId))
    .unique();

const notCounted = async (ctx: MutationCtx, row: Doc<"reapMeetingPeople">) => {
  await ctx.db.delete("reapMeetingPeople", row._id);
  const meeting = await ctx.db.get("reapMeetings", row.meetingId);
  if (meeting) await ctx.db.patch("reapMeetings", meeting._id, { came: meeting.came - 1 });
};

export const settleMeetings = async (ctx: MutationCtx, from: MemberId, into: MemberId | null) => {
  const next = () =>
    ctx.db
      .query("reapMeetingPeople")
      .withIndex("by_memberId_and_groupId", (q) => q.eq("memberId", from))
      .take(BATCH);
  for (let rows = await next(); rows.length > 0; rows = await next()) {
    for (const row of rows) {
      if (into === null || (await cameTo(ctx, row.meetingId, into))) await notCounted(ctx, row);
      else await ctx.db.patch("reapMeetingPeople", row._id, { memberId: into });
    }
  }
};

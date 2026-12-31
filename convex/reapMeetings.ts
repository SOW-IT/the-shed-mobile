import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { parseDayKey, sydneyDayKey } from "../shared/calendar";

import { REAP_LIMITS } from "../shared/reapGroups";
import { partName } from "../shared/studies";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type MutationCtx, query } from "./_generated/server";
import { visibleMember } from "./memberProfile";
import type { Ctx } from "./model";
import { placesIn, placesOf } from "./reapGroupPeople";
import { groupForMe, nameOf, pickedStudy, requireGroupLeader, runs, studyIdsOf } from "./reapGroups";

type Meeting = Doc<"reapMeetings">;

const coveredValidator = v.object({ studyId: v.id("studies"), partId: v.string() });

export const meetingValidator = v.object({
  _id: v.id("reapMeetings"),
  date: v.string(),
  study: v.union(v.string(), v.null()),
  part: v.union(v.string(), v.null()),
  came: v.number(),
});

export const shownMeeting = async (ctx: Ctx, { _id, date, covered, came }: Meeting) => ({
  _id,
  date,
  study: covered ? ((await pickedStudy(ctx, covered.studyId))?.title ?? null) : null,
  part: covered?.part ?? null,
  came,
});

export const peopleAt = (ctx: Ctx, meetingId: Id<"reapMeetings">) =>
  ctx.db
    .query("reapMeetingPeople")
    .withIndex("by_meetingId_and_memberId", (q) => q.eq("meetingId", meetingId))
    .take(2 * REAP_LIMITS.people);

export const list = query({
  args: { groupId: v.string(), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(meetingValidator),
  handler: async (ctx, { groupId, paginationOpts }) => {
    const mine = await groupForMe(ctx, groupId);
    if (mine?.place.status !== "in") return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db
      .query("reapMeetings")
      .withIndex("by_groupId_and_date", (q) => q.eq("groupId", mine.group._id))
      .order("desc")
      .paginate(paginationOpts);
    return { ...result, page: await Promise.all(result.page.map((meeting) => shownMeeting(ctx, meeting))) };
  },
});

const partsOf = async (ctx: Ctx, studyId: Id<"studies">) => {
  const content = await ctx.db
    .query("studyContents")
    .withIndex("by_studyId", (q) => q.eq("studyId", studyId))
    .unique();
  return (content?.parts ?? []).map((part, index) => ({ partId: part.id, part: partName(part, index) }));
};

export const form = query({
  args: { groupId: v.string(), meetingId: v.union(v.id("reapMeetings"), v.null()) },
  returns: v.union(
    v.null(),
    v.object({
      date: v.union(v.string(), v.null()),
      covered: v.union(coveredValidator, v.null()),
      studies: v.array(v.object({ studyId: v.id("studies"), title: v.string(), parts: v.array(v.object({ partId: v.string(), part: v.string() })) })),
      people: v.array(v.object({ memberId: v.id("attendanceMembers"), name: v.string(), came: v.boolean() })),
    })
  ),
  handler: async (ctx, { groupId, meetingId }) => {
    const mine = await groupForMe(ctx, groupId);
    if (!mine || !(await runs(ctx, mine.place))) return null;
    const { group } = mine;
    const meeting = meetingId ? await ctx.db.get("reapMeetings", meetingId) : null;
    if (meetingId && meeting?.groupId !== group._id) return null;
    const covered = meeting?.covered;
    const studies = [];
    for (const studyId of studyIdsOf(group)) {
      const study = await pickedStudy(ctx, studyId);
      if (!study) continue;
      const parts = await partsOf(ctx, studyId);
      const gone = covered?.studyId === studyId && !parts.some(({ partId }) => partId === covered.partId);
      studies.push({ studyId, title: study.title, parts: gone ? [...parts, { partId: covered.partId, part: covered.part }] : parts });
    }
    const came = new Set(meeting ? (await peopleAt(ctx, meeting._id)).map(({ memberId }) => memberId) : []);
    const members = new Set([...(await placesIn(ctx, group._id, "in")).map(({ memberId }) => memberId), ...came]);
    const people = [];
    for (const memberId of members) {
      const member = await ctx.db.get("attendanceMembers", memberId);
      if (member) people.push({ memberId, name: await nameOf(ctx, member), came: came.has(memberId) });
    }
    return {
      date: meeting?.date ?? null,
      covered: covered ? { studyId: covered.studyId, partId: covered.partId } : null,
      studies,
      people: people.sort((a, b) => a.name.localeCompare(b.name)),
    };
  },
});

const requireDay = (raw: string) => {
  const date = parseDayKey(raw);
  if (!date) throw new ConvexError("Pick the day you met.");
  if (date > sydneyDayKey(Date.now())) throw new ConvexError("That day hasn't come yet. Add the meeting once you've met.");
  return date;
};

const coveredPart = async (ctx: MutationCtx, group: Doc<"reapGroups">, before: Meeting["covered"], picked: { studyId: Id<"studies">; partId: string } | null) => {
  if (!picked) return undefined;
  const { studyId, partId } = picked;
  if (before?.studyId === studyId && before.partId === partId) return before;
  const part = studyIdsOf(group).includes(studyId) ? (await partsOf(ctx, studyId)).find((one) => one.partId === partId) : undefined;
  if (!part) throw new ConvexError("That part isn't in the study any more. Pick another.");
  return { studyId, ...part };
};

export const save = mutation({
  args: {
    groupId: v.id("reapGroups"),
    meetingId: v.union(v.id("reapMeetings"), v.null()),
    date: v.string(),
    covered: v.union(coveredValidator, v.null()),
    came: v.array(v.id("attendanceMembers")),
  },
  returns: v.id("reapMeetings"),
  handler: async (ctx, args) => {
    const { group } = await requireGroupLeader(ctx, args.groupId);
    const before = args.meetingId ? await ctx.db.get("reapMeetings", args.meetingId) : null;
    if (args.meetingId && before?.groupId !== group._id) throw new ConvexError("That meeting was deleted.");
    const date = requireDay(args.date);
    const covered = await coveredPart(ctx, group, before?.covered, args.covered);
    const already = before ? await peopleAt(ctx, before._id) : [];
    const allowed = new Set([...(await placesIn(ctx, group._id, "in")), ...already].map(({ memberId }) => memberId));
    if (args.came.some((memberId) => !allowed.has(memberId))) {
      throw new ConvexError("Someone you ticked has left the group or been merged. Close this and open it again.");
    }
    const came = new Set(args.came);
    const fields = { date, covered, came: came.size };
    if (before) await ctx.db.patch("reapMeetings", before._id, fields);
    const meetingId = before?._id ?? (await ctx.db.insert("reapMeetings", { groupId: group._id, ...fields }));
    for (const row of already) if (!came.delete(row.memberId)) await ctx.db.delete("reapMeetingPeople", row._id);
    for (const memberId of came) await ctx.db.insert("reapMeetingPeople", { meetingId, groupId: group._id, memberId });
    return meetingId;
  },
});

export const remove = mutation({
  args: { groupId: v.id("reapGroups"), meetingId: v.id("reapMeetings") },
  returns: v.null(),
  handler: async (ctx, { groupId, meetingId }) => {
    await requireGroupLeader(ctx, groupId);
    const meeting = await ctx.db.get("reapMeetings", meetingId);
    if (meeting?.groupId !== groupId) return null;
    for (const row of await peopleAt(ctx, meetingId)) await ctx.db.delete("reapMeetingPeople", row._id);
    await ctx.db.delete("reapMeetings", meetingId);
    return null;
  },
});

export const ofMember = query({
  args: { memberId: v.optional(v.string()) },
  returns: v.array(
    v.object({ groupId: v.id("reapGroups"), name: v.string(), leads: v.boolean(), inGroup: v.boolean(), ended: v.boolean(), meetings: v.number() })
  ),
  handler: async (ctx, { memberId }) => {
    const visible = await visibleMember(ctx, memberId);
    if (!visible) return [];
    const counts = new Map<Id<"reapGroups">, number>();
    const places = (await placesOf(ctx, visible.member._id)).filter(({ status }) => status === "in");
    for (const { groupId } of places) counts.set(groupId, 0);
    for await (const { groupId } of ctx.db.query("reapMeetingPeople").withIndex("by_memberId_and_groupId", (q) => q.eq("memberId", visible.member._id))) {
      counts.set(groupId, (counts.get(groupId) ?? 0) + 1);
    }
    const groups = [];
    for (const [groupId, meetings] of counts) {
      const group = await ctx.db.get("reapGroups", groupId);
      const place = places.find((one) => one.groupId === groupId);
      if (group) groups.push({ groupId, name: group.name, leads: place?.isLeader ?? false, inGroup: place !== undefined, ended: group.endedAt !== undefined, meetings });
    }
    return groups.sort((a, b) => Number(a.ended || !a.inGroup) - Number(b.ended || !b.inGroup) || a.name.localeCompare(b.name));
  },
});

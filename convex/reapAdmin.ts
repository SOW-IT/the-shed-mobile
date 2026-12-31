import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { byLeaderThenName } from "../shared/reapGroups";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { type Ctx, isAdminProfile, optionalProfile, requireAdmin } from "./model";
import { placeOf, placesIn } from "./reapGroupPeople";
import { campusLabel, hasLeader, memberOfLeader, nameOf, pickedStudy, requireOpen } from "./reapGroups";
import { meetingValidator, peopleAt, shownMeeting } from "./reapMeetings";

const isAdmin = async (ctx: Ctx) => {
  const caller = await optionalProfile(ctx);
  return caller !== null && (await isAdminProfile(ctx, caller.profile));
};

const peopleIn = async (ctx: Ctx, groupId: Id<"reapGroups">) => {
  const people = [];
  for (const { memberId, isLeader } of await placesIn(ctx, groupId, "in")) {
    const member = await ctx.db.get("attendanceMembers", memberId);
    if (member) people.push({ memberId, name: await nameOf(ctx, member), isLeader });
  }
  return people.sort(byLeaderThenName);
};

const newestMeeting = (ctx: Ctx, groupId: Id<"reapGroups">) =>
  ctx.db
    .query("reapMeetings")
    .withIndex("by_groupId_and_date", (q) => q.eq("groupId", groupId))
    .order("desc")
    .first();

const summary = async (ctx: Ctx, group: Doc<"reapGroups">) => {
  const people = await peopleIn(ctx, group._id);
  return {
    _id: group._id,
    name: group.name,
    campus: campusLabel(group.campus),
    leaders: people.filter(({ isLeader }) => isLeader).map(({ name }) => name),
    people: people.length,
    study: group.studyId ? ((await pickedStudy(ctx, group.studyId))?.title ?? null) : null,
    lastMet: (await newestMeeting(ctx, group._id))?.date ?? null,
    ended: group.endedAt !== undefined,
  };
};

export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(
    v.object({
      _id: v.id("reapGroups"),
      name: v.string(),
      campus: v.union(v.string(), v.null()),
      leaders: v.array(v.string()),
      people: v.number(),
      study: v.union(v.string(), v.null()),
      lastMet: v.union(v.string(), v.null()),
      ended: v.boolean(),
    })
  ),
  handler: async (ctx, { paginationOpts }) => {
    if (!(await isAdmin(ctx))) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db.query("reapGroups").withIndex("by_campus").paginate(paginationOpts);
    return { ...result, page: await Promise.all(result.page.map((group) => summary(ctx, group))) };
  },
});

export const get = query({
  args: { groupId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      _id: v.id("reapGroups"),
      name: v.string(),
      campus: v.union(v.string(), v.null()),
      study: v.union(v.string(), v.null()),
      ended: v.boolean(),
      canTakeOver: v.boolean(),
      people: v.array(v.object({ memberId: v.id("attendanceMembers"), name: v.string(), isLeader: v.boolean() })),
    })
  ),
  handler: async (ctx, args) => {
    const groupId = ctx.db.normalizeId("reapGroups", args.groupId);
    const group = groupId && (await isAdmin(ctx)) ? await ctx.db.get("reapGroups", groupId) : null;
    if (!group) return null;
    return {
      _id: group._id,
      name: group.name,
      campus: campusLabel(group.campus),
      study: group.studyId ? ((await pickedStudy(ctx, group.studyId))?.title ?? null) : null,
      ended: group.endedAt !== undefined,
      canTakeOver: group.endedAt === undefined && !(await hasLeader(ctx, group._id)),
      people: await peopleIn(ctx, group._id),
    };
  },
});

export const meetings = query({
  args: { groupId: v.id("reapGroups"), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(meetingValidator.extend({ names: v.array(v.string()) })),
  handler: async (ctx, { groupId, paginationOpts }) => {
    if (!(await isAdmin(ctx))) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db
      .query("reapMeetings")
      .withIndex("by_groupId_and_date", (q) => q.eq("groupId", groupId))
      .order("desc")
      .paginate(paginationOpts);
    const page = [];
    for (const meeting of result.page) {
      const names = [];
      for (const { memberId } of await peopleAt(ctx, meeting._id)) {
        const member = await ctx.db.get("attendanceMembers", memberId);
        if (member) names.push(await nameOf(ctx, member));
      }
      page.push({ ...(await shownMeeting(ctx, meeting)), names: names.sort((a, b) => a.localeCompare(b)) });
    }
    return { ...result, page };
  },
});

export const takeOver = mutation({
  args: { groupId: v.id("reapGroups") },
  returns: v.null(),
  handler: async (ctx, { groupId }) => {
    const caller = await requireAdmin(ctx);
    const group = await ctx.db.get("reapGroups", groupId);
    if (!group) throw new ConvexError("We couldn't find that group.");
    requireOpen(group);
    if (await hasLeader(ctx, groupId)) throw new ConvexError("This group has a leader already. Ask them to add you.");
    const memberId = await memberOfLeader(ctx, caller, group.campus);
    const place = await placeOf(ctx, groupId, memberId);
    if (place) await ctx.db.patch("reapGroupPeople", place._id, { status: "in", isLeader: true });
    else await ctx.db.insert("reapGroupPeople", { groupId, memberId, status: "in", isLeader: true });
    return null;
  },
});

import { v } from "convex/values";
import { CAMPUS_FIELD_KEY, metadataValueLabel } from "../shared/attendanceMemberMeta";
import { assignmentsOf, formatAssignment, sydneyCalendarYear } from "../shared/flow";
import { attendanceByYear, journeyOf } from "../shared/memberJourney";
import { ALUMNI, markedRoleIn } from "../shared/memberRole";
import { normalizeSubgroups, subgroupLabel } from "../shared/rollcall";
import type { Doc, Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { allMetadataFields, staffDisplayName } from "./attendanceMembers";
import { memberOfStaffEmail, memberOfUser } from "./memberAccounts";
import { type Ctx, currentStaffYear, isOrgEmail, optionalUser, roleTitlesForYear } from "./model";
import { isAssigned, optionalLeader, profilesOfMember } from "./staffMembers";

const MAX_EVENTS = 1000;

const eventsOf = async (ctx: Ctx, memberId: Id<"attendanceMembers">) => {
  const rows = await ctx.db
    .query("attendance")
    .withIndex("by_member", (q) => q.eq("memberId", memberId))
    .order("desc")
    .take(MAX_EVENTS);
  const events = new Map<Id<"events">, { _id: Id<"events">; name: string; at: number; campuses: string; weekly: boolean }>();
  for (const { eventId } of rows) {
    const event = events.has(eventId) ? null : await ctx.db.get("events", eventId);
    if (!event) continue;
    events.set(eventId, {
      _id: event._id,
      name: event.name,
      at: event.dateStart,
      campuses: normalizeSubgroups(event.subgroups).map(subgroupLabel).join(", "),
      weekly: event.weekly !== undefined,
    });
  }
  return [...events.values()].sort((a, b) => b.at - a.at);
};

const ownMember = async (ctx: Ctx) => await memberOfUser(ctx, await optionalUser(ctx));

export const visibleMember = async (ctx: Ctx, asked: string | undefined) => {
  const own = await ownMember(ctx);
  if (asked === undefined || own?._id === asked) return own && { member: own, isMe: true };
  const memberId = ctx.db.normalizeId("attendanceMembers", asked);
  if (!memberId || !(await optionalLeader(ctx))) return null;
  const member = await ctx.db.get("attendanceMembers", memberId);
  return member && { member, isMe: false };
};

const rolesByYear = async (ctx: Ctx, profiles: readonly Doc<"staffProfiles">[]) => {
  const roles: { year: number; label: string }[] = [];
  for (const profile of profiles) {
    const titles = await roleTitlesForYear(ctx, profile.year);
    for (const assignment of assignmentsOf(profile)) {
      roles.push({ year: profile.year, label: formatAssignment(assignment, titles) });
    }
  }
  return roles;
};

export const summary = query({
  args: { email: v.optional(v.string()) },
  returns: v.union(
    v.null(),
    v.object({ matched: v.literal(false), email: v.union(v.string(), v.null()) }),
    v.object({
      matched: v.literal(true),
      memberId: v.id("attendanceMembers"),
      weeklies: v.number(),
      others: v.number(),
      since: v.union(v.number(), v.null()),
    })
  ),
  handler: async (ctx, { email }) => {
    const user = await optionalUser(ctx);
    if (!user) return null;
    const own = email === undefined || email.trim().toLowerCase() === user.email?.toLowerCase();
    if (!own && !(await optionalLeader(ctx))) return null;
    const member = own ? await memberOfUser(ctx, user) : await memberOfStaffEmail(ctx, email.trim().toLowerCase());
    if (!member) return own && !isOrgEmail(user.email) ? { matched: false as const, email: user.email ?? null } : null;
    const events = await eventsOf(ctx, member._id);
    const weeklies = events.filter((event) => event.weekly).length;
    return {
      matched: true as const,
      memberId: member._id,
      weeklies,
      others: events.length - weeklies,
      since: events.at(-1)?.at ?? null,
    };
  },
});

export const get = query({
  args: { memberId: v.optional(v.string()) },
  returns: v.union(
    v.null(),
    v.object({
      memberId: v.id("attendanceMembers"),
      isMe: v.boolean(),
      name: v.string(),
      campus: v.union(v.string(), v.null()),
      journey: v.array(v.object({ from: v.union(v.number(), v.null()), to: v.union(v.number(), v.null()), label: v.string() })),
      years: v.array(v.object({ year: v.number(), weeklies: v.number(), others: v.number() })),
      events: v.array(
        v.object({ _id: v.id("events"), name: v.string(), at: v.number(), campuses: v.string(), weekly: v.boolean() })
      ),
    })
  ),
  handler: async (ctx, { memberId }) => {
    const visible = await visibleMember(ctx, memberId);
    if (!visible) return null;
    const { member, isMe } = visible;
    const fields = await allMetadataFields(ctx);
    const profiles = (await profilesOfMember(ctx, member._id))
      .filter((profile) => isAssigned(profile) && profile.year <= currentStaffYear())
      .sort((a, b) => a.year - b.year);
    const latest = profiles.at(-1);
    const events = await eventsOf(ctx, member._id);
    const yearOf = (at: number) => sydneyCalendarYear(new Date(at));
    const first = events.at(-1);
    const ownCampus = metadataValueLabel(
      fields.find((field) => field.key === CAMPUS_FIELD_KEY),
      member.metadata
    );
    const staffCampus = latest && assignmentsOf(latest).find((assignment) => assignment.university)?.university;
    const campus = (latest?.year === currentStaffYear() ? staffCampus : undefined) ?? ownCampus;
    return {
      memberId: member._id,
      isMe,
      name: latest ? staffDisplayName(latest, member.name) : member.name,
      campus: campus ? subgroupLabel(campus) : null,
      journey: journeyOf({
        joined: first ? yearOf(first.at) : null,
        roles: await rolesByYear(ctx, profiles),
        alumni: markedRoleIn(fields, member.metadata) === ALUMNI ? { year: member.alumniYear ?? null } : null,
      }),
      years: attendanceByYear(events.map((event) => ({ year: yearOf(event.at), weekly: event.weekly }))),
      events,
    };
  },
});

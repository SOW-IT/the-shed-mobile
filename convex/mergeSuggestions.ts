import { ConvexError, v } from "convex/values";
import { assignmentsOf } from "../shared/flow";
import { metadataValueLabel, resolveUniversity, ROLE_FIELD_KEY } from "../shared/attendanceMemberMeta";
import {
  campusCompatible,
  NAME_MATCHES,
  type NameMatch,
  nameMatch,
  nameWords,
} from "../shared/mergeSuggestions";
import { personDisplayName } from "../shared/rollcall";
import { canonicalEmailKey } from "../shared/rollcallImport";
import { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { logAttendanceAction } from "./attendanceAudit";
import { latestStaffProfile } from "./attendanceMembers";
import { isAssigned } from "./staffMembers";
import { currentStaffYear, optionalEmail, requireProfile, rolesOf } from "./model";

export type MergeCandidate = {
  memberId: Id<"attendanceMembers">;
  name: string;
  email?: string;
  campus?: string;
  role?: string;
  match: NameMatch;
  signIns: number;
  lastSignIn: number | null;
};

export type MergeSuggestion = {
  staffEmail: string;
  staffName: string;
  roles: string[];
  universities: string[];
  candidates: MergeCandidate[];
};

export const list = query({
  args: {},
  handler: async (ctx): Promise<MergeSuggestion[] | null> => {
    if ((await optionalEmail(ctx)) === null) return null;
    await requireProfile(ctx);
    const year = currentStaffYear();
    const years = new Set([year, year + 1]);

    const fields = await ctx.db.query("attendanceMetadata").collect();
    const roleField = fields.find((f) => f.key === ROLE_FIELD_KEY);
    // Only this year's and next year's staff get suggestions, so only their profiles
    // are read. Whether a member is already linked to a profile from any year is
    // looked up for the few members whose name matches, not by reading every profile.
    const yearProfiles = (
      await Promise.all(
        [...years].map((y) =>
          ctx.db
            .query("staffProfiles")
            .withIndex("by_year", (q) => q.eq("year", y))
            .collect()
        )
      )
    ).flat();
    const members = (await ctx.db.query("attendanceMembers").collect()).map((m) => ({
      row: m,
      words: nameWords(m.name),
    }));
    const linkedMembers = new Map<Id<"attendanceMembers">, Promise<boolean>>(
      yearProfiles.flatMap((p) => (p.memberId ? [[p.memberId, Promise.resolve(true)] as const] : []))
    );
    const isLinked = (memberId: Id<"attendanceMembers">) => {
      let linked = linkedMembers.get(memberId);
      if (!linked) {
        linked = ctx.db
          .query("staffProfiles")
          .withIndex("by_memberId_and_year", (q) => q.eq("memberId", memberId))
          .first()
          .then((profile) => profile !== null);
        linkedMembers.set(memberId, linked);
      }
      return linked;
    };
    const dismissed = new Set(
      (await ctx.db.query("mergeSuggestionDismissals").collect()).map(
        (d) => `${d.staffEmail}|${d.memberId}`
      )
    );

    const histories = new Map<
      Id<"attendanceMembers">,
      { signIns: number; lastSignIn: number | null }
    >();
    const historyOf = async (memberId: Id<"attendanceMembers">) => {
      let history = histories.get(memberId);
      if (!history) {
        const records = await ctx.db
          .query("attendance")
          .withIndex("by_member", (q) => q.eq("memberId", memberId))
          .collect();
        history = {
          signIns: records.length,
          lastSignIn: records.length
            ? Math.max(...records.map((r) => r.signInTime))
            : null,
        };
        histories.set(memberId, history);
      }
      return history;
    };

    const suggestions: MergeSuggestion[] = [];
    const suggested = new Set<string>();
    const staffProfiles = yearProfiles
      .filter((p) => isAssigned(p))
      .sort((a, b) => a.year - b.year);
    for (const profile of staffProfiles) {
      const staffKey = canonicalEmailKey(profile.email)!;
      if (suggested.has(staffKey)) continue;
      suggested.add(staffKey);
      const staffWords = nameWords(profile.name ?? "");
      const universities = [
        ...new Set(assignmentsOf(profile).flatMap((a) => (a.university ? [a.university] : []))),
      ];
      const candidates: MergeCandidate[] = [];
      for (const { row, words } of members) {
        const match = nameMatch(staffWords, words);
        if (!match || dismissed.has(`${staffKey}|${row._id}`)) continue;
        const campus = resolveUniversity(fields, row.metadata);
        if (!campusCompatible(universities, campus)) continue;
        if (await isLinked(row._id)) continue;
        candidates.push({
          memberId: row._id,
          name: row.name,
          email: row.email,
          campus,
          role: metadataValueLabel(roleField, row.metadata),
          match,
          ...(await historyOf(row._id)),
        });
      }
      if (candidates.length === 0) continue;
      candidates.sort(
        (a, b) =>
          NAME_MATCHES.indexOf(a.match) - NAME_MATCHES.indexOf(b.match) ||
          b.signIns - a.signIns
      );
      suggestions.push({
        staffEmail: profile.email.toLowerCase(),
        staffName: personDisplayName(profile.name, profile.email),
        roles: rolesOf(profile),
        universities,
        candidates,
      });
    }
    return suggestions.sort((a, b) => a.staffName.localeCompare(b.staffName));
  },
});

export const dismiss = mutation({
  args: { staffEmail: v.string(), memberId: v.id("attendanceMembers") },
  handler: async (ctx, { staffEmail, memberId }) => {
    const { email: actorEmail } = await requireProfile(ctx);
    const profile = await latestStaffProfile(ctx, staffEmail);
    if (!profile) throw new ConvexError("We couldn't find a staff profile for that person.");
    const staffKey = canonicalEmailKey(profile.email)!;
    const member = await ctx.db.get("attendanceMembers", memberId);
    if (!member) throw new ConvexError("That member no longer exists.");
    const existing = await ctx.db
      .query("mergeSuggestionDismissals")
      .withIndex("by_staff_and_member", (q) =>
        q.eq("staffEmail", staffKey).eq("memberId", memberId)
      )
      .unique();
    if (existing) return null;
    await ctx.db.insert("mergeSuggestionDismissals", {
      staffEmail: staffKey,
      memberId,
      dismissedBy: actorEmail,
      dismissedAt: Date.now(),
    });
    await logAttendanceAction(ctx, {
      actorEmail,
      entityType: "member",
      action: "member.notSame",
      summary: `Marked "${member.name}" as not the same person as staff "${personDisplayName(profile.name, profile.email)}"`,
      memberId,
      subjectEmail: profile.email.toLowerCase(),
    });
    return null;
  },
});

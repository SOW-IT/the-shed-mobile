import { v } from "convex/values";
import { assignmentsOf, roleNeedsUniversity, staffYearForDate, staffYearStartMs } from "../shared/flow";
import {
  campusIn,
  computePpn,
  computeTwig,
  isSowMode,
  leaderCampuses,
  roleIn,
  SOW_TABS,
  sowModeOf,
  staffYearLabel,
  type SowEvent,
} from "../shared/sowInsights";
import { buildPpnBlocks, buildTwigBlocks } from "../shared/sowInsightsView";
import { twigAttendance, type LeaderOnRoster } from "../shared/twigAbsence";
import { Doc, Id } from "./_generated/dataModel";
import { query, QueryCtx } from "./_generated/server";
import { currentStaffYear, optionalProfile } from "./model";
import { absenceRequestsFor } from "./twigAbsences";
import { readSettings, resolvePeople } from "./weeklyInsights";
import { weeklyBlockValidator } from "./weeklyInsightsData";

const MAX_EVENTS = 5000;
const MAX_TAGS = 500;
const MAX_SIGN_INS_PER_EVENT = 2000;
const MAX_PROFILES = 3000;

async function leaderRoster(ctx: QueryCtx, year: number): Promise<LeaderOnRoster[]> {
  const profiles = await ctx.db
    .query("staffProfiles")
    .withIndex("by_year", (q) => q.eq("year", year))
    .take(MAX_PROFILES);
  return profiles.flatMap((p) =>
    p.memberId && assignmentsOf(p).some((a) => roleNeedsUniversity(a.role))
      ? [{ key: `member:${p.memberId}`, email: p.email }]
      : []
  );
}

async function toSowEvent(ctx: QueryCtx, event: Doc<"events">): Promise<SowEvent> {
  const rows = await ctx.db
    .query("attendance")
    .withIndex("by_event", (q) => q.eq("eventId", event._id))
    .take(MAX_SIGN_INS_PER_EVENT);
  const people = new Set(rows.map((r) => `member:${r.memberId}`));
  return { id: event._id, name: event.name, at: event.dateStart, people: [...people] };
}

export const tabs = query({
  args: {},
  returns: v.union(
    v.null(),
    v.array(
      v.object({
        key: v.string(),
        label: v.string(),
        picker: v.union(v.literal("range"), v.literal("years")),
        pickerTitle: v.optional(v.string()),
        campusPicker: v.optional(v.boolean()),
      })
    )
  ),
  handler: async (ctx) => ((await optionalProfile(ctx)) ? SOW_TABS : null),
});

export const view = query({
  args: {
    mode: v.string(),
    staffYear: v.optional(v.number()),
    campus: v.optional(v.string()),
  },
  returns: v.union(
    v.null(),
    v.object({
      years: v.array(v.object({ key: v.string(), label: v.string() })),
      year: v.number(),
      campuses: v.optional(v.array(v.string())),
      campus: v.optional(v.union(v.string(), v.null())),
      blocks: v.array(weeklyBlockValidator),
    })
  ),
  handler: async (ctx, { mode, staffYear, campus: askedCampus }) => {
    if (!(await optionalProfile(ctx))) return null;
    if (!isSowMode(mode)) {
      return {
        years: [],
        year: currentStaffYear(),
        blocks: [
          {
            type: "empty" as const,
            icon: "sparkles-outline",
            title: "Not available",
            message: "This view isn't available any more. Pick another one above.",
          },
        ],
      };
    }
    const now = Date.now();
    const tags = new Map((await ctx.db.query("attendanceTags").take(MAX_TAGS)).map((t) => [t._id, t]));
    const events = (
      await ctx.db
        .query("events")
        .withIndex("by_dateStart", (q) => q.lte("dateStart", now))
        .order("desc")
        .take(MAX_EVENTS)
    ).filter((e) => sowModeOf((e.tagIds ?? []).flatMap((id) => tags.get(id) ?? [])) === mode);

    const current = currentStaffYear();
    const years = [
      ...new Set([current, ...events.map((e) => staffYearForDate(new Date(e.dateStart)))]),
    ].sort((a, b) => b - a);
    const year = staffYear !== undefined && years.includes(staffYear) ? staffYear : current;
    const earlierYear = years.find((y) => y < year);
    const inYear = (y: number) =>
      events.filter((e) => e.dateStart >= staffYearStartMs(y) && e.dateStart < staffYearStartMs(y + 1));
    const load = (list: Doc<"events">[]) => Promise.all(list.map((e) => toSowEvent(ctx, e)));

    const [thisYear, lastYear] = await Promise.all([load(inYear(year)), load(inYear(year - 1))]);
    const leaders = mode === "twig" ? await leaderRoster(ctx, year) : [];
    const roster = [...new Set(leaders.map((l) => l.key))];
    const keys = [...new Set([...[...thisYear, ...lastYear].flatMap((e) => e.people), ...roster])];
    const people = new Map(
      (await resolvePeople(ctx, keys, [year - 1, year])).map((person) => [person.key, person])
    );
    const yearOptions = years.map((y) => ({ key: String(y), label: staffYearLabel(y) }));

    if (mode === "twig") {
      const { settings } = await readSettings(ctx);
      const rules = { regularShare: settings.regularShare, followUpMisses: settings.followUpMisses };
      const campuses = leaderCampuses(roster, people, year);
      const campus = askedCampus !== undefined && campuses.includes(askedCampus) ? askedCampus : null;
      const result = computeTwig({ year, events: thisYear, lastEvents: lastYear, people, now, rules, roster, campus });
      const docs = new Map(inYear(year).map((e) => [e._id as string, e]));
      const held = thisYear.filter((e) => e.people.length > 0).sort((a, b) => a.at - b.at);
      const requests = await absenceRequestsFor(
        ctx,
        held.map((e) => ({ id: e.id as Id<"events">, at: e.at }))
      );
      const onRoster = leaders.filter(
        (l) =>
          roleIn(people.get(l.key), year) === "leader" &&
          (campus === null || campusIn(people.get(l.key), year) === campus)
      );
      const absences = held.map((e) =>
        twigAttendance({
          event: { ...e, end: docs.get(e.id)?.dateEnd ?? e.at },
          roster: onRoster,
          requests: requests.get(e.id) ?? [],
          now,
        })
      );
      return {
        years: yearOptions,
        year,
        campuses,
        campus,
        blocks: buildTwigBlocks({
          result,
          people,
          missesForFollowUp: rules.followUpMisses,
          earlierYear,
          absences,
          roster: onRoster.map((l) => l.key),
          campus,
        }),
      };
    }
    const earlier = await load(events.filter((e) => e.dateStart < staffYearStartMs(year - 1)));
    const result = computePpn({
      year,
      events: thisYear,
      lastEvents: lastYear,
      earlier: [...earlier, ...lastYear],
      people,
      now,
    });
    return { years: yearOptions, year, blocks: buildPpnBlocks({ result, earlierYear }) };
  },
});

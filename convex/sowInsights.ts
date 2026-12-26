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
  staffYearLabel,
  type SowEvent,
} from "../shared/sowInsights";
import { buildPpnBlocks, buildTwigBlocks } from "../shared/sowInsightsView";
import { sydneyDayKey } from "../shared/calendar";
import { twigAttendance, type LeaderOnRoster } from "../shared/twigAbsence";
import { Doc, Id } from "./_generated/dataModel";
import { query, QueryCtx } from "./_generated/server";
import { currentStaffYear, optionalProfile } from "./model";
import { type SowEventAt, sowEventsUntil } from "./sowEvents";
import { absenceRequestsFor, approvedLeaveBetween } from "./twigAbsences";
import { profilesIn, readSettings, resolvePeople } from "./weeklyInsights";
import { weeklyBlockValidator } from "./weeklyInsightsData";

const MAX_SIGN_INS_PER_EVENT = 2000;

const leaderRoster = (profiles: Doc<"staffProfiles">[]): LeaderOnRoster[] =>
  profiles.flatMap((p) =>
    p.memberId && assignmentsOf(p).some((a) => roleNeedsUniversity(a.role))
      ? [{ key: `member:${p.memberId}`, email: p.email }]
      : []
  );

async function toSowEvent(ctx: QueryCtx, { eventId }: SowEventAt): Promise<(SowEvent & { end: number }) | null> {
  const event = await ctx.db.get("events", eventId);
  if (!event) return null;
  const rows = await ctx.db
    .query("attendance")
    .withIndex("by_event", (q) => q.eq("eventId", eventId))
    .take(MAX_SIGN_INS_PER_EVENT);
  const people = new Set(rows.map((r) => `member:${r.memberId}`));
  return { id: event._id, name: event.name, at: event.dateStart, end: event.dateEnd, people: [...people] };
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
    const events = await sowEventsUntil(ctx, mode, now);

    const current = currentStaffYear();
    const years = [
      ...new Set([current, ...events.map((e) => staffYearForDate(new Date(e.dateStart)))]),
    ].sort((a, b) => b - a);
    const year = staffYear !== undefined && years.includes(staffYear) ? staffYear : current;
    const earlierYear = years.find((y) => y < year);
    const inYear = (y: number) =>
      events.filter((e) => e.dateStart >= staffYearStartMs(y) && e.dateStart < staffYearStartMs(y + 1));
    const load = async (list: SowEventAt[]) => (await Promise.all(list.map((e) => toSowEvent(ctx, e)))).filter((e) => e !== null);

    const [thisYear, lastYear] = await Promise.all([load(inYear(year)), load(inYear(year - 1))]);
    const profiles = await profilesIn(ctx, year);
    const leaders = mode === "twig" ? leaderRoster(profiles) : [];
    const roster = [...new Set(leaders.map((l) => l.key))];
    const keys = [...new Set([...[...thisYear, ...lastYear].flatMap((e) => e.people), ...roster])];
    const people = new Map(
      (await resolvePeople(ctx, keys, [year - 1, year], new Map([[year, profiles]]))).map((person) => [person.key, person])
    );
    const yearOptions = years.map((y) => ({ key: String(y), label: staffYearLabel(y) }));

    if (mode === "twig") {
      const { settings } = await readSettings(ctx);
      const rules = { regularShare: settings.regularShare, followUpMisses: settings.followUpMisses };
      const campuses = leaderCampuses(roster, people, year);
      const campus = askedCampus !== undefined && campuses.includes(askedCampus) ? askedCampus : null;
      const result = computeTwig({ year, events: thisYear, lastEvents: lastYear, people, now, rules, roster, campus });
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
      const heldDays = new Set(held.map((e) => sydneyDayKey(e.at)));
      const keyByEmail = new Map(onRoster.map((l) => [l.email, l.key]));
      const upcomingLeave = result.running
        ? (await approvedLeaveBetween(ctx, sydneyDayKey(now), sydneyDayKey(staffYearStartMs(year + 1)))).flatMap(
            ({ email, day }) => {
              const key = keyByEmail.get(email);
              return key && !heldDays.has(day) ? [{ key, day }] : [];
            }
          )
        : [];
      const absences = held.map((e) =>
        twigAttendance({
          event: e,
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
          upcomingLeave,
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

import { ConvexError, v } from "convex/values";
import { departmentsOf, divisionsOf } from "../shared/flow";
import { parseDayKey, sydneyDayKey } from "../shared/calendar";
import { sydneyToday } from "../shared/forms";
import { sowModeOf } from "../shared/sowInsights";
import {
  ABSENCE_FUTURE_DAYS,
  ABSENCE_PAST_DAYS,
  absenceDayLabel,
  absenceProblem,
  addDays,
  HR_DIVISION,
  isFlaggedTwigDay,
  MAX_DECISION_NOTE,
  nextMondays,
  type AbsenceRequestLite,
} from "../shared/twigAbsence";
import { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  type Ctx,
  currentStaffYear,
  getDivision,
  getProfile,
  leadsACampus,
  memoAsync,
  nameOf,
  optionalProfile,
  requireProfile,
} from "./model";
import { notify } from "./requests";

const MAX_TAGS = 500;
const MAX_MINE = 200;
const MAX_REVIEW = 500;
const MAX_DEPARTMENTS = 200;
const MAX_PROFILES = 3000;
const MAX_PER_DAY = 500;
// A leader's requests for one day: the newest and the ones it replaced.
const MAX_SAME_DAY = 20;

const HOUR = 60 * 60 * 1000;
export const ABSENCES_URL = "/attendance/twig-absence";

const statusValidator = v.union(v.literal("PENDING"), v.literal("APPROVED"), v.literal("DECLINED"));

// "2027-02-01" falls in staff year 2027; "2026-10-12" too (1 Oct to 30 Sep).
export const staffYearOfDay = (day: string): number => {
  const [y, m] = day.split("-").map(Number);
  return m >= 10 ? y + 1 : y;
};

// A loose window around a Sydney day, wide enough for either UTC offset.
const dayWindow = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d);
  return { from: utc - 12 * HOUR, to: utc + 36 * HOUR };
};

async function twigTagIds(ctx: Ctx) {
  return new Map((await ctx.db.query("attendanceTags").take(MAX_TAGS)).map((t) => [t._id, t]));
}

const isTwig = (event: Doc<"events">, tags: Map<Id<"attendanceTags">, Doc<"attendanceTags">>) =>
  sowModeOf((event.tagIds ?? []).flatMap((id) => tags.get(id) ?? [])) === "twig";

type Tags = Awaited<ReturnType<typeof twigTagIds>>;

// Every TWIG in a time range. The whole range is read (no cap before the tag
// filter, which would drop later TWIGs behind other events): the form's range
// is the widest, 60 days back to a year ahead.
async function twigEventsBetween(ctx: Ctx, from: number, to: number, tags?: Tags): Promise<Doc<"events">[]> {
  const known = tags ?? (await twigTagIds(ctx));
  const twigs: Doc<"events">[] = [];
  for await (const event of ctx.db
    .query("events")
    .withIndex("by_dateStart", (q) => q.gte("dateStart", from).lt("dateStart", to))) {
    if (isTwig(event, known)) twigs.push(event);
  }
  return twigs;
}

// For a list: tags once, each day's TWIGs and each name once, however many
// rows share them.
function rowContext(ctx: Ctx, tags: Tags) {
  return {
    twigsOnDay: memoAsync(async (day: string) => {
      const { from, to } = dayWindow(day);
      return (await twigEventsBetween(ctx, from, to, tags)).filter((e) => sydneyDayKey(e.dateStart) === day);
    }),
    event: memoAsync((id: Id<"events">) => ctx.db.get("events", id)),
    name: memoAsync(async (email: string, year: number) => (await nameOf(ctx, email, year)) ?? email),
  };
}

// Every member of the HR division: anyone with an assignment in it (its Head
// of Division) or in one of its departments, or named as its head. The same
// shape as the grievance team's department check, by division.
export async function isHrProfile(ctx: Ctx, profile: Doc<"staffProfiles">): Promise<boolean> {
  if (divisionsOf(profile).includes(HR_DIVISION)) return true;
  if ((await getDivision(ctx, profile.year, HR_DIVISION))?.headEmail === profile.email) return true;
  const mine = new Set(departmentsOf(profile));
  if (mine.size === 0) return false;
  const departments = await ctx.db
    .query("departments")
    .withIndex("by_year_and_name", (q) => q.eq("year", profile.year))
    .take(MAX_DEPARTMENTS);
  return departments.some((d) => d.division === HR_DIVISION && mine.has(d.name));
}

async function hrEmails(ctx: Ctx, year: number): Promise<string[]> {
  const division = await getDivision(ctx, year, HR_DIVISION);
  const departments = new Set(
    (
      await ctx.db
        .query("departments")
        .withIndex("by_year_and_name", (q) => q.eq("year", year))
        .take(MAX_DEPARTMENTS)
    )
      .filter((d) => d.division === HR_DIVISION)
      .map((d) => d.name)
  );
  const emails = new Set<string>(division?.headEmail ? [division.headEmail] : []);
  const profiles = await ctx.db
    .query("staffProfiles")
    .withIndex("by_year", (q) => q.eq("year", year))
    .take(MAX_PROFILES);
  for (const p of profiles) {
    if (divisionsOf(p).includes(HR_DIVISION) || departmentsOf(p).some((d) => departments.has(d))) {
      emails.add(p.email);
    }
  }
  return [...emails].sort();
}

// The staff years HR can pick in its list; requests to decide come from all of them.
const reviewYears = (year: number) => [year + 1, year, year - 1];

// A leader's requests for a day, newest first.
const sameDayRequests = (ctx: Ctx, email: string, day: string) =>
  ctx.db
    .query("twigAbsences")
    .withIndex("by_requesterEmail_and_day", (q) => q.eq("requesterEmail", email).eq("day", day))
    .order("desc")
    .take(MAX_SAME_DAY);

// The newest request a leader made for a day: the one Insights goes by.
const newestFor = (ctx: Ctx, email: string, day: string) =>
  ctx.db
    .query("twigAbsences")
    .withIndex("by_requesterEmail_and_day", (q) => q.eq("requesterEmail", email).eq("day", day))
    .order("desc")
    .first();

async function requireHr(ctx: Ctx) {
  const caller = await requireProfile(ctx);
  if (!(await isHrProfile(ctx, caller.profile))) {
    throw new ConvexError(`Only the ${HR_DIVISION} division can do this.`);
  }
  return caller;
}

// The leader's profile for the TWIG's staff year, or this year's when that
// year has no profiles yet.
async function leaderProfileFor(ctx: Ctx, email: string, day: string, fallback: Doc<"staffProfiles">) {
  return (await getProfile(ctx, email, staffYearOfDay(day))) ?? fallback;
}

export const viewer = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({ canRequest: v.boolean(), isHr: v.boolean(), waiting: v.number(), hasRequests: v.boolean() })
  ),
  handler: async (ctx) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const isHr = await isHrProfile(ctx, caller.profile);
    let waiting = 0;
    if (isHr) {
      for (const year of reviewYears(caller.year)) {
        waiting += (
          await ctx.db
            .query("twigAbsences")
            .withIndex("by_staffYear_and_status", (q) => q.eq("staffYear", year).eq("status", "PENDING"))
            .take(MAX_REVIEW)
        ).length;
      }
    }
    // Requests of their own, so someone who no longer leads a campus can
    // still open them (the app shows its absences button for them).
    const own = await ctx.db
      .query("twigAbsences")
      .withIndex("by_requesterEmail_and_day", (q) => q.eq("requesterEmail", caller.email))
      .first();
    return { canRequest: leadsACampus(caller.profile), isHr, waiting, hasRequests: own !== null };
  },
});

const twigOption = v.object({ eventId: v.id("events"), name: v.string(), day: v.string(), at: v.number() });

// What the form offers: TWIG events from the last few weeks (sick on the day)
// and coming up, and the next Mondays with no TWIG event yet.
export const options = query({
  // The client's Sydney day, so the choices move on at midnight without a
  // clock read in the query. Older apps send none: the server's day.
  args: { today: v.optional(v.string()) },
  returns: v.union(
    v.null(),
    v.object({
      today: v.string(),
      earliest: v.string(),
      latest: v.string(),
      upcoming: v.array(twigOption),
      recent: v.array(twigOption),
      mondays: v.array(v.string()),
    })
  ),
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const today = (args.today && parseDayKey(args.today)) || sydneyToday(new Date());
    const earliest = addDays(today, -ABSENCE_PAST_DAYS);
    const latest = addDays(today, ABSENCE_FUTURE_DAYS);
    const events = await twigEventsBetween(ctx, dayWindow(earliest).from, dayWindow(latest).to);
    const rows = events
      .map((e) => ({ eventId: e._id, name: e.name, day: sydneyDayKey(e.dateStart), at: e.dateStart }))
      .filter((e) => e.day >= earliest && e.day <= latest)
      .sort((a, b) => a.at - b.at);
    const withEvent = new Set(rows.map((r) => r.day));
    return {
      today,
      earliest,
      latest,
      upcoming: rows.filter((r) => r.day >= today),
      recent: rows.filter((r) => r.day < today).reverse(),
      mondays: nextMondays(today).filter((day) => !withEvent.has(day)),
    };
  },
});

// The request a repeat replaced, so whoever reads the new one sees what
// was asked and decided before.
const earlierRequest = v.object({
  reason: v.string(),
  status: statusValidator,
  note: v.union(v.string(), v.null()),
  decidedByName: v.union(v.string(), v.null()),
});

const absenceRow = v.object({
  _id: v.id("twigAbsences"),
  _creationTime: v.number(),
  day: v.string(),
  dayLabel: v.string(),
  twigName: v.union(v.string(), v.null()),
  reason: v.string(),
  status: statusValidator,
  note: v.union(v.string(), v.null()),
  decidedByName: v.union(v.string(), v.null()),
  decidedAt: v.union(v.number(), v.null()),
  requesterName: v.string(),
  requesterEmail: v.string(),
  flagged: v.boolean(),
  // The leader has asked again for this day since: this one no longer counts.
  replaced: v.boolean(),
  earlier: v.union(v.null(), earlierRequest),
});

// sameDay: the leader's requests for the row's day, newest first.
async function toRow(rc: ReturnType<typeof rowContext>, r: Doc<"twigAbsences">, sameDay: Doc<"twigAbsences">[]) {
  const at = sameDay.findIndex((o) => o._id === r._id);
  const before = at === -1 ? undefined : sameDay[at + 1];
  const event = r.eventId ? await rc.event(r.eventId) : null;
  const twig = event ?? (await rc.twigsOnDay(r.day))[0] ?? null;
  return {
    _id: r._id,
    _creationTime: r._creationTime,
    day: r.day,
    dayLabel: absenceDayLabel(r.day),
    twigName: twig?.name ?? null,
    reason: r.reason,
    status: r.status,
    note: r.note ?? null,
    decidedByName: r.decidedBy ? await rc.name(r.decidedBy, r.staffYear) : null,
    decidedAt: r.decidedAt ?? null,
    requesterName: await rc.name(r.requesterEmail, r.staffYear),
    requesterEmail: r.requesterEmail,
    flagged: isFlaggedTwigDay(r.day),
    replaced: at > 0,
    earlier: before
      ? {
          reason: before.reason,
          status: before.status,
          note: before.note ?? null,
          decidedByName: before.decidedBy ? await rc.name(before.decidedBy, before.staffYear) : null,
        }
      : null,
  };
}

// The caller's own requests, newest TWIG first. Only they and HR see the reason.
export const mine = query({
  args: {},
  returns: v.union(v.null(), v.array(absenceRow)),
  handler: async (ctx) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const rows = await ctx.db
      .query("twigAbsences")
      .withIndex("by_requesterEmail_and_day", (q) => q.eq("requesterEmail", caller.email))
      .order("desc")
      .take(MAX_MINE);
    // Newest first within a day: the index orders by day, then creation.
    const byDay = new Map<string, Doc<"twigAbsences">[]>();
    for (const r of rows) byDay.set(r.day, [...(byDay.get(r.day) ?? []), r]);
    const rc = rowContext(ctx, await twigTagIds(ctx));
    return await Promise.all(rows.map((r) => toRow(rc, r, byDay.get(r.day) ?? [r])));
  },
});

// HR's list: every request still to decide, whatever its staff year (soonest
// TWIG first), then the decided ones of the chosen staff year, latest first.
export const toReview = query({
  args: { staffYear: v.optional(v.number()) },
  returns: v.union(
    v.null(),
    v.object({ year: v.number(), years: v.array(v.number()), rows: v.array(absenceRow) })
  ),
  handler: async (ctx, { staffYear }) => {
    const caller = await optionalProfile(ctx);
    if (!caller || !(await isHrProfile(ctx, caller.profile))) return null;
    const years = reviewYears(caller.year);
    const year = staffYear !== undefined && years.includes(staffYear) ? staffYear : caller.year;
    const byStatus = (y: number, status: Doc<"twigAbsences">["status"]) =>
      ctx.db
        .query("twigAbsences")
        .withIndex("by_staffYear_and_status", (q) => q.eq("staffYear", y).eq("status", status))
        .take(MAX_REVIEW);
    const [approved, declined, ...pendingByYear] = await Promise.all([
      byStatus(year, "APPROVED"),
      byStatus(year, "DECLINED"),
      ...years.map((y) => byStatus(y, "PENDING")),
    ]);
    const pending = pendingByYear.flat();
    const decided = [...approved, ...declined].sort((a, b) => b.day.localeCompare(a.day));
    const rows = [...pending.sort((a, b) => a.day.localeCompare(b.day)), ...decided];
    const rc = rowContext(ctx, await twigTagIds(ctx));
    const sameDay = memoAsync((email: string, day: string) => sameDayRequests(ctx, email, day));
    return {
      year,
      years,
      rows: await Promise.all(rows.map(async (r) => toRow(rc, r, await sameDay(r.requesterEmail, r.day)))),
    };
  },
});

export const submit = mutation({
  args: { day: v.string(), eventId: v.optional(v.id("events")), reason: v.string() },
  returns: v.id("twigAbsences"),
  handler: async (ctx, args) => {
    const caller = await requireProfile(ctx);
    const now = Date.now();
    let day = args.day;
    if (args.eventId) {
      const event = await ctx.db.get("events", args.eventId);
      if (!event || !isTwig(event, await twigTagIds(ctx))) {
        throw new ConvexError("That TWIG isn't on the calendar any more. Pick it again.");
      }
      day = sydneyDayKey(event.dateStart);
    }
    const problem = absenceProblem({ day, reason: args.reason }, sydneyToday(new Date(now)));
    if (problem) throw new ConvexError(problem);
    const profile = await leaderProfileFor(ctx, caller.email, day, caller.profile);
    if (!leadsACampus(profile)) {
      throw new ConvexError("Only campus leaders ask for TWIG absences.");
    }
    if (!profile.memberId) {
      // Insights counts leaders by their member: a request from a profile
      // without one would show nowhere.
      throw new ConvexError("Your staff profile isn't linked to an attendance member yet. Ask an admin to link it, then ask again.");
    }
    // After a decline the leader can ask again with a new reason: the new
    // request is the one HR decides and Insights goes by, and the declined
    // one stays as history. An approval stands: asking again would drop it
    // from Insights.
    const newest = await newestFor(ctx, caller.email, day);
    if (newest?.status === "PENDING") {
      throw new ConvexError(`You've already asked to miss the TWIG on ${absenceDayLabel(day)}. HR hasn't decided it yet.`);
    }
    if (newest?.status === "APPROVED") {
      throw new ConvexError(`HR has already approved your absence from the TWIG on ${absenceDayLabel(day)}.`);
    }
    const staffYear = staffYearOfDay(day);
    const id = await ctx.db.insert("twigAbsences", {
      requesterEmail: caller.email,
      staffYear,
      day,
      ...(args.eventId ? { eventId: args.eventId } : {}),
      reason: args.reason.trim(),
      status: "PENDING",
    });
    const name = (await nameOf(ctx, caller.email, caller.year)) ?? caller.email;
    for (const to of await hrEmails(ctx, currentStaffYear())) {
      await notify(ctx, {
        to,
        actor: caller.email,
        subject: `TWIG absence request from ${name}${newest ? " (asked again)" : ""}`,
        pushTitle: "TWIG absence request",
        body: newest
          ? `${name} asked again to miss the TWIG on ${absenceDayLabel(day)}, after HR declined it, with a new reason. Approve or decline it in The SHED.`
          : `${name} can't come to the TWIG on ${absenceDayLabel(day)}. Approve or decline it in The SHED.`,
        url: `${ABSENCES_URL}?tab=review`,
        email: false,
      });
    }
    return id;
  },
});

// A leader takes back a request HR hasn't decided.
export const withdraw = mutation({
  args: { id: v.id("twigAbsences") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const caller = await requireProfile(ctx);
    const row = await ctx.db.get("twigAbsences", id);
    if (!row || row.requesterEmail !== caller.email) throw new ConvexError("That absence request isn't yours.");
    if (row.status !== "PENDING") throw new ConvexError("HR has already decided this one.");
    await ctx.db.delete("twigAbsences", id);
    return null;
  },
});

// HR approves or declines, once: the decision is final. A leader who was
// declined can ask again (submit), and HR decides the new request.
export const decide = mutation({
  args: { id: v.id("twigAbsences"), approve: v.boolean(), note: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { id, approve, note }) => {
    const caller = await requireHr(ctx);
    const row = await ctx.db.get("twigAbsences", id);
    if (!row) throw new ConvexError("They withdrew that absence request, so there's nothing to decide.");
    // Insights goes by the newest request for a day, so an older one it
    // replaced can't be decided: the decision would show nowhere.
    if ((await newestFor(ctx, row.requesterEmail, row.day))?._id !== row._id) {
      throw new ConvexError("They asked again for this day. Decide the newer request instead.");
    }
    if (row.status !== "PENDING") {
      throw new ConvexError("HR has already decided this one. If it was declined, the leader can ask again.");
    }
    const trimmed = note?.trim() ?? "";
    if (trimmed.length > MAX_DECISION_NOTE) {
      throw new ConvexError(`Keep the note under ${MAX_DECISION_NOTE} characters.`);
    }
    const status = approve ? "APPROVED" : "DECLINED";
    await ctx.db.patch("twigAbsences", id, {
      status,
      decidedBy: caller.email,
      decidedAt: Date.now(),
      note: trimmed || undefined,
    });
    const when = absenceDayLabel(row.day);
    await notify(ctx, {
      to: row.requesterEmail,
      actor: caller.email,
      subject: approve ? `TWIG absence approved: ${when}` : `TWIG absence declined: ${when}`,
      body: approve
        ? `HR approved your request to miss the TWIG on ${when}.`
        : `HR declined your request to miss the TWIG on ${when}.${trimmed ? `\n\n${trimmed}` : ""}`,
      url: ABSENCES_URL,
    });
    return null;
  },
});

// Every request that bears on these TWIGs: pinned to the event, or made for
// its day before the event existed. For Insights; carries no reasons.
export async function absenceRequestsFor(
  ctx: Ctx,
  events: { id: Id<"events">; at: number }[]
): Promise<Map<string, AbsenceRequestLite[]>> {
  const out = new Map<string, AbsenceRequestLite[]>();
  for (const event of events) {
    const day = sydneyDayKey(event.at);
    const [pinned, onDay] = await Promise.all([
      ctx.db
        .query("twigAbsences")
        .withIndex("by_eventId", (q) => q.eq("eventId", event.id))
        .take(MAX_PER_DAY),
      ctx.db
        .query("twigAbsences")
        .withIndex("by_day", (q) => q.eq("day", day))
        .take(MAX_PER_DAY),
    ]);
    const rows = [...pinned, ...onDay.filter((r) => r.eventId === undefined)];
    out.set(
      event.id,
      rows.map((r) => ({ email: r.requesterEmail, status: r.status, at: r._creationTime }))
    );
  }
  return out;
}

export async function approvedLeaveBetween(
  ctx: Ctx,
  from: string,
  before: string
): Promise<{ email: string; day: string }[]> {
  const leave: { email: string; day: string }[] = [];
  for await (const row of ctx.db
    .query("twigAbsences")
    .withIndex("by_day", (q) => q.gte("day", from).lt("day", before))) {
    if (row.status === "APPROVED") leave.push({ email: row.requesterEmail, day: row.day });
  }
  return leave;
}

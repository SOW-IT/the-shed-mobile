// TWIG absence requests: a campus leader asks to miss a TWIG, HR decides.
// The rules here are shared by the server (convex/twigAbsences.ts, the TWIG
// Insights) and the app's form. Words: docs/sow-insights.md, "Absences".
import { parseDayKey, sydneyDayKey } from "./calendar";

export type TwigAbsenceStatus = "PENDING" | "APPROVED" | "DECLINED";

export const TWIG_ABSENCE_STATUS_LABELS: Record<TwigAbsenceStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  DECLINED: "Declined",
};

// The division whose members review requests. Admin can't rename it
// (APP_KEYED_DIVISIONS in convex/admin.ts).
export const HR_DIVISION = "Human Resources";

// TWIGs on or after this Sydney day flag an absence without approved leave.
// Earlier TWIGs only note it: there was no form to ask with.
const FLAG_FROM_DAY = "2027-01-01";

export const MAX_ABSENCE_REASON = 1000;
export const MAX_DECISION_NOTE = 500;
// How far back a leader can still ask (sick on the day, told HR later) and how
// far ahead they can plan.
export const ABSENCE_PAST_DAYS = 60;
export const ABSENCE_FUTURE_DAYS = 365;
// TWIG is usually on a Monday: the form offers this many coming Mondays.
const SUGGESTED_MONDAYS = 6;

const DAY_MS = 24 * 60 * 60 * 1000;

export const isFlaggedTwigDay = (day: string): boolean => day >= FLAG_FROM_DAY;

export const isFlaggedTwig = (at: number): boolean => isFlaggedTwigDay(sydneyDayKey(at));

const utcOf = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

const dayOfUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (day: string, days: number): string => dayOfUtc(utcOf(day) + days * DAY_MS);

export const isMonday = (day: string): boolean => new Date(utcOf(day)).getUTCDay() === 1;

// The next `count` Mondays from `today` (today included when it is one).
export function nextMondays(today: string, count = SUGGESTED_MONDAYS): string[] {
  const weekday = new Date(utcOf(today)).getUTCDay();
  const first = addDays(today, (8 - weekday) % 7);
  return Array.from({ length: count }, (_, i) => addDays(first, i * 7));
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "Mon 1 Feb 2027"
export const absenceDayLabel = (day: string): string => {
  const date = new Date(utcOf(day));
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
};

type AbsenceInput = { day: string; reason: string };

// What's wrong with a request before it is sent, or null.
export function absenceProblem(input: AbsenceInput, today: string): string | null {
  const day = parseDayKey(input.day);
  if (!day) return "Pick the TWIG or the day you can't come.";
  if (day < addDays(today, -ABSENCE_PAST_DAYS)) {
    return `That's more than ${ABSENCE_PAST_DAYS} days ago. Talk to HR about it instead.`;
  }
  if (day > addDays(today, ABSENCE_FUTURE_DAYS)) return "Pick a day within the next year.";
  const reason = input.reason.trim();
  if (!reason) return "Say why you can't come.";
  if (reason.length > MAX_ABSENCE_REASON) {
    return `Keep the reason under ${MAX_ABSENCE_REASON} characters.`;
  }
  return null;
}

// --- Who came, who was away: per held TWIG, for Insights -------------------

export type AbsenceRequestLite = {
  email: string;
  status: TwigAbsenceStatus;
  // When the request was made: the newest one for a TWIG decides.
  at: number;
};

export type LeaderOnRoster = { key: string; email: string };

export type AbsenceKind =
  | "leave" // approved leave
  | "pending" // asked, not decided, and the TWIG hasn't finished
  | "flagged" // 2027 on: absent with no approved leave
  | "noted"; // before 2027: absent, only noted

export type TwigAbsence = {
  key: string;
  kind: AbsenceKind;
  // Why, in a few words: "No leave request", "Leave declined", ...
  reason: string;
  // The newest request's status, null with none: Insights' per-TWIG list
  // sorts by it (approved, not approved, no request).
  request: TwigAbsenceStatus | null;
};

export type TwigAttendance = {
  id: string;
  name: string;
  at: number;
  flagged: boolean; // a 2027-on TWIG
  came: number;
  absences: TwigAbsence[];
};

const absenceReason = (request: AbsenceRequestLite | undefined, ended: boolean): string => {
  if (!request) return "No leave request";
  if (request.status === "DECLINED") return "Leave declined";
  if (request.status === "PENDING") return ended ? "Leave not decided before the TWIG" : "Leave pending";
  return "Approved leave";
};

// A held TWIG's campus leaders, sorted into came, on leave, pending and absent.
// A pending request stays "pending" until the TWIG has ended; declined leave
// counts as none.
export function twigAttendance(input: {
  event: { id: string; name: string; at: number; end: number; people: string[] };
  roster: LeaderOnRoster[];
  requests: AbsenceRequestLite[];
  now: number;
}): TwigAttendance {
  const { event, roster, now } = input;
  const flagged = isFlaggedTwig(event.at);
  const ended = event.end <= now;
  const latest = new Map<string, AbsenceRequestLite>();
  for (const r of input.requests) {
    const seen = latest.get(r.email);
    if (!seen || r.at > seen.at) latest.set(r.email, r);
  }
  const came = new Set(event.people);
  const absences: TwigAbsence[] = [];
  for (const leader of roster) {
    if (came.has(leader.key)) continue;
    const request = latest.get(leader.email);
    const reason = absenceReason(request, ended);
    const kind: AbsenceKind =
      request?.status === "APPROVED"
        ? "leave"
        : request?.status === "PENDING" && !ended
          ? "pending"
          : flagged && ended
            ? "flagged"
            : "noted";
    absences.push({
      key: leader.key,
      kind,
      reason: kind === "noted" && !request ? "Absent" : reason,
      request: request?.status ?? null,
    });
  }
  return {
    id: event.id,
    name: event.name,
    at: event.at,
    flagged,
    came: roster.filter((l) => came.has(l.key)).length,
    absences,
  };
}

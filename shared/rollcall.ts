import {
  addDaysToDateInputValue,
  pad2,
  parseDateInputValue,
  parseTimeInputValue,
} from "./datetime";
import { isValidDateString, msFromSydneyDateTimeAnswer, sydneyDateTimeAnswer } from "./forms";
import { dateFormat } from "./dateFormat";
import { acronym, SYDNEY_TIME_ZONE, sydneyYmd, UNIVERSITY_COLOURS, universityColour } from "./flow";
import { canonicalEmailKey } from "./rollcallImport";

export const SOW_SUBGROUP = "SOW";

export const canonicalSubgroup = (subgroup: string): string =>
  subgroup === "ALL" ? SOW_SUBGROUP : subgroup;

export const normalizeSubgroups = (subgroups: string[]): string[] => {
  const out: string[] = [];
  for (const subgroup of subgroups) {
    const canonical = canonicalSubgroup(subgroup);
    if (!out.includes(canonical)) out.push(canonical);
  }
  return out;
};

export const subgroupMatches = (a: string, b: string): boolean =>
  canonicalSubgroup(a) === canonicalSubgroup(b);

export const eventIncludesSubgroup = (
  eventSubgroups: string[],
  subgroup: string
): boolean => eventSubgroups.some((s) => subgroupMatches(s, subgroup));

export const isOrgWideSubgroup = (subgroup: string): boolean =>
  canonicalSubgroup(subgroup) === SOW_SUBGROUP;

export const subgroupLabel = (subgroup: string): string =>
  isOrgWideSubgroup(subgroup) ? "SOW" : acronym(subgroup);

export const subgroupColour = (subgroup: string): string =>
  isOrgWideSubgroup(subgroup)
    ? UNIVERSITY_COLOURS.SOW
    : (universityColour(subgroup) ?? "#64748b");

export const WEEKLIES_TAG_NAME = "Weeklies";

export const isWeekliesTagName = (name: string): boolean => name === WEEKLIES_TAG_NAME;

export type TagList = "weeklies" | "events";

export const tagListOf = (tag: { list?: TagList }): TagList => tag.list ?? "events";

export const TAG_LIST_LABEL: Record<TagList, string> = {
  weeklies: "Weeklies",
  events: "Other events",
};

export const tagFilterLabels = (tags: readonly { name: string; list?: TagList }[]): string[] => {
  const listsByName = new Map<string, Set<TagList>>();
  for (const tag of tags) {
    const key = tag.name.trim().toLowerCase();
    listsByName.set(key, (listsByName.get(key) ?? new Set()).add(tagListOf(tag)));
  }
  return tags.map((tag) =>
    listsByName.get(tag.name.trim().toLowerCase())!.size > 1
      ? `${tag.name} (${TAG_LIST_LABEL[tagListOf(tag)]})`
      : tag.name
  );
};

export const tagScope = (list: TagList, subgroups: string[] | undefined): string[] | undefined => {
  const scoped = normalizeSubgroups(subgroups ?? []).filter(
    (subgroup) => list !== "weeklies" || !isOrgWideSubgroup(subgroup)
  );
  return scoped.length ? scoped : undefined;
};

export const contrastingText = (hex: string): string => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? "#000000" : "#ffffff";
};

// Starts at the nearest half hour (1:37 → 1:30, 1:45 → 2:00) and runs two hours.
export const defaultEventWindow = (now: number = Date.now()): { dateStart: number; dateEnd: number } => {
  const start = new Date(now);
  const minutes = start.getMinutes() + (start.getSeconds() * 1000 + start.getMilliseconds()) / 60000;
  start.setMinutes(Math.round(minutes / 30) * 30, 0, 0);
  const dateStart = start.getTime();
  return { dateStart, dateEnd: dateStart + 2 * 60 * 60 * 1000 };
};

// An event is held in Sydney, so its date and times are Sydney's, whatever zone the phone is in: the Calendar and the
// emails say them that way too.
export const eventInputsFromMs = (ms: number): { date: string; time: string } => {
  const [date, time] = sydneyDateTimeAnswer(ms).split("T");
  return { date, time };
};

export const eventMsFromInputs = (date: string, time: string): number | null => {
  const at = parseTimeInputValue(time);
  if (!at || !isValidDateString(date)) return null;
  return msFromSydneyDateTimeAnswer(`${date}T${pad2(at.hours)}:${pad2(at.minutes)}`);
};

// An export's From and To are whole Sydney days; an empty one leaves that end open.
export const exportWindowFromInputs = (from: string, to: string): { dateStart?: number; dateEnd?: number } => {
  const dateStart = eventMsFromInputs(from, "00:00");
  const dayAfter = eventMsFromInputs(addDaysToDateInputValue(to, 1) ?? "", "00:00");
  return {
    ...(dateStart === null ? {} : { dateStart }),
    ...(dayAfter === null ? {} : { dateEnd: dayAfter - 1 }),
  };
};

// A new one-off event's form starts at the nearest half hour and runs two
// hours; one that starts after 10 pm ends the next day.
export const defaultEventInputs = (
  now: number = Date.now()
): { startDate: string; startTime: string; endDate: string; endTime: string } => {
  const { dateStart, dateEnd } = defaultEventWindow(now);
  const start = eventInputsFromMs(dateStart);
  const end = eventInputsFromMs(dateEnd);
  return { startDate: start.date, startTime: start.time, endDate: end.date, endTime: end.time };
};

export const eventWindowFromInputs = (fields: {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
}): { dateStart: number; dateEnd: number } | { error: string } => {
  const dateStart = eventMsFromInputs(fields.startDate, fields.startTime);
  const dateEnd = eventMsFromInputs(fields.endDate, fields.endTime);
  if (dateStart === null || dateEnd === null) {
    return { error: "Enter valid dates (YYYY-MM-DD) and times (HH:MM)." };
  }
  if (dateEnd <= dateStart) {
    return { error: "The event has to end after it starts." };
  }
  return { dateStart, dateEnd };
};

export const endDateAfterStartChange = (
  prevStart: string,
  nextStart: string,
  endDate: string
): string => {
  const prev = parseDateInputValue(prevStart);
  const next = parseDateInputValue(nextStart);
  const end = parseDateInputValue(endDate);
  if (!next) return endDate;
  if (!prev || !end || end < prev) {
    return end && end >= next ? endDate : nextStart;
  }
  const days = Math.round((end.getTime() - prev.getTime()) / (24 * 60 * 60 * 1000));
  return addDaysToDateInputValue(nextStart, days) ?? nextStart;
};

const CLOCK = { timeZone: SYDNEY_TIME_ZONE, hour: "numeric", minute: "2-digit" } as const;
const SHORT_DAY = { timeZone: SYDNEY_TIME_ZONE, weekday: "short", day: "numeric", month: "short" } as const;

export const formatEventRange = (startMs: number, endMs: number): string => {
  const start = new Date(startMs);
  const end = new Date(endMs);
  const date = (at: Date) => {
    const { year, month, day } = sydneyYmd(at);
    return `${pad2(day)}.${pad2(month)}.${String(year).slice(-2)}`;
  };
  const time = (at: Date) => dateFormat(CLOCK).format(at).toLowerCase();
  if (date(start) === date(end)) {
    return `${date(start)}, ${time(start)} - ${time(end)}`;
  }
  return `${date(start)}, ${time(start)} - ${date(end)}, ${time(end)}`;
};

export const isMultiDayEvent = (startMs: number, endMs: number): boolean =>
  eventInputsFromMs(startMs).date !== eventInputsFromMs(endMs).date;

export const formatSignInTime = (ms: number, withDay = false): string => {
  const time = dateFormat(CLOCK).format(ms);
  if (!withDay) return time;
  const day = dateFormat(SHORT_DAY).format(ms);
  return `${day}, ${time}`;
};

export const capitalizeMemberName = (value: string): string =>
  value.replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());

export const typedMemberName = (raw: string): string => capitalizeMemberName(raw.trim().replace(/\s+/g, " "));

export const displayNameFromEmail = (email: string): string | null => {
  const local = email.split("@")[0]?.trim();
  if (!local) return null;
  const words = local
    .split(/[._\-+]+/)
    .map((w) => w.trim())
    .filter(Boolean);
  if (words.length < 2 || !words.every((w) => /^[a-z]+$/i.test(w))) return null;
  return words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" ");
};

export const personDisplayName = (
  name: string | null | undefined,
  email: string | null | undefined
): string => {
  const trimmed = name?.trim();
  const lowerEmail = email?.trim().toLowerCase();
  if (trimmed && trimmed.toLowerCase() !== lowerEmail) return trimmed;
  if (lowerEmail) return displayNameFromEmail(lowerEmail) ?? lowerEmail;
  return trimmed ?? "";
};

export const personKey = (row: {
  email?: string | null;
  memberId?: string | null;
}): string => {
  const email = row.email ? canonicalEmailKey(row.email) : undefined;
  if (email) return `staff:${email}`;
  return row.memberId ? `member:${row.memberId}` : "";
};

export const eventHasEnded = (dateEnd: number, now = Date.now()): boolean => now > dateEnd;

export const SIGN_IN_UNDO_GRACE_MS = 10 * 60 * 1000;

export const reversibleOnlyByGrace = (
  event: { dateEnd: number },
  addedAt: number,
  now = Date.now()
): boolean =>
  eventHasEnded(event.dateEnd, now) &&
  addedAt <= event.dateEnd &&
  now - addedAt <= SIGN_IN_UNDO_GRACE_MS;

export const canReverseSignIn = (
  event: { dateEnd: number },
  addedAt: number,
  now = Date.now()
): boolean =>
  !eventHasEnded(event.dateEnd, now) ||
  addedAt > event.dateEnd ||
  now - addedAt <= SIGN_IN_UNDO_GRACE_MS;

export const memberMatchesEventCampus = (
  eventSubgroups: ReadonlySet<string>,
  member: { university?: string; campuses: string[] }
): boolean => {
  const labels = [member.university, ...member.campuses].filter(
    (label): label is string => Boolean(label)
  );
  return labels.some((label) => eventSubgroups.has(label));
};

type ProfileAssignment = {
  role: string;
  university?: string;
};

export const defaultAttendanceSubgroup = (
  subgroups: string[],
  assignments: ProfileAssignment[] | undefined
): string | null => {
  if (subgroups.length === 0) return null;
  for (const a of assignments ?? []) {
    const university = a.university?.trim();
    if (university && subgroups.includes(university)) return university;
  }
  return subgroups[0];
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const eventCampusLabel = (subgroups: string[]): string =>
  normalizeSubgroups(subgroups).map(subgroupLabel).join(", ");

export const auditEventName = (
  event: { name: string; subgroups: string[] } | null
): string => {
  if (!event) return `"an event"`;
  const campus = eventCampusLabel(event.subgroups);
  return campus ? `"${event.name}" (${campus})` : `"${event.name}"`;
};

export const eventFilterLabel = (event: {
  name: string;
  subgroups: string[];
  dateStart: number;
}): string => {
  const { year, month, day } = sydneyYmd(new Date(event.dateStart));
  return [event.name, eventCampusLabel(event.subgroups), `${day} ${MONTHS[month - 1]} ${year}`]
    .filter(Boolean)
    .join(", ");
};

export type EventHostFilter = "here" | "shared";

type EventListFilter = {
  tagIds?: readonly string[];
  host?: EventHostFilter;
};

export const EVENT_HOST_LABEL: Record<EventHostFilter, string> = {
  here: "Hosted here",
  shared: "Shared with us",
};

export const eventListFilterCount = (filter: EventListFilter): number =>
  (filter.tagIds?.length ?? 0) + (filter.host ? 1 : 0);

export const eventMatchesListFilter = (
  event: { subgroups: string[]; tagIds?: readonly string[] },
  subgroup: string,
  filter: EventListFilter
): boolean => {
  const [host] = event.subgroups;
  if (host === undefined || !eventIncludesSubgroup(event.subgroups, subgroup)) return false;
  const wanted = filter.tagIds ?? [];
  if (wanted.length > 0 && !event.tagIds?.some((id) => wanted.includes(id))) return false;
  if (filter.host && subgroupMatches(host, subgroup) !== (filter.host === "here")) return false;
  return true;
};

import { type ViewCard } from "./attendanceMetricsView";
import { sydneyYmd } from "./flow";
import { isOrgWideSubgroup, subgroupColour, subgroupLabel } from "./rollcall";
import {
  campusIn,
  SOW_ROLE_ORDER,
  type PpnResult,
  type SowEvent,
  type SowPeople,
  type SowRole,
  type TwigResult,
  type TwigRow,
} from "./sowInsights";
import { dayLabel } from "./weeklyInsights";
import {
  countDelta,
  type FollowRow,
  type PeopleRow,
  type Pill,
  type WeeklyBlock,
} from "./weeklyInsightsView";
import { pctText, round1 } from "./numbers";
import { absenceDayLabel, type AbsenceKind, type TwigAbsence, type TwigAttendance } from "./twigAbsence";
import { plural } from "./reminders";


const PPN_ROLE_LABEL: Record<SowRole, string> = { leader: "Campus leaders", staff: "Other staff", none: "No staff profile" };

const ROLE_META: Record<SowRole, { section: string; label: string; colour: string }> = {
  leader: { section: "Campus leaders", label: "Campus leader", colour: "#0F766E" },
  staff: { section: "Organisers (other staff)", label: "Organiser", colour: "#6B7280" },
  none: { section: "No staff profile", label: "No staff profile", colour: "#D97706" },
};

const REGULAR_FILTER = { key: "regular", label: "Regular", colour: "#16A34A" };
const NOT_YET_FILTER = { key: "notYet", label: "Not yet", colour: "#DC2626" };
const FLAGGED_FILTER = { key: "flagged", label: "Absent without leave", colour: "#B91C1C" };

const fullDate = (at: number) => `${dayLabel(at)} ${sydneyYmd(new Date(at)).year}`;

const campusName = (campus: string | null) => (campus ? subgroupLabel(campus) : "No campus");

const campusPage = (campus: string | null) => (campus && !isOrgWideSubgroup(campus) ? campus : undefined);

const campusBars = (split: { campus: string | null; value: number }[]) =>
  split.map((c) => ({
    label: campusName(c.campus),
    value: c.value,
    colour: campusPage(c.campus) ? subgroupColour(c.campus as string) : undefined,
  }));

const noRollBlock = (events: SowEvent[], what: string): WeeklyBlock[] =>
  events.length
    ? [
        {
          type: "eventList",
          title: "No roll taken",
          rows: [...events].reverse().map((e) => ({ title: e.name, subtitle: fullDate(e.at) })),
          emptyText: `Every ${what} had a roll.`,
        },
      ]
    : [];

const rolePill = (row: { role: SowRole; campus: string | null }): Pill =>
  row.role === "leader" && row.campus
    ? { label: subgroupLabel(row.campus), colour: subgroupColour(row.campus) }
    : { label: ROLE_META[row.role].label, colour: ROLE_META[row.role].colour };

const lastCame = (lastAt: number) => `Last came ${fullDate(lastAt)}`;

function twigCards(result: TwigResult, missesForFollowUp: number): ViewCard[] {
  const { summary: s, last, lastLabel } = result;
  const vs = (value: string) => `vs ${value}`;
  const compare = last
    ? result.running
      ? ` Compared with ${lastLabel}: the same point in last staff year.`
      : ` Compared with ${lastLabel}.`
    : "";
  return [
    {
      label: "Average attendance",
      value: s.avg === null ? "–" : String(s.avg),
      delta: countDelta(s.avg, last?.avg ?? null),
      hint: last?.avg != null ? vs(String(last.avg)) : undefined,
      info: {
        title: "Average attendance",
        body: `Campus leaders signed in per TWIG. Organisers and people with no staff profile aren't counted, and neither is a TWIG nobody signed in to.${compare}`,
      },
    },
    {
      label: "Regulars",
      value: s.regulars === null ? "–" : String(s.regulars),
      delta: countDelta(s.regulars, last?.regulars ?? null),
      hint:
        s.regulars === null
          ? `After ${missesForFollowUp + 1} TWIGs`
          : last?.regulars != null
            ? vs(String(last.regulars))
            : undefined,
      info: {
        title: "Regulars",
        body: `Campus leaders who came to at least half of this staff year's TWIGs, counted once ${missesForFollowUp + 1} TWIGs have a roll.${compare}`,
      },
    },
  ];
}

function twigRows(result: TwigResult, people: SowPeople, flags: Map<string, number>): PeopleRow[] {
  return result.rows.map((r: TwigRow) => {
    const person = people.get(r.key);
    const name = person?.name ?? "Unknown";
    const flagged = flags.get(r.key) ?? 0;
    return {
      key: r.key,
      name,
      photo: person?.photo ?? null,
      section: r.role,
      tags: [
        r.role,
        ...(r.regular ? ["regular"] : []),
        ...(r.attended === 0 ? ["notYet"] : []),
        ...(flagged > 0 ? ["flagged"] : []),
      ],
      category: rolePill(r),
      primary: `${r.attended} of ${r.held}`,
      secondary: r.attended === 0 ? "Hasn't come to a TWIG this staff year" : lastCame(r.lastAt),
      warning:
        r.role === "none"
          ? `No staff profile for ${result.year}`
          : flagged > 0
            ? `Absent without leave at ${plural(flagged, "TWIG")}`
            : undefined,
      badge: r.regular ? { label: REGULAR_FILTER.label, colour: REGULAR_FILTER.colour } : undefined,
      dimmed: r.role === "staff" ? true : undefined,
      subgroup: campusPage(r.campus),
      pct: r.pct,
      last: r.lastAt,
    };
  });
}

const seeYear = (year: number | undefined) =>
  year === undefined ? {} : { action: { label: `See ${year}`, period: String(year) } };

const ABSENCE_META: Record<AbsenceKind | "came", { label: string; colour: string }> = {
  came: { label: "Came", colour: "#0F766E" },
  leave: { label: "Approved leave", colour: "#2563EB" },
  pending: { label: "Leave pending", colour: "#D97706" },
  flagged: { label: "Absent without leave", colour: "#B91C1C" },
  noted: { label: "Absent", colour: "#9CA3AF" },
};

const ABSENCE_ORDER: AbsenceKind[] = ["flagged", "noted", "pending", "leave"];

const ABSENCE_INFO = {
  title: "Who is counted",
  body: "Every campus leader of the staff year, at each TWIG with a roll. Organisers and people with no staff profile aren't counted. From 1 January 2027, missing a TWIG without approved leave counts as absent without leave once the TWIG has ended. A declined request counts as none, and so does one HR hadn't decided by the end of the TWIG. Approved leave isn't counted as coming.",
};

const absentOf = (t: TwigAttendance, kind: AbsenceKind) => t.absences.filter((a) => a.kind === kind).length;

const LEAVE_PREVIEW = 5;

const lastCameText = (lastAt: number | undefined) => (lastAt ? lastCame(lastAt) : "Hasn't come this staff year");

function twigAbsencesBlock(input: {
  twigs: TwigAttendance[];
  people: SowPeople;
  year: number;
  lastAt: Map<string, number>;
}): WeeklyBlock {
  const { twigs, people, year, lastAt } = input;
  const person = (a: TwigAbsence, reason: string, at: number): FollowRow => {
    const p = people.get(a.key);
    const campus = campusIn(p, year);
    return {
      key: `${a.key}:${at}`,
      name: p?.name ?? "Unknown",
      photo: p?.photo ?? null,
      category: rolePill({ role: "leader", campus }),
      reason,
      secondary: lastCameText(lastAt.get(a.key)),
      subgroup: campusPage(campus),
    };
  };
  const notApproved = (a: TwigAbsence) =>
    a.request === "DECLINED" ? "Declined" : a.kind === "pending" ? "Waiting for HR" : "Not decided before the TWIG";
  const group = (
    t: TwigAttendance,
    key: string,
    title: string,
    test: (a: TwigAbsence) => boolean,
    reason: (a: TwigAbsence) => string
  ) => ({ key, title, people: t.absences.filter(test).map((a) => person(a, reason(a), t.at)) });
  return {
    type: "twigAbsences",
    title: "Absences at each TWIG",
    icon: "calendar-clear-outline",
    info: ABSENCE_INFO,
    twigs: [...twigs].reverse().map((t) => {
      const groups = [
        group(t, "noRequest", "No request", (a) => a.request === null, () => "No request"),
        group(t, "notApproved", "Not approved", (a) => a.request === "DECLINED" || a.request === "PENDING", notApproved),
        group(t, "approved", "Approved leave", (a) => a.request === "APPROVED", () => "Approved leave"),
      ];
      const [none, waiting, approved] = groups.map((g) => g.people.length);
      const expected = t.came + t.absences.length;
      return {
        key: t.id,
        title: `${t.name} (${fullDate(t.at)})`,
        subtitle:
          t.absences.length === 0
            ? "Every campus leader came"
            : `${t.came} of ${expected} came. No request ${none}, not approved ${waiting}, approved leave ${approved}`,
        name: t.name,
        date: fullDate(t.at),
        came: t.came,
        expected,
        segments: (["came", ...[...ABSENCE_ORDER].reverse()] as const)
          .map((key) => ({ key, ...ABSENCE_META[key], value: key === "came" ? t.came : absentOf(t, key) }))
          .filter((segment) => segment.key === "came" || segment.value > 0),
        groups,
      };
    }),
    emptyText: "No TWIG has a roll yet.",
  };
}

type UpcomingLeave = { key: string; day: string };

function upcomingLeaveBlocks(input: {
  leave: UpcomingLeave[];
  people: SowPeople;
  year: number;
  lastAt: Map<string, number>;
}): WeeklyBlock[] {
  const { leave, people, year, lastAt } = input;
  if (leave.length === 0) return [];
  const row = (key: string): FollowRow => {
    const person = people.get(key);
    const campus = campusIn(person, year);
    return {
      key,
      name: person?.name ?? "Unknown",
      photo: person?.photo ?? null,
      category: rolePill({ role: "leader", campus }),
      reason: lastCameText(lastAt.get(key)),
      secondary: "",
      subgroup: campusPage(campus),
    };
  };
  const days = [...new Set(leave.map((l) => l.day))].sort();
  return [
    {
      type: "followUpGroups",
      title: "Upcoming approved leave",
      icon: "calendar-outline",
      groups: days.map((day) => ({
        key: day,
        title: absenceDayLabel(day),
        people: leave
          .filter((l) => l.day === day)
          .map((l) => row(l.key))
          .sort((a, b) => a.name.localeCompare(b.name)),
      })),
      preview: LEAVE_PREVIEW,
      emptyText: "Nobody has approved leave coming up.",
    },
  ];
}

function twigChart(result: TwigResult, absences: TwigAttendance[]): WeeklyBlock {
  const { year, held } = result;
  const used = ABSENCE_ORDER.filter((k) => absences.some((t) => absentOf(t, k) > 0));
  const compared = result.lastHeld.length > 0;
  return {
    type: "multiBars",
    title: "Campus leaders at each TWIG",
    legend: [
      { key: "came", ...ABSENCE_META.came },
      ...[...used].reverse().map((k) => ({ key: k, ...ABSENCE_META[k] })),
      ...(compared ? [{ key: "then", colour: "text", label: `Came in ${year - 1}`, shape: "line" as const }] : []),
    ],
    points: held.map((e, i) => ({
      at: e.at,
      label: dayLabel(e.at),
      segments: [
        ...used.map((k) => ({ key: k, value: absences[i] ? absentOf(absences[i], k) : 0, colour: ABSENCE_META[k].colour })),
        { key: "came", value: absences[i]?.came ?? result.counts[i], colour: ABSENCE_META.came.colour },
      ],
    })),
    stacked: true,
    hideTotals: true,
    ...(compared
      ? { line: { key: "then", colour: "text", values: held.map((_, i) => result.lastCounts[i] ?? null) } }
      : {}),
  };
}

function campusRates(roster: string[], absences: TwigAttendance[], people: SowPeople, year: number): WeeklyBlock[] {
  const totals = new Map<string, { expected: number; missed: number }>();
  const at = (key: string) => {
    const campus = campusIn(people.get(key), year);
    if (!campus) return null;
    const total = totals.get(campus) ?? { expected: 0, missed: 0 };
    totals.set(campus, total);
    return total;
  };
  for (const key of roster) {
    const total = at(key);
    if (total) total.expected += absences.length;
  }
  for (const a of absences.flatMap((t) => t.absences)) {
    const total = at(a.key);
    if (total) total.missed += 1;
  }
  if (totals.size < 2) return [];
  return [
    {
      type: "breakdown",
      title: "Attendance rate by campus",
      unit: "%",
      max: 100,
      rows: [...totals.entries()]
        .map(([campus, { expected, missed }]) => ({
          label: campusName(campus),
          value: Math.round(((expected - missed) / expected) * 100),
          colour: campusPage(campus) ? subgroupColour(campus) : undefined,
        }))
        .sort((x, y) => y.value - x.value || x.label.localeCompare(y.label)),
    },
  ];
}

export function buildTwigBlocks(input: {
  result: TwigResult;
  people: SowPeople;
  missesForFollowUp: number;
  earlierYear?: number;
  absences?: TwigAttendance[];
  upcomingLeave?: UpcomingLeave[];
  roster?: string[];
  campus?: string | null;
}): WeeklyBlock[] {
  const { result, people, missesForFollowUp: misses, absences = [], roster = [] } = input;
  const { held, year } = result;
  const lastAt = new Map(result.rows.map((r) => [r.key, r.lastAt]));
  const upcoming = upcomingLeaveBlocks({ leave: input.upcomingLeave ?? [], people, year, lastAt });
  if (held.length === 0) {
    return [
      {
        type: "empty",
        icon: "calendar-outline",
        title: "No TWIGs yet",
        message: `No TWIG in staff year ${year} has a roll yet. TWIGs are events tagged TWIG (and not PPN).`,
        ...seeYear(input.earlierYear),
      },
      ...upcoming,
      ...noRollBlock(result.noRoll, "TWIG"),
    ];
  }
  const flags = new Map<string, number>();
  for (const a of absences.flatMap((t) => t.absences)) {
    if (a.kind === "flagged") flags.set(a.key, (flags.get(a.key) ?? 0) + 1);
  }
  const rows = twigRows(result, people, flags);
  const present = new Set(rows.flatMap((r) => r.tags));
  return [
    ...(absences.length ? [twigAbsencesBlock({ twigs: absences, people, year, lastAt })] : []),
    ...upcoming,
    ...noRollBlock(result.noRoll, "TWIG"),
    { type: "cards", layout: "grid", cards: twigCards(result, misses) },
    twigChart(result, absences),
    ...campusRates(roster, absences, people, year),
    {
      type: "people",
      title: "Everyone",
      sections: SOW_ROLE_ORDER.map((key) => ({ key, label: ROLE_META[key].section })),
      filters: [
        ...(input.campus
          ? []
          : SOW_ROLE_ORDER.filter((key) => present.has(key)).map((key) => ({
              key,
              label: ROLE_META[key].label,
              colour: ROLE_META[key].colour,
            }))),
        ...(present.has("regular") ? [REGULAR_FILTER] : []),
        ...(present.has("notYet") ? [NOT_YET_FILTER] : []),
        ...(present.has("flagged") ? [FLAGGED_FILTER] : []),
      ],
      sorts: [
        { key: "pct", label: "Attendance" },
        { key: "name", label: "Name" },
        { key: "last", label: "Last came" },
      ],
      rows,
      emptyText: "Nobody has come to a TWIG yet.",
    },
  ];
}

export function buildPpnBlocks(input: { result: PpnResult; earlierYear?: number }): WeeklyBlock[] {
  const { result } = input;
  const { year, totals } = result;
  if (result.rows.length === 0) {
    return [
      {
        type: "empty",
        icon: "calendar-outline",
        title: "No PPNs yet",
        message: `No PPN in staff year ${year} has a roll yet. PPNs here are events tagged both TWIG and PPN.`,
        ...seeYear(input.earlierYear),
      },
      ...noRollBlock(result.noRoll, "PPN"),
    ];
  }
  const ppns = [...result.rows].reverse();
  const avg = round1(totals.signIns / ppns.length);
  const lastAvg = result.lastAverage;
  const anyMatched = ppns.filter((r) => r.last).length > 1;
  const roles = SOW_ROLE_ORDER.filter((role) => totals.byRole[role] > 0);
  return [
    {
      type: "cards",
      layout: "grid",
      cards: [
        {
          label: "Average per PPN",
          value: String(avg),
          delta: countDelta(avg, lastAvg),
          hint: lastAvg === null ? undefined : `vs ${lastAvg}`,
          info: {
            title: "Average per PPN",
            body: "Everyone who signed in, per PPN, against last staff year's PPNs up to the same date.",
          },
        },
        {
          label: "People",
          value: String(totals.people),
          hint: plural(ppns.length, "PPN"),
          info: { title: "People", body: "Different people at one or more PPNs this staff year." },
        },
        {
          label: "First-timers",
          value: String(totals.firstTimers),
          info: { title: "First-timers", body: "People at their first PPN ever." },
        },
        {
          label: "Campus leaders",
          value: pctText(totals.byRole.leader / totals.signIns),
          hint: `${totals.byRole.leader} of ${plural(totals.signIns, "sign-in")}`,
          info: { title: "Campus leaders", body: "The share of sign-ins from campus leaders." },
        },
      ],
    },
    {
      type: "multiBars",
      title: "Who came to each PPN",
      legend: [
        ...roles.map((role) => ({ key: role, colour: ROLE_META[role].colour, label: PPN_ROLE_LABEL[role] })),
        ...(anyMatched
          ? [{ key: "then", colour: "text", label: `Same month in ${year - 1}`, shape: "line" as const }]
          : []),
      ],
      points: ppns.map((r) => ({
        at: r.event.at,
        label: dayLabel(r.event.at),
        segments: roles.map((role) => ({ key: role, value: r.byRole[role], colour: ROLE_META[role].colour })),
      })),
      stacked: true,
      ...(anyMatched
        ? { line: { key: "then", colour: "text", values: ppns.map((r) => r.last?.total ?? null) } }
        : {}),
    },
    { type: "breakdown", title: "Sign-ins by campus", rows: campusBars(totals.byCampus) },
    ...noRollBlock(result.noRoll, "PPN"),
  ];
}

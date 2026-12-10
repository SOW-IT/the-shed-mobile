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
import { type AbsenceKind, type TwigAbsence, type TwigAttendance } from "./twigAbsence";
import { plural } from "./reminders";

const THIS_COLOUR = "primary";
const LAST_COLOUR = "#9CA3AFA6";
const FOLLOW_UP_PREVIEW = 5;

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
      label: "People",
      value: String(s.people),
      delta: countDelta(s.people, last?.people ?? null),
      hint: last ? vs(String(last.people)) : undefined,
      info: {
        title: "People",
        body: `How many different campus leaders came to at least one TWIG.${compare}`,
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
      primary: `${r.attended}/${r.held} (${pctText(r.pct)})`,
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
  noted: { label: "Absent (before 2027)", colour: "#9CA3AF" },
};

const ABSENCE_ORDER: AbsenceKind[] = ["leave", "pending", "flagged", "noted"];

const twigTitle = (t: TwigAttendance) => `${t.name} (${fullDate(t.at)})`;

// Insights → TWIG → Absences: per held TWIG, which campus leaders came, were
// on approved leave, are waiting on HR, or were absent without leave (flagged
// from 2027; earlier TWIGs only note it).
function buildTwigAbsenceBlocks(twigs: TwigAttendance[], people: SowPeople, year: number): WeeklyBlock[] {
  if (twigs.length === 0) return [];
  const count = (kind: AbsenceKind) => twigs.reduce((n, t) => n + t.absences.filter((a) => a.kind === kind).length, 0);
  const totals = Object.fromEntries(ABSENCE_ORDER.map((k) => [k, count(k)])) as Record<AbsenceKind, number>;
  const anyFlagYear = twigs.some((t) => t.flagged);
  const used = ABSENCE_ORDER.filter((k) => totals[k] > 0);
  const person = (key: string, reason: string, at: number): FollowRow => {
    const p = people.get(key);
    const campus = campusIn(p, year);
    return {
      key: `${key}:${at}`,
      name: p?.name ?? "Unknown",
      photo: p?.photo ?? null,
      category: rolePill({ role: "leader", campus }),
      reason,
      secondary: fullDate(at),
      subgroup: campusPage(campus),
    };
  };
  const newest = [...twigs].reverse();
  const byRequest = (t: TwigAttendance, test: (a: TwigAbsence) => boolean, reason: (a: TwigAbsence) => string) =>
    t.absences.filter(test).map((a) => person(a.key, reason(a), t.at));
  const notApproved = (a: TwigAbsence) =>
    a.request === "DECLINED" ? "Declined" : a.kind === "pending" ? "Waiting for HR" : "Not decided before the TWIG";
  const perTwig = newest.map((t) => {
    const groups = [
      { key: "approved", title: "Approved absence", people: byRequest(t, (a) => a.request === "APPROVED", () => "Approved") },
      {
        key: "notApproved",
        title: "Not approved",
        people: byRequest(t, (a) => a.request === "DECLINED" || a.request === "PENDING", notApproved),
      },
      {
        key: "noRequest",
        title: "No request",
        people: byRequest(t, (a) => a.request === null, () => (t.flagged ? "No request: flagged" : "No request")),
      },
    ];
    const [approved, waiting, none] = groups.map((g) => g.people.length);
    return {
      key: t.id,
      title: twigTitle(t),
      subtitle:
        approved + waiting + none === 0
          ? "Every campus leader came"
          : `Approved ${approved}, not approved ${waiting}, no request ${none}`,
      groups,
    };
  });
  const cards: ViewCard[] = [
    {
      label: "Absent without leave",
      value: anyFlagYear ? String(totals.flagged) : "–",
      hint: anyFlagYear ? undefined : "From 2027",
      info: {
        title: "Absent without leave",
        body: "Campus leaders who didn't sign in to a TWIG from 1 January 2027 on and had no approved absence request for it. A declined request counts as none, and so does one HR hadn't decided by the end of the TWIG.",
      },
    },
    {
      label: "Approved leave",
      value: String(totals.leave),
      info: {
        title: "Approved leave",
        body: "Absences HR approved. They aren't counted as coming: the attendance numbers above stay as they are.",
      },
    },
  ];
  if (totals.pending > 0) {
    cards.push({
      label: "Leave pending",
      value: String(totals.pending),
      info: { title: "Leave pending", body: "Asked, and waiting for HR. Flagged if the TWIG ends without an approval." },
    });
  }
  if (totals.noted > 0) {
    cards.push({
      label: "Absent before 2027",
      value: String(totals.noted),
      info: {
        title: "Absent before 2027",
        body: "Absences at TWIGs before 2027 are only noted, never flagged: there was no absence form to ask with.",
      },
    });
  }
  return [
    { type: "heading", text: "Absences" },
    {
      type: "caption",
      text: "Every campus leader of the staff year at each TWIG with a roll. From 2027, missing a TWIG without approved leave is flagged; 2026 TWIGs only note the absence.",
    },
    { type: "cards", layout: "grid", cards },
    {
      type: "multiBars",
      title: "Campus leaders at each TWIG",
      subtitle: "Came, on approved leave, or absent",
      legend: [
        { key: "came", colour: ABSENCE_META.came.colour, label: ABSENCE_META.came.label },
        ...used.map((k) => ({ key: k, colour: ABSENCE_META[k].colour, label: ABSENCE_META[k].label })),
      ],
      points: twigs.map((t) => ({
        at: t.at,
        label: dayLabel(t.at),
        segments: [
          { key: "came", value: t.came, colour: ABSENCE_META.came.colour },
          ...used.map((k) => ({
            key: k,
            value: t.absences.filter((a) => a.kind === k).length,
            colour: ABSENCE_META[k].colour,
          })),
        ],
      })),
      stacked: true,
    },
    {
      type: "twigAbsences",
      title: "Absences at each TWIG",
      icon: "calendar-clear-outline",
      twigs: perTwig,
      emptyText: "No TWIG has a roll yet.",
    },
  ];
}

export function buildTwigBlocks(input: {
  result: TwigResult;
  people: SowPeople;
  missesForFollowUp: number;
  earlierYear?: number;
  absences?: TwigAttendance[];
}): WeeklyBlock[] {
  const { result, people } = input;
  const absences = input.absences ?? [];
  const flags = new Map<string, number>();
  for (const t of absences) {
    for (const a of t.absences) if (a.kind === "flagged") flags.set(a.key, (flags.get(a.key) ?? 0) + 1);
  }
  const { held, year } = result;
  if (held.length === 0) {
    return [
      {
        type: "empty",
        icon: "calendar-outline",
        title: "No TWIGs yet",
        message: `No TWIG in staff year ${year} has a roll yet. TWIGs are events tagged TWIG (and not PPN).`,
        ...seeYear(input.earlierYear),
      },
      ...noRollBlock(result.noRoll, "TWIG"),
    ];
  }
  const count = `${plural(held.length, "TWIG")}${result.running ? " so far" : ""}`;
  const blocks: WeeklyBlock[] = [
    {
      type: "caption",
      text: result.last
        ? `Staff year ${year}: ${count}, compared with ${result.lastLabel}. Only campus leaders are counted.`
        : result.lastLabel
          ? `Staff year ${year}: ${count}. No TWIG had a roll in ${result.lastLabel}, so there's nothing to compare with yet. Only campus leaders are counted.`
          : `Staff year ${year}: ${count}. There's no earlier staff year to compare with. Only campus leaders are counted.`,
    },
    { type: "cards", layout: "grid", cards: twigCards(result, input.missesForFollowUp) },
  ];
  const length = Math.max(result.counts.length, result.lastCounts.length);
  blocks.push({
    type: "multiBars",
    title: "TWIG by TWIG",
    subtitle: result.lastHeld.length
      ? `Campus leaders at each TWIG, against the same TWIG in ${year - 1}`
      : "Campus leaders at each TWIG",
    legend: [
      { key: "now", colour: THIS_COLOUR, label: String(year) },
      ...(result.lastHeld.length ? [{ key: "then", colour: LAST_COLOUR, label: String(year - 1) }] : []),
    ],
    points: Array.from({ length }, (_, i) => ({
      at: held[i]?.at ?? result.lastHeld[i].at,
      label: held[i] ? dayLabel(held[i].at) : `#${i + 1}`,
      segments: [
        { key: "now", value: result.counts[i] ?? 0, colour: THIS_COLOUR },
        ...(result.lastHeld.length
          ? [{ key: "then", value: result.lastCounts[i] ?? 0, colour: LAST_COLOUR }]
          : []),
      ],
    })),
    stacked: false,
    keepZeros: true,
  });
  blocks.push({
    type: "breakdown",
    title: "Campus leader sign-ins by campus",
    rows: campusBars(result.byCampus),
  });
  if (result.running) {
    const followRows: FollowRow[] = result.followUp.map((r) => ({
      key: r.key,
      name: people.get(r.key)?.name ?? "Unknown",
      photo: people.get(r.key)?.photo ?? null,
      category: rolePill(r),
      reason: `Regular, but missed the last ${input.missesForFollowUp} TWIGs`,
      secondary: lastCame(r.lastAt),
      subgroup: campusPage(r.campus),
    }));
    blocks.push({
      type: "followUpGroups",
      title: "Needs follow-up",
      icon: "heart-outline",
      groups: followRows.length
        ? [{ key: "missed", title: "Regulars who stopped coming", people: followRows }]
        : [],
      preview: FOLLOW_UP_PREVIEW,
      emptyText:
        held.length > input.missesForFollowUp
          ? `Every regular came to one of the last ${input.missesForFollowUp} TWIGs.`
          : `Follow-up starts once ${input.missesForFollowUp + 1} TWIGs have a roll.`,
    });
  }
  blocks.push(...buildTwigAbsenceBlocks(absences, people, year));
  const rows = twigRows(result, people, flags);
  const present = new Set(rows.flatMap((r) => r.tags));
  blocks.push({
    type: "people",
    title: "Everyone",
    subtitle: `Everyone who came to a TWIG in staff year ${year}, and campus leaders who haven't come this staff year.`,
    sections: SOW_ROLE_ORDER.map((key) => ({ key, label: ROLE_META[key].section })),
    filters: [
      ...SOW_ROLE_ORDER.filter((key) => present.has(key)).map((key) => ({
        key,
        label: ROLE_META[key].label,
        colour: ROLE_META[key].colour,
      })),
      ...(present.has("regular") ? [REGULAR_FILTER] : []),
      ...(present.has("notYet") ? [NOT_YET_FILTER] : []),
      ...(present.has("flagged") ? [FLAGGED_FILTER] : []),
    ],
    sorts: [
      { key: "pct", label: "Attendance %" },
      { key: "name", label: "Name" },
      { key: "last", label: "Last came" },
    ],
    rows,
    emptyText: "Nobody has come to a TWIG yet.",
  });
  blocks.push(...noRollBlock(result.noRoll, "TWIG"));
  return blocks;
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
  const anyMatched = ppns.some((r) => r.last);
  const roles = SOW_ROLE_ORDER.filter((role) => totals.byRole[role] > 0);
  return [
    { type: "caption", text: `Staff year ${year}: ${plural(ppns.length, "PPN")}.` },
    { type: "heading", text: "Turnout" },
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
          info: { title: "People", body: "Different people at one or more PPNs this staff year." },
        },
      ],
    },
    {
      type: "multiBars",
      title: "PPN by PPN",
      subtitle: anyMatched ? `Everyone at each PPN, against the same month in ${year - 1}` : "Everyone at each PPN",
      legend: [
        { key: "now", colour: THIS_COLOUR, label: String(year) },
        ...(anyMatched ? [{ key: "then", colour: LAST_COLOUR, label: String(year - 1) }] : []),
      ],
      points: ppns.map((r) => ({
        at: r.event.at,
        label: dayLabel(r.event.at),
        segments: [
          { key: "now", value: r.total, colour: THIS_COLOUR },
          ...(r.last ? [{ key: "then", value: r.last.total, colour: LAST_COLOUR }] : []),
        ],
      })),
      stacked: false,
      keepZeros: true,
    },
    { type: "heading", text: "Who came" },
    {
      type: "cards",
      layout: "grid",
      cards: [
        {
          label: "Campus leaders",
          value: pctText(totals.byRole.leader / totals.signIns),
          hint: `${totals.byRole.leader} of ${plural(totals.signIns, "sign-in")}`,
          info: { title: "Campus leaders", body: "The share of sign-ins from campus leaders." },
        },
        {
          label: "First-timers",
          value: String(totals.firstTimers),
          info: { title: "First-timers", body: "People at their first PPN ever." },
        },
      ],
    },
    {
      type: "multiBars",
      title: "Who came",
      legend: roles.map((role) => ({ key: role, colour: ROLE_META[role].colour, label: PPN_ROLE_LABEL[role] })),
      points: ppns.map((r) => ({
        at: r.event.at,
        label: dayLabel(r.event.at),
        segments: roles.map((role) => ({ key: role, value: r.byRole[role], colour: ROLE_META[role].colour })),
      })),
      stacked: true,
    },
    {
      type: "stacked",
      title: "First-timers",
      legend: [
        { key: "returning", colour: "primary", label: "Came before" },
        { key: "fresh", colour: "accent", label: "First PPN" },
      ],
      labels: { fresh: "First PPN", returning: "Came before" },
      points: ppns.map((r) => ({
        at: r.event.at,
        label: dayLabel(r.event.at),
        fresh: r.firstTimers,
        returning: r.total - r.firstTimers,
      })),
    },
    { type: "breakdown", title: "Sign-ins by campus", rows: campusBars(totals.byCampus) },
    ...noRollBlock(result.noRoll, "PPN"),
  ];
}

import type { Infer } from "convex/values";
import type { followRow, peopleRow, pill as pillValidator, weeklyBlockValidator } from "../convex/weeklyInsightsData";
import { type ViewCard } from "./attendanceMetricsView";
import { sydneyYmd } from "./flow";
import { pctText } from "./numbers";
import { subgroupLabel } from "./rollcall";
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  dayLabel,
  type FollowUpGroupKey,
  type PeriodSummary,
  SECTION_LABELS,
  SECTION_ORDER,
  type TermResult,
  type TermRow,
  type TermSystem,
  type WeeklyCategory,
  type WeeklyFollowUp,
  type WeeklyTerm,
  type YearResult,
} from "./weeklyInsights";

export type Pill = Infer<typeof pillValidator>;
export type PeopleRow = Infer<typeof peopleRow>;
export type FollowRow = Infer<typeof followRow>;
export type WeeklyBlock = Infer<typeof weeklyBlockValidator>;
export type PeopleSortKey = Extract<WeeklyBlock, { type: "people" }>["sorts"][number]["key"];

type WeeklyPeriod = {
  key: string;
  label: string;
  group?: string;
  short?: string;
  kind?: "term" | "year";
  slot?: number;
};

export function periodOptions(terms: WeeklyTerm[]): WeeklyPeriod[] {
  const years = [...new Set(terms.map((t) => t.year))].sort((a, b) => b - a);
  return years.flatMap((year): WeeklyPeriod[] => [
    ...terms
      .filter((t) => t.year === year)
      .reverse()
      .map((t) => ({
        key: t.key,
        label: `${year} ${withoutYear(t)}`,
        group: String(year),
        short: withoutYear(t),
        kind: "term" as const,
        slot: t.slot,
      })),
    { key: String(year), label: String(year), group: String(year), short: "Year", kind: "year" as const },
  ]);
}

const FOLLOW_UP_PREVIEW = 5;

const termWord = (system: TermSystem) => (system === "terms" ? "term" : "semester");

export const periodPicker = (system: TermSystem): { pickerTitle: string; pickerLabel: string } => {
  const word = system === "terms" ? "Term" : "Semester";
  return { pickerTitle: `${word} or year`, pickerLabel: word };
};

export const pill = (category: WeeklyCategory): Pill => ({
  label: CATEGORY_META[category].label,
  colour: CATEGORY_META[category].colour,
});

export const dateText = (ms: number, year: number): string => {
  const y = sydneyYmd(new Date(ms)).year;
  return y === year ? dayLabel(ms) : `${dayLabel(ms)} ${y}`;
};

const lastCame = (row: { lastAt: number | null; lastWeekly?: string | null }, year: number) => {
  if (!row.lastAt) return "Hasn't come yet";
  const date = dateText(row.lastAt, year);
  return `Last came ${row.lastWeekly ? `${row.lastWeekly} (${date})` : date}`;
};

export function peopleRows(
  rows: (TermRow & { termKey?: string })[],
  year: number
): PeopleRow[] {
  return rows.map((r) => ({
    key: r.key,
    name: r.name,
    photo: r.photo ?? null,
    section: r.section,
    tags: [r.category, ...(r.noCampus ? ["noCampus"] : [])],
    category: pill(r.category),
    primary: `${r.attended} of ${r.held}`,
    secondary: r.window
      ? `${lastCame(r, year)}. Came to ${r.window.attended} of the last ${r.window.held}.`
      : lastCame(r, year),
    warning: r.noCampus && r.section === "campus" ? "No campus set" : undefined,
    pct: r.pct,
    last: r.lastAt ?? 0,
  }));
}

export function peopleBlock(title: string, rows: PeopleRow[]): WeeklyBlock {
  const present = new Set(rows.flatMap((r) => r.tags));
  return {
    type: "people",
    title,
    sections: SECTION_ORDER.map((key) => ({ key, label: SECTION_LABELS[key] })),
    filters: [
      ...CATEGORY_ORDER.filter((c) => present.has(c)).map((c) => ({
        key: c,
        label: CATEGORY_META[c].label,
        colour: CATEGORY_META[c].colour,
      })),
      ...(present.has("noCampus") ? [{ key: "noCampus", label: "No campus set" }] : []),
    ],
    sorts: [
      { key: "pct", label: "Attendance" },
      { key: "name", label: "Name" },
      { key: "last", label: "Last came" },
    ],
    rows,
    emptyText: "Nobody has come to a weekly yet.",
  };
}

const GROUP_TITLES: Record<FollowUpGroupKey, string> = {
  was_coming: "Was coming, then stopped",
  newcomer: "New and hasn't come back",
  visitor: "Visitors",
};

export function followUpBlocks(people: WeeklyFollowUp[], year: number): WeeklyBlock[] {
  const row = (f: WeeklyFollowUp): FollowRow => ({
    key: f.key,
    name: f.name,
    photo: f.photo ?? null,
    category: pill(f.category),
    reason: f.reason,
    secondary: f.group === "visitor" && f.campus ? `From ${subgroupLabel(f.campus)}` : lastCame(f, year),
  });
  const pick = (g: FollowUpGroupKey, needs?: boolean) =>
    people.filter((p) => p.group === g && (needs === undefined || p.needsFollowUp === needs)).map(row);
  const visitors = [
    { key: "visitor_gone", title: "Haven't come back", people: pick("visitor", true) },
    { key: "visitor_recent", title: "Came recently", people: pick("visitor", false) },
  ].filter((g) => g.people.length > 0);
  return [
    {
      type: "followUpGroups",
      title: "Needs follow-up",
      icon: "heart-outline",
      groups: [
        { key: "was_coming", title: GROUP_TITLES.was_coming, people: pick("was_coming") },
        { key: "newcomer", title: GROUP_TITLES.newcomer, people: pick("newcomer") },
      ].filter((g) => g.people.length > 0),
      preview: FOLLOW_UP_PREVIEW,
      emptyText: "Nobody needs a follow-up right now.",
    },
    ...(visitors.length
      ? [
          {
            type: "followUpGroups" as const,
            title: "Visitors",
            icon: "airplane-outline",
            groups: visitors,
            preview: FOLLOW_UP_PREVIEW,
            emptyText: "No visitors from other campuses lately.",
          },
        ]
      : []),
  ];
}

export const countDelta = (now: number | null, then: number | null): ViewCard["delta"] => {
  if (now === null || then === null || then === 0) return undefined;
  const pct = Math.round(((now - then) / then) * 100);
  return { text: `${pct > 0 ? "+" : ""}${pct}%`, direction: pct > 0 ? "up" : pct < 0 ? "down" : "flat" };
};

export function summaryCards(
  s: PeriodSummary,
  last: PeriodSummary | null,
  compareNote?: string,
  jointCounted = false
): ViewCard[] {
  const vs = (v: string) => `vs ${v}`;
  const info = (title: string, body: string) => ({
    title,
    body: compareNote && last ? `${body} ${compareNote}` : body,
  });
  return [
    {
      label: "Weeklies average",
      value: s.weeklyAvg === null ? "–" : String(s.weeklyAvg),
      delta: countDelta(s.weeklyAvg, last?.weeklyAvg ?? null),
      hint: last?.weeklyAvg != null ? vs(String(last.weeklyAvg)) : undefined,
      info: info(
        "Weeklies average",
        jointCounted
          ? "The average head count at this campus's weeklies, Mega and combined ones with other campuses included. A weekly nobody signed in to isn't counted."
          : "The average head count at this campus's own weeklies. Mega and combined weeklies with other campuses aren't counted, and neither is a weekly nobody signed in to."
      ),
    },
    {
      label: "People",
      value: String(s.people),
      delta: countDelta(s.people, last?.people ?? null),
      hint: last ? vs(String(last.people)) : undefined,
      info: info(
        "People",
        jointCounted
          ? "How many different people came to at least one of this campus's weeklies, Mega and combined ones included."
          : "How many different people came to at least one of this campus's own weeklies. Mega and combined weeklies aren't counted."
      ),
    },
    {
      label: "Regulars",
      value: String(s.regulars),
      delta: countDelta(s.regulars, last?.regulars ?? null),
      hint: last ? vs(String(last.regulars)) : undefined,
      info: info("Regulars", "People who came to at least half the weeklies. Leaders, staff and visitors aren't counted."),
    },
    {
      label: "Newcomers",
      value: String(s.newcomers),
      delta: countDelta(s.newcomers, last?.newcomers ?? null),
      hint: s.newcomers ? `${s.newcomersStayed} came back` : last ? vs(String(last.newcomers)) : undefined,
      info: info(
        "Newcomers",
        "People who came to their first weekly at this campus in this period, and how many of them came to a second."
      ),
    },
  ];
}

const THIS_COLOUR = "primary";
const LAST_COLOUR = "#9CA3AFA6";

export function weekLabels(weeklies: { week: number }[]): string[] {
  const seen = new Map<number, number>();
  return weeklies.map(({ week }) => {
    const n = (seen.get(week) ?? 0) + 1;
    seen.set(week, n);
    return n === 1 ? `W${week}` : `W${week}-${n}`;
  });
}

export function buildTermBlocks(input: {
  computedAt: number;
  result: TermResult;
  before: TermResult | null;
  running: boolean;
  followUps: WeeklyFollowUp[] | null;
  jointCounted?: boolean;
}): WeeklyBlock[] {
  const { result, before, running } = input;
  const { term } = result;
  const lastWeek = term.weeklies[term.weeklies.length - 1].week;
  const point = before ? `${before.term.label}${running ? ` up to week ${lastWeek}` : ""}` : null;
  const compareNote = before
    ? running
      ? `Compared with ${point}, the same point in the ${termWord(term.system)}. ${before.term.label}'s own page has its whole ${termWord(term.system)}.`
      : `Compared with ${point}.`
    : undefined;
  const cards = summaryCards(
    result.summary,
    before?.summary ?? null,
    compareNote,
    input.jointCounted
  );
  const labels = weekLabels(term.weeklies);
  const thenWeeklies = before?.term.weeklies ?? [];
  const thenCounts = new Map(weekLabels(thenWeeklies).map((label, i) => [label, thenWeeklies[i].count]));
  const used = CATEGORY_ORDER.filter((c) => result.byCategory.some((p) => (p.counts[c] ?? 0) > 0));
  return [
    { type: "cards", layout: "grid", cards: cards.slice(0, 2) },
    ...(input.followUps ? followUpBlocks(input.followUps, term.year) : []),
    {
      type: "multiBars",
      title: "Who came each week",
      legend: [
        ...used.map((c) => ({ key: c, colour: CATEGORY_META[c].colour, label: CATEGORY_META[c].label })),
        ...(before ? [{ key: "then", colour: "text", label: before.term.label, shape: "line" as const }] : []),
      ],
      points: result.byCategory.map((p, i) => ({
        at: p.at,
        label: labels[i],
        segments: used.map((c) => ({ key: c, value: p.counts[c] ?? 0, colour: CATEGORY_META[c].colour })),
      })),
      stacked: true,
      ...(before
        ? { line: { key: "then", colour: "text", values: labels.map((label) => thenCounts.get(label) ?? null) } }
        : {}),
    },
    { type: "cards", layout: "grid", cards: cards.slice(2) },
    peopleBlock("Everyone", peopleRows(result.rows, term.year)),
    { type: "updated", computedAt: input.computedAt },
  ];
}

const withoutYear = (t: { label: string }) => t.label.split(" ").slice(0, -1).join(" ");
const termName = (t: TermResult) => withoutYear(t.term);

export function buildYearBlocks(input: {
  computedAt: number;
  result: YearResult;
  lastYear: YearResult | null;
  cut: string | null;
  terms: TermResult[];
  lastYearTerms: TermResult[];
  jointCounted?: boolean;
}): WeeklyBlock[] {
  const { result, lastYear } = input;
  const { cut } = input;
  const point = lastYear ? `${lastYear.year}${cut ? ` up to ${cut}` : ""}` : null;
  const compareNote = lastYear
    ? cut
      ? `Compared with ${point}, the same point in the year. ${lastYear.year}'s own page has the whole year.`
      : `Compared with ${point}.`
    : undefined;
  const cards = summaryCards(
    result.summary,
    lastYear?.summary ?? null,
    compareNote,
    input.jointCounted
  );
  const blocks: WeeklyBlock[] = [
    { type: "cards", layout: "grid", cards },
  ];
  if (lastYear) {
    const slots = [...new Set([...input.terms, ...input.lastYearTerms].map((t) => t.term.slot))].sort();
    blocks.push({
      type: "multiBars",
      title: `Weeklies average by ${termWord(input.terms[0]?.term.system ?? input.lastYearTerms[0].term.system)}`,
      legend: [
        { key: "now", colour: THIS_COLOUR, label: String(result.year) },
        { key: "then", colour: LAST_COLOUR, label: String(lastYear.year) },
      ],
      points: slots.map((slot) => {
        const now = input.terms.find((t) => t.term.slot === slot);
        const then = input.lastYearTerms.find((t) => t.term.slot === slot);
        return {
          at: slot,
          label: termName((now ?? then)!),
          segments: [
            { key: "now", value: now?.summary.weeklyAvg ?? 0, colour: THIS_COLOUR },
            { key: "then", value: then?.summary.weeklyAvg ?? 0, colour: LAST_COLOUR },
          ],
        };
      }),
      stacked: false,
      keepZeros: true,
    });
  }
  blocks.push(peopleBlock("Everyone", peopleRows(result.rows, result.year)), {
    type: "updated",
    computedAt: input.computedAt,
  });
  return blocks;
}

export type MemberEvent = { name: string; at: number; campuses: string; weekly: boolean };

export function buildMemberBlocks(input: {
  name: string;
  photo?: string | null;
  memberId?: string | null;
  lines: string[];
  details: { label: string; value: string; link?: string }[];
  history: { term: TermResult["term"]; row: TermRow }[];
  followUp: WeeklyFollowUp | null;
  events: MemberEvent[];
  year: number;
  current?: boolean;
}): WeeklyBlock[] {
  const latest = input.history[0] ?? null;
  const blocks: WeeklyBlock[] = [
    {
      type: "memberHeader",
      name: input.name,
      photo: input.photo ?? null,
      memberId: input.memberId ?? null,
      lines: input.lines,
      category: latest ? pill(latest.row.category) : undefined,
      reason: latest
        ? [
            `${latest.term.label}: ${latest.row.attended}/${latest.row.held} (${pctText(latest.row.pct)})`,
            lastCame(latest.row, input.year),
            ...(input.followUp ? [input.followUp.reason] : []),
          ].join("\n")
        : undefined,
    },
  ];
  if (input.details.length) blocks.push({ type: "keyValues", title: "Details", rows: input.details });
  if (input.history.length) {
    blocks.push({
      type: "termHistory",
      title: `Weeklies by ${termWord(latest.term.system)}`,
      rows: input.history.map(({ term, row }) => ({
        key: term.key,
        label: term.label,
        primary: `${row.attended}/${row.held} (${pctText(row.pct)})`,
        category: pill(row.category),
      })),
    });
    blocks.push({
      type: "weekGrid",
      title: latest.term.label,
      subtitle: input.current ? `Weeklies attended this ${termWord(latest.term.system)}` : "Weeklies attended",
      weeks: weekLabels(latest.term.weeklies).map((label, i) => ({
        label,
        came: latest.row.indexes.includes(i),
      })),
    });
  }
  blocks.push({
    type: "eventList",
    title: "Events attended",
    rows: input.events.map((e) => ({
      title: e.name,
      subtitle: `${dateText(e.at, input.year)} at ${e.campuses}`,
      tag: e.weekly ? "Weekly" : undefined,
    })),
    emptyText: "No events yet.",
  });
  return blocks;
}

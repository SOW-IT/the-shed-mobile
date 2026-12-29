import { MEMBER } from "./flow";
import { ALUMNI } from "./memberRole";

type JourneyStep = { from: number | null; to: number | null; label: string };

type Journey = {
  joined: number | null;
  roles: readonly { year: number; label: string }[];
  alumni: { year: number | null } | null;
};

const roleSteps = (roles: Journey["roles"]): JourneyStep[] => {
  const steps: { from: number; to: number; label: string }[] = [];
  for (const { year, label } of [...roles].sort((a, b) => a.year - b.year)) {
    const running = steps.find((step) => step.label === label && step.to >= year - 1);
    if (running) running.to = year;
    else steps.push({ from: year, to: year, label });
  }
  return steps;
};

export const journeyOf = ({ joined, roles, alumni }: Journey): JourneyStep[] => {
  const served = roleSteps(roles);
  const firstRole = served[0]?.from ?? null;
  const cameFirst = joined !== null && (firstRole === null || joined < firstRole);
  const until = firstRole ?? alumni?.year ?? null;
  return [
    ...(cameFirst ? [{ from: joined, to: until === null ? null : Math.max(joined, until - 1), label: MEMBER }] : []),
    ...served,
    ...(alumni ? [{ from: alumni.year, to: null, label: ALUMNI }] : []),
  ];
};

export const journeyYears = ({ from, to }: Pick<JourneyStep, "from" | "to">): string => {
  if (from === null) return "";
  if (to === null) return `Since ${from}`;
  return from === to ? `${from}` : `${from} to ${to}`;
};

export const attendanceByYear = (events: readonly { year: number; weekly: boolean }[]) => {
  const years = new Map<number, { year: number; weeklies: number; others: number }>();
  for (const { year, weekly } of events) {
    const row = years.get(year) ?? { year, weeklies: 0, others: 0 };
    if (weekly) row.weeklies += 1;
    else row.others += 1;
    years.set(year, row);
  }
  return [...years.values()].sort((a, b) => b.year - a.year);
};

const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export const attendanceLine = ({ weeklies, others }: { weeklies: number; others: number }): string =>
  [
    ...(weeklies > 0 ? [counted(weeklies, "weekly", "weeklies")] : []),
    ...(others > 0 ? [counted(others, "event", "events")] : []),
  ].join(", ") || "Nothing yet";

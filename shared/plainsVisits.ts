export type Visit = { visit: number; batch: number; map: string; at: number };
export type VisitSaved = Pick<Visit, "visit" | "batch">;

export const VISITS_KEPT = 8;

export const newestVisit = (visits: readonly Visit[]) => visits[visits.length - 1]?.visit;

export const overtaken = (visits: readonly Visit[], visit: number) => visits.some((v) => v.visit > visit && v.batch > 0);

export const admitVisit = (visits: readonly Visit[] | undefined, map: string, now: number) => {
  const kept = visits ?? [];
  const visit = (newestVisit(kept) ?? 0) + 1;
  return { visit, visits: [...kept, { visit, batch: 0, map, at: now }].slice(-VISITS_KEPT) };
};

export const visitSaved = (visits: readonly Visit[], visit: number, batch: number) => visits.map((v) => (v.visit === visit ? { ...v, batch } : v));

export const savedUpTo = (sent: { visit?: number }, joined: { batch: number; visits?: readonly VisitSaved[] }) =>
  sent.visit === undefined ? joined.batch : (joined.visits?.find((v) => v.visit === sent.visit)?.batch ?? Number.POSITIVE_INFINITY);

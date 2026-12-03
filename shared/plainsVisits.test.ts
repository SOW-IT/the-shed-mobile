import { describe, expect, test } from "vitest";
import { admitVisit, newestVisit, overtaken, savedUpTo, visitSaved, VISITS_KEPT } from "./plainsVisits";

describe("Plains visits", () => {
  test("each admission gets the next visit number, starting at 1, and only the newest few are kept", () => {
    const first = admitVisit(undefined, "plains1", 10);
    expect(first).toEqual({ visit: 1, visits: [{ visit: 1, batch: 0, map: "plains1", at: 10 }] });
    let visits = first.visits;
    for (let i = 0; i < VISITS_KEPT + 2; i++) visits = admitVisit(visits, "plains2", 20 + i).visits;
    expect(visits).toHaveLength(VISITS_KEPT);
    expect(visits[0].visit).toBe(4);
    expect(newestVisit(visits)).toBe(VISITS_KEPT + 3);
    expect(newestVisit([])).toBeUndefined();
  });

  test("a visit is overtaken only by a newer one that has saved", () => {
    const { visits } = admitVisit(admitVisit(undefined, "plains1", 1).visits, "plains1", 2);
    expect(overtaken(visits, 1)).toBe(false);
    expect(overtaken(visitSaved(visits, 2, 1), 1)).toBe(true);
    expect(overtaken(visitSaved(visits, 1, 1), 2)).toBe(false);
  });

  test("a save moves only its own visit's batch", () => {
    const { visits } = admitVisit(admitVisit(undefined, "plains1", 1).visits, "plains1", 2);
    expect(visitSaved(visits, 1, 4).map((v) => v.batch)).toEqual([4, 0]);
  });

  test("what Convex already has of a queued claim follows its visit, or the profile's batch for a claim with none", () => {
    const joined = { batch: 7, visits: [{ visit: 3, batch: 2 }] };
    expect(savedUpTo({}, joined)).toBe(7);
    expect(savedUpTo({ visit: 3 }, joined)).toBe(2);
    expect(savedUpTo({ visit: 1 }, joined)).toBe(Number.POSITIVE_INFINITY);
    expect(savedUpTo({ visit: 1 }, { batch: 7 })).toBe(Number.POSITIVE_INFINITY);
  });
});

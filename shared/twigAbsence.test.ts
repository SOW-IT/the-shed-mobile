import { describe, expect, test } from "vitest";
import {
  absenceDayLabel,
  absenceProblem,
  isFlaggedTwig,
  isFlaggedTwigDay,
  isMonday,
  nextMondays,
  twigAttendance,
} from "./twigAbsence";

describe("TWIG absence rules", () => {
  test("flagging starts with the first Sydney day of 2027", () => {
    expect(isFlaggedTwigDay("2026-12-31")).toBe(false);
    expect(isFlaggedTwigDay("2027-01-01")).toBe(true);
    // 31 Dec 2026, 11:30pm UTC is already 1 Jan 2027 in Sydney.
    expect(isFlaggedTwig(Date.UTC(2026, 11, 31, 23, 30))).toBe(true);
    expect(isFlaggedTwig(Date.UTC(2026, 11, 31, 12, 30))).toBe(false);
  });

  test("the form offers the coming Mondays, today included when it is one", () => {
    expect(nextMondays("2027-01-20", 3)).toEqual(["2027-01-25", "2027-02-01", "2027-02-08"]);
    expect(nextMondays("2027-01-25", 2)).toEqual(["2027-01-25", "2027-02-01"]);
    expect(nextMondays("2027-01-24", 1)).toEqual(["2027-01-25"]);
  });

  test("a request needs a day in range and a reason", () => {
    const today = "2027-01-20";
    expect(absenceProblem({ day: "2027-02-01", reason: "Exam" }, today)).toBeNull();
    expect(absenceProblem({ day: "2027-02-30", reason: "Exam" }, today)).toMatch(/Pick/);
    expect(absenceProblem({ day: "2027-02-01", reason: " " }, today)).toMatch(/Say why/);
    expect(absenceProblem({ day: "2026-11-01", reason: "Sick" }, today)).toMatch(/60 days/);
    expect(absenceProblem({ day: "2028-03-01", reason: "Trip" }, today)).toMatch(/next year/);
    expect(absenceProblem({ day: "2027-02-01", reason: "x".repeat(1001) }, today)).toMatch(/under 1000/);
    expect(absenceDayLabel("2027-02-01")).toBe("Mon 1 Feb 2027");
    expect(isMonday("2027-02-01")).toBe(true);
    expect(isMonday("2027-02-02")).toBe(false);
  });

  test("each leader at a held TWIG came, was on leave, is pending, or was absent", () => {
    const roster = ["a", "b", "c", "d", "e"].map((k) => ({ key: k, email: `${k}@sow.org.au` }));
    const event = { id: "e1", name: "TWIG", at: Date.UTC(2027, 1, 1, 8), end: Date.UTC(2027, 1, 1, 10), people: ["a", "x"] };
    const requests = [
      { email: "b@sow.org.au", status: "APPROVED" as const, at: 1 },
      { email: "c@sow.org.au", status: "PENDING" as const, at: 1 },
      { email: "d@sow.org.au", status: "APPROVED" as const, at: 1 },
      { email: "d@sow.org.au", status: "DECLINED" as const, at: 2 },
    ];
    const during = twigAttendance({ event, roster, requests, now: event.end - 1 });
    expect(during.came).toBe(1);
    expect(during.absences.map((a) => [a.key, a.kind])).toEqual([
      ["b", "leave"],
      ["c", "pending"],
      ["d", "noted"],
      ["e", "noted"],
    ]);
    expect(during.absences.map((a) => a.reason)).toEqual(["Approved leave", "Leave pending", "Leave declined", "Absent"]);
    const after = twigAttendance({ event, roster, requests, now: event.end });
    expect(after.absences.map((a) => [a.key, a.kind])).toEqual([
      ["b", "leave"],
      ["c", "flagged"],
      ["d", "flagged"],
      ["e", "flagged"],
    ]);
    const before2027 = twigAttendance({ event: { ...event, at: Date.UTC(2026, 10, 2, 8) }, roster, requests: [], now: event.end });
    expect(before2027.flagged).toBe(false);
    expect(new Set(before2027.absences.map((a) => a.kind))).toEqual(new Set(["noted"]));
  });
});

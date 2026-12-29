import { describe, expect, it } from "vitest";
import { attendanceByYear, attendanceLine, journeyOf, journeyYears } from "./memberJourney";

const shown = (journey: Parameters<typeof journeyOf>[0]) => journeyOf(journey).map((step) => [journeyYears(step), step.label]);

describe("someone's time at SOW", () => {
  it("runs from member to leader to alumni", () => {
    expect(
      shown({
        joined: 2024,
        roles: [{ year: 2027, label: "President" }, { year: 2026, label: "Student Leader" }],
        alumni: { year: 2028 },
      })
    ).toEqual([
      ["2024 to 2025", "Member"],
      ["2026", "Student Leader"],
      ["2027", "President"],
      ["Since 2028", "Alumni"],
    ]);
  });

  it("joins years in one role, and splits them when there was a gap", () => {
    const roles = [2023, 2024, 2026].map((year) => ({ year, label: "Staff" }));
    expect(shown({ joined: null, roles, alumni: null })).toEqual([["2023 to 2024", "Staff"], ["2026", "Staff"]]);
  });

  it("is only a member until something else happens", () => {
    expect(shown({ joined: 2025, roles: [], alumni: null })).toEqual([["Since 2025", "Member"]]);
    expect(shown({ joined: 2025, roles: [], alumni: { year: 2025 } })).toEqual([["2025", "Member"], ["Since 2025", "Alumni"]]);
  });

  it("starts with the role of someone who served from the start", () => {
    expect(shown({ joined: 2026, roles: [{ year: 2026, label: "Staff" }], alumni: null })).toEqual([["2026", "Staff"]]);
  });

  it("shows no year for alumni marked before the year was kept, and nothing for nobody", () => {
    expect(shown({ joined: null, roles: [], alumni: { year: null } })).toEqual([["", "Alumni"]]);
    expect(shown({ joined: null, roles: [], alumni: null })).toEqual([]);
  });
});

describe("attendance", () => {
  it("is counted by year, newest first, weeklies apart", () => {
    const events = [{ year: 2025, weekly: true }, { year: 2026, weekly: true }, { year: 2026, weekly: false }, { year: 2026, weekly: true }];
    expect(attendanceByYear(events)).toEqual([{ year: 2026, weeklies: 2, others: 1 }, { year: 2025, weeklies: 1, others: 0 }]);
  });

  it("reads as a line", () => {
    expect(attendanceLine({ weeklies: 1, others: 2 })).toBe("1 weekly, 2 events");
    expect(attendanceLine({ weeklies: 2, others: 0 })).toBe("2 weeklies");
    expect(attendanceLine({ weeklies: 0, others: 0 })).toBe("Nothing yet");
  });
});

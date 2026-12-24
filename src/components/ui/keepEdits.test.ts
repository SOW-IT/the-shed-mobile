import { describe, expect, test } from "vitest";
import { keepEdit, keepRecordEdits } from "./keepEdits";

describe("a form whose saved values arrive again", () => {
  test("keeps what was typed when the same values come back", () => {
    expect(keepEdit("ann@example.com", "", "")).toBe("ann@example.com");
  });

  test("takes someone else's change to a field that wasn't touched", () => {
    expect(keepEdit("Ann Lee", "Ann Lee", "Anne Lee")).toBe("Anne Lee");
  });

  test("keeps a field that was cleared on purpose", () => {
    expect(keepEdit("", "old@example.com", "old@example.com")).toBe("");
  });

  test("keeps each changed answer and takes the rest", () => {
    const loaded = { year: "1", campus: "usyd", gender: "f" };
    const typed = { year: "2", campus: "usyd", gender: "f", notes: "new" };
    const latest = { year: "1", campus: "unsw", role: "visitor" };
    expect(keepRecordEdits(typed, loaded, latest)).toEqual({ year: "2", campus: "unsw", notes: "new", role: "visitor" });
  });

  test("an answer that was cleared stays cleared", () => {
    expect(keepRecordEdits({}, { year: "1" }, { year: "1" })).toEqual({});
  });
});

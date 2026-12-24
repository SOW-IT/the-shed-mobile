import { describe, expect, test } from "vitest";
import { changedRows, clashNote, editClashes, keepEdit, keepListEdits, keepRecordEdits } from "./keepEdits";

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

describe("a value both people changed", () => {
  test("clashes only when both changed it, and to different things", () => {
    expect(editClashes("mine", "old", "theirs")).toBe(true);
    expect(editClashes("mine", "old", "old")).toBe(false);
    expect(editClashes("old", "old", "theirs")).toBe(false);
    expect(editClashes("same", "old", "same")).toBe(false);
  });

  test("the warning names every one", () => {
    expect(clashNote([])).toBeNull();
    expect(clashNote(["name", "email"])).toBe(
      "Someone else also changed name and email. If you save, yours replaces theirs."
    );
  });
});

describe("an edited list whose saved rows arrive again", () => {
  type Row = {
    id?: string;
    draftKey?: string;
    name: string;
    colour?: string;
    groups?: string[];
    values?: Record<string, string>;
  };
  const same = (a: Row, b: Row) => JSON.stringify(a) === JSON.stringify(b);
  const a: Row = { id: "a", name: "A", colour: "red" };
  const b: Row = { id: "b", name: "B", colour: "blue" };
  const c: Row = { id: "c", name: "C", colour: "green" };
  const mine: Row = { draftKey: "new-1", name: "Mine" };
  const keep = (draft: Row[], latest: Row[], loaded = [a, b]) => keepListEdits(draft, loaded, latest, same);
  const names = (rows: Row[]) => rows.map((row) => row.name).join(" ");

  test("keeps my edits and takes theirs to another row, and to the same row", () => {
    const { rows, clashed } = keep([a, { ...b, colour: "pink" }], [{ ...a, name: "A2" }, { ...b, name: "B2" }]);
    expect(rows).toEqual([
      { id: "a", name: "A2", colour: "red" },
      { id: "b", name: "B2", colour: "pink" },
    ]);
    expect(clashed).toEqual([]);
  });

  test("says which row both changed, and keeps mine", () => {
    const { rows, clashed } = keep([a, { ...b, name: "Mine" }], [a, { ...b, name: "Theirs" }]);
    expect(rows[1].name).toBe("Mine");
    expect(clashed).toEqual(["b"]);
  });

  test("an edit undone by hand after their save doesn't undo it", () => {
    const theirs = [{ ...a, name: "A2" }, b];
    const { rows } = keep([a, { ...b, colour: "pink" }], theirs);
    const undone = rows.map((row) => (row.id === "b" ? { ...row, colour: "blue" } : row));
    expect(undone).toEqual(theirs);
    const later = [{ ...a, name: "A2" }, { ...b, colour: "teal" }];
    expect(keep(undone, later, theirs).rows).toEqual(later);
  });

  test("their new row appears and their deleted one goes, though I edited it", () => {
    expect(keep([{ ...a, colour: "pink" }, { ...b, colour: "pink" }], [b, c]).rows).toEqual([
      { ...b, colour: "pink" },
      c,
    ]);
    expect(names(keep([b, a], [b]).rows)).toBe("B");
  });

  test("a row I deleted stays deleted, and one I added stays last", () => {
    expect(names(keep([b, mine], [a, b, c]).rows)).toBe("B C Mine");
  });

  test("takes their order, unless I moved something", () => {
    expect(names(keep([a, { ...b, colour: "pink" }], [b, a]).rows)).toBe("B A");
    expect(names(keep([b, a], [a, b, c]).rows)).toBe("B A C");
    expect(names(keep([a, mine, b], [a, b, c]).rows)).toBe("A Mine B C");
  });

  test("a row I just saved isn't shown twice when it comes back", () => {
    expect(names(keep([a, b, mine], [a, b, { id: "m", name: "Mine" }]).rows)).toBe("A B Mine");
  });

  test("ticks made in another order aren't a change", () => {
    const loaded = [{ ...a, groups: ["x", "y"] }];
    const latest = [{ ...a, groups: ["x"] }];
    expect(keep([{ ...a, groups: ["y", "x"] }], latest, loaded)).toEqual({ rows: latest, clashed: [] });
  });

  test("options added by both keep theirs under its number, and mine moves on", () => {
    const options = (values: Record<string, string>): Row[] => [{ id: "f", name: "Role", values }];
    const { rows, clashed } = keep(
      options({ 1: "One", 2: "Two", 3: "Mine" }),
      options({ 1: "First", 2: "Two", 3: "Theirs" }),
      options({ 1: "One", 2: "Two" })
    );
    expect(rows[0].values).toEqual({ 1: "First", 2: "Two", 3: "Theirs", 4: "Mine" });
    expect(clashed).toEqual([]);
  });

  test("an option renamed by both is a clash", () => {
    const options = (one: string): Row[] => [{ id: "f", name: "Role", values: { 1: one } }];
    expect(keep(options("Mine"), options("Theirs"), options("One"))).toEqual({ rows: options("Mine"), clashed: ["f"] });
  });

  test("a save sends the rows I changed or added, and leaves the rest as they are", () => {
    expect(changedRows([a, { ...b, colour: "pink" }, mine], [a, b, c], same)).toEqual([{ ...b, colour: "pink" }, mine]);
    expect(changedRows([b, a], [a, b], same)).toEqual([]);
  });
});

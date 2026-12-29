import { describe, expect, it } from "vitest";
import type { Id } from "../convex/_generated/dataModel";
import {
  bibleGatewayUrl,
  cleanStudyParts,
  cleanStudySummary,
  cleanStudyTag,
  cleanStudyTitle,
  emptyStudyBlock,
  emptyStudyPart,
  partName,
  STUDY_LIMITS,
  type StudyBlock,
  studyMatches,
  type StudyPart,
  studyShape,
  studyShapeLine,
  whyNotPublish,
  whyNotSave,
} from "./studies";

const file = (name: string) => ({ storageId: "file" as Id<"_storage">, name });
const part = (id: string, blocks: StudyBlock[], over: Partial<StudyPart> = {}): StudyPart => ({ ...emptyStudyPart(id), blocks, ...over });
const question = (id: string, text = "Why?"): StudyBlock => ({ type: "question", id, text });

describe("tidying a study", () => {
  it("trims words, drops sections left empty and names unnamed files", () => {
    const parts = [
      part("a", [{ type: "text", id: "1", text: "  Read this. " }, emptyStudyBlock("question", "2"), { type: "passage", id: "3", reference: " John 15:1-17 " }], {
        title: " Vine ",
        files: [file(" ")],
      }),
    ];
    expect(cleanStudyParts(parts)).toEqual([
      {
        id: "a",
        title: "Vine",
        blocks: [{ type: "text", id: "1", text: "Read this." }, { type: "passage", id: "3", reference: "John 15:1-17" }],
        files: [{ storageId: "file", name: "Handout.pdf" }],
      },
    ]);
    expect(cleanStudyParts([part("a", [emptyStudyBlock("passage", "1")])])[0].blocks).toEqual([]);
    expect([cleanStudyTitle(" John "), cleanStudySummary(" x "), cleanStudyTag("  New   life ")]).toEqual(["John", "x", "New life"]);
  });

  it("refuses what is too long, too many or missing", () => {
    expect(() => cleanStudyTitle("  ")).toThrow(/title/);
    expect(() => cleanStudyTitle("x".repeat(STUDY_LIMITS.title + 1))).toThrow(/at most 100/);
    expect(() => cleanStudyTag(" ")).toThrow(/name for the tag/);
    expect(() => cleanStudyParts([part("a", [question("1", "x".repeat(STUDY_LIMITS.question + 1))])])).toThrow(/A question can be at most/);
    expect(() => cleanStudyParts(Array.from({ length: STUDY_LIMITS.parts + 1 }, (_, n) => part(`${n}`, [])))).toThrow(/at most 30 parts/);
    expect(() => cleanStudyParts([part("a", Array.from({ length: STUDY_LIMITS.blocks + 1 }, (_, n) => question(`${n}`)))])).toThrow(/60 sections/);
    expect(() => cleanStudyParts([part("a", [], { files: Array.from({ length: STUDY_LIMITS.files + 1 }, () => file("a.pdf")) })])).toThrow(/5 PDFs/);
  });

  it("refuses two parts or two sections with one id, which notes are kept by", () => {
    expect(() => cleanStudyParts([part("a", []), part("a", [])])).toThrow(/layout/);
    expect(() => cleanStudyParts([part("a", [question("1")]), part("b", [question("1")])])).toThrow(/layout/);
    expect(() => cleanStudyParts([part("", [])])).toThrow(/layout/);
  });
});

describe("a study", () => {
  it("can be published once every part has something in it", () => {
    expect(whyNotPublish([])).toMatch(/Add a part/);
    expect(whyNotPublish([part("a", [question("1")]), part("b", [])])).toMatch(/Part 2 has nothing/);
    expect(whyNotPublish([part("a", [question("1")]), part("b", [], { files: [file("a.pdf")] })])).toBeNull();
  });

  it("can't be emptied once groups may have it", () => {
    expect(whyNotSave([])).toMatch(/at least one part/);
    expect(whyNotSave([part("a", [question("1")]), part("b", [])])).toMatch(/Part 2 has nothing in it. Groups/);
    expect(whyNotSave([part("a", [question("1")])])).toBeNull();
  });

  it("can't be longer than one saved record holds", () => {
    const long = Array.from({ length: 40 }, (_, n): StudyBlock => ({ type: "text", id: `t${n}`, text: "\u201c".repeat(8000) }));
    expect(() => cleanStudyParts([part("a", long)])).toThrow(/too long to save/);
  });

  it("says how long it is", () => {
    expect(studyShapeLine(studyShape([part("a", [question("1"), question("2")]), part("b", [])]))).toBe("2 parts, 2 questions");
    expect(studyShapeLine(studyShape([part("a", [question("1")])]))).toBe("1 part, 1 question");
    expect(studyShapeLine(studyShape([]))).toBe("0 parts");
    expect([partName({ title: "Vine" }, 0), partName({ title: "" }, 1)]).toEqual(["Part 1: Vine", "Part 2"]);
  });

  it("opens a passage to read", () => {
    expect(bibleGatewayUrl("John 15:1-17; Psalm 23")).toBe("https://www.biblegateway.com/passage/?search=John%2015%3A1-17%3B%20Psalm%2023&version=ESV");
  });

  it("is found by any of its words, and by tag", () => {
    const study = { title: "The Vine", summary: "Abiding in Christ", tags: [{ name: "John" }], tagIds: ["t1"] };
    expect(studyMatches(study, "", null)).toBe(true);
    expect(studyMatches(study, "john abiding", "t1")).toBe(true);
    expect(studyMatches(study, "romans", null)).toBe(false);
    expect(studyMatches(study, "vine", "t2")).toBe(false);
  });
});

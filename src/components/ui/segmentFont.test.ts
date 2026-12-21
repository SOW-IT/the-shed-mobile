import { describe, expect, test } from "vitest";
import { SEGMENT_FONT, segmentFont } from "./segmentFont";

const labels = (...words: string[]) => words.map((label) => ({ label }));
const structure = labels("Roles", "Divisions", "Departments", "Universities");

describe("segmentFont", () => {
  test("labels with room keep their full size", () => {
    expect(segmentFont(labels("Month", "Week"), 160)).toBe(SEGMENT_FONT);
  });

  test("the longest label sets one smaller size for the row, and fits at it", () => {
    const size = segmentFont(structure, 76);
    expect(size).toBeLessThan(SEGMENT_FONT);
    expect(size).toBeGreaterThan(10);
    expect("Universities".length * 0.6 * size).toBeLessThanOrEqual(76);
  });

  test("never drawn under 10, however tight", () => {
    expect(segmentFont(structure, 20)).toBe(10);
    expect(segmentFont(structure, 20, 2) * 2).toBe(10);
  });

  test("a count beside a label takes its room from that label", () => {
    const plain = segmentFont(labels("Ongoing", "Completed"), 80);
    expect(plain).toBe(SEGMENT_FONT);
    expect(segmentFont([{ label: "Ongoing" }, { label: "Completed", badge: 3 }], 80)).toBeLessThan(plain);
    const both = [{ label: "Completed", badge: 3, messageBadge: 12 }];
    expect(segmentFont(both, 110)).toBeLessThan(segmentFont([{ label: "Completed", badge: 3 }], 110));
  });

  test("larger phone text still fits as drawn, and isn't shrunk when it has room", () => {
    const scale = 1.5;
    expect("Universities".length * 0.6 * segmentFont(structure, 100, scale) * scale).toBeLessThanOrEqual(100.001);
    expect(segmentFont(labels("Month", "Week"), 160, scale)).toBe(SEGMENT_FONT);
  });

  test("before the row is measured, or with nothing to fit, the size is the full one", () => {
    expect(segmentFont(structure, 0)).toBe(SEGMENT_FONT);
    expect(segmentFont(structure, -14)).toBe(SEGMENT_FONT);
    expect(segmentFont([], 80)).toBe(SEGMENT_FONT);
    expect(segmentFont(labels("", ""), 80)).toBe(SEGMENT_FONT);
  });
});

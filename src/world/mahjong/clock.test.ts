import { describe, expect, test } from "vitest";
import { nextDeadline } from "./clock";

describe("nextDeadline", () => {
  test("is the earliest deadline still to come", () => {
    expect(nextDeadline([5_000, undefined, 3_000, 9_000], 2_000)).toBe(3_000);
  });

  test("skips deadlines already passed, and the one at now", () => {
    expect(nextDeadline([1_000, 2_000, 4_000], 2_000)).toBe(4_000);
  });

  test("is null when nothing is left to wait for", () => {
    expect(nextDeadline([undefined, 1_000], 2_000)).toBeNull();
    expect(nextDeadline([], 2_000)).toBeNull();
  });
});

import { expect, test } from "vitest";

// KNOWN-BAD (ci-speed): throwaway failing test so `ci` must fail; reverted next commit.
test("ci-speed known-bad", () => {
  expect(1).toBe(2);
});

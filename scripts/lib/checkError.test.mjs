import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { failureLine } from "./checkError.mjs";

const ESC = String.fromCharCode(27);
// A TimeoutError as Playwright 1.64 throws it (captured from a locator.waitFor
// that timed out): the colours, the call log and a stack that ends in the check.
const timeout = (call, waiting, frames) => {
  const message = `${call}: Timeout 30000ms exceeded.\nCall log:\n${ESC}[2m  - ${waiting}${ESC}[22m\n`;
  const error = new Error(message);
  error.name = "TimeoutError";
  error.stack = `${message}\n${frames.map((frame) => `    at ${frame}`).join("\n")}`;
  return error;
};

describe("failureLine", () => {
  test("names the wait that timed out and the check's line", () => {
    const error = timeout("locator.waitFor", "waiting for getByTestId('world-knock').first() to be visible", [
      "/home/runner/work/the-shed-mobile/the-shed-mobile/scripts/verify/checks/person-card.web.mjs:142:14",
    ]);
    expect(failureLine(error)).toBe(
      "TimeoutError: locator.waitFor: Timeout 30000ms exceeded. (waiting for getByTestId('world-knock').first() to be visible, at person-card.web.mjs:142)"
    );
  });

  test("takes the check's frame, not a helper's in scripts/lib", () => {
    const error = timeout("locator.click", "waiting for locator('[data-testid=\"x\"]')", [
      "pauseClock (/repo/scripts/lib/pageClock.mjs:20:5)",
      "async file:///repo/scripts/verify/checks/slicer.web.mjs:88:3",
    ]);
    expect(failureLine(error)).toBe(`TimeoutError: locator.click: Timeout 30000ms exceeded. (waiting for locator('[data-testid="x"]'), at slicer.web.mjs:88)`);
  });

  test("a waitForFunction has no call log: the line says which one", () => {
    const error = new Error("page.waitForFunction: Timeout 500ms exceeded.");
    error.name = "TimeoutError";
    error.stack = "page.waitForFunction: Timeout 500ms exceeded.\n    at /repo/scripts/verify/checks/world-nap.web.mjs:104:8";
    expect(failureLine(error)).toBe("TimeoutError: page.waitForFunction: Timeout 500ms exceeded. (at world-nap.web.mjs:104)");
  });

  test("anything else is its first line, as before", () => {
    expect(failureLine(new Error("the arcade didn't open\nmore"))).toMatch(/^Error: the arcade didn't open( \(at .+\))?$/);
    expect(failureLine("plain words")).toBe("plain words");
    expect(failureLine(undefined)).toBe("undefined");
  });

  test("a page error's stack in the app bundle adds nothing", () => {
    const error = new Error("Cannot read properties of undefined (reading 'x')");
    error.stack = "TypeError: Cannot read properties of undefined (reading 'x')\n    at http://localhost:8082/_expo/static/js/web/entry.js:1:2";
    expect(failureLine(error)).toBe("Error: Cannot read properties of undefined (reading 'x')");
  });
});

// Every web check reports a thrown step through failureLine. Cutting the
// error to its first line drops the call log that says what timed out.
describe("the web checks", () => {
  const CHECKS = new URL("../verify/checks/", import.meta.url);
  const files = readdirSync(CHECKS).filter((name) => name.endsWith(".web.mjs"));
  test.each(files)("%s doesn't cut an error to its first line itself", (name) => {
    const source = readFileSync(new URL(name, CHECKS), "utf8");
    expect(source).not.toMatch(/(String\(\w+\)|\w+\.message)\.split\("\\n"\)\[0\]/);
  });
});

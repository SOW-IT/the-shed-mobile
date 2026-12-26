import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const CHECKS = join(import.meta.dirname, "../verify/checks");
const stepsOf = (file) => [...readFileSync(join(CHECKS, file), "utf8").matchAll(/^- (?:openLink: "theshedmobile:\/\/([^"?]*)|(tapOn))/gm)].map(([, path, tap]) => tap ?? path);
const opensGameAfterList = (steps) => /^games\/(?!leaderboard|cafe|golf)/.test(steps[steps.indexOf("games") + 1] ?? "");

test("a check that opens the Games list and then a game, both by link, starts from a tab, or Back can skip the list", () => {
  const files = readdirSync(CHECKS).filter((file) => file.endsWith(".ios.yaml"));
  const checks = files.map((file) => ({ file, steps: stepsOf(file) })).filter(({ steps }) => steps.includes("games") && opensGameAfterList(steps));
  expect(checks.map(({ file }) => file)).toContain("slicer.ios.yaml");
  expect(checks.filter(({ steps }) => steps[0] !== "org").map(({ file }) => file)).toEqual([]);
});

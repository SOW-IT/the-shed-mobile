import { globSync, readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { ANCHOR } from "./anchor";

const PLAINS = new URL("../world/plains/", import.meta.url);
const SOURCES = [
  { file: "Person.tsx", url: new URL("../world/Person.tsx", import.meta.url) },
  ...readdirSync(PLAINS)
    .filter((file) => file.endsWith(".tsx") && !file.includes(".test."))
    .map((file) => ({ file, url: new URL(file, PLAINS) })),
];
const SIZED_BY_WHAT_IS_IN_THEM = ["PlainsView.tsx minimapRow", "Mood.tsx over"];
const AT_NOUGHT = /(\w+): \{ position: "absolute", left: 0, top: -?\d+(?:, isolation: "isolate")? \}/g;
const EMPTY = /(\w+): \{ position: "absolute", width: 0, height: 0 \}|style=\{\[styles\.\w+, \{[^}]*width: 0, height: 0[^}]*\}/g;

test("an anchor has a size: iOS draws a view of no size through the clip of whatever view it was before, so what it holds can vanish", () => {
  expect(Math.min(ANCHOR.width, ANCHOR.height)).toBeGreaterThanOrEqual(1);
  expect(ANCHOR.transformOrigin).toBe("0px 0px");
});

test("nothing in The Plains or a person is held in a view of no size: use ANCHOR", () => {
  const unsized = SOURCES.flatMap(({ file, url }) => {
    const source = readFileSync(url, "utf8");
    return [...source.matchAll(AT_NOUGHT), ...source.matchAll(EMPTY)].map(([found, name]) => `${file} ${name ?? found}`);
  });
  expect(unsized.filter((found) => !SIZED_BY_WHAT_IS_IN_THEM.includes(found))).toEqual([]);
});

const SRC = new URL("../", import.meta.url);
const HOLDS_ONLY_ITS_OWN_BORDER_OR_NOTHING = /border(?:Left|Right|Top|Bottom)|overflow: "hidden"/;

test("no screen or game holds things in a style of no size either", () => {
  const files = globSync("**/*.tsx", { cwd: SRC }).filter((file) => !file.includes(".test."));
  expect(files.length).toBeGreaterThan(300);
  const unsized = files.flatMap((file) =>
    readFileSync(new URL(file, SRC), "utf8")
      .split("\n")
      .filter((line) => /position: "absolute"/.test(line) && /(?<!Offset: \{ )width: 0, height: 0/.test(line) && !HOLDS_ONLY_ITS_OWN_BORDER_OR_NOTHING.test(line))
      .map((line) => `${file}: ${line.trim()}`),
  );
  expect(unsized).toEqual([]);
});

import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { ANCHOR } from "./anchor";

const PLAINS = new URL("./plains/", import.meta.url);
const SOURCES = [
  { file: "Person.tsx", url: new URL("./Person.tsx", import.meta.url) },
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

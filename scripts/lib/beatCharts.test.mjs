import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { renderCharts } from "../beat-charts.mjs";

test("Beat's notes are the ones its songs' scores make: run node scripts/beat-charts.mjs after changing a score", () => {
  expect(readFileSync(new URL("../../src/lib/games/beatCharts.ts", import.meta.url), "utf8")).toBe(renderCharts());
}, 60_000);

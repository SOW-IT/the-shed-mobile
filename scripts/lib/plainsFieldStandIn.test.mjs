import { describe, expect, test } from "vitest";
import { LAYOUTS } from "../../docs/plains/plans/map-layouts/layouts.mjs";
import { PLAINS } from "../../shared/plains";
import { STAND_IN_LOOKS, standInSvg } from "./plainsFieldStandIn.mjs";

const TERRACES = ["terraces1", "terraces2", "terraces3", "terraces4"];
const drawingOf = (map) => LAYOUTS.find((layout) => layout.id === map);

describe("the stand-in fields", () => {
  test("The Terraces have none: a stand-in would go over their painted ground, with their walls left out (CodeRabbit on #1090)", () => {
    for (const map of TERRACES) {
      expect(STAND_IN_LOOKS[map], map).toBeUndefined();
      expect(() => standInSvg(PLAINS[map], drawingOf(map), STAND_IN_LOOKS.forest1), map).toThrow(/no stand-in for a/);
    }
  });

  test("every map with a look can still be drawn", () => {
    for (const [map, look] of Object.entries(STAND_IN_LOOKS)) if (drawingOf(map)) expect(standInSvg(PLAINS[map], drawingOf(map), look).svg, map).toContain("<svg");
  });
});

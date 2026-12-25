// The layout check is in two halves (plainsMapLayoutsCheck.mjs), so a map could be left out of both.
import { describe, expect, test } from "vitest";
import { LAYOUTS } from "../../docs/plains/plans/map-layouts/layouts.mjs";
import { isClosed } from "../../shared/closedPlaces";
import { PLAINS } from "../../shared/plains";
import { FAR_MAPS, NEAR_MAPS } from "./plainsMapLayoutsCheck.mjs";

describe("plains-map-layouts' two halves", () => {
  test("every redrawn map is in exactly one", () => {
    // The Plains 1's drawing is the field it had before: it was never redrawn.
    // The check teleports to each map, and nobody can to one that isn't open yet.
    const redrawn = LAYOUTS.map(({ id }) => id).filter((id) => id !== "plains1" && !isClosed(id));
    expect([...NEAR_MAPS, ...FAR_MAPS].map(({ map }) => map).sort()).toEqual(redrawn.sort());
  });

  test("neither has more than half the maps and one", () => {
    expect(Math.abs(NEAR_MAPS.length - FAR_MAPS.length)).toBeLessThanOrEqual(1);
  });

  test.each([...NEAR_MAPS, ...FAR_MAPS])("$title has its name and block count", ({ map, title, blocks }) => {
    expect(PLAINS[map].title).toBe(title);
    expect(PLAINS[map].layout.blocks).toHaveLength(blocks);
  });
});

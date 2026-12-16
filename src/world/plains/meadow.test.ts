import { expect, test } from "vitest";
import { artOf, hasMeadow, PLAINS, type PlainsMap } from "../../../shared/plains";
import { plantsOn } from "./meadow";

test("the ground painter and swaying plants get the same positions in every meadow", () => {
  for (const map of (Object.keys(PLAINS) as PlainsMap[]).filter(hasMeadow)) {
    const art = artOf(map);
    const plants = plantsOn(art);
    expect(plantsOn(art)).toEqual(plants);
    expect(plants.length).toBeGreaterThan(40);
    expect(new Set(plants.map((plant) => plant.id)).size).toBe(plants.length);
    expect(plants.every(({ x, z }) => x >= art.minX && x <= art.maxX && z >= art.minZ && z <= art.maxZ)).toBe(true);
  }
});

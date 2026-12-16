import { expect, test } from "vitest";
import { artOf, hasMeadow, PLAINS, type PlainsMap } from "../../../shared/plains";
import { bakedPlant, plantsOn } from "./meadow";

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

test("the Lantern Camp keeps all plants live while outdoor meadows paint three in four", () => {
  const camp = plantsOn(artOf("cavecamp"));
  expect(camp.some((plant) => plant.id === "0-1")).toBe(true);
  expect(camp.some((_, i) => bakedPlant("cavecamp", i))).toBe(false);
  expect([0, 1, 2, 3, 4].map((i) => bakedPlant("forest1", i))).toEqual([false, true, true, true, false]);
});

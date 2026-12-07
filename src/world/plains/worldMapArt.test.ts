import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { BAY, CLOUDS, COMPASS, keepOut, onLand, placeDecor, random, regionAt, worldMapSvg } from "./worldMapArt";
import { HEIGHT, LOCKED_SPOTS, type MapPlace, REGIONS, regionOf, SPOTS, WIDTH } from "./worldMapLayout";

const REDRAW = "run `node scripts/world-map-art.mjs` and commit the SVG and PNG it writes";
const places = Object.keys(SPOTS) as MapPlace[];
const overlaps = (box: { left: number; right: number; top: number; bottom: number }, at: { x: number; y: number }, r: number) => at.x + r > box.left && at.x - r < box.right && at.y + r > box.top && at.y - r < box.bottom;

describe("the World map's art", () => {
  test(`is drawn from the layout as it is now (else ${REDRAW})`, () => {
    const svg = worldMapSvg();
    expect(worldMapSvg()).toBe(svg);
    expect(readFileSync(new URL("../../../docs/plains/art/world-map.svg", import.meta.url), "utf8"), REDRAW).toBe(`${svg}\n`);
    const png = readFileSync(new URL("../../../assets/images/plains/world-map.png", import.meta.url));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], REDRAW).toEqual([WIDTH * 3, HEIGHT * 3]);
  });

  test("every spot stands on land, well inside the coast", () => {
    for (const place of places) expect(onLand(SPOTS[place], 20), place).toBe(true);
    for (const spot of LOCKED_SPOTS) expect(onLand(spot, 20), spot.id).toBe(true);
    expect(onLand({ x: BAY.right - 20, y: HEIGHT - 20 })).toBe(false);
    expect(onLand({ x: 2, y: 100 })).toBe(false);
  });

  test("a point belongs to the region drawn on top there, as a spot does", () => {
    for (const place of places) expect(regionAt(SPOTS[place]), place).toBe(regionOf(place) ?? REGIONS[0]);
  });

  test("trees, rocks and the rest stay on land, in their own region, and clear of every spot's marks and region's name", () => {
    const blocked = keepOut();
    const decor = placeDecor(random(7), []);
    expect(decor.length).toBeGreaterThan(80);
    for (const item of decor) {
      expect(onLand(item.at, item.r), JSON.stringify(item.at)).toBe(true);
      for (const box of blocked) expect(overlaps(box, item.at, item.r), JSON.stringify(item.at)).toBe(false);
    }
    expect(decor.map((item) => item.at.y)).toEqual([...decor.map((item) => item.at.y)].sort((a, b) => a - b));
  });

  test("the compass sits in the sea, and no cloud covers a spot", () => {
    expect(onLand(COMPASS, -COMPASS.r)).toBe(false);
    const blocked = keepOut();
    for (const cloud of CLOUDS) for (const box of blocked) expect(overlaps(box, cloud, 8), JSON.stringify(cloud)).toBe(false);
  });
});

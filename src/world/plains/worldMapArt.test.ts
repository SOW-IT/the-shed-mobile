import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { CLOUDS, COMPASS, keepOut, onLand, placeDecor, random, regionAt, worldMapSvg } from "./worldMapArt";
import { HEIGHT, isUnderground, LOCKED_SPOTS, type MapPlace, regionOf, SPOT_ABOVE, SPOT_BELOW, SPOT_HALF_WIDTH, SPOTS, UNDERGROUND, WIDTH } from "./worldMapLayout";

const REDRAW = "run `node scripts/world-map-art.mjs` and commit the SVG and PNG it writes";
const places = Object.keys(SPOTS) as MapPlace[];
const overlaps = (box: { left: number; right: number; top: number; bottom: number }, at: { x: number; y: number }, r: number, tall = r) => at.x + r > box.left && at.x - r < box.right && at.y + r > box.top && at.y - tall < box.bottom;

describe("the World map's art", () => {
  test(`is drawn from the layout as it is now (else ${REDRAW})`, () => {
    const svg = worldMapSvg();
    expect(worldMapSvg()).toBe(svg);
    expect(readFileSync(new URL("../../../docs/plains/art/world-map.svg", import.meta.url), "utf8"), REDRAW).toBe(`${svg}\n`);
    const png = readFileSync(new URL("../../../assets/images/plains/world-map.png", import.meta.url));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], REDRAW).toEqual([WIDTH * 3, HEIGHT * 3]);
  });

  test("every spot stands on land, well inside the coast", () => {
    for (const place of places.filter((place) => !isUnderground(place))) expect(onLand(SPOTS[place], 20), place).toBe(true);
    for (const spot of LOCKED_SPOTS) expect(onLand(spot, 20), spot.id).toBe(true);
  });

  test("it is one island: sea along every edge of the board, in the north-west, and in the bay between the Desert and the Forest", () => {
    for (let x = 0; x <= WIDTH; x += 5) for (const y of [0, 4, HEIGHT - 4, HEIGHT]) expect(onLand({ x, y }), `${x}, ${y}`).toBe(false);
    for (let y = 0; y <= HEIGHT; y += 5) for (const x of [0, 4, WIDTH - 4, WIDTH]) expect(onLand({ x, y }), `${x}, ${y}`).toBe(false);
    expect(onLand({ x: 150, y: 100 })).toBe(false);
    expect(onLand({ x: 700, y: 268 })).toBe(false);
  });

  test("every spot stands on its own region's ground", () => {
    for (const place of places.filter((place) => !isUnderground(place))) expect(regionAt(SPOTS[place]), place).toBe(regionOf(place));
  });

  test("The Caverns sit off the island, in their framed inset in the north-west sea, with every mark inside it", () => {
    const underground = places.filter(isUnderground);
    expect(underground).toEqual(["caverns1", "cavecamp", "caverns2", "caverns3", "caverns4"]);
    const { left, top, right, bottom } = UNDERGROUND;
    for (let x = left; x <= right; x += 5) for (let y = top; y <= bottom; y += 5) expect(onLand({ x, y }), `${x}, ${y}`).toBe(false);
    for (const place of underground) {
      const { x, y } = SPOTS[place];
      expect(x - SPOT_HALF_WIDTH >= left && x + SPOT_HALF_WIDTH <= right && y - SPOT_ABOVE >= top && y + SPOT_BELOW <= bottom, place).toBe(true);
    }
  });

  test("trees, rocks and the rest stay on land, in their own region, and clear of every spot's marks and region's name", () => {
    const blocked = keepOut();
    const decor = placeDecor(random(7), []);
    expect(decor.length).toBeGreaterThan(80);
    for (const item of decor) {
      expect(onLand(item.at, item.r), JSON.stringify(item.at)).toBe(true);
      for (const box of blocked) expect(overlaps(box, item.at, item.r, item.tall), JSON.stringify(item.at)).toBe(false);
    }
    expect(decor.map((item) => item.at.y)).toEqual([...decor.map((item) => item.at.y)].sort((a, b) => a - b));
  });

  test("the compass sits in the sea, and no cloud covers a spot", () => {
    expect(onLand(COMPASS, -COMPASS.r)).toBe(false);
    const blocked = keepOut();
    for (const cloud of CLOUDS) for (const box of blocked) expect(overlaps(box, cloud, 9 * cloud.size), JSON.stringify(cloud)).toBe(false);
  });
});

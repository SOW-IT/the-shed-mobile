import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { CLOUDS, cloudStairOf, COMPASS, keepOut, onLand, placeDecor, random, regionAt, tunnelsOf, worldMapSvg } from "./worldMapArt";
import { PLAINS } from "../../../shared/plains";
import { MAX_SCALE, MIN_SCALE, regionTitleBox, regionTitlesFar, spotBoxes } from "./worldMapView";
import { HEIGHT, ISLAND_RIGHT, isAloft, isUnderground, LOCKED_SPOTS, type MapPlace, METRO_PANEL, REGIONS, regionOf, SPOT_ABOVE, SPOT_BELOW, SPOT_HALF_WIDTH, SPOTS, UNDERGROUND, WIDTH } from "./worldMapLayout";

const REDRAW = "run `node scripts/world-map-art.mjs` and commit the SVG and PNG it writes";
const places = Object.keys(SPOTS) as MapPlace[];
const overlaps = (box: { left: number; right: number; top: number; bottom: number }, at: { x: number; y: number }, r: number, tall = r) => at.x + r > box.left && at.x - r < box.right && at.y + r > box.top && at.y - tall < box.bottom;

const titleOf = (place: MapPlace) => (place === "garden" ? "The Garden" : PLAINS[place].title);

describe("the World map's art", () => {
  // The Desert 2's tunnel once ran under The Lantern Camp's name, and The Desert 3's stairway through The Metro 1's (Fable
  // on #980). Those two come into their ends from the side, clear of their names as well; The Mountains 3's tunnel still
  // joins The Caverns 1 from below, through its name, as on main.
  const SIDE_ENTRY: readonly MapPlace[] = ["caverns2", "metro1"];
  test("the dashed ways down pass under no other place's dot or names and no area's name, at any zoom", () => {
    const ends = (p: { x: number; y: number }) => (Object.keys(SPOTS) as MapPlace[]).find((place) => SPOTS[place].x === p.x && SPOTS[place].y === p.y);
    // A way may be drawn in several curves: each curve's own ends are what it may start or finish on.
    const tunnels = tunnelsOf();
    for (const scale of [MIN_SCALE, 0.5, 0.6, 0.75, 0.9, 1, 1.4, MAX_SCALE]) {
      const titles = REGIONS.flatMap((region) => {
        const where = regionTitlesFar(scale) ? region.farTitleAt : region.titleAt;
        return where ? [{ name: region.title, box: regionTitleBox(scale, region.title), at: where }] : [];
      });
      for (const tunnel of tunnels) {
        // Between each two of its points as well, every 2 units or less.
        const along = tunnel.points.flatMap((p, i) => {
          const next = tunnel.points[i + 1];
          if (!next) return [p];
          const steps = Math.ceil(Math.hypot(next.x - p.x, next.y - p.y) / 2);
          return Array.from({ length: steps }, (_, k) => ({ x: p.x + ((next.x - p.x) * k) / steps, y: p.y + ((next.y - p.y) * k) / steps }));
        });
        const under = (box: { left: number; right: number; top: number; bottom: number }, at: { x: number; y: number }) =>
          along.some((p) => p.x * scale > box.left + at.x * scale && p.x * scale < box.right + at.x * scale && p.y * scale > box.top + at.y * scale && p.y * scale < box.bottom + at.y * scale);
        for (const place of Object.keys(SPOTS) as MapPlace[]) {
          const marks = spotBoxes(scale, titleOf(place));
          const end = ends(tunnel.points[0]) === place || ends(tunnel.points[tunnel.points.length - 1]) === place;
          if (end && !SIDE_ENTRY.includes(place)) continue;
          for (const box of end ? marks.labels : [marks.dot, ...marks.labels]) expect(under(box, SPOTS[place]), `${tunnel.d.slice(0, 24)} under ${place} at ${scale.toFixed(2)}`).toBe(false);
        }
        for (const title of titles) expect(under(title.box, title.at), `${tunnel.d.slice(0, 24)} under ${title.name} at ${scale.toFixed(2)}`).toBe(false);
      }
    }
  });

  test(`is drawn from the layout as it is now (else ${REDRAW})`, () => {
    const svg = worldMapSvg();
    expect(worldMapSvg()).toBe(svg);
    expect(readFileSync(new URL("../../../docs/plains/art/world-map.svg", import.meta.url), "utf8"), REDRAW).toBe(`${svg}\n`);
    const png = readFileSync(new URL("../../../assets/images/plains/world-map.png", import.meta.url));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], REDRAW).toEqual([WIDTH * 3, HEIGHT * 3]);
  });

  test("every spot stands on land, well inside the coast", () => {
    for (const place of places.filter((place) => !isUnderground(place) && !isAloft(place))) expect(onLand(SPOTS[place], 20), place).toBe(true);
    for (const spot of LOCKED_SPOTS) expect(onLand(spot, 20), spot.id).toBe(true);
  });

  test("it is one island: sea along every edge of the board, in the north-west, and in the bay between the Desert and the Forest", () => {
    for (let x = 0; x <= WIDTH; x += 5) for (const y of [0, 4, HEIGHT - 4, HEIGHT]) expect(onLand({ x, y }), `${x}, ${y}`).toBe(false);
    for (let y = 0; y <= HEIGHT; y += 5) for (const x of [0, 4, WIDTH - 4, WIDTH]) expect(onLand({ x, y }), `${x}, ${y}`).toBe(false);
    expect(onLand({ x: 150 + ISLAND_RIGHT, y: 100 })).toBe(false);
    expect(onLand({ x: 700 + ISLAND_RIGHT, y: 398 })).toBe(false);
  });

  test("every spot stands on its own region's ground", () => {
    for (const place of places.filter((place) => !isUnderground(place) && !isAloft(place))) expect(regionAt(SPOTS[place]), place).toBe(regionOf(place));
  });

  test("The Caverns and The Metro sit off the island, in their framed panels along the north, with every mark inside its own", () => {
    expect(places.filter(isUnderground)).toEqual(["caverns1", "cavecamp", "caverns2", "caverns3", "caverns4", "metro1", "metro2", "metro3", "metro4"]);
    expect(UNDERGROUND.right).toBeLessThan(METRO_PANEL.left);
    for (const [panel, inside] of [[UNDERGROUND, ["caverns1", "cavecamp", "caverns2", "caverns3", "caverns4"]], [METRO_PANEL, ["metro1", "metro2", "metro3", "metro4"]]] as const) {
      const { left, top, right, bottom } = panel;
      for (let x = left; x <= right; x += 5) for (let y = top; y <= bottom; y += 5) expect(onLand({ x, y }), `${x}, ${y}`).toBe(false);
      for (const place of inside) {
        const { x, y } = SPOTS[place];
        expect(x - SPOT_HALF_WIDTH >= left && x + SPOT_HALF_WIDTH <= right && y - SPOT_ABOVE >= top && y + SPOT_BELOW <= bottom, place).toBe(true);
      }
    }
  });

  test("The Cloudtop's three float over the sea in a line, off the island and clear of the panels, with a stair of cloud up from The Metro 3 to The Cloudtop 1", () => {
    const aloft = places.filter(isAloft);
    expect(aloft).toEqual(["cloudtop", "cloudtop2", "cloudtop3"]);
    for (const place of aloft) {
      const { x, y } = SPOTS[place];
      for (const [dx, dy] of [[0, 0], [-SPOT_HALF_WIDTH, -SPOT_ABOVE], [SPOT_HALF_WIDTH, -SPOT_ABOVE], [-SPOT_HALF_WIDTH, SPOT_BELOW], [SPOT_HALF_WIDTH, SPOT_BELOW]]) expect(onLand({ x: x + dx, y: y + dy }), place).toBe(false);
      expect(y - SPOT_ABOVE, place).toBeGreaterThan(UNDERGROUND.bottom);
      expect(y, place).toBeLessThan(SPOTS.mountains1.y);
    }
    expect(aloft.map((place) => SPOTS[place].x)).toEqual(aloft.map((place) => SPOTS[place].x).sort((a, b) => b - a));
    const stair = cloudStairOf().points;
    const [first, last] = [stair[0], stair[stair.length - 1]];
    expect(first.x).toBe(SPOTS.metro3.x);
    expect(first.y).toBeGreaterThan(SPOTS.metro3.y + SPOT_BELOW);
    expect(first.y).toBeLessThan(METRO_PANEL.bottom);
    expect(Math.hypot(last.x - SPOTS.cloudtop.x, last.y - SPOTS.cloudtop.y)).toBeLessThan(60);
    for (const place of places.filter((place) => place !== "metro3" && place !== "cloudtop")) {
      const marks = spotBoxes(1, titleOf(place));
      for (const box of [marks.dot, ...marks.labels]) for (const p of stair) expect(p.x > box.left + SPOTS[place].x && p.x < box.right + SPOTS[place].x && p.y > box.top + SPOTS[place].y && p.y < box.bottom + SPOTS[place].y, place).toBe(false);
    }
  });

  test("The Metro's stations stand in a line, east to west from The Metro 1, nearest The Desert 3's stairway down", () => {
    expect([SPOTS.metro1.y, SPOTS.metro2.y, SPOTS.metro3.y]).toEqual([SPOTS.metro1.y, SPOTS.metro1.y, SPOTS.metro1.y]);
    expect(SPOTS.metro1.x).toBeGreaterThan(SPOTS.metro2.x);
    expect(SPOTS.metro2.x).toBeGreaterThan(SPOTS.metro3.x);
    expect(Math.abs(SPOTS.metro1.x - SPOTS.desert3.x)).toBeLessThan(Math.abs(SPOTS.metro3.x - SPOTS.desert3.x));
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

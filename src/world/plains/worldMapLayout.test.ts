import { describe, expect, test } from "vitest";
import { PLAINS, PLAINS_MAPS } from "../../../shared/plains";
import { DUNGEON_PLACES, PORTALS } from "../../../shared/world";
import { HEIGHT, isMapPlace, isAloft, isUnderground, LOCKED_SPOTS, type MapPlace, OFF_MAP, peopleOn, REGIONS, regionOf, ROADS, SPOT_ABOVE, SPOT_BELOW, SPOT_HALF_WIDTH, SPOTS, WIDTH } from "./worldMapLayout";

const places = Object.keys(SPOTS) as MapPlace[];
type Box = { left: number; right: number; top: number; bottom: number };
const box = (place: MapPlace, half: number, from: number, to: number): Box => ({ left: SPOTS[place].x - half, right: SPOTS[place].x + half, top: SPOTS[place].y + from, bottom: SPOTS[place].y + to });
const hereTag = (place: MapPlace) => box(place, SPOT_HALF_WIDTH, -SPOT_ABOVE, -23);
const titleOf = (place: MapPlace) => (place === "garden" ? "The Garden" : PLAINS[place].title);
/**
 * The name as wide as it is drawn: about 6.2 points a letter at its 12-point bold (measured on the web: "The Caverns 3"
 * is 80 wide), and never less than the 74 the label was first given. With a fixed 74 the five Caverns names ran into
 * each other while this passed.
 */
const NAME_LETTER = 6.2;
const nameHalf = (place: MapPlace) => Math.max(37, (titleOf(place).length * NAME_LETTER) / 2);
const labels = (place: MapPlace) => [box(place, 14, -14, 14), box(place, nameHalf(place), 18, 34), box(place, 25, 34, SPOT_BELOW)];
const boxOf = (place: MapPlace) => box(place, SPOT_HALF_WIDTH, -SPOT_ABOVE, SPOT_BELOW);
const apart = (a: Box, b: Box) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

describe("the World map's layout", () => {
  test("every map and the Garden has a spot, The Metro's too since its panel (Daniel, 16 Dec 2026); and no spot's dot, name, level or 'You are here' tag covers another's", () => {
    expect(OFF_MAP).toEqual([...DUNGEON_PLACES]);
    expect(new Set(places)).toEqual(new Set(["garden", ...PLAINS_MAPS.filter((map) => !(OFF_MAP as readonly string[]).includes(map))]));
    for (const a of places) {
      for (const b of places) {
        if (a === b) continue;
        for (const mine of [hereTag(a), ...labels(a)]) for (const theirs of labels(b)) expect(apart(mine, theirs), `${a} and ${b}`).toBe(true);
      }
    }
  });

  test("no region's name covers a spot or its 'You are here' tag, and every area of more than one place has one", () => {
    for (const region of REGIONS) {
      expect(region.titleAt === null, region.title).toBe(region.places.length === 1);
      if (!region.titleAt) continue;
      const { x, y } = region.titleAt;
      const title: Box = { left: x - 32, right: x + 32, top: y, bottom: y + 12 };
      for (const place of places) for (const mine of [hereTag(place), ...labels(place)]) expect(apart(title, mine), `${region.title} and ${place}`).toBe(true);
    }
  });

  test("every road joins two spots, and every place is on a road", () => {
    for (const [a, b] of ROADS) {
      expect(SPOTS[a], a).toBeDefined();
      expect(SPOTS[b], b).toBeDefined();
      expect(a).not.toBe(b);
    }
    for (const place of places) expect(ROADS.some((road) => road.includes(place)), place).toBe(true);
    expect(ROADS).toContainEqual(["forest1", "beach1"]);
    expect(ROADS.some((road) => road.includes("plains3") && road.includes("beach1"))).toBe(false);
  });

  test("every spot sits on the board, in exactly one region: its own area", () => {
    for (const place of places) {
      const box = boxOf(place);
      expect(box.left, place).toBeGreaterThanOrEqual(0);
      expect(box.right, place).toBeLessThanOrEqual(WIDTH);
      expect(box.top, place).toBeGreaterThanOrEqual(0);
      expect(box.bottom, place).toBeLessThanOrEqual(HEIGHT);
    }
    expect(REGIONS.flatMap((region) => region.places).sort()).toEqual([...places].sort());
    for (const place of places) {
      const area = (place === "garden" ? "The Garden" : PLAINS[place].title).replace(/ \d+$/, "");
      expect(regionOf(place)?.title, place).toBe(area === "The Terraces" ? "The Blossom Terraces" : area);
    }
  });

  test("the board is close to square, not a strip (Daniel, 13 Dec 2026), 130 taller for The Metro's panel (16 Dec: \"Second box, map bigger\") and 90 wider for The Blossom Terraces", () => {
    expect([WIDTH, HEIGHT]).toEqual([900, 895]);
    expect(LOCKED_SPOTS).toEqual([]);
  });

  test("the road winds round the island: the Garden south-west, the Forest east, the Outpost west, the Desert along the north", () => {
    const middle = { x: WIDTH / 2, y: HEIGHT / 2 };
    expect(SPOTS.garden.x).toBeLessThan(middle.x);
    expect(SPOTS.garden.y).toBeGreaterThan(middle.y);
    for (const place of ["forest1", "forest2", "forest3"] as const) expect(SPOTS[place].x, place).toBeGreaterThan(middle.x);
    expect(SPOTS.beach1.y).toBeGreaterThan(SPOTS.forest1.y);
    expect(SPOTS.highlands1.x).toBeGreaterThan(SPOTS.highlands2.x);
    expect(SPOTS.highlands2.x).toBeGreaterThan(SPOTS.highlands3.x);
    expect(SPOTS.ruins1.y).toBeGreaterThan(SPOTS.highlands2.y);
    expect(SPOTS.outpost.x).toBeLessThan(middle.x);
    const deserts = [SPOTS.desert1, SPOTS.desert2, SPOTS.desert3];
    const others = places.filter((place) => !place.startsWith("desert") && !isUnderground(place) && !isAloft(place)).map((place) => SPOTS[place].y);
    expect(Math.max(...deserts.map((at) => at.y))).toBeLessThan(Math.min(...others));
  });

  test("The Blossom Terraces lie in the west, climbing from The Terraces 1 beside The Outpost to The Terraces 4 at the top", () => {
    const climb = [SPOTS.terraces1, SPOTS.terraces2, SPOTS.terraces3, SPOTS.terraces4];
    for (const at of climb) expect(at.x).toBeLessThan(SPOTS.outpost.x - SPOT_HALF_WIDTH);
    expect(climb.map((at) => at.y)).toEqual(climb.map((at) => at.y).sort((a, b) => b - a));
    expect(Math.abs(SPOTS.terraces1.y - SPOTS.outpost.y)).toBeLessThan(40);
  });

  test("The Ruins 3 is a dead end: its only road goes back to The Ruins 2 (Daniel, 10 Dec)", () => {
    expect(ROADS.filter((road) => road.includes("ruins3"))).toEqual([["ruins2", "ruins3"]]);
  });
});

test("the map's roads are the gates: a road for every gate, each gate both ways, and no road without one, the Garden's too", () => {
  const key = (a: string, b: string) => [a, b].sort().join(" ");
  const gates = new Set<string>();
  for (const map of PLAINS_MAPS) {
    for (const portal of PLAINS[map].portals) {
      // A gate to a place not on the map yet (The Metro) has no road to draw: its way back is checked below as well.
      if (!isMapPlace(map) || !isMapPlace(portal.to)) {
        expect(portal.to === "garden" || PLAINS[portal.to].portals.some((p) => p.to === map), `${portal.to} back to ${map}`).toBe(true);
        continue;
      }
      // The Garden isn't a field: its way back is its gate pad in the World (PORTALS in shared/world.ts).
      const back = portal.to === "garden" ? PORTALS.garden.some((pad) => pad.to === map) : PLAINS[portal.to].portals.some((p) => p.to === map);
      expect(back, `${portal.to} back to ${map}`).toBe(true);
      gates.add(key(map, portal.to));
    }
  }
  const roads = new Set(ROADS.map(([a, b]) => key(a, b)));
  expect([...roads].sort()).toEqual([...gates].sort());
  expect(roads).toContain(key("garden", "plains1"));
});

describe("how many people the World map shows on a place", () => {
  test("the place's count from the World's presence, and nothing for an empty place or before the counts load", () => {
    const counts = { garden: 4, plains1: 1, plains2: 0, chapel: 3 };
    expect(peopleOn(counts, "garden")).toBe(4);
    expect(peopleOn(counts, "plains1")).toBe(1);
    expect(peopleOn(counts, "plains2")).toBeNull();
    expect(peopleOn(counts, "forest1")).toBeNull();
    expect(peopleOn(undefined, "plains1")).toBeNull();
  });
});

import { describe, expect, test } from "vitest";
import { PLAINS, PLAINS_MAPS } from "../../../shared/plains";
import { PORTALS } from "../../../shared/world";
import { HEIGHT, LOCKED_SPOTS, type MapPlace, peopleOn, REGION_TITLE_DROP, REGIONS, regionOf, regionTitleX, ROADS, SPOT_ABOVE, SPOT_BELOW, SPOT_HALF_WIDTH, SPOTS, WIDTH } from "./worldMapLayout";

const places = Object.keys(SPOTS) as MapPlace[];
type Box = { left: number; right: number; top: number; bottom: number };
const box = (place: MapPlace, half: number, from: number, to: number): Box => ({ left: SPOTS[place].x - half, right: SPOTS[place].x + half, top: SPOTS[place].y + from, bottom: SPOTS[place].y + to });
const hereTag = (place: MapPlace) => box(place, SPOT_HALF_WIDTH, -SPOT_ABOVE, -23);
const labels = (place: MapPlace) => [box(place, 14, -14, 14), box(place, 37, 18, 34), box(place, 25, 34, SPOT_BELOW)];
const boxOf = (place: MapPlace) => box(place, SPOT_HALF_WIDTH, -SPOT_ABOVE, SPOT_BELOW);
const apart = (a: Box, b: Box) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

describe("the World map's layout", () => {
  test("every map and the Garden has a spot, and no spot's dot, name, level or 'You are here' tag covers another's", () => {
    expect(new Set(places)).toEqual(new Set(["garden", ...PLAINS_MAPS]));
    for (const a of places) {
      for (const b of places) {
        if (a === b) continue;
        for (const mine of [hereTag(a), ...labels(a)]) for (const theirs of labels(b)) expect(apart(mine, theirs), `${a} and ${b}`).toBe(true);
      }
    }
  });

  test("no region's name covers a spot or its 'You are here' tag", () => {
    for (const region of REGIONS) {
      const middle = regionTitleX(region);
      const top = (region.top ?? 0) + REGION_TITLE_DROP;
      const title: Box = { left: middle - 32, right: middle + 32, top, bottom: top + 12 };
      expect(title.left, region.title).toBeGreaterThanOrEqual(region.from);
      expect(title.right, region.title).toBeLessThanOrEqual(region.to);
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

  test("every spot sits on the board, inside its own region", () => {
    for (const place of places) {
      const box = boxOf(place);
      expect(box.left, place).toBeGreaterThanOrEqual(0);
      expect(box.right, place).toBeLessThanOrEqual(WIDTH);
      expect(box.top, place).toBeGreaterThanOrEqual(0);
      expect(box.bottom, place).toBeLessThanOrEqual(HEIGHT);
    }
    expect(places.filter((place) => place.startsWith("forest")).map((place) => regionOf(place)?.title)).toEqual(["The Forest", "The Forest", "The Forest"]);
    expect(places.filter((place) => place.startsWith("beach")).map((place) => regionOf(place)?.title)).toEqual(["The Beach", "The Beach"]);
    expect(places.filter((place) => place.startsWith("highlands")).map((place) => regionOf(place)?.title)).toEqual(["The Highlands", "The Highlands", "The Highlands"]);
    expect(places.filter((place) => place.startsWith("ruins")).map((place) => regionOf(place)?.title)).toEqual(["The Ruins", "The Ruins", "The Ruins"]);
    expect(["garden", "plains1", "plains2", "plains3"].map((place) => regionOf(place as MapPlace)?.title)).toEqual(["The Plains", "The Plains", "The Plains", "The Plains"]);
  });

  test("the branch row hangs under the main road: The Beach 1 straight below The Forest 1, its region boxed below the main road's names", () => {
    expect(SPOTS.beach1.x).toBe(SPOTS.forest1.x);
    expect(SPOTS.beach1.x).not.toBe(SPOTS.plains3.x);
    expect(SPOTS.beach1.y).toBeGreaterThan(SPOTS.plains2.y);
    expect(SPOTS.beach2.y).toBe(SPOTS.beach1.y);
    const top = REGIONS.find((region) => region.title === "The Beach")?.top ?? -1;
    expect(top).toBeGreaterThan(0);
    const mainRoadBottom = Math.max(...places.filter((place) => !place.startsWith("beach") && !place.startsWith("ruins") && !place.startsWith("mountains") && place !== "highlands2" && place !== "outpost").map((place) => boxOf(place).bottom));
    expect(top + REGION_TITLE_DROP).toBeGreaterThanOrEqual(mainRoadBottom);
    expect(top).toBeLessThan(boxOf("beach1").top + SPOT_ABOVE);
  });

  test("the board is as wide as the last full-height region", () => {
    expect(WIDTH).toBe(1230);
    expect(REGIONS.filter((region) => region.top === undefined).at(-1)?.to).toBe(WIDTH);
  });

  test("the Highlands carry on the main road after The Forest 3, and the Ruins hang under The Highlands 2 on the branch row, The Ruins 1 straight below it", () => {
    expect(ROADS).toEqual(expect.arrayContaining([["forest3", "highlands1"], ["highlands1", "highlands2"], ["highlands2", "highlands3"], ["highlands2", "ruins1"], ["ruins1", "ruins2"], ["ruins2", "ruins3"]]));
    expect([SPOTS.highlands1.y, SPOTS.highlands2.y, SPOTS.highlands3.y]).toEqual([SPOTS.forest2.y, SPOTS.forest3.y, SPOTS.forest2.y]);
    expect(SPOTS.ruins1.x).toBe(SPOTS.highlands2.x);
    expect([SPOTS.ruins1.y, SPOTS.ruins2.y, SPOTS.ruins3.y]).toEqual([SPOTS.beach1.y, SPOTS.beach1.y, SPOTS.beach1.y]);
    expect(SPOTS.ruins1.x).toBeLessThan(SPOTS.ruins2.x);
    expect(SPOTS.ruins2.x).toBeLessThan(SPOTS.ruins3.x);
  });

  test("the Mountains carry on from The Outpost, low on the right, in their own region, and nothing is locked any more", () => {
    expect(ROADS).toEqual(expect.arrayContaining([["outpost", "mountains1"], ["mountains1", "mountains2"], ["mountains2", "mountains3"]]));
    expect(LOCKED_SPOTS).toEqual([]);
    expect(SPOTS.mountains1.x).toBeGreaterThan(SPOTS.outpost.x);
    expect(SPOTS.mountains1.x).toBeLessThan(SPOTS.mountains2.x);
    expect(SPOTS.mountains2.x).toBeLessThan(SPOTS.mountains3.x);
    const region = REGIONS.find((r) => r.title === "The Mountains");
    expect(region).toMatchObject({ ground: "mountains" });
    if (!region) return;
    for (const place of ["mountains1", "mountains2", "mountains3"] as const) {
      expect(regionOf(place)?.title, place).toBe("The Mountains");
      expect(boxOf(place).right, place).toBeLessThanOrEqual(WIDTH);
    }
    // Room right of The Mountains 3 for its name (about 100 wide) clear of the 44-wide zoom buttons in the corner: at 68
    // it ran under them (#877's first CI screenshot).
    expect(WIDTH - SPOTS.mountains3.x).toBeGreaterThanOrEqual(110);
    const middle = regionTitleX(region);
    const top = (region.top ?? 0) + REGION_TITLE_DROP;
    for (const place of places) expect(apart({ left: middle - 32, right: middle + 32, top, bottom: top + 12 }, boxOf(place)), place).toBe(true);
  });

  test("The Ruins 3 is a dead end: its only road goes back to The Ruins 2 (Daniel, 10 Dec)", () => {
    expect(ROADS.filter((road) => road.includes("ruins3"))).toEqual([["ruins2", "ruins3"]]);
  });

  test("The Outpost sits in the middle of the three maps it joins: The Ruins 2, The Highlands 3 and The Mountains 1 (Daniel, 10 Dec)", () => {
    const joined = ["ruins2", "highlands3", "mountains1"] as const;
    for (const place of joined) expect(ROADS.some((road) => road.includes("outpost") && road.includes(place)), place).toBe(true);
    const xs = joined.map((place) => SPOTS[place].x);
    const ys = joined.map((place) => SPOTS[place].y);
    expect(SPOTS.outpost.x).toBeGreaterThan(Math.min(...xs));
    expect(SPOTS.outpost.x).toBeLessThan(Math.max(...xs));
    expect(SPOTS.outpost.y).toBeGreaterThan(Math.min(...ys));
    expect(SPOTS.outpost.y).toBeLessThan(Math.max(...ys));
    expect(regionOf("outpost")?.title).toBe("The Highlands");
  });
});

test("the Desert curves round above the Mountains, from The Mountains 3 alone, in its own region (Daniel, 10 and 11 Dec)", () => {
  expect(ROADS).toEqual(expect.arrayContaining([["mountains3", "desert1"], ["desert1", "desert2"], ["desert2", "desert3"]]));
  expect(ROADS.filter((road) => road.includes("desert1") && road.includes("highlands3"))).toEqual([]);
  const deserts = ["desert1", "desert2", "desert3"] as const;
  const mountains = ["mountains1", "mountains2", "mountains3"] as const;
  for (const place of deserts) expect(regionOf(place)?.title, place).toBe("The Desert");
  // Above: every Desert spot is higher on the board than every Mountains spot, and they span the Mountains' width.
  expect(Math.max(...deserts.map((place) => SPOTS[place].y))).toBeLessThan(Math.min(...mountains.map((place) => SPOTS[place].y)));
  expect(SPOTS.desert1.x).toBeGreaterThan(SPOTS.mountains1.x);
  expect(SPOTS.desert3.x).toBeGreaterThan(SPOTS.mountains3.x);
  // A curve: The Desert 2 rises above both its neighbours.
  expect(SPOTS.desert2.y).toBeLessThan(Math.min(SPOTS.desert1.y, SPOTS.desert3.y));
});

test("the map's roads are the gates: a road for every gate, each gate both ways, and no road without one, the Garden's too", () => {
  const key = (a: MapPlace, b: MapPlace) => [a, b].sort().join(" ");
  const gates = new Set<string>();
  for (const map of PLAINS_MAPS) {
    for (const portal of PLAINS[map].portals) {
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

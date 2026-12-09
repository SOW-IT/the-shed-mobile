import { describe, expect, test } from "vitest";
import { PLAINS_MAPS } from "../../../shared/plains";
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
    const mainRoadBottom = Math.max(...places.filter((place) => !place.startsWith("beach") && !place.startsWith("ruins") && place !== "outpost" && place !== "highlands2").map((place) => boxOf(place).bottom));
    expect(top + REGION_TITLE_DROP).toBeGreaterThanOrEqual(mainRoadBottom);
    expect(top).toBeLessThan(boxOf("beach1").top + SPOT_ABOVE);
  });

  test("the board is as wide as the last full-height region", () => {
    expect(WIDTH).toBe(960);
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

  test("the shut Mountains sit past The Ruins 3 on a road of their own, in their own region, clear of every spot", () => {
    const [mountains] = LOCKED_SPOTS;
    expect(LOCKED_SPOTS).toHaveLength(1);
    expect(mountains).toMatchObject({ id: "mountains", title: "The Mountains", note: "Coming soon", closed: "The Mountains aren't open yet", from: "ruins3" });
    expect(mountains.x).toBeGreaterThan(SPOTS.ruins3.x);
    expect(mountains.y).toBeLessThan(SPOTS.ruins3.y);
    const mountainsBox: Box = { left: mountains.x - SPOT_HALF_WIDTH, right: mountains.x + SPOT_HALF_WIDTH, top: mountains.y - 14, bottom: mountains.y + SPOT_BELOW };
    expect(mountainsBox.right).toBeLessThanOrEqual(WIDTH);
    expect(mountainsBox.bottom).toBeLessThanOrEqual(HEIGHT);
    for (const place of places) for (const theirs of [hereTag(place), ...labels(place)]) expect(apart(mountainsBox, theirs), place).toBe(true);
    const region = REGIONS.find((r) => r.title === "The Mountains");
    expect(region).toMatchObject({ ground: "mountains" });
    if (!region) return;
    expect(mountains.x).toBeGreaterThanOrEqual(region.from);
    expect(mountains.x).toBeLessThanOrEqual(region.to);
    const middle = regionTitleX(region);
    const top = (region.top ?? 0) + REGION_TITLE_DROP;
    expect(apart({ left: middle - 32, right: middle + 32, top, bottom: top + 12 }, mountainsBox)).toBe(true);
  });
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

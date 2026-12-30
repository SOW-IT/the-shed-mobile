import { expect, test } from "vitest";
import { AIR_TILE, airTiles } from "./airTiles";

test("the tiles cover the whole layer edge to edge, with none to spare", () => {
  for (const [width, height] of [[1876, 1417], [2048, 1024], [1, 1]]) {
    const tiles = airTiles(width, height);
    const spots = new Set(tiles.map(({ left, top }) => `${left},${top}`));
    expect(spots.size).toBe(tiles.length);
    expect(tiles.length).toBe(Math.ceil(width / AIR_TILE) * Math.ceil(height / AIR_TILE));
    expect(Math.max(...tiles.map(({ left }) => left)) + AIR_TILE).toBeGreaterThanOrEqual(width);
    expect(Math.max(...tiles.map(({ top }) => top)) + AIR_TILE).toBeGreaterThanOrEqual(height);
  }
});

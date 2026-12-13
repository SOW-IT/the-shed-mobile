// Each redrawn map's painted field is made over a guide drawn from its layout (docs/plains/plans/map-layouts.md, "The
// art"). These fail when a layout changes and its guide hasn't been drawn again (`node scripts/plains-field-guide.mjs
// <map>`), and when a field picture isn't the size its guide says, so the paint can't drift from the blocks.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { LAYOUTS } from "../../docs/plains/plans/map-layouts/layouts.mjs";
import { PLAINS, PLAINS_MAPS } from "../../shared/plains";
import { PICTURE_SCALE as GAME_SCALE } from "../../shared/plainsLayout";
import { guidePrint, guideSvg, PICTURE_SCALE } from "./plainsFieldGuide.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const GUIDES = join(ROOT, "docs/plains/art/guides");
const prints = JSON.parse(readFileSync(join(GUIDES, "guides.json"), "utf8"));
// The 21 first maps redrawn to the plan's drawings: a new map with a shape of its own from the start (The Caverns) has
// no drawing there and its own art.
const REDRAWN = PLAINS_MAPS.filter((map) => PLAINS[map].layout.round > 0 && LAYOUTS.some((layout) => layout.id === map));
const guideOf = (map) => guideSvg(PLAINS[map], LAYOUTS.find((layout) => layout.id === map));

/** A PNG's width and height, from its header. */
const pngSize = (file) => {
  const bytes = readFileSync(file);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};
/** A JPEG's width and height, from its first frame header. */
const jpegSize = (file) => {
  const bytes = readFileSync(file);
  for (let at = 2; at < bytes.length; ) {
    const marker = bytes[at + 1];
    const length = bytes.readUInt16BE(at + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
    at += 2 + length;
  }
  throw new Error(`${file} has no frame header`);
};
/** src/world/plains/plainsArt.ts's name for a map's field: plains2 is field-plains-2.jpg. */
const fieldOf = (map) => join(ROOT, `assets/images/plains/field-${map.replace(/(\d)$/, "-$1")}.jpg`);

describe("the guides the painted fields are made over", () => {
  test("draw at the game's own pixels a unit", () => {
    expect(PICTURE_SCALE).toEqual(GAME_SCALE);
  });

  test("every map with its own drawing has a guide, and only those", () => {
    expect(REDRAWN.length).toBeGreaterThan(0);
    expect(Object.keys(prints).sort()).toEqual([...REDRAWN].sort());
  });

  test.each(REDRAWN)("%s's guide was drawn from its layout as it is now", (map) => {
    const { svg, width, height } = guideOf(map);
    expect(guidePrint(svg), "the layout changed: run node scripts/plains-field-guide.mjs again and repaint the field").toBe(prints[map]);
    expect(pngSize(join(GUIDES, `${map}.png`))).toEqual({ width, height });
  });

  test.each(REDRAWN)("%s's painted field is the size of its guide, so the paint lies where the layout is", (map) => {
    const { width, height } = guideOf(map);
    expect(jpegSize(fieldOf(map))).toEqual({ width, height });
  });

  test("a guide changes when the layout does", () => {
    const spec = PLAINS.plains2;
    const drawing = LAYOUTS.find((layout) => layout.id === "plains2");
    const moved = { ...spec, layout: { ...spec.layout, blocks: spec.layout.blocks.map((b) => ({ ...b, x: b.x + 0.5 })) } };
    expect(guidePrint(guideSvg(moved, drawing).svg)).not.toBe(guidePrint(guideSvg(spec, drawing).svg));
  });
});

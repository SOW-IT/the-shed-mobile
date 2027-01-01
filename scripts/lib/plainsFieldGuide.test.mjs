// Each redrawn map's painted field is made over a guide drawn from its layout (docs/plains/plans/map-layouts.md, "The
// art"). These fail when a layout changes and its guide hasn't been drawn again (`node scripts/plains-field-guide.mjs
// <map>`), and when a field picture isn't the size its guide says, so the paint can't drift from the blocks.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { LAYOUTS } from "../../docs/plains/plans/map-layouts/layouts.mjs";
import { PLAINS, PLAINS_MAPS, STREAM_WIDE as GAME_STREAM_WIDE, streamMiddle } from "../../shared/plains";
import { PICTURE_SCALE as GAME_SCALE } from "../../shared/plainsLayout";
import { guidePrint, guideSvg, PATH_WIDE, PICTURE_SCALE, roadPoints, STREAM_WIDE, streamPath } from "./plainsFieldGuide.mjs";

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
const fieldOf = (map) => join(ROOT, `assets/images/plains/field-${map === "cavecamp" ? "cave-camp" : map.replace(/(\d)$/, "-$1")}.jpg`);

describe("the guides the painted fields are made over", () => {
  test("draw at the game's own pixels a unit", () => {
    expect(PICTURE_SCALE).toEqual(GAME_SCALE);
  });

  test("draw a stream where the game carries you, bends and all", () => {
    expect(STREAM_WIDE).toBe(GAME_STREAM_WIDE);
    const stream = [{ x: 3, z: 1 }, { x: 5, z: 7 }];
    expect(streamPath(stream, (x) => x, (z) => z)).toBe("M1.9 1 C1.9 3 3.9 5 3.9 7 L6.1 7 C6.1 5 4.1 3 4.1 1 Z");
    const bezier = (t, [a, b, c, d]) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;
    for (const t of [0.2, 0.5, 0.9]) expect(bezier(t, [3, 3, 5, 5])).toBeCloseTo(streamMiddle(stream, bezier(t, [1, 3, 5, 7])), 9);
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
    const moved = { ...spec, layout: { ...spec.layout, blocks: spec.layout.blocks.map((b) => ({ ...b, points: b.points.map(({ x, z }) => ({ x: x + 0.5, z })) })) } };
    expect(guidePrint(guideSvg(moved, drawing).svg)).not.toBe(guidePrint(guideSvg(spec, drawing).svg));
  });
});

describe("deep snow on the redrawn maps (docs/plains/plans/map-layouts.md: snow is kept off the road by hand)", () => {
  const SNOWY = REDRAWN.filter((map) => PLAINS[map].snow);
  /** How far a point is from the segment a to b. */
  const toSegment = (p, [ax, az], [bx, bz]) => {
    const t = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    return Math.hypot(p.x - ax - t * (bx - ax), p.z - az - t * (bz - az));
  };

  test.each(SNOWY)("%s's snow is where its drawing puts it", (map) => {
    const drawing = LAYOUTS.find((layout) => layout.id === map);
    const drawn = drawing.ovals.filter((o) => o.kind === "snow").map((o) => ({ x: o.x - drawing.w / 2, z: o.z + PLAINS[map].layout.edges.minZ, rx: o.rx, rz: o.rz }));
    expect(PLAINS[map].snow.map((p) => ({ ...p }))).toEqual(drawn.map((o) => ({ x: expect.closeTo(o.x, 6), z: expect.closeTo(o.z, 6), rx: o.rx, rz: o.rz })));
  });

  test.each(SNOWY)("%s's painted road stays out of its snow", (map) => {
    const drawing = LAYOUTS.find((layout) => layout.id === map);
    expect(SNOWY.length).toBeGreaterThan(0);
    for (const o of drawing.ovals.filter((oval) => oval.kind === "snow")) {
      // Points round the snow's rim, each at least half a road's width from the road as it is painted: the curve through
      // the drawing's points, which bows off the straight line between them at a bend (Fable on #955).
      for (let a = 0; a < 64; a++) {
        const rim = { x: o.x + o.rx * Math.cos((a / 32) * Math.PI), z: o.z + o.rz * Math.sin((a / 32) * Math.PI) };
        for (const path of drawing.paths) {
          const road = roadPoints(path, drawing.w, drawing.d);
          for (let i = 1; i < road.length; i++) expect(toSegment(rim, road[i - 1], road[i]), `${map} (${o.x}, ${o.z})`).toBeGreaterThan(PATH_WIDE / 2);
        }
      }
    }
  });
});

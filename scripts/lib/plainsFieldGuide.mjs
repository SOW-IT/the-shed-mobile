// The guide a map's painted field is made over (docs/plains/plans/map-layouts.md, "The art"): the map's own layout
// drawn flat at the field picture's real size and pixels a unit, so agy can paint over it with "keep EXACTLY its
// composition" and the painted cliff, hedge or pond lands where the game's block is. scripts/plains-field-guide.mjs
// draws it to a PNG; plainsFieldGuide.test.mjs fails when a layout changes and its guide hasn't been drawn again.
import { AREAS, BLOCK_KINDS } from "../../docs/plains/plans/map-layouts/layouts.mjs";
import { curveShape } from "./curveShape.mjs";
import { kindsOf, outlineFirst } from "./drawnMap.mjs";

const curves = curveShape();

/** Pixels a unit across and down, as shared/plainsLayout.ts's PICTURE_SCALE: every field picture has the same. */
export const PICTURE_SCALE = { across: 1376 / 24, down: 768 / 21.6 };
/** Where the far edge of the ground meets the sky: just above the fence the game draws (FENCE_Z, -8.5). */
const HORIZON_Z = -8.8;
const FIELD_TOP = -8;
const SKY = "#cdeef0";
const INK = "#2b3a2e";
export const PATH_WIDE = 1.5;
const GATE = "#7a4fd6";
const SIGN = "#f2b632";
const PAD = 0.8;
const TOUCHING = 1e-6;

const n = (value) => Math.round(value * 10) / 10;

/** A smooth line through the points (Catmull-Rom), as cubic Béziers: each is [from, control, control, to]. */
const bends = (p) =>
  p.slice(0, -1).map((b, i) => {
    const a = p[Math.max(0, i - 1)];
    const c = p[i + 1];
    const e = p[Math.min(p.length - 1, i + 2)];
    return [b, [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6], c];
  });

/** That line as an SVG path, its points already in pixels. */
const curve = (p) => `M${n(p[0][0])} ${n(p[0][1])}` + bends(p).map(([, c1, c2, c]) => ` C${n(c1[0])} ${n(c1[1])} ${n(c2[0])} ${n(c2[1])} ${n(c[0])} ${n(c[1])}`).join("");

/**
 * Points along a road as it is painted, in the drawing's units: the curve the guide draws through its points, run on past
 * the map's edges, `per` points to each bend. For tests that measure the painted road, not the straight lines between.
 */
export const roadPoints = (path, w, d, per = 24) =>
  bends(pastEdges(path, w, d)).flatMap(([b, c1, c2, c], i) =>
    Array.from({ length: per + (i === 0 ? 1 : 0) }, (_, k) => {
      const t = (k + (i === 0 ? 0 : 1)) / per;
      const u = 1 - t;
      return [0, 1].map((axis) => u ** 3 * b[axis] + 3 * u * u * t * c1[axis] + 3 * u * t * t * c2[axis] + t ** 3 * c[axis]);
    }),
  );

/** A road that starts or ends on the map's edge runs on to the picture's, so the paint carries it out of sight. */
const pastEdges = (path, w, d) => {
  const out = (point) => {
    const [x, z] = point;
    if (x <= TOUCHING) return [[x - 1, z]];
    if (x >= w - TOUCHING) return [[x + 1, z]];
    if (z >= d - TOUCHING) return [[x, z + 1]];
    return [];
  };
  return [...out(path[0]), ...path, ...out(path.at(-1))];
};

export const STREAM_WIDE = 2.2;
export const streamPath = (stream, px, py) => {
  const bank = (bends, side) =>
    bends.slice(1).map((to, i) => {
      const from = bends[i];
      const third = (to.z - from.z) / 3;
      return `C${n(px(from.x + side))} ${n(py(from.z + third))} ${n(px(to.x + side))} ${n(py(to.z - third))} ${n(px(to.x + side))} ${n(py(to.z))}`;
    }).join(" ");
  const half = STREAM_WIDE / 2;
  const up = [...stream].reverse();
  return `M${n(px(stream[0].x - half))} ${n(py(stream[0].z))} ${bank(stream, -half)} L${n(px(up[0].x + half))} ${n(py(up[0].z))} ${bank(up, half)} Z`;
};

/**
 * The guide for `spec` (a PLAINS map: its layout, portals and signpost) as an SVG, with its width and height in
 * pixels. `drawing` is the same map in layouts.mjs, for what the layout doesn't hold: the road, and what each block is
 * (hedge, water, cliff ...), in the same order the layout's blocks were made in (boxes, then ovals).
 */
/**
 * Where a map's field picture puts things: its size in pixels, `px` and `py` from the game's units, the horizon's row,
 * each road as an SVG path and what each of the layout's blocks is. The guide and the stand-in field
 * (plainsFieldStandIn.mjs) both draw from it, so they can't disagree with the layout or each other.
 */
export const fieldPlan = (spec, drawing) => {
  const { art, edges, blocks } = spec.layout;
  if (Math.abs(edges.maxX - edges.minX - drawing.w) > TOUCHING || Math.abs(edges.maxZ - edges.minZ - drawing.d) > TOUCHING) throw new Error(`${drawing.id}: the drawing is ${drawing.w} by ${drawing.d} and the layout isn't`);
  const kinds = kindsOf(drawing);
  if (kinds.length !== blocks.length) throw new Error(`${drawing.id}: the drawing has ${kinds.length} blocks and the layout ${blocks.length}`);
  const width = Math.round((art.maxX - art.minX) * PICTURE_SCALE.across);
  const height = Math.round((art.maxZ - art.minZ) * PICTURE_SCALE.down);
  const px = (x) => (x - art.minX) * PICTURE_SCALE.across;
  const py = (z) => (z - art.minZ) * PICTURE_SCALE.down;
  const fromDrawing = ([x, z]) => [px(x - drawing.w / 2), py(z + FIELD_TOP)];
  const roads = drawing.paths.map((path) => curve(pastEdges(path, drawing.w, drawing.d).map(fromDrawing)));
  return { width, height, px, py, horizon: py(HORIZON_Z), roads, blocks, kinds, edges };
};

const RAIL_BED = "#6f6558";
const GRATE = "#1d2b2a";
const GRATE_WIDE = 1.3;
const railwayOf = ({ tracks = [], sidings = [], engine, drains = [] }, px, py) => {
  const box = (from, to, fill) => `<rect x="${n(px(from.x))}" y="${n(py(from.z))}" width="${n(px(to.x) - px(from.x))}" height="${n(py(to.z) - py(from.z))}" fill="${fill}" stroke="${INK}" stroke-width="2"/>`;
  const beds = [...sidings, ...tracks, ...(engine?.spurs.map((spur) => spur.track) ?? []), ...(engine?.lanes ?? [])];
  const half = GRATE_WIDE / 2;
  return [
    ...beds.map((bed) => box({ x: bed.minX, z: bed.minZ }, { x: bed.maxX, z: bed.maxZ }, RAIL_BED)),
    ...drains.map((drain) => box({ x: drain.x - half, z: drain.z - half }, { x: drain.x + half, z: drain.z + half }, GRATE)),
  ];
};

export const guideSvg = (spec, drawing) => {
  const { width, height, px, py, roads, blocks, kinds } = fieldPlan(spec, drawing);
  const area = AREAS.find((a) => a.id === drawing.area);
  const sky = `<rect x="0" y="0" width="${width}" height="${n(py(HORIZON_Z))}" fill="${SKY}"/><path d="M0 ${n(py(HORIZON_Z))} H${width}" stroke="${INK}" stroke-width="2"/>`;
  const parts = [
    `<rect x="0" y="0" width="${width}" height="${height}" fill="${area.ground}"/>`,
    sky,
  ];
  // Every road's outline under every road, so a fork joins the road it leaves with no line across it.
  for (const d of roads) parts.push(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="${n((PATH_WIDE + 0.15) * PICTURE_SCALE.down)}" stroke-linecap="round" stroke-linejoin="round"/>`);
  for (const d of roads) parts.push(`<path d="${d}" fill="none" stroke="${area.path}" stroke-width="${n(PATH_WIDE * PICTURE_SCALE.down)}" stroke-linecap="round" stroke-linejoin="round"/>`);
  for (const stream of spec.streams ?? []) parts.push(`<path d="${streamPath(stream, px, py)}" fill="${BLOCK_KINDS.water.fill}" stroke="${INK}" stroke-width="2"/>`);
  parts.push(...railwayOf(spec, px, py));
  for (const { block: b, kind } of outlineFirst(blocks, kinds)) {
    const fill = BLOCK_KINDS[kind].fill;
    if (b.shape === "box") parts.push(`<rect x="${n(px(b.minX))}" y="${n(py(b.minZ))}" width="${n((b.maxX - b.minX) * PICTURE_SCALE.across)}" height="${n((b.maxZ - b.minZ) * PICTURE_SCALE.down)}" fill="${fill}" stroke="${INK}" stroke-width="3"/>`);
    else if (curves.isCurve(b)) parts.push(`<path d="${curves.path(b, px, py)}" fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`);
    else parts.push(`<ellipse cx="${n(px(b.x))}" cy="${n(py(b.z))}" rx="${n(b.rx * PICTURE_SCALE.across)}" ry="${n(b.rz * PICTURE_SCALE.down)}" fill="${fill}" stroke="${INK}" stroke-width="3"/>`);
  }
  if (blocks.some(curves.isCurve)) parts.push(sky);
  for (const gate of spec.portals) parts.push(`<ellipse cx="${n(px(gate.x))}" cy="${n(py(gate.z))}" rx="${n(PAD * PICTURE_SCALE.across)}" ry="${n(PAD * PICTURE_SCALE.down)}" fill="none" stroke="${GATE}" stroke-width="5"/>`);
  if (spec.signpost) parts.push(`<rect x="${n(px(spec.signpost.x) - 12)}" y="${n(py(spec.signpost.z) - 12)}" width="24" height="24" fill="${SIGN}" stroke="${INK}" stroke-width="2"/>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join("")}</svg>`;
  return { svg, width, height };
};

/** A short fingerprint of a guide, kept beside its PNG: a layout that changes changes it. */
export const guidePrint = (svg) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < svg.length; i++) hash = Math.imul(hash ^ svg.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, "0");
};

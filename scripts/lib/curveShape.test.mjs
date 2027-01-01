import { describe, expect, test } from "vitest";
import { BLOCK_KINDS } from "../../docs/plains/plans/map-layouts/layouts.mjs";
import { CURVED, CURVED_DRAWING } from "../../test/plainsCurvedMap";
import { isBlocked, isClearBy } from "../../shared/plainsGround";
import { drawnLayout } from "../../shared/plainsLayout";
import { clippedTo, curveShape } from "./curveShape.mjs";
import { kindsOf, layoutOf } from "./drawnMap.mjs";
import { guideSvg } from "./plainsFieldGuide.mjs";
import { STAND_IN_LOOKS, standInSvg } from "./plainsFieldStandIn.mjs";
import { headFor, pathTo } from "./plainsWalk.mjs";
import { trailSites } from "./trailArt.mjs";

const { layout, at } = CURVED;
const { inside, path } = curveShape();
const portals = CURVED_DRAWING.gates.map((gate) => ({ ...gate, ...at(gate.x, gate.z) }));
const spec = { layout, portals, signpost: at(CURVED_DRAWING.signpost.x, CURVED_DRAWING.signpost.z), trees: [] };

describe("a curved map in the picture tools and the web checks", () => {
  test("is the drawing's layout, with a kind for each shape in the layout's order", () => {
    expect(layoutOf(CURVED_DRAWING, drawnLayout).layout.blocks).toEqual(layout.blocks);
    expect(kindsOf(CURVED_DRAWING)).toEqual(["water", "cliff", "rock", "greattree", "mesa", "thicket"]);
    expect(layout.blocks.map(({ shape }) => shape)).toEqual(["curve", "curve", "curve", "curve", "curve", "outline"]);
  });

  test("the tools' own test of what is solid agrees with the room's", () => {
    for (let x = layout.edges.minX; x < layout.edges.maxX; x += 0.37) {
      for (let z = layout.edges.minZ; z < layout.edges.maxZ; z += 0.37) {
        expect(layout.blocks.some((block) => inside(block, x, z)), `${x}, ${z}`).toBe(isBlocked(layout, { x, z }));
        expect(layout.blocks.some((block) => inside(block, x, z, 0.8)), `${x}, ${z}`).toBe(!isClearBy(layout, { x, z }, 0.8));
      }
    }
  });

  test("the outline is painted as everything outside it, held to the picture", () => {
    const outline = layout.blocks.at(-1);
    const [frame, ground] = path(outline, (x) => x, (z) => z).split("Z").filter(Boolean);
    expect(frame).toBe(`M${outline.minX.toFixed(2)} ${outline.minZ.toFixed(2)}L${outline.maxX.toFixed(2)} ${outline.minZ.toFixed(2)}L${outline.maxX.toFixed(2)} ${outline.maxZ.toFixed(2)}L${outline.minX.toFixed(2)} ${outline.maxZ.toFixed(2)}`);
    const depths = ground.replace(/[MQ]/g, " ").trim().split(/\s+/).filter((_, i) => i % 2 === 1).map(Number);
    expect(Math.min(...depths)).toBeGreaterThanOrEqual(outline.minZ);
  });

  test("a box's painting is left as it was, a curve's is cut to its edge", () => {
    expect(clippedTo({ shape: "box" }, (x) => x, (z) => z, "<g/>", "stroke")).toBe("<g/>");
    expect(clippedTo(layout.blocks[0], (x) => x, (z) => z, "<g/>")).toMatch(/^<clipPath id="(curve\d+)"><path d="M[^"]+Z"\/><\/clipPath><g clip-path="url\(#\1\)"><g\/><\/g>$/);
  });

  test("the outline is painted first, so a pond or a rock that leans on it shows whole, and the sky covers what rises past the horizon", () => {
    const { svg } = guideSvg(spec, CURVED_DRAWING);
    const fills = [...svg.matchAll(/fill="(#\w+)" stroke="#\w+" stroke-width="3" stroke-linejoin="round"/g)].map(([, fill]) => fill);
    expect(fills[0]).toBe(BLOCK_KINDS.thicket.fill);
    expect(fills.slice(1)).toEqual(["water", "cliff", "rock", "greattree", "mesa"].map((kind) => BLOCK_KINDS[kind].fill));
    expect(svg.lastIndexOf("#cdeef0")).toBeGreaterThan(svg.lastIndexOf('stroke-linejoin="round"'));
  });

  test("the guide and the stand-in draw every shape", () => {
    const { svg } = guideSvg(spec, CURVED_DRAWING);
    expect(svg.match(/stroke-width="3" stroke-linejoin="round"/g)).toHaveLength(6);
    const standIn = standInSvg(spec, CURVED_DRAWING, STAND_IN_LOOKS.mountains1).svg;
    expect(standIn.match(/<clipPath id="curve/g)).toHaveLength(6);
    expect(standIn).not.toContain("NaN");
  });

  test("ground details keep off the shapes", () => {
    const { sites } = trailSites("curved", spec);
    expect(sites.length).toBeGreaterThan(30);
    for (const site of sites) expect(isClearBy(layout, site, 1.2)).toBe(true);
  });

  test("a web check's fighter finds its way between the gates", () => {
    const ground = { edges: layout.edges, blocks: layout.blocks, trees: [], gates: [] };
    for (const from of portals) {
      for (const to of portals) {
        if (from === to) continue;
        let me = { x: from.x, z: from.z };
        for (let hop = 0; hop < 400 && Math.hypot(me.x - to.x, me.z - to.z) > 0.7; hop++) {
          const way = pathTo(ground, me, to, { near: 0.7 });
          expect(way, `${from.to} to ${to.to}`).not.toBeNull();
          me = way.length === 1 ? me : headFor(ground, way);
          expect(isBlocked(layout, me)).toBe(false);
        }
        expect(Math.hypot(me.x - to.x, me.z - to.z)).toBeLessThanOrEqual(0.7);
      }
    }
  });
});

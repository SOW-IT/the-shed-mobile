// The plains-pierce-charge web check keeps its lunges off The Plains 1's gates
// and inside its edges, with the gates and edges written out in the check. If
// the map moves and the check doesn't, it goes back to failing now and then,
// so this compares the two in `ci`, on the PR that moves them.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { inBounds, PLAINS } from "../../shared/plains";

const source = readFileSync(new URL("../verify/checks/plains-pierce-charge.web.mjs", import.meta.url), "utf8");
const written = (name) => {
  const line = new RegExp(`^const ${name} = (.+);$`, "m").exec(source);
  if (!line) throw new Error(`plains-pierce-charge.web.mjs has no "const ${name} = …;" line`);
  return JSON.parse(line[1].replace(/(\w+):/g, '"$1":'));
};

describe("plains-pierce-charge's map", () => {
  test("has The Plains 1's gates", () => {
    expect(written("GATES")).toEqual(PLAINS.plains1.portals.map(({ x, z }) => ({ x, z })));
  });

  test("has the map's edges", () => {
    const low = inBounds({ x: -99, z: -99 }, "plains1");
    const high = inBounds({ x: 99, z: 99 }, "plains1");
    expect(written("BOUNDS")).toEqual({ minX: low.x, maxX: high.x, minZ: low.z, maxZ: high.z });
  });
});

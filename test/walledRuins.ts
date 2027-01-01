import { afterAll, beforeAll } from "vitest";
import { PLAINS } from "../shared/plains";
import { drawnLayout } from "../shared/plainsLayout";

const { layout, at } = drawnLayout({ round: 2, w: 28, d: 16, boxes: [[13, 0, 1.5, 5.5], [13, 10.5, 1.5, 5.5]] });
const GATES = [at(22, 0.6), at(0.8, 8)];
const TREES = [[4, 4.4], [-4.6, -4.4], [-4.6, 4.4], [10.4, 2.2], [4, -2.4], [-9.4, -4.4]] as const;

export const onWalledRuins = () => {
  const ruins = PLAINS.ruins1;
  beforeAll(() => {
    PLAINS.ruins1 = {
      ...ruins,
      layout,
      start: at(23.2, 3.6),
      portals: ruins.portals.map((portal, i) => ({ ...portal, ...GATES[i] })),
      signpost: ruins.signpost && { ...ruins.signpost, ...at(25.2, 3.4) },
      trees: TREES.map(([x, z], i) => ({ id: `ruins1-${i}`, kind: i % 2 === 0 ? ("pine" as const) : ("round" as const), x, z })),
    };
  });
  afterAll(() => {
    PLAINS.ruins1 = ruins;
  });
};

import { PLAINS } from "../shared/plains";
import { FIRST_LAYOUT } from "../shared/plainsLayout";

export const REAL_MEADOW: (typeof PLAINS)["plains1"] = PLAINS.plains1;

const GATES = [
  { x: -10.6, z: 7.6 },
  { x: 10.6, z: -7.4 },
];
const TREES = [[-6, -3.2], [-1.6, -4.4], [6.6, -3.6], [-2.6, 1.8], [3.6, 2], [6.4, 1], [-6.6, 2.4]] as const;

export const openMeadow = (): (typeof PLAINS)["plains1"] => ({
  ...REAL_MEADOW,
  layout: FIRST_LAYOUT,
  start: { x: -9.4, z: 6.4 },
  portals: REAL_MEADOW.portals.map(({ to, title }, i) => ({ to, title, ...GATES[i] })),
  signpost: REAL_MEADOW.signpost && { ...REAL_MEADOW.signpost, x: -7.6, z: 5 },
  trees: TREES.map(([x, z], i) => ({ id: `plains1-${i}`, kind: "round", x, z })),
});

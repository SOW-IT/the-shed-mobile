import { PLAINS } from "../shared/plains";
import { drawnLayout } from "../shared/plainsLayout";

const { layout, at } = drawnLayout({ round: 1, w: 32, d: 18, crowd: 1.35, boxes: [[0, 11, 10, 7], [22, 11, 10, 7], [11, 0, 10, 6]] });
const GATES = [at(0.8, 5.5), at(31.2, 5.5), at(16, 17.2)];
const TREES = [[-11.6, -4.4], [11.6, -4.4], [-1.6, 5.4], [2.4, 3.8]] as const;
const forest = PLAINS.forest1;

PLAINS.forest1 = {
  ...forest,
  layout,
  start: at(2.5, 5.6),
  portals: forest.portals.map((portal, i) => ({ ...portal, ...GATES[i] })),
  signpost: forest.signpost && { ...forest.signpost, ...at(3.6, 8.2) },
  trees: forest.trees.map((tree, i) => ({ ...tree, x: TREES[i][0], z: TREES[i][1] })),
};

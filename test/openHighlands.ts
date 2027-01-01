import { PLAINS, type PlainsMap } from "../shared/plains";
import { drawnLayout } from "../shared/plainsLayout";

const CROSS = drawnLayout({ round: 2, w: 28, d: 20, boxes: [[0, 0, 7, 5.5], [21, 0, 7, 5.5], [0, 14.5, 7, 5.5], [21, 14.5, 7, 5.5]] });
const CORNER = drawnLayout({ round: 2, w: 30, d: 20, boxes: [[0, 10, 18, 10]] });

const open = (map: PlainsMap, { layout, at }: typeof CROSS, start: readonly [number, number], sign: readonly [number, number], gates: readonly (readonly [number, number])[], trees: readonly (readonly [number, number])[]) => {
  const spec = PLAINS[map];
  PLAINS[map] = {
    ...spec,
    layout,
    start: at(...start),
    portals: spec.portals.map((portal, i) => ({ ...portal, ...at(...gates[i]) })),
    signpost: spec.signpost && { ...spec.signpost, ...at(...sign) },
    trees: spec.trees.map((tree, i) => ({ ...tree, x: trees[i][0], z: trees[i][1] })),
  };
};

open("highlands2", CROSS, [25.5, 10], [24, 7.6], [[27.2, 10], [0.8, 10], [14, 19.2]], [[-2.2, -4.4], [3.4, -4.2], [2.7, -1], [-3.8, 5], [4.5, 3.5], [2.2, 8.4]]);
open("highlands3", CORNER, [24, 17.5], [27, 16.4], [[24, 19.2], [0.8, 5]], [[10.3, -4.4], [10.6, -0.2], [11.4, 5], [6.5, 6.8], [-10.2, -1.6], [-5.6, -1.6]]);

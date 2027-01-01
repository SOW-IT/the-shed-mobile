import { drawnLayout } from "../shared/plainsLayout";

export const CURVED_DRAWING = {
  id: "curved",
  title: "A made-up curved map",
  nick: "Six Shapes",
  area: "forest",
  w: 44,
  d: 28,
  blocks: [],
  ovals: [],
  outline: {
    kind: "thicket",
    points: [[0, 9], [2, 3], [9, 0], [17, 0], [22, 4], [27, 0], [35, 0], [42, 3], [44, 10], [41, 17], [44, 23], [36, 28], [28, 27], [22, 22], [16, 27], [8, 28], [1, 24], [4, 17]],
  },
  curves: [
    { kind: "water", points: [[7.5, 8], [9, 6.5], [12, 7], [13, 9], [10, 10]] },
    { kind: "cliff", points: [[32, 6], [36, 7], [37.5, 11], [35, 15.3], [32.5, 14.8], [34.8, 11], [34, 8.8], [31.5, 8.2]] },
    { kind: "rock", points: [[9.4, 19], [11.2, 17.2], [14, 18], [14.4, 20], [11.2, 21]] },
    { kind: "greattree", points: [[19.5, 13], [22, 11.5], [25, 13], [22.5, 15]] },
    { kind: "mesa", points: [[29.5, 21.4], [32, 20.5], [35, 21.4], [32.5, 22.5]] },
  ],
  gates: [
    { x: 0.8, z: 9, side: "W", to: "west" },
    { x: 31, z: 0.6, side: "N", to: "north" },
    { x: 36, z: 27.2, side: "S", to: "south" },
  ],
  signpost: { x: 5, z: 5 },
  boss: { x: 29, z: 10.5, name: "Boss" },
  paths: [[[0, 9], [5, 11], [15, 11], [19, 9], [27, 9], [29, 4], [31, 0]], [[27, 9], [27, 17], [36, 25], [36, 28]]],
  plays: "Two lobes and a waist.",
} as const;

const { w, d, curves, outline } = CURVED_DRAWING;
export const CURVED = drawnLayout({ round: 9, w, d, curves: curves.map(({ points }) => points), outline: outline.points });

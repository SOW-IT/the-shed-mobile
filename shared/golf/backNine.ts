import { block, fence, flat, outline, oval, pool, post, RAIL_TOP, rect, seconds, slope } from "./parts";
import type { Block, Hole, Slider, Spinner } from "./physics";

const HALF = 2.2;

const NOTHING = { slabs: [], rails: [], blocks: [], posts: [], ponds: [], sands: [], gates: [], sliders: [], spinners: [], tunnels: [] };

const across = (x: number, z: number, wide: number, travel: number, every: number): Slider => ({
  ...block(rect(x - wide / 2, z - 0.2, x + wide / 2, z + 0.2), 0, 0.55),
  axis: "x",
  travel,
  period: seconds(every),
});

const blade = (x: number, z: number, reach: number, every: number): Spinner => ({ x, z, reach, thick: 0.13, base: 0, top: 0.45, period: seconds(every) });

const wallAt = (z: number, from: number, to: number, gaps: readonly (readonly [number, number])[], thick = 0.2): Block[] => {
  const edges = [from, ...gaps.flat(), to];
  return Array.from({ length: edges.length / 2 }, (_, i) => block(rect(edges[i * 2], z - thick, edges[i * 2 + 1], z + thick)));
};

const windmill = (door: number, z: number, from: number, to: number, every: number): Pick<Hole, "blocks" | "gates"> => ({
  blocks: [block(rect(from, z - 0.8, door - 0.6, z + 0.8), 0, 0.8), block(rect(door + 0.6, z - 0.8, to, z + 0.8), 0, 0.8)],
  gates: [{ ...block(rect(door - 0.6, z + 0.45, door + 0.6, z + 0.8), 0, 0.8), period: seconds(every), shut: Math.round(seconds(every) * 0.4) }],
});

const switchback = (): Omit<Hole, "par"> => {
  const floor = rect(-6.6, -6.5, 6.6, 6.5);
  return {
    ...NOTHING,
    kind: "switchback",
    name: "Switchback",
    tee: { x: -4.4, z: 5.3 },
    cup: { x: 4.4, z: -5.2 },
    slabs: [flat(floor)],
    rails: outline([floor]),
    blocks: [block(rect(-2.4, -3.4, -2, 6.5)), block(rect(2, -6.5, 2.4, 3.4))],
    posts: [post(-4.9, 0.8), post(-3.7, -1.4), post(0, 0), post(4.9, 1.2), post(3.7, -1.6)],
    sands: [oval(-0.3, -5.1, 1.3, 0.8), oval(0.4, 5.1, 1.3, 0.8)],
  };
};

const causeway = (): Omit<Hole, "par"> => {
  const floor = rect(-3.2, -9, 3.2, 9);
  return {
    ...NOTHING,
    kind: "causeway",
    name: "The Causeway",
    tee: { x: 0.6, z: 7.8 },
    cup: { x: -1.6, z: -7.6 },
    slabs: [flat(floor)],
    rails: outline([floor]),
    ponds: [
      pool(rect(-0.7, 2.8, 3.2, 5.4)),
      pool(rect(-3.2, 2.8, -2.7, 5.4)),
      pool(rect(-3.2, -2.6, 0.6, 0.4)),
      pool(rect(2.7, -2.6, 3.2, 0.4)),
      pool(rect(0, -6.2, 3.2, -4.8)),
    ],
    posts: [post(1.7, -3.7, 0.3)],
  };
};

const rushHour = (): Omit<Hole, "par"> => {
  const floor = rect(-HALF, -11, HALF, 11);
  return {
    ...NOTHING,
    kind: "rushHour",
    name: "Rush Hour",
    tee: { x: 0, z: 9.9 },
    cup: { x: 1.2, z: -9.8 },
    slabs: [flat(floor)],
    rails: outline([floor]),
    sliders: [across(0, 6.4, 1.7, 0.9, 4), across(0, 3, 1.9, -0.8, 3), across(0, -0.6, 1.7, 0.9, 2.5), across(0, -4.2, 1.9, -0.8, 2)],
    blocks: [...wallAt(-7.4, -HALF, HALF, [[-1.7, -0.6]])],
    sands: [oval(-1.2, 1.2, 0.8, 0.7), oval(1.2, -2.4, 0.8, 0.7)],
  };
};

const doubleLeap = (): Omit<Hole, "par"> => {
  const rise = 0.55;
  const middle = 0.3;
  return {
    ...NOTHING,
    kind: "doubleLeap",
    name: "The Double Leap",
    tee: { x: -0.9, z: 10 },
    cup: { x: 1.1, z: -9.9 },
    slabs: [flat(rect(-HALF, 7, HALF, 11)), slope(rect(-HALF, 5.4, HALF, 7), rise, 0), flat(rect(-HALF, -11, HALF, 5.4)), slope(rect(middle, -3, HALF, -1.4), rise, 0)],
    rails: [
      ...fence([
        [-HALF, 11],
        [-HALF, 7],
        [-HALF, 5.4, rise],
        [-HALF, -11],
        [HALF, -11],
        [HALF, 5.4, rise],
        [HALF, 7],
        [HALF, 11],
      ]),
      { ax: HALF, az: -1.4, bx: HALF, bz: -3, top: rise + RAIL_TOP },
    ],
    ponds: [pool(rect(-HALF, 3.4, HALF, 5.4)), pool(rect(-HALF, -5.2, HALF, -3)), pool(rect(-HALF, -9.2, -0.4, -7.9))],
    blocks: [...wallAt(0.4, -HALF, HALF, [[-1.8, -0.6]]), block(rect(-HALF, -1.8, middle, -1.4)), block(rect(middle - 0.06, -3, middle + 0.06, -1.4), 0, rise)],
    posts: [post(1.1, -8.4, 0.34)],
  };
};

const warren = (): Omit<Hole, "par"> => {
  const floor = rect(-5, -7, 5, 7);
  return {
    ...NOTHING,
    kind: "warren",
    name: "The Warren",
    tee: { x: 0, z: 5.9 },
    cup: { x: 3.4, z: -5.6 },
    slabs: [flat(floor)],
    rails: outline([floor]),
    blocks: [block(rect(-5, 1.8, 5, 2.2)), block(rect(-0.2, -7, 0.2, 1.8)), block(rect(0.2, -3.2, 3.4, -2.8))],
    tunnels: [
      { from: { x: -3.6, z: 3 }, to: { x: -2.6, z: 0.8 }, r: 0.3, dx: 0, dz: -1 },
      { from: { x: 0, z: 2.9 }, to: { x: 4, z: 6 }, r: 0.3, dx: -1, dz: 0 },
      { from: { x: 3.6, z: 3 }, to: { x: -4, z: 6 }, r: 0.3, dx: 1, dz: 0 },
      { from: { x: -4.2, z: -6 }, to: { x: 1.2, z: 0.8 }, r: 0.3, dx: 0, dz: -1 },
      { from: { x: -1, z: -6.2 }, to: { x: 0, z: 4.6 }, r: 0.3, dx: 0, dz: 1 },
    ],
    posts: [post(-1.8, 3.6, 0.32), post(1.8, 3.6, 0.32), post(-2.6, -3, 0.34), post(-3.9, -4.4, 0.3), post(1.8, -1, 0.34)],
    sands: [oval(1.4, -5.4, 0.8, 1)],
  };
};

const ridge = (): Omit<Hole, "par"> => {
  const high = 0.8;
  const [left, right] = [-3.4, 3.4];
  const water = [rect(left, -6, -2.4, 7), rect(-0.8, 0.6, right, 7), rect(2.4, -6, right, 0.6), rect(-2.4, -6, 0.9, -0.9)];
  return {
    ...NOTHING,
    kind: "ridge",
    name: "The Ridge",
    tee: { x: -1.6, z: 8.8 },
    cup: { x: -1.8, z: -8.6 },
    slabs: [...[rect(left, 7, right, 10), rect(left, -10, right, -6), ...water].map((area) => flat(area)), slope(rect(-2.4, 4.6, -0.8, 7), high, 0), flat(rect(-2.4, 0.6, -0.8, 4.6), high), flat(rect(-2.4, -0.9, 2.4, 0.6), high), flat(rect(0.9, -4, 2.4, -0.9), high), slope(rect(0.9, -6, 2.4, -4), 0, high)],
    rails: outline([rect(left, -10, right, 10)]),
    ponds: water.map((area) => pool(area)),
    posts: [post(-0.2, -7.4, 0.34), post(-1.6, -7.2, 0.3)],
  };
};

const clockwork = (): Omit<Hole, "par"> => {
  const floors = [rect(-6.4, -2.6, -2, 8), rect(-6.4, -7, 6.4, -2.6), rect(2, -2.6, 6.4, 8)];
  return {
    ...NOTHING,
    kind: "clockwork",
    name: "Clockwork",
    tee: { x: -4.2, z: 6.9 },
    cup: { x: 4.6, z: 6.8 },
    slabs: floors.map((floor) => flat(floor)),
    rails: outline(floors),
    spinners: [blade(-4.2, 3.4, 1.7, 3), blade(-4.2, -4.8, 1.7, 2.5), blade(4.2, -4.8, 1.7, 2.5), blade(4.2, 1.6, 1.7, 2)],
    sliders: [across(-4.2, 0, 1.8, 0.85, 3)],
    blocks: [...wallAt(-4.8, -0.2, 0.2, [], 0.9), ...wallAt(4.6, 2, 6.4, [[2.5, 3.6]])],
  };
};

const gauntlet = (): Omit<Hole, "par"> => {
  const floor = rect(-HALF, -13, HALF, 13);
  const mill = windmill(-1.1, 4.6, -HALF, HALF, 2);
  return {
    ...NOTHING,
    kind: "gauntlet",
    name: "The Gauntlet",
    tee: { x: 1, z: 11.9 },
    cup: { x: -1.1, z: -11.8 },
    slabs: [flat(floor)],
    rails: outline([floor]),
    ponds: [pool(rect(-HALF, 7, 0.1, 8.6)), pool(rect(1.7, 7, HALF, 8.6)), pool(rect(0.1, -4.2, HALF, -2.4)), pool(rect(-HALF, -4.2, -1.6, -2.4)), pool(rect(0.2, -10.4, HALF, -9.2))],
    blocks: [...mill.blocks, ...wallAt(-6.8, -HALF, HALF, [[-0.4, 1.5]])],
    gates: mill.gates,
    sliders: [across(0.55, -6.8, 0.9, 0.5, 1.8)],
    spinners: [blade(0, 1.4, 1.5, 2.6)],
    sands: [oval(1.2, 6.2, 0.7, 0.5)],
  };
};

const longRoad = (): Omit<Hole, "par"> => {
  const floor = rect(-7.4, -10, 7.4, 10);
  const mill = windmill(5, -3.6, 2.8, 7.4, 1.8);
  return {
    ...NOTHING,
    kind: "longRoad",
    name: "The Long Road",
    tee: { x: -5, z: 8.8 },
    cup: { x: 5, z: -8.4 },
    slabs: [flat(floor)],
    rails: outline([floor]),
    blocks: [block(rect(-2.8, -5.4, -2.4, 10)), block(rect(2.4, -10, 2.8, 5.4)), ...wallAt(-1.6, -7.4, -2.8, [[-4.2, -3]]), ...mill.blocks],
    ponds: [pool(rect(-7.4, 3.6, -5.9, 5.2)), pool(rect(-4.1, 3.6, -2.8, 5.2)), pool(rect(-2.4, -1.2, -0.9, 1.2)), pool(rect(0.9, -1.2, 2.4, 1.2)), pool(rect(2.8, -7.2, 4.1, -5.8)), pool(rect(5.8, -7.2, 7.4, -5.8))],
    sliders: [across(-5.1, 1.4, 1.8, 0.95, 2.5)],
    spinners: [blade(5, 1.8, 1.8, 2.2)],
    gates: mill.gates,
    sands: [oval(-5, -8.4, 1.4, 1), oval(0, 8.6, 1.4, 0.9)],
    posts: [post(0, -4, 0.34), post(0, 4, 0.34)],
  };
};

export const MOST_HITS = 12;

const INWARD: readonly (readonly [par: number, build: () => Omit<Hole, "par">])[] = [
  [4, switchback],
  [4, rushHour],
  [4, doubleLeap],
  [5, warren],
  [5, clockwork],
  [5, causeway],
  [6, ridge],
  [6, gauntlet],
  [6, longRoad],
];

export const backNine = (): Hole[] => INWARD.map(([par, build]) => ({ ...build(), par, limit: MOST_HITS }));

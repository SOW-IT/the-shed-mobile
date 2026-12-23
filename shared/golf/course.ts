import { compassWay, type Block, type Gate, type Hole, type Patch, type Post, type Rail, type Rect, type Slab, type Slider, type Spot } from "./physics";

export const GOLF_RULES = 1;
export const MAX_HITS = 8;

const HALF = 2.2;
const NEAR = 6.5;
const FAR = -6.5;
const RAIL_TOP = 0.36;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type Dice = { between: (low: number, high: number) => number; sign: () => number; below: (n: number) => number };

const seedOf = (text: string): number => {
  let seed = 2166136261;
  for (let i = 0; i < text.length; i++) seed = Math.imul(seed ^ text.charCodeAt(i), 16777619);
  return seed >>> 0;
};

const diceFrom = (text: string): Dice => {
  let seed = seedOf(text);
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    between: (low, high) => Math.round((low + next() * (high - low)) * 20) / 20,
    sign: () => (next() < 0.5 ? -1 : 1),
    below: (n) => Math.floor(next() * n),
  };
};

const rect = (x0: number, z0: number, x1: number, z1: number): Rect => ({
  x0: Math.min(x0, x1),
  z0: Math.min(z0, z1),
  x1: Math.max(x0, x1),
  z1: Math.max(z0, z1),
});
const flat = (area: Rect, y = 0): Slab => ({ ...area, low: y, high: y, axis: "z" });
const slope = (area: Rect, far: number, near: number): Slab => ({ ...area, low: far, high: near, axis: "z" });
const block = (area: Rect, base = 0, tall = 0.5): Block => ({ ...area, base, top: base + tall });
const post = (x: number, z: number, r = 0.34, base = 0): Post => ({ x, z, r, base });
const pool = (area: Rect, round = false): Patch => ({ ...area, round });
const oval = (x: number, z: number, rx: number, rz: number) => pool(rect(x - rx, z - rz, x + rx, z + rz), true);

const fence = (corners: readonly (readonly [x: number, z: number, ground?: number])[]): Rail[] =>
  corners.map(([ax, az, a = 0], i) => {
    const [bx, bz, b = 0] = corners[(i + 1) % corners.length];
    return { ax, az, bx, bz, top: Math.max(a, b) + RAIL_TOP };
  });

const leaning = (area: Rect, left: number, right: number): Slab => ({ ...area, low: left, high: right, axis: "x" });
const seconds = (n: number) => Math.round(n * 120);

const arc = (x: number, z: number, r: number, from: number, to: number, bends = 8): Corner[] =>
  Array.from({ length: bends + 1 }, (_, i) => {
    const way = compassWay(from + ((to - from) * i) / bends);
    return [x + way.x * r, z + way.z * r] as const;
  });

const wall = (corners: readonly Corner[]): Rail[] =>
  corners.slice(1).map(([bx, bz], i) => ({ ax: corners[i][0], az: corners[i][1], bx, bz, top: RAIL_TOP }));

const mirrored = (rails: readonly Rail[], side: number): Rail[] => rails.map((rail) => ({ ...rail, ax: rail.ax * side, bx: rail.bx * side }));

const LANE = rect(-HALF, FAR, HALF, NEAR);
const laneFence = fence([
  [-HALF, NEAR],
  [-HALF, FAR],
  [HALF, FAR],
  [HALF, NEAR],
]);

type Corner = readonly [x: number, z: number];
type Parts = Partial<Omit<Hole, "kind" | "name" | "par" | "tee" | "cup">> & { tee: Spot; cup: Spot };
type Design = { name: string; par: number; hard: number; like: string; build: (dice: Dice) => Parts };

const lane = (parts: Parts): Parts => ({ slabs: [flat(LANE)], rails: laneFence, ...parts });

const DESIGNS = {
  zigzag: {
    name: "Zigzag",
    par: 2,
    hard: 2,
    like: "walls",
    build: (d) => {
      const side = d.sign();
      const reach = d.between(0.3, 0.8);
      const first = d.between(1.8, 2.6);
      const second = d.between(-2.4, -1.6);
      return lane({
        tee: { x: side * -1.1, z: 5.4 },
        cup: { x: side * d.between(0.6, 1.3), z: -5.3 },
        blocks: [
          block(rect(side * -HALF, first - 0.2, side * reach, first + 0.2)),
          block(rect(side * HALF, second - 0.2, side * -reach, second + 0.2)),
        ],
      });
    },
  },
  pinball: {
    name: "Pinball",
    par: 3,
    hard: 2,
    like: "posts",
    build: (d) => {
      const shift = d.between(-0.4, 0.4);
      return lane({
        tee: { x: d.between(-1.2, 1.2), z: 5.4 },
        cup: { x: d.between(-1, 1), z: -5 },
        posts: [post(shift, 2.4), post(shift - 1.15, 0.6), post(shift + 1.15, 0.6), post(-shift, -1.2), post(-1.35, -2.8), post(1.35, -2.8)],
      });
    },
  },
  bunkers: {
    name: "Bunkers",
    par: 2,
    hard: 1,
    like: "sand",
    build: (d) => {
      const side = d.sign();
      return lane({
        tee: { x: side * d.between(-1.2, 0), z: 5.4 },
        cup: { x: side * d.between(0.2, 1), z: -4.8 },
        sands: [oval(side * -1.1, d.between(0.6, 1.6), 1, 1.3), oval(side * 1.15, d.between(-2.2, -1.4), 0.95, 1.2), oval(side * -1.2, -4.6, 0.8, 1.1)],
      });
    },
  },
  pond: {
    name: "Lily Pond",
    par: 2,
    hard: 2,
    like: "water",
    build: (d) => {
      const side = d.sign();
      return lane({
        tee: { x: side * 0.9, z: 5.4 },
        cup: { x: side * d.between(0.2, 1), z: -5 },
        ponds: [oval(side * d.between(0.5, 0.75), d.between(-0.6, 0.8), 1.35, 1.9)],
        posts: [post(side * -1.2, -3.2, 0.3)],
      });
    },
  },
  dogleg: {
    name: "Dogleg",
    par: 2,
    hard: 1,
    like: "corner",
    build: (d) => {
      const s = d.sign();
      const cupX = d.between(2.2, 3);
      return {
        tee: { x: s * -2.1, z: 5.2 },
        cup: { x: s * cupX, z: d.between(-3.6, -2.6) },
        slabs: [flat(rect(s * -3.6, -5, s * -0.6, 6.3)), flat(rect(s * -0.6, -5, s * 3.9, -1.4))],
        rails: fence([
          [s * -3.6, 6.3],
          [s * -3.6, -3.4],
          [s * -2, -5],
          [s * 3.9, -5],
          [s * 3.9, -1.4],
          [s * -0.6, -1.4],
          [s * -0.6, 6.3],
        ]),
        sands: [oval(s * 0.7, -2.2, 0.8, 0.6)],
      };
    },
  },
  plateau: {
    name: "The Climb",
    par: 2,
    hard: 1,
    like: "slope",
    build: (d) => {
      const rise = d.between(0.7, 1);
      return {
        tee: { x: d.between(-1.1, 1.1), z: 5.4 },
        cup: { x: d.between(-1.1, 1.1), z: d.between(-5, -4) },
        slabs: [flat(rect(-HALF, 1.6, HALF, NEAR)), slope(rect(-HALF, -1.6, HALF, 1.6), rise, 0), flat(rect(-HALF, FAR, HALF, -1.6), rise)],
        rails: fence([
          [-HALF, NEAR],
          [-HALF, 1.6],
          [-HALF, -1.6, rise],
          [-HALF, FAR, rise],
          [HALF, FAR, rise],
          [HALF, -1.6, rise],
          [HALF, 1.6],
          [HALF, NEAR],
        ]),
      };
    },
  },
  hump: {
    name: "Camel Hump",
    par: 2,
    hard: 1,
    like: "slope",
    build: (d) => {
      const rise = d.between(0.35, 0.5);
      const side = d.sign();
      return {
        tee: { x: side * -0.9, z: 5.4 },
        cup: { x: side * d.between(0.3, 1.2), z: -5 },
        slabs: [
          flat(rect(-HALF, 3, HALF, NEAR)),
          slope(rect(-HALF, 1, HALF, 3), rise, 0),
          slope(rect(-HALF, -1, HALF, 1), 0, rise),
          flat(rect(-HALF, FAR, HALF, -1)),
        ],
        rails: fence([
          [-HALF, NEAR],
          [-HALF, 3],
          [-HALF, 1, rise],
          [-HALF, -1],
          [-HALF, FAR],
          [HALF, FAR],
          [HALF, -1],
          [HALF, 1, rise],
          [HALF, 3],
          [HALF, NEAR],
        ]),
        posts: [post(side * d.between(-0.4, 0.2), -2.8)],
      };
    },
  },
  bridge: {
    name: "The Bridge",
    par: 3,
    hard: 3,
    like: "water",
    build: (d) => {
      const middle = d.between(-0.7, 0.7);
      const wide = d.between(0.65, 0.8);
      return lane({
        tee: { x: d.between(-1, 1), z: 5.4 },
        cup: { x: d.between(-1.1, 1.1), z: -4.8 },
        ponds: [pool(rect(-HALF, -1.6, middle - wide, 1.6)), pool(rect(middle + wide, -1.6, HALF, 1.6))],
      });
    },
  },
  funnel: {
    name: "The Funnel",
    par: 2,
    hard: 1,
    like: "funnel",
    build: (d) => {
      const gap = d.between(0.55, 0.75);
      const middle = d.between(-0.6, 0.6);
      return {
        tee: { x: d.between(-1.2, 1.2), z: 5.4 },
        cup: { x: middle + d.between(-0.6, 0.6), z: -5.1 },
        slabs: [flat(LANE)],
        rails: [
          ...laneFence,
          { ax: -HALF, az: 1.8, bx: middle - gap, bz: -1.4, top: RAIL_TOP },
          { ax: HALF, az: 1.8, bx: middle + gap, bz: -1.4, top: RAIL_TOP },
        ],
        sands: [oval(middle > 0 ? -1.2 : 1.2, -4.8, 0.7, 1)],
      };
    },
  },
  hairpin: {
    name: "Hairpin",
    par: 2,
    hard: 2,
    like: "turn",
    build: (d) => {
      const s = d.sign();
      return {
        tee: { x: s * -1.9, z: 4.4 },
        cup: { x: s * 1.9, z: d.between(2.8, 4) },
        slabs: [flat(rect(-3.5, -5.2, 3.5, 5.4))],
        rails: fence([
          [-3.5, 5.4],
          [-3.5, -3.4],
          [-1.7, -5.2],
          [1.7, -5.2],
          [3.5, -3.4],
          [3.5, 5.4],
        ]),
        blocks: [block(rect(-0.2, -2.2, 0.2, 5.4))],
        posts: [post(s * 1.9, d.between(-0.6, 0.4), 0.32)],
      };
    },
  },
  shuttle: {
    name: "The Shuttle",
    par: 2,
    hard: 1,
    like: "slider",
    build: (d) => {
      const z = d.between(-1.2, 0.2);
      const slider: Slider = { ...block(rect(-0.75, z - 0.25, 0.75, z + 0.25), 0, 0.55), axis: "x", travel: 0.95, period: 120 * (3 + d.below(3)) };
      return lane({
        tee: { x: d.between(-0.8, 0.8), z: 5.4 },
        cup: { x: d.between(-0.9, 0.9), z: -4.9 },
        sliders: [slider],
        blocks: [block(rect(-HALF, 2.5, -1.45, 2.9)), block(rect(1.45, 2.5, HALF, 2.9))],
      });
    },
  },
  gully: {
    name: "The Gully",
    par: 2,
    hard: 1,
    like: "slope",
    build: (d) => {
      const rise = d.between(0.75, 0.95);
      const side = d.sign();
      const ends = [FAR, NEAR].flatMap((z) => [
        { ax: -HALF, az: z, bx: -0.6, bz: z, top: rise + RAIL_TOP },
        { ax: -0.6, az: z, bx: 0.6, bz: z, top: RAIL_TOP },
        { ax: 0.6, az: z, bx: HALF, bz: z, top: rise + RAIL_TOP },
      ]);
      return {
        tee: { x: side * 1.6, z: 5.4 },
        cup: { x: side * d.between(-0.3, 0.3), z: -5 },
        slabs: [leaning(rect(-HALF, FAR, -0.6, NEAR), rise, 0), flat(rect(-0.6, FAR, 0.6, NEAR)), leaning(rect(0.6, FAR, HALF, NEAR), 0, rise)],
        rails: [...ends, ...[-HALF, HALF].map((x) => ({ ax: x, az: NEAR, bx: x, bz: FAR, top: rise + RAIL_TOP }))],
        posts: [post(side * d.between(-0.25, 0.25), d.between(-1.5, 1), 0.3)],
      };
    },
  },
  steps: {
    name: "The Steps",
    par: 2,
    hard: 1,
    like: "drop",
    build: (d) => {
      const side = d.sign();
      const [top, middle] = [1, 0.5];
      const [first, second] = [d.between(1.8, 2.6), d.between(-2, -1.2)];
      return {
        tee: { x: side * d.between(-1.3, -0.6), z: 5.4 },
        cup: { x: side * d.between(0.5, 1.3), z: -4.8 },
        slabs: [flat(rect(-HALF, first, HALF, NEAR), top), flat(rect(-HALF, second, HALF, first), middle), flat(rect(-HALF, FAR, HALF, second))],
        rails: [
          { ax: -HALF, az: NEAR, bx: HALF, bz: NEAR, top: top + RAIL_TOP },
          { ax: -HALF, az: FAR, bx: HALF, bz: FAR, top: RAIL_TOP },
          ...[-HALF, HALF].flatMap((x) => [
            { ax: x, az: NEAR, bx: x, bz: first, top: top + RAIL_TOP },
            { ax: x, az: first, bx: x, bz: second, top: middle + RAIL_TOP },
            { ax: x, az: second, bx: x, bz: FAR, top: RAIL_TOP },
          ]),
        ],
        blocks: [block(rect(-HALF, first, HALF, first + 0.1), middle, top - middle - 0.04), block(rect(-HALF, second, HALF, second + 0.1), 0, middle - 0.04)],
        posts: [post(side * -0.2, -3.2)],
      };
    },
  },
  leap: {
    name: "The Leap",
    par: 2,
    hard: 2,
    like: "jump",
    build: (d) => {
      const rise = d.between(0.45, 0.6);
      const lip = 1.4;
      const shore = d.between(-0.4, 0);
      const x = d.sign() * d.between(0.5, 1.3);
      return {
        tee: { x: d.between(-0.9, 0.9), z: 5.4 },
        cup: { x, z: -5 },
        posts: [post(x, -3.7, 0.32), post(x > 0 ? x - 1.3 : x + 1.3, -2.8, 0.32)],
        slabs: [flat(rect(-HALF, lip + 1.6, HALF, NEAR)), slope(rect(-HALF, lip, HALF, lip + 1.6), rise, 0), flat(rect(-HALF, FAR, HALF, lip))],
        rails: fence([
          [-HALF, NEAR],
          [-HALF, lip + 1.6],
          [-HALF, lip, rise],
          [-HALF, FAR],
          [HALF, FAR],
          [HALF, lip, rise],
          [HALF, lip + 1.6],
          [HALF, NEAR],
        ]),
        ponds: [pool(rect(-HALF, shore, HALF, lip))],
      };
    },
  },
  dare: {
    name: "The Dare",
    par: 3,
    hard: 2,
    like: "jump",
    build: (d) => {
      const s = d.sign();
      const rise = d.between(0.45, 0.55);
      const lip = 1.2;
      const edge = s * 0.7;
      const curb = (x: number) => block(rect(x - 0.06, lip, x + 0.06, lip + 1.6), 0, rise);
      return {
        tee: { x: s * -1.2, z: 5.4 },
        cup: { x: s * d.between(-1.4, -0.7), z: -5 },
        slabs: [flat(LANE), slope(rect(s * -HALF, lip, edge, lip + 1.6), rise, 0)],
        rails: [...laneFence, { ax: s * -HALF, az: lip + 1.6, bx: s * -HALF, bz: lip, top: rise + RAIL_TOP }],
        ponds: [pool(rect(s * -HALF, d.between(-1.4, -0.9), edge, lip))],
        blocks: [curb(edge), block(rect(edge, -3.4, s * -0.3, -3.1))],
        sands: [oval(s * 1.5, -1, 0.5, 0.9)],
      };
    },
  },
  spinner: {
    name: "The Spinner",
    par: 3,
    hard: 3,
    like: "spinner",
    build: (d) => {
      const z = d.between(-0.4, 0.3);
      const period = seconds(3 + d.below(3) / 2);
      return lane({
        tee: { x: d.between(-1, 1), z: 5.4 },
        cup: { x: d.between(-1.1, 1.1), z: -5 },
        spinners: [z + 1.9, z - 1.9].map((at) => ({ x: 0, z: at, reach: 1.4, thick: 0.13, base: 0, top: 0.45, period })),
        blocks: [z + 1.9, z - 1.9].flatMap((at) => [block(rect(-HALF, at - 0.2, -1.8, at + 0.2)), block(rect(1.8, at - 0.2, HALF, at + 0.2))]),
      });
    },
  },
  doors: {
    name: "Double Doors",
    par: 3,
    hard: 3,
    like: "slider",
    build: (d) => {
      const way = d.sign();
      const period = seconds(3 + d.below(2));
      const door = (z: number, travel: number): Slider => ({ ...block(rect(-0.5, z - 0.18, 0.5, z + 0.18), 0, 0.55), axis: "x", travel, period });
      const jambs = (z: number) => [block(rect(-HALF, z - 0.35, -1.2, z + 0.35)), block(rect(1.2, z - 0.35, HALF, z + 0.35))];
      return lane({
        tee: { x: d.between(-1, 1), z: 5.4 },
        cup: { x: d.between(-0.9, 0.9), z: -5 },
        sliders: [door(1.6, way * 0.8), door(-1.6, way * -0.8)],
        blocks: [...jambs(1.6), ...jambs(-1.6)],
      });
    },
  },
  pistons: {
    name: "The Pistons",
    par: 3,
    hard: 3,
    like: "slider",
    build: (d) => {
      const way = d.sign();
      const period = seconds(3 + d.below(3));
      const piston = (x: number, travel: number): Slider => ({ ...block(rect(x - 0.5, -0.3, x + 0.5, 0.3), 0, 0.6), axis: "z", travel, period });
      return lane({
        tee: { x: d.between(-1.2, 1.2), z: 5.4 },
        cup: { x: d.between(-0.4, 0.4), z: -5 },
        sliders: [piston(-1.1, way * 1.6), piston(1.1, way * -1.6)],
        blocks: [block(rect(-0.2, -2.2, 0.2, 2.2))],
      });
    },
  },
  burrow: {
    name: "The Burrow",
    par: 3,
    hard: 3,
    like: "walls",
    build: (d) => {
      const s = d.sign();
      const x = s * d.between(-1.3, -0.7);
      return lane({
        tee: { x: s * d.between(0.2, 1), z: 5.4 },
        cup: { x: s * d.between(0.9, 1.5), z: d.between(-4.6, -3.6) },
        blocks: [block(rect(s * -HALF, 0.9, s * 1.1, 1.3)), block(rect(s * HALF, -2.1, s * -1.1, -1.7))],
        tunnels: [{ from: { x, z: 2 }, to: { x: s * -1.7, z: -2.6 }, r: 0.27, dx: 0, dz: -1 }],
        posts: [post(s * 1.2, -0.4, 0.3)],
      });
    },
  },
  bend: {
    name: "The Bend",
    par: 2,
    hard: 1,
    like: "corner",
    build: (d) => {
      const s = d.sign();
      const r = 3;
      const outer: Corner[] = [[-3.6, 6.3], ...arc(-0.6, -2.2, r, 0.5, 0.75), [3.9, -5.2], [3.9, -2.4]];
      const inner: Corner[] = [[3.9, -2.4], ...arc(0, -1.8, 0.6, 0.75, 0.5, 4), [-0.6, 6.3], [-3.6, 6.3]];
      return {
        tee: { x: s * -2.1, z: 5.2 },
        cup: { x: s * d.between(2.4, 3.1), z: d.between(-4.2, -3.4) },
        slabs: [flat(rect(s * -3.6, -5.2, s * -0.6, 6.3)), flat(rect(s * -0.6, -5.2, s * 3.9, -1.8))],
        rails: mirrored([...wall(outer), ...wall(inner)], s),
      };
    },
  },
  snail: {
    name: "The Snail",
    par: 3,
    hard: 3,
    like: "turn",
    build: (d) => {
      const s = d.sign();
      const r = 2;
      const shell: Corner[] = [[3.5, 5.4], ...arc(3.5 - r, -3.2, r, 1, 0.75), ...arc(r - 3.5, -3.2, r, 0.75, 0.5), ...arc(r - 3.5, 5.4 - r, r, 0.5, 0.25), [3.5, 5.4]];
      return {
        tee: { x: s * 2.35, z: 4.6 },
        cup: { x: 0, z: d.between(-1.4, 0) },
        posts: [post(s * d.between(-0.3, 0.3), 3.3, 0.3)],
        slabs: [flat(rect(-3.5, -5.2, 3.5, 5.4))],
        rails: mirrored(wall(shell), s),
        blocks: [block(rect(s * 1.1, -2.6, s * 1.4, 5.4)), block(rect(s * -1.4, -2.6, s * 1.4, -2.3)), block(rect(s * -1.4, -2.3, s * -1.1, 2.8))],
      };
    },
  },
  underpass: {
    name: "Over and Under",
    par: 2,
    hard: 2,
    like: "levels",
    build: (d) => {
      const s = d.sign();
      const high = 0.8;
      const [near, far] = [0.7, -0.7];
      const lane = (from: number, to: number) => rect(s * from, near + 2.2, s * to, near);
      return {
        tee: { x: s * d.between(-0.4, 0.4), z: 5.4 },
        cup: { x: s * d.between(-1.4, -0.8), z: -4.6 },
        slabs: [flat(LANE), slope(lane(-HALF, -0.6), high, 0), flat(rect(-HALF, far, HALF, near), high)],
        rails: [
          ...laneFence,
          { ax: s * -HALF, az: near + 2.2, bx: s * -HALF, bz: near, top: high + RAIL_TOP },
          ...[-HALF, HALF].map((x) => ({ ax: x, az: near, bx: x, bz: far, top: high + RAIL_TOP })),
        ],
        blocks: [block(rect(s * -0.66, near, s * -0.54, near + 2.2), 0, high)],
        sands: [oval(s * 1.1, -3, 0.8, 0.8)],
        posts: [post(s * 1.35, 2.2, 0.32)],
      };
    },
  },
  windmill: {
    name: "Windmill",
    par: 3,
    hard: 4,
    like: "windmill",
    build: (d) => {
      const period = 120 + 30 * d.below(3);
      const gate: Gate = { ...block(rect(-0.5, -0.95, 0.5, -0.6), 0, 0.8), period, shut: Math.round(period * 0.4) };
      return lane({
        tee: { x: d.between(-1.1, 1.1), z: 5.4 },
        cup: { x: d.between(-1.1, 1.1), z: -5 },
        blocks: [block(rect(-HALF, -2.4, -0.5, -0.6), 0, 0.8), block(rect(0.5, -2.4, HALF, -0.6), 0, 0.8)],
        gates: [gate],
        sands: [oval(d.sign() * 1.4, 2, 0.7, 0.9)],
      });
    },
  },
} satisfies Record<string, Design>;

type HoleKind = keyof typeof DESIGNS;
export const HOLE_KINDS = Object.keys(DESIGNS) as HoleKind[];

export const buildHole = (kind: HoleKind, seed: string): Hole => {
  const design: Design = DESIGNS[kind];
  return {
    kind,
    name: design.name,
    par: design.par,
    slabs: [],
    rails: [],
    blocks: [],
    posts: [],
    ponds: [],
    sands: [],
    gates: [],
    sliders: [],
    spinners: [],
    tunnels: [],
    ...design.build(diceFrom(`${seed}:${kind}`)),
  };
};

export const isGolfDay = (day: string): boolean => DAY.test(day);

type Extra = Partial<Pick<Hole, "slabs" | "rails" | "blocks" | "posts" | "ponds" | "gates" | "sliders" | "spinners">>;
type Obstacle = (x: number, z: number, dice: Dice) => Extra;

const wallWith = (x: number, z: number, thick: number, gaps: readonly (readonly [from: number, to: number])[], tall = 0.5): Block[] => {
  const edges = [-HALF, ...gaps.flat(), HALF];
  return Array.from({ length: edges.length / 2 }, (_, i) => block(rect(x + edges[i * 2], z - thick, x + edges[i * 2 + 1], z + thick), 0, tall));
};

const HARDER: readonly Obstacle[] = [
  (x, z, d) => {
    const gap = d.sign() * d.between(0.6, 1.4);
    return { blocks: wallWith(x, z, 0.2, [[gap - 0.5, gap + 0.5]]) };
  },
  (x, z, d) => ({
    blocks: wallWith(x, z, 0.35, [[-1.2, 1.2]]),
    sliders: [{ ...block(rect(x - 0.5, z - 0.18, x + 0.5, z + 0.18), 0, 0.55), axis: "x", travel: d.sign() * 0.8, period: seconds(3 + d.below(2)) }],
  }),
  (x, z, d) => ({
    blocks: wallWith(x, z, 0.2, [[-1.8, 1.8]]),
    spinners: [{ x, z, reach: 1.4, thick: 0.13, base: 0, top: 0.45, period: seconds(3 + d.below(3) / 2) }],
  }),
  (x, z, d) => {
    const middle = d.between(-1, 1);
    const wide = d.between(0.6, 0.75);
    return { ponds: [pool(rect(x - HALF, z - 0.8, x + middle - wide, z + 0.8)), pool(rect(x + middle + wide, z - 0.8, x + HALF, z + 0.8))] };
  },
  (x, z, d) => {
    const period = seconds(1.5 + d.below(2) / 2);
    const door = d.between(-1, 1);
    return {
      blocks: wallWith(x, z, 0.8, [[door - 0.6, door + 0.6]], 0.8),
      gates: [{ ...block(rect(x + door - 0.6, z + 0.45, x + door + 0.6, z + 0.8), 0, 0.8), period, shut: Math.round(period * 0.4) }],
    };
  },
];

const EASIER: readonly Obstacle[] = [
  (x, z, d) => ({
    sliders: [{ ...block(rect(x - 0.75, z - 0.25, x + 0.75, z + 0.25), 0, 0.55), axis: "x", travel: d.sign() * 1.2, period: seconds(3 + d.below(3)) }],
  }),
  (x, z, d) => {
    const lean = d.between(-0.3, 0.3);
    return { posts: [post(x + lean, z + 0.6), post(x + lean - 1.2, z - 0.4), post(x + lean + 1.2, z - 0.4)] };
  },
  (x, z, d) => {
    const rise = d.between(0.3, 0.4);
    const [near, far] = [z + 1.3, z - 1.3];
    return {
      slabs: [slope(rect(x - HALF, z, x + HALF, near), rise, 0), slope(rect(x - HALF, far, x + HALF, z), 0, rise)],
      rails: [-HALF, HALF].map((side) => ({ ax: x + side, az: near, bx: x + side, bz: far, top: rise + RAIL_TOP })),
      posts: [post(x + d.between(-0.8, 0.8), z, 0.34, rise)],
    };
  },
];

const BANDS = [3.3, 0, -3.3];
const EDGES = [NEAR, 1.7, -1.7, FAR];

const dailyHole = (day: string): Hole => {
  const dice = diceFrom(`daily:${GOLF_RULES}:${day}`);
  const harder = [...HARDER];
  const pick = (from: Obstacle[]) => from.splice(dice.below(from.length), 1)[0];
  const picked = [pick(harder), pick(harder)];
  const place = dice.below(3);
  const obstacles = [...picked.slice(0, place), pick([...harder, ...EASIER]), ...picked.slice(place)];
  const first = dice.sign() * 0.7;
  const middles = [first, dice.below(3) === 0 ? first : -first, dice.below(2) === 0 ? first : -first];
  const parts = obstacles.map((obstacle, i) => obstacle(middles[i], BANDS[i], dice));
  const all = <T>(read: (part: Extra) => readonly T[] | undefined): T[] => parts.flatMap((part) => read(part) ?? []);
  const side = (way: number): Corner[] => middles.flatMap((x, i) => [[x + way * HALF, EDGES[i]] as const, [x + way * HALF, EDGES[i + 1]] as const]);
  const cup = { x: middles[2] + dice.between(-1.3, 1.3), z: dice.between(-5.7, -5.3) };
  return {
    kind: "daily",
    name: "Today's Hole",
    par: 4,
    tee: { x: middles[0] + dice.between(-1.2, 1.2), z: 5.6 },
    cup,
    tunnels: [],
    sands: [oval(cup.x > middles[2] ? middles[2] - 1.4 : middles[2] + 1.4, -5.2, 0.6, 0.8)],
    ponds: all((part) => part.ponds),
    blocks: all((part) => part.blocks),
    posts: all((part) => part.posts),
    gates: all((part) => part.gates),
    sliders: all((part) => part.sliders),
    spinners: all((part) => part.spinners),
    slabs: [...middles.map((x, i) => flat(rect(x - HALF, EDGES[i], x + HALF, EDGES[i + 1]))), ...all((part) => part.slabs)],
    rails: [...fence([...side(-1), ...side(1).reverse()]).filter((rail) => rail.ax !== rail.bx || rail.az !== rail.bz), ...all((part) => part.rails)],
  };
};

export const NINE = `nine-${GOLF_RULES}`;
export type Course = { id: string; holes: readonly Hole[]; par: number };

const nineHoles = (): Hole[] => {
  const dice = diceFrom(NINE);
  const picked: HoleKind[] = [];
  const pick = (hard: number, count: number) => {
    for (let n = 0; n < count; n++) {
      const free = HOLE_KINDS.filter((kind) => DESIGNS[kind].hard === hard && !picked.some((other) => DESIGNS[other].like === DESIGNS[kind].like));
      picked.push(free[dice.below(free.length)]);
    }
  };
  pick(3, 3);
  pick(2, 3);
  pick(1, 2);
  picked.reverse();
  return [...picked, "windmill" as const].map((kind) => buildHole(kind, NINE));
};

export const isCourse = (id: string): boolean => id === NINE || isGolfDay(id);

const COURSES_KEPT = 4;
const courses = new Map<string, Course>();

export const courseFor = (id: string): Course => {
  const known = courses.get(id);
  if (known) return known;
  const holes = id === NINE ? nineHoles() : [dailyHole(id)];
  const course = { id, holes, par: holes.reduce((sum, hole) => sum + hole.par, 0) };
  const oldest = courses.keys().next();
  if (courses.size >= COURSES_KEPT && !oldest.done) courses.delete(oldest.value);
  courses.set(id, course);
  return course;
};

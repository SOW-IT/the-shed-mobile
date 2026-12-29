import { MAX_RUN_MS } from "../../../shared/games";

export const PRODUCE = ["blueberry", "strawberry", "radish", "tomato", "beetroot", "onion", "capsicum", "lettuce", "watermelon", "pumpkin", "golden"] as const;
type Produce = (typeof PRODUCE)[number];

export const PUMPKIN = PRODUCE.indexOf("pumpkin");
export const GOLDEN = PRODUCE.indexOf("golden");

export const PRODUCE_NAMES: Record<Produce, string> = {
  blueberry: "Blueberry",
  strawberry: "Strawberry",
  radish: "Radish",
  tomato: "Tomato",
  beetroot: "Beetroot",
  onion: "Onion",
  capsicum: "Capsicum",
  lettuce: "Lettuce",
  watermelon: "Watermelon",
  pumpkin: "Pumpkin",
  golden: "Golden pumpkin",
};

export const HARVEST = {
  crate: { width: 340, line: 430, drop: 488 },
  radius: [15, 20, 26, 32, 39, 47, 55, 63, 71, 80, 80],
  deal: [4, 4, 3, 2, 1],
  gravity: 1700,
  tick: 1 / 240,
  passes: 8,
  air: 0.4,
  grip: 0.04,
  floorGrip: 0.3,
  wallGrip: 0.03,
  rollDrag: 0.0006,
  spinDrag: 0.0004,
  still: 1,
  snap: 0.02,
  maxSpeed: 1500,
  touch: 1,
  near: 4,
  grow: 0.12,
  cooldown: 0.45,
  aimSpeed: 420,
  points: [0, 1, 3, 6, 10, 15, 21, 28, 36, 45, 250],
  chain: { window: 1, step: 0.5, cap: 5 },
  danger: { hold: 2, rest: 30, warn: 70 },
  goldenShown: 1.2,
  popShown: 1.1,
} as const;

export const chainBonus = (base: number, chain: number) => Math.ceil(base * HARVEST.chain.step * (Math.min(chain, HARVEST.chain.cap) - 1));

const mostChained = 1 + HARVEST.chain.step * (HARVEST.chain.cap - 1);

export const maxPointsPerDrop = () =>
  Math.max(
    ...HARVEST.deal.map((_, dealt) => {
      let total = 0;
      for (let made = dealt + 1; made < HARVEST.points.length; made++) total += (HARVEST.points[made] * mostChained + 1) / 2 ** made;
      return 2 ** dealt * total;
    })
  );

export const maxHarvestPerSecond = () => maxPointsPerDrop() / HARVEST.cooldown;

export const maxHarvestScore = () => Math.ceil(maxPointsPerDrop() * (1 + MAX_RUN_MS / 1000 / HARVEST.cooldown));

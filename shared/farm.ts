import { shiftDay } from "./calendar";
import { sydneyDateTime } from "./devotionalGroups";

export const DAY_MS = 24 * 60 * 60_000;
const HOUR_MS = 60 * 60_000;
const SYDNEY_AEST_OFFSET_MS = 10 * HOUR_MS;
const SYDNEY_AEDT_OFFSET_MS = 11 * HOUR_MS;

/** Exact UTC ms of 00:00:00 in Australia/Sydney on a YYYY-MM-DD calendar date. */
const midnights = new Map<string, number>();

export const sydneyMidnight = (date: string): number => {
  const known = midnights.get(date);
  if (known !== undefined) return known;
  const [y, m, d] = date.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d);
  const aedt = utc - SYDNEY_AEDT_OFFSET_MS;
  const check = sydneyDateTime(aedt);
  const midnight = check.date === date && check.hour === 0 ? aedt : utc - SYDNEY_AEST_OFFSET_MS;
  midnights.set(date, midnight);
  return midnight;
};

const dayDiff = (a: string, b: string): number => {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / DAY_MS);
};

/**
 * Daily farm cycle window k, resetting at midnight Australia/Sydney:
 * - Window 0 runs from planting/buying through the end of the next Sydney day
 *   (e.g. planting at 11:58pm waits 2 min + 24h; 10:00pm waits 2h + 24h).
 * - Window k >= 1 is a single Sydney calendar day (00:00 to 00:00 Sydney).
 */
export const farmWindow = (origin: number, k: number): { start: number; end: number } => {
  const originDay = sydneyDateTime(origin).date;
  return {
    start: k === 0 ? origin : sydneyMidnight(shiftDay(originDay, k + 1)),
    end: sydneyMidnight(shiftDay(originDay, k + 2)),
  };
};

export const farmWindowIndex = (origin: number, at: number): number => {
  const originDay = sydneyDateTime(origin).date;
  const atDay = sydneyDateTime(Math.max(at, origin)).date;
  const diff = dayDiff(originDay, atDay);
  return diff < 2 ? 0 : diff - 1;
};

export const CROPS = {
  lettuce: { label: "Lettuce", days: 1, seed: 3, sell: 4 },
  carrot: { label: "Carrot", days: 2, seed: 8, sell: 11 },
  strawberry: { label: "Strawberry", days: 3, seed: 14, sell: 18 },
  tomato: { label: "Tomato", days: 4, seed: 25, sell: 31 },
  pumpkin: { label: "Pumpkin", days: 5, seed: 40, sell: 50 },
  watermelon: { label: "Watermelon", days: 7, seed: 60, sell: 77 },
} as const;
export type CropId = keyof typeof CROPS;
export const CROP_IDS = Object.keys(CROPS) as CropId[];
export const isCrop = (value: unknown): value is CropId => typeof value === "string" && Object.hasOwn(CROPS, value);

export const PLOT_COUNT = 12;
export const FREE_PLOTS = 4;
export const PLOT_PRICES = [10, 20, 40, 80, 160, 320, 640, 1280] as const;

export const plotPrice = (index: number): number | null => {
  if (!Number.isInteger(index) || index < 0 || index >= PLOT_COUNT) return null;
  return index < FREE_PLOTS ? 0 : PLOT_PRICES[index - FREE_PLOTS];
};

const MAX_WILTS = 3;
export const STARTER_SEEDS: { crop: CropId; count: number } = { crop: "lettuce", count: 4 };
export const MAX_SEEDS_EACH = 99;
export const MAX_SEED_BUY = 10;
const FARM_PUSH_HOUR = 18;

const PLOT_COLUMNS = [-2.55, -0.85, 0.85, 2.55] as const;
const PLOT_ROWS = [2.2, -0.2, -2.6] as const;
export const PLOT_SIZE = { w: 1.5, d: 1.4 } as const;
const PLOT_REACH = 0.45;
const PLOT_SIDE = 0.6;

export const PLOTS = PLOT_ROWS.flatMap((z, row) => PLOT_COLUMNS.map((x, col) => ({ index: row * PLOT_COLUMNS.length + col, x, z })));

export const PLOT_OBSTACLES = PLOTS.map((plot) => ({ id: `plot-${plot.index}`, x: plot.x, z: plot.z, rx: 0.75, rz: 0.7 }));

export const plotStand = (index: number) => {
  const plot = PLOTS[index];
  return { x: plot.x + PLOT_SIDE, z: plot.z + PLOT_SIZE.d / 2 + PLOT_REACH };
};

export const plotAt = (at: { x: number; z: number }): number | null =>
  PLOTS.find((plot) => Math.abs(at.x - plot.x) <= PLOT_SIZE.w / 2 && Math.abs(at.z - plot.z) <= PLOT_SIZE.d / 2)?.index ?? null;

export type BuildingId = "coop" | "barn";
export const BUILDING_IDS: readonly BuildingId[] = ["coop", "barn"];
export const isBuilding = (value: unknown): value is BuildingId => value === "coop" || value === "barn";

const PEN_FRONT = -4.8;
const PEN_DEPTH = 3.8;
const PEN_WIDTH = 3.2;
const PEN_GATE_REACH = 0.7;

export const PENS: Record<BuildingId, { x: number; front: number; back: number; w: number; house: { x: number; z: number; w: number; d: number } }> = {
  coop: { x: -2.3, front: PEN_FRONT, back: PEN_FRONT - PEN_DEPTH, w: PEN_WIDTH, house: { x: -2.6, z: -9.9, w: 1.9, d: 1.3 } },
  barn: { x: 2.3, front: PEN_FRONT, back: PEN_FRONT - PEN_DEPTH, w: PEN_WIDTH, house: { x: 2.4, z: -10.1, w: 2.6, d: 1.7 } },
};

export const PEN_OBSTACLES = BUILDING_IDS.flatMap((id) => {
  const pen = PENS[id];
  const { house } = pen;
  return [
    { id: `pen-${id}`, x: pen.x, z: (pen.front + pen.back) / 2, rx: pen.w / 2 + 0.5, rz: (pen.front - pen.back) / 2 + 0.5 },
    { id: `house-${id}`, x: house.x, z: house.z, rx: house.w / 2 + 0.4, rz: house.d / 2 + 0.4 },
  ];
});

const PEN_STAND_ASIDE = 1.15;

export const penStand = (id: BuildingId) => ({ x: PENS[id].x + (id === "coop" ? PEN_STAND_ASIDE : -PEN_STAND_ASIDE), z: PENS[id].front + PEN_GATE_REACH });

/** How far inside its fence an animal keeps; the World draws a pen's ground this far in. */
export const PEN_INSET = 0.25;

/**
 * Where you stand to milk a cow, outside the barn's front fence: `u` of the
 * way across the pen as the World draws it (0 its left side, 1 its right),
 * where the cow comes to stand inside the fence.
 */
export const milkStand = (u: number) => {
  const pen = PENS.barn;
  const left = pen.x - pen.w / 2 + PEN_INSET;
  return { x: left + (pen.w - 2 * PEN_INSET) * Math.min(1, Math.max(0, u)), z: pen.front + PEN_GATE_REACH };
};

type Watering = { at: number };
type PlantTimes = { crop: string; plantedAt: number; waterings: readonly Watering[] };
export type Stage = "seed" | "sprout" | "half" | "ripe" | "dead";

type Growth = {
  stage: Stage;
  wilts: number;
  window: number;
  windowEndsAt: number;
  wateredAt: number | null;
  thirsty: boolean;
  wilted: boolean;
  ripeAt: number | null;
  diedAt: number | null;
  readyAt: number | null;
  progress: number;
};

const daysOf = (crop: string) => (isCrop(crop) ? CROPS[crop].days : 1);

const stageAt = (progress: number): Stage => (progress < 0.25 ? "seed" : progress < 0.6 ? "sprout" : "half");

export const growth = (plant: PlantTimes, at: number): Growth => {
  const now = Math.max(at, plant.plantedAt);
  const days = daysOf(plant.crop);
  const originDay = sydneyDateTime(plant.plantedAt).date;
  const wateredIn = (start: number, end: number) => plant.waterings.find((w) => w.at >= start && w.at < end)?.at ?? null;
  let grown = 0;
  let wilts = 0;
  let lastDry = false;
  for (let k = 0; ; k++) {
    const start = k === 0 ? plant.plantedAt : sydneyMidnight(shiftDay(originDay, k + 1));
    const end = sydneyMidnight(shiftDay(originDay, k + 2));
    const wateredAt = k === 0 ? null : wateredIn(start, end);
    const good = k === 0 || wateredAt !== null;
    if (now < end) {
      const span = Math.max(1, end - start);
      const into = Math.max(0, now - start) / span;
      const progress = (grown + (good ? into : 0)) / days;
      return {
        stage: stageAt(progress),
        wilts,
        window: k,
        windowEndsAt: end,
        wateredAt,
        thirsty: !good,
        wilted: !good && lastDry,
        ripeAt: null,
        diedAt: null,
        readyAt: sydneyMidnight(shiftDay(originDay, k + 1 + days - grown)),
        progress,
      };
    }
    if (good) grown++;
    else wilts++;
    lastDry = !good;
    const settled = { wilts, window: k, windowEndsAt: end, wateredAt: null, thirsty: false, wilted: false, readyAt: null };
    if (grown === days) return { ...settled, stage: "ripe", ripeAt: end, diedAt: null, progress: 1 };
    if (wilts === MAX_WILTS) return { ...settled, stage: "dead", ripeAt: null, diedAt: end, progress: grown / days };
  }
};

type Step =
  | "seed"
  | "sprout"
  | "leaves"
  | "head"
  | "tops"
  | "tall"
  | "shoulder"
  | "flowers"
  | "berries"
  | "stem"
  | "flower"
  | "green"
  | "vine"
  | "bloom"
  | "small"
  | "bigger"
  | "big";

const SEED_SHARE = 0.25;

const CROP_STEPS: Record<CropId, readonly Step[]> = {
  lettuce: ["leaves", "head"],
  carrot: ["tops", "shoulder"],
  strawberry: ["leaves", "flowers", "berries"],
  tomato: ["sprout", "stem", "flower", "green"],
  pumpkin: ["sprout", "vine", "flower", "small", "big"],
  watermelon: ["sprout", "vine", "leaves", "flower", "small", "bigger", "big"],
};

type Look = { step: Step | "ripe"; k: number; size: number };

export const growthLook = (crop: string, progress: number, ripe = false): Look => {
  if (ripe) return { step: "ripe", k: 1, size: 1 };
  const kind: CropId = isCrop(crop) ? crop : "lettuce";
  const steps = CROP_STEPS[kind];
  const p = Math.min(Math.max(progress, 0), 0.9999);
  const size = 0.4 + 0.5 * p;
  const firstEnd = 1 / steps.length;
  if (p < firstEnd * SEED_SHARE) return { step: "seed", k: p / (firstEnd * SEED_SHARE), size };
  const at = p * steps.length;
  const day = Math.floor(at);
  const from = day === 0 ? SEED_SHARE : 0;
  return { step: steps[day], k: (at - day - from) / (1 - from), size };
};

export const timeLeft = (ms: number): string => {
  if (ms >= DAY_MS) {
    const days = Math.ceil(ms / DAY_MS);
    return `${days} day${days === 1 ? "" : "s"} left`;
  }
  return `${Math.max(1, Math.ceil(ms / HOUR_MS))}h left`;
};

export const cropLabel = (crop: string) => (isCrop(crop) ? CROPS[crop].label : "Plant");

export const plantCard = (plant: PlantTimes, at: number): string => {
  const now = Math.max(at, plant.plantedAt);
  const g = growth(plant, now);
  const status = g.stage === "ripe" ? "ready" : g.stage === "dead" ? "died" : timeLeft((g.readyAt ?? now) - now);
  return [cropLabel(plant.crop), status, ...(g.wilts > 0 ? [`wilted ${g.wilts}×`] : [])].join(", ");
};

/** Each wilt takes a quarter off, rounded down, but one wilt never takes a crop below what its seed cost. */
export const sellPrice = (crop: CropId, wilts: number) => {
  const price = Math.floor((CROPS[crop].sell * (MAX_WILTS + 1 - wilts)) / (MAX_WILTS + 1));
  return wilts === 1 ? Math.max(price, CROPS[crop].seed) : price;
};

export const stackKey = (crop: CropId, wilts: number) => `${crop}:${wilts}`;

export const parseStack = (key: string): { crop: CropId; wilts: number } | null => {
  const [crop, rest, ...extra] = key.split(":");
  const wilts = Number(rest);
  if (extra.length > 0 || !isCrop(crop) || rest === "" || !Number.isInteger(wilts) || wilts < 0 || wilts >= MAX_WILTS) return null;
  return { crop, wilts };
};

const WILT_WORDS = ["", "once", "twice"] as const;

/** "Wilted once", or null for a crop that never wilted: a line of its own under the crop's name. */
export const wiltLine = (wilts: number): string | null => (wilts === 0 ? null : `Wilted ${WILT_WORDS[wilts]}`);

/** A crop stack said aloud: "Tomato, wilted once". */
export const stackLabel = (crop: CropId, wilts: number) => (wilts === 0 ? CROPS[crop].label : `${CROPS[crop].label}, wilted ${WILT_WORDS[wilts]}`);

type Stack = { key: string; crop: CropId; wilts: number; count: number; price: number };

export const bagStacks = (crops: Record<string, number>): Stack[] =>
  Object.entries(crops)
    .flatMap(([key, count]) => {
      const stack = parseStack(key);
      return stack && count > 0 ? [{ key, ...stack, count, price: sellPrice(stack.crop, stack.wilts) }] : [];
    })
    .sort((a, b) => CROP_IDS.indexOf(a.crop) - CROP_IDS.indexOf(b.crop) || a.wilts - b.wilts);

export const sellAllTotal = (crops: Record<string, number>) => bagStacks(crops).reduce((sum, stack) => sum + stack.count * stack.price, 0);

export const seedList = (seeds: Record<string, number>) =>
  CROP_IDS.filter((crop) => (seeds[crop] ?? 0) > 0).map((crop) => ({ crop, count: seeds[crop] }));

type Nudge = { thirsty: number; ready: number; due: boolean };

export const farmNudge = (plants: readonly PlantTimes[], since: number, now: number): Nudge => {
  let thirsty = 0;
  let ready = 0;
  let fresh = 0;
  for (const plant of plants) {
    const g = growth(plant, now);
    if (g.thirsty) thirsty++;
    if (g.ripeAt !== null) {
      ready++;
      if (g.ripeAt > since) fresh++;
    }
  }
  return { thirsty, ready, due: thirsty > 0 || fresh > 0 };
};

/** The farm push's plant clauses: "2 plants need water", then "3 are ready to harvest" ("3 ready to harvest" alone). */
export const nudgeText = ({ thirsty, ready }: Pick<Nudge, "thirsty" | "ready">): string[] => [
  ...(thirsty > 0 ? [`${thirsty} plant${thirsty === 1 ? " needs" : "s need"} water`] : []),
  ...(ready > 0 ? [thirsty > 0 ? `${ready} ${ready === 1 ? "is" : "are"} ready to harvest` : `${ready} ready to harvest`] : []),
];

/** Clauses as one plain sentence for a notification: "a", "a and b", "a, b and c". */
export const pushSentence = (clauses: readonly string[]): string =>
  clauses.length <= 1 ? (clauses[0] ?? "") : `${clauses.slice(0, -1).join(", ")} and ${clauses[clauses.length - 1]}`;

export const farmPushDay = (ms: number): string | null => {
  const { date, hour } = sydneyDateTime(ms);
  return hour === FARM_PUSH_HOUR ? date : null;
};

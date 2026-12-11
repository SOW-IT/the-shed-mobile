import type { PlainsMap } from "../../../shared/plains";

export type MapPlace = "garden" | PlainsMap;
type At = { x: number; y: number };
type Region = { title: string; from: number; to: number; top?: number; titleX?: number; ground: "forest" | "beach" | "highlands" | "ruins" | "mountains" | "desert" | null };
type LockedSpot = At & { id: string; title: string; note: string; closed: string; from: MapPlace };

const TOP_ROW = 62;
const MIDDLE_ROW = 140;
const BRANCH_ROW = 258;

export const HEIGHT = 308;
export const SPOTS: Record<MapPlace, At> = {
  garden: { x: 52, y: (TOP_ROW + MIDDLE_ROW) / 2 },
  plains1: { x: 112, y: TOP_ROW },
  plains2: { x: 182, y: MIDDLE_ROW },
  plains3: { x: 252, y: TOP_ROW },
  forest1: { x: 322, y: MIDDLE_ROW },
  forest2: { x: 392, y: TOP_ROW },
  forest3: { x: 462, y: MIDDLE_ROW },
  beach1: { x: 322, y: BRANCH_ROW },
  beach2: { x: 432, y: BRANCH_ROW },
  highlands1: { x: 532, y: TOP_ROW },
  highlands2: { x: 602, y: MIDDLE_ROW },
  highlands3: { x: 672, y: TOP_ROW },
  ruins1: { x: 602, y: BRANCH_ROW },
  ruins2: { x: 732, y: BRANCH_ROW },
  ruins3: { x: 822, y: BRANCH_ROW },
  // The Outpost sits between the three maps it joins (Daniel, 10 Dec): The Ruins 2, The Highlands 3 and The Mountains 1.
  outpost: { x: 762, y: 150 },
  // The Mountains run on from The Outpost, low and to the right; The Desert curves round above them, from The Mountains 3
  // to its far end (Daniel, 10 Dec: "the desert should curve above the mountains in the map"). No road from The Highlands 3
  // to The Desert 1 (Daniel, 11 Dec).
  mountains1: { x: 872, y: 150 },
  mountains2: { x: 982, y: BRANCH_ROW },
  mountains3: { x: 1092, y: 150 },
  desert1: { x: 942, y: TOP_ROW },
  desert2: { x: 1052, y: 44 },
  desert3: { x: 1162, y: TOP_ROW },
};
export const ROADS: readonly (readonly [MapPlace, MapPlace])[] = [
  ["garden", "plains1"],
  ["plains1", "plains2"],
  ["plains2", "plains3"],
  ["plains3", "forest1"],
  ["forest1", "forest2"],
  ["forest2", "forest3"],
  ["forest1", "beach1"],
  ["beach1", "beach2"],
  ["forest3", "highlands1"],
  ["highlands1", "highlands2"],
  ["highlands2", "highlands3"],
  ["highlands2", "ruins1"],
  ["ruins1", "ruins2"],
  ["ruins2", "ruins3"],
  ["mountains1", "mountains2"],
  ["mountains2", "mountains3"],
  ["desert1", "desert2"],
  ["desert2", "desert3"],
  ["ruins2", "outpost"],
  ["highlands3", "outpost"],
  ["outpost", "mountains1"],
  ["mountains3", "desert1"],
];
export const LOCKED_SPOTS: readonly LockedSpot[] = [];
export const REGIONS: readonly Region[] = [
  { title: "The Plains", from: 0, to: 287, ground: null },
  { title: "The Forest", from: 287, to: 497, ground: "forest" },
  { title: "The Highlands", from: 497, to: 810, ground: "highlands" },
  { title: "The Beach", from: 200, to: 520, top: 190, titleX: 232, ground: "beach" },
  { title: "The Desert", from: 810, to: 1230, titleX: 890, ground: "desert" },
  { title: "The Ruins", from: 540, to: 850, top: 190, titleX: 777, ground: "ruins" },
  { title: "The Mountains", from: 850, to: 1230, top: 120, titleX: 982, ground: "mountains" },
];
export const WIDTH = Math.max(...REGIONS.filter((region) => region.top === undefined).map((region) => region.to));
export const REGION_TITLE_DROP = 8;
export const regionTitleX = (region: Region) => region.titleX ?? (region.from + region.to) / 2;

export const SPOT_HALF_WIDTH = 45;
export const SPOT_ABOVE = 40;
export const SPOT_BELOW = 48;

export const regionOf = (place: MapPlace): Region | undefined => {
  const at = SPOTS[place];
  const inside = REGIONS.filter((region) => at.x >= region.from && at.x <= region.to && (region.top === undefined || at.y >= region.top));
  return inside[inside.length - 1];
};

export const peopleOn = (counts: Readonly<Record<string, number>> | undefined, place: MapPlace): number | null => {
  const here = counts?.[place] ?? 0;
  return here > 0 ? here : null;
};

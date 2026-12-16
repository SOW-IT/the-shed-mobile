import type { PlainsMap } from "../../../shared/plains";

/**
 * Maps not on the World map yet: The Metro's, until Daniel says where its panel goes (the board has no sea left the size
 * of one, docs/plains/plans/metro.md, "The World map"). You walk in from The Desert 3 meanwhile.
 */
export const OFF_MAP = ["metro1", "metro2", "metro3"] as const satisfies readonly PlainsMap[];
export type MapPlace = "garden" | Exclude<PlainsMap, (typeof OFF_MAP)[number]>;
export const isMapPlace = <P extends "garden" | PlainsMap>(place: P): place is Extract<P, MapPlace> => !(OFF_MAP as readonly string[]).includes(place);
type At = { x: number; y: number };
type Ground = "garden" | "plains" | "forest" | "beach" | "highlands" | "ruins" | "outpost" | "mountains" | "desert" | "caverns";
/**
 * An area of the island: the places in it, whose ground the art draws round their spots and roads. `titleAt` is the
 * middle of its name's top edge, and `farTitleAt` the same with the map zoomed far out, where the marks take up more
 * of the ground. Both are null for an area of one place, whose own name says it.
 */
type Region = { title: string; places: readonly MapPlace[]; titleAt: At | null; farTitleAt: At | null; ground: Ground };
type LockedSpot = At & { id: string; title: string; note: string; closed: string; from: MapPlace };

export const WIDTH = 810;
export const HEIGHT = 765;
/**
 * The board's height before the island (308), which the opening zoom is still worked out from (`worldMapZoom`), so the
 * map opens at the size it did: 1 on a landscape phone, up to 1.4 on a tall screen. Worked out from HEIGHT, a phone
 * held upright opened at 1 instead of 1.4 (CodeRabbit on #931).
 */
export const OPENING_HEIGHT = 308;
/**
 * One island (docs/plains/plans/map-layouts.md, "The World map"; Daniel, 13 Dec 2026: "more a square where the areas
 * curve around"). A road leaves each map on the side its gate is on there, so a spot moves only together with that plan.
 */
export const SPOTS: Record<MapPlace, At> = {
  garden: { x: 120, y: 680 },
  plains1: { x: 235, y: 665 },
  plains2: { x: 345, y: 640 },
  plains3: { x: 460, y: 595 },
  forest1: { x: 575, y: 540 },
  forest2: { x: 685, y: 480 },
  forest3: { x: 665, y: 375 },
  beach1: { x: 575, y: 645 },
  beach2: { x: 690, y: 655 },
  highlands1: { x: 545, y: 410 },
  highlands2: { x: 400, y: 450 },
  highlands3: { x: 295, y: 370 },
  ruins1: { x: 345, y: 540 },
  ruins2: { x: 190, y: 470 },
  ruins3: { x: 175, y: 575 },
  outpost: { x: 175, y: 355 },
  mountains1: { x: 300, y: 240 },
  mountains2: { x: 395, y: 325 },
  mountains3: { x: 505, y: 235 },
  desert1: { x: 525, y: 130 },
  desert2: { x: 640, y: 110 },
  desert3: { x: 740, y: 165 },
  // Five spots across the inset, The Lantern Camp between The Caverns 1 and 2, up and down by turns: next to each other
  // their names are wider than the gap between them, so each sits on a line of its own.
  caverns1: { x: 389, y: 40 },
  cavecamp: { x: 303, y: 102 },
  caverns2: { x: 217, y: 40 },
  caverns3: { x: 131, y: 102 },
  caverns4: { x: 45, y: 40 },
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
  ["mountains3", "caverns1"],
  ["caverns1", "cavecamp"],
  ["cavecamp", "caverns2"],
  ["caverns2", "caverns3"],
  ["caverns3", "caverns4"],
  ["desert2", "caverns2"],
];
export const LOCKED_SPOTS: readonly LockedSpot[] = [];
export const REGIONS: readonly Region[] = [
  { title: "The Garden", places: ["garden"], titleAt: null, farTitleAt: null, ground: "garden" },
  { title: "The Plains", places: ["plains1", "plains2", "plains3"], titleAt: { x: 435, y: 645 }, farTitleAt: { x: 330, y: 708 }, ground: "plains" },
  { title: "The Forest", places: ["forest1", "forest2", "forest3"], titleAt: { x: 670, y: 530 }, farTitleAt: { x: 655, y: 310 }, ground: "forest" },
  { title: "The Beach", places: ["beach1", "beach2"], titleAt: { x: 620, y: 695 }, farTitleAt: { x: 660, y: 590 }, ground: "beach" },
  { title: "The Highlands", places: ["highlands1", "highlands2", "highlands3"], titleAt: { x: 430, y: 390 }, farTitleAt: { x: 510, y: 348 }, ground: "highlands" },
  { title: "The Ruins", places: ["ruins1", "ruins2", "ruins3"], titleAt: { x: 240, y: 520 }, farTitleAt: { x: 270, y: 474 }, ground: "ruins" },
  { title: "The Outpost", places: ["outpost"], titleAt: null, farTitleAt: null, ground: "outpost" },
  { title: "The Mountains", places: ["mountains1", "mountains2", "mountains3"], titleAt: { x: 415, y: 270 }, farTitleAt: { x: 355, y: 176 }, ground: "mountains" },
  { title: "The Desert", places: ["desert1", "desert2", "desert3"], titleAt: { x: 640, y: 160 }, farTitleAt: { x: 630, y: 48 }, ground: "desert" },
  // Off the island, in the inset (UNDERGROUND).
  { title: "The Caverns", places: ["caverns1", "caverns2", "caverns3", "caverns4"], titleAt: { x: 215, y: 137 }, farTitleAt: { x: 490, y: 16 }, ground: "caverns" },
  // Underground too, so in the inset; a place of its own, whose name says it.
  { title: "The Lantern Camp", places: ["cavecamp"], titleAt: null, farTitleAt: null, ground: "caverns" },
];

/**
 * The Caverns' framed panel in the sea north-west of the Mountains (docs/plains/plans/map-layouts.md, "The World map"):
 * a cave mouth goes down, so they needn't sit anywhere on the island. Its places make no land, and the way to them from
 * the island is drawn as a tunnel.
 */
export const UNDERGROUND = { left: 0, top: 0, right: 434, bottom: 150 } as const;
export const isUnderground = (place: MapPlace) => REGIONS.some((region) => region.ground === "caverns" && region.places.includes(place));

export const SPOT_HALF_WIDTH = 45;
export const SPOT_ABOVE = 40;
export const SPOT_BELOW = 48;

export const regionOf = (place: MapPlace): Region | undefined => REGIONS.find((region) => region.places.includes(place));

export const peopleOn = (counts: Readonly<Record<string, number>> | undefined, place: MapPlace): number | null => {
  const here = counts?.[place] ?? 0;
  return here > 0 ? here : null;
};

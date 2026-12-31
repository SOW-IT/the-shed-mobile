import { CLOSED_PLACES } from "../../../shared/closedPlaces";
import type { PlainsMap } from "../../../shared/plains";

/**
 * Maps not on the World map: those still closed, which both servers refuse as well (shared/closedPlaces.ts).
 */
export const OFF_MAP = ["temple", "cellar", "quarry", ...CLOSED_PLACES] as const satisfies readonly PlainsMap[];
export type MapPlace = "garden" | Exclude<PlainsMap, (typeof OFF_MAP)[number]>;
export const isMapPlace = <P extends "garden" | PlainsMap>(place: P): place is Extract<P, MapPlace> => !(OFF_MAP as readonly string[]).includes(place);
type At = { x: number; y: number };
type Ground = "garden" | "plains" | "forest" | "beach" | "highlands" | "ruins" | "outpost" | "mountains" | "desert" | "caverns" | "metro" | "sky" | "terraces";
/**
 * An area of the island: the places in it, whose ground the art draws round their spots and roads. `titleAt` is the
 * middle of its name's top edge, and `farTitleAt` the same with the map zoomed far out, where the marks take up more
 * of the ground. Both are null for an area of one place, whose own name says it.
 */
type Region = { title: string; places: readonly MapPlace[]; titleAt: At | null; farTitleAt: At | null; ground: Ground };
type LockedSpot = At & { id: string; title: string; note: string; closed: string; from: MapPlace };

export const WIDTH = 900;
/** 765 until The Metro's panel took the top beside The Caverns' and moved the island down ISLAND_DOWN (16 Dec 2026). */
export const HEIGHT = 895;
const ISLAND_DOWN = 130;
export const ISLAND_RIGHT = 90;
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
  garden: { x: 120 + ISLAND_RIGHT, y: 680 + ISLAND_DOWN },
  plains1: { x: 235 + ISLAND_RIGHT, y: 665 + ISLAND_DOWN },
  plains2: { x: 345 + ISLAND_RIGHT, y: 644 + ISLAND_DOWN },
  plains3: { x: 460 + ISLAND_RIGHT, y: 595 + ISLAND_DOWN },
  forest1: { x: 575 + ISLAND_RIGHT, y: 540 + ISLAND_DOWN },
  forest2: { x: 685 + ISLAND_RIGHT, y: 480 + ISLAND_DOWN },
  forest3: { x: 665 + ISLAND_RIGHT, y: 375 + ISLAND_DOWN },
  beach1: { x: 575 + ISLAND_RIGHT, y: 645 + ISLAND_DOWN },
  beach2: { x: 690 + ISLAND_RIGHT, y: 655 + ISLAND_DOWN },
  highlands1: { x: 545 + ISLAND_RIGHT, y: 410 + ISLAND_DOWN },
  highlands2: { x: 400 + ISLAND_RIGHT, y: 450 + ISLAND_DOWN },
  highlands3: { x: 295 + ISLAND_RIGHT, y: 370 + ISLAND_DOWN },
  ruins1: { x: 345 + ISLAND_RIGHT, y: 540 + ISLAND_DOWN },
  ruins2: { x: 190 + ISLAND_RIGHT, y: 470 + ISLAND_DOWN },
  ruins3: { x: 175 + ISLAND_RIGHT, y: 575 + ISLAND_DOWN },
  // 4 west from 175, as The Plains 2 is 4 south from 640 (16 Dec): at the least zoom since the board grew, The Outpost's
  // name touched The Highlands 3's badge, and The Plains 2's 'You are here' tag The Ruins 1's name.
  outpost: { x: 171 + ISLAND_RIGHT, y: 355 + ISLAND_DOWN },
  mountains1: { x: 300 + ISLAND_RIGHT, y: 240 + ISLAND_DOWN },
  mountains2: { x: 395 + ISLAND_RIGHT, y: 325 + ISLAND_DOWN },
  mountains3: { x: 505 + ISLAND_RIGHT, y: 235 + ISLAND_DOWN },
  desert1: { x: 525 + ISLAND_RIGHT, y: 130 + ISLAND_DOWN },
  desert2: { x: 640 + ISLAND_RIGHT, y: 110 + ISLAND_DOWN },
  desert3: { x: 740 + ISLAND_RIGHT, y: 165 + ISLAND_DOWN },
  // Five spots across the inset, The Lantern Camp between The Caverns 1 and 2, up and down by turns: next to each other
  // their names are wider than the gap between them, so each sits on a line of its own.
  caverns1: { x: 389 + ISLAND_RIGHT, y: 40 },
  cavecamp: { x: 303 + ISLAND_RIGHT, y: 102 },
  caverns2: { x: 217 + ISLAND_RIGHT, y: 40 },
  caverns3: { x: 131 + ISLAND_RIGHT, y: 102 },
  caverns4: { x: 45 + ISLAND_RIGHT, y: 40 },
  // The Metro's stations in a line along its panel, The Metro 1 at the east end, nearest The Desert 3's stairs down.
  // 90 apart, as a name is 74 wide, so The Metro 4 fits at the west end, at 491: a spot keeps SPOT_HALF_WIDTH (45)
  // inside its panel (Fable on #980). The Metro 1 is 50 from the panel's east edge, so The Desert 3's stairway can come
  // up beside its name. High in the panel, so The Metro's name fits under them zoomed far out.
  metro1: { x: 760 + ISLAND_RIGHT, y: 58 },
  metro2: { x: 670 + ISLAND_RIGHT, y: 58 },
  metro3: { x: 580 + ISLAND_RIGHT, y: 58 },
  metro4: { x: 491 + ISLAND_RIGHT, y: 58 },
  terraces1: { x: 158, y: 500 },
  terraces2: { x: 60, y: 442 },
  terraces3: { x: 156, y: 388 },
  terraces4: { x: 98, y: 298 },
  cloudtop: { x: 360 + ISLAND_RIGHT, y: 75 + ISLAND_DOWN },
  cloudtop2: { x: 265 + ISLAND_RIGHT, y: 64 + ISLAND_DOWN },
  cloudtop3: { x: 170 + ISLAND_RIGHT, y: 75 + ISLAND_DOWN },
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
  ["desert3", "metro1"],
  ["metro1", "metro2"],
  ["metro2", "metro3"],
  ["metro3", "metro4"],
  ["metro3", "cloudtop"],
  ["cloudtop", "cloudtop2"],
  ["cloudtop2", "cloudtop3"],
  ["outpost", "terraces1"],
  ["terraces1", "terraces2"],
  ["terraces2", "terraces3"],
  ["terraces3", "terraces4"],
  ["terraces4", "mountains2"],
];
export const LOCKED_SPOTS: readonly LockedSpot[] = [];
export const REGIONS: readonly Region[] = [
  { title: "The Garden", places: ["garden"], titleAt: null, farTitleAt: null, ground: "garden" },
  { title: "The Plains", places: ["plains1", "plains2", "plains3"], titleAt: { x: 435 + ISLAND_RIGHT, y: 645 + ISLAND_DOWN }, farTitleAt: { x: 330 + ISLAND_RIGHT, y: 714 + ISLAND_DOWN }, ground: "plains" },
  { title: "The Forest", places: ["forest1", "forest2", "forest3"], titleAt: { x: 670 + ISLAND_RIGHT, y: 530 + ISLAND_DOWN }, farTitleAt: { x: 655 + ISLAND_RIGHT, y: 302 + ISLAND_DOWN }, ground: "forest" },
  { title: "The Beach", places: ["beach1", "beach2"], titleAt: { x: 620 + ISLAND_RIGHT, y: 695 + ISLAND_DOWN }, farTitleAt: { x: 660 + ISLAND_RIGHT, y: 582 + ISLAND_DOWN }, ground: "beach" },
  { title: "The Highlands", places: ["highlands1", "highlands2", "highlands3"], titleAt: { x: 430 + ISLAND_RIGHT, y: 390 + ISLAND_DOWN }, farTitleAt: { x: 520 + ISLAND_RIGHT, y: 340 + ISLAND_DOWN }, ground: "highlands" },
  { title: "The Ruins", places: ["ruins1", "ruins2", "ruins3"], titleAt: { x: 240 + ISLAND_RIGHT, y: 520 + ISLAND_DOWN }, farTitleAt: { x: 274 + ISLAND_RIGHT, y: 470 + ISLAND_DOWN }, ground: "ruins" },
  { title: "The Outpost", places: ["outpost"], titleAt: null, farTitleAt: null, ground: "outpost" },
  { title: "The Mountains", places: ["mountains1", "mountains2", "mountains3"], titleAt: { x: 415 + ISLAND_RIGHT, y: 270 + ISLAND_DOWN }, farTitleAt: { x: 339 + ISLAND_RIGHT, y: 170 + ISLAND_DOWN }, ground: "mountains" },
  { title: "The Desert", places: ["desert1", "desert2", "desert3"], titleAt: { x: 640 + ISLAND_RIGHT, y: 160 + ISLAND_DOWN }, farTitleAt: { x: 630 + ISLAND_RIGHT, y: 40 + ISLAND_DOWN }, ground: "desert" },
  { title: "The Blossom Terraces", places: ["terraces1", "terraces2", "terraces3", "terraces4"], titleAt: { x: 118, y: 594 }, farTitleAt: { x: 100, y: 570 }, ground: "terraces" },
  // Off the island, in the inset (UNDERGROUND).
  { title: "The Caverns", places: ["caverns1", "caverns2", "caverns3", "caverns4"], titleAt: { x: 211 + ISLAND_RIGHT, y: 137 }, farTitleAt: { x: 218 + ISLAND_RIGHT, y: 118 }, ground: "caverns" },
  // Underground too, so in the inset; a place of its own, whose name says it.
  { title: "The Lantern Camp", places: ["cavecamp"], titleAt: null, farTitleAt: null, ground: "caverns" },
  // Off the island too, in its own panel (METRO_PANEL): a stairway goes down from The Desert 3.
  { title: "The Metro", places: ["metro1", "metro2", "metro3", "metro4"], titleAt: { x: 626 + ISLAND_RIGHT, y: 124 }, farTitleAt: { x: 626 + ISLAND_RIGHT, y: 120 }, ground: "metro" },
  { title: "The Cloudtop", places: ["cloudtop", "cloudtop2", "cloudtop3"], titleAt: { x: 265 + ISLAND_RIGHT, y: 132 + ISLAND_DOWN }, farTitleAt: { x: 265 + ISLAND_RIGHT, y: 132 + ISLAND_DOWN }, ground: "sky" },
];

/**
 * The Caverns' framed panel in the sea north-west of the Mountains (docs/plains/plans/map-layouts.md, "The World map"):
 * a cave mouth goes down, so they needn't sit anywhere on the island. Its places make no land, and the way to them from
 * the island is drawn as a tunnel.
 */
export const UNDERGROUND = { left: ISLAND_RIGHT, top: 0, right: 434 + ISLAND_RIGHT, bottom: 150 } as const;
/**
 * The Metro's framed panel along the top beside The Caverns', above The Desert (Daniel, 16 Dec 2026: "Second box, map
 * bigger"): its stations in a line, a railway between them.
 */
export const METRO_PANEL = { left: 446 + ISLAND_RIGHT, top: 0, right: 810 + ISLAND_RIGHT, bottom: 150 } as const;
/** Off the island, in a panel of their own: The Caverns (and The Lantern Camp) and The Metro. */
export const isUnderground = (place: MapPlace) => REGIONS.some((region) => (region.ground === "caverns" || region.ground === "metro") && region.places.includes(place));

export const isAloft = (place: MapPlace) => REGIONS.some((region) => region.ground === "sky" && region.places.includes(place));

export const SPOT_HALF_WIDTH = 45;
export const SPOT_ABOVE = 40;
export const SPOT_BELOW = 48;

export const regionOf = (place: MapPlace): Region | undefined => REGIONS.find((region) => region.places.includes(place));

export const peopleOn = (counts: Readonly<Record<string, number>> | undefined, place: MapPlace): number | null => {
  const here = counts?.[place] ?? 0;
  return here > 0 ? here : null;
};

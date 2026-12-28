// The names a test build's game link takes (?preview=, ?drill=, ?start=):
// still moments for screenshots. They live apart from the games so the game
// route can check a link without loading every game's rules: on the web, what
// the route imports comes with every page.

export const GLIDER_PREVIEWS = ["dive", "launch", "high", "world", "world3", "world6", "night"] as const;
export type GliderPreview = (typeof GLIDER_PREVIEWS)[number];
export const isGliderPreview = (value: string): value is GliderPreview =>
  (GLIDER_PREVIEWS as readonly string[]).includes(value);

export const HOP_PREVIEWS = [
  "opening",
  "clouds",
  "dusk",
  "night",
  "aurora",
  "climb1k",
  "climb5k",
  "climb10k",
  "climb15k",
  "best",
  "crossed",
  "break",
  "onebounce",
  "spring",
  "propeller",
  "propellerleft",
  "jetpack",
  "drop",
  "high",
  "summit",
] as const;
/**
 * The page at any height, `at` and the points it's coloured for (at4500 is
 * part way from dusk to night), with every dashed thing on it: a one-bounce
 * platform, a sliding one on its track, and the BEST line.
 */
type HeightPreview = `at${number}`;
export type HopPreview = (typeof HOP_PREVIEWS)[number] | HeightPreview;

export const HEIGHT_PREVIEW = /^at(\d{1,6})$/;

export const isHopPreview = (value: string): value is HopPreview =>
  (HOP_PREVIEWS as readonly string[]).includes(value) || HEIGHT_PREVIEW.test(value);

export const CHASE_PREVIEWS = [
  "start",
  "stumble",
  "jump",
  "slide",
  "pit",
  "fell",
  "corner",
  "clean",
  "fork",
  "threeway",
  "turning",
  "late",
  "missed",
  "fast",
  "dusk",
  "night",
  "caught",
  "forest",
  "farm",
  "chain",
  "fence",
  "fence-night",
  "overhead",
  "overhead-night",
] as const;
export type ChasePreview = (typeof CHASE_PREVIEWS)[number];
export const isChasePreview = (value: string): value is ChasePreview => (CHASE_PREVIEWS as readonly string[]).includes(value);

export const FLAPPY_PREVIEWS = ["green", "orange", "purple"] as const;
export type FlappyPreview = (typeof FLAPPY_PREVIEWS)[number];
export const isFlappyPreview = (value: string): value is FlappyPreview => (FLAPPY_PREVIEWS as readonly string[]).includes(value);

export const CROSSING_PREVIEWS = ["start", "road", "water", "warning", "coming", "far", "caught", "over"] as const;
export type CrossingPreview = (typeof CROSSING_PREVIEWS)[number];
export const isCrossingPreview = (value: string): value is CrossingPreview => (CROSSING_PREVIEWS as readonly string[]).includes(value);

export const SHOOTER_PREVIEWS = ["carrier", "pickup", "single", "double", "diagonal", "triple", "spray", "gunship", "tempest", "warn-fan", "warn-wall", "warn-spiral"] as const;
export type ShooterPreview = (typeof SHOOTER_PREVIEWS)[number];
export const isShooterPreview = (value: string): value is ShooterPreview => (SHOOTER_PREVIEWS as readonly string[]).includes(value);

export const SLICER_PREVIEWS = ["start", "midwave", "combo", "hazard", "late", "over"] as const;
export type SlicerPreview = (typeof SLICER_PREVIEWS)[number];
export const isSlicerPreview = (value: string): value is SlicerPreview => (SLICER_PREVIEWS as readonly string[]).includes(value);

export const SNAKES_PREVIEWS = ["start", "mid", "long", "obstacles", "golden", "snail", "over", "beads"] as const;
export type SnakesPreview = (typeof SNAKES_PREVIEWS)[number];
export const isSnakesPreview = (value: string): value is SnakesPreview => (SNAKES_PREVIEWS as readonly string[]).includes(value);

export const DOUBLES_DRILL_NAMES = ["merge", "last", "milestone", "tiles"] as const;
export type DoublesDrill = (typeof DOUBLES_DRILL_NAMES)[number];
export const isDoublesDrill = (value: string): value is DoublesDrill => (DOUBLES_DRILL_NAMES as readonly string[]).includes(value);

export const HARVEST_PREVIEWS = ["start", "pile", "chain", "golden", "warning", "full"] as const;
export type HarvestPreview = (typeof HARVEST_PREVIEWS)[number];
export const isHarvestPreview = (value: string): value is HarvestPreview => (HARVEST_PREVIEWS as readonly string[]).includes(value);

export const HARVEST_DRILLS = ["merge", "over", "full"] as const;
export type HarvestDrill = (typeof HARVEST_DRILLS)[number];
export const isHarvestDrill = (value: string): value is HarvestDrill => (HARVEST_DRILLS as readonly string[]).includes(value);

export const PATTERN_KINDS = ["rock", "tall", "wide", "double", "triple", "stair", "beam", "bar", "hang", "twin"] as const;
export type PatternKind = (typeof PATTERN_KINDS)[number];
export const isPatternKind = (value: string): value is PatternKind => (PATTERN_KINDS as readonly string[]).includes(value);

/** A whole positive score of at most a million, else undefined: where a practice run (?start=, ?autoplay=, ?wave=) begins. */
export const practiceStart = (value: string | undefined) => {
  const score = Number(value);
  return Number.isInteger(score) && score > 0 && score <= 1_000_000 ? score : undefined;
};

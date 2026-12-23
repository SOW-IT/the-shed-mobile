import type { MapBox } from "../../../shared/plainsLayout";
import { inSight, type Sight } from "./plainsCamera";

const ART = { width: 1376, height: 768 };
/** Where a pixel of a 1376 by 768 field picture is on a map whose picture covers `art`. */
export const toWorld = (px: number, py: number, art: MapBox) => ({
  x: art.minX + (px / ART.width) * (art.maxX - art.minX),
  z: art.minZ + (py / ART.height) * (art.maxZ - art.minZ),
});

export type Butterfly = { id: string; x: number; z: number; tint: number };

export const butterfliesOn = (art: MapBox): readonly Butterfly[] => [
  { id: "upper", ...toWorld(700, 240, art), tint: 0 },
  { id: "lower", ...toWorld(900, 600, art), tint: 1 },
  { id: "right", ...toWorld(1180, 430, art), tint: 2 },
  { id: "left", ...toWorld(220, 470, art), tint: 3 },
  { id: "corner", ...toWorld(260, 260, art), tint: 0 },
];

export const butterflyAt = (homeX: number, homeZ: number, i: number, t: number) => {
  return {
    x: homeX + Math.sin(t * 0.5 + i * 1.7) * 1.4 + Math.sin(t * 1.3 + i) * 0.3,
    y: 0.7 + Math.sin(t * 2.1 + i) * 0.18,
    z: homeZ + Math.sin(t * 0.7 + i * 2.3) * 0.9,
  };
};

/** `butterflyAt` is back where it began after this long: every wave in it is a whole number of tenths of a turn. */
export const BUTTERFLY_LAP_MS = 20 * Math.PI * 1000;
/** One beat of its wings. */
export const BUTTERFLY_BEAT_MS = (Math.PI / 13) * 1000;
export const BUTTERFLY_WING = 0.13;
const BUTTERFLY_REACH = 2;
const BUTTERFLY_TALL = 2;

export const butterfliesInSight = (homes: readonly Butterfly[], sight: Sight) => homes.flatMap((b, i) => (inSight(sight, b, BUTTERFLY_REACH, BUTTERFLY_TALL) ? [{ b, i }] : []));

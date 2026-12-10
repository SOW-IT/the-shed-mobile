import { MAP_ART } from "../../../shared/plains";
import { inSight, type Sight } from "./plainsCamera";

const ART = { width: 1376, height: 768 };
export const toWorld = (px: number, py: number) => ({
  x: MAP_ART.minX + (px / ART.width) * (MAP_ART.maxX - MAP_ART.minX),
  z: MAP_ART.minZ + (py / ART.height) * (MAP_ART.maxZ - MAP_ART.minZ),
});

export type Butterfly = { id: string; x: number; z: number; tint: number };

export const BUTTERFLIES: readonly Butterfly[] = [
  { id: "upper", ...toWorld(700, 240), tint: 0 },
  { id: "lower", ...toWorld(900, 600), tint: 1 },
  { id: "right", ...toWorld(1180, 430), tint: 2 },
  { id: "left", ...toWorld(220, 470), tint: 3 },
  { id: "corner", ...toWorld(260, 260), tint: 0 },
];

export const butterflyAt = (homeX: number, homeZ: number, i: number, t: number) => {
  "worklet";
  return {
    x: homeX + Math.sin(t * 0.5 + i * 1.7) * 1.4 + Math.sin(t * 1.3 + i) * 0.3,
    y: 0.7 + Math.sin(t * 2.1 + i) * 0.18,
    z: homeZ + Math.sin(t * 0.7 + i * 2.3) * 0.9,
  };
};

export const BUTTERFLY_WING = 0.13;
const BUTTERFLY_REACH = 2;
const BUTTERFLY_TALL = 2;

export const butterfliesInSight = (sight: Sight) => BUTTERFLIES.flatMap((b, i) => (inSight(sight, b, BUTTERFLY_REACH, BUTTERFLY_TALL) ? [{ b, i }] : []));

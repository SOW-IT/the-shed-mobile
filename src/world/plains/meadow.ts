import type { MapBox } from "@shared/plainsLayout";
import { toWorld } from "./butterflies";

const MEADOWS = [
  { left: 560, top: 150, width: 280, height: 190 },
  { left: 150, top: 200, width: 200, height: 120 },
  { left: 620, top: 500, width: 560, height: 220 },
  { left: 1080, top: 320, width: 200, height: 220 },
  { left: 60, top: 420, width: 260, height: 120 },
  { left: 560, top: 600, width: 260, height: 150 },
];

const seeded = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

export type Plant = { id: string; x: number; z: number; kind: "tuft" | "flower"; tint: number; phase: number; size: number };

// Underground fields have no painted meadow. Keep every visible plant live there.
export const bakedPlant = (map: string, index: number) => {
  if (map.startsWith("cave") || map.startsWith("metro")) return false;
  // The landmark fields keep one plant in eight swaying, at the same positions as before.
  const stride = /^(forest|beach|highlands|outpost|desert)/.test(map) ? 8 : 4;
  return index % stride !== 0;
};

export const plantsOn = (art: MapBox): Plant[] => {
  const random = seeded(42);
  const plants: Plant[] = [];
  MEADOWS.forEach((meadow, i) => {
    const count = Math.round((meadow.width * meadow.height) / 5200);
    for (let n = 0; n < count; n++) {
      const at = toWorld(meadow.left + random() * meadow.width, meadow.top + random() * meadow.height, art);
      const flower = (n + i) % 3 === 0;
      plants.push({ id: `${i}-${n}`, ...at, kind: flower ? "flower" : "tuft", tint: Math.floor(random() * 4), phase: random() * Math.PI * 2, size: 0.8 + random() * 0.4 });
    }
  });
  return plants;
};

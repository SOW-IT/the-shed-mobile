import { DIMMED_SHARE, PLAINS, type PlainsMap } from "@shared/plains";
import type { MapMood } from "./mapMoods";
import { moodLights, type MoodLight } from "./moodLight";
import type { FieldView } from "./usePlainsRoom";

const THICKEST_SNOWFALL = PLAINS.mountains3.snowfall ?? 1;
export const snowShare = (count: number | undefined) => (count === undefined ? 1 : Math.sqrt(count / THICKEST_SNOWFALL));

export const mapLights = (map: PlainsMap, art: Pick<MapMood, "field" | "lamps">, view: FieldView, calm: boolean): readonly MoodLight[] => {
  const lights = moodLights(map, view, calm, art.lamps);
  if (art.field !== undefined) return lights;
  const { dimmedUntil } = view.me;
  const share = dimmedUntil !== undefined && view.now < dimmedUntil ? DIMMED_SHARE : 1;
  return lights.filter((light) => !light.painted).map((light) => ({ ...light, reach: light.reach * share }));
};

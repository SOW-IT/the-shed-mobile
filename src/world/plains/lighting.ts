import { DIMMED_SHARE, PLAINS, type PlainsMap } from "@shared/plains";
import { litMonster, type MapMood } from "./mapMoods";
import { CROWNS, lightsOn, litBy, moodLights, poolsOf, type Lit, type MoodLight } from "./moodLight";
import type { FieldView } from "./usePlainsRoom";

/** What the lights do in one frame: the pools to draw, and the light on each monster by its id. */
export type Lighting = { lights: readonly MoodLight[]; pools: readonly (MoodLight | undefined)[]; monsters: ReadonlyMap<number, Lit | null> };

const THICKEST_SNOWFALL = PLAINS.mountains3.snowfall ?? 1;
export const snowShare = (count: number | undefined) => (count === undefined ? 1 : Math.sqrt(count / THICKEST_SNOWFALL));

export const mapLights = (map: PlainsMap, art: Pick<MapMood, "field" | "lamps">, view: FieldView, calm: boolean): readonly MoodLight[] => {
  const lights = moodLights(map, view, calm, art.lamps);
  if (art.field !== undefined) return lights;
  const { dimmedUntil } = view.me;
  const share = dimmedUntil !== undefined && view.now < dimmedUntil ? DIMMED_SHARE : 1;
  return lights.filter((light) => !light.painted).map((light) => ({ ...light, reach: light.reach * share }));
};

export const lightingOf = (map: PlainsMap, art: Pick<MapMood, "field" | "monsters" | "lamps">, view: FieldView, calm: boolean, lights = mapLights(map, art, view, calm)): Lighting => {
  const monsters = new Map<number, Lit | null>();
  for (const monster of view.monsters) {
    if (!litMonster(art, monster.kind)) continue;
    // Nobody is lit by their own crown.
    monsters.set(monster.id, litBy(CROWNS[monster.kind] ? lightsOn(lights, monster) : lights, monster));
  }
  return { lights, pools: poolsOf(lights), monsters };
};

import type { PlainsMap } from "@shared/plains";
import { litMonster, type MapMood } from "./mapMoods";
import { CROWNS, lightsOn, litBy, moodLights, poolsOf, type Lit, type MoodLight } from "./moodLight";
import type { FieldView } from "./usePlainsRoom";

/** What the lights do in one frame: the pools to draw, and the light on each monster by its id. */
export type Lighting = { lights: readonly MoodLight[]; pools: readonly (MoodLight | undefined)[]; monsters: ReadonlyMap<number, Lit | null> };

export const lightingOf = (map: PlainsMap, art: Pick<MapMood, "monsters" | "lamps">, view: FieldView, calm: boolean): Lighting => {
  const lights = moodLights(map, view, calm, art.lamps);
  const monsters = new Map<number, Lit | null>();
  for (const monster of view.monsters) {
    if (!litMonster(art, monster.kind)) continue;
    // Nobody is lit by their own crown.
    monsters.set(monster.id, litBy(CROWNS[monster.kind] ? lightsOn(lights, monster) : lights, monster));
  }
  return { lights, pools: poolsOf(lights), monsters };
};

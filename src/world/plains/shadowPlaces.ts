import type { CloneSkill } from "../../../shared/plainsJobs";

/** Where each shadow stands, in units from the Rogue: one at their left shoulder, two either side, three with one further left. */
const PLACES: Record<1 | 2 | 3, readonly (readonly [number, number])[]> = {
  1: [[-0.75, 0.15]],
  2: [[-0.75, 0.15], [0.75, 0.15]],
  3: [[-0.75, 0.15], [0.75, 0.15], [-1.5, 0.3]],
};
const SHADOWS: Record<CloneSkill, 1 | 2 | 3> = { shadowclone: 1, twinfang: 1, shadowdance: 1, splitshade: 2, shadowarmy: 3 };
export const shadowPlaces = (skill: CloneSkill) => PLACES[SHADOWS[skill]];

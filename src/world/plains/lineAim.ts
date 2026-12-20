import { galeLength, skillAim, type PlainsMap } from "../../../shared/plains";
import { isOrbSkill, orbOf, type CastSkill } from "../../../shared/plainsJobs";

type Spot = { x: number; z: number };

/**
 * A held Arcane Orb (or Orb Explosion, or Chain Reaction): the lane its orb will roll along if you let go now, drawn
 * from you as Gale Arrow's held aim is (Daniel, 20 Dec 2026: "show a direction of where it would go when holding onto
 * it ... but there is no charge up"). It is a single press, so the room is told nothing until you let go, and then
 * only the usual cast with its aim: holding longer changes nothing, and nothing here depends on how long it was held.
 */
export type LineAim = { skill: CastSkill; heading: number; length: number; width: number };

/** The skills whose hold draws a lane: the orbs that roll out ahead. Meteor Orb's family is held and aimed at a spot. */
export const aimsLine = (skill: CastSkill | null | undefined): boolean => skill !== null && skill !== undefined && isOrbSkill(skill);

/**
 * Where the orb would roll if it were cast now: the same aim the cast sends (`skillAim`: the stick if pushed, else your
 * lock, else straight ahead), as long as the room rolls it (its length, cut short where the map ends) and as wide.
 */
export const lineAim = (skill: CastSkill, level: number, stick: Spot | null, me: Spot & { heading: number }, locked: Spot | undefined, map: PlainsMap): LineAim | null => {
  if (!isOrbSkill(skill)) return null;
  const aim = skillAim(skill, stick, me, locked);
  const heading = Math.atan2(aim.x, aim.z);
  const orb = orbOf(Math.max(1, level), skill);
  return { skill, heading, length: Math.min(orb.length, galeLength(me, heading, map)), width: orb.radius * 2 };
};

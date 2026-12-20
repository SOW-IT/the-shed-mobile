import { isJobSkillId, jobReach, type CastSkill } from "./plainsJobs";
import { GALE } from "./plainsUltimates";

type Spot = { x: number; z: number };

/** `rest`: where it lands with the stick at rest: straight ahead at full reach (Arrow Rain), or on you (Sanctuary). */
type GroundAimSpec = { reach: number; lockWins: boolean; bearingOnly: boolean; rest: "ahead" | "here" };
export type GroundAimSource = "stick" | "default";

const GROUND_AIMED: Partial<Record<CastSkill, { lockWins: boolean; bearingOnly: boolean; rest: "ahead" | "here" }>> = {
  arrowrain: { lockWins: true, bearingOnly: false, rest: "ahead" },
  arrowstorm: { lockWins: true, bearingOnly: false, rest: "ahead" },
  fallingstar: { lockWins: true, bearingOnly: false, rest: "ahead" },
  stormwall: { lockWins: true, bearingOnly: false, rest: "ahead" },
  starfall: { lockWins: true, bearingOnly: false, rest: "ahead" },
  // The Mage's Meteor Orb and Meteor Shower are held and aimed as Falling Star and Starfall are.
  meteororb: { lockWins: true, bearingOnly: false, rest: "ahead" },
  meteorshower: { lockWins: true, bearingOnly: false, rest: "ahead" },
  // The Warrior's Leap and its upgrades, held and aimed as the rains are: onto the monster locked on, else where aimed.
  leap: { lockWins: true, bearingOnly: false, rest: "ahead" },
  earthquake: { lockWins: true, bearingOnly: false, rest: "ahead" },
  aftershock: { lockWins: true, bearingOnly: false, rest: "ahead" },
  guardianleap: { lockWins: true, bearingOnly: false, rest: "ahead" },
  laststand: { lockWins: true, bearingOnly: false, rest: "ahead" },
  galearrow: { lockWins: false, bearingOnly: true, rest: "ahead" },
  sanctuary: { lockWins: false, bearingOnly: false, rest: "here" },
  hallowedground: { lockWins: false, bearingOnly: false, rest: "here" },
};

export const GROUND_AIM_NEAR = 1;
export const GROUND_AIM_DEAD_ZONE = 0.15;

export const isGroundAimed = (skill: CastSkill) => GROUND_AIMED[skill] !== undefined;
/** Ground-aimed at a spot, so the hold draws a circle there: Arrow Rain and Sanctuary, not Gale Arrow, which aims a bearing. */
export const aimsCircle = (skill: CastSkill) => GROUND_AIMED[skill]?.bearingOnly === false;

export const groundAimOf = (skill: CastSkill, level: number): GroundAimSpec | null => {
  const aimed = GROUND_AIMED[skill];
  if (!aimed) return null;
  if (skill === "galearrow") return { reach: GALE.aimReach, ...aimed };
  return isJobSkillId(skill) ? { reach: jobReach(skill, level), ...aimed } : null;
};

export const tiltDistance = (tilt: number, reach: number) => {
  const near = Math.min(GROUND_AIM_NEAR, reach);
  const pushed = Math.min(1, Math.max(0, (tilt - GROUND_AIM_DEAD_ZONE) / (1 - GROUND_AIM_DEAD_ZONE)));
  return near + (reach - near) * pushed;
};

export const withinReach = (offset: Spot, reach: number): Spot => {
  const length = Math.hypot(offset.x, offset.z);
  return length > reach ? { x: (offset.x / length) * reach, z: (offset.z / length) * reach } : { x: offset.x, z: offset.z };
};

export const stickGroundAim = (stick: Spot | null, heading: number, reach: number, rest: "ahead" | "here" = "ahead"): { offset: Spot; source: GroundAimSource } => {
  if (!stick) return { offset: rest === "here" ? { x: 0, z: 0 } : { x: Math.sin(heading) * reach, z: Math.cos(heading) * reach }, source: "default" };
  const tilt = Math.hypot(stick.x, stick.z);
  if (rest === "here" && tilt <= GROUND_AIM_DEAD_ZONE) return { offset: { x: 0, z: 0 }, source: "default" };
  const distance = tiltDistance(Math.min(1, tilt), reach);
  const bearing = tilt > 1e-6 ? { x: stick.x / tilt, z: stick.z / tilt } : { x: Math.sin(heading), z: Math.cos(heading) };
  return { offset: { x: bearing.x * distance, z: bearing.z * distance }, source: "stick" };
};

export const groundAimSpot = (from: Spot, offset: Spot, locked: Spot | undefined, reach: number): Spot => {
  const toward = withinReach(locked ? { x: locked.x - from.x, z: locked.z - from.z } : offset, reach);
  return { x: from.x + toward.x, z: from.z + toward.z };
};

export const bearingAim = (offset: Spot, heading: number, reach: number): Spot => {
  const length = Math.hypot(offset.x, offset.z);
  return length > 1e-6 ? { x: (offset.x / length) * reach, z: (offset.z / length) * reach } : { x: Math.sin(heading) * reach, z: Math.cos(heading) * reach };
};

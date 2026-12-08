import { aimedGroundSpot, aimHeading, spawning } from "../../../shared/plains";
import { bearingAim, GROUND_AIM_DEAD_ZONE, groundAimOf, stickGroundAim, type GroundAimSource } from "../../../shared/plainsGroundAim";
import type { CastSkill } from "../../../shared/plainsJobs";

type Spot = { x: number; z: number };
export type AimState = { held: Spot | null; kept: { stick: Spot; at: number } | null; holdSince: number | null };
type GroundAim = { spot: Spot; offset: Spot; heading: number; source: GroundAimSource | "lock" };

export const AIM_LET_GO_MS = 200;

const thousandths = (n: number) => Math.round(n * 1000) / 1000;

export const fineStick = (stick: Spot | null): Spot | null => {
  if (!stick) return null;
  const length = Math.hypot(stick.x, stick.z);
  const scale = length > 1 ? 1 / length : 1;
  return { x: thousandths(stick.x * scale), z: thousandths(stick.z * scale) };
};

export const NO_AIM: AimState = { held: null, kept: null, holdSince: null };

const pushed = (stick: Spot | null): stick is Spot => stick !== null && Math.hypot(stick.x, stick.z) > GROUND_AIM_DEAD_ZONE;

const pushedThisHold = (aim: AimState) => (aim.kept && aim.holdSince !== null && aim.kept.at >= aim.holdSince && pushed(aim.kept.stick) ? aim.kept : null);

const fresh = (aim: AimState, at: number) => pushedThisHold(aim) ?? (aim.kept && at - aim.kept.at <= AIM_LET_GO_MS ? aim.kept : null);

export const holdAim = (aim: AimState, since: number | null, pressedAt = since): AimState => {
  const carried = since !== null && pressedAt !== null && aim.kept && pushed(aim.kept.stick) && pressedAt - aim.kept.at <= AIM_LET_GO_MS ? { ...aim.kept, at: since } : null;
  return { ...aim, kept: carried, holdSince: since };
};

export const nextAim = (was: AimState, stick: Spot | null, at: number): AimState => {
  if (pushed(stick)) return { ...was, held: stick, kept: null };
  const keep = was.held && (pushed(was.held) || stick === null) ? { stick: was.held, at } : null;
  return { ...was, held: stick, kept: fresh(was, at) ?? keep };
};

export const aimingStick = (aim: AimState, at: number) => (pushed(aim.held) ? aim.held : (fresh(aim, at)?.stick ?? aim.held));

export const groundAim = (skill: CastSkill, level: number, stick: Spot | null, me: Spot & { heading: number }, locked: (Spot & { bornAt: number }) | undefined, now: number): GroundAim | null => {
  const aim = groundAimOf(skill, level);
  if (!aim) return null;
  const landsOn = aim.lockWins && locked && !spawning({ now }, locked) ? locked : undefined;
  const aimed = stickGroundAim(stick, me.heading, aim.reach, aim.rest);
  if (aim.bearingOnly) {
    const along = bearingAim(aimed.offset, me.heading, aim.reach);
    const offset = { x: thousandths(along.x), z: thousandths(along.z) };
    return { spot: { x: me.x + offset.x, z: me.z + offset.z }, offset, heading: aimHeading(offset, me.heading), source: aimed.source };
  }
  const landed = aimedGroundSpot(me, aimed.offset, landsOn, aim.reach);
  const offset = { x: thousandths(landed.x - me.x), z: thousandths(landed.z - me.z) };
  return { spot: aimedGroundSpot(me, offset, undefined, aim.reach), offset, heading: aimHeading(offset, me.heading), source: landsOn ? "lock" : aimed.source };
};

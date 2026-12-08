import { aimedGroundSpot, aimHeading, spawning } from "../../../shared/plains";
import { GROUND_AIM_DEAD_ZONE, groundAimOf, stickGroundAim, type GroundAimSource } from "../../../shared/plainsGroundAim";
import type { CastSkill } from "../../../shared/plainsJobs";

type Spot = { x: number; z: number };
export type AimState = { held: Spot | null; kept: { stick: Spot; at: number } | null };
type GroundAim = { spot: Spot; offset: Spot; heading: number; source: GroundAimSource | "lock" };

export const AIM_LET_GO_MS = 200;

const thousandths = (n: number) => Math.round(n * 1000) / 1000;

export const fineStick = (stick: Spot | null): Spot | null => {
  if (!stick) return null;
  const length = Math.hypot(stick.x, stick.z);
  const scale = length > 1 ? 1 / length : 1;
  return { x: thousandths(stick.x * scale), z: thousandths(stick.z * scale) };
};

export const NO_AIM: AimState = { held: null, kept: null };

const pushed = (stick: Spot | null): stick is Spot => stick !== null && Math.hypot(stick.x, stick.z) > GROUND_AIM_DEAD_ZONE;

const fresh = (kept: AimState["kept"], at: number) => (kept && at - kept.at <= AIM_LET_GO_MS ? kept : null);

export const nextAim = (was: AimState, stick: Spot | null, at: number): AimState => {
  if (pushed(stick)) return { held: stick, kept: null };
  const keep = was.held && (pushed(was.held) || stick === null) ? { stick: was.held, at } : null;
  return { held: stick, kept: fresh(was.kept, at) ?? keep };
};

export const aimingStick = (aim: AimState, at: number) => (pushed(aim.held) ? aim.held : (fresh(aim.kept, at)?.stick ?? aim.held));

export const groundAim = (skill: CastSkill, level: number, stick: Spot | null, me: Spot & { heading: number }, locked: (Spot & { bornAt: number }) | undefined, now: number): GroundAim | null => {
  const aim = groundAimOf(skill, level);
  if (!aim) return null;
  const landsOn = aim.lockWins && locked && !spawning({ now }, locked) ? locked : undefined;
  const aimed = stickGroundAim(stick, me.heading, aim.reach);
  const landed = aimedGroundSpot(me, aimed.offset, landsOn, aim.reach);
  const offset = { x: thousandths(landed.x - me.x), z: thousandths(landed.z - me.z) };
  return { spot: aimedGroundSpot(me, offset, undefined, aim.reach), offset, heading: aimHeading(offset, me.heading), source: landsOn ? "lock" : aimed.source };
};

import { aimedGroundSpot, aimHeading, spawning } from "../../../shared/plains";
import { aimsCircle, bearingAim, GROUND_AIM_DEAD_ZONE, groundAimOf, stickGroundAim, withinReach, type GroundAimSource } from "../../../shared/plainsGroundAim";
import type { CastSkill } from "../../../shared/plainsJobs";

type Spot = { x: number; z: number };
export type AimState = { held: Spot | null; kept: { stick: Spot; at: number } | null; holdSince: number | null };
type GroundAim = { spot: Spot; offset: Spot; heading: number; source: GroundAimSource | "lock" | "keys" };
/** The web's keyboard aim: while a ground-aimed skill is held, the movement keys walk its spot (`offset`, from you) at KEY_AIM_SPEED. */
export type KeyAim = { offset: Spot | null; dir: Spot | null; at: number | null };

export const AIM_LET_GO_MS = 200;
/** Units a second the keys walk the spot: across Arrow Rain's whole reach in about a second. */
export const KEY_AIM_SPEED = 5;
export const NO_KEY_AIM: KeyAim = { offset: null, dir: null, at: null };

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

export const steerKeyAim = (was: KeyAim, dir: Spot | null): KeyAim => ({ ...was, dir });

/**
 * The keys' spot at `at`, walked on from where it was (or from `start`, where the stick has it, the first time a key
 * moves it this hold), and kept within reach. Only skills that aim a circle walk: Gale Arrow keeps aiming a bearing.
 */
export const walkKeyAim = (was: KeyAim, skill: CastSkill, level: number, start: Spot, at: number): KeyAim => {
  const aim = groundAimOf(skill, level);
  const seconds = was.at === null ? 0 : Math.max(0, at - was.at) / 1000;
  if (!aim || !aimsCircle(skill) || !was.dir || seconds === 0) return { ...was, at };
  const from = was.offset ?? start;
  const step = KEY_AIM_SPEED * seconds;
  const offset = withinReach({ x: from.x + was.dir.x * step, z: from.z + was.dir.z * step }, aim.reach);
  return { ...was, offset: { x: thousandths(offset.x), z: thousandths(offset.z) }, at };
};

/** A new hold starts from the stick again; the keys still down keep walking it. */
export const restartKeyAim = (was: KeyAim): KeyAim => ({ ...NO_KEY_AIM, dir: was.dir });

export const groundAim = (skill: CastSkill, level: number, stick: Spot | null, me: Spot & { heading: number }, locked: (Spot & { bornAt: number }) | undefined, now: number, keyed: Spot | null = null): GroundAim | null => {
  const aim = groundAimOf(skill, level);
  if (!aim) return null;
  const landsOn = aim.lockWins && locked && !spawning({ now }, locked) ? locked : undefined;
  const aimed = keyed && !aim.bearingOnly ? { offset: keyed, source: "keys" as const } : stickGroundAim(stick, me.heading, aim.reach, aim.rest);
  if (aim.bearingOnly) {
    const along = bearingAim(aimed.offset, me.heading, aim.reach);
    const offset = { x: thousandths(along.x), z: thousandths(along.z) };
    return { spot: { x: me.x + offset.x, z: me.z + offset.z }, offset, heading: aimHeading(offset, me.heading), source: aimed.source };
  }
  const landed = aimedGroundSpot(me, aimed.offset, landsOn, aim.reach);
  const offset = { x: thousandths(landed.x - me.x), z: thousandths(landed.z - me.z) };
  return { spot: aimedGroundSpot(me, offset, undefined, aim.reach), offset, heading: aimHeading(offset, me.heading), source: landsOn ? "lock" : aimed.source };
};

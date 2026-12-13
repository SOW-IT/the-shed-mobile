import { aimedGroundSpot, aimHeading, spawning, type PlainsMap } from "../../../shared/plains";
import { aimsCircle, bearingAim, GROUND_AIM_DEAD_ZONE, groundAimOf, stickGroundAim, withinReach, type GroundAimSource } from "../../../shared/plainsGroundAim";
import type { CastSkill } from "../../../shared/plainsJobs";

type Spot = { x: number; z: number };
export type AimState = { held: Spot | null; kept: { stick: Spot; at: number } | null; holdSince: number | null };
type GroundAim = { spot: Spot; offset: Spot; heading: number; source: GroundAimSource | "lock" | "keys" };
/** Where the held skill's ring sits this frame, eased after the stick or walked by the keys: what is drawn and what is cast. */
export type HeldAim = { offset: Spot; source: "stick" | "keys" };
/** The ring easing after the stick while a circle skill is held. */
export type EasedAim = { offset: Spot | null; at: number | null };
/** The web's keyboard aim: while a ground-aimed skill is held, the movement keys walk its spot (`offset`, from you) at KEY_AIM_SPEED. */
export type KeyAim = { offset: Spot | null; dir: Spot | null; at: number | null };

export const AIM_LET_GO_MS = 200;
/** Units a second the keys walk the spot: across Arrow Rain's whole reach in about a second. */
export const KEY_AIM_SPEED = 5;
export const NO_KEY_AIM: KeyAim = { offset: null, dir: null, at: null };
export const NO_EASED_AIM: EasedAim = { offset: null, at: null };
/**
 * How quickly the ring follows the stick (Daniel, 9 Dec 2026: "less sensitive to joystick movement"): it closes 63% of
 * the gap in this long. Easing is an average of where the stick has been, so the ring never moves faster than the stick
 * would move it, a quick wobble of the thumb mostly cancels out, and a held stick still gets all the way to full reach.
 */
export const AIM_EASE_MS = 100;
/** A held skill key steers the ring for this long before its charge shows; after that, only a charge on screen does. */
export const KEY_AIM_PRESS_MS = 250;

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

export const easeAim = (was: EasedAim, target: Spot, at: number): EasedAim => {
  if (!was.offset || was.at === null) return { offset: target, at };
  const k = 1 - Math.exp(-Math.max(0, at - was.at) / AIM_EASE_MS);
  return { offset: { x: was.offset.x + (target.x - was.offset.x) * k, z: was.offset.z + (target.z - was.offset.z) * k }, at };
};

/** Whether a monster the lock-winning skills would land on is there to land on. */
export const lockHolds = (locked: (Spot & { bornAt: number }) | undefined, now: number) => locked !== undefined && !spawning({ now }, locked);

/** The keys steer a skill's ring only if its aim would use them: a circle, and not one a live lock takes over. */
const keysSteer = (skill: CastSkill, locked: boolean) => aimsCircle(skill) && !(locked && groundAimOf(skill, 1)?.lockWins);

/**
 * Whether the web's movement keys walk the ring instead of the player. A charge on screen decides, however it began
 * (a skill key or a skill button); a skill key just pressed counts for KEY_AIM_PRESS_MS before its charge shows, so the
 * keys don't move the player for that first frame, but a key the room never charged (or fizzled) gives them back.
 */
export const keysAimNow = (charging: CastSkill | null, held: { skill: CastSkill; at: number; cooling: boolean }[], locked: boolean, now: number) => {
  if (charging !== null) return keysSteer(charging, locked);
  return held.some((press) => !press.cooling && now - press.at <= KEY_AIM_PRESS_MS && keysSteer(press.skill, locked));
};

export const groundAim = (skill: CastSkill, level: number, stick: Spot | null, me: Spot & { heading: number }, locked: (Spot & { bornAt: number }) | undefined, now: number, map: PlainsMap, held: HeldAim | null = null): GroundAim | null => {
  const aim = groundAimOf(skill, level);
  if (!aim) return null;
  const landsOn = aim.lockWins && locked && !spawning({ now }, locked) ? locked : undefined;
  const aimed = held && !aim.bearingOnly ? held : stickGroundAim(stick, me.heading, aim.reach, aim.rest);
  if (aim.bearingOnly) {
    const along = bearingAim(aimed.offset, me.heading, aim.reach);
    const offset = { x: thousandths(along.x), z: thousandths(along.z) };
    return { spot: { x: me.x + offset.x, z: me.z + offset.z }, offset, heading: aimHeading(offset, me.heading), source: aimed.source };
  }
  const landed = aimedGroundSpot(me, aimed.offset, landsOn, aim.reach, map);
  const offset = { x: thousandths(landed.x - me.x), z: thousandths(landed.z - me.z) };
  return { spot: aimedGroundSpot(me, offset, undefined, aim.reach, map), offset, heading: aimHeading(offset, me.heading), source: landsOn ? "lock" : aimed.source };
};

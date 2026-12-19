import { castLasts, HEAVY_MS, swingMs } from "../../../shared/plains";
import type { SeenFighter } from "../../../shared/plainsRoom";

export const BLINK_MS = 100;
const SETTLED = Number.MAX_SAFE_INTEGER;

export const artClock = (fighter: SeenFighter, now: number) => {
  const swinging = fighter.swingAt !== null && now < fighter.swingAt + swingMs(fighter.job);
  const casting = fighter.cast !== null && fighter.cast !== undefined && now < fighter.cast.at + Math.max(HEAVY_MS, castLasts(fighter.cast.skill));
  const charging = fighter.charging !== null && fighter.charging !== undefined;
  const walled = fighter.wallUntil !== undefined && now < fighter.wallUntil;
  const shielded = (fighter.shieldUntil !== undefined && now < fighter.shieldUntil) || (fighter.primedUntil !== undefined && now < fighter.primedUntil);
  const travelling = fighter.portalSince !== null;
  const empowered = fighter.ultimate !== undefined && now < fighter.ultimate.until;
  // Lifeward's wings beat for the whole ward, which outlasts its shield (CodeRabbit on #1013).
  const warded = fighter.wardUntil !== undefined && now < fighter.wardUntil;
  // Juggernaut's glow pulses until the sure swing, and Rallying Cry's banner fades as it runs out (CodeRabbit on #1023).
  const lifted = (fighter.sureUntil !== undefined && now < fighter.sureUntil) || (fighter.rallyUntil !== undefined && now < fighter.rallyUntil);
  // A hawk circling over its Archer flies round every frame, standing still or not (CodeRabbit on #1026).
  const circled = fighter.hawk !== undefined && fighter.hawk.on === null && now < fighter.hawk.until;
  // Shadows beside them fade in and darken while they stay.
  const shadowed = fighter.shadows !== undefined && now < fighter.shadows.until;
  if (fighter.dead || fighter.walking || swinging || casting || charging || walled || shielded || travelling || empowered || warded || lifted || circled || shadowed) return now;
  return now < fighter.guardUntil ? Math.floor(now / BLINK_MS) * BLINK_MS : SETTLED;
};

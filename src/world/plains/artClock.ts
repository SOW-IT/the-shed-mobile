import { castLasts, HEAVY_MS, swingMs } from "../../../shared/plains";
import type { SeenFighter } from "../../../shared/plainsRoom";

export const BLINK_MS = 100;
/** How long a Rogue's shadow takes to come and to go. */
export const SHADOW_FADE_MS = 300;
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
  // Shadows beside them come and go every frame. While they stay they only darken, too slowly to need more than a step a blink.
  const shadows = fighter.shadows !== undefined && now < fighter.shadows.until ? fighter.shadows : null;
  const fading = shadows !== null && (now < shadows.at + SHADOW_FADE_MS || now >= shadows.until - SHADOW_FADE_MS);
  if (fighter.dead || fighter.walking || swinging || casting || charging || walled || shielded || travelling || empowered || warded || lifted || fading) return now;
  const blink = Math.floor(now / BLINK_MS) * BLINK_MS;
  // Never back to before they had come: that would dim them again for a moment.
  if (shadows !== null) return Math.max(shadows.at + SHADOW_FADE_MS, blink);
  return now < fighter.guardUntil ? blink : SETTLED;
};

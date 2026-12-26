import { castLasts, HEAVY_MS, swingMs } from "../../../shared/plains";
import type { SeenFighter } from "../../../shared/plainsRoom";

export const BLINK_MS = 100;
/** How long a Rogue's shadow takes to come and to go. */
export const SHADOW_FADE_MS = 300;
const SETTLED = Number.MAX_SAFE_INTEGER;

const swingEnd = ({ swingAt, job }: SeenFighter) => (swingAt === null ? null : swingAt + swingMs(job));
const castEnd = ({ cast }: SeenFighter) => (cast === null || cast === undefined ? null : cast.at + Math.max(HEAVY_MS, castLasts(cast.skill)));

export const artClock = (fighter: SeenFighter, now: number) => {
  const swinging = now < (swingEnd(fighter) ?? -Infinity);
  const casting = now < (castEnd(fighter) ?? -Infinity);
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

/** From this many others on the map, their arms and feet are drawn about 30 times a second, as monsters' are, not every frame. */
export const CROWD = 4;
/** Whole and a multiple of `TURNS`, so no step lands a rounding error ahead of now. */
const CROWD_STEP_MS = 32;
/** They take turns, so no one frame draws them all. */
const TURNS = 4;

const turnOf = (id: string) => {
  let sum = 0;
  for (let n = 0; n < id.length; n++) sum += id.charCodeAt(n);
  return sum % TURNS;
};

/**
 * `artClock` for another player in a crowd. Where they stand still moves every frame; only their pose is stepped. A swing
 * or a cast that began since the last step is drawn from its start, never from before it, and one that ended since then
 * is over: someone who sets off just after a swing doesn't show the end of it again (CodeRabbit on #1118).
 */
export const crowdClock = (fighter: SeenFighter, now: number) => {
  const clock = artClock(fighter, now);
  if (clock !== now) return clock;
  const turn = (turnOf(fighter.id) * CROWD_STEP_MS) / TURNS;
  let drawn = Math.floor((now + turn) / CROWD_STEP_MS) * CROWD_STEP_MS - turn;
  for (const began of [fighter.swingAt, fighter.cast?.at, fighter.charging, fighter.ultimate?.at, fighter.shadows?.at, fighter.portalSince]) if (began !== null && began !== undefined && began <= now && began > drawn) drawn = began;
  for (const ended of [swingEnd(fighter), castEnd(fighter)]) if (ended !== null && ended <= now && ended > drawn) drawn = ended;
  return drawn;
};

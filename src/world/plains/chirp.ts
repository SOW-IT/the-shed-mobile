import { MONSTERS } from "../../../shared/plains";
import type { SeenMonster } from "../../../shared/plainsRoom";

/** How long a chirp shows, and how often a track cricket chirps standing between leaps (docs/plains/plans/metro.md, "Monsters"). */
export const CHIRP_MS = 360;
export const CHIRP_EVERY_MS = 1500;
/**
 * How far into a chirp a monster that chirps is at `now` (0 to CHIRP_MS), or null when it isn't chirping: only standing
 * still, not mid-move, not dazed, and not as it appears. Each cricket keeps its own beat (from its id), so a pair don't
 * chirp together. Drawn only; the room knows nothing of it.
 */
export const chirpAge = (monster: Pick<SeenMonster, "id" | "kind" | "moving" | "move" | "dazedUntil" | "bornAt">, now: number) => {
  if (!MONSTERS[monster.kind].chirps || monster.moving || monster.move || (monster.dazedUntil !== undefined && now < monster.dazedUntil)) return null;
  if (now - monster.bornAt < CHIRP_EVERY_MS) return null;
  const age = (now + monster.id * 577) % CHIRP_EVERY_MS;
  return age < CHIRP_MS ? age : null;
};

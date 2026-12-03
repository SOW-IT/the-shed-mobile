import { MAX_COPY, type Profile, type SeenFighter, type SentFighter } from "../../../shared/plainsRoom";

const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 15_000;

/**
 * How long to wait before reconnecting: 1 s, doubling up to 15 s, each wait
 * shortened at random by up to half, so a room restart (every deploy) doesn't
 * bring every phone back at the same moment.
 */
export const retryWait = (tries: number, random: () => number = Math.random) => Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** tries) * (0.5 + random() / 2);

/**
 * The room copy to open first: the same number as the World room Convex put
 * you in (its instance), so a poke or a friend's invite to "The Plains 1 2"
 * lands you in their field. Both cap a room at 20 (Plains QA on #750, 7).
 */
export const firstCopy = (instance: number | undefined) => (instance !== undefined && Number.isInteger(instance) && instance >= 1 && instance <= MAX_COPY ? instance : 1);

/** Fills in each fighter's name and look, which the room sends a phone only the first time it sees them (or when they change). */
export const withProfiles = (fighters: readonly SentFighter[], profiles: Map<string, Profile>): SeenFighter[] =>
  fighters.flatMap((f) => {
    if (f.name !== undefined && f.look !== undefined) profiles.set(f.id, { name: f.name, look: f.look, gear: f.gear });
    const profile = profiles.get(f.id);
    return profile ? [{ ...f, ...profile }] : [];
  });

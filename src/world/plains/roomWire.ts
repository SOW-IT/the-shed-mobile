import type { Profile, SeenFighter, SentFighter } from "../../../shared/plainsRoom";

const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 15_000;

/**
 * How long to wait before reconnecting: 1 s, doubling up to 15 s, each wait
 * shortened at random by up to half, so a room restart (every deploy) doesn't
 * bring every phone back at the same moment.
 */
export const retryWait = (tries: number, random: () => number = Math.random) => Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** tries) * (0.5 + random() / 2);

/** Fills in each fighter's name and look, which the room sends a phone only the first time it sees them (or when they change). */
export const withProfiles = (fighters: readonly SentFighter[], profiles: Map<string, Profile>): SeenFighter[] =>
  fighters.flatMap((f) => {
    if (f.name !== undefined && f.look !== undefined) profiles.set(f.id, { name: f.name, look: f.look, gear: f.gear });
    const profile = profiles.get(f.id);
    return profile ? [{ ...f, ...profile }] : [];
  });

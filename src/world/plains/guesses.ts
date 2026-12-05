import type { CastSkill } from "../../../shared/plainsJobs";

/** A hit this phone showed before the room said so: a basic attack (`skill` null), Heavy attack or Pierce, at the local time it was shown. */
export type Guess = { at: number; monster: number; skill: CastSkill | null };

/** Adds a guess, replacing an older one on the same snail for the same attack. */
export const addGuess = (guesses: readonly Guess[], guess: Guess): Guess[] => [...guesses.filter((g) => g.monster !== guess.monster || g.skill !== guess.skill), guess];

/**
 * The basic-attack guesses the room's word on a swing rules out, once the hits it carries have confirmed theirs:
 * the swing it answers (`answered`, that swing's impact frame here) and any older one. The phone picked another
 * snail, or the room missed, so those snails go back now rather than after the wait. `undefined`: the word came
 * before this phone's impact frame, so every basic guess still open is older than it.
 */
export const ruledOut = (guesses: readonly Guess[], answered: number | undefined): Guess[] => guesses.filter((g) => g.skill === null && (answered === undefined || g.at <= answered));

/**
 * Whether the room's word on a swing, heard at `wordAt` before this phone's impact frame, belongs to the swing
 * landing now (`local`): one swing's time at most. That swing is then already shown and the phone guesses nothing.
 */
export const answeredAhead = (wordAt: number | null, local: number, swingMs: number) => wordAt !== null && local - wordAt < swingMs;

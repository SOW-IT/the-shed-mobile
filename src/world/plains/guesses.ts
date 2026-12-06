import type { CastSkill } from "../../../shared/plainsJobs";
import type { SeenMonster } from "../../../shared/plainsRoom";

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

/**
 * A guess still on its way: an arrow in flight (`ARROW_FLIGHT_MS`) or Pierce's lunge, shown when it lands so the
 * snail isn't pushed before the arrow or the blade reaches it. `swing`: a basic attack's impact frame here, null
 * for Pierce. `knock` and `wait` are the push it gets.
 */
export type Pending = { due: number; swing: number | null; monster: number; skill: CastSkill | null; heading: number; knock: number; wait: number };

/** The pending guesses that land by `local`, and the rest. */
export const splitDue = (pending: readonly Pending[], local: number) => ({ due: pending.filter((p) => p.due <= local), rest: pending.filter((p) => p.due > local) });

/** The pending basic-attack guesses the room's word on a swing leaves to land: those of later swings. The word's own swing is already shown, hit or miss. */
export const pendingAfter = (pending: readonly Pending[], answered: number | undefined) => pending.filter((p) => p.swing === null || (answered !== undefined && p.swing > answered));

/**
 * The guesses (or pending ones) for `skill` that the room's result leaves out: it struck only `struck` (CodeRabbit
 * on #788). A Heavy attack's hits, Pierce's hit, or Pierce's cast naming its target (none: nothing in reach).
 */
export const notStruck = <T extends { monster: number; skill: CastSkill | null }>(list: readonly T[], skill: CastSkill, struck: ReadonlySet<number>): T[] =>
  list.filter((g) => g.skill === skill && !struck.has(g.monster));

/** Whether the snail's strike is still this guess's: a later guess (Heavy after a swing) or the room's hit replaces it (CodeRabbit on #788). */
export const ownsStrike = (owners: ReadonlyMap<number, Guess>, guess: Guess) => owners.get(guess.monster) === guess;

/**
 * Whether the room won't knock this monster back, so the phone guesses no push for it: one mid-move (#787: a
 * throw or a lunge) or a boss mid-stomp. The room's hit still shows its number when it comes.
 */
export const holdsGround = (monster: Pick<SeenMonster, "move" | "stompAt">) => Boolean(monster.move) || (monster.stompAt !== undefined && monster.stompAt !== null);

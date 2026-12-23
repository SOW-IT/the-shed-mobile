import { courseFor, GOLF_RULES, isCourse, isLong, type Course } from "../../../shared/golf/course";
import type { Shot } from "../../../shared/golf/physics";
import { playHole, readShots, totalHits, type HolePlay, type Round } from "../../../shared/golf/round";
import { addDays } from "../../../shared/twigAbsence";

export type SavedRound = { course: string; rules: number; owner: string | null; shots: Round; settled: boolean; refused?: boolean };

const ROUNDS_KEPT = 6;

const isSaved = (value: unknown): value is SavedRound => {
  if (typeof value !== "object" || value === null) return false;
  const round = value as Record<string, unknown>;
  return (
    typeof round.course === "string" &&
    isCourse(round.course) &&
    round.rules === GOLF_RULES &&
    (round.owner === null || typeof round.owner === "string") &&
    typeof round.settled === "boolean" &&
    (round.refused === undefined || typeof round.refused === "boolean") &&
    Array.isArray(round.shots) &&
    round.shots.length <= courseFor(round.course).holes.length &&
    round.shots.every((hole) => Array.isArray(hole) && hole.every(Array.isArray) && readShots(hole) !== null)
  );
};

export const parseRounds = (saved: string): readonly SavedRound[] => {
  try {
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed.filter(isSaved) : [];
  } catch {
    return [];
  }
};

type Progress = { hole: number; play: HolePlay | null; finished: boolean };

export const progressOf = (course: Course, shots: Round): Progress => {
  const last = shots.length - 1;
  if (last < 0) return { hole: 0, play: null, finished: false };
  const play = playHole(course, last, shots[last]);
  if (!play.done) return { hole: last, play, finished: false };
  return shots.length === course.holes.length ? { hole: last, play, finished: true } : { hole: last + 1, play: null, finished: false };
};

const isFinished = ({ course, shots }: SavedRound): boolean => {
  const played = courseFor(course);
  return shots.length === played.holes.length && progressOf(played, shots).finished;
};

export const hitsIn = (round: SavedRound): number => totalHits(round.shots.map((hole) => hole.length));

const playedBy = (round: SavedRound, player: string | null) => round.owner === player || round.owner === null;

export const onlyOwner = (rounds: readonly SavedRound[]): string | null => {
  const owners = new Set(rounds.flatMap(({ owner }) => (owner === null ? [] : [owner])));
  return owners.size === 1 ? [...owners][0] : null;
};

export const withoutOwner = (rounds: readonly SavedRound[], email: string): readonly SavedRound[] =>
  rounds.some(({ owner }) => owner === email) ? rounds.filter(({ owner }) => owner !== email) : rounds;

const heldBy = (rounds: readonly SavedRound[], player: string | null): SavedRound | null =>
  rounds.find((round) => round.owner === player) ?? rounds.find((round) => playedBy(round, player)) ?? null;

export const bestOn = (rounds: readonly SavedRound[], course: string, player: string | null): SavedRound | null =>
  heldBy(
    rounds.filter((round) => round.course === course && isFinished(round)).sort((a, b) => hitsIn(a) - hitsIn(b)),
    player
  );

export const roundOn = (rounds: readonly SavedRound[], course: string, player: string | null): SavedRound | null =>
  heldBy(
    rounds.filter((round) => round.course === course && !(isLong(course) && isFinished(round))),
    player
  );

export const withShot = (shots: Round, hole: number, shot: Shot): Round =>
  hole < shots.length ? shots.map((played, i) => (i === hole ? [...played, shot] : played)) : [...shots, [shot]];

const lastFew = (rounds: readonly SavedRound[]) => rounds.slice(-ROUNDS_KEPT);

export const saveShots = (rounds: readonly SavedRound[], course: string, player: string | null, shots: Round): readonly SavedRound[] => {
  const held = roundOn(rounds, course, player);
  if (held?.settled) return rounds;
  const next: SavedRound = { course, rules: GOLF_RULES, owner: player ?? held?.owner ?? null, shots, settled: false };
  const others = rounds.filter((round) => round !== held);
  if (!isLong(course)) return [...others.filter((round) => isLong(round.course)), ...lastFew([...others.filter((round) => !isLong(round.course)), next])];
  if (!isFinished(next)) return [...others, next];
  const best = bestOn(others.filter((round) => round.owner === next.owner), course, next.owner);
  if (best && hitsIn(best) <= hitsIn(next)) return others;
  return [...others.filter((round) => round !== best), next];
};

export const dropRound = (rounds: readonly SavedRound[], course: string, player: string | null): readonly SavedRound[] => {
  const held = roundOn(rounds, course, player);
  return held && !held.settled ? rounds.filter((round) => round !== held) : rounds;
};

export const roundToSend = (rounds: readonly SavedRound[], email: string, today: string): SavedRound | null =>
  rounds.find((round) => !round.settled && playedBy(round, email) && (isLong(round.course) || round.course >= addDays(today, -1)) && isFinished(round)) ?? null;

const isSame = (a: SavedRound, b: SavedRound) => a.course === b.course && JSON.stringify(a.shots) === JSON.stringify(b.shots);

export const claimed = (rounds: readonly SavedRound[], sent: SavedRound, email: string): readonly SavedRound[] =>
  rounds.map((round) => (round.owner === null && isSame(round, sent) ? { ...round, owner: email } : round));

export const settled = (rounds: readonly SavedRound[], sent: SavedRound, email: string, refused = false): readonly SavedRound[] =>
  rounds.map((round) => (round.owner === email && isSame(round, sent) ? { ...round, settled: true, refused } : round));

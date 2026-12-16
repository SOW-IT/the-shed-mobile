// Guess!: one player holds the phone to their forehead, screen out, and the
// group gives clues for the word on it. Tip the phone down (or tap the right
// half) when you get it, up (or the left half) to pass. These are its rules,
// with no screens: the round's clock, the words, the tilt and the scores.

import { cleanName, defaultName, PLAYERS_MAX } from "./partyPlayers";
import { fitsShape, type Kept } from "./keptGame";
import { random } from "./random";

/** How long a round lasts once the word is up. */
export const ROUND_SECONDS = 60;
/** The "put it on your forehead" count before the first word: 3, 2, 1. */
export const COUNTDOWN_SECONDS = 3;
/** How long the green or orange flash after an answer stays before the next word. */
export const FLASH_MS = 650;

export { cleanName, NAME_MAX, PLAYERS_MAX } from "./partyPlayers";

/** A word answered in a round: got it, or passed. */
export type GuessAnswer = { word: string; got: boolean };

export type GuessRound = {
  /** The deck's words in the order they come up. */
  words: readonly string[];
  /** Which of them is showing. */
  at: number;
  answers: readonly GuessAnswer[];
};

/**
 * A round's words: the deck shuffled, with the words already up this session
 * (`used`) at the back, so a group doesn't see the same word twice until
 * they've seen the whole deck.
 */
export const startRound = (words: readonly string[], used: readonly string[], seed: number): GuessRound => {
  const state = { seed };
  const shuffled = [...words];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random(state) * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const seen = new Set(used);
  return {
    words: [...shuffled.filter((word) => !seen.has(word)), ...shuffled.filter((word) => seen.has(word))],
    at: 0,
    answers: [],
  };
};

/** The word on screen. A round that gets through the whole deck starts it again. */
export const currentWord = (round: GuessRound): string => round.words[round.at % round.words.length] ?? "";

/** The word on screen answered, and the next one up. */
export const answer = (round: GuessRound, got: boolean): GuessRound => ({
  words: round.words,
  at: round.at + 1,
  answers: [...round.answers, { word: currentWord(round), got }],
});

export const roundScore = (round: Pick<GuessRound, "answers">): number => round.answers.filter((a) => a.got).length;

/**
 * The round's clock, in ms of play. It stops while the round is paused (the
 * leave question is up), so that time isn't lost.
 */
export type GuessClock = { startedAt: number; pausedAt: number | null; pausedMs: number };

export const startClock = (now: number): GuessClock => ({ startedAt: now, pausedAt: null, pausedMs: 0 });

export const pauseClock = (clock: GuessClock, now: number): GuessClock => (clock.pausedAt === null ? { ...clock, pausedAt: now } : clock);

export const resumeClock = (clock: GuessClock, now: number): GuessClock =>
  clock.pausedAt === null ? clock : { startedAt: clock.startedAt, pausedAt: null, pausedMs: clock.pausedMs + Math.max(0, now - clock.pausedAt) };

export const elapsedMs = (clock: GuessClock, now: number): number =>
  Math.max(0, (clock.pausedAt ?? now) - clock.startedAt - clock.pausedMs);

/**
 * A turn's clock kept on the phone at `savedAt`, paused at `now` where it had
 * got to: the time the app was closed isn't taken off the turn.
 */
export const heldClock = (clock: GuessClock, savedAt: number, now: number): GuessClock => ({
  startedAt: now - elapsedMs(clock, Math.min(savedAt, now)),
  pausedAt: now,
  pausedMs: 0,
});

type GuessPhase =
  | { kind: "countdown"; count: number }
  | { kind: "playing"; secondsLeft: number }
  | { kind: "over" };

/**
 * Where the round is, `elapsed` ms in: the count of 3, 2, 1, then the round's
 * seconds counting down (rounded up, so it shows 60 at the start and 1 in the
 * last second), then over.
 */
export const phaseAt = (elapsed: number, seconds = ROUND_SECONDS): GuessPhase => {
  const countdownMs = COUNTDOWN_SECONDS * 1000;
  if (elapsed < countdownMs) return { kind: "countdown", count: COUNTDOWN_SECONDS - Math.floor(elapsed / 1000) };
  const left = seconds * 1000 - (elapsed - countdownMs);
  if (left > 0) return { kind: "playing", secondsLeft: Math.ceil(left / 1000) };
  return { kind: "over" };
};

/**
 * Every word that has shown by `now`, for the sitting's `used` list: the
 * answered ones, and the one left on screen unanswered. Not the next word
 * while the last answer's flash still covers it, nor any during the count.
 */
export const wordsUp = (
  { round, clock, flash }: { round: GuessRound; clock: GuessClock; flash: { until: number } | null },
  now: number,
  seconds = ROUND_SECONDS
): string[] => {
  const answered = round.answers.map((a) => a.word);
  const overAt = clock.startedAt + clock.pausedMs + (COUNTDOWN_SECONDS + seconds) * 1000;
  // Nothing new shows once the clock is stopped or time is up.
  const until = Math.min(clock.pausedAt ?? now, overAt);
  const counting = phaseAt(elapsedMs(clock, now), seconds).kind === "countdown";
  return counting || (flash !== null && until <= flash.until) ? answered : [...answered, currentWord(round)];
};

// The tilt. Held to the forehead, the screen faces the group and stands
// upright, so gravity lies along the screen and none of it goes through it.
// Nodding forward turns the screen to the floor; tipping your head back
// turns it to the ceiling. Which way round the phone is in landscape (and so
// its x and y) doesn't matter: only the share of gravity through the screen.

/** One accelerometer reading in g, turned toward the ground (`towardGround` in tilt.ts). */
type Gravity = { x: number; y: number; z: number };

/**
 * How far the screen faces the floor, in degrees: 0 upright, 90 face down,
 * -90 face up. Null when there's no gravity to read (free fall, a bad sample).
 */
export const faceTiltOf = (gravity: Gravity): number | null => {
  const size = Math.hypot(gravity.x, gravity.y, gravity.z);
  if (!(size >= 0.2)) return null;
  const through = Math.max(-1, Math.min(1, gravity.z / size));
  return (Math.asin(through) * 180) / Math.PI;
};

/** Degrees past upright, either way, that answer: a clear nod, not a wobble while clues are given. */
export const TILT_ANSWER = 45;
/** Degrees from upright the phone must come back within before the next tilt counts. */
export const TILT_REARM = 25;

export type GuessTilt = "got" | "pass";

/**
 * Reads one tilt: down past TILT_ANSWER is got it, up past it is pass. After
 * an answer it's disarmed until the phone comes back near upright, so one nod
 * is one answer however long it's held. A round starts disarmed: the first
 * word waits for the phone to be on a forehead, not still in a hand.
 */
export const readTilt = (armed: boolean, angle: number | null): { armed: boolean; tilt: GuessTilt | null } => {
  if (angle === null || !Number.isFinite(angle)) return { armed, tilt: null };
  if (!armed) return { armed: Math.abs(angle) < TILT_REARM, tilt: null };
  if (angle >= TILT_ANSWER) return { armed: false, tilt: "got" };
  if (angle <= -TILT_ANSWER) return { armed: false, tilt: "pass" };
  return { armed: true, tilt: null };
};

// The players, and their scores for this sitting. Names are kept on the
// phone; scores start again each time Guess! opens.

export type GuessPlayer = { name: string; score: number };


export const DEFAULT_PLAYERS: readonly GuessPlayer[] = [0, 1, 2].map((i) => ({ name: defaultName(i), score: 0 }));

/** Saved names back as players, or null when what's saved isn't a list of names. */
export const restorePlayers = (saved: string): GuessPlayer[] | null => {
  try {
    const names: unknown = JSON.parse(saved);
    if (!Array.isArray(names) || names.length === 0) return null;
    return names
      .slice(0, PLAYERS_MAX)
      .map((name, i) => ({ name: typeof name === "string" ? cleanName(name, i) : defaultName(i), score: 0 }));
  } catch {
    return null;
  }
};

export const addPlayer = (players: readonly GuessPlayer[]): GuessPlayer[] =>
  players.length >= PLAYERS_MAX ? [...players] : [...players, { name: defaultName(players.length), score: 0 }];

/**
 * One player taken off. Anyone still called by their number takes their new
 * number, so the list never reads Player 1, Player 3. At least one stays.
 */
export const removePlayer = (players: readonly GuessPlayer[], index: number): GuessPlayer[] => {
  if (players.length <= 1) return [...players];
  const numbered = /^Player \d+$/;
  return players
    .filter((_, i) => i !== index)
    .map((player, i) => (numbered.test(player.name) ? { ...player, name: defaultName(i) } : player));
};

export const renamePlayer = (players: readonly GuessPlayer[], index: number, raw: string): GuessPlayer[] =>
  players.map((player, i) => (i === index ? { ...player, name: cleanName(raw, i) } : player));

export const addScore = (players: readonly GuessPlayer[], index: number, points: number): GuessPlayer[] =>
  players.map((player, i) => (i === index ? { ...player, score: player.score + points } : player));

export const nextTurn = (turn: number, count: number): number => (count <= 0 ? 0 : (turn + 1) % count);

/**
 * Who's up next once the player at `removed` is taken off, of `count` left:
 * the same person, whose place moves up if the removed player sat before
 * them; the first player if it was them at the end of the list.
 */
export const turnAfterRemoving = (turn: number, removed: number, count: number): number =>
  removed < turn ? turn - 1 : turn >= count ? 0 : turn;

/** The players by score, highest first; a tie keeps the order they sit in. */
export const standings = (players: readonly GuessPlayer[]): GuessPlayer[] =>
  players.map((player, i) => ({ player, i })).sort((a, b) => b.player.score - a.player.score || a.i - b.i).map(({ player }) => player);

/** "1 word" or "5 words". */
export const wordCount = (n: number) => `${n} ${n === 1 ? "word" : "words"}`;

/**
 * The word's lines and font size, to fill the screen and be read across a
 * room: as big as fits `width` by `height`. A phrase of more than one word too long for one line goes
 * on two, split where the lines come out most even. `charWidth` is the
 * display font's average character width, as a share of its size.
 */
export const wordLayout = (word: string, width: number, height: number, charWidth = 0.6): { lines: string[]; fontSize: number } => {
  const fit = (lines: string[]) => {
    const longest = Math.max(1, ...lines.map((line) => line.length));
    return Math.floor(Math.min(width / (longest * charWidth), height / (lines.length * 1.15)));
  };
  const one = [word];
  const parts = word.split(" ");
  let best = { lines: one, fontSize: fit(one) };
  for (let i = 1; i < parts.length; i++) {
    const two = [parts.slice(0, i).join(" "), parts.slice(i).join(" ")];
    const fontSize = fit(two);
    if (fontSize > best.fontSize) best = { lines: two, fontSize };
  }
  return best;
};

/** A turn kept on the phone, with no answer flashing. */
type KeptGuessStage =
  | { kind: "setup" }
  | { kind: "round"; round: GuessRound; clock: GuessClock; flash: null }
  | { kind: "summary"; round: GuessRound; player: number };

/** A sitting kept on the phone (keptGame.ts): the players and scores, whose turn, the words seen, and the screen. */
type GuessSitting = { players: GuessPlayer[]; turn: number; used: Record<string, readonly string[]>; stage: KeptGuessStage };

const SITTING_SHAPE: GuessSitting = { players: [], turn: 0, used: {}, stage: { kind: "setup" } };
const ROUND_SHAPE = { kind: "round", round: startRound(["word"], [], 1), clock: startClock(0), flash: null } as const;
const SUMMARY_SHAPE = { kind: "summary", round: ROUND_SHAPE.round, player: 0 } as const;

/**
 * The sitting the app last closed in (an update's restart, iOS closing it),
 * when this version can carry it on. A turn's clock is paused where it had
 * got to when it was kept.
 */
export const restoreGuessSitting = (kept: Pick<Kept<unknown>, "state" | "savedAt"> | null, now: number): GuessSitting | null => {
  if (!kept || !fitsShape(kept.state, SITTING_SHAPE, { strict: true })) return null;
  const sitting = kept.state as GuessSitting;
  const { stage } = sitting;
  if (stage.kind === "round") {
    if (!fitsShape(stage, ROUND_SHAPE, { strict: true })) return null;
    return { ...sitting, stage: { ...stage, clock: heldClock(stage.clock, kept.savedAt, now), flash: null } };
  }
  if (stage.kind === "summary") return fitsShape(stage, SUMMARY_SHAPE, { strict: true }) ? sitting : null;
  return stage.kind === "setup" ? sitting : null;
};

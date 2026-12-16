// Spot On: a party game on one phone. The clue-giver alone sees a secret
// spot on a scale between two words (Cold to Hot), hides it, says a clue,
// and passes the phone; the group sets a slider where they think the spot
// is. The closer, the more points. These are its rules, with no screens.

import { cleanName, defaultName, NAME_MAX, PLAYERS_MAX } from "./partyPlayers";
import { fitsShape, type Kept } from "./keptGame";
import { random } from "./random";

export { NAME_MAX, PLAYERS_MAX };

/** The scale runs 0 (the left word) to SCALE_MAX (the right word). */
export const SCALE_MAX = 100;
/** The secret spot is never right at an end: it falls in SPOT_MIN to SPOT_MAX. */
export const SPOT_MIN = 10;
export const SPOT_MAX = 90;

/**
 * The target's bands, narrowest first: a guess within `within` of the spot
 * scores `points`. Each band is 5 marks wide (the 4 is the spot and 2 either
 * side), so all five slices together are 25 of the scale's 101 marks: about
 * a quarter of the dial (Daniel, 15 Dec 2026).
 */
export const BANDS = [
  { within: 2, points: 4 },
  { within: 7, points: 3 },
  { within: 12, points: 2 },
] as const;

/** The most a guess can score: a bullseye. */
export const BULLSEYE = BANDS[0].points;

/** What a right left-or-right call scores the other team. */
export const CALL_POINTS = 1;

/** A guess's points: the narrowest band it lands in, or 0 outside them all. */
export const pointsFor = (spot: number, guess: number): number => {
  const off = Math.abs(spot - guess);
  return BANDS.find((band) => off <= band.within)?.points ?? 0;
};

/** A fresh secret spot, a whole number from SPOT_MIN to SPOT_MAX. */
export const secretSpot = (seed: number): number => SPOT_MIN + Math.floor(random({ seed }) * (SPOT_MAX - SPOT_MIN + 1));

/** A guess held on the scale: a whole number from 0 to SCALE_MAX. */
export const clampGuess = (value: number): number => (Number.isFinite(value) ? Math.round(Math.max(0, Math.min(SCALE_MAX, value))) : SCALE_MAX / 2);

export type SpotOnCall = "left" | "right";

/**
 * Whether the other team's call is right: the spot is on that side of the
 * guess. A bullseye leaves no side to call, so no call is right then.
 */
export const callIsRight = (spot: number, guess: number, call: SpotOnCall): boolean => {
  if (pointsFor(spot, guess) === BULLSEYE) return false;
  return call === (spot < guess ? "left" : "right");
};

/** A scale's two ends, as `[left, right]`. */
export type SpotOnPair = readonly [string, string];

/**
 * The next pair: one not yet up this sitting (`used`, as "left|right" keys),
 * picked at random; once every pair has been up, any but the one on screen.
 */
export const nextPair = (pairs: readonly SpotOnPair[], used: readonly string[], seed: number, not?: SpotOnPair): SpotOnPair => {
  const seen = new Set(used);
  const notKey = not ? pairKey(not) : null;
  const fresh = pairs.filter((pair) => !seen.has(pairKey(pair)) && pairKey(pair) !== notKey);
  const pool = fresh.length > 0 ? fresh : pairs.filter((pair) => pairKey(pair) !== notKey);
  const from = pool.length > 0 ? pool : pairs;
  return from[Math.floor(random({ seed }) * from.length)] ?? pairs[0];
};

export const pairKey = (pair: SpotOnPair): string => `${pair[0]}|${pair[1]}`;

// The players. Names and teams are kept on the phone; scores are for this
// sitting only.

export type SpotOnMode = "everyone" | "teams";
export type SpotOnTeam = 0 | 1;
export const TEAM_NAMES = ["Team 1", "Team 2"] as const;

/** A player: their name, their team (used in Teams mode) and the points their clues have scored. */
export type SpotOnPlayer = { name: string; team: SpotOnTeam; score: number };

export const DEFAULT_SPOT_PLAYERS: readonly SpotOnPlayer[] = [0, 1, 2, 3].map((i) => ({ name: defaultName(i), team: (i % 2) as SpotOnTeam, score: 0 }));

/** Saved names and teams, as `[name, team]` pairs, back as players; null when what's saved isn't that. */
export const restoreSpotPlayers = (saved: string): SpotOnPlayer[] | null => {
  try {
    const rows: unknown = JSON.parse(saved);
    if (!Array.isArray(rows) || rows.length === 0) return null;
    return rows.slice(0, PLAYERS_MAX).map((row, i) => {
      const [name, team] = Array.isArray(row) ? (row as unknown[]) : [];
      return { name: typeof name === "string" ? cleanName(name, i) : defaultName(i), team: team === 1 ? 1 : team === 0 ? 0 : ((i % 2) as SpotOnTeam), score: 0 };
    });
  } catch {
    return null;
  }
};

export const saveSpotPlayers = (players: readonly SpotOnPlayer[]): string => JSON.stringify(players.map((p) => [p.name, p.team]));

const teamSize = (players: readonly SpotOnPlayer[], team: SpotOnTeam) => players.filter((p) => p.team === team).length;

/** A new player, on whichever team is smaller (Team 1 when they're level), so new players split 1, 2, 1, 2. */
export const addSpotPlayer = (players: readonly SpotOnPlayer[]): SpotOnPlayer[] => {
  if (players.length >= PLAYERS_MAX) return [...players];
  const team: SpotOnTeam = teamSize(players, 1) < teamSize(players, 0) ? 1 : 0;
  return [...players, { name: defaultName(players.length), team, score: 0 }];
};

/** One player taken off; anyone still called by their number takes their new number. At least one stays. */
export const removeSpotPlayer = (players: readonly SpotOnPlayer[], index: number): SpotOnPlayer[] => {
  if (players.length <= 1) return [...players];
  // Only a name still the number it was given moves up with its seat: "Player 4" in the fourth seat, not a typed "Player 99".
  return players
    .map((p, i) => ({ p, given: p.name === defaultName(i) }))
    .filter((_, i) => i !== index)
    .map(({ p, given }, i) => (given ? { ...p, name: defaultName(i) } : p));
};

export const renameSpotPlayer = (players: readonly SpotOnPlayer[], index: number, raw: string): SpotOnPlayer[] =>
  players.map((p, i) => (i === index ? { ...p, name: cleanName(raw, i) } : p));

export const switchTeam = (players: readonly SpotOnPlayer[], index: number): SpotOnPlayer[] =>
  players.map((p, i) => (i === index ? { ...p, team: (1 - p.team) as SpotOnTeam } : p));

/** Two even teams dealt at random: the players shuffled, then split 1, 2, 1, 2. */
export const shuffleTeams = (players: readonly SpotOnPlayer[], seed: number): SpotOnPlayer[] => {
  const state = { seed };
  const order = players.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random(state) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const team = new Map(order.map((player, place) => [player, (place % 2) as SpotOnTeam]));
  return players.map((p, i) => ({ ...p, team: team.get(i) ?? 0 }));
};

/** Why the game can't start yet, or null when it can. */
export const startBlock = (players: readonly SpotOnPlayer[], mode: SpotOnMode): string | null => {
  if (mode === "everyone") return players.length < 2 ? "Add someone to guess" : null;
  const short = ([0, 1] as const).find((team) => teamSize(players, team) < 2);
  return short === undefined ? null : `${TEAM_NAMES[short]} needs at least 2 players`;
};

/**
 * Who gives the clues in lap `lap` (0 the first), in order, as indexes into
 * `players`. Everyone: each player once, as they sit. Teams: the teams take
 * turns, Team 1 first, each giving as many clues as the larger team has
 * players, the clue-giver going round each team in turn and carrying on
 * from there next lap: with uneven teams the extra clue moves round the
 * smaller team, not always to its first player.
 */
export const lapOrder = (players: readonly SpotOnPlayer[], mode: SpotOnMode, lap = 0): number[] => {
  const all = players.map((_, i) => i);
  if (mode === "everyone") return all;
  const teams = ([0, 1] as const).map((team) => all.filter((i) => players[i].team === team));
  const turns = Math.max(teams[0].length, teams[1].length);
  const order: number[] = [];
  for (let n = 0; n < turns; n++) {
    for (const team of teams) if (team.length > 0) order.push(team[(lap * turns + n) % team.length]);
  }
  return order;
};

/** Each team's points from its left-or-right calls this sitting: Team 1's, then Team 2's. */
export type CallScores = readonly [number, number];

export const NO_CALLS: CallScores = [0, 0];

/** A team's score: the points its members' clues have scored, and its calls'. */
export type TeamScore = { clues: number; calls: number };

/**
 * The two teams' scores, from who is on each team now: a player's clue
 * points go with them when they change team, so a team's total is always
 * the sum of the rows listed under it, plus its calls.
 */
export const teamScores = (players: readonly SpotOnPlayer[], calls: CallScores): readonly [TeamScore, TeamScore] => {
  const score = (team: SpotOnTeam): TeamScore => ({
    clues: players.filter((p) => p.team === team).reduce((sum, p) => sum + p.score, 0),
    calls: calls[team],
  });
  return [score(0), score(1)];
};

export const teamTotal = (team: TeamScore) => team.clues + team.calls;

/** One turn scored: `points` to the clue-giver, and a right call's point to the other team. */
export const scoreTurn = (
  { players, calls }: { players: readonly SpotOnPlayer[]; calls: CallScores },
  { giver, points, callRight }: { giver: number; points: number; callRight: boolean }
): { players: SpotOnPlayer[]; calls: CallScores } => {
  const other = 1 - (players[giver]?.team ?? 0);
  return {
    players: players.map((p, i) => (i === giver ? { ...p, score: p.score + points } : p)),
    calls: callRight ? [calls[0] + (other === 0 ? CALL_POINTS : 0), calls[1] + (other === 1 ? CALL_POINTS : 0)] : calls,
  };
};

/** A sitting's scores back to nothing: every player's, and the calls'. */
export const resetScores = (players: readonly SpotOnPlayer[]): SpotOnPlayer[] => players.map((p) => ({ ...p, score: 0 }));

/** The players by score, highest first; a tie keeps the order they sit in. */
export const spotStandings = (players: readonly SpotOnPlayer[]): SpotOnPlayer[] =>
  players.map((player, i) => ({ player, i })).sort((a, b) => b.player.score - a.player.score || a.i - b.i).map(({ player }) => player);

/** The winning team, or null for a draw. */
export const winningTeam = (teams: readonly [TeamScore, TeamScore]): SpotOnTeam | null => {
  const [a, b] = [teamTotal(teams[0]), teamTotal(teams[1])];
  return a === b ? null : a > b ? 0 : 1;
};

/** "1 point" or "3 points". */
export const pointCount = (n: number) => `${n} ${n === 1 ? "point" : "points"}`;

/**
 * Where a turn is: the hand-off to the clue-giver, their secret look, the
 * guess, the other team's call, the reveal. "Hide it" goes straight to the
 * guess: the clue-giver says the clue and passes the phone, and the group
 * turns the dial with no button between (Daniel, 15 Dec 2026).
 */
export type SpotOnTurnStep = "pass" | "secret" | "guess" | "call" | "reveal";

export type SpotOnTurn = {
  kind: "turn";
  /** The lap's clue-givers, as indexes into the players, and which of them is up. */
  order: readonly number[];
  at: number;
  pair: SpotOnPair;
  spot: number;
  step: SpotOnTurnStep;
  guess: number;
  /** Whether the dial has been turned this turn: until it is, the guess shows the clue-giver's "say your clue" banner. */
  moved: boolean;
  /** Whether this turn's one "New scale" has been used. */
  skipped: boolean;
  call: SpotOnCall | null;
  /** Once revealed: the points and whether the call was right. */
  result: { points: number; callRight: boolean } | null;
  /** The mode the lap began in: it keeps its rules to the end, whatever the setup shows meanwhile. */
  mode: SpotOnMode;
};

export type SpotOnStage = { kind: "setup" } | SpotOnTurn | { kind: "scores"; mode: SpotOnMode };

/** A sitting kept on the phone (keptGame.ts): the players and scores, the lap, and the screen. */
type SpotOnSitting = {
  players: SpotOnPlayer[];
  calls: CallScores;
  laps: number;
  /** A lap left mid-turn, that Start carries on. */
  paused: { order: readonly number[]; at: number; mode: SpotOnMode } | null;
  used: readonly string[];
  stage: SpotOnStage;
};

const SITTING_SHAPE: SpotOnSitting = { players: [], calls: NO_CALLS, laps: 0, paused: null, used: [], stage: { kind: "setup" } };
const TURN_SHAPE: SpotOnTurn = {
  kind: "turn",
  order: [],
  at: 0,
  pair: ["Cold", "Hot"],
  spot: 50,
  step: "pass",
  guess: 50,
  moved: false,
  skipped: false,
  call: null,
  result: null,
  mode: "everyone",
};

/**
 * The sitting the app last closed in (an update's restart, iOS closing it),
 * when this version can carry it on. A turn kept on its secret opens on
 * passing the phone again: whoever holds it now may not be the clue-giver.
 */
export const restoreSpotOnSitting = (kept: Pick<Kept<unknown>, "state"> | null): SpotOnSitting | null => {
  if (!kept || !fitsShape(kept.state, SITTING_SHAPE, { strict: true })) return null;
  const sitting = kept.state as SpotOnSitting;
  const { stage } = sitting;
  if (stage.kind === "turn") {
    if (!fitsShape(stage, TURN_SHAPE, { strict: true })) return null;
    return stage.step === "secret" ? { ...sitting, stage: { ...stage, step: "pass" } } : sitting;
  }
  return stage.kind === "setup" || stage.kind === "scores" ? sitting : null;
};

import { describe, expect, it } from "vitest";
import {
  restoreSpotOnSitting,
  addSpotPlayer,
  BANDS,
  callIsRight,
  clampGuess,
  DEFAULT_SPOT_PLAYERS,
  lapOrder,
  nextPair,
  NO_CALLS,
  pairKey,
  pointCount,
  pointsFor,
  removeSpotPlayer,
  renameSpotPlayer,
  resetScores,
  restoreSpotPlayers,
  saveSpotPlayers,
  scoreTurn,
  secretSpot,
  shuffleTeams,
  type SpotOnPlayer,
  type SpotOnTeam,
  SPOT_MAX,
  SPOT_MIN,
  spotStandings,
  startBlock,
  switchTeam,
  teamScores,
  teamTotal,
  winningTeam,
} from "./spotOn";
import { SPOT_ON_PAIRS } from "./spotOnPairs";

const players = (...teams: SpotOnTeam[]): SpotOnPlayer[] => teams.map((team, i) => ({ name: `P${i + 1}`, team, score: 0 }));

describe("Spot On scoring", () => {
  it("scores 4 within 2 of the spot, 3 within 7, 2 within 12, and nothing further", () => {
    expect(BANDS.map((b) => [b.within, b.points])).toEqual([
      [2, 4],
      [7, 3],
      [12, 2],
    ]);
    const spot = 50;
    expect(pointsFor(spot, 50)).toBe(4);
    expect(pointsFor(spot, 48)).toBe(4);
    expect(pointsFor(spot, 52)).toBe(4);
    expect(pointsFor(spot, 53)).toBe(3);
    expect(pointsFor(spot, 43)).toBe(3);
    expect(pointsFor(spot, 57)).toBe(3);
    expect(pointsFor(spot, 58)).toBe(2);
    expect(pointsFor(spot, 38)).toBe(2);
    expect(pointsFor(spot, 62)).toBe(2);
    expect(pointsFor(spot, 63)).toBe(0);
    expect(pointsFor(spot, 37)).toBe(0);
    expect(pointsFor(spot, 0)).toBe(0);
  });

  it("gives the bands a quarter of the scale between them: 25 of its 101 marks score", () => {
    const scoring = Array.from({ length: 101 }, (_, guess) => guess).filter((guess) => pointsFor(50, guess) > 0);
    expect(scoring).toHaveLength(25);
    // Five slices of 5 (2, 3, 4, 3, 2): the 4 once, the 3 and the 2 on each side.
    const marks = BANDS.map((band) => scoring.filter((guess) => pointsFor(50, guess) === band.points).length);
    expect(marks).toEqual([5, 10, 10]);
  });

  it("puts the secret spot on a whole number from 10 to 90, the same for the same seed", () => {
    const spots = Array.from({ length: 2000 }, (_, i) => secretSpot(i * 7919));
    for (const spot of spots) {
      expect(Number.isInteger(spot)).toBe(true);
      expect(spot).toBeGreaterThanOrEqual(SPOT_MIN);
      expect(spot).toBeLessThanOrEqual(SPOT_MAX);
    }
    expect(new Set(spots).size).toBe(SPOT_MAX - SPOT_MIN + 1);
    expect(secretSpot(42)).toBe(secretSpot(42));
  });

  it("holds a guess to a whole number on the scale", () => {
    expect(clampGuess(-5)).toBe(0);
    expect(clampGuess(140)).toBe(100);
    expect(clampGuess(33.6)).toBe(34);
    expect(clampGuess(Number.NaN)).toBe(50);
  });

  it("calls left or right against the guess, and no call wins on a bullseye", () => {
    expect(callIsRight(30, 60, "left")).toBe(true);
    expect(callIsRight(30, 60, "right")).toBe(false);
    expect(callIsRight(80, 60, "right")).toBe(true);
    expect(callIsRight(80, 60, "left")).toBe(false);
    // Within 2: a bullseye. Just outside it, the call counts again.
    expect(callIsRight(58, 60, "left")).toBe(false);
    expect(callIsRight(58, 60, "right")).toBe(false);
    expect(callIsRight(57, 60, "left")).toBe(true);
    expect(callIsRight(60, 60, "left")).toBe(false);
  });
});

describe("Spot On turns", () => {
  it("goes round everyone once in Everyone mode", () => {
    expect(lapOrder(players(0, 1, 0), "everyone")).toEqual([0, 1, 2]);
  });

  it("alternates the teams, Team 1 first, going round each team", () => {
    // Team 1: 0, 2. Team 2: 1, 3.
    expect(lapOrder(players(0, 1, 0, 1), "teams")).toEqual([0, 1, 2, 3]);
    // Team 1: 0, 1, 4. Team 2: 2, 3: the smaller team's first player goes again.
    expect(lapOrder(players(0, 0, 1, 1, 0), "teams")).toEqual([0, 2, 1, 3, 4, 2]);
  });

  it("moves the smaller team's extra clue round its players from lap to lap", () => {
    // Team 1: 0, 1, 4. Team 2: 2, 3. Each lap gives each team 3 clues.
    const list = players(0, 0, 1, 1, 0);
    const team2 = (lap: number) => lapOrder(list, "teams", lap).filter((i) => list[i].team === 1);
    expect(team2(0)).toEqual([2, 3, 2]);
    expect(team2(1)).toEqual([3, 2, 3]);
    expect(team2(2)).toEqual([2, 3, 2]);
    // Two laps: each of Team 2 gives 3 clues, not 4 and 2.
    const both = [...team2(0), ...team2(1)];
    expect(both.filter((i) => i === 2)).toHaveLength(3);
    // The larger team goes round once a lap, the same each lap.
    for (const lap of [0, 1, 2]) expect(lapOrder(list, "teams", lap).filter((i) => list[i].team === 0)).toEqual([0, 1, 4]);
    expect(lapOrder(players(0, 1, 0), "everyone", 3)).toEqual([0, 1, 2]);
  });

  it("says why it can't start: one player, or a team short of two", () => {
    expect(startBlock(players(0), "everyone")).toBe("Add someone to guess");
    expect(startBlock(players(0, 0), "everyone")).toBeNull();
    expect(startBlock(players(0, 0, 1), "teams")).toBe("Team 2 needs at least 2 players");
    expect(startBlock(players(1, 1, 0), "teams")).toBe("Team 1 needs at least 2 players");
    expect(startBlock(players(0, 1, 0, 1), "teams")).toBeNull();
  });
});

describe("Spot On scores", () => {
  it("gives the clue-giver the points, and a right call a point to the other team", () => {
    let state = { players: players(0, 1, 0, 1), calls: NO_CALLS };
    state = scoreTurn(state, { giver: 0, points: 3, callRight: true });
    expect(state.players.map((p) => p.score)).toEqual([3, 0, 0, 0]);
    expect(state.calls).toEqual([0, 1]);
    expect(teamScores(state.players, state.calls)).toEqual([
      { clues: 3, calls: 0 },
      { clues: 0, calls: 1 },
    ]);
    state = scoreTurn(state, { giver: 1, points: 4, callRight: false });
    expect(teamScores(state.players, state.calls).map(teamTotal)).toEqual([3, 5]);
    expect(winningTeam(teamScores(state.players, state.calls))).toBe(1);
    state = scoreTurn(state, { giver: 2, points: 2, callRight: false });
    expect(winningTeam(teamScores(state.players, state.calls))).toBeNull();
  });

  it("keeps each team's total the sum of the players on it now, when a player changes team", () => {
    // Lap 1: Team 1 (P1, P3) 7, Team 2 (P2, P4) 3. Then P3 and P4 swap teams.
    let state = { players: players(0, 1, 0, 1), calls: NO_CALLS };
    state = scoreTurn(state, { giver: 0, points: 3, callRight: false });
    state = scoreTurn(state, { giver: 2, points: 4, callRight: false });
    state = scoreTurn(state, { giver: 1, points: 3, callRight: false });
    const swapped = switchTeam(switchTeam(state.players, 2), 3);
    expect(teamScores(swapped, state.calls).map(teamTotal)).toEqual([3, 7]);
    expect(swapped[2]).toMatchObject({ team: 1, score: 4 });
  });

  it("starts a sitting's scores again", () => {
    const state = scoreTurn({ players: players(0, 1), calls: NO_CALLS }, { giver: 0, points: 4, callRight: false });
    expect(resetScores(state.players).map((p) => p.score)).toEqual([0, 0]);
  });

  it("ranks players by score, a tie in seat order", () => {
    const ranked = spotStandings([
      { name: "A", team: 0, score: 2 },
      { name: "B", team: 1, score: 4 },
      { name: "C", team: 0, score: 2 },
    ]);
    expect(ranked.map((p) => p.name)).toEqual(["B", "A", "C"]);
    expect(pointCount(1)).toBe("1 point");
    expect(pointCount(0)).toBe("0 points");
  });
});

describe("Spot On players and teams", () => {
  it("starts with four players split 1, 2, 1, 2", () => {
    expect(DEFAULT_SPOT_PLAYERS.map((p) => [p.name, p.team])).toEqual([
      ["Player 1", 0],
      ["Player 2", 1],
      ["Player 3", 0],
      ["Player 4", 1],
    ]);
  });

  it("adds a new player to the smaller team, Team 1 when level", () => {
    expect(addSpotPlayer(players(0, 1))[2].team).toBe(0);
    expect(addSpotPlayer(players(0, 1, 0))[3].team).toBe(1);
    expect(addSpotPlayer(players(1, 1, 1))[3].team).toBe(0);
    expect(addSpotPlayer(players(0, 0, 0))[3].team).toBe(1);
  });

  it("renumbers players called by number when one leaves, and keeps one", () => {
    const list = removeSpotPlayer(renameSpotPlayer(DEFAULT_SPOT_PLAYERS, 2, "  Sam  "), 0);
    expect(list.map((p) => p.name)).toEqual(["Player 1", "Sam", "Player 3"]);
    expect(removeSpotPlayer(players(0), 0)).toHaveLength(1);
  });

  it("keeps a typed name that only looks like a number when someone leaves", () => {
    const list = removeSpotPlayer(renameSpotPlayer(DEFAULT_SPOT_PLAYERS, 2, "Player 99"), 0);
    expect(list.map((p) => p.name)).toEqual(["Player 1", "Player 99", "Player 3"]);
  });

  it("shuffles into two even teams, the same for the same seed", () => {
    const list = players(0, 0, 0, 0, 0, 0, 0);
    const dealt = shuffleTeams(list, 7);
    const sizes = [0, 1].map((t) => dealt.filter((p) => p.team === t).length);
    expect(sizes).toEqual([4, 3]);
    expect(shuffleTeams(list, 7)).toEqual(dealt);
    expect(dealt.map((p) => p.name)).toEqual(list.map((p) => p.name));
  });

  it("saves names and teams, and restores them; anything else restores nothing", () => {
    const list = switchTeam(renameSpotPlayer(DEFAULT_SPOT_PLAYERS, 0, "Jo"), 0);
    expect(restoreSpotPlayers(saveSpotPlayers(list))).toEqual(list.map((p) => ({ ...p, score: 0 })));
    expect(restoreSpotPlayers("nope")).toBeNull();
    expect(restoreSpotPlayers("[]")).toBeNull();
    expect(restoreSpotPlayers('[[7, 5]]')).toEqual([{ name: "Player 1", team: 0, score: 0 }]);
  });
});

describe("Spot On pairs", () => {
  it("has about 80 pairs, none repeated, each end its own words", () => {
    expect(SPOT_ON_PAIRS.length).toBeGreaterThanOrEqual(75);
    expect(new Set(SPOT_ON_PAIRS.map((p) => pairKey(p).toLowerCase())).size).toBe(SPOT_ON_PAIRS.length);
    for (const [left, right] of SPOT_ON_PAIRS) {
      expect(left.trim()).toBe(left);
      expect(right.trim()).toBe(right);
      expect(left.toLowerCase()).not.toBe(right.toLowerCase());
      // Each end has its own box on the dial (spotOnFit.test.ts checks it fits).
      expect(left.length).toBeLessThanOrEqual(30);
      expect(right.length).toBeLessThanOrEqual(30);
    }
  });

  it("never uses one end in two pairs", () => {
    const ends = SPOT_ON_PAIRS.flat().map((end) => end.toLowerCase());
    expect(ends.filter((end, at) => ends.indexOf(end) !== at)).toEqual([]);
  });

  it("picks a pair not yet up, then any but the one on screen once all have been", () => {
    const pairs = [["a", "b"], ["c", "d"], ["e", "f"]] as const;
    for (let seed = 0; seed < 50; seed++) {
      expect(nextPair(pairs, ["a|b", "c|d"], seed)).toEqual(["e", "f"]);
      expect(nextPair(pairs, [], seed, ["a", "b"])).not.toEqual(["a", "b"]);
      expect(nextPair(pairs, ["a|b", "c|d", "e|f"], seed, ["c", "d"])).not.toEqual(["c", "d"]);
    }
  });
});

describe("a sitting kept on the phone", () => {
  const players = [
    { name: "Sam", team: 0 as const, score: 4 },
    { name: "Ali", team: 1 as const, score: 2 },
  ];
  const turn = {
    kind: "turn" as const,
    order: [0, 1],
    at: 1,
    pair: ["Cold", "Hot"] as const,
    spot: 64,
    step: "guess" as const,
    guess: 40,
    moved: true,
    skipped: false,
    call: null,
    result: null,
    mode: "teams" as const,
  };
  const sitting = { players, calls: [1, 0] as const, laps: 1, paused: null, used: ["Cold|Hot"], stage: turn };

  it("carries on the players, scores, lap and the turn where it was", () => {
    expect(restoreSpotOnSitting({ state: JSON.parse(JSON.stringify(sitting)) })).toEqual(sitting);
    const scores = { ...sitting, stage: { kind: "scores", mode: "teams" } };
    expect(restoreSpotOnSitting({ state: scores })).toEqual(scores);
    const setup = { ...sitting, paused: { order: [0, 1], at: 1, mode: "teams" }, stage: { kind: "setup" } };
    expect(restoreSpotOnSitting({ state: setup })).toEqual(setup);
  });

  it("a turn kept on the clue-giver's secret opens on passing the phone again", () => {
    const back = restoreSpotOnSitting({ state: { ...sitting, stage: { ...turn, step: "secret" } } });
    expect(back?.stage).toEqual({ ...turn, step: "pass" });
  });

  it("anything this version can't carry on starts afresh", () => {
    expect(restoreSpotOnSitting(null)).toBeNull();
    expect(restoreSpotOnSitting({ state: { ...sitting, calls: undefined } })).toBeNull();
    expect(restoreSpotOnSitting({ state: { ...sitting, stage: { ...turn, spot: undefined } } })).toBeNull();
    expect(restoreSpotOnSitting({ state: { ...sitting, stage: { kind: "bonus" } } })).toBeNull();
    // Nothing where a part must be: it would break the game on opening.
    expect(restoreSpotOnSitting({ state: { ...sitting, stage: null } })).toBeNull();
    expect(restoreSpotOnSitting({ state: { ...sitting, players: null } })).toBeNull();
    expect(restoreSpotOnSitting({ state: { ...sitting, calls: null } })).toBeNull();
    expect(restoreSpotOnSitting({ state: { ...sitting, stage: { ...turn, pair: null } } })).toBeNull();
    // A part that can be empty still can.
    expect(restoreSpotOnSitting({ state: { ...sitting, paused: null } })).not.toBeNull();
  });
});


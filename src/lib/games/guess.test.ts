import { describe, expect, it } from "vitest";
import {
  heldClock,
  restoreGuessSitting,
  addPlayer,
  addScore,
  answer,
  cleanName,
  COUNTDOWN_SECONDS,
  currentWord,
  DEFAULT_PLAYERS,
  elapsedMs,
  faceTiltOf,
  NAME_MAX,
  nextTurn,
  pauseClock,
  phaseAt,
  PLAYERS_MAX,
  readTilt,
  removePlayer,
  renamePlayer,
  restorePlayers,
  resumeClock,
  ROUND_SECONDS,
  roundScore,
  standings,
  startClock,
  startRound,
  TILT_ANSWER,
  turnAfterRemoving,
  TILT_REARM,
  wordCount,
  wordLayout,
  wordsUp,
} from "./guess";
import { GUESS_DECKS, guessDeck, isGuessDeckId } from "./guessDecks";

describe("Guess! decks", () => {
  it("has at least six decks of 40 words or more, none repeated within a deck", () => {
    expect(GUESS_DECKS.length).toBeGreaterThanOrEqual(6);
    for (const deck of GUESS_DECKS) {
      expect(deck.words.length, deck.id).toBeGreaterThanOrEqual(40);
      expect(new Set(deck.words.map((w) => w.toLowerCase())).size, deck.id).toBe(deck.words.length);
      for (const word of deck.words) expect(word.trim(), deck.id).toBe(word);
    }
  });

  it("has unique ids, and finds a deck by its id", () => {
    expect(new Set(GUESS_DECKS.map((d) => d.id)).size).toBe(GUESS_DECKS.length);
    expect(guessDeck("animals").title).toBe("Animals");
    expect(isGuessDeckId("food")).toBe(true);
    expect(isGuessDeckId("nope")).toBe(false);
  });
});

describe("a round's words", () => {
  const words = ["a", "b", "c", "d", "e", "f"];

  it("shuffles the whole deck, the same way for the same seed", () => {
    const round = startRound(words, [], 42);
    expect([...round.words].sort()).toEqual(words);
    expect(startRound(words, [], 42).words).toEqual(round.words);
    expect(round.at).toBe(0);
    expect(round.answers).toEqual([]);
  });

  it("puts words already up this session at the back", () => {
    const round = startRound(words, ["a", "c", "e"], 7);
    expect(new Set(round.words.slice(0, 3))).toEqual(new Set(["b", "d", "f"]));
    expect(new Set(round.words.slice(3))).toEqual(new Set(["a", "c", "e"]));
  });

  it("answers the word on screen and moves to the next, counting only the got ones", () => {
    let round = startRound(words, [], 1);
    const first = currentWord(round);
    round = answer(round, true);
    const second = currentWord(round);
    expect(second).not.toBe(first);
    round = answer(round, false);
    round = answer(round, true);
    expect(round.answers).toEqual([
      { word: first, got: true },
      { word: second, got: false },
      { word: round.words[2], got: true },
    ]);
    expect(roundScore(round)).toBe(2);
  });

  it("counts the word left on screen as up, but not one the count or a flash still hides", () => {
    const fresh = startRound(["a", "b", "c"], [], 1);
    const [first, second] = fresh.words;
    const clock = startClock(0);
    expect(wordsUp({ round: fresh, clock, flash: null }, 2_999, 10)).toEqual([]);
    expect(wordsUp({ round: fresh, clock, flash: null }, 3_000, 10)).toEqual([first]);
    const round = answer(fresh, true);
    const flash = { until: 5_000 };
    expect(wordsUp({ round, clock, flash }, 4_900, 10)).toEqual([first]);
    expect(wordsUp({ round, clock, flash }, 5_100, 10)).toEqual([first, second]);
    // Stopped by the leave question mid-flash: the next word never showed, however long the question is up.
    expect(wordsUp({ round, clock: pauseClock(clock, 4_900), flash }, 60_000, 10)).toEqual([first]);
    // Time ran out (at 13 s) mid-flash: the same.
    expect(wordsUp({ round, clock, flash: { until: 13_200 } }, 13_300, 10)).toEqual([first]);
    expect(roundScore(round)).toBe(1);
  });

  it("starts the deck again after its last word", () => {
    let round = startRound(["x", "y"], [], 3);
    round = answer(answer(round, true), true);
    expect(currentWord(round)).toBe(round.words[0]);
  });
});

describe("the round's clock", () => {
  it("counts 3, 2, 1, then the round's seconds from 60 down to 1, then it's over", () => {
    expect(phaseAt(0)).toEqual({ kind: "countdown", count: 3 });
    expect(phaseAt(999)).toEqual({ kind: "countdown", count: 3 });
    expect(phaseAt(1000)).toEqual({ kind: "countdown", count: 2 });
    expect(phaseAt(2999)).toEqual({ kind: "countdown", count: 1 });
    const play = COUNTDOWN_SECONDS * 1000;
    expect(phaseAt(play)).toEqual({ kind: "playing", secondsLeft: ROUND_SECONDS });
    expect(phaseAt(play + 500)).toEqual({ kind: "playing", secondsLeft: 60 });
    expect(phaseAt(play + 59_001)).toEqual({ kind: "playing", secondsLeft: 1 });
    expect(phaseAt(play + 60_000)).toEqual({ kind: "over" });
    expect(phaseAt(play + 10_000, 10)).toEqual({ kind: "over" });
  });

  it("stops while paused and carries on from there", () => {
    let clock = startClock(1000);
    expect(elapsedMs(clock, 4000)).toBe(3000);
    clock = pauseClock(clock, 4000);
    expect(elapsedMs(clock, 9000)).toBe(3000);
    expect(pauseClock(clock, 6000)).toBe(clock);
    clock = resumeClock(clock, 9000);
    expect(elapsedMs(clock, 10_000)).toBe(4000);
    expect(resumeClock(clock, 11_000)).toBe(clock);
  });
});

describe("the tilt", () => {
  // Readings turned toward the ground, as iOS gives them: z is gravity through the screen, +1 face down.
  const deg = (angle: number) => ({ x: Math.cos((angle * Math.PI) / 180), y: 0, z: Math.sin((angle * Math.PI) / 180) });

  it("reads how far the screen faces the floor, whichever way round it's held", () => {
    expect(faceTiltOf({ x: 1, y: 0, z: 0 })).toBeCloseTo(0);
    expect(faceTiltOf({ x: -1, y: 0, z: 0 })).toBeCloseTo(0);
    expect(faceTiltOf({ x: 0, y: -1, z: 0 })).toBeCloseTo(0);
    expect(faceTiltOf({ x: 0, y: 0, z: 1 })).toBeCloseTo(90);
    expect(faceTiltOf({ x: 0, y: 0, z: -1 })).toBeCloseTo(-90);
    expect(faceTiltOf(deg(30))).toBeCloseTo(30);
    expect(faceTiltOf({ x: 0, y: 0.7, z: 0.7 })).toBeCloseTo(45);
  });

  it("has nothing to read in free fall", () => {
    expect(faceTiltOf({ x: 0, y: 0, z: 0 })).toBeNull();
    expect(faceTiltOf({ x: 0.05, y: 0.05, z: 0.05 })).toBeNull();
  });

  it("answers got it tipped down and pass tipped up, past the threshold", () => {
    expect(readTilt(true, TILT_ANSWER)).toEqual({ armed: false, tilt: "got" });
    expect(readTilt(true, 80)).toEqual({ armed: false, tilt: "got" });
    expect(readTilt(true, -TILT_ANSWER)).toEqual({ armed: false, tilt: "pass" });
    expect(readTilt(true, -70)).toEqual({ armed: false, tilt: "pass" });
    expect(readTilt(true, TILT_ANSWER - 1)).toEqual({ armed: true, tilt: null });
    expect(readTilt(true, 0)).toEqual({ armed: true, tilt: null });
  });

  it("answers once per nod: it waits for the phone to come back upright", () => {
    let state = { armed: true, tilt: null as string | null };
    const tilts: string[] = [];
    for (const angle of [10, 50, 60, 70, 40, 30, 50, 20, 55, -10, -60, -80, 0]) {
      state = readTilt(state.armed, angle);
      if (state.tilt) tilts.push(state.tilt);
    }
    expect(tilts).toEqual(["got", "got", "pass"]);
  });

  it("starts disarmed: nothing counts until the phone is upright on a forehead", () => {
    expect(readTilt(false, 80)).toEqual({ armed: false, tilt: null });
    expect(readTilt(false, TILT_REARM)).toEqual({ armed: false, tilt: null });
    expect(readTilt(false, TILT_REARM - 1)).toEqual({ armed: true, tilt: null });
  });

  it("keeps its state through a reading it can't use", () => {
    expect(readTilt(true, null)).toEqual({ armed: true, tilt: null });
    expect(readTilt(false, Number.NaN)).toEqual({ armed: false, tilt: null });
  });
});

describe("the players", () => {
  it("starts with three numbered players", () => {
    expect(DEFAULT_PLAYERS.map((p) => p.name)).toEqual(["Player 1", "Player 2", "Player 3"]);
  });

  it("tidies typed names, and falls back to the player's number", () => {
    expect(cleanName("  Sam   Lee ", 0)).toBe("Sam Lee");
    expect(cleanName("   ", 2)).toBe("Player 3");
    expect(cleanName("x".repeat(40), 0)).toHaveLength(NAME_MAX);
  });

  it("adds players up to the most, and takes one off renumbering the numbered ones", () => {
    let players = addPlayer(DEFAULT_PLAYERS);
    expect(players.map((p) => p.name)).toEqual(["Player 1", "Player 2", "Player 3", "Player 4"]);
    players = renamePlayer(players, 2, "Jo");
    players = removePlayer(players, 1);
    expect(players.map((p) => p.name)).toEqual(["Player 1", "Jo", "Player 3"]);
    expect(removePlayer([{ name: "Solo", score: 0 }], 0)).toEqual([{ name: "Solo", score: 0 }]);
    let many = [...DEFAULT_PLAYERS];
    for (let i = 0; i < 20; i++) many = addPlayer(many);
    expect(many).toHaveLength(PLAYERS_MAX);
  });

  it("adds a round's score to the player whose turn it was, and passes the turn round", () => {
    const players = addScore(DEFAULT_PLAYERS, 1, 4);
    expect(players.map((p) => p.score)).toEqual([0, 4, 0]);
    expect(nextTurn(0, 3)).toBe(1);
    expect(nextTurn(2, 3)).toBe(0);
    expect(nextTurn(0, 0)).toBe(0);
  });

  it("keeps the same person up next when a player is taken off", () => {
    // Up next is the third of four (index 2).
    expect(turnAfterRemoving(2, 0, 3)).toBe(1);
    expect(turnAfterRemoving(2, 3, 3)).toBe(2);
    // The one up next taken off: the one after them is up, or the first if they were last.
    expect(turnAfterRemoving(2, 2, 3)).toBe(2);
    expect(turnAfterRemoving(3, 3, 3)).toBe(0);
  });

  it("ranks by score, a tie keeping the seating order", () => {
    const players = [
      { name: "A", score: 2 },
      { name: "B", score: 5 },
      { name: "C", score: 2 },
    ];
    expect(standings(players).map((p) => p.name)).toEqual(["B", "A", "C"]);
  });

  it("restores saved names with fresh scores, and nothing from anything else", () => {
    expect(restorePlayers(JSON.stringify(["Ann", " ", 3]))).toEqual([
      { name: "Ann", score: 0 },
      { name: "Player 2", score: 0 },
      { name: "Player 3", score: 0 },
    ]);
    expect(restorePlayers("[]")).toBeNull();
    expect(restorePlayers("{}")).toBeNull();
    expect(restorePlayers("not json")).toBeNull();
    expect(restorePlayers(JSON.stringify(Array.from({ length: 30 }, (_, i) => `P${i}`)))).toHaveLength(PLAYERS_MAX);
  });

  it("says how many words", () => {
    expect(wordCount(1)).toBe("1 word");
    expect(wordCount(0)).toBe("0 words");
    expect(wordCount(7)).toBe("7 words");
  });
});

describe("the word's size", () => {
  it("fills a phone held sideways, a short word as tall as the room allows", () => {
    expect(wordLayout("Emu", 800, 260)).toEqual({ lines: ["Emu"], fontSize: 226 });
  });

  it("shrinks a long word to fit across", () => {
    const { lines, fontSize } = wordLayout("Kookaburra", 800, 390);
    expect(lines).toEqual(["Kookaburra"]);
    expect(fontSize * 0.6 * 10).toBeLessThanOrEqual(800);
    expect(fontSize).toBeGreaterThan(100);
  });

  it("puts a long phrase on two even lines, when that makes it bigger", () => {
    const { lines, fontSize } = wordLayout("Conducting an orchestra", 800, 390);
    expect(lines).toHaveLength(2);
    expect(lines.join(" ")).toBe("Conducting an orchestra");
    expect(fontSize).toBeGreaterThan(wordLayout("Conductinganorchestra", 800, 390).fontSize);
    expect(fontSize * 0.6 * Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(800);
    expect(fontSize * 2 * 1.15).toBeLessThanOrEqual(390);
  });

  it("keeps a short phrase on one line", () => {
    expect(wordLayout("Hot dog", 800, 390).lines).toEqual(["Hot dog"]);
  });
});

describe("a sitting kept on the phone", () => {
  const round = answer(startRound(["a", "b", "c"], [], 3), true);
  const players = [
    { name: "Sam", score: 2 },
    { name: "Ali", score: 0 },
  ];

  it("a turn's clock comes back paused where it got to, not run on while the app was closed", () => {
    // 20 s of play, kept at 30 s, opened again an hour later.
    const clock = heldClock(startClock(10_000), 30_000, 3_630_000);
    expect(clock.pausedAt).toBe(3_630_000);
    expect(elapsedMs(clock, 3_700_000)).toBe(20_000);
    // A clock already paused stays where it was paused.
    expect(elapsedMs(heldClock(pauseClock(startClock(0), 5000), 40_000, 90_000), 95_000)).toBe(5000);
  });

  it("carries on the players, scores, whose turn and the turn itself", () => {
    const state = { players, turn: 1, used: { animals: ["a"] }, stage: { kind: "round", round, clock: startClock(1000), flash: { tilt: "got", until: 2000 } } };
    const back = restoreGuessSitting({ state: JSON.parse(JSON.stringify(state)), savedAt: 6000 }, 100_000);
    expect(back?.players).toEqual(players);
    expect(back?.turn).toBe(1);
    expect(back?.used).toEqual({ animals: ["a"] });
    expect(back?.stage).toEqual({ kind: "round", round, clock: { startedAt: 95_000, pausedAt: 100_000, pausedMs: 0 }, flash: null });
    const summary = { players, turn: 0, used: {}, stage: { kind: "summary", round, player: 0 } };
    expect(restoreGuessSitting({ state: summary, savedAt: 0 }, 1)?.stage).toEqual(summary.stage);
    const setup = { players, turn: 0, used: {}, stage: { kind: "setup" } };
    expect(restoreGuessSitting({ state: setup, savedAt: 0 }, 1)).toEqual(setup);
  });

  it("anything this version can't carry on starts afresh", () => {
    expect(restoreGuessSitting(null, 1)).toBeNull();
    expect(restoreGuessSitting({ state: { players, turn: 0, used: {} }, savedAt: 0 }, 1)).toBeNull();
    expect(restoreGuessSitting({ state: { players, turn: 0, used: {}, stage: { kind: "round", round } }, savedAt: 0 }, 1)).toBeNull();
    expect(restoreGuessSitting({ state: { players, turn: 0, used: {}, stage: { kind: "summary", round } }, savedAt: 0 }, 1)).toBeNull();
    expect(restoreGuessSitting({ state: { players, turn: 0, used: {}, stage: { kind: "bonus" } }, savedAt: 0 }, 1)).toBeNull();
    // Nothing where a part must be: it would break the game on opening.
    expect(restoreGuessSitting({ state: { players, turn: 0, used: {}, stage: null }, savedAt: 0 }, 1)).toBeNull();
    expect(restoreGuessSitting({ state: { players: null, turn: 0, used: {}, stage: { kind: "setup" } }, savedAt: 0 }, 1)).toBeNull();
    expect(restoreGuessSitting({ state: { players, turn: 0, used: null, stage: { kind: "setup" } }, savedAt: 0 }, 1)).toBeNull();
    expect(restoreGuessSitting({ state: { players, turn: 0, used: {}, stage: { kind: "round", round: null, clock: startClock(0), flash: null } }, savedAt: 0 }, 1)).toBeNull();
    expect(restoreGuessSitting({ state: { players, turn: 0, used: {}, stage: { kind: "round", round, clock: null, flash: null } }, savedAt: 0 }, 1)).toBeNull();
  });
});


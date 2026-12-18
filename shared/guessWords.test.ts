import { describe, expect, it } from "vitest";
import {
  addWords,
  DECK_NAME_MAX,
  DECK_WORDS_MAX,
  deckNameProblem,
  deckWordsProblem,
  PLAY_MIN,
  PUBLISH_MIN,
  splitWords,
  tidy,
  WORD_MAX,
  wordKey,
  wordsToPlay,
} from "./guessWords";

const many = (n: number) => Array.from({ length: n }, (_, i) => `Word ${i}`);

describe("Guess! deck words", () => {
  it("tidies spaces and compares words whatever their case", () => {
    expect(tidy("  Polar   bear ")).toBe("Polar bear");
    expect(wordKey(" POLAR  Bear")).toBe("polar bear");
  });

  it("splits a pasted list on commas, semicolons and new lines", () => {
    expect(splitWords("Cat, dog;\nPenguin\r\n\n , Giraffe ")).toEqual(["Cat", "dog", "Penguin", "Giraffe"]);
    expect(splitWords("  ")).toEqual([]);
  });

  it("adds words to the end, leaving out repeats, long words and what doesn't fit", () => {
    const long = "x".repeat(WORD_MAX + 1);
    expect(addWords(["Cat"], ["cat", " Dog ", "Dog", long, "", "Owl"])).toEqual({
      words: ["Cat", "Dog", "Owl"],
      repeats: ["cat", "Dog"],
      tooLong: [long],
      overflow: [],
    });
    const full = addWords(many(DECK_WORDS_MAX - 1), ["Last", "Spare"]);
    expect(full.words).toHaveLength(DECK_WORDS_MAX);
    expect(full.overflow).toEqual(["Spare"]);
  });

  it("checks a deck's name", () => {
    expect(deckNameProblem("Kids' words")).toBeNull();
    expect(deckNameProblem("   ")).toBe("Give the deck a name.");
    expect(deckNameProblem("x".repeat(DECK_NAME_MAX + 1))).toContain(`${DECK_NAME_MAX}`);
  });

  it("checks a deck's words", () => {
    expect(deckWordsProblem(many(PUBLISH_MIN), PUBLISH_MIN)).toBeNull();
    expect(deckWordsProblem(many(PUBLISH_MIN - 1), PUBLISH_MIN)).toBe(`A deck needs at least ${PUBLISH_MIN} words.`);
    expect(deckWordsProblem(many(DECK_WORDS_MAX + 1), 0)).toBe(`A deck holds up to ${DECK_WORDS_MAX} words.`);
    expect(deckWordsProblem(["Cat", " "], 0)).toBe("A word is blank.");
    expect(deckWordsProblem(["Cat", "CAT"], 0)).toBe('"CAT" is in the deck twice.');
    expect(deckWordsProblem(["y".repeat(WORD_MAX + 5)], 0)).toContain("too long");
  });

  it("says how many more words a deck needs to play", () => {
    expect(wordsToPlay(0)).toBe(PLAY_MIN);
    expect(wordsToPlay(PLAY_MIN - 2)).toBe(2);
    expect(wordsToPlay(PLAY_MIN + 3)).toBe(0);
  });
});

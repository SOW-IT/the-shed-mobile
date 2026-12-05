import { describe, expect, test } from "vitest";
import { addGuess, answeredAhead, ruledOut, type Guess } from "./guesses";

const g = (at: number, monster: number, skill: Guess["skill"] = null): Guess => ({ at, monster, skill });

describe("knockback the phone shows before the room's word", () => {
  test("a new guess on the same snail for the same attack replaces the old one; other snails and attacks stay", () => {
    const guesses = [g(100, 1), g(100, 2), g(120, 1, "heavy")];
    expect(addGuess(guesses, g(700, 1))).toEqual([g(100, 2), g(120, 1, "heavy"), g(700, 1)]);
  });

  test("the room's word on a swing rules out that swing's and older basic guesses it didn't confirm, not later ones or skills", () => {
    const guesses = [g(100, 1), g(700, 3), g(1300, 4), g(650, 2, "heavy")];
    expect(ruledOut(guesses, 700)).toEqual([g(100, 1), g(700, 3)]);
    expect(ruledOut(guesses, 50)).toEqual([]);
  });

  test("a word that came before this phone's impact frame rules out every open basic guess", () => {
    expect(ruledOut([g(100, 1), g(700, 3), g(650, 2, "pierce")], undefined)).toEqual([g(100, 1), g(700, 3)]);
  });

  test("a word heard less than one swing before the impact frame was that swing's", () => {
    expect(answeredAhead(null, 1000, 600)).toBe(false);
    expect(answeredAhead(950, 1000, 600)).toBe(true);
    expect(answeredAhead(401, 1000, 600)).toBe(true);
    expect(answeredAhead(400, 1000, 600)).toBe(false);
  });
});

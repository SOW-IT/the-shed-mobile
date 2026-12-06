import { describe, expect, test } from "vitest";
import { addGuess, answeredAhead, holdsGround, notStruck, ownsStrike, pendingAfter, ruledOut, splitDue, type Guess, type Pending } from "./guesses";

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

  const p = (due: number, swing: number | null, monster: number, skill: Pending["skill"] = null): Pending => ({ due, swing, monster, skill, heading: 0, knock: 0.3, wait: 70 });

  test("an arrow or a lunge lands its guess once its time has come", () => {
    const pending = [p(1160, 1000, 1), p(1300, null, 2, "pierce")];
    expect(splitDue(pending, 1160)).toEqual({ due: [p(1160, 1000, 1)], rest: [p(1300, null, 2, "pierce")] });
    expect(splitDue(pending, 1100)).toEqual({ due: [], rest: pending });
  });

  test("the room's word on a swing drops that swing's and older arrows still in flight, not later ones or Pierce", () => {
    const pending = [p(1160, 1000, 1), p(2160, 2000, 1), p(1300, null, 2, "pierce")];
    expect(pendingAfter(pending, 1000)).toEqual([p(2160, 2000, 1), p(1300, null, 2, "pierce")]);
    expect(pendingAfter(pending, undefined)).toEqual([p(1300, null, 2, "pierce")]);
  });

  test("a skill's result rules out that skill's guesses on snails it didn't strike, and nothing of other attacks", () => {
    const guesses = [g(100, 1, "heavy"), g(100, 2, "heavy"), g(90, 3), g(80, 3, "pierce")];
    expect(notStruck(guesses, "heavy", new Set([2]))).toEqual([g(100, 1, "heavy")]);
    expect(notStruck([p(1300, null, 4, "pierce"), p(1160, 1000, 4)], "pierce", new Set())).toEqual([p(1300, null, 4, "pierce")]);
    expect(notStruck([p(1300, null, 4, "pierce")], "pierce", new Set([4]))).toEqual([]);
  });

  test("a snail's strike belongs to the guess that set it last, not an older guess on the same snail", () => {
    const swing = g(100, 1);
    const heavy = g(150, 1, "heavy");
    const owners = new Map([[1, heavy]]);
    expect(ownsStrike(owners, heavy)).toBe(true);
    expect(ownsStrike(owners, swing)).toBe(false);
    expect(ownsStrike(new Map(), swing)).toBe(false);
  });

  test("a monster mid-move or a boss mid-stomp gets no guessed push; one walking or after its stomp does", () => {
    expect(holdsGround({ move: { kind: "lunge", at: 100, from: { x: 0, z: 0 }, to: { x: 1, z: 0 } } })).toBe(true);
    expect(holdsGround({ stompAt: 900 })).toBe(true);
    expect(holdsGround({})).toBe(false);
    expect(holdsGround({ move: null, stompAt: null })).toBe(false);
  });
});

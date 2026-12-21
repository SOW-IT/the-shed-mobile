import { expect, test } from "vitest";
import type { SeenFighter } from "@shared/plainsRoom";
import { circlingOf, peckersOf } from "./hawks";

const fighter = (id: string, hawk?: SeenFighter["hawk"], dead = false): Pick<SeenFighter, "hawk" | "dead"> & { id: string } => ({ id, dead, ...(hawk ? { hawk } : {}) });

test("a hawk circles its Archer until it has a monster, its time is up or they fall", () => {
  const hawk = { skill: "raptor", until: 5000, on: null } as const;
  expect(circlingOf(fighter("me", hawk), 4999)).toEqual(hawk);
  expect(circlingOf(fighter("me", hawk), 5000)).toBeNull();
  expect(circlingOf(fighter("me", hawk, true), 1000)).toBeNull();
  expect(circlingOf(fighter("me", { ...hawk, on: 7 }), 1000)).toBeNull();
  expect(circlingOf(null, 1000)).toBeNull();
});

test("the first two hawks pecking a monster, mine first; one gone or on another monster isn't counted (Fable on #1026)", () => {
  const mine = { skill: "raptor", until: 5000, on: 7 } as const;
  const theirs = { skill: "eagleeye", until: 6000, on: 7 } as const;
  const view = { me: fighter("me", mine), others: [fighter("a", { skill: "scouthawk", until: 6000, on: 8 }), fighter("b", theirs), fighter("c", { skill: "skyhunter", until: 6000, on: 7 })] };
  expect(peckersOf(view, 7, 1000)).toEqual([mine, theirs]);
  expect(peckersOf(view, 8, 1000)).toEqual([{ skill: "scouthawk", until: 6000, on: 8 }, null]);
  expect(peckersOf(view, 7, 5500)).toEqual([theirs, { skill: "skyhunter", until: 6000, on: 7 }]);
  expect(peckersOf({ me: fighter("me", mine, true), others: [] }, 7, 1000)).toEqual([null, null]);
  expect(peckersOf({ me: fighter("me"), others: [] }, 7, 1000)).toEqual([null, null]);
});

// A run carries on through the late days. A file of its own so CI's test shards can run it alongside the rest.
import { describe, expect, test } from "vitest";
import { hold, newGlider, stepGlider } from "./glider";
import { FRAME, careful } from "./gliderTestPilots";

/** How many days in a row, of `days`, a careful pilot clears from the start of `world`, carrying its speed across days. */
const daysCleared = (world: number, seed: number, days: number) => {
  const pilot = careful();
  let state = newGlider(seed, 2, world);
  while (!state.over && state.world < world + days) state = stepGlider(hold(state, pilot(state)), FRAME);
  return state.world - world;
};

describe("no top: a run goes on through the late days", () => {
  // A real run clears the days one after another, so one from day 100 goes on.
  test("a careful run from day 100 clears days 100 to 102 on seeds 1 to 10", () => {
    for (let seed = 1; seed <= 10; seed++) expect(daysCleared(100, seed, 3), `seed ${seed}`).toBe(3);
  }, 240_000);
});

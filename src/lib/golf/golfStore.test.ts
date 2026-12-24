import { expect, test, vi } from "vitest";
import { EIGHTEEN, GOLF_RULES, NINE } from "../../../shared/golf/course";

const stored = new Map<string, string>();
vi.mock("../deviceStorage", () => ({
  readStored: (key: string) => Promise.resolve(stored.get(key) ?? null),
  tryWriteStored: (key: string, value: string) => {
    stored.set(key, value);
    return Promise.resolve(true);
  },
}));

const { claimRound, forgetGolfRounds, keepShots, settleRound, startAgain } = await import("./golfStore");

const ANNA = "anna@sow.org.au";
const SHOTS = [[[0, -1000, 40, 0]]] as const;
const kept = (key: string) => JSON.parse(stored.get(key) ?? "[]") as { course: string; owner: string | null; settled: boolean }[];

test("Eighteen Holes is saved apart, where an app that only knows nine can't drop it", async () => {
  await keepShots(NINE, ANNA, SHOTS);
  await keepShots(EIGHTEEN, null, SHOTS);
  expect(kept("golf.rounds").map(({ course }) => course)).toEqual([NINE]);
  expect(kept("golf.rounds.eighteen").map(({ course }) => course)).toEqual([EIGHTEEN]);

  const sent = { course: EIGHTEEN, rules: GOLF_RULES, owner: null, shots: SHOTS, settled: false };
  expect(await claimRound(sent, ANNA)).toBe(true);
  await settleRound(sent, ANNA, false);
  expect(kept("golf.rounds.eighteen")).toMatchObject([{ owner: ANNA, settled: true }]);
  expect(kept("golf.rounds")).toMatchObject([{ owner: ANNA, settled: false }]);

  await startAgain(NINE, ANNA);
  expect(kept("golf.rounds")).toEqual([]);

  await keepShots(NINE, ANNA, SHOTS);
  expect(await forgetGolfRounds(ANNA)).toBe(true);
  expect([...kept("golf.rounds"), ...kept("golf.rounds.eighteen")]).toEqual([]);
});

import { describe, expect, test } from "vitest";
import { courseFor, MAX_HITS, NINE } from "../../../shared/golf/course";
import { playShot, TICK, type Shot } from "../../../shared/golf/physics";
import { addDays } from "../../../shared/twigAbsence";
import { solveHole } from "./testSolver";
import { aimFrom, hit, holeWords, liveAt, passTime, turnedAim } from "./golfLive";
import { bestOn, claimed, dropRound, hitsIn, onlyOwner, parseRounds, progressOf, roundOn, roundToSend, saveShots, settled, withoutOwner, withShot, type SavedRound } from "./golfSave";

const DAY = "2026-12-23";
const ANNA = "anna@sow.org.au";
const BEN = "ben@sow.org.au";
const FEEBLE: Shot = [0, -1000, 1, 0];
const pickedUp = Array.from({ length: MAX_HITS }, () => FEEBLE);
const full = Array.from({ length: 9 }, () => pickedUp);
const course = courseFor(NINE);

describe("the ball on screen", () => {
  test("ends exactly where the server's replay does, whatever the frame rate", () => {
    for (const hole of [...course.holes, ...courseFor(DAY).holes]) {
      for (const frame of [1 / 60, 1 / 41, 0.09]) {
        let live = passTime(hole, liveAt(hole, null), 0.7);
        const from = live.ball;
        const shot: Shot = [130, -990, 72, live.tick];
        live = hit(live, shot);
        for (let n = 0; n < 5000 && live.outcome === "rolling"; n++) live = passTime(hole, live, frame);
        const replay = playShot(hole, from, shot);
        expect([live.ball, live.outcome]).toEqual([replay.ball, replay.outcome]);
      }
    }
  });

  test("carries on from a saved shot", () => {
    const { play } = progressOf(course, [[FEEBLE]]);
    expect(liveAt(course.holes[0], play)).toMatchObject({ ball: play?.ball, tick: play?.clock, outcome: null });
    expect(passTime(course.holes[0], liveAt(course.holes[0], null), TICK * 3.5).tick).toBe(3);
  });
});

describe("aiming", () => {
  test("goes the opposite way to the pull, harder the further it goes", () => {
    expect(aimFrom({ x: 0, z: 0 }, { x: -0.001, z: 2 }, 0.5)).toEqual({ dx: 0, dz: -1000, power: 50 });
    expect(aimFrom({ x: 0, z: 0 }, { x: 3, z: 0 }, 4)).toMatchObject({ dx: -1000, power: 100 });
    expect(aimFrom({ x: 1, z: 1 }, { x: 1, z: 1 }, 1)).toBeNull();
  });

  test("turns a little for each arrow key", () => {
    const start = { dx: 0, dz: -1000, power: 99 };
    expect(turnedAim(start, 90, 4)).toMatchObject({ dx: 1000, power: 100 });
    expect(turnedAim(start, 0, -200).power).toBe(1);
  });

  test("a finished hole says how it went", () => {
    expect([holeWords(1, true), holeWords(3, true), holeWords(8, false), holeWords(12, false)]).toEqual(["Hole in one!", "3 hits", "Max 8 hits", "Max 12 hits"]);
  });
});

describe("the saved round", () => {
  const one = saveShots([], DAY, ANNA, [[FEEBLE]]);

  test("comes back after a restart, and rubbish doesn't", () => {
    expect(parseRounds(JSON.stringify(one))).toEqual(one);
    expect(parseRounds("{")).toEqual([]);
    expect(parseRounds("{}")).toEqual([]);
    expect(parseRounds(JSON.stringify([null, { ...one[0], rules: 99 }, { ...one[0], shots: [[[0, 0, 0, 0]]] }, { ...one[0], course: "soon" }, { ...one[0], shots: [pickedUp, [FEEBLE]] }]))).toEqual([]);
  });

  test("knows which hole is next", () => {
    expect(progressOf(course, [])).toEqual({ hole: 0, play: null, finished: false });
    expect(progressOf(course, [[FEEBLE]])).toMatchObject({ hole: 0, finished: false });
    expect(progressOf(course, [pickedUp])).toEqual({ hole: 1, play: null, finished: false });
    expect(progressOf(course, full)).toMatchObject({ hole: 8, finished: true });
  });

  test("a shot goes on the hole being played", () => {
    expect(withShot([], 0, FEEBLE)).toEqual([[FEEBLE]]);
    expect(withShot([pickedUp, [FEEBLE]], 1, FEEBLE)).toEqual([pickedUp, [FEEBLE, FEEBLE]]);
  });

  test("belongs to whoever played it, and one played signed out goes to the first to sign in", () => {
    const guest = saveShots([], DAY, null, [pickedUp]);
    expect(roundOn(one, DAY, BEN)).toBeNull();
    expect(roundOn(guest, DAY, BEN)).toBe(guest[0]);
    const bens = claimed(guest, guest[0], BEN);
    expect(roundOn(bens, DAY, ANNA)).toBeNull();
    expect(claimed(bens, guest[0], ANNA)).toEqual(bens);
  });

  test("is sent once it's finished, while its day still counts", () => {
    const rounds = saveShots([], DAY, ANNA, [pickedUp]);
    expect(roundToSend(one, ANNA, DAY)).toBeNull();
    expect(roundToSend(rounds, BEN, DAY)).toBeNull();
    expect(roundToSend(rounds, ANNA, addDays(DAY, 1))).toBe(rounds[0]);
    expect(roundToSend(rounds, ANNA, addDays(DAY, 2))).toBeNull();
    const sent = settled(rounds, rounds[0], ANNA);
    expect(roundToSend(sent, ANNA, DAY)).toBeNull();
    expect(saveShots(sent, DAY, ANNA, [[FEEBLE]])).toBe(sent);
    expect(roundOn(sent, DAY, ANNA)).toMatchObject({ refused: false });
  });

  test("one the leaderboard turned down isn't sent again, and is remembered", () => {
    const rounds = saveShots([], DAY, ANNA, [pickedUp]);
    const turnedDown = parseRounds(JSON.stringify(settled(rounds, rounds[0], ANNA, true)));
    expect(roundToSend(turnedDown, ANNA, DAY)).toBeNull();
    expect(roundOn(turnedDown, DAY, ANNA)).toMatchObject({ settled: true, refused: true });
  });

  test("only the last few days are kept", () => {
    let rounds: readonly SavedRound[] = [];
    for (let i = 0; i < 9; i++) rounds = saveShots(rounds, addDays(DAY, i), ANNA, [[FEEBLE]]);
    expect(rounds.length).toBe(6);
    expect(rounds.at(-1)?.course).toBe(addDays(DAY, 8));
  });

  test("one finished signed out is still sent when you've played your own", () => {
    const own = settled(saveShots([], DAY, ANNA, [pickedUp]), { course: DAY, rules: 1, owner: ANNA, shots: [pickedUp], settled: false }, ANNA);
    const guest = saveShots([], DAY, null, [[...pickedUp.slice(1), [10, -1000, 1, 0]]]);
    const both = [...own, ...guest];
    const sent = roundToSend(both, ANNA, DAY);
    expect(sent).toBe(guest[0]);
    expect(roundToSend(settled(claimed(both, guest[0], ANNA), guest[0], ANNA), ANNA, DAY)).toBeNull();
  });
});

describe("whose rounds are on this phone", () => {
  const BEN = "ben@example.com";
  const anna = saveShots([], DAY, ANNA, [[FEEBLE]]);
  const both = saveShots(anna, DAY, BEN, [[FEEBLE]]);

  test("offline with no account yet, one person's rounds are theirs and two people's are nobody's", () => {
    expect(onlyOwner(anna)).toBe(ANNA);
    expect(onlyOwner(both)).toBeNull();
    expect(onlyOwner(saveShots([], DAY, null, [[FEEBLE]]))).toBeNull();
  });

  test("deleting an account forgets its rounds and nobody else's", () => {
    expect(withoutOwner(both, ANNA).map(({ owner }) => owner)).toEqual([BEN]);
    const none: typeof both = [];
    expect(withoutOwner(none, ANNA)).toBe(none);
  });
});

describe("saved nine-hole rounds", () => {
  const near = solveHole(course.holes[0], MAX_HITS) ?? [];
  const better = [near, ...full.slice(1)];

  test("keep one round going and your best finished one", () => {
    const first = saveShots([], NINE, ANNA, better);
    expect(roundOn(first, NINE, ANNA)).toBeNull();
    expect(roundToSend(first, ANNA, addDays(DAY, 400))).toBe(first[0]);
    const going = saveShots(first, NINE, ANNA, [[FEEBLE]]);
    expect(going).toHaveLength(2);
    expect(roundOn(going, NINE, ANNA)?.shots).toEqual([[FEEBLE]]);
    expect(saveShots(going, NINE, ANNA, full)).toEqual(first);
    expect(dropRound(going, NINE, ANNA)).toEqual(first);
    expect(dropRound(first, NINE, ANNA)).toBe(first);
  });

  test("a better one takes over, and daily rounds never push it out", () => {
    let rounds = saveShots(saveShots([], NINE, ANNA, full), NINE, ANNA, better);
    expect(rounds).toHaveLength(1);
    for (let i = 0; i < 9; i++) rounds = saveShots(rounds, addDays(DAY, i), ANNA, [[FEEBLE]]);
    const best = bestOn(rounds, NINE, ANNA);
    expect(best && hitsIn(best)).toBe(near.length + 8 * MAX_HITS);
    expect(bestOn(rounds, NINE, BEN)).toBeNull();
  });
});

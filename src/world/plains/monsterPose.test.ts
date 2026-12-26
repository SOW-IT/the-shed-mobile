import { describe, expect, test } from "vitest";
import { MONSTERS } from "../../../shared/plains";
import { burrowPose, chargePose, divePose, diveStyleOf, flutterPose, leapPose, lungePose, movePoseOf, stompPose, stoopPose, THROW_FOLLOW_MS, THROW_SNAP_AT, throwPose } from "./monsterPose";

const MONKEY_FLIGHT_MS = MONSTERS.monkey.move?.flightMs ?? 550;

describe("throwPose", () => {
  test("starts at rest and leans back with a clear dip during wind-up", () => {
    expect(throwPose(0, 0, MONKEY_FLIGHT_MS)).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
    const mid = throwPose(0.5, 0, MONKEY_FLIGHT_MS);
    const cocked = throwPose(THROW_SNAP_AT, 0, MONKEY_FLIGHT_MS);
    expect(mid.lean).toBeLessThan(-18);
    expect(cocked.lean).toBe(-36);
    expect(cocked.sx).toBeCloseTo(1.2, 5);
    expect(cocked.sy).toBeCloseTo(0.78, 5);
    expect(cocked.shiftX).toBeCloseTo(-0.16, 5);
  });

  test("snaps forward past upright with stretch right at release", () => {
    const release = throwPose(1, 0, MONKEY_FLIGHT_MS);
    expect(release.lean).toBe(34);
    expect(release.sx).toBeCloseTo(0.86, 5);
    expect(release.sy).toBeCloseTo(1.12, 5);
    expect(release.shiftX).toBeCloseTo(0.18, 5);
    const justAfter = throwPose(1, 0.001, MONKEY_FLIGHT_MS);
    expect(justAfter.lean).toBeCloseTo(release.lean, 4);
    expect(justAfter.sy).toBeCloseTo(release.sy, 4);
  });

  test("holds the forward whip briefly and eases smoothly to rest by THROW_FOLLOW_MS", () => {
    const release = throwPose(1, 0, MONKEY_FLIGHT_MS);
    const hold = throwPose(1, (THROW_FOLLOW_MS * 0.2) / MONKEY_FLIGHT_MS, MONKEY_FLIGHT_MS);
    expect(hold.lean).toBeCloseTo(release.lean, 5);
    expect(hold.sx).toBeCloseTo(release.sx, 5);
    expect(hold.sy).toBeCloseTo(release.sy, 5);
    expect(hold.shiftX).toBeCloseTo(release.shiftX, 5);
    const midFollow = throwPose(1, (THROW_FOLLOW_MS * 0.6) / MONKEY_FLIGHT_MS, MONKEY_FLIGHT_MS);
    expect(midFollow.lean).toBeGreaterThan(0);
    expect(midFollow.lean).toBeLessThan(release.lean);
    const done = throwPose(1, THROW_FOLLOW_MS / MONKEY_FLIGHT_MS, MONKEY_FLIGHT_MS);
    expect(done).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
    const late = throwPose(1, 0.9, MONKEY_FLIGHT_MS);
    expect(late).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
  });
});

describe("other monster move poses", () => {
  test("snake coils back during wind-up and strikes forward during lunge", () => {
    const coiled = lungePose(0.8, 0);
    expect(coiled.lean).toBeLessThan(-20);
    expect(coiled.shiftX).toBeLessThan(-0.1);
    expect(coiled.sy).toBeLessThan(0.85);
    const strike = lungePose(1, 0.3);
    expect(strike.lean).toBeGreaterThan(25);
    expect(strike.shiftX).toBeGreaterThan(0.1);
    expect(lungePose(1, 1)).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
  });

  test("bull lowers its head and paws during wind-up, then drives forward on charge", () => {
    const wind = chargePose(0.625, 0);
    expect(wind.lean).toBeGreaterThan(12);
    expect(wind.sy).toBeLessThan(0.88);
    expect(wind.lift).toBeGreaterThan(0.05);
    const rush = chargePose(1, 0.4);
    expect(rush.lean).toBeGreaterThan(18);
    expect(chargePose(1, 1)).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
  });

  test("hawk pulls up during wind-up and pitches nose-down into its dive", () => {
    const poised = divePose(0.8, 0);
    expect(poised.lean).toBeLessThan(-15);
    expect(poised.lift).toBeGreaterThan(0.2);
    const stoop = divePose(1, 0.4);
    expect(stoop.lean).toBeGreaterThan(30);
    expect(stoop.sx).toBeLessThan(0.85);
    expect(stoop.sy).toBeGreaterThan(1.1);
    expect(divePose(1, 1)).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
  });

  test("the eagle hangs still with its wings spread as it winds up, rising, then stoops steeper and tucked tighter than the hawk", () => {
    const hang = stoopPose(0.8, 0);
    const hawkPoise = divePose(0.8, 0);
    expect(Math.abs(hang.lean)).toBeLessThan(Math.abs(hawkPoise.lean));
    expect(hang.sx).toBeGreaterThan(hawkPoise.sx);
    expect(hang.lift).toBeGreaterThan(hawkPoise.lift);
    const stoop = stoopPose(1, 0.4);
    expect(stoop.lean).toBeGreaterThan(divePose(1, 0.4).lean + 15);
    expect(stoop.sx).toBeLessThan(divePose(1, 0.4).sx);
    expect(stoopPose(1, 1)).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
  });

  test("the bat rocks from side to side as it winds up, dipping, then swoops and pulls out before it lands", () => {
    const sides = [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8].map((w) => Math.sign(flutterPose(w, 0).shiftX));
    expect(new Set(sides)).toEqual(new Set([1, -1]));
    expect(flutterPose(0.8, 0).lift).toBeLessThan(0);
    expect(flutterPose(1, 0.3).lean).toBeGreaterThan(20);
    // Pulled out by four fifths of the way, where the hawk is still pitched down.
    expect(flutterPose(1, 0.8).lean).toBeLessThan(divePose(1, 0.8).lean / 2);
    expect(flutterPose(1, 1)).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
  });

  test("the vulture banks, flares rather than tucking, and settles level", () => {
    const rake = (w: number, f: number) => movePoseOf("dive", w, f, 350, null, "rake");
    expect(rake(0.5, 0).lean).toBeLessThan(-20);
    expect(rake(1, 0.5).sx).toBeGreaterThan(1.2);
    expect(rake(1, 1).lean).toBeCloseTo(0);
    expect(rake(1, 1).sx).toBeCloseTo(1);
  });

  test("each flier dives in its own style, and movePoseOf picks it", () => {
    expect([diveStyleOf(MONSTERS.hawk.move), diveStyleOf(MONSTERS.vulture.move), diveStyleOf(MONSTERS.eagle.move), diveStyleOf(MONSTERS.bat.move)]).toEqual(["glide", "rake", "stoop", "flutter"]);
    expect(movePoseOf("dive", 0.8, 0, 500, null, "stoop")).toEqual(stoopPose(0.8, 0));
    expect(movePoseOf("dive", 0.8, 0, 250, null, "flutter")).toEqual(flutterPose(0.8, 0));
    expect(movePoseOf("dive", 0.8, 0, 350, null)).toEqual(divePose(0.8, 0));
  });

  test("giant snail crouches, rises high before the stomp, and slams down squashed", () => {
    const crouch = stompPose(0.15);
    expect(crouch.lift).toBe(0);
    expect(crouch.sy).toBeLessThan(0.92);
    const peak = stompPose(0.75);
    expect(peak.lift).toBeGreaterThan(0.65);
    expect(peak.lean).toBeLessThan(-10);
    const slam = stompPose(1);
    expect(slam.lift).toBe(0);
    expect(slam.sx).toBeGreaterThan(1.2);
    expect(slam.sy).toBeLessThan(0.8);
  });

  test("movePoseOf returns rest pose when idle and dispatches stomp and move kinds", () => {
    expect(movePoseOf(null, null, null, 0, null)).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
    expect(movePoseOf("throw", 1, 0, MONKEY_FLIGHT_MS, null)).toEqual(throwPose(1, 0, MONKEY_FLIGHT_MS));
    expect(movePoseOf(null, null, null, 0, 0.75)).toEqual(stompPose(0.75));
  });
});

describe("leapPose (the track cricket)", () => {
  test("it crouches as it winds up, springs up in an arc highest halfway, and is back on the ground when it lands", () => {
    expect(leapPose(0, 0)).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
    expect(leapPose(0.8, 0).sy).toBeLessThan(1);
    expect(leapPose(0.8, 0).lift).toBe(0);
    const lifts = [0.1, 0.3, 0.5, 0.7, 0.9].map((flown) => leapPose(1, flown).lift);
    expect(Math.max(...lifts)).toBe(lifts[2]);
    expect(lifts.every((lift) => lift > 0)).toBe(true);
    expect(leapPose(1, 1)).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
    expect(movePoseOf("leap", 1, 0.5, 450, null)).toEqual(leapPose(1, 0.5));
  });
});

describe("burrowPose (the sand worm and the Sand Wyrm)", () => {
  test("it sinks flat into the sand over its wind-up, stays a flat mound under the sand, and bursts up at the end", () => {
    expect(burrowPose(0, 0)).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
    expect(burrowPose(0.5, 0).sy).toBeLessThan(1);
    expect(burrowPose(1, 0.3).sy).toBeLessThan(0.1);
    expect(burrowPose(1, 0.9).sy).toBeGreaterThan(burrowPose(1, 0.5).sy);
    expect(burrowPose(1, 1)).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
    expect(movePoseOf("burrow", 1, 0.3, MONSTERS["sand-worm"].move?.flightMs ?? 0, null)).toEqual(burrowPose(1, 0.3));
  });
});

describe("the snow penguin's belly slide", () => {
  test("it rocks back as it winds up, lies along the ground for most of its slide, and stands again at the end", () => {
    expect(diveStyleOf(MONSTERS["snow-penguin"].move)).toBe("belly");
    expect(movePoseOf("charge", 0.5, 0, 850, null, "belly").lean).toBeLessThan(0);
    for (const flown of [0.2, 0.5, 0.8]) expect(movePoseOf("charge", 1, flown, 850, null, "belly").lean).toBeCloseTo(80);
    const end = movePoseOf("charge", 0.9999, 0, 850, null, "belly");
    const start = movePoseOf("charge", 1, 0.0001, 850, null, "belly");
    for (const part of ["lean", "sx", "sy", "shiftX", "lift"] as const) expect(Math.abs(start[part] - end[part]), part).toBeLessThan(0.3);
    expect(movePoseOf("charge", 1, 1, 850, null, "belly")).toEqual({ lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 });
    expect(movePoseOf("charge", 1, 0.5, 850, null)).toEqual(chargePose(1, 0.5));
  });
});

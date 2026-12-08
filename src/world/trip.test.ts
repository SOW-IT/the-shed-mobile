import { describe, expect, test } from "vitest";
import { BUCKETS } from "../../shared/world";
import { arrivedAt, FADE_OUT_MS, retryTripIn, sceneFor, TRIP_GIVE_UP_MS, TRIP_RETRY_WITHIN_MS, tripStanding, walkAfterTrip, type Here } from "./trip";

const here = (over: Partial<Here> = {}): Here => ({ place: "garden", status: "in", hasMe: true, homeLoading: false, plainsReady: false, ...over });

describe("a trip between areas", () => {
  test("a Plains map is never drawn as the Garden while its field is still opening", () => {
    expect(sceneFor("plains1", false)).toBe("between");
    expect(sceneFor("plains1", true)).toBe("plains");
    expect(sceneFor("garden", false)).toBe("garden");
    expect(sceneFor("cafe", true)).toBe("garden");
  });

  test("a trip the rate limit turns away waits and goes again instead of doing nothing (Daniel: Leave did nothing until a reload)", () => {
    const refill = BUCKETS.act.refillMs;
    expect(retryTripIn(refill, 0)).toBeGreaterThanOrEqual(refill);
    expect(retryTripIn(refill, TRIP_RETRY_WITHIN_MS - refill)).not.toBeNull();
    expect(retryTripIn(refill, TRIP_RETRY_WITHIN_MS - refill + 1)).toBeNull();
    expect(TRIP_RETRY_WITHIN_MS).toBeGreaterThanOrEqual(2 * refill);
  });

  test("a trip that never hears back gives the screen back after a bounded wait, longer than any retry", () => {
    expect(TRIP_GIVE_UP_MS).toBeGreaterThan(FADE_OUT_MS + TRIP_RETRY_WITHIN_MS + BUCKETS.act.refillMs);
    expect(TRIP_GIVE_UP_MS).toBeLessThanOrEqual(20_000);
  });

  test("the next area fades in only once it can be drawn", () => {
    expect(arrivedAt("plains1", here({ place: "garden" }))).toBe(false);
    expect(arrivedAt("plains1", here({ place: "plains1", plainsReady: false }))).toBe(false);
    expect(arrivedAt("plains1", here({ place: "plains1", plainsReady: true }))).toBe(true);
    expect(arrivedAt("garden", here({ status: "joining", hasMe: false }))).toBe(false);
    expect(arrivedAt("garden", here({ hasMe: false }))).toBe(false);
    expect(arrivedAt("home", here({ place: "home", homeLoading: true }))).toBe(false);
    expect(arrivedAt("home", here({ place: "home" }))).toBe(true);
    expect(arrivedAt("garden", here({ status: "error", hasMe: false }))).toBe(true);
  });

  test("a walk from before the trip is dropped, so you aren't pulled back to where you were", () => {
    const old = { startedAt: 1000 };
    const arrived = { startedAt: 2000 };
    expect(walkAfterTrip(old, 2000)).toBeNull();
    expect(walkAfterTrip(arrived, 2000)).toBe(arrived);
    expect(walkAfterTrip({ startedAt: 2500 }, 2000)).toEqual({ startedAt: 2500 });
    expect(walkAfterTrip(old, null)).toBe(old);
    expect(walkAfterTrip(null, 2000)).toBeNull();
  });

  test("a trip the screen gave up on can still land, but never over a newer trip", () => {
    expect(tripStanding(3, 3, null)).toBe("current");
    expect(tripStanding(3, 3, 2)).toBe("current");
    expect(tripStanding(3, 3, 3)).toBe("abandoned");
    expect(tripStanding(3, 4, 3)).toBe("superseded");
    expect(tripStanding(3, 4, null)).toBe("superseded");
  });
});

import { afterEach, describe, expect, test, vi } from "vitest";
import { BUCKETS } from "../../shared/world";
import { arrivedAt, FADE_OUT_MS, retryTripIn, sceneFor, TRIP_GIVE_UP_MS, createTrips, TRIP_CANCELLED, TRIP_RETRY_WITHIN_MS, walkAfterTrip, type Here, type Trips } from "./trip";

const started = (trips: Trips): number => {
  const trip = trips.start();
  if (trip === null) throw new Error("a trip was already on its way");
  return trip;
};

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
    const trips = createTrips();
    const first = started(trips);
    expect(trips.start()).toBeNull();
    expect(trips.standing(first)).toBe("current");
    trips.abandon();
    expect(trips.standing(first)).toBe("abandoned");
    const second = started(trips);
    expect(trips.standing(first)).toBe("superseded");
    trips.finish(first);
    expect(trips.busy()).toBe(true);
    trips.finish(second);
    expect(trips.busy()).toBe(false);
  });

  test("a trip still on its way when the visit restarts is cancelled and frees the next visit", () => {
    const trips = createTrips();
    const before = started(trips);
    expect(trips.busy()).toBe(true);
    trips.restart();
    expect(trips.standing(before)).toBe("superseded");
    expect(trips.busy()).toBe(false);
    const after = started(trips);
    trips.finish(before);
    expect(trips.busy()).toBe(true);
    expect(trips.standing(after)).toBe("current");
  });

  test("a restart settles a trip still waiting on the server right away", async () => {
    const trips = createTrips();
    started(trips);
    const answer = trips.waitFor(new Promise<string>(() => undefined));
    trips.restart();
    await expect(answer).resolves.toBe(TRIP_CANCELLED);
  });

  test("a restart settles a trip sleeping before a retry and clears its timer", async () => {
    vi.useFakeTimers();
    const trips = createTrips();
    started(trips);
    const nap = trips.sleep(4000);
    expect(vi.getTimerCount()).toBe(1);
    trips.restart();
    await expect(nap).resolves.toBe(TRIP_CANCELLED);
    expect(vi.getTimerCount()).toBe(0);
  });

  test("a trip that isn't cut short gets its answer and wakes as usual", async () => {
    vi.useFakeTimers();
    const trips = createTrips();
    started(trips);
    await expect(trips.waitFor(Promise.resolve("there"))).resolves.toBe("there");
    const nap = trips.sleep(4000);
    await vi.advanceTimersByTimeAsync(4000);
    await expect(nap).resolves.toBe("woke");
    trips.restart();
  });
});

afterEach(() => {
  vi.useRealTimers();
});

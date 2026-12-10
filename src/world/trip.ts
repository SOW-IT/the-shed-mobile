import { isPlainsMap } from "../../shared/plains";
import type { Place } from "../../shared/world";

export const FADE_OUT_MS = 260;
export const FADE_IN_MS = 340;
export const ARRIVE_WAIT_MS = 6000;
export const TRIP_RETRY_WITHIN_MS = 9000;
export const TRIP_GIVE_UP_MS = 15_000;
const RETRY_PAD_MS = 150;

type Scene = "plains" | "garden" | "between";

export const sceneFor = (place: Place, plainsDrawn: boolean): Scene => (isPlainsMap(place) ? (plainsDrawn ? "plains" : "between") : "garden");

export const retryTripIn = (retryInMs: number, waitedMs: number): number | null => (waitedMs + retryInMs <= TRIP_RETRY_WITHIN_MS ? retryInMs + RETRY_PAD_MS : null);

export type Here = { place: Place; status: "in" | "joining" | "error"; hasMe: boolean; homeLoading: boolean; plainsReady: boolean };

export const arrivedAt = (to: Place, here: Here) =>
  here.place === to && (isPlainsMap(to) ? here.plainsReady : here.status === "error" || (here.status === "in" && here.hasMe && !here.homeLoading));

export const walkAfterTrip = <T extends { startedAt: number }>(walk: T | null, arrivedAt: number | null): T | null => (walk && (arrivedAt === null || walk.startedAt >= arrivedAt) ? walk : null);
export const TRIP_CANCELLED: unique symbol = Symbol("trip cancelled");
export type TripResult = string | null | typeof TRIP_CANCELLED;
export type Trips = ReturnType<typeof createTrips>;
export const createTrips = () => {
  let latest = 0;
  let abandoned: number | null = null;
  let busy = false;
  const cancels = new Set<() => void>();
  return {
    busy: () => busy,
    latest: () => latest,
    start: (): number | null => {
      if (busy) return null;
      busy = true;
      latest += 1;
      return latest;
    },
    standing: (trip: number): "current" | "abandoned" | "superseded" => (trip !== latest ? "superseded" : abandoned === trip ? "abandoned" : "current"),
    finish: (trip: number) => {
      if (trip === latest && abandoned !== trip) busy = false;
    },
    abandon: () => {
      if (!busy) return;
      abandoned = latest;
      busy = false;
    },
    restart: () => {
      latest += 1;
      busy = false;
      const waiting = [...cancels];
      cancels.clear();
      waiting.forEach((cancel) => cancel());
    },
    waitFor: <T>(answer: Promise<T>): Promise<T | typeof TRIP_CANCELLED> =>
      new Promise((resolve, reject) => {
        const cancel = () => resolve(TRIP_CANCELLED);
        cancels.add(cancel);
        answer.then(
          (value) => {
            cancels.delete(cancel);
            resolve(value);
          },
          (error: unknown) => {
            cancels.delete(cancel);
            reject(error instanceof Error ? error : new Error(String(error)));
          }
        );
      }),
    sleep: (ms: number): Promise<"woke" | typeof TRIP_CANCELLED> =>
      new Promise((resolve) => {
        const cancel = () => {
          clearTimeout(alarm);
          resolve(TRIP_CANCELLED);
        };
        const alarm = setTimeout(() => {
          cancels.delete(cancel);
          resolve("woke");
        }, ms);
        cancels.add(cancel);
      }),
  };
};

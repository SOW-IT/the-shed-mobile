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
export const tripStanding = (thisTrip: number, latestTrip: number, abandonedTrip: number | null): "current" | "abandoned" | "superseded" =>
  thisTrip !== latestTrip ? "superseded" : abandonedTrip === thisTrip ? "abandoned" : "current";

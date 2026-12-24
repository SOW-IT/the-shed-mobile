import type { PlainsMap } from "./plains";

/**
 * Maps that are built but not open yet: The Blossom Terraces, until its last PR (docs/plains/plans/new-area.md). This
 * one list closes them everywhere. Convex and the map room refuse every way in, and the World map leaves them out, so
 * a phone can't get in by asking either server directly (Fable on #1090). Someone whose saved place is closed arrives
 * in The Garden. To open a map, take it off this list, and give it a spot on the World map.
 */
export const CLOSED_PLACES = ["terraces1", "terraces2", "terraces3", "terraces4"] as const satisfies readonly PlainsMap[];
export const isClosed = (place: string) => (CLOSED_PLACES as readonly string[]).includes(place);

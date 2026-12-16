import { PLAINS, PORTAL_STAND_MS, portalAt, type PlainsMap } from "../../../shared/plains";
import type { SeenFighter } from "../../../shared/plainsRoom";

const METRO: ReadonlySet<string> = new Set<PlainsMap>(["metro1", "metro2", "metro3", "metro4"]);

type Gate = (typeof PLAINS)[PlainsMap]["portals"][number];

/**
 * A gate between two Metro maps is drawn as a train's doors (docs/plains/plans/metro.md, "The maps", question 2): only
 * the drawing changes; the room treats it as any gate. The stairs up to The Desert 3 stay a gate.
 */
export const isTrainDoor = (map: PlainsMap, gate: Pick<Gate, "to">) => METRO.has(map) && METRO.has(gate.to);

/** The doors are shut this far into the gate's wait, so you are seen inside them before you go. */
export const DOORS_SHUT_AT = 0.8;
/** Drawn in steps of this, so a frame redraws the doors only when they have moved. */
const STEP = 0.05;

/**
 * How shut a train's doors are, 0 open to 1 shut: they close as the gate's wait (PORTAL_STAND_MS) runs for whoever has
 * waited longest on it, shut at DOORS_SHUT_AT of the wait, and open again the moment nobody waits.
 */
export const doorsShut = (map: PlainsMap, gate: Gate, fighters: readonly Pick<SeenFighter, "x" | "z" | "portalSince" | "dead">[], now: number) => {
  let waited = 0;
  for (const f of fighters) {
    if (f.dead || f.portalSince === null || portalAt(map, f) !== gate) continue;
    waited = Math.max(waited, now - f.portalSince);
  }
  const shut = Math.min(1, Math.max(0, waited / (PORTAL_STAND_MS * DOORS_SHUT_AT)));
  return Math.round(shut / STEP) * STEP;
};

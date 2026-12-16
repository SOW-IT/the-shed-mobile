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

/** A wait that has run this much past PORTAL_STAND_MS without its fighter going: stalled, so the doors open again. */
const OVERRUN_MS = 300;
/**
 * A wait that starts this long after the first is the room starting it again (it does so PORTAL_STAND_MS after the
 * first), not the same wait: the phone shifts others' `portalSince` by its playout offset, which drifts by tens of
 * milliseconds from frame to frame (CodeRabbit on #989).
 */
const RESTARTED_MS = PORTAL_STAND_MS / 2;

/**
 * Who is waiting on a gate and since when their first wait there began, kept by the phone between frames: the room
 * starts the wait again each PORTAL_STAND_MS for whoever stays on the gate, and that isn't a trip.
 */
export type DoorWaits = Map<string, number>;

/**
 * How shut a train's doors are, 0 open to 1 shut: they close as the gate's wait (PORTAL_STAND_MS) runs for whoever has
 * waited longest on it, shut at DOORS_SHUT_AT of the wait, and open again the moment nobody waits. Only a fighter's
 * first wait since stepping on counts, and only until it overruns, so someone who stalls mid-wait or stays on the gate
 * (Fable on #989) leaves them open rather than shut, or shutting every 1.5 s. `waits` is the phone's memory of first
 * waits (`DoorWaits`), brought up to date here.
 */
export const doorsShut = (map: PlainsMap, gate: Gate, fighters: readonly Pick<SeenFighter, "id" | "x" | "z" | "portalSince" | "dead">[], now: number, waits: DoorWaits) => {
  const on = new Set<string>();
  let waited = 0;
  for (const f of fighters) {
    if (f.dead || portalAt(map, f) !== gate) continue;
    // Remembered while they stand on the gate, through the frame the room ends a wait and before it starts the next
    // (`portalSince` null), so the next isn't taken for a first wait (CodeRabbit on #989).
    on.add(f.id);
    if (f.portalSince === null) continue;
    const first = waits.get(f.id) ?? f.portalSince;
    waits.set(f.id, first);
    const ran = now - f.portalSince;
    if (f.portalSince - first >= RESTARTED_MS || ran > PORTAL_STAND_MS + OVERRUN_MS) continue;
    waited = Math.max(waited, ran);
  }
  for (const id of [...waits.keys()]) if (!on.has(id)) waits.delete(id);
  const shut = Math.min(1, Math.max(0, waited / (PORTAL_STAND_MS * DOORS_SHUT_AT)));
  return Math.round(shut / STEP) * STEP;
};

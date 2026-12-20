import { basicReach } from "../../../shared/plains";
import type { Job } from "../../../shared/plainsJobs";
import { TILT } from "./plainsCamera";

/**
 * How wide your attack range ring is, in units, or null when none is drawn: the setting is off, or you are down
 * (Daniel, 20 Dec 2026: "show a setting that is default on for the attack range of each class"). It is the room's own
 * `basicReach`, so the ring is as far as a basic attack lands.
 */
export const reachRingOf = (me: { job?: Job; dead: boolean } | null, setting: "on" | "off") => (me === null || me.dead || setting === "off" ? null : basicReach(me.job));

/** The ring's edge, in points on screen. */
const RING_EDGE = 1.5;

/**
 * The ring as a view round your feet, `radius` units at `k` points a unit: a circle squashed by the ground's `TILT`,
 * as `GroundRing` draws one, so every way round it is `radius` on the ground. A box only `TILT` as tall with a
 * half-width corner is a pill instead, up to 11% further on the diagonals (Fable on #1034).
 */
export const reachRingBox = (radius: number, k: number) => {
  const across = 2 * radius * k;
  return { left: -across / 2, top: -across / 2, width: across, height: across, borderRadius: across / 2, borderWidth: RING_EDGE / TILT, transform: [{ scaleY: TILT }] };
};

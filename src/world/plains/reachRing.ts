import { basicReach } from "../../../shared/plains";
import type { Job } from "../../../shared/plainsJobs";

/**
 * How wide your attack range ring is, in units, or null when none is drawn: the setting is off, or you are down
 * (Daniel, 20 Dec 2026: "show a setting that is default on for the attack range of each class"). It is the room's own
 * `basicReach`, so the ring is as far as a basic attack lands.
 */
export const reachRingOf = (me: { job?: Job; dead: boolean } | null, setting: "on" | "off") => (me === null || me.dead || setting === "off" ? null : basicReach(me.job));

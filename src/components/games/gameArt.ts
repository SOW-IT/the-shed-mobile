import { prefetchHarvestArt } from "./harvestArt";
import { prefetchGnomeArt } from "./gnomeArt";

/**
 * The drawing some games fetch when they're opened: Snakes, Crossing, Dash and Slicer can't start without theirs, and
 * the character games show plainer faces. On the web each is a file of its own, which can't be fetched once the
 * connection has gone, so it comes with the offline games. A new game that loads its drawing itself goes here too.
 */
const ART: (() => Promise<unknown>)[] = [
  () => import("@/world/SnakesStage"),
  () => import("@/world/CrossingStage"),
  () => import("@/world/ChaseStage"),
  () => import("@/world/SlicerStage"),
  () => import("@/world/GameAvatars"),
];

/** Starts loading it all. Nothing waits for it, and one that fails is asked for again when its game opens. */
export const preloadGameArt = () => {
  for (const load of ART) load().catch(() => undefined);
  prefetchHarvestArt().catch(() => undefined);
  prefetchGnomeArt().catch(() => undefined);
};

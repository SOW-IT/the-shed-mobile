import type { Place } from "@shared/world";

/** Each track by its file name under assets/sounds/music/ (scripts/sounds/music.mjs). */
export type AreaTrack =
  | "plains" | "forest" | "beach" | "highlands" | "ruins" | "mountains" | "desert" | "outpost" | "caverns" | "cavecamp" | "metro"
  | "garden" | "cafe" | "library" | "chapel" | "campfire" | "world-beach" | "home";
export type BossTrack = "boss-plains" | "boss-forest" | "boss-highlands" | "boss-ruins" | "boss-mountains" | "boss-desert" | "boss-caverns" | "boss-metro";
export type Track = AreaTrack | BossTrack;

/**
 * Each place's music. The maps of one area share their track, so it plays on
 * without a break from one map to the next; Home and the Backyard share one
 * too. A place added to the World without a track here fails the typecheck.
 */
export const PLACE_TRACK: Record<Place, AreaTrack> = {
  garden: "garden",
  chapel: "chapel",
  campfire: "campfire",
  cafe: "cafe",
  beach: "world-beach",
  library: "library",
  home: "home",
  backyard: "home",
  plains1: "plains",
  plains2: "plains",
  plains3: "plains",
  forest1: "forest",
  forest2: "forest",
  forest3: "forest",
  beach1: "beach",
  beach2: "beach",
  highlands1: "highlands",
  highlands2: "highlands",
  highlands3: "highlands",
  ruins1: "ruins",
  ruins2: "ruins",
  ruins3: "ruins",
  mountains1: "mountains",
  mountains2: "mountains",
  mountains3: "mountains",
  desert1: "desert",
  desert2: "desert",
  desert3: "desert",
  outpost: "outpost",
  caverns1: "caverns",
  caverns2: "caverns",
  caverns3: "caverns",
  caverns4: "caverns",
  cavecamp: "cavecamp",
  metro1: "metro",
  metro2: "metro",
  metro3: "metro",
  metro4: "metro",
};

/** The boss fight's track of each area that has a boss: its own theme made tense. */
export const BOSS_TRACK: Partial<Record<AreaTrack, BossTrack>> = {
  plains: "boss-plains",
  forest: "boss-forest",
  highlands: "boss-highlands",
  ruins: "boss-ruins",
  mountains: "boss-mountains",
  desert: "boss-desert",
  caverns: "boss-caverns",
  metro: "boss-metro",
};

/** What plays in `place`: its area's boss track while a boss is near (`boss`), else the area's own. */
export const trackFor = (place: Place, boss: boolean): Track => {
  const area = PLACE_TRACK[place];
  return (boss ? BOSS_TRACK[area] : undefined) ?? area;
};

/** How long a fight's music plays on once the boss is dead or out of sight, before the area's theme comes back. */
export const BOSS_RELEASE_MS = 4000;

type Timers = { set: (run: () => void, ms: number) => unknown; clear: (handle: unknown) => void };

const realTimers: Timers = { set: (run, ms) => setTimeout(run, ms), clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>) };

/**
 * Whether a boss fight's music should play: on as soon as a living boss is in
 * sight, and off `releaseMs` after the last one is gone, so stepping back to
 * the screen's edge, or a boss's last hit, doesn't flick the music back and
 * forth.
 */
export const bossNearStore = (releaseMs = BOSS_RELEASE_MS, timers: Timers = realTimers) => {
  let near = false;
  let seen = false;
  let release: unknown = null;
  const heard = new Set<() => void>();
  const tell = (next: boolean) => {
    if (next === near) return;
    near = next;
    for (const hear of heard) hear();
  };
  const stopRelease = () => {
    if (release !== null) timers.clear(release);
    release = null;
  };
  return {
    get: () => near,
    subscribe: (hear: () => void) => {
      heard.add(hear);
      return () => {
        heard.delete(hear);
      };
    },
    /** A boss is in sight (or not) now. */
    see: (boss: boolean) => {
      if (boss === seen) return;
      seen = boss;
      stopRelease();
      if (boss) tell(true);
      else if (near) release = timers.set(() => {
        release = null;
        tell(false);
      }, releaseMs);
    },
    /** Off at once: you've left the map. */
    reset: () => {
      seen = false;
      stopRelease();
      tell(false);
    },
  };
};

export const bossNear = bossNearStore();

import { isBossKind, type MonsterKind } from "../../shared/plains";
import type { Place } from "../../shared/world";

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
  cloudtop: "mountains",
  temple: "ruins",
  cellar: "caverns",
  quarry: "caverns",
  terraces1: "highlands",
  terraces2: "highlands",
  terraces3: "highlands",
  terraces4: "highlands",
  cloudtop2: "mountains",
  cloudtop3: "mountains",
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

/**
 * Where the map's boss is, for its music: a living boss in sight (`near`),
 * one alive elsewhere in the map (`away`: the Runaway Engine's loop takes it
 * out of sight for about 12 s a lap), or none alive (`none`: beaten, or a map
 * without one).
 */
export type BossSight = "near" | "away" | "none";

export const bossSightOf = <M extends { kind: MonsterKind; hp: number }>(monsters: readonly M[], inSight: (monster: M) => boolean): BossSight => {
  const alive = monsters.filter((m) => isBossKind(m.kind) && m.hp > 0);
  if (alive.some(inSight)) return "near";
  return alive.length > 0 ? "away" : "none";
};

/** How long a fight's music plays on once the boss is beaten, before the area's theme comes back. */
export const BOSS_GONE_MS = 4000;
/** How long it plays on while the boss is alive but out of sight: longer than any boss is out of sight in a fight (the engine's lap), so it doesn't flick back and forth. */
export const BOSS_AWAY_MS = 20000;

type Timers = { set: (run: () => void, ms: number) => unknown; clear: (handle: unknown) => void };

const realTimers: Timers = { set: (run, ms) => setTimeout(run, ms), clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>) };

/**
 * Whether a boss fight's music should play: on as soon as a living boss is in
 * sight, and off `awayMs` after it's out of sight, or `goneMs` after it's
 * beaten, so stepping back to the screen's edge doesn't flick the music back
 * and forth.
 */
export const bossNearStore = ({ goneMs = BOSS_GONE_MS, awayMs = BOSS_AWAY_MS, timers = realTimers }: { goneMs?: number; awayMs?: number; timers?: Timers } = {}) => {
  let near = false;
  let seen: BossSight = "none";
  let map: string | null = null;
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
  const see = (sight: BossSight) => {
    if (sight === seen) return;
    seen = sight;
    stopRelease();
    if (sight === "near") tell(true);
    else if (near)
      release = timers.set(
        () => {
          release = null;
          tell(false);
        },
        sight === "away" ? awayMs : goneMs
      );
  };
  /** Off at once: you've left the map. */
  const reset = () => {
    seen = "none";
    map = null;
    stopRelease();
    tell(false);
  };
  return {
    get: () => near,
    subscribe: (hear: () => void) => {
      heard.add(hear);
      return () => {
        heard.delete(hear);
      };
    },
    see,
    reset,
    /** What the field in `map` sees now; a new map starts afresh, so a fight's music doesn't follow you out of its map. */
    follow: (inMap: string, sight: BossSight) => {
      if (inMap !== map) {
        reset();
        map = inMap;
      }
      see(sight);
    },
  };
};

export const bossNear = bossNearStore();

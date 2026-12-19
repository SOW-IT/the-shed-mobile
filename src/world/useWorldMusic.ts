import { useEffect, useSyncExternalStore } from "react";
import { holdMusic, setMusic } from "@/lib/music";
import type { Place } from "@shared/world";
import { bossNear, trackFor, type Track } from "./worldMusic";

// Made in code by scripts/render-sounds.mjs (assets/sounds/README.md).
const TRACKS: Record<Track, number> = {
  plains: require("../../assets/sounds/music/plains.m4a") as number,
  forest: require("../../assets/sounds/music/forest.m4a") as number,
  beach: require("../../assets/sounds/music/beach.m4a") as number,
  highlands: require("../../assets/sounds/music/highlands.m4a") as number,
  ruins: require("../../assets/sounds/music/ruins.m4a") as number,
  mountains: require("../../assets/sounds/music/mountains.m4a") as number,
  desert: require("../../assets/sounds/music/desert.m4a") as number,
  outpost: require("../../assets/sounds/music/outpost.m4a") as number,
  caverns: require("../../assets/sounds/music/caverns.m4a") as number,
  cavecamp: require("../../assets/sounds/music/cavecamp.m4a") as number,
  metro: require("../../assets/sounds/music/metro.m4a") as number,
  garden: require("../../assets/sounds/music/garden.m4a") as number,
  cafe: require("../../assets/sounds/music/cafe.m4a") as number,
  library: require("../../assets/sounds/music/library.m4a") as number,
  chapel: require("../../assets/sounds/music/chapel.m4a") as number,
  campfire: require("../../assets/sounds/music/campfire.m4a") as number,
  "world-beach": require("../../assets/sounds/music/world-beach.m4a") as number,
  home: require("../../assets/sounds/music/home.m4a") as number,
  "boss-plains": require("../../assets/sounds/music/boss-plains.m4a") as number,
  "boss-forest": require("../../assets/sounds/music/boss-forest.m4a") as number,
  "boss-highlands": require("../../assets/sounds/music/boss-highlands.m4a") as number,
  "boss-ruins": require("../../assets/sounds/music/boss-ruins.m4a") as number,
  "boss-mountains": require("../../assets/sounds/music/boss-mountains.m4a") as number,
  "boss-desert": require("../../assets/sounds/music/boss-desert.m4a") as number,
  "boss-caverns": require("../../assets/sounds/music/boss-caverns.m4a") as number,
  "boss-metro": require("../../assets/sounds/music/boss-metro.m4a") as number,
};

/**
 * Plays the music of the place you're in while the World is up, and its
 * area's boss track while a boss is near (`bossNear`, set by the Plains
 * field). `place` is null while you're between places (the music carries on
 * until you're in the next). `covered` fades it out while something covers
 * the World (an arcade or Café game, another screen) and back after; leaving
 * the World fades it out.
 */
export const useWorldMusic = ({ place, up, covered }: { place: Place | null; up: boolean; covered: boolean }) => {
  const boss = useSyncExternalStore(bossNear.subscribe, bossNear.get, bossNear.get);
  const track = place === null ? undefined : TRACKS[trackFor(place, boss)];
  useEffect(() => {
    if (!up) setMusic(null);
    else if (track !== undefined) setMusic(track);
  }, [up, track]);
  useEffect(() => {
    holdMusic(covered);
  }, [covered]);
  useEffect(
    () => () => {
      setMusic(null);
      holdMusic(false);
    },
    []
  );
};

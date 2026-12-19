import { useEffect } from "react";
import { holdMusic, setMusic } from "@/lib/music";
import type { Place } from "@shared/world";

// The Plains theme, made in code by scripts/render-sounds.mjs. A place with no track of its own plays it.
const PLAINS_THEME = require("../../assets/sounds/music/plains.m4a") as number;

/** Each place's own track; the areas get theirs one by one. */
const PLACE_MUSIC: Partial<Record<Place, number>> = {};

const musicFor = (place: Place): number => PLACE_MUSIC[place] ?? PLAINS_THEME;

/**
 * Plays the music of the place you're in while the World is up. `place` is
 * null while you're between places (the music carries on until you're in
 * the next). `covered` fades it out while something covers the World (an
 * arcade or Café game, another screen) and back after; leaving the World
 * fades it out.
 */
export const useWorldMusic = ({ place, up, covered }: { place: Place | null; up: boolean; covered: boolean }) => {
  const track = place === null ? undefined : musicFor(place);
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

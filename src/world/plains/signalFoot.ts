import type { Track } from "@shared/plains";

// Both the live lamp and its baked reflection stand just outside the track.
export const signalFoot = (track: Track, end: "start" | "end") => {
  const inset = 0.9;
  const offset = 0.25;
  return track.along === "x"
    ? { x: end === "start" ? track.minX + inset : track.maxX - inset, z: track.minZ - offset }
    : { x: track.minX - offset, z: end === "start" ? track.minZ + inset : track.maxZ - inset };
};

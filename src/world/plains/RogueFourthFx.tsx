import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { CloneSkill } from "@shared/plainsJobs";
import { plains as colours } from "../palette";
import type { PlainsCamera } from "./plainsCamera";

// The Rogue's fourth skill (docs/plains/plans/skills-layer3.md, section 4): their shadows, faint copies of them standing
// beside them and moving as they do, darker as their share of the Rogue's hits grows.

type Spot = { x: number; y: number };
/** A shadow's place on the screen, and a name for it that stays the same while it is out. */
type ShadowSpot = Spot & { key: string };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
/** How long a shadow takes to come and to go. */
const FADE_MS = 300;
/** Where each shadow stands, in units from the Rogue: one at their left shoulder, two either side, three with one behind. */
const SPOTS: Record<1 | 2 | 3, readonly (readonly [number, number])[]> = {
  1: [[-0.75, 0.15]],
  2: [[-0.75, 0.15], [0.75, 0.15]],
  3: [[-0.75, 0.15], [0.75, 0.15], [0, 0.7]],
};
const SHADOWS: Record<CloneSkill, 1 | 2 | 3> = { shadowclone: 1, twinfang: 1, shadowdance: 1, splitshade: 2, shadowarmy: 3 };

/** Where on the screen each of a skill's shadows stands, from the Rogue's own spot. */
export const shadowSpots = (cam: PlainsCamera, skill: CloneSkill): ShadowSpot[] => {
  const here = cam.project([0, 0, 0]);
  return SPOTS[SHADOWS[skill]].map(([x, z]) => {
    const at = cam.project([x, 0, z]);
    return { key: `${x},${z}`, x: at.x - here.x, y: at.y - here.y };
  });
};

/**
 * One shadow: `children` (the Rogue's own figure, drawn again) moved to `spot`, faint and over a dark smudge at its
 * `foot`, coming in
 * at `at`, going at `until`, and a little darker as its stay goes on, as its share of their hits grows.
 */
export const ShadowFigure = ({ spot, foot, at, until, now, children }: { spot: Spot; foot: Spot; at: number; until: number; now: number; children: ReactNode }) => {
  const shown = clamp01((now - at) / FADE_MS) * clamp01((until - now) / FADE_MS);
  const grown = clamp01((now - at) / Math.max(1, until - at));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: shown * (0.35 + 0.2 * grown), transform: [{ translateX: spot.x }, { translateY: spot.y }] }]} testID="plains-shadow-clone">
      <View style={[styles.smudge, { left: foot.x - 18, top: foot.y - 6, backgroundColor: colours.shadowSmudge }]} />
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  smudge: { position: "absolute", width: 36, height: 12, borderRadius: 18 },
});

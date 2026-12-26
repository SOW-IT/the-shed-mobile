import { plainKind, type MonsterKind } from "../../../shared/plains";

/**
 * How a flier's wings and body move in the air on a phone (Daniel, 10 Dec: "the eagle and the bat should have slightly
 * different moves and animations to the highlands hawk"). `beatMs`: how long one beat takes, over 2π; `depth`: how far
 * the wings squash the body each beat; `glideShare`: the share of a soaring flier's time spent gliding with its wings
 * held out between bursts of beats; `flutter`: how far a fluttering flier bobs up and down; `hover`: how far it bobs
 * while it winds up a dive; `holdWings`: it holds its wings spread, still, while it winds up a dive.
 */
type FlyerLook = { beatMs: number; depth: number; glideShare: number; flutter: number; hover: number; holdWings: boolean };

/** The hawk's: a steady beat, a gentle bob as it winds up. */
const HAWK_LOOK: FlyerLook = { beatMs: 45, depth: 0.075, glideShare: 0, flutter: 0, hover: 0.12, holdWings: false };

const LOOKS: Partial<Record<MonsterKind, FlyerLook>> = {
  // Slow, deep beats between long glides; it hangs dead still as it winds up its stoop.
  eagle: { beatMs: 120, depth: 0.06, glideShare: 0.6, flutter: 0, hover: 0, holdWings: true },
  // Long banks with a brief beat, then a shallow rocking hover before the rake.
  vulture: { beatMs: 90, depth: 0.05, glideShare: 0.78, flutter: 0, hover: 0.06, holdWings: false },
  // Quick shallow beats keep the bat readable through the reversal.
  bat: { beatMs: 20, depth: 0.1, glideShare: 0, flutter: 0.085, hover: 0.03, holdWings: false },
};

/** A flier drawn still (no beat): its wings part-way down, as the beat used to start. */
export const RESTING_WINGS = 0.925;

const flyerLook = (kind: MonsterKind): FlyerLook => LOOKS[plainKind(kind)] ?? HAWK_LOOK;

/**
 * How tall its body is drawn this instant as its wings beat (1 is at rest): a glide holds the wings out, flat, and so
 * does a flier that holds its wings as it winds up a dive (the eagle; CodeRabbit on #886: its beat ran on through it).
 */
export const wingScale = (kind: MonsterKind, now: number, id: number, windingUp = false) => {
  const look = flyerLook(kind);
  if (windingUp && look.holdWings) return 1 - look.depth;
  if (look.glideShare > 0) {
    const cycle = (now / (look.beatMs * 2 * Math.PI * 4) + id * 0.13) % 1;
    if (cycle < look.glideShare) return 1 - look.depth;
  }
  return 1 - look.depth + look.depth * Math.sin(now / look.beatMs + id);
};

/** How far above its flying height it is drawn: a flutter's constant bob, and a bob as it winds up. */
export const flyerBob = (kind: MonsterKind, now: number, id: number, windingUp: boolean) => {
  const look = flyerLook(kind);
  return look.flutter * Math.sin(now / 70 + id * 1.7) + (windingUp ? look.hover * Math.sin(now / 110) : 0);
};

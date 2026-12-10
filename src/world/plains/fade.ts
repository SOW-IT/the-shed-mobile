type Box = { left: number; top: number; width: number; height: number };
type Point = { x: number; y: number };

/** How faint an overlay or tree gets with something right under or behind it. */
export const FADED = 0.25;
export const CROWD_FADED = 0.85;

/** Screen distance from a point to a box: 0 inside it. */
export const gapToBox = (p: Point, box: Box) => Math.hypot(Math.max(box.left - p.x, 0, p.x - (box.left + box.width)), Math.max(box.top - p.y, 0, p.y - (box.top + box.height)));

/**
 * How see-through a box is with these points near it: faded right over one,
 * clear from `near` pixels away, and in between in proportion, never a jump
 * (Daniel, 4 Dec: "more gradual fading instead of instant"). Rounded to
 * twentieths so the eased fade isn't restarted every frame.
 */
export const fadeFor = (points: readonly Point[], box: Box, near: number, faded = FADED) => {
  const gap = points.reduce((least, p) => Math.min(least, gapToBox(p, box)), Infinity);
  const share = near <= 0 ? 1 : Math.min(1, Math.max(0, gap / near));
  return Math.round((faded + (1 - faded) * share) * 20) / 20;
};

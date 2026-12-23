import { groundAt, type HillPoint } from "../../lib/games/glider";
import { GLIDER_V3 } from "../../lib/games/gliderTuning";

/** Heights increase upward. Both the grass and the earth shear along this edge. */
type Slope = { x: number; width: number; start: number; end: number };

/** Sample the overlap too. A tangent extended past a crest sticks up into the sky.
 * Between probes the error of linear interpolation is at most max|y″| × dx² / 8.
 * Lower the chord by that bound plus its largest overshoot at a probe.
 */
export const terrainSlopes = (hills: readonly HillPoint[], left: number, right: number, strip: number) => {
  const slopes: Slope[] = [];
  const add = (x: number, length: number) => {
    const width = length + strip / 4;
    const start = groundAt(hills, x).y;
    const end = groundAt(hills, x + width).y;
    const step = width / 4;
    let high = 0;
    let low = 0;
    for (let i = 1; i < 4; i++) {
      const error = start + (end - start) * i / 4 - groundAt(hills, x + step * i).y;
      high = Math.max(high, error);
      low = Math.min(low, error);
    }
    // Subdivide sharp bends at low zoom instead of dropping a whole wide
    // strip several units below the bird. Keep the same bleed at the join.
    if (high - low > 1.5 && length > 8) {
      add(x, length / 2);
      add(x + length / 2, length / 2);
      return;
    }
    const drop = high + GLIDER_V3.sharpestBend * step * step / 8;
    slopes.push({ x, width, start: start - drop, end: end - drop });
  };
  for (let x = left; x < right; x += strip) add(x, Math.min(strip, right - x));
  return slopes;
};

/** Web joins the sheared tops into one polygon. Where two columns overlap,
 * use the lower height so neither adjacent edge rises above its column. */
export const outline = (slopes: Slope[]) => {
  const points = slopes.map(({ x, start }, i) => {
    if (!i) return { x, y: start };
    const prev = slopes[i - 1];
    const y = prev.start + (prev.end - prev.start) * (x - prev.x) / prev.width;
    return { x, y: Math.min(y, start) };
  });
  const last = slopes[slopes.length - 1];
  if (last) points.push({ x: last.x + last.width, y: last.end });
  return points;
};

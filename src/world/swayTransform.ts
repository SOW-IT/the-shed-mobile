import { idleSway } from "./limbs";

/** Where an avatar stands on the stage, and how big it's drawn. */
export type SwayFrame = {
  /** The stage's size: a transform turns about the middle of the view it's on. */
  width: number;
  height: number;
  /** The feet, which stay where they are. */
  footX: number;
  footY: number;
  /** Pixels per world unit across, and up (Figure's `s` and `up`). */
  s: number;
  up: number;
  /** The body's height in body units (`bodyScale(look).height`). */
  bodyHeight: number;
};

type Transform = ({ translateX: number } | { translateY: number } | { skewX: string } | { scaleY: number })[];

const STILL: Transform = [];

/**
 * The breath and sway of someone standing still, as a transform of the
 * avatar drawn at rest, so it can run on the UI thread without React drawing
 * the avatar again. Drawn in React, the body shifts sideways in proportion to
 * how high up it is (up to the head) and rises with each breath, with the
 * feet planted. Here the same happens as a lean (a skew about the feet) and a
 * stretch upward from the feet, sized so the head moves just as far.
 *
 * `weight` fades it in as a stride fades out (`1 - strideAmp`); 0 is still.
 */
export const swayTransform = (t: number, seed: number, weight: number, frame: SwayFrame): Transform => {
  "worklet";
  if (weight <= 0 || frame.up <= 0 || frame.bodyHeight <= 0) return STILL;
  const { breath, sway } = idleSway(t, seed);
  const rise = frame.bodyHeight * frame.up;
  // Sideways, per pixel up: the body's sway (body units × s) at the head's height.
  const lean = (sway * weight * frame.s) / rise;
  const stretch = 1 + (breath * weight) / frame.bodyHeight;
  const dx = frame.footX - frame.width / 2;
  const dy = frame.footY - frame.height / 2;
  return [
    { translateX: dx },
    { translateY: dy },
    // A positive skewX moves points below the turning point right; the body is above it.
    { skewX: `${-Math.atan(lean)}rad` },
    { scaleY: stretch },
    { translateX: -dx },
    { translateY: -dy },
  ];
};

/** Whether two frames lean an avatar the same way, so one that hasn't moved isn't drawn again. */
export const sameSwayFrame = (a: SwayFrame, b: SwayFrame) =>
  a.width === b.width && a.height === b.height && a.footX === b.footX && a.footY === b.footY && a.s === b.s && a.up === b.up && a.bodyHeight === b.bodyHeight;

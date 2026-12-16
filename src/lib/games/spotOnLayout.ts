// Where a Spot On turn puts things. The dial sits at one fixed place and size
// on every screen of a turn, centred on the screen (Daniel, 16 Dec 2026: "make
// it so the scale location never changes and just things around it changes
// on the screen, so center the scale and put the other statuses on top and
// bottom"). Everything else goes in a band above it or below it, each as
// tall as the screen leaves, so nothing a step says can push the dial. Worked
// out from the screen's size alone, so it's the same on every step. A band
// whose content doesn't fit (a short window, or large text on a small phone)
// scrolls inside its own box: nothing ever spills over the dial or the bar.

/** The dark ring round the dial. */
export const DIAL_BEZEL = 6;
/** Room above the dial for the hold's gold ring. */
export const DIAL_TOP = 14;
/** The dial's biggest radius: A's size, not the edge-to-edge wheel (Daniel, 15 Dec). */
export const DIAL_MAX_RADIUS = 170;
/** The setup's smaller picture of it. */
const DIAL_SMALL_RADIUS = 130;

/** The dial's radius in a box `width` wide. */
export const dialRadius = (width: number, small = false): number => Math.max(0, Math.min(small ? DIAL_SMALL_RADIUS : DIAL_MAX_RADIUS, width / 2 - DIAL_BEZEL - 2));

/** The dial's height in a box `width` wide: the ring's room, the bezel and the half circle, to just under the hub. */
export const dialHeight = (width: number, small = false): number => {
  const radius = dialRadius(width, small);
  return radius > 0 ? DIAL_TOP + DIAL_BEZEL + radius + 2 : small ? DIAL_SMALL_RADIUS : DIAL_MAX_RADIUS;
};

/** A turn's widest column, and its margin at each side. */
const TURN_MAX_WIDTH = 560;
const TURN_SIDE = 20;
/** The bar across the top (close, "Clue 1 of 4"), below the safe area's top and this gap. */
const BAR_GAP = 8;
const BAR_HEIGHT = 44;
/** The gap between the bar and the top band, and between the dial and the bottom band. */
const BAND_GAP = 8;
/** The gap under the bottom band, above the safe area's foot. */
const FOOT_GAP = 16;

export type Box = { left: number; top: number; width: number; height: number };

type TurnLayout = { bar: Box; top: Box; dial: Box; bottom: Box };

/**
 * A turn's boxes on a screen `width` by `height` with the safe area's insets:
 * the bar and the top band above the dial, the bottom band under it. The
 * wheel you see (the bezel's top to the hub's line, not the room above it
 * for the hold's ring) is centred on the screen's own middle, a whole number
 * of pixels down; only if that would put the dial under the bar or the home
 * bar does it move just far enough to clear them.
 */
export const turnLayout = (screen: { width: number; height: number }, insets: { top: number; bottom: number }): TurnLayout => {
  const width = Math.max(0, Math.min(screen.width, TURN_MAX_WIDTH) - TURN_SIDE * 2);
  const left = Math.round((screen.width - width) / 2);
  const dialH = dialHeight(width);
  const bar = { left, top: insets.top + BAR_GAP, width, height: BAR_HEIGHT };
  const topStart = bar.top + bar.height + BAND_GAP;
  const centred = Math.round(screen.height / 2 - wheelMiddle(width));
  const lowest = screen.height - insets.bottom - FOOT_GAP - BAND_GAP - dialH;
  const dialTop = Math.max(topStart, Math.min(centred, lowest));
  const bottomStart = dialTop + dialH + BAND_GAP;
  return {
    bar,
    top: { left, top: topStart, width, height: Math.max(0, dialTop - topStart) },
    dial: { left, top: dialTop, width, height: dialH },
    bottom: { left, top: bottomStart, width, height: Math.max(0, screen.height - insets.bottom - FOOT_GAP - bottomStart) },
  };
};

/** How far down the dial's box the middle of the wheel you see is: the bezel's top to the hub's line. */
export const wheelMiddle = (width: number): number => DIAL_TOP + (DIAL_BEZEL + dialRadius(width)) / 2;

/** Whether a band's content is taller than its band, so it scrolls (not for a pixel's rounding). */
export const bandOverflows = (content: number, band: number): boolean => content > band + 1;

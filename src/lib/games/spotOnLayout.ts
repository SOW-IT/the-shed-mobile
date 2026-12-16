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
/**
 * The least each band keeps, however short the screen: a line of heading
 * above, and a button (with the scale's words scrolled past) below. Where the
 * screen can't hold these round A's size, the dial is drawn smaller instead
 * (down to 280 px high; below about 250 the bar and the two bands alone fill
 * the screen).
 */
const TOP_MIN = 60;
const BOTTOM_MIN = 80;

export type Box = { left: number; top: number; width: number; height: number };

type TurnLayout = { bar: Box; top: Box; dial: Box; bottom: Box };

/**
 * A turn's boxes on a screen `width` by `height` with the safe area's insets:
 * the bar and the top band above the dial, the bottom band under it. The
 * wheel you see (the bezel's top to the hub's line, not the room above it
 * for the hold's ring) is centred on the screen's own middle, a whole number
 * of pixels down; only if that would leave a band less than its least
 * (TOP_MIN, BOTTOM_MIN) does it move just far enough to keep them, and if the
 * screen is too short even for that, the dial is drawn smaller. All from the
 * screen alone, never the step.
 */
export const turnLayout = (screen: { width: number; height: number }, insets: { top: number; bottom: number }): TurnLayout => {
  const width = Math.max(0, Math.min(screen.width, TURN_MAX_WIDTH) - TURN_SIDE * 2);
  const left = Math.round((screen.width - width) / 2);
  const bar = { left, top: insets.top + BAR_GAP, width, height: BAR_HEIGHT };
  const topStart = bar.top + bar.height + BAND_GAP;
  const highest = topStart + TOP_MIN;
  const footLine = screen.height - insets.bottom - FOOT_GAP - BAND_GAP - BOTTOM_MIN;
  // The room the dial has between the bands' least; a box narrow enough that the dial drawn in it fits that room.
  const room = footLine - highest;
  // The bands' least always wins (a 60 px button needs its 80): on a screen shorter still, the dial only gets smaller. A radius of at least 1, as 0 means "not measured yet" to dialHeight.
  const radius = Math.max(1, Math.min(dialRadius(width), room - DIAL_TOP - DIAL_BEZEL - 2));
  const dialW = Math.min(width, 2 * (radius + DIAL_BEZEL + 2));
  const dialH = dialHeight(dialW);
  const centred = Math.round(screen.height / 2 - wheelMiddle(dialW));
  const dialTop = Math.max(highest, Math.min(centred, footLine - dialH));
  const bottomStart = dialTop + dialH + BAND_GAP;
  return {
    bar,
    top: { left, top: topStart, width, height: Math.max(0, dialTop - topStart) },
    dial: { left: Math.round((screen.width - dialW) / 2), top: dialTop, width: dialW, height: dialH },
    bottom: { left, top: bottomStart, width, height: Math.max(0, screen.height - insets.bottom - FOOT_GAP - bottomStart) },
  };
};

/** How far down the dial's box the middle of the wheel you see is: the bezel's top to the hub's line. */
export const wheelMiddle = (width: number): number => DIAL_TOP + (DIAL_BEZEL + dialRadius(width)) / 2;

/** Whether a band's content is taller than its band, so it scrolls (not for a pixel's rounding). */
export const bandOverflows = (content: number, band: number): boolean => content > band + 1;

// Where a Spot On turn puts things. The dial sits at one fixed place and size
// on every screen of a turn, centred on the screen (Daniel, 16 Dec 2026: "make
// it so the scale location never changes and just things around it changes
// on the screen, so center the scale and put the other statuses on top and
// bottom"). Everything else goes in a band above it or below it, each as
// tall as the screen leaves, so nothing a step says can push the dial. Worked
// out from the screen's size alone, so it's the same on every step.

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
 * the dial centred in the safe area, a whole number of pixels down, the bar
 * and the top band above it, the bottom band under it.
 */
export const turnLayout = (screen: { width: number; height: number }, insets: { top: number; bottom: number }): TurnLayout => {
  const width = Math.max(0, Math.min(screen.width, TURN_MAX_WIDTH) - TURN_SIDE * 2);
  const left = Math.round((screen.width - width) / 2);
  const dialH = dialHeight(width);
  const middle = insets.top + (screen.height - insets.top - insets.bottom) / 2;
  const dialTop = Math.round(middle - dialH / 2);
  const bar = { left, top: insets.top + BAR_GAP, width, height: BAR_HEIGHT };
  const topStart = bar.top + bar.height + BAND_GAP;
  const bottomStart = dialTop + dialH + BAND_GAP;
  return {
    bar,
    top: { left, top: topStart, width, height: Math.max(0, dialTop - topStart) },
    dial: { left, top: dialTop, width, height: dialH },
    bottom: { left, top: bottomStart, width, height: Math.max(0, screen.height - insets.bottom - FOOT_GAP - bottomStart) },
  };
};

/** How much a band's content is shrunk to fit its band: never grown, not for a pixel's rounding, and no smaller than 0.5. */
export const bandScale = (content: number, band: number): number => (content <= band + 1 || band <= 0 ? 1 : Math.max(0.5, band / content));

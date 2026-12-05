export const POTIONS_RIGHT = 148;
export const POTION_RING_SIZE = 36;
export const POTION_BOTTOM = 22;
export const ATTACK_SIZE = 82;
export const ATTACK_EDGE = 24;
export const ATTACK_BOTTOM = 26;
export const SKILL_RING_SIZE = 50;
export const SKILL_BOX_SIZE = SKILL_RING_SIZE + 4;
export const SKILL_ICON_SIZE = 22;
export const SKILL_EDGE = 6;
export const SKILL_RINGS = [
  { key: "q", right: 92, bottom: 34 },
  { key: "e", right: 88, bottom: 94 },
  { key: "r", right: 52, bottom: 142 },
  { key: "f", right: -6, bottom: 152 },
] as const;
/** The potion slot's box, and the Bag's room right of the bars' middle (its left edge is 148 past it). */
const POTION_ROOM = 44;
const BAG_ROOM = 148 + 56;
/** How far the potion slot goes up, above the bars, where it doesn't fit beside the Bag. */
export const POTIONS_LIFT = 64;

/** Whether the potion slot sits above the bars instead of beside the Bag: on narrow screens (iPhone SE turned, Plains QA on #759) it would cover the HP numbers and the Bag. */
export const potionsLifted = (width: number, rightEdge: number) => width - (POTIONS_RIGHT + rightEdge) - POTION_ROOM < width / 2 + BAG_ROOM;

export const LABEL_WIDTH = 140;
const LABEL_EDGE = 8;

/** The HUD's top-right button row: where it starts across, and where it ends down. */
export type ButtonRow = { left: number; bottom: number };

/**
 * Where a portal's label goes: over the portal, but kept inside the screen and
 * clear of the top-right buttons, which sit over the far portal's corner of
 * each map (Plains QA on #760).
 */
export const labelSpot = (want: { left: number; top: number }, screen: { width: number; height: number }, buttons: ButtonRow, width = LABEL_WIDTH) => {
  const left = Math.max(LABEL_EDGE, Math.min(screen.width - width - LABEL_EDGE, want.left));
  const underButtons = left + width > buttons.left && want.top < buttons.bottom + LABEL_EDGE;
  return { left, top: Math.max(LABEL_EDGE, underButtons ? buttons.bottom + LABEL_EDGE : want.top) };
};

export const MAP_BOARD_WIDTH = 340;
export const CARD_PADDING = 16;
const SCREEN_MARGIN = 12;

/** The World map's board at full size, or shrunk with its spots on a screen too narrow for it (with the card's padding and a margin each side). */
export const mapBoardScale = (screenWidth: number) => Math.min(1, Math.max(0, screenWidth - 2 * (CARD_PADDING + SCREEN_MARGIN)) / MAP_BOARD_WIDTH);

/**
 * Whether any of a portal's art is on screen: its label shows only then, not
 * pinned to the edge while the portal is off screen (Daniel, 4 Dec: "only show
 * the different portals and the recommended levels when they appear on the
 * screen not all the time"). `at` is the portal's foot; the art is `width`
 * wide and stands 80% above it.
 */
export const portalInView = (at: { x: number; y: number }, width: number, screen: { width: number; height: number }) => {
  const height = width * (223 / 320);
  return at.x + width / 2 > 0 && at.x - width / 2 < screen.width && at.y + height * 0.2 > 0 && at.y - height * 0.8 < screen.height;
};

/** A portal label's two lines (name, level) and the gap below them. */
export const LABEL_HEIGHT = 44;

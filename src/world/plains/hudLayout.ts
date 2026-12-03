export const POTIONS_RIGHT = 148;
/** The potion slot's box, and the Bag's room right of the bars' middle (its left edge is 148 past it). */
const POTION_ROOM = 44;
const BAG_ROOM = 148 + 56;
/** How far the potion slot goes up, above the bars, where it doesn't fit beside the Bag. */
export const POTIONS_LIFT = 64;

/** Whether the potion slot sits above the bars instead of beside the Bag: on narrow screens (iPhone SE turned, Plains QA on #759) it would cover the HP numbers and the Bag. */
export const potionsLifted = (width: number, rightEdge: number) => width - (POTIONS_RIGHT + rightEdge) - POTION_ROOM < width / 2 + BAG_ROOM;

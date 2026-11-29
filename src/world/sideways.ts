/** How far a finger moves before its direction counts. */
export const SIDEWAYS_SLOP = 6;

/**
 * Whether a drag that has moved (dx, dy) from where it started is a
 * sideways one, the kind a horizontal slider should keep: past the slop, and
 * more across than up or down. A mostly vertical drag is a scroll.
 */
export const isSideways = (dx: number, dy: number, slop = SIDEWAYS_SLOP) => Math.abs(dx) > slop && Math.abs(dx) > Math.abs(dy);

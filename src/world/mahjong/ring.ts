/** At or under this share of the turn (or the claim) left, the ring goes red and flashes (Daniel, 3 Dec 2026: "25% of your turn"). */
const RING_LOW = 0.25;

/** The share of the time left, 0 to 1. */
export const timeLeft = (deadline: number, now: number, total: number) => (total <= 0 ? 0 : Math.max(0, Math.min(1, (deadline - now) / total)));

export const ringLow = (left: number) => left <= RING_LOW;

/**
 * The ring's two halves, as turns of a half ring, clockwise from the top:
 * what's left runs from 12 o'clock round. The right half shows the first
 * 180°, the left half the rest. A half turned all the way out of its side
 * (-180°) shows nothing.
 */
export const ringHalves = (left: number) => {
  const angle = 360 * Math.max(0, Math.min(1, left));
  return { right: Math.min(angle, 180) - 180, left: Math.max(angle, 180) - 360 };
};

/** How big the ring is inside the wall's square of `wall` across (whose stacks are `thick` deep), and its line and number. */
export const ringSize = (wall: number, thick: number) => {
  const size = Math.max(24, Math.floor(wall - 2 * thick - 4));
  return { size, line: Math.max(3, Math.round(size * 0.1)), font: Math.max(10, Math.round(size * 0.4)) };
};

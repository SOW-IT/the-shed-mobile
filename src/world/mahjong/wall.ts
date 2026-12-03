/**
 * The wall in the middle of the table, as stacks: 136 tiles in four sides
 * of 17 stacks, two high. The dice break it (`breakAt` stacks along the
 * side of the seat they count to from the dealer); hands are dealt and
 * tiles drawn from the break onwards (the front), and a kong's replacement
 * comes from the other side of the break (the back).
 */

export const WALL_TILES = 136;
const STACKS_PER_SIDE = 17;
const STACKS = STACKS_PER_SIDE * 4;
/** Each hand's deal: 13 tiles to each seat and one more to the dealer. */
export const DEALT = 13 * 4 + 1;

/** A stack's place round the ring: `side` is the seat whose wall it is, `along` counts from that side's start. */
type StackSpot = { side: number; along: number };

/** The ring's stack where the live wall starts (the first stack after the break). */
const breakStack = (dealer: number, breakAt: number) => {
  const side = (dealer + Math.max(1, breakAt) - 1) % 4;
  // The full count along (spotOf wraps it round the ring): dice of 17 or 18 run past the end of that side.
  return side * STACKS_PER_SIDE + breakAt;
};

const spotOf = (ring: number): StackSpot => {
  const k = ((ring % STACKS) + STACKS) % STACKS;
  return { side: Math.floor(k / STACKS_PER_SIDE), along: k % STACKS_PER_SIDE };
};

/** How many tiles have left the wall from the back: one replacement for each kong. */
export const backTaken = (kongs: number) => Math.max(0, kongs);

/** How many have left from the front: everything not left in the wall and not taken from the back. */
export const frontTaken = (wallLeft: number, kongs: number) => Math.max(0, WALL_TILES - wallLeft - backTaken(kongs));

/**
 * Every stack round the ring and how many tiles are still on it (0, 1 or
 * 2), given how many have gone from the front and from the back.
 */
export const wallStacks = ({ dealer, breakAt, front, back }: { dealer: number; breakAt: number; front: number; back: number }) => {
  const start = breakStack(dealer, breakAt);
  return Array.from({ length: STACKS }, (_, j) => {
    // j counts stacks from the break along the front; the back counts the other way from the stack before it.
    const fromFront = Math.min(2, Math.max(0, front - 2 * j));
    const fromBack = Math.min(2, Math.max(0, back - 2 * (STACKS - 1 - j)));
    return { ...spotOf(start + j), key: start + j, left: Math.max(0, 2 - fromFront - fromBack) };
  });
};

/** The stack the `n`th tile from the front (counting from 0) came off: where a draw is taken from. */
export const frontSpot = ({ dealer, breakAt, n }: { dealer: number; breakAt: number; n: number }) => spotOf(breakStack(dealer, breakAt) + Math.floor(Math.max(0, n) / 2));

/**
 * Where a stack sits in a square wall `size` across, seen from `viewer`'s
 * seat: your side along the bottom, the next seat's up the right, across
 * along the top, the last down the left, each running anticlockwise. The
 * box is the stack's own, its long side along the wall.
 */
/** How deep the wall's stacks are on a wall `size` across: what's inside is the turn's ring (TurnRing). */
export const wallThick = (size: number) => Math.max(3, Math.round(size * 0.09));

export const stackBox = (spot: StackSpot, viewer: number, size: number) => {
  const thick = wallThick(size);
  const long = (size - 2 * thick) / STACKS_PER_SIDE;
  const at = thick + spot.along * long;
  const place = (spot.side - viewer + 4) % 4;
  if (place === 0) return { x: at, y: size - thick, width: long, height: thick };
  if (place === 1) return { x: size - thick, y: size - at - long, width: thick, height: long };
  if (place === 2) return { x: size - at - long, y: 0, width: long, height: thick };
  return { x: 0, y: at, width: thick, height: long };
};

/** Where a stack's middle is, from the wall's middle. */
export const stackOffset = (spot: StackSpot, viewer: number, size: number) => {
  const box = stackBox(spot, viewer, size);
  return { x: box.x + box.width / 2 - size / 2, y: box.y + box.height / 2 - size / 2 };
};

/**
 * The deal, as packets: three rounds of four tiles to each seat from the
 * dealer round, then one each, and the dealer's extra. Each packet has
 * the share of the deal's time it starts at (0 to 1).
 */
export const dealPackets = (dealer: number) => {
  const packets: { seat: number; tiles: number; at: number; first: number }[] = [];
  let first = 0;
  const push = (seat: number, tiles: number) => {
    packets.push({ seat, tiles, at: 0, first });
    first += tiles;
  };
  for (let round = 0; round < 3; round++) for (let i = 0; i < 4; i++) push((dealer + i) % 4, 4);
  for (let i = 0; i < 4; i++) push((dealer + i) % 4, 1);
  push(dealer, 1);
  return packets.map((p, i) => ({ ...p, at: i / packets.length }));
};

/** How many tiles have left the wall `share` of the way through the deal. */
export const dealtSoFar = (dealer: number, share: number) => {
  if (share <= 0) return 0;
  if (share >= 1) return DEALT;
  return dealPackets(dealer)
    .filter((p) => p.at <= share)
    .reduce((n, p) => n + p.tiles, 0);
};

// Memory Match on the cafe tables: twelve pairs of pictures dealt face down
// in a grid four wide and six deep. On your turn you turn over two cards; a
// pair stays up, scores, and you go again, and two that differ turn back and
// the turn passes. Most pairs wins.
//
// The layout (which picture is where) never leaves the server: the board a
// client sees only carries the cards that are face up. Pure functions, shared
// by the server and the offline game.

export const MEMORY_COLS = 4;
export const MEMORY_ROWS = 6;
export const MEMORY_CARDS = MEMORY_COLS * MEMORY_ROWS;
const MEMORY_PAIRS = MEMORY_CARDS / 2;

/** The pictures, from the Garden and the World; card value n shows MEMORY_PICTURES[n - 1]. */
export const MEMORY_PICTURES = [
  { emoji: "🌻", name: "Sunflower" },
  { emoji: "🍅", name: "Tomato" },
  { emoji: "🥕", name: "Carrot" },
  { emoji: "🍓", name: "Strawberry" },
  { emoji: "🌽", name: "Corn" },
  { emoji: "🐝", name: "Bee" },
  { emoji: "🦋", name: "Butterfly" },
  { emoji: "🐌", name: "Snail" },
  { emoji: "☕", name: "Coffee" },
  { emoji: "🥐", name: "Croissant" },
  { emoji: "🌳", name: "Tree" },
  { emoji: "🐔", name: "Chicken" },
] as const;

type Mark = 1 | 2;
const other = (mark: Mark): Mark => (mark === 1 ? 2 : 1);

/** A new deal: each picture twice, shuffled (Fisher-Yates). */
export const dealMemory = (random: () => number = Math.random) => {
  const cards = Array.from({ length: MEMORY_CARDS }, (_, i) => (i % MEMORY_PAIRS) + 1);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
};

/** What a player sees at the start: every card face down. */
export const memoryStart = () => Array.from({ length: MEMORY_CARDS }, () => 0);

export const isLayout = (layout: readonly number[] | undefined): layout is readonly number[] =>
  layout !== undefined && layout.length === MEMORY_CARDS && layout.every((card) => Number.isInteger(card) && card >= 1 && card <= MEMORY_PAIRS);

/**
 * The card turned over this turn and still waiting for its partner, or null.
 * `cells` holds the picture of every face-up card; `owners` who took each
 * matched card (0 for none), so a face-up card nobody owns is the open one.
 */
export const openCard = (cells: readonly number[], owners: readonly number[]) => {
  const at = cells.findIndex((card, i) => card !== 0 && (owners[i] ?? 0) === 0);
  return at === -1 ? null : at;
};

export const faceDown = (cells: readonly number[]) => cells.flatMap((card, i) => (card === 0 ? [i] : []));

/** Pairs a player has taken: the score beside their name. */
export const pairsOf = (owners: readonly number[], mark: Mark) => owners.filter((owner) => owner === mark).length / 2;

type MemoryFlip = {
  cells: number[];
  owners: number[];
  /** Who turns over the next card. */
  next: Mark;
  /** Set on a turn's second card: the two cards, and the pictures on them (a pair, or two that turned back). */
  pair?: { cards: [number, number]; faces: [number, number]; matched: boolean };
  /** Set when the last pair is taken: most pairs, or 0 for a draw. */
  winner?: Mark | 0;
};

/** Turns over `card` for `mark`, or null when it's face up already, off the grid, or the layout is wrong. */
export const flipMemory = (cells: readonly number[], owners: readonly number[], layout: readonly number[], card: number, mark: Mark): MemoryFlip | null => {
  if (!isLayout(layout) || cells.length !== MEMORY_CARDS || !Number.isInteger(card) || card < 0 || card >= MEMORY_CARDS || cells[card] !== 0) return null;
  const nextOwners = owners.length === MEMORY_CARDS ? [...owners] : memoryStart();
  const open = openCard(cells, nextOwners);
  const nextCells = [...cells];
  nextCells[card] = layout[card];
  if (open === null) return { cells: nextCells, owners: nextOwners, next: mark };
  const faces: [number, number] = [layout[open], layout[card]];
  const matched = faces[0] === faces[1];
  const pair = { cards: [open, card] as [number, number], faces, matched };
  if (!matched) {
    nextCells[open] = 0;
    nextCells[card] = 0;
    return { cells: nextCells, owners: nextOwners, next: other(mark), pair };
  }
  nextOwners[open] = mark;
  nextOwners[card] = mark;
  if (nextOwners.some((owner) => owner === 0)) return { cells: nextCells, owners: nextOwners, next: mark, pair };
  const mine = pairsOf(nextOwners, mark);
  const theirs = pairsOf(nextOwners, other(mark));
  return { cells: nextCells, owners: nextOwners, next: other(mark), pair, winner: mine === theirs ? 0 : mine > theirs ? mark : other(mark) };
};

/** How likely the bot is to remember each card it has seen, each time it picks: a fair memory, not a perfect one. */
export const MEMORY_BOT_RECALL = 0.6;

const pickOf = <T>(list: readonly T[], random: () => number) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/**
 * What a player could have seen so far: the picture last shown on each card
 * (face up now, or turned back after a mismatch), or 0 for never shown.
 */
export const rememberFlip = (seen: readonly number[] | undefined, board: { cells: readonly number[]; last?: number; flipped?: readonly number[]; faces?: readonly number[] }) => {
  const next = seen?.length === MEMORY_CARDS ? [...seen] : memoryStart();
  if (board.flipped && board.faces) board.flipped.forEach((card, i) => (next[card] = board.faces![i]));
  else if (board.last !== undefined && board.cells[board.last]) next[board.last] = board.cells[board.last];
  return next;
};

/**
 * The bot's card. It recalls each face-down card it has seen only now and
 * then (MEMORY_BOT_RECALL), so it misses pairs a sharp player wouldn't.
 * First card: a pair it remembers both halves of, else a card nobody has
 * turned yet. Second card: the partner of the first if it remembers where it
 * is, else a fresh card. Null when nothing is face down.
 */
export const memoryBotMove = (cells: readonly number[], owners: readonly number[], seen: readonly number[] | undefined, random: () => number = Math.random): number | null => {
  const down = faceDown(cells);
  if (down.length === 0) return null;
  const known = seen?.length === MEMORY_CARDS ? seen : memoryStart();
  const recalled = down.filter((card) => known[card] !== 0 && random() < MEMORY_BOT_RECALL);
  const fresh = down.filter((card) => known[card] === 0);
  const open = openCard(cells, owners);
  if (open === null) {
    const pair = recalled.find((card) => recalled.some((other) => other !== card && known[other] === known[card]));
    if (pair !== undefined) return pair;
  } else {
    const partner = recalled.find((card) => known[card] === cells[open]);
    if (partner !== undefined) return partner;
  }
  return pickOf(fresh.length > 0 ? fresh : down, random);
};

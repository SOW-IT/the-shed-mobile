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

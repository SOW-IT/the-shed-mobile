// Tac (its id is `stones`) on the café tables: lay a path of your stones from one side
// of a five by five garden to the other. A stone lies flat (part of a path) or
// stands up (blocks, and is part of no path), and each player has one capstone
// (part of a path, and nothing goes on top of it). Stacks of stones move in a
// straight line, dropping some on each square they cross. Pure functions,
// shared by the server and the offline game.

import type { Side } from "./cafeGames";

export const STONES_SIZE = 5;
export const STONES_SQUARES = STONES_SIZE * STONES_SIZE;
export const STONES_EACH = 21;
/** The most pieces that can be picked up at once. */
const STONES_CARRY = 5;
/**
 * After this many moves in a row with nothing placed (either player's), the
 * game stops and is counted, so shuffling stacks can't go on for ever.
 */
export const STONES_QUIET_LIMIT = 30;

export type StoneMark = 1 | 2;
const otherMark = (mark: StoneMark): StoneMark => (mark === 1 ? 2 : 1);

export const STONE_KINDS = ["flat", "standing", "cap"] as const;
export type StoneKind = (typeof STONE_KINDS)[number];

/** What's on a square: whose each piece is, from the bottom up, and what the top one is (all those under it lie flat). */
export type StoneStack = { owners: readonly StoneMark[]; top: StoneKind };
const EMPTY: StoneStack = { owners: [], top: "flat" };

// A square is saved as one number, so the board stays a list of numbers like
// every other café game's: a 1, then a binary digit per piece from the bottom
// up, then two more for the top piece's kind. The tallest stack there can be
// (42 stones and a capstone) is 46 digits, which a number holds exactly.
export const packStack = ({ owners, top }: StoneStack) =>
  owners.length === 0 ? 0 : owners.reduce<number>((bits, owner) => bits * 2 + owner - 1, 1) * 4 + STONE_KINDS.indexOf(top);

export const stackOf = (cell: number): StoneStack => {
  if (cell === 0) return EMPTY;
  const owners: StoneMark[] = [];
  for (let bits = Math.floor(cell / 4); bits > 1; bits = Math.floor(bits / 2)) owners.push(bits % 2 === 0 ? 1 : 2);
  return { owners: owners.reverse(), top: STONE_KINDS[cell % 4] };
};

/** The colour of a player's stones. */
export const stoneColour = (side: Side) => (side === "a" ? "clay" : "slate");

/** Who a stack belongs to: whoever's piece is on top. */
export const ownerOf = (stack: StoneStack): StoneMark | undefined => stack.owners[stack.owners.length - 1];

type StonesLeft = { stones: number; cap: number };

const leftOf = (stacks: readonly StoneStack[], mark: StoneMark): StonesLeft => {
  let placed = 0;
  let cap = 1;
  for (const stack of stacks) {
    for (const owner of stack.owners) if (owner === mark) placed++;
    if (stack.top === "cap" && ownerOf(stack) === mark) cap = 0;
  }
  return { stones: STONES_EACH - (placed - (1 - cap)), cap };
};

/**
 * The opening: on each player's first turn they place one of the other
 * player's stones, flat, on an empty square, and may do nothing else. It's an
 * opening turn while the other player has no stone on the board: pieces are
 * never taken off, so after both openings it never is again. A game begun
 * before this rule, whose first player placed their own stone, has no opening
 * left for the second player and carries on as it was.
 */
const opensOf = (stacks: readonly StoneStack[], mark: StoneMark) => !stacks.some((stack) => stack.owners.includes(otherMark(mark)));

/** Whether `mark`'s move is an opening one: a flat stone of the other player's, on an empty square. */
export const stonesOpening = (cells: readonly number[], mark: StoneMark) => opensOf(cells.map(stackOf), mark);

/** Whose stone `mark` places this turn. */
export const stonePlacedFor = (cells: readonly number[], mark: StoneMark): StoneMark => (stonesOpening(cells, mark) ? otherMark(mark) : mark);

/** The pieces a player has yet to place. */
export const stonesLeft = (cells: readonly number[], mark: StoneMark) => leftOf(cells.map(stackOf), mark);

/** The flat stones each player has on top, which settle a game with no path. */
export const flatsOnTop = (cells: readonly number[], mark: StoneMark) =>
  cells.filter((cell) => {
    const stack = stackOf(cell);
    return stack.top === "flat" && ownerOf(stack) === mark;
  }).length;

// Away from the viewer, right, toward the viewer, left.
export const STONE_DIRECTIONS = [0, 1, 2, 3] as const;
export type StoneDirection = (typeof STONE_DIRECTIONS)[number];
const STEPS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** The next square along, or null off the board. */
export const stepFrom = (square: number, direction: StoneDirection): number | null => {
  const x = (square % STONES_SIZE) + STEPS[direction][0];
  const y = Math.floor(square / STONES_SIZE) + STEPS[direction][1];
  return x < 0 || y < 0 || x >= STONES_SIZE || y >= STONES_SIZE ? null : y * STONES_SIZE + x;
};

// Each square's neighbours, worked out once: the bot looks them up thousands of times a go.
const BESIDE: readonly (readonly number[])[] = Array.from({ length: STONES_SQUARES }, (_, square) =>
  STONE_DIRECTIONS.flatMap((direction) => stepFrom(square, direction) ?? [])
);

/** Placing a piece on an empty square, or moving a stack: `drops` is how many stay on each square it crosses, nearest first. */
type StoneMove = { type: "place"; square: number; kind: StoneKind } | { type: "slide"; from: number; direction: StoneDirection; drops: readonly number[] };

// A move is sent as one number, like every café game's. Placing: the square,
// plus 25 for a standing stone or 50 for a capstone. Moving a stack: from 75
// up, the square it leaves, its direction, and a base 6 digit for each drop.
const SLIDES_FROM = STONES_SQUARES * STONE_KINDS.length;
const MOST_DROPS = STONES_SIZE - 1;
const DROP_BASE = STONES_CARRY + 1;

export const packStoneMove = (move: StoneMove) =>
  move.type === "place"
    ? move.square + STONES_SQUARES * STONE_KINDS.indexOf(move.kind)
    : SLIDES_FROM + move.from + STONES_SQUARES * (move.direction + STONE_DIRECTIONS.length * move.drops.reduceRight((code, drop) => code * DROP_BASE + drop, 0));

/** Reads a move's number back; null when it isn't one (the rules still have to allow it). */
export const readStoneMove = (code: number): StoneMove | null => {
  if (!Number.isInteger(code) || code < 0) return null;
  if (code < SLIDES_FROM) return { type: "place", square: code % STONES_SQUARES, kind: STONE_KINDS[Math.floor(code / STONES_SQUARES)] };
  const rest = Math.floor((code - SLIDES_FROM) / STONES_SQUARES);
  const drops: number[] = [];
  for (let left = Math.floor(rest / STONE_DIRECTIONS.length); left > 0; left = Math.floor(left / DROP_BASE)) drops.push(left % DROP_BASE);
  if (drops.length === 0 || drops.length > MOST_DROPS || drops.includes(0)) return null;
  return { type: "slide", from: (code - SLIDES_FROM) % STONES_SQUARES, direction: STONE_DIRECTIONS[rest % STONE_DIRECTIONS.length], drops };
};

/** Whether a piece (or several) can land on `stack`: a standing stone only takes a capstone by itself, and a capstone nothing. */
const lands = (stack: StoneStack, held: number, top: StoneKind) => stack.top === "flat" || (stack.top === "standing" && held === 1 && top === "cap");

/** How many pieces can be picked up from a square. */
export const mostCarried = (stack: StoneStack) => Math.min(STONES_CARRY, stack.owners.length);

/**
 * The stacks after a slide, or null when it isn't allowed. Each square along
 * the way gets the bottom pieces of those still held.
 */
const slide = (stacks: readonly StoneStack[], { from, direction, drops }: Extract<StoneMove, { type: "slide" }>): StoneStack[] | null => {
  const source = stacks[from];
  let held = drops.reduce((sum, drop) => sum + drop, 0);
  if (held > mostCarried(source)) return null;
  const next = [...stacks];
  const keep = source.owners.length - held;
  next[from] = keep === 0 ? EMPTY : { owners: source.owners.slice(0, keep), top: "flat" };
  let at: number | null = from;
  let taken = keep;
  for (const drop of drops) {
    at = stepFrom(at, direction);
    if (at === null || !lands(stacks[at], held, source.top)) return null;
    held -= drop;
    next[at] = { owners: [...stacks[at].owners, ...source.owners.slice(taken, taken + drop)], top: held === 0 ? source.top : "flat" };
    taken += drop;
  }
  return next;
};

/** The board as `mark` sees it: the stacks, whether this is their opening turn, and the pieces left of whoever's stone they place. */
type Position = { stacks: readonly StoneStack[]; opening: boolean; left: StonesLeft };
const positionOf = (cells: readonly number[], mark: StoneMark): Position => {
  const stacks = cells.map(stackOf);
  const opening = opensOf(stacks, mark);
  return { stacks, opening, left: leftOf(stacks, opening ? otherMark(mark) : mark) };
};

const makeMove = ({ stacks, opening, left }: Position, mark: StoneMark, move: StoneMove): StoneStack[] | null => {
  if (move.type === "slide") return opening || ownerOf(stacks[move.from]) !== mark ? null : slide(stacks, move);
  if (stacks[move.square].owners.length > 0) return null;
  if (opening && move.kind !== "flat") return null;
  if ((move.kind === "cap" ? left.cap : left.stones) === 0) return null;
  const next = [...stacks];
  next[move.square] = { owners: [opening ? otherMark(mark) : mark], top: move.kind };
  return next;
};

/**
 * The squares of `mark`'s path across the garden, side to side or front to
 * back, taking the shortest there is; null when there isn't one.
 */
const pathOf = (stacks: readonly StoneStack[], mark: StoneMark): number[] | null => {
  const counts = stacks.map((stack) => stack.top !== "standing" && ownerOf(stack) === mark);
  let best: number[] | null = null;
  for (const along of [(square: number) => square % STONES_SIZE, (square: number) => Math.floor(square / STONES_SIZE)]) {
    const cameFrom = new Map<number, number>();
    const queue = counts.flatMap((on, square) => (on && along(square) === 0 ? [square] : []));
    for (const square of queue) cameFrom.set(square, -1);
    for (const square of queue) {
      if (along(square) === STONES_SIZE - 1) {
        const path: number[] = [];
        for (let at = square; at !== -1; at = cameFrom.get(at) ?? -1) path.push(at);
        if (best === null || path.length < best.length) best = path.reverse();
        break;
      }
      for (const beside of BESIDE[square]) {
        if (!counts[beside] || cameFrom.has(beside)) continue;
        cameFrom.set(beside, square);
        queue.push(beside);
      }
    }
  }
  return best;
};

/** `mark`'s winning path, if there is one. */
export const stonePath = (cells: readonly number[], mark: StoneMark) => pathOf(cells.map(stackOf), mark);

type StonesWhy = "path" | "full" | "placed" | "quiet";
type StonesPlay = {
  cells: number[];
  /** Moves in a row with nothing placed. */
  quiet: number;
  /** Set when the game is over: who won (0 for a draw), and the winning path when there is one. */
  winner?: StoneMark | 0;
  path?: number[];
};

const isOut = ({ stones, cap }: StonesLeft) => stones + cap === 0;

/** Why a game with no path stops here, or null when it goes on. */
const stopped = (stacks: readonly StoneStack[], quiet: number): Exclude<StonesWhy, "path"> | null => {
  if (stacks.every((stack) => stack.owners.length > 0)) return "full";
  if (isOut(leftOf(stacks, 1)) || isOut(leftOf(stacks, 2))) return "placed";
  return quiet >= STONES_QUIET_LIMIT ? "quiet" : null;
};

/** Why a finished game ended. */
export const stonesWhy = (cells: readonly number[], line: readonly number[] | undefined, quiet = 0): StonesWhy | null =>
  line ? "path" : stopped(cells.map(stackOf), quiet);

/** Plays one move for `mark`; null when the rules don't allow it. */
export const playStones = (cells: readonly number[], quiet: number, code: number, mark: StoneMark): StonesPlay | null => {
  const move = cells.length === STONES_SQUARES ? readStoneMove(code) : null;
  const stacks = move && makeMove(positionOf(cells, mark), mark, move);
  if (!move || !stacks) return null;
  const next: StonesPlay = { cells: stacks.map(packStack), quiet: move.type === "place" ? 0 : quiet + 1 };
  // One move can finish a path for each of them: it's the mover's win.
  for (const who of [mark, otherMark(mark)]) {
    const path = pathOf(stacks, who);
    if (path) return { ...next, winner: who, path };
  }
  if (stopped(stacks, next.quiet) === null) return next;
  const lead = flatsOnTop(next.cells, 1) - flatsOnTop(next.cells, 2);
  return { ...next, winner: lead === 0 ? 0 : lead > 0 ? 1 : 2 };
};

/** Why a move was turned away, in words for the player. */
export const stonesRefusal = (cells: readonly number[], code: number, mark: StoneMark) => {
  const move = readStoneMove(code);
  if (!move) return "You can't go there.";
  if (stonesOpening(cells, mark)) {
    if (move.type === "slide") return "First, place a flat stone for the other player.";
    return cells[move.square] === 0 ? "Your first stone is the other player's, and it lies flat." : "You can't go there.";
  }
  if (move.type === "slide") return ownerOf(stackOf(cells[move.from])) === mark ? "That stack can't go there." : "That stack isn't yours.";
  return cells[move.square] === 0 ? "You have none of those left." : "You can't go there.";
};

// Every way of dropping `held` pieces over 1 to 4 squares, at least one on each.
const DROPS: readonly (readonly (readonly number[])[])[] = Array.from({ length: STONES_CARRY + 1 }, (_, held) => {
  const ways: number[][] = [];
  const add = (drops: number[], rest: number) => {
    if (rest === 0) ways.push(drops);
    else if (drops.length < MOST_DROPS) for (let drop = 1; drop <= rest; drop++) add([...drops, drop], rest - drop);
  };
  if (held > 0) add([], held);
  return ways;
});

/** How far pieces can go from `from`: the squares that take any number, and whether a capstone by itself can flatten the one after. */
const runFrom = (stacks: readonly StoneStack[], from: number, direction: StoneDirection) => {
  let open = 0;
  let at = stepFrom(from, direction);
  while (at !== null && stacks[at].top === "flat") {
    open++;
    at = stepFrom(at, direction);
  }
  return { open, wall: at !== null && stacks[at].top === "standing" };
};

type Slide = Extract<StoneMove, { type: "slide" }>;

const slidesOf = ({ stacks }: Pick<Position, "stacks">, mark: StoneMark): Slide[] => {
  const slides: Slide[] = [];
  stacks.forEach((stack, from) => {
    if (ownerOf(stack) !== mark) return;
    for (const direction of STONE_DIRECTIONS) {
      const { open, wall } = runFrom(stacks, from, direction);
      for (let held = 1; held <= mostCarried(stack); held++) {
        for (const drops of DROPS[held]) {
          const flattens = wall && stack.top === "cap" && drops.length === open + 1 && drops[open] === 1;
          if (drops.length <= open || flattens) slides.push({ type: "slide", from, direction, drops });
        }
      }
    }
  });
  return slides;
};

const placesOf = ({ stacks, opening, left }: Position): StoneMove[] => {
  const kinds: StoneKind[] = opening ? ["flat"] : [...(left.stones > 0 ? (["flat", "standing"] as const) : []), ...(left.cap > 0 ? (["cap"] as const) : [])];
  return stacks.flatMap((stack, square) => (stack.owners.length > 0 ? [] : kinds.map((kind) => ({ type: "place" as const, square, kind }))));
};

/** Every move `mark` has. There's always one: the game stops when the board is full or someone has placed every piece. */
export const stoneMoves = (cells: readonly number[], mark: StoneMark): number[] => {
  const at = positionOf(cells, mark);
  return [...placesOf(at), ...(at.opening ? [] : slidesOf(at, mark))].map(packStoneMove);
};

// --- A move being made by hand, a tap at a time ---------------------------

/**
 * A stack part way through a move: `held` pieces are up, over the last square
 * of the path (or the one they came from). Each tap drops one, on the square
 * they're over or on the next one along.
 */
export type StoneCarry = { from: number; held: number; direction?: StoneDirection; drops: readonly number[] };

export const pickUp = (cells: readonly number[], from: number, held: number): StoneCarry | null =>
  held >= 1 && held <= mostCarried(stackOf(cells[from])) ? { from, held, drops: [] } : null;

/** The square the held pieces are over. */
const carryAt = ({ from, direction, drops }: StoneCarry) => {
  let at = from;
  for (let i = 0; direction !== undefined && i < drops.length; i++) at = stepFrom(at, direction) ?? at;
  return at;
};

/** The squares a tap can drop the next piece on, and which way each is. */
const dropSpots = (cells: readonly number[], carry: StoneCarry): { square: number; direction: StoneDirection; next: boolean }[] => {
  const { from, held, direction, drops } = carry;
  if (held === 0) return [];
  const { top } = stackOf(cells[from]);
  const at = carryAt(carry);
  const ahead = STONE_DIRECTIONS.filter((way) => direction === undefined || way === direction).flatMap((way) => {
    const square = stepFrom(at, way);
    return square !== null && lands(stackOf(cells[square]), held, top) ? [{ square, direction: way, next: true }] : [];
  });
  return direction === undefined || drops.length === 0 ? ahead : [{ square: at, direction, next: false }, ...ahead];
};

export const carrySquares = (cells: readonly number[], carry: StoneCarry) => dropSpots(cells, carry).map(({ square }) => square);

/** Drops one piece on `square`; null when it can't go there. */
export const dropOn = (cells: readonly number[], carry: StoneCarry, square: number): StoneCarry | null => {
  const spot = dropSpots(cells, carry).find((each) => each.square === square);
  if (!spot) return null;
  const drops = spot.next ? [...carry.drops, 1] : [...carry.drops.slice(0, -1), carry.drops[carry.drops.length - 1] + 1];
  return { ...carry, held: carry.held - 1, direction: spot.direction, drops };
};

/** The whole move, with any pieces still held dropped where they are; null until the first has been dropped. */
export const finishCarry = ({ from, held, direction, drops }: StoneCarry): number | null =>
  direction === undefined || drops.length === 0 ? null : packStoneMove({ type: "slide", from, direction, drops: [...drops.slice(0, -1), drops[drops.length - 1] + held] });

/** The board part way through a carry: what's on the squares, and the pieces still up. */
export const carryBoard = (cells: readonly number[], carry: StoneCarry): { cells: number[]; held: StoneStack; at: number } => {
  const source = stackOf(cells[carry.from]);
  const next = [...cells];
  const up = carry.held + carry.drops.reduce((sum, drop) => sum + drop, 0);
  let taken = source.owners.length - up;
  next[carry.from] = packStack({ owners: source.owners.slice(0, taken), top: "flat" });
  let at = carry.from;
  carry.drops.forEach((drop, i) => {
    at = carryAt({ ...carry, drops: carry.drops.slice(0, i + 1) });
    const landed = source.owners.slice(taken, taken + drop);
    taken += drop;
    next[at] = packStack({ owners: [...stackOf(cells[at]).owners, ...landed], top: taken === source.owners.length ? source.top : "flat" });
  });
  return { cells: next, held: { owners: source.owners.slice(taken), top: source.top }, at };
};

/** A slide already made, as the carries to show on the way to it: the pieces picked up, then over each square but the last. Empty for a piece placed. */
export const carriesOf = (code: number): StoneCarry[] => {
  const move = readStoneMove(code);
  if (move?.type !== "slide") return [];
  const { from, direction, drops } = move;
  const all = drops.reduce((sum, drop) => sum + drop, 0);
  return drops.map((_, i) => {
    const done = drops.slice(0, i);
    return { from, held: all - done.reduce((sum, drop) => sum + drop, 0), drops: done, ...(i > 0 ? { direction } : {}) };
  });
};

/** The square a move ends on. */
export const moveEnds = (code: number) => {
  const move = readStoneMove(code);
  if (!move) return undefined;
  return move.type === "place" ? move.square : carryAt({ ...move, held: 0 });
};

// --- Bot ------------------------------------------------------------------

/** How often the bot makes do with one of its next best moves. */
const STONES_BOT_SLIP = 0.18;
/** How often it doesn't see that a stack could be moved to finish the other player's path (it always sees one stone filling a gap). */
const STONES_BOT_BLIND = 0.2;
/** How many of its best moves it checks for a path in one by the other player. */
const CHECKED = 12;
const FAR = 9;

/** The fewest more squares `mark` needs for a path: 0 is a path, 1 is one stone away. Standing stones and the other's capstone are in the way. */
const squaresShort = (stacks: readonly StoneStack[], mark: StoneMark) => {
  const cost = stacks.map((stack) => {
    if (stack.owners.length === 0) return 1;
    if (stack.top === "standing") return FAR;
    if (ownerOf(stack) === mark) return 0;
    return stack.top === "cap" ? FAR : 2;
  });
  let best = FAR;
  for (const across of [true, false]) {
    const far = cost.map(() => Infinity);
    const start = (i: number) => (across ? i * STONES_SIZE : i);
    const end = (i: number) => (across ? i * STONES_SIZE + STONES_SIZE - 1 : STONES_SQUARES - STONES_SIZE + i);
    const queue: number[] = [];
    for (let i = 0; i < STONES_SIZE; i++) {
      far[start(i)] = cost[start(i)];
      queue.push(start(i));
    }
    for (let i = 0; i < queue.length; i++) {
      const square = queue[i];
      for (const beside of BESIDE[square]) {
        const through = far[square] + cost[beside];
        if (through < far[beside] && through < best) {
          far[beside] = through;
          queue.push(beside);
        }
      }
    }
    for (let i = 0; i < STONES_SIZE; i++) best = Math.min(best, far[end(i)]);
  }
  return best;
};

const NEAR = [1000, 60, 22, 9, 3, 0];
const closeness = (short: number) => NEAR[Math.min(short, NEAR.length - 1)];

/** How good a position is for `mark`, who has just moved: nearer a path than the other player, with more flat stones on top. */
const worth = (stacks: readonly StoneStack[], mark: StoneMark) => {
  let score = closeness(squaresShort(stacks, mark)) - 1.3 * closeness(squaresShort(stacks, otherMark(mark)));
  stacks.forEach((stack, square) => {
    const owner = ownerOf(stack);
    if (owner === undefined) return;
    const middle = 4 - Math.abs((square % STONES_SIZE) - 2) - Math.abs(Math.floor(square / STONES_SIZE) - 2);
    const held = stack.owners.filter((each) => each === owner).length - 1;
    const value = (stack.top === "flat" ? 3 : stack.top === "cap" ? 1.4 : 0.8) + middle * 0.35 + Math.min(4, held) * 0.6 + Math.min(4, stack.owners.length - 1 - held) * 0.4;
    score += owner === mark ? value : -value;
  });
  return score;
};

/** Whether `mark` could finish a path with the next move by moving a stack. */
const slideWins = (at: Pick<Position, "stacks">, mark: StoneMark) =>
  slidesOf(at, mark).some((move) => {
    const stacks = slide(at.stacks, move);
    return stacks !== null && pathOf(stacks, mark) !== null;
  });

const pickOf = <T>(list: readonly T[], random: () => number) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/**
 * Bot's move: a path if it can finish one, else its best move that doesn't
 * let the other player finish theirs. It looks one move ahead, settles for a
 * lesser move now and then, and can miss that a stack is about to be moved
 * into a path, so it can be beaten. Null when it has no move.
 */
export const stonesBotMove = (cells: readonly number[], mark: StoneMark, random: () => number = Math.random): number | null => {
  const at = positionOf(cells, mark);
  const other = otherMark(mark);
  const scored = [...placesOf(at), ...(at.opening ? [] : slidesOf(at, mark))].flatMap((move) => {
    const stacks = makeMove(at, mark, move);
    return stacks ? [{ move, stacks, score: worth(stacks, mark) + random() }] : [];
  });
  if (scored.length === 0) return null;
  const win = scored.find(({ stacks }) => squaresShort(stacks, mark) === 0);
  if (win) return packStoneMove(win.move);
  scored.sort((p, q) => q.score - p.score);
  const blind = random() < STONES_BOT_BLIND;
  const safe: StoneMove[] = [];
  for (const { move, stacks } of scored.slice(0, CHECKED)) {
    if (squaresShort(stacks, other) <= 1) continue;
    if (!blind && slideWins({ stacks }, other)) continue;
    safe.push(move);
    if (safe.length === 3) break;
  }
  const choices = safe.length > 0 ? safe : [scored[0].move];
  return packStoneMove(choices.length > 1 && random() < STONES_BOT_SLIP ? pickOf(choices.slice(1), random) : choices[0]);
};

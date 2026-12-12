import { alikeMoves, ALIKE_SQUARES, playAlike } from "./cafeAlike";
import { faceDown, flipMemory, MEMORY_CARDS, memoryStart, openCard, pairsOf } from "./cafeMemory";
import { legalPits, mancalaStart, ownsPit, playMancala, storeCount } from "./cafeMancala";
import { playStones, STONES_SQUARES, stoneMoves, stonesRefusal } from "./cafeStones";
import { discCount, legalMoves, playReversi, REVERSI_SIZE, reversiStart } from "./cafeReversi";
import { SEATS } from "./world";

export const CAFE_GAMES = {
  fourInARow: { label: "Four in a Row", icon: "🔴" },
  ticTacToe: { label: "Tic-tac-toe", icon: "⭕" },
  dotsAndBoxes: { label: "Dots and Boxes", icon: "🔲" },
  fiveInARow: { label: "Five in a Row", icon: "⚫" },
  reversi: { label: "Reversi", icon: "⚪" },
  mancala: { label: "Mancala", icon: "🪨" },
  memoryMatch: { label: "Memory Match", icon: "🃏" },
  alike: { label: "Quarti", icon: "🟤" },
  stones: { label: "Tac", icon: "👣" },
} as const;
export type CafeGameKind = keyof typeof CAFE_GAMES;
export const CAFE_GAME_ORDER: readonly CafeGameKind[] = ["fourInARow", "ticTacToe", "dotsAndBoxes", "fiveInARow", "reversi", "mancala", "memoryMatch", "alike", "stones"];
export const isCafeGameKind = (value: unknown): value is CafeGameKind => typeof value === "string" && Object.hasOwn(CAFE_GAMES, value);
/** The games every released app can draw. A later one is only started with someone whose app says it can play it. */
const CAFE_FIRST_GAMES: readonly string[] = ["fourInARow", "ticTacToe", "dotsAndBoxes", "fiveInARow", "reversi", "mancala", "memoryMatch"];
/** Whether an app can play `kind`: `plays` is the games it says it has (an older app says nothing). */
export const appPlays = (kind: string, plays: readonly string[] | undefined) => CAFE_FIRST_GAMES.includes(kind) || (plays?.includes(kind) ?? false);
export const CAFE_PLACE = "cafe";

export const CAFE_TURN_MS = 60_000;
export const CAFE_CHALLENGE_MS = 30_000;
export const CAFE_AWAY_GRACE_MS = 20_000;
export const CAFE_QUIET_MS = 5 * 60_000;
export const CAFE_KEEP_MS = 2 * 60_000;
export const CAFE_WATCH_TOUCH_MS = 20_000;
export const CAFE_WATCH_WRITE_MS = CAFE_WATCH_TOUCH_MS / 2;
export const CAFE_WATCH_TTL_MS = 60_000;
const CAFE_MISSES_TO_LOSE = 2;

export type Side = "a" | "b";
export type Winner = Side | "draw";
export const otherSide = (side: Side): Side => (side === "a" ? "b" : "a");
const markOf = (side: Side) => (side === "a" ? 1 : 2);

export type CafeBoard = {
  cells: number[];
  boxes: number[];
  turn: Side;
  missed: { a: number; b: number };
  last?: number;
  line?: number[];
  /** Reversi: the discs the last move turned over. */
  flipped?: number[];
  /** Reversi: who had no move after the last one, so the other went again. */
  passed?: Side;
  /** Mancala and Tac: the cells before the last move, so it can be shown again a step at a time. */
  before?: number[];
  /** Memory Match: the pictures on the two cards in `flipped` (a pair, or two that turned back). */
  faces?: number[];
  /** Quarti: the piece in hand, for the player whose turn it is to place. None while they have one to pick. */
  hand?: number;
  /** Tac: moves in a row with nothing placed. Too many and the game stops and is counted. */
  quiet?: number;
};

const GRIDS = {
  fourInARow: { width: 7, height: 6, need: 4 },
  ticTacToe: { width: 3, height: 3, need: 3 },
  fiveInARow: { width: 13, height: 13, need: 5 },
} as const;
type GridKind = keyof typeof GRIDS;
export const gridOf = (kind: GridKind) => GRIDS[kind];

export const DOTS_BOXES = 4;
const H_LINES = (DOTS_BOXES + 1) * DOTS_BOXES;
export const DOTS_LINES = H_LINES * 2;

export const dotLine = (index: number) =>
  index < H_LINES
    ? { dir: "h" as const, row: Math.floor(index / DOTS_BOXES), col: index % DOTS_BOXES }
    : { dir: "v" as const, row: Math.floor((index - H_LINES) / (DOTS_BOXES + 1)), col: (index - H_LINES) % (DOTS_BOXES + 1) };

export const boxEdges = (box: number) => {
  const row = Math.floor(box / DOTS_BOXES);
  const col = box % DOTS_BOXES;
  return [row * DOTS_BOXES + col, (row + 1) * DOTS_BOXES + col, H_LINES + row * (DOTS_BOXES + 1) + col, H_LINES + row * (DOTS_BOXES + 1) + col + 1];
};

const boxesBeside = (line: number) => {
  const { dir, row, col } = dotLine(line);
  const near: number[] = [];
  if (dir === "h") {
    if (row > 0) near.push((row - 1) * DOTS_BOXES + col);
    if (row < DOTS_BOXES) near.push(row * DOTS_BOXES + col);
  } else {
    if (col > 0) near.push(row * DOTS_BOXES + col - 1);
    if (col < DOTS_BOXES) near.push(row * DOTS_BOXES + col);
  }
  return near;
};

const cellsOf = (kind: CafeGameKind) =>
  kind === "alike" || kind === "stones" ? Array.from({ length: kind === "alike" ? ALIKE_SQUARES : STONES_SQUARES }, () => 0) : kind === "reversi" ? reversiStart() : kind === "mancala" ? mancalaStart() : kind === "memoryMatch" ? memoryStart() : Array.from({ length: kind === "dotsAndBoxes" ? DOTS_LINES : GRIDS[kind].width * GRIDS[kind].height }, () => 0);

export const newBoard = (kind: CafeGameKind): CafeBoard => ({
  cells: cellsOf(kind),
  boxes: kind === "dotsAndBoxes" ? Array.from({ length: DOTS_BOXES * DOTS_BOXES }, () => 0) : kind === "memoryMatch" ? memoryStart() : [],
  turn: "a",
  missed: { a: 0, b: 0 },
});

const DIRECTIONS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
] as const;

export const lineThrough = (cells: readonly number[], width: number, height: number, index: number, need: number): number[] | null => {
  const mark = cells[index];
  if (!mark) return null;
  const x0 = index % width;
  const y0 = Math.floor(index / width);
  for (const [dx, dy] of DIRECTIONS) {
    const run = [index];
    for (const sign of [1, -1]) {
      let x = x0 + dx * sign;
      let y = y0 + dy * sign;
      while (x >= 0 && x < width && y >= 0 && y < height && cells[y * width + x] === mark) {
        run.push(y * width + x);
        x += dx * sign;
        y += dy * sign;
      }
    }
    if (run.length >= need) return run.sort((p, q) => p - q);
  }
  return null;
};

export const dropRow = (cells: readonly number[], column: number) => {
  const { width, height } = GRIDS.fourInARow;
  for (let row = height - 1; row >= 0; row--) if (cells[row * width + column] === 0) return row;
  return null;
};

type Refused = { ok: false; reason: string };
type Moved = { ok: true; board: CafeBoard; winner?: Winner };
export type MoveResult = Refused | Moved;

const refuse = (reason: string): Refused => ({ ok: false, reason });
const full = (cells: readonly number[]) => cells.every((cell) => cell !== 0);
const fresh = (board: CafeBoard, side: Side) => ({ ...board, missed: { ...board.missed, [side]: 0 } });

const placeOnGrid = (kind: GridKind, board: CafeBoard, side: Side, index: number): Moved => {
  const { width, height, need } = GRIDS[kind];
  const cells = [...board.cells];
  cells[index] = markOf(side);
  const line = lineThrough(cells, width, height, index, need);
  const next = { ...fresh(board, side), cells, last: index, turn: otherSide(side) };
  if (line) return { ok: true, board: { ...next, line }, winner: side };
  if (full(cells)) return { ok: true, board: next, winner: "draw" };
  return { ok: true, board: next };
};

export const boxesWon = (boxes: readonly number[], side: Side) => boxes.filter((box) => box === markOf(side)).length;

const boxesWinner = (boxes: readonly number[]): Winner => {
  const a = boxesWon(boxes, "a");
  const b = boxesWon(boxes, "b");
  return a > b ? "a" : b > a ? "b" : "draw";
};

const drawLine = (board: CafeBoard, side: Side, index: number): Moved => {
  const cells = [...board.cells];
  cells[index] = markOf(side);
  const boxes = [...board.boxes];
  let claimed = 0;
  for (const box of boxesBeside(index)) {
    if (boxes[box] === 0 && boxEdges(box).every((edge) => cells[edge] !== 0)) {
      boxes[box] = markOf(side);
      claimed++;
    }
  }
  const next = { ...fresh(board, side), cells, boxes, last: index, turn: claimed > 0 ? side : otherSide(side) };
  if (!full(cells)) return { ok: true, board: next };
  return { ok: true, board: next, winner: boxesWinner(boxes) };
};

const sideOfMark = (mark: number): Side => (mark === 1 ? "a" : "b");

const playDisc = (board: CafeBoard, side: Side, move: number): MoveResult => {
  const played = playReversi(board.cells, move, markOf(side));
  if (!played) return refuse(board.cells[move] === 0 ? "That doesn't turn any over." : "You can't go there.");
  const { missed } = fresh(board, side);
  const next: CafeBoard = {
    cells: played.cells,
    boxes: board.boxes,
    turn: sideOfMark(played.next),
    missed,
    last: move,
    flipped: played.flipped,
    ...(played.passed ? { passed: sideOfMark(played.passed) } : {}),
  };
  if (played.winner === undefined) return { ok: true, board: next };
  return { ok: true, board: next, winner: played.winner === 0 ? "draw" : sideOfMark(played.winner) };
};

const sow = (board: CafeBoard, side: Side, pit: number): MoveResult => {
  const played = playMancala(board.cells, pit, markOf(side));
  if (!played) return refuse(ownsPit(markOf(side), pit) ? "That pit's empty." : "That isn't your pit.");
  const { missed } = fresh(board, side);
  const next: CafeBoard = { cells: played.cells, boxes: board.boxes, turn: sideOfMark(played.next), missed, last: pit, before: [...board.cells] };
  if (played.winner === undefined) return { ok: true, board: next };
  return { ok: true, board: next, winner: played.winner === 0 ? "draw" : sideOfMark(played.winner) };
};

// Memory Match: `cells` holds the face-up pictures and `boxes` who took each
// matched card. The layout comes from the server (or the offline game), never
// from the board.
const flipCard = (board: CafeBoard, side: Side, card: number, layout: readonly number[] | undefined): MoveResult => {
  if (layout === undefined) return refuse("Those cards aren't dealt.");
  if (card >= MEMORY_CARDS) return refuse("You can't go there.");
  const flipped = flipMemory(board.cells, board.boxes, layout, card, markOf(side));
  if (!flipped) return refuse(board.cells[card] === 0 ? "Those cards aren't dealt." : "That card's face up already.");
  const { missed } = fresh(board, side);
  const next: CafeBoard = {
    cells: flipped.cells,
    boxes: flipped.owners,
    turn: sideOfMark(flipped.next),
    missed,
    last: card,
    ...(flipped.pair ? { flipped: flipped.pair.cards, faces: flipped.pair.faces } : {}),
  };
  if (flipped.winner === undefined) return { ok: true, board: next };
  return { ok: true, board: next, winner: flipped.winner === 0 ? "draw" : sideOfMark(flipped.winner) };
};

// Quarti: `cells` holds the pieces and `hand` the one to be placed. A turn is
// placing that piece and then picking the other player's.
const alikeMove = (board: CafeBoard, side: Side, move: number): MoveResult => {
  const played = playAlike(board.cells, board.hand, move);
  if (!played) return refuse(board.hand === undefined ? "Pick a piece that's left." : "You can't go there.");
  const { missed } = fresh(board, side);
  const placed = board.hand !== undefined;
  const last = placed ? move : board.last;
  const next: CafeBoard = {
    cells: played.cells,
    boxes: board.boxes,
    turn: played.again ? side : otherSide(side),
    missed,
    ...(last !== undefined ? { last } : {}),
    ...(played.hand !== undefined ? { hand: played.hand } : {}),
    ...(played.line ? { line: played.line } : {}),
  };
  if (played.line) return { ok: true, board: next, winner: side };
  return played.draw ? { ok: true, board: next, winner: "draw" } : { ok: true, board: next };
};

// Tac: each of `cells` is a whole stack (cafeStones.ts), and `last`
// is the move itself, which says where each piece went.
const stonesMove = (board: CafeBoard, side: Side, move: number): MoveResult => {
  const played = playStones(board.cells, board.quiet ?? 0, move, markOf(side));
  if (!played) return refuse(stonesRefusal(board.cells, move, markOf(side)));
  const { missed } = fresh(board, side);
  const next: CafeBoard = {
    cells: played.cells,
    boxes: board.boxes,
    turn: otherSide(side),
    missed,
    last: move,
    before: [...board.cells],
    quiet: played.quiet,
    ...(played.path ? { line: played.path } : {}),
  };
  if (played.winner === undefined) return { ok: true, board: next };
  return { ok: true, board: next, winner: played.winner === 0 ? "draw" : sideOfMark(played.winner) };
};

/** The games whose turn is two moves on one clock: Memory Match's two cards, and Quarti's placing and picking. */
export const twoPartTurns = (kind: string) => kind === "memoryMatch" || kind === "alike";

/**
 * Part way through a turn of two moves, so its clock keeps running: Memory
 * Match's first card is up and waiting for the second, or Quarti's piece is
 * down and the other player's is still to be picked.
 */
export const halfTurn = (kind: string, board: Pick<CafeBoard, "cells" | "boxes" | "hand">) =>
  kind === "memoryMatch" ? openCard(board.cells, board.boxes) !== null : kind === "alike" && board.hand === undefined && board.cells.some((piece) => piece !== 0);

/** `layout` is Memory Match's deal, which only the server (or the offline game) holds. */
export const applyMove = (kind: CafeGameKind, board: CafeBoard, side: Side, move: number, layout?: readonly number[]): MoveResult => {
  if (board.turn !== side) return refuse("It's not your turn.");
  if (!Number.isInteger(move) || move < 0) return refuse("You can't go there.");
  if (kind === "memoryMatch") return flipCard(board, side, move, layout);
  if (kind === "alike") return alikeMove(board, side, move);
  if (kind === "stones") return stonesMove(board, side, move);
  if (kind === "mancala") return sow(board, side, move);
  if (kind === "reversi") return move < REVERSI_SIZE * REVERSI_SIZE ? playDisc(board, side, move) : refuse("You can't go there.");
  if (kind === "fourInARow") {
    if (move >= GRIDS.fourInARow.width) return refuse("You can't go there.");
    const row = dropRow(board.cells, move);
    if (row === null) return refuse("That column is full.");
    return placeOnGrid(kind, board, side, row * GRIDS.fourInARow.width + move);
  }
  if (move >= board.cells.length || board.cells[move] !== 0) return refuse("You can't go there.");
  if (kind === "dotsAndBoxes") return drawLine(board, side, move);
  return placeOnGrid(kind, board, side, move);
};

export const missTurn = (board: CafeBoard): { board: CafeBoard; lost: boolean } => {
  const side = board.turn;
  const missed = { ...board.missed, [side]: board.missed[side] + 1 };
  return { board: { ...board, missed, turn: otherSide(side) }, lost: missed[side] >= CAFE_MISSES_TO_LOSE };
};

const openLines = (board: CafeBoard) => board.cells.flatMap((cell, index) => (cell === 0 ? [index] : []));

type TimedOut = { board: CafeBoard; winner?: Winner; why: "played" | "timeout" };

const pickOf = <T>(list: readonly T[], random: () => number) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

// Reversi's clock plays a random legal square for that player. It always has
// one: a player with none is passed over as soon as the move before is made.
const timeOutReversi = (board: CafeBoard, random: () => number): TimedOut => {
  const side = board.turn;
  const open = legalMoves(board.cells, markOf(side));
  if (open.length === 0) return { board, winner: discWinner(board.cells), why: "played" };
  const played = playDisc(board, side, pickOf(open, random));
  if (!played.ok) return { board, winner: discWinner(board.cells), why: "played" };
  return { board: { ...played.board, missed: { ...board.missed, [side]: board.missed[side] + 1 } }, winner: played.winner, why: "played" };
};

// Mancala's clock sows a random pit of that player's that has stones. It
// always has one: the game ends as soon as either side is empty.
const timeOutMancala = (board: CafeBoard, random: () => number): TimedOut => {
  const side = board.turn;
  const open = legalPits(board.cells, markOf(side));
  if (open.length === 0) return { board, winner: storeWinner(board.cells), why: "played" };
  const played = sow(board, side, pickOf(open, random));
  if (!played.ok) return { board, winner: storeWinner(board.cells), why: "played" };
  return { board: { ...played.board, missed: { ...board.missed, [side]: board.missed[side] + 1 } }, winner: played.winner, why: "played" };
};

// Memory Match's clock turns over random face-down cards for that player:
// two, or one when the first is already up, and scores them as played cards.
const timeOutMemory = (board: CafeBoard, random: () => number, layout: readonly number[] | undefined): TimedOut => {
  const side = board.turn;
  let current = board;
  let winner: Winner | undefined;
  do {
    const open = faceDown(current.cells);
    if (open.length === 0) return { board: current, winner: pairWinner(current.boxes), why: "played" };
    const played = flipCard(current, side, pickOf(open, random), layout);
    if (!played.ok) return { board: current, winner: pairWinner(current.boxes), why: "played" };
    current = played.board;
    winner = played.winner;
  } while (winner === undefined && halfTurn("memoryMatch", current));
  return { board: { ...current, missed: { ...board.missed, [side]: board.missed[side] + 1 } }, winner, why: "played" };
};

// Quarti's clock makes random moves for that player: it places the piece in
// hand, and then, unless that ended the game, picks the other player's.
const timeOutAlike = (board: CafeBoard, random: () => number): TimedOut => {
  const side = board.turn;
  let current = board;
  let winner: Winner | undefined;
  do {
    const open = alikeMoves(current.cells, current.hand);
    const played = open.length > 0 ? alikeMove(current, side, pickOf(open, random)) : null;
    if (!played?.ok) return { board: current, winner: "draw", why: "played" };
    current = played.board;
    winner = played.winner;
  } while (winner === undefined && current.turn === side);
  return { board: { ...current, missed: { ...board.missed, [side]: board.missed[side] + 1 } }, winner, why: "played" };
};

// Tac's clock makes a random move for that player, placing or
// moving a stack. They always have one: the game stops when they wouldn't.
const timeOutStones = (board: CafeBoard, random: () => number): TimedOut => {
  const side = board.turn;
  const open = stoneMoves(board.cells, markOf(side));
  const played = open.length > 0 ? stonesMove(board, side, pickOf(open, random)) : null;
  if (!played?.ok) return { board, winner: "draw", why: "played" };
  return { board: { ...played.board, missed: { ...board.missed, [side]: board.missed[side] + 1 } }, winner: played.winner, why: "played" };
};

const pairWinner = (owners: readonly number[]): Winner => {
  const a = pairsOf(owners, 1);
  const b = pairsOf(owners, 2);
  return a > b ? "a" : b > a ? "b" : "draw";
};

const storeWinner = (cells: readonly number[]): Winner => {
  const a = storeCount(cells, 1);
  const b = storeCount(cells, 2);
  return a > b ? "a" : b > a ? "b" : "draw";
};

const discWinner = (cells: readonly number[]): Winner => {
  const a = discCount(cells, 1);
  const b = discCount(cells, 2);
  return a > b ? "a" : b > a ? "b" : "draw";
};

// When the clock runs out, Dots and Boxes draws a random free line for that
// player, and scores it like any other line, Reversi plays a random legal
// square, Mancala sows a random pit, Memory Match turns over random cards,
// Quarti places and picks at random, and Tac makes a random move;
// the other games pass the turn.
export const timeOut = (kind: CafeGameKind, board: CafeBoard, random: () => number = Math.random, layout?: readonly number[]): TimedOut => {
  if (kind === "memoryMatch") return timeOutMemory(board, random, layout);
  if (kind === "alike") return timeOutAlike(board, random);
  if (kind === "stones") return timeOutStones(board, random);
  if (kind === "reversi") return timeOutReversi(board, random);
  if (kind === "mancala") return timeOutMancala(board, random);
  if (kind !== "dotsAndBoxes") {
    const missed = missTurn(board);
    return missed.lost ? { board: missed.board, winner: missed.board.turn, why: "timeout" } : { board: missed.board, why: "timeout" };
  }
  const open = openLines(board);
  if (open.length === 0) return { board, winner: boxesWinner(board.boxes), why: "played" };
  const side = board.turn;
  const pick = pickOf(open, random);
  const drawn = drawLine(board, side, pick);
  return { board: { ...drawn.board, missed: { ...board.missed, [side]: board.missed[side] + 1 } }, winner: drawn.winner, why: "played" };
};

/** The running score a game shows beside each name (boxes, discs, stones in the store), or null for a game without one. */
export const cafeScore = (kind: CafeGameKind, board: Pick<CafeBoard, "cells" | "boxes">, side: Side): number | null => {
  if (kind === "dotsAndBoxes") return boxesWon(board.boxes, side);
  if (kind === "reversi") return discCount(board.cells, markOf(side));
  if (kind === "mancala") return storeCount(board.cells, markOf(side));
  if (kind === "memoryMatch") return pairsOf(board.boxes, markOf(side));
  return null;
};

export const CAFE_TABLES: Readonly<Record<string, readonly string[]>> = SEATS.cafe.reduce<Record<string, string[]>>((tables, seat) => {
  const table = /^(table-[a-z]+)-/.exec(seat.id)?.[1];
  if (table) (tables[table] ??= []).push(seat.id);
  return tables;
}, {});

export const cafeTableOf = (seat: string | undefined) => {
  if (seat === undefined) return null;
  for (const [table, seats] of Object.entries(CAFE_TABLES)) if (seats.includes(seat)) return table;
  return null;
};

export const pairKey = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);

type CafeRecord = { kind: string; wins: number; losses: number; draws: number };

export const recordScore = ({ wins, losses, draws }: Pick<CafeRecord, "wins" | "losses" | "draws">) =>
  draws > 0 ? `${wins}–${losses}–${draws}` : `${wins}–${losses}`;

export const playingTag = (kind: string, opponent: string) =>
  isCafeGameKind(kind) ? `${CAFE_GAMES[kind].icon} ${CAFE_GAMES[kind].label} vs ${opponent}` : `vs ${opponent}`;

export const playingLine = (kind: string) => (isCafeGameKind(kind) ? `Playing ${CAFE_GAMES[kind].label}` : "Playing a game");

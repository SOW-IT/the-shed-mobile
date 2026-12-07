import { random } from "./random";
import { CELLS, DOUBLES } from "./doublesTuning";

export type Dir = "up" | "down" | "left" | "right";

export type Tile = { id: number; value: number; cell: number; born: "merge" | "spawn" | null };

export type DoublesEnd = "stuck" | "ended";

export type DoublesState = {
  seed: number;
  time: number;
  moves: number;
  over: boolean;
  end: DoublesEnd | null;
  score: number;
  tiles: Tile[];
  gone: Tile[];
  nextId: number;
  won: boolean;
  asking: boolean;
};

const SIZE = DOUBLES.size;

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

const LINES: Record<Dir, number[][]> = {
  left: range(SIZE).map((r) => range(SIZE).map((c) => r * SIZE + c)),
  right: range(SIZE).map((r) => range(SIZE).map((c) => r * SIZE + (SIZE - 1 - c))),
  up: range(SIZE).map((c) => range(SIZE).map((r) => r * SIZE + c)),
  down: range(SIZE).map((c) => range(SIZE).map((r) => (SIZE - 1 - r) * SIZE + c)),
};

const DIRS: readonly Dir[] = ["left", "right", "up", "down"];

type Group<T> = { value: number; from: T[] };

const slideItems = <T>(items: readonly T[], valueOf: (item: T) => number): Group<T>[] => {
  const groups: Group<T>[] = [];
  let i = 0;
  while (i < items.length) {
    const here = items[i];
    const next = items[i + 1];
    if (next !== undefined && valueOf(here) === valueOf(next)) {
      groups.push({ value: valueOf(here) * 2, from: [here, next] });
      i += 2;
    } else {
      groups.push({ value: valueOf(here), from: [here] });
      i += 1;
    }
  }
  return groups;
};

export const slideLine = (line: readonly number[]): { line: number[]; score: number } => {
  const groups = slideItems(line.filter((v) => v > 0), (v) => v);
  const out = range(line.length).map((i) => groups[i]?.value ?? 0);
  const score = groups.reduce((sum, group) => sum + (group.from.length === 2 ? group.value : 0), 0);
  return { line: out, score };
};

export const moveGrid = (grid: readonly number[], dir: Dir): { grid: number[]; score: number; moved: boolean } => {
  const next = [...grid];
  let score = 0;
  for (const cells of LINES[dir]) {
    const slid = slideLine(cells.map((cell) => grid[cell]));
    score += slid.score;
    cells.forEach((cell, i) => {
      next[cell] = slid.line[i];
    });
  }
  return { grid: next, score, moved: next.some((v, i) => v !== grid[i]) };
};

const pickSpawn = (grid: readonly number[], rng: () => number): { cell: number; value: number } | null => {
  const empty = range(grid.length).filter((cell) => grid[cell] === 0);
  if (empty.length === 0) return null;
  const cell = empty[Math.min(empty.length - 1, Math.floor(rng() * empty.length))];
  const value = rng() >= 1 - DOUBLES.fourChance ? 4 : 2;
  return { cell, value };
};

export const spawn = (grid: readonly number[], rng: () => number): number[] => {
  const next = [...grid];
  const placed = pickSpawn(grid, rng);
  if (placed) next[placed.cell] = placed.value;
  return next;
};

export const canMove = (grid: readonly number[]): boolean => DIRS.some((dir) => moveGrid(grid, dir).moved);

const gridFromTiles = (tiles: readonly Tile[]): number[] => {
  const grid: number[] = Array.from({ length: CELLS }, () => 0);
  for (const tile of tiles) grid[tile.cell] = tile.value;
  return grid;
};

export const gridOf = (state: Pick<DoublesState, "tiles">): number[] => gridFromTiles(state.tiles);

const blank = (seed: number): DoublesState => ({
  seed,
  time: 0,
  moves: 0,
  over: false,
  end: null,
  score: 0,
  tiles: [],
  gone: [],
  nextId: 1,
  won: false,
  asking: false,
});

export const stateFromGrid = (grid: readonly number[], seed: number): DoublesState => {
  const tiles: Tile[] = [];
  grid.forEach((value, cell) => {
    if (value > 0) tiles.push({ id: tiles.length + 1, value, cell, born: null });
  });
  return { ...blank(seed), tiles, nextId: tiles.length + 1, won: tiles.some((t) => t.value >= DOUBLES.goal) };
};

export const newDoubles = (seed: number): DoublesState => {
  const holder = { seed };
  const rng = () => random(holder);
  const tiles: Tile[] = [];
  for (let i = 0; i < DOUBLES.startTiles; i++) {
    const placed = pickSpawn(gridFromTiles(tiles), rng);
    if (placed) tiles.push({ id: tiles.length + 1, ...placed, born: "spawn" });
  }
  return { ...blank(holder.seed), tiles, nextId: tiles.length + 1 };
};

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export const move = (state: DoublesState, dir: Dir, seconds: number, rng?: () => number): DoublesState => {
  if (state.over || state.asking) return state;
  const byCell = new Map(state.tiles.map((tile) => [tile.cell, tile]));
  const tiles: Tile[] = [];
  const gone: Tile[] = [];
  let nextId = state.nextId;
  let gained = 0;
  let moved = false;
  for (const cells of LINES[dir]) {
    const items = cells.flatMap((cell) => byCell.get(cell) ?? []);
    slideItems(items, (tile) => tile.value).forEach((group, i) => {
      const cell = cells[i];
      if (group.from.length === 2) {
        tiles.push({ id: nextId++, value: group.value, cell, born: "merge" });
        for (const source of group.from) gone.push({ ...source, cell, born: null });
        gained += group.value;
        moved = true;
        return;
      }
      const [tile] = group.from;
      if (tile.cell !== cell) moved = true;
      tiles.push({ ...tile, cell, born: null });
    });
  }
  if (!moved) return state;
  const holder = { seed: state.seed };
  const placed = pickSpawn(gridFromTiles(tiles), rng ?? (() => random(holder)));
  if (placed) tiles.push({ id: nextId++, ...placed, born: "spawn" });
  const over = !canMove(gridFromTiles(tiles));
  const reached = !state.won && tiles.some((tile) => tile.value >= DOUBLES.goal);
  return {
    ...state,
    seed: holder.seed,
    time: Math.min(DOUBLES.longestRunSeconds, state.time + clamp(seconds, DOUBLES.move.shortestSeconds, DOUBLES.move.longestSeconds)),
    moves: state.moves + 1,
    score: state.score + gained,
    tiles,
    gone,
    nextId,
    won: state.won || reached,
    asking: reached && !over,
    over,
    end: over ? "stuck" : null,
  };
};

export const keepGoing = (state: DoublesState): DoublesState => (state.asking ? { ...state, asking: false } : state);

export const endRun = (state: DoublesState): DoublesState =>
  state.over ? state : { ...state, over: true, end: "ended", asking: false, gone: [] };

export const saveDoubles = (state: DoublesState): string =>
  JSON.stringify({
    seed: state.seed,
    time: state.time,
    moves: state.moves,
    over: state.over,
    score: state.score,
    tiles: state.tiles.map(({ id, value, cell }) => ({ id, value, cell })),
    nextId: state.nextId,
    won: state.won,
    asking: state.asking,
  });

const isWhole = (value: unknown, low = 0): value is number => typeof value === "number" && Number.isInteger(value) && value >= low;

const isTileValue = (value: unknown) => isWhole(value, 2) && Number.isInteger(Math.log2(value));

export const parseSavedDoubles = (saved: string): DoublesState | null => {
  try {
    const parsed: unknown = JSON.parse(saved);
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    const { seed, time, moves, over, score, tiles, nextId, won, asking } = record;
    if (over !== false || typeof won !== "boolean" || typeof asking !== "boolean") return null;
    if (!Number.isInteger(seed) || !isWhole(moves) || !isWhole(score) || !isWhole(nextId, 1)) return null;
    if (typeof time !== "number" || !Number.isFinite(time) || time < 0) return null;
    if (!Array.isArray(tiles) || tiles.length === 0 || tiles.length > CELLS) return null;
    const read: Tile[] = [];
    for (const item of tiles as unknown[]) {
      if (typeof item !== "object" || item === null) return null;
      const { id, value, cell } = item as Record<string, unknown>;
      if (!isWhole(id, 1) || id >= nextId || !isTileValue(value) || !isWhole(cell) || cell >= CELLS) return null;
      read.push({ id, value: value as number, cell, born: null });
    }
    if (new Set(read.map((t) => t.cell)).size !== read.length || new Set(read.map((t) => t.id)).size !== read.length) return null;
    if (!canMove(gridFromTiles(read))) return null;
    return { ...blank(seed as number), time, moves, score, tiles: read, nextId, won, asking };
  } catch {
    return null;
  }
};

const rows = (text: string) => text.trim().split(/\s+/).map(Number);

const DRILL_SEED = 1;

export const DOUBLES_DRILLS = {
  merge: rows("2 2 0 0  4 0 0 0  8 0 0 0  0 0 0 0"),
  last: rows("2 2 8 16  32 64 128 256  512 1024 4 8  16 32 64 128"),
  milestone: rows("1024 1024 0 0  0 0 0 0  0 0 0 0  0 0 0 2"),
  tiles: rows("2 4 8 16  256 128 64 32  512 1024 2048 4096  65536 32768 16384 8192"),
} as const;

export type DoublesDrill = keyof typeof DOUBLES_DRILLS;

export const isDoublesDrill = (value: string): value is DoublesDrill => Object.hasOwn(DOUBLES_DRILLS, value);

export const drillDoubles = (name: DoublesDrill): DoublesState => stateFromGrid(DOUBLES_DRILLS[name], DRILL_SEED);

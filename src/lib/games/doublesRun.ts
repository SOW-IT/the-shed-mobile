// The Doubles board in progress, kept on the phone. A board belongs to who
// played it: one played signed in is that account's, and one played signed
// out is the phone's, until someone signs in and carries on with it. So on a
// shared phone nobody finishes someone else's board and gets its score.
import { readStored, removeStored, tryWriteStored } from "../deviceStorage";
import { parseSavedDoubles, saveDoubles, type DoublesState } from "./doubles";

/**
 * An account's email, or null signed out. "waiting" while the app is finding
 * out, and "unknown" when it can't: signed in, with no connection to ask.
 */
export type GamePlayer = string | null | "waiting" | "unknown";

/** Nobody's board yet, and where every board was kept before boards had owners. */
const OPEN_KEY = "games.doubles.run";
/** The board of the last account to play here, with whose it is. */
const ACCOUNT_KEY = "games.doubles.account";

let player: GamePlayer = "waiting";
let waiters: (() => void)[] = [];

/** Says who's playing; a board being opened waits for it. */
export const setDoublesPlayer = (next: GamePlayer): void => {
  player = next;
  if (next === "waiting") return;
  const ready = waiters;
  waiters = [];
  ready.forEach((resolve) => resolve());
};

const whoPlays = async (): Promise<Exclude<GamePlayer, "waiting">> => {
  while (player === "waiting") await new Promise<void>((resolve) => waiters.push(resolve));
  return player;
};

type Owned = { owner: string; board: DoublesState };

const parseOwned = (saved: string | null): Owned | null => {
  if (saved === null) return null;
  try {
    const parsed: unknown = JSON.parse(saved);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { owner, board } = parsed as Record<string, unknown>;
    if (typeof owner !== "string" || typeof board !== "string") return null;
    const state = parseSavedDoubles(board);
    return state && { owner, board: state };
  } catch {
    return null;
  }
};

const write = (owner: string | null, board: DoublesState) =>
  owner === null
    ? tryWriteStored(OPEN_KEY, saveDoubles(board))
    : tryWriteStored(ACCOUNT_KEY, JSON.stringify({ owner, board: saveDoubles(board) }));

let writes: Promise<unknown> = Promise.resolve();
/** Whose the board being played is: decided when it's opened, so it's saved where it came from. */
let playing: string | null = null;

export const loadDoublesRun = async (): Promise<DoublesState | null> => {
  const who = await whoPlays();
  await writes;
  const account = parseOwned(await readStored(ACCOUNT_KEY));
  // Signed in but offline, the last account's board is theirs as far as the phone can tell.
  const owner = who === "unknown" ? (account?.owner ?? null) : who;
  playing = owner;
  if (owner !== null && account?.owner === owner) return account.board;
  const saved = await readStored(OPEN_KEY);
  const open = saved === null ? null : parseSavedDoubles(saved);
  if (open && owner !== null && (await write(owner, open))) await removeStored(OPEN_KEY);
  return open;
};

let next: { state: DoublesState | null; owner: string | null } | null = null;

export const saveDoublesRun = (state: DoublesState | null): Promise<unknown> => {
  const waiting = next !== null;
  next = { state, owner: playing };
  if (waiting) return writes;
  writes = writes.then(async () => {
    const latest = next;
    next = null;
    if (!latest) return;
    if (latest.state) await write(latest.owner, latest.state);
    else await removeStored(latest.owner === null ? OPEN_KEY : ACCOUNT_KEY);
  });
  return writes;
};

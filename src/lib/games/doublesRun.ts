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
/** A board played signed out, claimed by someone who had a board of their own: theirs to play after it. */
const NEXT_KEY = "games.doubles.next";
/** Who was last signed in here, for when there's no connection to ask. Cleared on signing out. */
const PLAYER_KEY = "games.doubles.player";

let player: GamePlayer = "waiting";
let waiters: (() => void)[] = [];
let writes: Promise<unknown> = Promise.resolve();

const remember = (who: string | null) => {
  writes = writes.then(async () => {
    // Better nobody than the person before.
    if (who === null || !(await tryWriteStored(PLAYER_KEY, who))) await removeStored(PLAYER_KEY);
  });
};

/** Says who's playing; a board being opened waits for it. */
export const setDoublesPlayer = (next: GamePlayer): void => {
  player = next;
  if (next === "waiting") return;
  if (next !== "unknown") remember(next);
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

const writeOwned = (key: string, owner: string, board: DoublesState) =>
  tryWriteStored(key, JSON.stringify({ owner, board: saveDoubles(board) }));

const write = (owner: string | null, board: DoublesState) =>
  owner === null ? tryWriteStored(OPEN_KEY, saveDoubles(board)) : writeOwned(ACCOUNT_KEY, owner, board);

/** Whose the board being played is: decided when it's opened, so it's saved where it came from. */
let playing: string | null = null;
/** Where the board being played still has an old copy, when it couldn't be moved: the next save that works removes it. */
let copyAt: string | null = null;

const readOpen = async () => {
  const saved = await readStored(OPEN_KEY);
  return saved === null ? null : parseSavedDoubles(saved);
};

/** The board `owner` carries on with, and where it has to be moved from to be saved as theirs. */
const findBoard = async (owner: string): Promise<{ board: DoublesState; from: string | null } | null> => {
  const own = parseOwned(await readStored(ACCOUNT_KEY));
  const after = parseOwned(await readStored(NEXT_KEY));
  const open = await readOpen();
  const mine = own?.owner === owner ? own.board : null;
  let aside = after?.owner === owner ? after.board : null;
  if (!mine && !aside) return open && { board: open, from: OPEN_KEY };
  // They have a board already, so the one played signed out is set aside as theirs too, or the next person would get
  // it. There's room for one: the better.
  if (open) {
    const better = !aside || open.score > aside.score;
    if (!better) await removeStored(OPEN_KEY);
    else if (await writeOwned(NEXT_KEY, owner, open)) {
      await removeStored(OPEN_KEY);
      aside = open;
    }
  }
  if (mine) return { board: mine, from: null };
  return aside && { board: aside, from: NEXT_KEY };
};

export const loadDoublesRun = async (): Promise<DoublesState | null> => {
  const who = await whoPlays();
  await writes;
  // Signed in but offline: whoever was last signed in here, or nobody when the phone never heard.
  const owner = who === "unknown" ? await readStored(PLAYER_KEY) : who;
  playing = owner;
  copyAt = null;
  if (owner === null) return readOpen();
  const found = await findBoard(owner);
  if (!found) return null;
  if (found.from !== null) {
    if (await write(owner, found.board)) await removeStored(found.from);
    else copyAt = found.from;
  }
  return found.board;
};

let next: { state: DoublesState | null; owner: string | null; copy: string | null } | null = null;

export const saveDoublesRun = (state: DoublesState | null): Promise<unknown> => {
  const waiting = next !== null;
  next = { state, owner: playing, copy: copyAt };
  if (waiting) return writes;
  writes = writes.then(async () => {
    const latest = next;
    next = null;
    if (!latest) return;
    if (latest.state) {
      if (!(await write(latest.owner, latest.state))) return;
    } else await removeStored(latest.owner === null ? OPEN_KEY : ACCOUNT_KEY);
    if (latest.copy === null) return;
    await removeStored(latest.copy);
    if (copyAt === latest.copy) copyAt = null;
  });
  return writes;
};

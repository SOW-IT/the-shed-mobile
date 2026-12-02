import { CHAT_PAGE } from "../../shared/world";

/**
 * The World's log, a week long, read as a live page and older pages:
 *
 * - The live page is the only subscription. It asks for the lines from
 *   `split` on, so a new line re-reads only the lines since the last roll.
 *   Once it holds CHAT_PAGE lines it rolls: they move into `older`, and
 *   `split` moves up to the newest of them.
 * - Older pages are fetched once each (world.chatPage) when the log is
 *   scrolled to its top, from `cursor` back, until the server says the week
 *   has no more (`cursor` null).
 */

/** The live page's first ask: one page, newest first. */
export const CHAT_ROLL = CHAT_PAGE;
/**
 * The live page's limit after a roll. It rolls at CHAT_ROLL, so this only
 * matters if more than CHAT_ROLL lines arrive between two of its runs:
 * they still all come back, and none falls between the pages. More than
 * this (back from a long time offline) and the lines between the split and
 * the oldest that came back are missing: `roll` starts the older pages over
 * from that oldest line, so scrolling up fetches them.
 */
export const TAIL_LIMIT = 50;

type Line = { id: string; at: number };
/** Where an older page starts: a line, or (with no id, after a run of lines you can't see) a time. */
export type ChatCursor<Id extends string = string> = { at: number; id?: Id };

export type ChatPages<L extends Line> = {
  /** The live page asks for lines at or after this (0: the newest page). */
  split: number;
  /** Rolled and fetched lines, newest first, all older than the live page's. */
  older: L[];
  /** Where the next older page starts: undefined, from the oldest line held; null, the week has no more. */
  cursor: ChatCursor<L["id"]> | null | undefined;
};

export const freshPages = <L extends Line>(): ChatPages<L> => ({ split: 0, older: [], cursor: undefined });

export const liveLimit = (pages: ChatPages<Line>) => (pages.split === 0 ? CHAT_ROLL : TAIL_LIMIT);

/** Newest first, each line once. */
const merge = <L extends Line>(newer: readonly L[], older: readonly L[]): L[] => {
  const seen = new Set(newer.map((line) => line.id));
  return [...newer, ...older.filter((line) => !seen.has(line.id))];
};

/**
 * Rolls a full live page into `older`. A line still on its way to the
 * server (`pending`) stays on the live page, which the server's copy then
 * replaces. The new split is the newest line's own time, not a millisecond
 * after, so a line said in that same millisecond still reaches the live
 * page (it comes back on both and shows once). Null when there's no roll.
 */
export const roll = <L extends Line>(pages: ChatPages<L>, tail: readonly L[], pending: (line: L) => boolean): ChatPages<L> | null => {
  const sent = tail.filter((line) => !pending(line));
  if (sent.length < CHAT_ROLL || sent[0].at <= pages.split) return null;
  if (pages.split > 0 && tail.length >= liveLimit(pages)) return { split: sent[0].at, older: sent, cursor: undefined };
  return { ...pages, split: sent[0].at, older: merge(sent, pages.older) };
};

/** The whole log, newest first: the live page, then everything older. */
export const joinPages = <L extends Line>(tail: readonly L[], pages: ChatPages<L>): L[] => merge(tail, pages.older);

/** Where the next older page starts, or null when the week has no more. */
export const olderFrom = <L extends Line>(tail: readonly L[], pages: ChatPages<L>, pending: (line: L) => boolean): ChatCursor<L["id"]> | null => {
  if (pages.cursor !== undefined) return pages.cursor;
  const held = joinPages(tail, pages).filter((line) => !pending(line));
  const oldest = held[held.length - 1];
  return oldest ? { at: oldest.at, id: oldest.id } : null;
};

/** An older page that came back: its lines go to the end, and its cursor says where the next starts. */
export const addPage = <L extends Line>(pages: ChatPages<L>, page: { lines: readonly L[]; next: ChatCursor<L["id"]> | null }): ChatPages<L> => ({
  ...pages,
  older: merge(pages.older, page.lines),
  cursor: page.next,
});

/** How near the top of the log (px) counts as reaching it, to fetch the next older page. */
export const TOP_SLACK = 24;

/**
 * The log, scrolled to within TOP_SLACK of its top: the next older page is
 * due. Only a log taller than its box (by more than `slack`) has a top to
 * reach; one that isn't fills itself instead (`tooShortToScroll`).
 */
export const reachedTop = (frame: { offset: number; content: number; viewport: number }, slack: number) =>
  frame.offset <= TOP_SLACK && frame.content > frame.viewport + slack;

/**
 * Whether a scroll that reached the top fetches the next older page. Not
 * while lines that came in above (`grewFrom`: the content's height before
 * they did) are drawn but the log hasn't yet scrolled down by them: until
 * it does, its offset still reads the top it was at, and a scroll event
 * then (the end of a wheel notch, a slow phone's late layout) fetched a
 * second page straight after the first, and lost your place.
 */
export const olderDue = (frame: { offset: number; content: number; viewport: number }, slack: number, grewFrom: number | null) =>
  reachedTop(frame, slack) && (grewFrom === null || grewFrom === frame.content);

/** A log of `shown` lines in a box of `fits` lines doesn't scroll: it has no top to reach, so it fetches by itself. */
export const tooShortToScroll = (shown: number, fits: number) => shown <= fits;

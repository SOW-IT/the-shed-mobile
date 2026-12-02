import { describe, expect, test } from "vitest";
import { CHAT_KEEP_MS } from "../../shared/world";
import { addPage, CHAT_ROLL, freshPages, joinPages, liveLimit, olderDue, olderFrom, reachedTop, roll, TAIL_LIMIT, TOP_SLACK, tooShortToScroll, type ChatCursor, type ChatPages } from "./chatPages";

type L = { id: string; at: number };
const lines = (ats: number[], tag = "l") => ats.map((at) => ({ id: `${tag}${at}`, at }));
const run = (from: number, count: number) => lines(Array.from({ length: count }, (_, i) => from - i));
const notPending = () => false;
const ats = (list: readonly L[]) => list.map((line) => line.at);
// The live page holds 100 back to just past OLDER; the first older page holds OLDER back to EDGE, where the next starts.
const OLDER = 100 - CHAT_ROLL;
const EDGE = 101 - 2 * CHAT_ROLL;
const olderPage = () => ({ lines: run(OLDER, CHAT_ROLL), next: { at: EDGE, id: `l${EDGE}` } });

describe("the live page", () => {
  test("asks for one page first, then for everything since the roll", () => {
    const pages = freshPages<L>();
    expect(liveLimit(pages)).toBe(CHAT_ROLL);
    const rolled = roll(pages, run(100, CHAT_ROLL), notPending)!;
    expect(rolled.split).toBe(100);
    expect(liveLimit(rolled)).toBe(TAIL_LIMIT);
  });

  test("doesn't roll until it holds a page", () => {
    expect(roll(freshPages<L>(), run(100, CHAT_ROLL - 1), notPending)).toBeNull();
  });

  test("a roll moves the live lines to the older ones, and the log reads the same before and after", () => {
    const tail = run(100, CHAT_ROLL);
    const before = joinPages(tail, freshPages<L>());
    const rolled = roll(freshPages<L>(), tail, notPending)!;
    // After the roll the live page asks from the split on: only the split line comes back.
    const after = joinPages(tail.slice(0, 1), rolled);
    expect(after).toEqual(before);
    expect(new Set(after.map((line) => line.id)).size).toBe(after.length);
  });

  test("a line in the split's own millisecond reaches the live page and shows once", () => {
    const rolled = roll(freshPages<L>(), run(100, CHAT_ROLL), notPending)!;
    const tail = [{ id: "same-ms", at: 100 }, { id: "l100", at: 100 }];
    const log = joinPages(tail, rolled);
    expect(log.filter((line) => line.at === 100).map((line) => line.id)).toEqual(["same-ms", "l100"]);
    expect(log).toHaveLength(CHAT_ROLL + 1);
  });

  test("a line still on its way stays live and never moves into the older lines", () => {
    const pending = (line: L) => line.id.startsWith("p");
    const tail = [{ id: "p1", at: 200 }, ...run(100, CHAT_ROLL)];
    const rolled = roll(freshPages<L>(), tail, pending)!;
    expect(rolled.split).toBe(100);
    expect(rolled.older.some((line) => line.id === "p1")).toBe(false);
    expect(roll(freshPages<L>(), tail.slice(0, CHAT_ROLL), pending)).toBeNull();
  });

  test("doesn't roll again on the same split (a page of lines all in one millisecond)", () => {
    const tail = lines(Array.from({ length: CHAT_ROLL }, () => 50)).map((line, i) => ({ ...line, id: `same${i}` }));
    const rolled = roll(freshPages<L>(), tail, notPending)!;
    expect(roll(rolled, tail, notPending)).toBeNull();
  });
});

describe("older pages", () => {
  test("after a live page cut short by its limit, they start over from its oldest line, so the lines it missed are fetched", () => {
    let pages: ChatPages<L> = roll(freshPages<L>(), run(100, CHAT_ROLL), notPending)!;
    pages = addPage(pages, olderPage());
    // Back online: 200 to 151 came back, and 150 to 101 didn't.
    const burst = run(200, TAIL_LIMIT);
    pages = roll(pages, burst, notPending)!;
    expect(pages.split).toBe(200);
    expect(olderFrom([], pages, notPending)).toEqual({ at: 151, id: "l151" });
    expect(ats(joinPages([], pages))).toEqual(ats(burst));
  });

  test("a live page that came back whole keeps the older pages", () => {
    let pages: ChatPages<L> = roll(freshPages<L>(), run(100, CHAT_ROLL), notPending)!;
    pages = addPage(pages, olderPage());
    pages = roll(pages, run(100 + TAIL_LIMIT - 1, TAIL_LIMIT - 1), notPending)!;
    expect(olderFrom([], pages, notPending)).toEqual({ at: EDGE, id: `l${EDGE}` });
  });

  test("the first starts at the oldest line held, then wherever the server says", () => {
    const tail = run(100, 5);
    expect(olderFrom(tail, freshPages<L>(), notPending)).toEqual({ at: 96, id: "l96" });
    const fetched = addPage(freshPages<L>(), { lines: run(90, 3), next: { at: 70 } });
    // A page that ended early on lines you can't see: the next starts at a time past them, with no line's id.
    expect(olderFrom(tail, fetched, notPending)).toEqual({ at: 70 });
  });

  test("a page from a time cursor that gives back lines already held shows each once", () => {
    let pages = addPage(freshPages<L>(), { lines: run(90, 3), next: { at: 89 } });
    pages = addPage(pages, { lines: run(89, 4), next: null });
    expect(ats(joinPages([], pages))).toEqual([90, 89, 88, 87, 86]);
  });

  test("they go after everything held, each line once, and the end of the week stops them", () => {
    let pages: ChatPages<L> = roll(freshPages<L>(), run(100, CHAT_ROLL), notPending)!;
    pages = addPage(pages, olderPage());
    // The next page overlaps the last line of this one (the cursor's millisecond): it shows once.
    pages = addPage(pages, { lines: run(EDGE, 5), next: null });
    const log = joinPages(run(100, 1), pages);
    expect(ats(log)).toEqual(Array.from({ length: 2 * CHAT_ROLL + 4 }, (_, i) => 100 - i));
    expect(olderFrom([], pages, notPending)).toBeNull();
  });

  test("a line arriving mid-scroll lands on the live page, above the older ones", () => {
    let pages = roll(freshPages<L>(), run(100, CHAT_ROLL), notPending)!;
    pages = addPage(pages, olderPage());
    const log = joinPages([{ id: "new", at: 500 }, { id: "l100", at: 100 }], pages);
    expect(log[0].id).toBe("new");
    expect(log).toHaveLength(1 + 2 * CHAT_ROLL);
    expect(olderFrom([], pages, notPending)).toEqual({ at: EDGE, id: `l${EDGE}` });
  });

  test("an empty log has nowhere to page back from", () => {
    expect(olderFrom([], freshPages<L>(), notPending)).toBeNull();
  });
});

describe("scrolling up through a busy week", () => {
  // 301 lines over the week, newest first, each in a millisecond of its own.
  const NOW = 10 * CHAT_KEEP_MS;
  const week = Array.from({ length: 301 }, (_, i) => ({ id: `w${i}`, at: NOW - 1 - Math.floor((i * (CHAT_KEEP_MS - 2)) / 300) }));
  // world.chatPage: up to a page from before the cursor, and where the next starts (null at the start of the week).
  const chatPage = (before: ChatCursor) => {
    const from = week.findIndex((line) => line.at < before.at);
    const lines = from === -1 ? [] : week.slice(from, from + CHAT_ROLL);
    const more = from !== -1 && from + CHAT_ROLL < week.length;
    return { lines, next: more ? { at: lines[lines.length - 1].at, id: lines[lines.length - 1].id } : null };
  };

  test("each scroll to the top brings in the next 25, eleven pages and more, until the start of the week", () => {
    expect(CHAT_ROLL).toBe(25);
    // Opening: the live page holds the newest 25, rolls, and then asks only from its newest line on.
    let pages = roll(freshPages<L>(), week.slice(0, CHAT_ROLL), notPending)!;
    const tail = week.filter((line) => line.at >= pages.split);
    const added: number[] = [];
    let shown = joinPages(tail, pages).length;
    expect(shown).toBe(CHAT_ROLL);
    for (let from = olderFrom(tail, pages, notPending); from; from = olderFrom(tail, pages, notPending)) {
      pages = addPage(pages, chatPage(from));
      const now = joinPages(tail, pages).length;
      added.push(now - shown);
      shown = now;
      expect(added.length).toBeLessThan(20);
    }
    expect(added).toEqual([...Array.from({ length: 11 }, () => 25), 1]);
    expect(pages.cursor).toBeNull();
    const log = joinPages(tail, pages);
    expect(log.map((line) => line.id)).toEqual(week.map((line) => line.id));
    expect(NOW - log[log.length - 1].at).toBeLessThan(CHAT_KEEP_MS);
  });
});

describe("when the next older page is due", () => {
  test("at the top of a log that scrolls, and not before", () => {
    expect(reachedTop({ offset: 0, content: 600, viewport: 140 }, 6)).toBe(true);
    expect(reachedTop({ offset: TOP_SLACK, content: 600, viewport: 140 }, 6)).toBe(true);
    expect(reachedTop({ offset: TOP_SLACK + 1, content: 600, viewport: 140 }, 6)).toBe(false);
  });

  test("a page that came in above holds off the next until the log has scrolled down by it", () => {
    const top = { offset: 0, content: 600, viewport: 140 };
    // Nothing on its way: the top fetches.
    expect(olderDue(top, 6, null)).toBe(true);
    // 25 lines drawn above (600 was 125 before), the log not yet moved down: a scroll event still reads the old top.
    expect(olderDue(top, 6, 125)).toBe(false);
    // What came in didn't change the height (every line in it muted): nothing to wait for.
    expect(olderDue(top, 6, 600)).toBe(true);
    // Not at the top: no page either way.
    expect(olderDue({ ...top, offset: 300 }, 6, null)).toBe(false);
  });

  test("a log no taller than its box has no top to reach: it fills itself instead", () => {
    expect(reachedTop({ offset: 0, content: 140, viewport: 140 }, 6)).toBe(false);
    expect(reachedTop({ offset: 0, content: 146, viewport: 140 }, 6)).toBe(false);
    expect(tooShortToScroll(3, 7)).toBe(true);
    // Exactly a box of lines doesn't scroll either.
    expect(tooShortToScroll(7, 7)).toBe(true);
    expect(tooShortToScroll(8, 7)).toBe(false);
    expect(tooShortToScroll(CHAT_ROLL, 7)).toBe(false);
  });
});

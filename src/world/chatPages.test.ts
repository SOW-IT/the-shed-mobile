import { describe, expect, test } from "vitest";
import { addPage, CHAT_ROLL, freshPages, joinPages, liveLimit, olderFrom, roll, TAIL_LIMIT, type ChatPages } from "./chatPages";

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

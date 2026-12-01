import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { FunctionReference } from "convex/server";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { CHAT_PAGE } from "../shared/world";

// The World's chat keeps a week. Database bandwidth is billed per byte read,
// and a live query re-runs on every write in the range it read, so these pin
// what the log costs with a busy week behind it: opening the World reads one
// page, a new line re-reads only the lines since the last roll for each
// person present (not the week), and each older page is one bounded fetch.

const PEOPLE = ["anna", "ben", "cara", "dev", "eve"].map((name) => `${name}@sow.org.au`);
const WEEK_OF_LINES = 1000;
const MINUTE = 60_000;
/** The live page's limit once it has rolled (src/world/useChatLog.ts). */
const TAIL_LIMIT = 50;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const readCost = (t: T, email: string, query: FunctionReference<"query">, args: Record<string, unknown>) =>
  asUser(t, email).run(async (ctx) => {
    const before = await ctx.meta.getTransactionMetrics();
    const value: unknown = await ctx.runQuery(query, args);
    const after = await ctx.meta.getTransactionMetrics();
    return {
      value,
      queries: after.databaseQueries.used - before.databaseQueries.used,
      documentsRead: after.documentsRead.used - before.documentsRead.used,
    };
  });

type Line = { id: Id<"worldChat">; at: number };

/** Five people in the Garden with a busy week of lines behind them. */
const busyWeek = async () => {
  const t = newConvex();
  const joined = [];
  for (const email of PEOPLE) joined.push(await asUser(t, email).mutation(api.world.join, {}));
  const { roomId, memberId } = joined[0];
  await t.run(async (ctx) => {
    for (let i = 0; i < WEEK_OF_LINES; i++) {
      const at = PINNED_NOW - 6.9 * 24 * 60 * MINUTE + i * 9 * MINUTE;
      await ctx.db.insert("worldChat", { roomId, memberId, email: PEOPLE[0], name: "anna", text: `line ${i}`, at, place: "garden" });
    }
  });
  return { t, roomId };
};

describe("the World's chat over a busy week", () => {
  test("opening the World reads one page, not the week", async () => {
    // A page is 25 lines: the bounds below grow with it.
    expect(CHAT_PAGE).toBe(25);
    const { t, roomId } = await busyWeek();
    const open = await readCost(t, PEOPLE[1], api.world.chatLog, { roomId, limit: CHAT_PAGE });
    expect(open.value).toHaveLength(CHAT_PAGE);
    // The caller's member row, their blocks both ways, and the page.
    expect(open.queries).toBeLessThanOrEqual(5);
    expect(open.documentsRead).toBeLessThanOrEqual(CHAT_PAGE + 3);
  });

  test("a new line with five people present re-reads only the lines since the last roll, per person", async () => {
    const { t, roomId } = await busyWeek();
    // Each phone has rolled its live page: it now asks only for lines from its newest on.
    const splits: number[] = [];
    for (const email of PEOPLE) {
      const [newest] = (await asUser(t, email).query(api.world.chatLog, { roomId, limit: CHAT_PAGE }))! as Line[];
      splits.push(newest.at);
    }
    vi.setSystemTime(PINNED_NOW + MINUTE);
    await asUser(t, PEOPLE[2]).mutation(api.world.say, { text: "hello all" });
    let queries = 0;
    let documentsRead = 0;
    for (const [i, email] of PEOPLE.entries()) {
      const rerun = await readCost(t, email, api.world.chatLog, { roomId, limit: TAIL_LIMIT, after: splits[i] });
      expect((rerun.value as { text: string }[])[0].text).toBe("hello all");
      queries += rerun.queries;
      documentsRead += rerun.documentsRead;
    }
    // For each of five: the member row, the line at the split and the new one, and the say's own rows.
    expect(queries).toBeLessThanOrEqual(5 * 5);
    expect(documentsRead).toBeLessThanOrEqual(5 * 5);
  });

  test("scrolling back three pages is three bounded fetches", async () => {
    const { t, roomId } = await busyWeek();
    const live = (await asUser(t, PEOPLE[1]).query(api.world.chatLog, { roomId, limit: CHAT_PAGE }))! as Line[];
    let before: Line | { at: number; id: Id<"worldChat"> } | null = live[live.length - 1];
    let queries = 0;
    let documentsRead = 0;
    for (let page = 0; page < 3; page++) {
      const cost = await readCost(t, PEOPLE[1], api.world.chatPage, { roomId, before: { at: before!.at, id: before!.id } });
      const value = cost.value as { lines: Line[]; next: { at: number; id: Id<"worldChat"> } | null };
      expect(value.lines).toHaveLength(CHAT_PAGE);
      before = value.next;
      queries += cost.queries;
      documentsRead += cost.documentsRead;
    }
    // Each page: the member row, blocks both ways, the cursor's row, and two index ranges.
    expect(queries).toBeLessThanOrEqual(3 * 7);
    expect(documentsRead).toBeLessThanOrEqual(3 * (CHAT_PAGE + 3));
  });

  test("saying a line in a room with a week of lines reads only the last hour's", async () => {
    const { t } = await busyWeek();
    const read = await asUser(t, PEOPLE[0]).run(async (ctx) => {
      const before = await ctx.meta.getTransactionMetrics();
      await ctx.runMutation(api.world.say, { text: "hi" });
      const after = await ctx.meta.getTransactionMetrics();
      return after.documentsRead.used - before.documentsRead.used;
    });
    // About seven lines an hour in this week, plus the caller's own rows; a
    // whole-room read would be over a thousand.
    expect(read).toBeLessThan(30);
  });
});

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { asUser, HOUR, MINUTE, DAY, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { CHAT_PAGE, COMINGS_KEEP_MS, COMINGS_SHOWN_MS, JOINED_WORLD, LEAVE_GRACE_MS } from "../shared/world";

// Join and leave lines are worth seeing only around the time you're there:
// the log shows the ones from an hour before you came into the World and
// every one since, however long you stay. Older ones are hidden, then
// deleted by the sweep once nobody in the World can see them. Lines people
// said are never touched, whatever they say and however old.

const ANNA = "anna@sow.org.au";
const BEN = "ben@sow.org.au";
const CARA = "cara@sow.org.au";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

type Line = { id: Id<"worldChat">; at: number; text: string; kind?: "join" | "leave" };
type Cursor = { at: number; id?: Id<"worldChat"> };
type Who = { roomId: Id<"worldRooms">; memberId: Id<"worldMembers"> };

const joinGarden = (t: T, email: string) => asUser(t, email).mutation(api.world.join, {});

/** Rows written straight into the log, as a released build's history would hold them. */
const seed = (t: T, who: Who, rows: { at: number; text: string; kind?: "join" | "leave" }[]) =>
  t.run(async (ctx) => {
    for (const row of rows) {
      await ctx.db.insert("worldChat", { roomId: who.roomId, memberId: who.memberId, email: BEN, name: "ben", place: "garden", ...row });
    }
  });

const allRows = (t: T) => t.run((ctx) => ctx.db.query("worldChat").collect());

/** The live page, then every older page until the start of the week. */
const scrollBack = async (t: T, email: string, roomId: Id<"worldRooms">) => {
  const viewer = asUser(t, email);
  const live = (await viewer.query(api.world.chatLog, { roomId, limit: CHAT_PAGE }))! as Line[];
  const all: Line[] = [...live];
  const sizes: number[] = [];
  let next: Cursor | null = live.length > 0 ? { at: live[live.length - 1].at, id: live[live.length - 1].id } : null;
  while (next) {
    if (sizes.length > 100) throw new Error("paging never ended");
    const page = (await viewer.query(api.world.chatPage, { roomId, before: next }))!;
    sizes.push(page.lines.length);
    all.push(...(page.lines as Line[]));
    next = page.next;
  }
  return { all, sizes };
};

const texts = (lines: readonly { text: string }[]) => lines.map((line) => line.text);
const comingRows = async (t: T) => (await allRows(t)).filter((row) => row.kind !== undefined);

describe("which join and leave lines the log shows", () => {
  test("from 59 minutes before you came in, not 61, in the live log and in older pages", async () => {
    const t = newConvex();
    const anna = await joinGarden(t, ANNA);
    await seed(t, anna, [
      { at: PINNED_NOW - 61 * MINUTE, text: "joined 61", kind: "join" },
      { at: PINNED_NOW - 61 * MINUTE, text: "left 61", kind: "leave" },
      { at: PINNED_NOW - 59 * MINUTE, text: "joined 59", kind: "join" },
      { at: PINNED_NOW - 59 * MINUTE, text: "left 59", kind: "leave" },
    ]);
    const live = (await asUser(t, ANNA).query(api.world.chatLog, { roomId: anna.roomId }))!;
    expect(texts(live)).toEqual(expect.arrayContaining(["joined 59", "left 59"]));
    expect(texts(live)).not.toContain("joined 61");
    expect(texts(live)).not.toContain("left 61");
    const { all } = await scrollBack(t, ANNA, anna.roomId);
    expect(texts(all)).toEqual(expect.arrayContaining(["joined 59", "left 59"]));
    expect(texts(all)).not.toContain("joined 61");
    expect(texts(all)).not.toContain("left 61");
  });

  test("lines people said show at any age, including ones that read like a join or leave", async () => {
    const t = newConvex();
    const anna = await joinGarden(t, ANNA);
    await seed(t, anna, [
      { at: PINNED_NOW - 6 * DAY, text: JOINED_WORLD },
      { at: PINNED_NOW - 3 * DAY, text: "left" },
      { at: PINNED_NOW - 61 * MINUTE, text: "hello from before" },
    ]);
    const { all } = await scrollBack(t, ANNA, anna.roomId);
    expect(texts(all.filter((line) => line.kind === undefined))).toEqual(["hello from before", "left", JOINED_WORLD]);
  });

  test("a line that came in while you're here stays as long as you do, past the hour", async () => {
    const t = newConvex();
    const anna = await joinGarden(t, ANNA);
    later(10 * MINUTE);
    await joinGarden(t, BEN);
    later(5 * HOUR);
    const log = (await asUser(t, ANNA).query(api.world.chatLog, { roomId: anna.roomId }))!;
    expect(log.filter((line) => line.kind === "join").map((line) => line.name)).toEqual(["ben", "anna"]);
    // Someone who comes in now doesn't see those, five hours on.
    const cara = await joinGarden(t, CARA);
    const theirs = (await asUser(t, CARA).query(api.world.chatLog, { roomId: cara.roomId }))!;
    expect(theirs.filter((line) => line.kind === "join").map((line) => line.name)).toEqual(["cara"]);
  });

  test("travelling to another place keeps your arrival, so nothing you saw goes", async () => {
    const t = newConvex();
    const anna = await joinGarden(t, ANNA);
    later(10 * MINUTE);
    await joinGarden(t, BEN);
    later(3 * HOUR);
    const moved = await asUser(t, ANNA).mutation(api.world.travel, { to: "chapel" });
    expect(moved).toMatchObject({ ok: true });
    const roomId = "roomId" in moved ? moved.roomId : anna.roomId;
    const log = (await asUser(t, ANNA).query(api.world.chatLog, { roomId }))!;
    expect(log.filter((line) => line.kind === "join").map((line) => line.name)).toEqual(["ben", "anna"]);
  });
});

describe("deleting old join and leave lines", () => {
  /** Nobody in the World, a week of history behind it. */
  const history = async () => {
    const t = newConvex();
    const anna = await joinGarden(t, ANNA);
    await asUser(t, ANNA).mutation(api.world.leave, {});
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("worldChat").collect()) await ctx.db.delete("worldChat", row._id);
    });
    const rows: { at: number; text: string; kind?: "join" | "leave" }[] = [];
    for (let i = 0; i < 250; i++) {
      const at = PINNED_NOW - 6 * DAY + i * 30 * MINUTE;
      rows.push({ at, text: JOINED_WORLD, kind: "join" }, { at: at + 1, text: "left", kind: "leave" });
    }
    // Lines people said, of every age, some reading just like a join or a leave.
    for (const at of [PINNED_NOW - 6 * DAY, PINNED_NOW - DAY, PINNED_NOW - 3 * HOUR, PINNED_NOW - 10 * MINUTE]) {
      rows.push({ at, text: `said at ${at}` }, { at, text: JOINED_WORLD }, { at, text: "left" }, { at, text: "came in" });
    }
    // Recent join and leave lines stay until they age out.
    rows.push({ at: PINNED_NOW - 90 * MINUTE, text: JOINED_WORLD, kind: "join" }, { at: PINNED_NOW - 30 * MINUTE, text: "left", kind: "leave" });
    await seed(t, anna, rows);
    const said = (await allRows(t)).filter((row) => row.kind === undefined);
    return { t, said };
  };

  const saidRows = async (t: T) => (await allRows(t)).filter((row) => row.kind === undefined);
  const comings = async (t: T) => (await allRows(t)).filter((row) => row.kind !== undefined);

  test("a batch of each kind per run, only old ones, until they're gone; no line anyone said goes", async () => {
    const { t, said } = await history();
    expect(said).toHaveLength(16);
    const left: number[] = [];
    for (let run = 0; run < 4; run++) {
      await t.mutation(internal.world.purgeComings, {});
      left.push((await comings(t)).length);
    }
    // 500 old rows and 2 recent ones: 100 of each kind a run, so three runs.
    expect(left).toEqual([302, 102, 2, 2]);
    expect((await comings(t)).map((row) => row.at)).toEqual([PINNED_NOW - 90 * MINUTE, PINNED_NOW - 30 * MINUTE]);
    expect(await saidRows(t)).toEqual(said);
    // Two hours on, the recent ones have aged out too; still every said line stays.
    later(COMINGS_KEEP_MS);
    await t.mutation(internal.world.purgeComings, {});
    expect(await comings(t)).toEqual([]);
    expect(await saidRows(t)).toEqual(said);
  });

  test("the sweep starts it and carries on by itself", async () => {
    const { t, said } = await history();
    await t.mutation(internal.world.sweep, {});
    const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(jobs.some((job) => job.name.includes("purgeComings") && job.state.kind === "pending")).toBe(true);
    for (let run = 0; run < 3; run++) await t.mutation(internal.world.purgeComings, {});
    expect(await comings(t)).toHaveLength(2);
    expect(await saidRows(t)).toEqual(said);
  });

  test("a run reads only join and leave rows, and no more than a batch of each", async () => {
    const { t } = await history();
    const cost = await t.run(async (ctx) => {
      const before = await ctx.meta.getTransactionMetrics();
      await ctx.runMutation(internal.world.purgeComings, {});
      const after = await ctx.meta.getTransactionMetrics();
      return { documentsRead: after.documentsRead.used - before.documentsRead.used, queries: after.databaseQueries.used - before.databaseQueries.used };
    });
    // The earliest member (none), whoever left inside the grace (Anna), then
    // 100 join rows and 100 leave rows, each counted again as it's deleted:
    // none of the 16 lines people said.
    expect(cost.documentsRead).toBeLessThanOrEqual(2 * 200 + 2);
    expect(cost.queries).toBeLessThanOrEqual(4);
  });

  test("rows without a kind survive, however old", async () => {
    const t = newConvex();
    const anna = await joinGarden(t, ANNA);
    await asUser(t, ANNA).mutation(api.world.leave, {});
    await seed(t, anna, [{ at: PINNED_NOW - 5 * DAY, text: JOINED_WORLD }]);
    later(DAY);
    await t.mutation(internal.world.purgeComings, {});
    expect((await allRows(t)).map((row: Doc<"worldChat">) => [row.text, row.kind])).toEqual([[JOINED_WORLD, undefined]]);
  });

  test("nothing someone in the World can still see is deleted, however long they've been in", async () => {
    const t = newConvex();
    await joinGarden(t, ANNA);
    later(10 * MINUTE);
    await joinGarden(t, BEN);
    for (let i = 0; i < 10; i++) {
      later(30 * MINUTE);
      await asUser(t, ANNA).mutation(api.world.heartbeat, {});
      await asUser(t, BEN).mutation(api.world.heartbeat, {});
      await t.mutation(internal.world.sweep, {});
    }
    expect((await comings(t)).map((row) => row.name)).toEqual(["anna", "ben"]);
    // Once they've gone, and the hours have passed, so have the lines.
    await asUser(t, ANNA).mutation(api.world.leave, {});
    await asUser(t, BEN).mutation(api.world.leave, {});
    later(COMINGS_KEEP_MS + COMINGS_SHOWN_MS);
    await t.mutation(internal.world.purgeComings, {});
    expect(await comings(t)).toEqual([]);
  });

  test("with nobody in, the sweep wakes when the last join or leave line is due, not in a week", async () => {
    const t = newConvex();
    await joinGarden(t, ANNA);
    await asUser(t, ANNA).mutation(api.world.leave, {});
    await t.mutation(internal.world.sweep, {});
    const meta = await t.run((ctx) => ctx.db.query("worldMeta").first());
    expect(meta?.sweepAt).toBeLessThanOrEqual(PINNED_NOW + COMINGS_KEEP_MS + 1000);
  });
});

describe("coming straight back is the same visit", () => {
  test("back within the grace, the join and leave lines from earlier in the visit still show", async () => {
    const t = newConvex();
    await joinGarden(t, ANNA);
    later(10 * MINUTE);
    await joinGarden(t, BEN);
    later(3 * HOUR);
    await asUser(t, ANNA).mutation(api.world.leave, {});
    later(30_000);
    const back = await joinGarden(t, ANNA);
    const log = (await asUser(t, ANNA).query(api.world.chatLog, { roomId: back.roomId }))!;
    expect(log.filter((line) => line.kind === "join").map((line) => line.name)).toEqual(["ben", "anna"]);
  });

  test("back after the grace is a new visit, with a new hour before it", async () => {
    const t = newConvex();
    await joinGarden(t, ANNA);
    later(10 * MINUTE);
    await joinGarden(t, BEN);
    later(3 * HOUR);
    await asUser(t, ANNA).mutation(api.world.leave, {});
    later(LEAVE_GRACE_MS + 30_000);
    const back = await joinGarden(t, ANNA);
    const log = (await asUser(t, ANNA).query(api.world.chatLog, { roomId: back.roomId }))!;
    expect(log.filter((line) => line.kind === "join").map((line) => line.name)).toEqual(["anna"]);
  });

  test("the clean-up keeps what someone inside the grace can come back to", async () => {
    const t = newConvex();
    await joinGarden(t, ANNA);
    later(5 * HOUR);
    await asUser(t, ANNA).mutation(api.world.heartbeat, {});
    await asUser(t, ANNA).mutation(api.world.leave, {});
    later(20_000);
    await t.mutation(internal.world.purgeComings, {});
    expect((await comingRows(t)).map((row) => row.name)).toEqual(["anna"]);
    // Once the grace is over, they've gone, and so has their five-hour-old line.
    later(LEAVE_GRACE_MS);
    await t.mutation(internal.world.purgeComings, {});
    expect(await comingRows(t)).toEqual([]);
  });
});

describe("an older page whose cursor line was deleted", () => {
  test("starts just before where that line was, so no line comes twice", async () => {
    const t = newConvex();
    const anna = await joinGarden(t, ANNA);
    const at = PINNED_NOW - 30 * MINUTE;
    // In one millisecond, in this order: a line said, a join line, another line said.
    await seed(t, anna, [{ at: at - MINUTE, text: "earlier" }, { at, text: "first" }, { at, text: JOINED_WORLD, kind: "join" }, { at, text: "after" }]);
    const rows = await allRows(t);
    const join = rows.find((row) => row.kind === "join" && row.at === at)!;
    // A page stopped on the join line: its cursor carries where it was written.
    const cursor = { at, id: join._id, seq: join._creationTime };
    await t.run((ctx) => ctx.db.delete("worldChat", join._id));
    const page = (await asUser(t, ANNA).query(api.world.chatPage, { roomId: anna.roomId, before: cursor }))!;
    expect(texts(page.lines)).toEqual(["first", "earlier"]);
  });

  test("a page that stops on a line says where it was written", async () => {
    const t = newConvex();
    const anna = await joinGarden(t, ANNA);
    await seed(t, anna, Array.from({ length: CHAT_PAGE * 2 }, (_, i) => ({ at: PINNED_NOW - DAY + i * MINUTE, text: `line ${i}` })));
    const live = (await asUser(t, ANNA).query(api.world.chatLog, { roomId: anna.roomId, limit: CHAT_PAGE }))!;
    const last = live[live.length - 1];
    const page = (await asUser(t, ANNA).query(api.world.chatPage, { roomId: anna.roomId, before: { at: last.at, id: last.id } }))!;
    const rows = await allRows(t);
    const stop = rows.find((row) => row._id === page.next?.id)!;
    expect(page.next).toEqual({ at: stop.at, id: stop._id, seq: stop._creationTime });
  });
});

describe("paging over a log that is mostly old join and leave lines", () => {
  test("every line said comes back, no old join or leave line does, and paging ends", async () => {
    const t = newConvex();
    const anna = await joinGarden(t, ANNA);
    const rows: { at: number; text: string; kind?: "join" | "leave" }[] = [];
    // Three days: 30 join or leave lines between each line said.
    for (let i = 0; i < 1200; i++) {
      const at = PINNED_NOW - 3 * DAY + i * 3 * MINUTE;
      rows.push(i % 30 === 0 ? { at, text: `said ${i}` } : { at, text: i % 2 ? "left" : JOINED_WORLD, kind: i % 2 ? "leave" : "join" });
    }
    await seed(t, anna, rows);
    const { all, sizes } = await scrollBack(t, ANNA, anna.roomId);
    expect(texts(all.filter((line) => line.kind === undefined))).toEqual(
      rows
        .filter((row) => row.kind === undefined)
        .map((row) => row.text)
        .reverse()
    );
    // Only Anna's own join line, from now, and the seeded ones in the last hour.
    expect(all.filter((line) => line.kind !== undefined).every((line) => line.at >= PINNED_NOW - COMINGS_SHOWN_MS)).toBe(true);
    expect(new Set(all.map((line) => line.id)).size).toBe(all.length);
    // 1200 rows at most 500 a page: a handful of pages, never one per row.
    expect(sizes.length).toBeLessThanOrEqual(6);
  });
});

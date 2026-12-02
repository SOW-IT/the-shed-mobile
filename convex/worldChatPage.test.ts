import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { BACKYARD, CHAT_KEEP_MS, CHAT_LOG_SIZE, CHAT_PAGE, HOME } from "../shared/world";

// The World's log pages back through a week of chat: the newest page is the
// live chatLog subscription, and each older page is a one-off chatPage fetch
// that starts just before the oldest line already on screen.

const ANNA = "anna@sow.org.au";
const BEN = "ben@sow.org.au";
const CARA = "cara@sow.org.au";
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

type Line = { id: Id<"worldChat">; at: number; text: string; place?: string; kind?: "join" | "leave" };
type Cursor = { at: number; id?: Id<"worldChat"> };

const joinGarden = async (t: T, email: string) => asUser(t, email).mutation(api.world.join, {});

/** Lines said in the Garden by `email`, at the given times (oldest to newest as listed). */
const seed = (t: T, who: { roomId: Id<"worldRooms">; memberId: Id<"worldMembers"> }, email: string, ats: number[], extra: Partial<Doc<"worldChat">> = {}) =>
  t.run(async (ctx) => {
    for (const [i, at] of ats.entries()) {
      await ctx.db.insert("worldChat", { roomId: who.roomId, memberId: who.memberId, email, name: email.split("@")[0], text: `${email[0]} ${at - PINNED_NOW} #${i}`, at, place: "garden", ...extra });
    }
  });

const cursorOf = (line: Line): Cursor => ({ at: line.at, id: line.id });

/** The live page, then every older page until the start of the week. */
const scrollBack = async (t: T, email: string, roomId: Id<"worldRooms">, pages = Infinity) => {
  const viewer = asUser(t, email);
  const live = (await viewer.query(api.world.chatLog, { roomId, limit: CHAT_PAGE }))!;
  const all: Line[] = [...live];
  const sizes: number[] = [];
  let next: Cursor | null = live.length > 0 ? cursorOf(live[live.length - 1]) : null;
  while (next && sizes.length < pages) {
    const page = (await viewer.query(api.world.chatPage, { roomId, before: next }))!;
    sizes.push(page.lines.length);
    all.push(...page.lines);
    next = page.next;
  }
  return { live, all, sizes, ended: next === null };
};

const texts = (lines: readonly Line[]) => lines.map((line) => line.text);

describe("paging back through the week", () => {
  test("pages of CHAT_PAGE go back to the start of the week, each line once, newest first", async () => {
    const t = newConvex();
    const a = await joinGarden(t, ANNA);
    // 75 lines over six days, then a few too old to show.
    await seed(t, a, ANNA, Array.from({ length: 75 }, (_, i) => PINNED_NOW - 6 * DAY + i * 100 * MINUTE));
    await seed(t, a, ANNA, [PINNED_NOW - CHAT_KEEP_MS - MINUTE, PINNED_NOW - 9 * DAY]);
    const { live, all, sizes, ended } = await scrollBack(t, ANNA, a.roomId);
    // 75 said + Anna's own join line.
    expect(live).toHaveLength(CHAT_PAGE);
    expect(all).toHaveLength(76);
    expect(new Set(all.map((line) => line.id)).size).toBe(all.length);
    expect(all.map((line) => line.at)).toEqual([...all.map((line) => line.at)].sort((x, y) => y - x));
    expect(sizes).toEqual([CHAT_PAGE, CHAT_PAGE, 76 - 3 * CHAT_PAGE]);
    expect(ended).toBe(true);
    expect(all.some((line) => line.at < PINNED_NOW - CHAT_KEEP_MS)).toBe(false);
  });

  test("a busy week pages back 25 at a time, more than ten pages, to its edge and no further", async () => {
    expect(CHAT_PAGE).toBe(25);
    const t = newConvex();
    const a = await joinGarden(t, ANNA);
    // 300 lines spread over the week, the oldest a minute inside it, then one a minute past it.
    const span = CHAT_KEEP_MS - 2 * MINUTE;
    await seed(t, a, ANNA, Array.from({ length: 300 }, (_, i) => PINNED_NOW - CHAT_KEEP_MS + MINUTE + Math.round((span * i) / 299)));
    await seed(t, a, ANNA, [PINNED_NOW - CHAT_KEEP_MS - MINUTE]);
    const { live, all, sizes, ended } = await scrollBack(t, ANNA, a.roomId);
    // 300 said + Anna's join line: the live page, then eleven full pages and the one line left.
    expect(live).toHaveLength(25);
    expect(sizes).toEqual([...Array.from({ length: 11 }, () => 25), 1]);
    expect(ended).toBe(true);
    expect(all).toHaveLength(301);
    expect(new Set(all.map((line) => line.id)).size).toBe(301);
    expect(all.map((line) => line.at)).toEqual([...all.map((line) => line.at)].sort((x, y) => y - x));
    expect(Math.min(...all.map((line) => line.at))).toBe(PINNED_NOW - CHAT_KEEP_MS + MINUTE);
  });

  test("lines said in the same millisecond across a page's edge all show, once", async () => {
    const t = newConvex();
    const a = await joinGarden(t, ANNA);
    const b = await joinGarden(t, BEN);
    // A sweep can write several leave lines in one millisecond; here eight
    // share one, straddling the edge between the live page and the next.
    const tie = PINNED_NOW - 30 * MINUTE;
    await seed(t, a, ANNA, Array.from({ length: 10 }, (_, i) => tie - 1000 - i));
    for (let i = 0; i < 4; i++) {
      await seed(t, a, ANNA, [tie]);
      await seed(t, b, BEN, [tie]);
    }
    await seed(t, a, ANNA, Array.from({ length: 15 }, (_, i) => tie + 1000 + i));
    const { all, ended } = await scrollBack(t, ANNA, a.roomId);
    const written = await t.run((ctx) => ctx.db.query("worldChat").collect());
    expect(new Set(all.map((line) => line.id)).size).toBe(all.length);
    expect([...all.map((line) => line.id)].sort()).toEqual(written.map((row) => row._id).sort());
    expect(ended).toBe(true);
  });

  test("an empty week, or a cursor older than the week, ends at once", async () => {
    const t = newConvex();
    const a = await joinGarden(t, ANNA);
    const [join] = (await asUser(t, ANNA).query(api.world.chatLog, { roomId: a.roomId }))!;
    expect(await asUser(t, ANNA).query(api.world.chatPage, { roomId: a.roomId, before: cursorOf(join) })).toEqual({ lines: [], next: null });
    expect(await asUser(t, ANNA).query(api.world.chatPage, { roomId: a.roomId, before: { at: PINNED_NOW - CHAT_KEEP_MS, id: join.id } })).toEqual({ lines: [], next: null });
  });

  test("a line said while someone scrolls back shows only in the live page", async () => {
    const t = newConvex();
    const a = await joinGarden(t, ANNA);
    await seed(t, a, ANNA, Array.from({ length: 50 }, (_, i) => PINNED_NOW - DAY + i * MINUTE));
    const viewer = asUser(t, ANNA);
    const live = (await viewer.query(api.world.chatLog, { roomId: a.roomId, limit: CHAT_PAGE }))!;
    const first = (await viewer.query(api.world.chatPage, { roomId: a.roomId, before: cursorOf(live[live.length - 1]) }))!;
    vi.setSystemTime(PINNED_NOW + MINUTE);
    await viewer.mutation(api.world.say, { text: "said mid-scroll" });
    const second = (await viewer.query(api.world.chatPage, { roomId: a.roomId, before: first.next! }))!;
    expect(texts([...first.lines, ...second.lines])).not.toContain("said mid-scroll");
    const after = (await viewer.query(api.world.chatLog, { roomId: a.roomId, limit: CHAT_PAGE }))!;
    expect(after[0].text).toBe("said mid-scroll");
    const seen = [...live, ...first.lines, ...second.lines].map((line) => line.id);
    expect(new Set(seen).size).toBe(seen.length);
  });

  test("a page carries on past a cursor line that was deleted meanwhile", async () => {
    const t = newConvex();
    const a = await joinGarden(t, ANNA);
    await seed(t, a, ANNA, Array.from({ length: 40 }, (_, i) => PINNED_NOW - DAY + i * MINUTE));
    const live = (await asUser(t, ANNA).query(api.world.chatLog, { roomId: a.roomId, limit: CHAT_PAGE }))!;
    const edge = live[live.length - 1];
    await t.run((ctx) => ctx.db.delete("worldChat", edge.id));
    const page = (await asUser(t, ANNA).query(api.world.chatPage, { roomId: a.roomId, before: cursorOf(edge) }))!;
    // 40 said and Anna's join line, less the live page.
    expect(page.lines).toHaveLength(41 - CHAT_PAGE);
    expect(page.lines.every((line) => line.at < edge.at)).toBe(true);
  });

  test("a run of hidden lines ends a page early with a cursor, and the next page carries on", async () => {
    const t = newConvex();
    const a = await joinGarden(t, ANNA);
    await seed(t, a, ANNA, [PINNED_NOW - 2 * DAY]);
    // 600 lines from someone else's home sit between: Anna can't see them.
    const elsewhere = await t.run((ctx) => ctx.db.insert("worldRooms", { place: HOME, instance: 1, memberCount: 1 }));
    await seed(t, { roomId: elsewhere, memberId: a.memberId }, CARA, Array.from({ length: 600 }, (_, i) => PINNED_NOW - DAY + i), { place: HOME });
    const { all, sizes, ended } = await scrollBack(t, ANNA, a.roomId);
    expect(texts(all).filter((text) => text.startsWith("a "))).toHaveLength(1);
    expect(all.some((line) => line.text.startsWith("c "))).toBe(false);
    // Each run reads at most 500 rows, so the first older page comes back empty but not done.
    expect(sizes[0]).toBe(0);
    expect(ended).toBe(true);
  });

  test("a page that stops on lines you can't see doesn't say when they were said", async () => {
    const t = newConvex();
    const a = await joinGarden(t, ANNA);
    // With her join line, a live page of 20, all newer than the home's lines.
    await seed(t, a, ANNA, Array.from({ length: CHAT_PAGE - 1 }, (_, i) => PINNED_NOW - 60 * MINUTE + i));
    const elsewhere = await t.run((ctx) => ctx.db.insert("worldRooms", { place: HOME, instance: 1, memberCount: 1 }));
    // 600 lines at home over 20 minutes, a couple of seconds apart.
    const hiddenAts = Array.from({ length: 600 }, (_, i) => PINNED_NOW - DAY + i * 2017);
    await seed(t, { roomId: elsewhere, memberId: a.memberId }, CARA, hiddenAts, { place: HOME });
    const hidden = new Set((await t.run((ctx) => ctx.db.query("worldChat").collect())).filter((row) => row.place === HOME).map((row) => row._id as string));
    const live = (await asUser(t, ANNA).query(api.world.chatLog, { roomId: a.roomId, limit: CHAT_PAGE }))!;
    const page = (await asUser(t, ANNA).query(api.world.chatPage, { roomId: a.roomId, before: cursorOf(live[live.length - 1]) }))!;
    expect(page.lines).toEqual([]);
    expect(page.next).not.toBeNull();
    expect(page.next!.id).toBeUndefined();
    expect(page.next!.at % MINUTE).toBe(0);
    expect(hiddenAts).not.toContain(page.next!.at);
    expect(hidden.has(page.next!.id ?? "")).toBe(false);
    // And paging on from there still reaches the start of the week, each line once.
    const { all, ended } = await scrollBack(t, ANNA, a.roomId);
    expect(ended).toBe(true);
    expect(all).toHaveLength(CHAT_PAGE);
    expect(all.some((line) => hidden.has(line.id))).toBe(false);
  });

  test("someone not in the room gets nothing", async () => {
    const t = newConvex();
    const a = await joinGarden(t, ANNA);
    const [join] = (await asUser(t, ANNA).query(api.world.chatLog, { roomId: a.roomId }))!;
    expect(await asUser(t, CARA).query(api.world.chatPage, { roomId: a.roomId, before: { at: PINNED_NOW + 1, id: join.id } })).toBeNull();
  });
});

describe("paging shows nothing the live log would hide", () => {
  // Fewer than CHAT_LOG_SIZE lines in all, so one big chatLog read is the
  // whole week as the live log would show it; paging must give exactly that.
  const world = async () => {
    const t = newConvex();
    const a = await joinGarden(t, ANNA);
    const b = await joinGarden(t, BEN);
    const c = await joinGarden(t, CARA);
    const home = await t.run((ctx) => ctx.db.insert("worldRooms", { place: HOME, instance: 1, memberCount: 1 }));
    const yard = await t.run((ctx) => ctx.db.insert("worldRooms", { place: BACKYARD, instance: 1, memberCount: 1 }));
    const at = (i: number) => PINNED_NOW - 5 * DAY + i * 37 * MINUTE;
    for (let i = 0; i < 120; i++) {
      const pick = i % 6;
      if (pick === 0) await seed(t, a, ANNA, [at(i)]);
      if (pick === 1) await seed(t, b, BEN, [at(i)]);
      if (pick === 2) await seed(t, c, CARA, [at(i)]);
      // At home, and in a backyard without toWorld: stays in that room.
      if (pick === 3) await seed(t, { roomId: home, memberId: c.memberId }, CARA, [at(i)], { place: HOME });
      if (pick === 4) await seed(t, { roomId: yard, memberId: c.memberId }, CARA, [at(i)], { place: BACKYARD });
      // Said to the World from a backyard: everyone hears it.
      if (pick === 5) await seed(t, { roomId: yard, memberId: c.memberId }, CARA, [at(i)], { place: BACKYARD, toWorld: true });
    }
    // Recent join and leave lines show in the log, and so in its pages; old
    // ones show in neither (worldComings.test.ts).
    await seed(t, c, CARA, [PINNED_NOW - 30 * MINUTE], { kind: "leave", text: "left the World" });
    await seed(t, c, CARA, [at(3)], { kind: "leave", text: "left days ago" });
    return { t, a, b };
  };

  const samePages = async (t: T, email: string, roomId: Id<"worldRooms">) => {
    const whole = (await asUser(t, email).query(api.world.chatLog, { roomId, limit: CHAT_LOG_SIZE }))!;
    expect(whole.length).toBeLessThan(CHAT_LOG_SIZE);
    const { all, ended } = await scrollBack(t, email, roomId);
    expect(ended).toBe(true);
    expect(all).toEqual(whole);
    return all;
  };

  test("private places' lines stay in their room; lines said to the World, joins and leaves show", async () => {
    const { t, a } = await world();
    const all = await samePages(t, ANNA, a.roomId);
    expect(all.some((line) => line.place === HOME)).toBe(false);
    expect(all.filter((line) => line.place === BACKYARD)).toHaveLength(20);
    expect(all.some((line) => line.kind === "join")).toBe(true);
    expect(all.some((line) => line.kind === "leave")).toBe(true);
    expect(texts(all)).not.toContain("left days ago");
  });

  test("a member someone blocked is hidden from them in every page, both ways", async () => {
    const { t, a, b } = await world();
    await asUser(t, ANNA).mutation(api.world.block, { memberId: b.memberId });
    const annaSees = await samePages(t, ANNA, a.roomId);
    expect(annaSees.some((line) => line.text.startsWith("b "))).toBe(false);
    const benSees = await samePages(t, BEN, b.roomId);
    expect(benSees.some((line) => line.text.startsWith("a "))).toBe(false);
    expect(benSees.some((line) => line.text.startsWith("b "))).toBe(true);
  });
});

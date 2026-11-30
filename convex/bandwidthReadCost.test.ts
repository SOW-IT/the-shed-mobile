import { describe, expect, test } from "vitest";
import type { FunctionReference } from "convex/server";
import type { Id } from "./_generated/dataModel";
import { api } from "./_generated/api";
import { ADMIN, asUser, seeded, type T } from "../test/convexFixture";
import { BELLA, FIONA, HENRY, RACHEL, reimbursementSetup } from "../test/requestFlows";

// Database bandwidth is billed per byte read, and an index probe costs bytes even
// when it finds nothing, so these pin how many queries the busiest subscriptions
// make, not only how many documents they read.

const REQUESTS = 40;

const readCost = (
  t: T,
  email: string,
  query: FunctionReference<"query">,
  args: Record<string, unknown>
) =>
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

async function fortyRequests() {
  const t = await reimbursementSetup();
  for (let i = 0; i < REQUESTS; i++) {
    await asUser(t, RACHEL).mutation(api.requests.submit, { description: `r${i}`, amount: 100 + i });
  }
  const ids: Id<"requests">[] = (await asUser(t, RACHEL).query(api.requests.myRequests, {}))!.map(
    (request) => request._id
  );
  return { t, ids };
}

describe("unread comment counts over many threads", () => {
  test("read the newest comments once instead of probing every thread", async () => {
    const { t, ids } = await fortyRequests();
    for (const index of [3, 17, 30]) {
      await asUser(t, RACHEL).mutation(api.comments.add, { requestId: ids[index], body: "one" });
      await asUser(t, HENRY).mutation(api.comments.add, { requestId: ids[index], body: "two" });
    }
    await asUser(t, HENRY).mutation(api.comments.markRead, { requestId: ids[17] });
    await asUser(t, RACHEL).mutation(api.comments.add, { requestId: ids[17], body: "after" });

    const total = await readCost(t, HENRY, api.comments.unreadTotalForRequests, { requestIds: ids });
    // Thread 3 and 30: Rachel's one; thread 17: only the comment after Henry read it.
    expect(total.value).toBe(3);
    // Before, two index probes per thread: more than 80 queries.
    expect(total.queries).toBeLessThan(REQUESTS / 2);

    const mine = await readCost(t, RACHEL, api.comments.myUnreadTotal, {});
    expect(mine.value).toBe(3);
    expect(mine.queries).toBeLessThan(REQUESTS / 2);
  });

  test("give the same counts as asking about each thread on its own", async () => {
    const { t, ids } = await fortyRequests();
    for (const [index, author] of [[1, RACHEL], [1, BELLA], [8, FIONA], [8, RACHEL], [21, HENRY]] as const) {
      await asUser(t, author).mutation(api.comments.add, { requestId: ids[index], body: "hi" });
    }
    for (const id of ids.slice(0, 5)) {
      await asUser(t, FIONA).mutation(api.comments.markRead, { requestId: id });
    }
    await asUser(t, RACHEL).mutation(api.comments.add, { requestId: ids[1], body: "later" });
    for (const email of [HENRY, BELLA, FIONA, RACHEL]) {
      const together = (await asUser(t, email).query(api.comments.unreadCountsForRequests, {
        requestIds: ids,
      })) as Record<string, number>;
      const oneByOne: Record<string, number> = {};
      for (const id of ids) {
        const unread = await asUser(t, email).query(api.comments.unreadCountsForRequests, {
          requestIds: [id],
        });
        Object.assign(oneByOne, unread);
      }
      expect(together, email).toEqual(oneByOne);
    }
  });
});

describe("unread comment counts past the scan limit", () => {
  test("go back to counting each thread, with the same answer", async () => {
    const { t, ids } = await fortyRequests();
    await asUser(t, RACHEL).mutation(api.comments.add, { requestId: ids[2], body: "early" });
    await t.run(async (ctx) => {
      for (let i = 0; i < 201; i++) {
        await ctx.db.insert("requestComments", { requestId: ids[9], authorEmail: RACHEL, body: `${i}` });
      }
    });
    const total = await readCost(t, HENRY, api.comments.unreadTotalForRequests, { requestIds: ids });
    expect(total.value).toBe(202);
    expect(total.queries).toBeGreaterThan(REQUESTS * 2);
  });
});

describe("review queues that only count or collect ids", () => {
  test("skip the latest-event lookup each row needs only for its waiting time", async () => {
    const { t } = await fortyRequests();
    const costs = async () => ({
      toReview: await readCost(t, HENRY, api.requests.toReview, {}),
      reviewed: await readCost(t, HENRY, api.requests.reviewed, {}),
      summary: await readCost(t, HENRY, api.waitingOnMe.summary, {}),
    });
    const forty = await costs();
    expect((forty.toReview.value as { hod: unknown[] }).hod).toHaveLength(REQUESTS);
    expect(forty.reviewed.value).toEqual([]);
    expect(forty.summary.value).toMatchObject({ reimbursements: { toReview: REQUESTS } });

    const MORE = 10;
    for (let i = 0; i < MORE; i++) {
      await asUser(t, RACHEL).mutation(api.requests.submit, { description: `more${i}`, amount: 1 });
    }
    const fifty = await costs();
    expect(fifty.summary.value).toMatchObject({ reimbursements: { toReview: REQUESTS + MORE } });
    // The Review tab still looks up each row's latest event; the other two no longer do.
    expect(fifty.toReview.queries - forty.toReview.queries).toBeGreaterThanOrEqual(MORE);
    expect(fifty.reviewed.queries).toBe(forty.reviewed.queries);
    expect(fifty.summary.queries).toBe(forty.summary.queries);
  });
});

describe("your own profile", () => {
  test("doesn't read your sessions for a Last online it never shows", async () => {
    const t = await seeded();
    const own = () => readCost(t, ADMIN, api.profile.get, {});
    const userId = await t.run((ctx) => ctx.db.insert("users", { email: ADMIN }));
    const before = await own();
    await t.run(async (ctx) => {
      for (let i = 0; i < 10; i++) {
        const sessionId = await ctx.db.insert("authSessions", { userId, expirationTime: Date.now() });
        await ctx.db.insert("authRefreshTokens", { sessionId, expirationTime: Date.now() });
      }
    });
    const after = await own();
    expect(after.value).toMatchObject({ isMe: true, lastOnlineAt: null });
    expect(after.queries).toBe(before.queries);
    expect(after.documentsRead).toBe(before.documentsRead);
    // Someone else's profile still shows it: presence.test.ts.

  });
});

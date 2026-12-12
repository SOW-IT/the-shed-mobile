import { afterEach, describe, expect, test, vi } from "vitest";
import type { FunctionReference } from "convex/server";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { staffYearStartMs } from "../shared/flow";
import { DAY, YEAR, asUser, newConvex, type T } from "../test/convexFixture";
import { BELLA, FIONA, HENRY, RACHEL, reimbursementSetup } from "../test/requestFlows";

// A late-November review list: last staff year is over and almost all of it is paid,
// and this staff year is two months old.
const LAST_YEAR_PAID = 160;
const LAST_YEAR_OPEN = 8;
const LAST_YEAR_DECLINED = 4;
const THIS_YEAR_PAID = 20;
const THIS_YEAR_OPEN = 12;

const readCost = (t: T, email: string, query: FunctionReference<"query">) =>
  asUser(t, email).run(async (ctx) => {
    const before = await ctx.meta.getTransactionMetrics();
    const value: unknown = await ctx.runQuery(query, {});
    const after = await ctx.meta.getTransactionMetrics();
    return {
      value,
      documentsRead: after.documentsRead.used - before.documentsRead.used,
      bytesRead: after.bytesRead.used - before.bytesRead.used,
    };
  });

const receipt = { totalAmount: 100, recipients: [{ accountName: "R", bsb: "062000", accountNumber: "12345678", amount: 100 }] };
const approved = { approvedByHOD: "APPROVED", approvedByBudgetManager: "APPROVED", approvedByFinanceHead: "APPROVED" } as const;

async function insertYear(t: T, year: number, paid: number, open: number, declined: number) {
  let n = 0;
  const insert = (fields: Record<string, unknown>) => {
    vi.setSystemTime(staffYearStartMs(year) + ++n * 60_000);
    return t.run((ctx) =>
      ctx.db.insert("requests", {
        requesterEmail: RACHEL,
        department: "Marketing",
        description: `request ${year}-${n}`,
        amount: 100,
        approvedByHOD: "PENDING",
        approvedByBudgetManager: "PENDING",
        approvedByFinanceHead: "PENDING",
        ...fields,
      })
    );
  };
  for (let i = 0; i < paid; i++) {
    await insert({ ...approved, receipt, paid: true, paidAmount: 100, paidTime: staffYearStartMs(year) + DAY });
  }
  for (let i = 0; i < declined; i++) await insert({ approvedByHOD: "DECLINED", declineReason: "no" });
  for (let i = 0; i < open; i++) {
    const kind = i % 4;
    await insert(
      kind === 0 ? {} : kind === 1 ? { approvedByHOD: "APPROVED" } : kind === 2 ? approved : { ...approved, receipt, paid: false }
    );
  }
}

async function lateNovember() {
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  // Document creation times only move forward, so the old requests go in first.
  const t = newConvex();
  await insertYear(t, YEAR - 1, LAST_YEAR_PAID, LAST_YEAR_OPEN, LAST_YEAR_DECLINED);
  await insertYear(t, YEAR, THIS_YEAR_PAID, THIS_YEAR_OPEN, 0);
  vi.setSystemTime(staffYearStartMs(YEAR) + 59 * DAY);
  return await reimbursementSetup(t);
}

afterEach(() => {
  vi.useRealTimers();
});

describe("review queues skip paid requests", () => {
  test("reads stay near the open requests, not every request of two staff years", async () => {
    const t = await lateNovember();
    // Before the paid index every query here read all 204 requests (213-235 documents, ~85 KB).
    const unpaid = LAST_YEAR_OPEN + LAST_YEAR_DECLINED + THIS_YEAR_OPEN;
    const report: Record<string, { documentsRead: number; bytesRead: number }> = {};
    for (const [label, email, query] of [
      ["toReview (HOD)", HENRY, api.requests.toReview],
      ["toReview (Finance Head)", FIONA, api.requests.toReview],
      ["reviewed (Finance Head)", FIONA, api.requests.reviewed],
      ["waitingOnMe (Finance Head)", FIONA, api.waitingOnMe.summary],
      ["waitingOnMe (Budget Manager)", BELLA, api.waitingOnMe.summary],
    ] as const) {
      const { documentsRead, bytesRead } = await readCost(t, email, query);
      report[label] = { documentsRead, bytesRead };
    }
    if (process.env.READ_COST_REPORT) console.table(report);
    for (const [label, { documentsRead }] of Object.entries(report)) {
      expect(documentsRead, label).toBeLessThan(unpaid + 40);
    }
  });

  test("queues hold every open request of both years and nothing paid or declined", async () => {
    const t = await lateNovember();
    const queues = (await asUser(t, FIONA).query(api.requests.toReview, {}))!;
    const descriptions = (rows: { description: string }[]) => rows.map((r) => r.description).sort();
    expect(descriptions(queues.readyToPay)).toEqual(
      [`request ${YEAR - 1}-${LAST_YEAR_PAID + LAST_YEAR_DECLINED + 4}`, `request ${YEAR - 1}-${LAST_YEAR_PAID + LAST_YEAR_DECLINED + 8}`,
        `request ${YEAR}-${THIS_YEAR_PAID + 4}`, `request ${YEAR}-${THIS_YEAR_PAID + 8}`, `request ${YEAR}-${THIS_YEAR_PAID + 12}`].sort()
    );
    const hod = (await asUser(t, HENRY).query(api.requests.toReview, {}))!.hod;
    expect(hod).toHaveLength(LAST_YEAR_OPEN / 4 + THIS_YEAR_OPEN / 4);
    expect(hod.every((r) => r.canAct)).toBe(true);
    const all = (await asUser(t, FIONA).query(api.requests.allRequests, {}))!;
    expect(all).toHaveLength(THIS_YEAR_PAID + THIS_YEAR_OPEN + LAST_YEAR_OPEN);
    const times = all.map((r) => r._creationTime);
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });
});

describe("Finance's unread badge on All", () => {
  const listed = async (t: T) => ((await asUser(t, FIONA).query(api.requests.allRequests, {})) ?? []).map((r) => r._id);
  const badge = (t: T) => asUser(t, FIONA).query(api.comments.allRequestsUnreadTotal, {});
  /** What the badge asked before: every request the list holds, then its threads. */
  const badgeOfList = async (t: T) =>
    await asUser(t, FIONA).query(api.comments.unreadTotalForRequests, { requestIds: await listed(t) });
  const comment = (t: T, requestId: Id<"requests">, authorEmail: string) =>
    t.run((ctx) => ctx.db.insert("requestComments", { requestId, authorEmail, body: "hello" }));
  const commentOn = (t: T, description: string) =>
    t.run(async (ctx) => {
      for (const request of await ctx.db.query("requests").collect()) {
        if (request.description === description) await ctx.db.insert("requestComments", { requestId: request._id, authorEmail: RACHEL, body: "hello" });
      }
    });

  test("counts what the list's own threads count, without reading the list", async () => {
    const t = await lateNovember();
    const open = await listed(t);
    await comment(t, open[0], RACHEL);
    await comment(t, open[0], HENRY);
    await comment(t, open[0], FIONA);
    // Last staff year's still-open requests are on the list; its paid and declined ones aren't.
    await comment(t, open[open.length - 1], RACHEL);
    await commentOn(t, `request ${YEAR - 1}-1`);
    await commentOn(t, `request ${YEAR - 1}-${LAST_YEAR_PAID + 1}`);
    // This staff year's paid ones stay on it.
    await commentOn(t, `request ${YEAR}-1`);
    expect(await badge(t)).toBe(4);
    expect(await badgeOfList(t)).toBe(4);

    await asUser(t, FIONA).mutation(api.comments.markRead, { requestId: open[0] });
    expect(await badge(t)).toBe(2);
    expect(await badgeOfList(t)).toBe(2);

    // Reading the list for its ids read all 40 of its requests.
    const { documentsRead } = await readCost(t, FIONA, api.comments.allRequestsUnreadTotal);
    expect(documentsRead).toBeLessThan(THIS_YEAR_PAID + THIS_YEAR_OPEN);
  });

  test("still counts every thread once there are too many comments to read at once", async () => {
    const t = await lateNovember();
    const open = await listed(t);
    for (let i = 0; i < 205; i++) await comment(t, open[i % open.length], RACHEL);
    expect(await badge(t)).toBe(205);
    expect(await badgeOfList(t)).toBe(205);
  });

  test("is 0 for anyone who can't open All, signed in or not", async () => {
    const t = await lateNovember();
    await comment(t, (await listed(t))[0], BELLA);
    expect(await badge(t)).toBe(1);
    expect(await asUser(t, RACHEL).query(api.comments.allRequestsUnreadTotal, {})).toBe(0);
    expect(await t.query(api.comments.allRequestsUnreadTotal, {})).toBe(0);
  });
});

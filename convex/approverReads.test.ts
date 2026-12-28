import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { approvalEventsBy, makeApproverResolver } from "./requests";
import { departmentsHeadedBy, getApprovers } from "./model";
import { type T, YEAR, asUser, newConvex, pinClock } from "../test/convexFixture";
import { BELLA, DAN, HENRY, RACHEL, reimbursementSetup } from "../test/requestFlows";

pinClock();

const seededRandom = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

const pick = <V>(random: () => number, values: readonly V[]): V => values[Math.floor(random() * values.length)];

const recordingIndexes = (ctx: QueryCtx) => {
  const used: string[] = [];
  const db = new Proxy(ctx.db, {
    get(target, prop, receiver) {
      if (prop !== "query") return Reflect.get(target, prop, receiver) as unknown;
      return (table: Parameters<QueryCtx["db"]["query"]>[0]) => {
        const query = target.query(table);
        return new Proxy(query, {
          get(inner, name, innerReceiver) {
            if (name !== "withIndex") return Reflect.get(inner, name, innerReceiver) as unknown;
            return (index: string, range?: unknown) => {
              used.push(`${table}.${index}`);
              return (inner.withIndex as (i: string, r?: unknown) => unknown)(index, range);
            };
          },
        });
      };
    },
  });
  return { ctx: { ...ctx, db } as QueryCtx, used };
};

const HEADS = ["ann@sow.org.au", "Ann@sow.org.au", "ANN@SOW.ORG.AU", "", " ann@sow.org.au", "bob@sow.org.au"] as const;
const YEARS = [YEAR - 1, YEAR, YEAR + 1] as const;

const scannedHeads = (ctx: QueryCtx, year: number, email: string) =>
  ctx.db
    .query("departments")
    .withIndex("by_year_and_name", (q) => q.eq("year", year))
    .take(200)
    .then((departments) => departments.filter((d) => d.headEmail === email));

describe("departmentsHeadedBy", () => {
  test("finds the same departments, in the same order, as reading every department of the year", async () => {
    const t = newConvex();
    const random = seededRandom(1228);
    await t.run(async (ctx) => {
      for (let i = 0; i < 150; i++) {
        const head = random() < 0.2 ? undefined : pick(random, HEADS);
        await ctx.db.insert("departments", {
          year: pick(random, YEARS),
          name: `${pick(random, ["Events", "Finance", "Marketing", "Data and IT", "events"])} ${Math.floor(random() * 30)}`,
          division: pick(random, ["Governance", "Engagement"]),
          ...(head === undefined ? {} : { headEmail: head }),
        });
      }
    });
    await t.run(async (ctx) => {
      for (const year of [YEAR - 2, ...YEARS]) {
        for (const email of [...HEADS, "nobody@sow.org.au"]) {
          const found = await departmentsHeadedBy(ctx, year, email);
          expect(found).toEqual(await scannedHeads(ctx, year, email));
        }
      }
    });
  });

  test("reads only the departments the person heads", async () => {
    const t = newConvex();
    await t.run(async (ctx) => {
      await ctx.db.insert("departments", { year: YEAR, name: "Finance", division: "Governance", headEmail: HENRY });
      await ctx.db.insert("departments", { year: YEAR, name: "Events", division: "Engagement", headEmail: BELLA });
    });
    const used = await t.run(async (raw) => {
      const { ctx, used } = recordingIndexes(raw);
      expect((await departmentsHeadedBy(ctx, YEAR, HENRY)).map((d) => d.name)).toEqual(["Finance"]);
      return used;
    });
    expect(used).toEqual(["departments.by_year_and_headEmail"]);
  });
});

describe("makeApproverResolver", () => {
  test("reads a year's settings once however many departments it resolves, with the same answers", async () => {
    const t = await reimbursementSetup(undefined, { director: true });
    const departments = ["Marketing", "Finance", "Events", "Nowhere"];
    const { resolved, single, used } = await t.run(async (raw) => {
      const { ctx, used } = recordingIndexes(raw);
      const resolve = makeApproverResolver(ctx);
      const resolved = [];
      for (const department of departments) resolved.push(await resolve(YEAR, department));
      const single = [];
      for (const department of departments) single.push(await getApprovers(raw, YEAR, department));
      return { resolved, single, used };
    });
    expect(resolved).toEqual(single);
    expect(used.filter((index) => index === "yearSettings.by_year")).toHaveLength(1);
  });

  test("looks for the Director among the year's staff once when no Director is stored", async () => {
    const t = await reimbursementSetup(undefined, { director: true });
    await t.run(async (ctx) => {
      for (const settings of await ctx.db.query("yearSettings").collect()) {
        await ctx.db.patch("yearSettings", settings._id, { directorEmail: undefined });
      }
    });
    const departments = ["Marketing", "Finance", "Events"];
    const { resolved, single, used } = await t.run(async (raw) => {
      const { ctx, used } = recordingIndexes(raw);
      const resolve = makeApproverResolver(ctx);
      const resolved = [];
      for (const department of departments) resolved.push(await resolve(YEAR, department));
      const single = [];
      for (const department of departments) single.push(await getApprovers(raw, YEAR, department));
      return { resolved, single, used };
    });
    expect(resolved).toEqual(single);
    expect(resolved[0].directorEmail).toBe(DAN);
    expect(used.filter((index) => index === "staffProfiles.by_year")).toHaveLength(1);
  });
});

const APPROVALS = ["approved", "declined", "auto-approved"];
const ACTIONS = [...APPROVALS, "submitted", "paid", "commented"];

const scannedApprovals = async (ctx: QueryCtx, email: string) => {
  const found: Doc<"requestEvents">[] = [];
  for await (const event of ctx.db
    .query("requestEvents")
    .withIndex("by_actor", (q) => q.eq("actorEmail", email))
    .order("desc")) {
    if (APPROVALS.includes(event.action)) found.push(event);
  }
  return found;
};

const insertRequests = (t: T, count: number) =>
  t.run(async (ctx) => {
    const ids: Id<"requests">[] = [];
    for (let i = 0; i < count; i++) {
      ids.push(
        await ctx.db.insert("requests", {
          requesterEmail: RACHEL,
          department: "Marketing",
          description: `request ${i}`,
          amount: 10 + i,
          approvedByHOD: "APPROVED",
          approvedByBudgetManager: "APPROVED",
          approvedByFinanceHead: "APPROVED",
          paid: true,
        })
      );
    }
    return ids;
  });

describe("approvalEventsBy", () => {
  test("gives the caller's approvals newest first, exactly as reading all their events and skipping the rest", async () => {
    const t = newConvex();
    const random = seededRandom(42);
    const requests = await insertRequests(t, 40);
    await t.run(async (ctx) => {
      for (let i = 0; i < 400; i++) {
        await ctx.db.insert("requestEvents", {
          requestId: pick(random, requests),
          action: pick(random, ACTIONS),
          actorEmail: pick(random, [HENRY, BELLA]),
        });
      }
    });
    const { merged, scanned, used } = await t.run(async (raw) => {
      const { ctx, used } = recordingIndexes(raw);
      const merged: Id<"requestEvents">[] = [];
      for await (const event of approvalEventsBy(ctx, HENRY)) merged.push(event._id);
      const scanned = (await scannedApprovals(raw, HENRY)).map((event) => event._id);
      return { merged, scanned, used };
    });
    expect(merged.length).toBeGreaterThan(100);
    expect(merged).toEqual(scanned);
    expect(used.every((index) => index === "requestEvents.by_actor_and_action")).toBe(true);
  });

  test("ends at once for someone who approved nothing", async () => {
    const t = newConvex();
    const found = await t.run(async (ctx) => {
      const ids: Id<"requestEvents">[] = [];
      for await (const event of approvalEventsBy(ctx, HENRY)) ids.push(event._id);
      return ids;
    });
    expect(found).toEqual([]);
  });
});

describe("reviewed", () => {
  test("lists the same latest 50 requests as reading every event, each once, even when approved and later declined", async () => {
    const t = await reimbursementSetup(undefined, { director: true });
    const random = seededRandom(7);
    const requests = await insertRequests(t, 80);
    await t.run(async (ctx) => {
      for (let i = 0; i < 300; i++) {
        await ctx.db.insert("requestEvents", {
          requestId: pick(random, requests),
          action: pick(random, ACTIONS),
          actorEmail: HENRY,
        });
      }
      await ctx.db.insert("requestEvents", { requestId: requests[0], action: "approved", actorEmail: HENRY });
      await ctx.db.insert("requestEvents", { requestId: requests[0], action: "declined", actorEmail: HENRY });
    });
    const expected = await t.run(async (ctx) => {
      const ids: Id<"requests">[] = [];
      for (const event of await scannedApprovals(ctx, HENRY)) {
        if (!ids.includes(event.requestId)) ids.push(event.requestId);
      }
      return ids.slice(0, 50);
    });
    const reviewed = (await asUser(t, HENRY).query(api.requests.reviewed, {})) ?? [];
    expect(reviewed.map((r) => r._id)).toEqual(expected);
    expect(reviewed[0]._id).toBe(requests[0]);
    expect(new Set(reviewed.map((r) => r._id)).size).toBe(50);
  });
});

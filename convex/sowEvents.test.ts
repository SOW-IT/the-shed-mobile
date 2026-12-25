import { describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { ADMIN, asUser, pinClock, seeded, type T } from "../test/convexFixture";

const NOW = Date.UTC(2026, 10, 20, 2);
pinClock(NOW);

const HOUR = 3600_000;
const SOW = "SOW";
const at = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day, 8);

/** The list as kept, by the events' names, and the same worked out afresh from the events and their tags. */
const lists = (t: T) =>
  t.run(async (ctx) => {
    const named = async (rows: { eventId: Id<"events">; mode: string; dateStart: number }[]) =>
      (await Promise.all(rows.map(async (r) => `${r.mode} ${r.dateStart} ${(await ctx.db.get("events", r.eventId))?.name}`))).sort();
    const tags = new Map((await ctx.db.query("attendanceTags").collect()).map((tag) => [tag._id, tag]));
    const afresh = (await ctx.db.query("events").collect()).flatMap((e) => {
      const names = (e.tagIds ?? []).flatMap((id) => (tags.get(id)?.list === "events" ? [tags.get(id)?.name] : []));
      return names.includes("TWIG") ? [{ eventId: e._id, mode: names.includes("PPN") ? "ppn" : "twig", dateStart: e.dateStart }] : [];
    });
    return { kept: await named(await ctx.db.query("sowEvents").collect()), afresh: await named(afresh) };
  });

const inStep = async (t: T, count: number) => {
  const { kept, afresh } = await lists(t);
  expect(kept).toEqual(afresh);
  expect(kept).toHaveLength(count);
};

async function setup() {
  const t = await seeded();
  const admin = asUser(t, ADMIN);
  const ids = await t.run(async (ctx) => {
    const tag = (name: string, list: "events" | "weeklies" = "events") => ctx.db.insert("attendanceTags", { name, list });
    const tags = { twig: await tag("TWIG"), ppn: await tag("PPN"), camp: await tag("Camp"), weeklyTwig: await tag("TWIG", "weeklies") };
    const event = (name: string, dateStart: number, tagIds: Id<"attendanceTags">[]) =>
      ctx.db.insert("events", { name, dateStart, dateEnd: dateStart + HOUR, subgroups: [SOW], tagIds });
    const twig = await event("TWIG Oct", at(2026, 10, 12), [tags.twig]);
    await event("PPN Oct", at(2026, 10, 20), [tags.ppn, tags.twig]);
    await event("TWIG 2025", at(2025, 11, 10), [tags.twig]);
    await event("Camp", at(2026, 10, 25), [tags.camp]);
    await event("A weekly", at(2026, 10, 26), [tags.weeklyTwig]);
    return { ...tags, twigEvent: twig };
  });
  return { t, admin, ids };
}

const saveTags = async (t: T, change: Partial<{ name: string; list: "events" | "weeklies" }>, id: Id<"attendanceTags">, remove = false) => {
  const tag = await t.run((ctx) => ctx.db.get("attendanceTags", id));
  if (!tag) throw new Error("no such tag");
  await asUser(t, ADMIN).mutation(api.attendanceTags.saveAll, {
    tags: remove ? [] : [{ id, name: tag.name, list: tag.list, ...change }],
    deleteIds: remove ? [id] : [],
  });
};

describe("the list of TWIGs and PPNs", () => {
  test("is built once, then left alone until Monday's check", async () => {
    const { t } = await setup();
    await t.mutation(internal.sowEvents.keepSowEvents, {});
    await inStep(t, 3);
    const wrong = await t.run(async (ctx) => {
      const row = await ctx.db.query("sowEvents").first();
      if (row) await ctx.db.patch("sowEvents", row._id, { dateStart: 1 });
      return row;
    });
    expect(wrong).not.toBeNull();
    await t.mutation(internal.sowEvents.keepSowEvents, {}); // a Friday
    expect((await lists(t)).kept).toContain("twig 1 TWIG Oct");
    await t.mutation(internal.sowEvents.keepSowEvents, { force: true });
    await inStep(t, 3);
    if (wrong) await t.run((ctx) => ctx.db.patch("sowEvents", wrong._id, { dateStart: 1 }));
    vi.setSystemTime(at(2026, 11, 23)); // a Monday
    await t.mutation(internal.sowEvents.keepSowEvents, {});
    await inStep(t, 3);
  });

  test("follows events as they are made, moved, retagged and deleted", async () => {
    const { t, admin, ids } = await setup();
    await t.mutation(internal.sowEvents.keepSowEvents, {});
    const start = at(2026, 11, 9);
    const fields = { name: "TWIG Nov", dateStart: start, dateEnd: start + HOUR, subgroups: [SOW] };
    const eventId = await admin.mutation(api.events.create, { ...fields, tagIds: [ids.twig] });
    await inStep(t, 4);
    await admin.mutation(api.events.update, { eventId, ...fields, dateStart: start + HOUR, dateEnd: start + 2 * HOUR, tagIds: [ids.twig] });
    await inStep(t, 4);
    await admin.mutation(api.events.update, { eventId, ...fields, tagIds: [ids.twig, ids.ppn] });
    await inStep(t, 4);
    await admin.mutation(api.events.update, { eventId, ...fields, tagIds: [ids.camp] });
    await inStep(t, 3);
    await admin.mutation(api.events.update, { eventId, ...fields, tagIds: [ids.twig] });
    await inStep(t, 4);
    await admin.mutation(api.events.remove, { eventId });
    await inStep(t, 3);
  });

  test("follows a tag that is renamed, moved to the weeklies or deleted", async () => {
    const { t, ids } = await setup();
    await t.mutation(internal.sowEvents.keepSowEvents, {});
    await saveTags(t, { name: "PPN" }, ids.ppn);
    await inStep(t, 3);
    await saveTags(t, { name: "Prayer" }, ids.ppn);
    await inStep(t, 3);
    expect((await lists(t)).kept.filter((row) => row.startsWith("ppn"))).toEqual([]);
    await saveTags(t, { name: "PPN" }, ids.ppn);
    expect((await lists(t)).kept.filter((row) => row.startsWith("ppn"))).toHaveLength(1);
    await saveTags(t, {}, ids.ppn, true);
    await inStep(t, 3);
    await saveTags(t, { name: "Old TWIG" }, ids.twig);
    await inStep(t, 0);
  });

  test("Insights says the same with or without it, and stops reading every other event", async () => {
    const { t, admin } = await setup();
    await t.run(async (ctx) => {
      for (let i = 0; i < 300; i++) {
        await ctx.db.insert("events", { name: `Weekly ${i}`, dateStart: at(2026, 1, 1) + i * HOUR, dateEnd: at(2026, 1, 1) + (i + 1) * HOUR, subgroups: [SOW] });
      }
    });
    const read = (args: { mode: string; staffYear?: number }) =>
      admin.run(async (ctx) => {
        const before = await ctx.meta.getTransactionMetrics();
        const view = await ctx.runQuery(api.sowInsights.view, args);
        const after = await ctx.meta.getTransactionMetrics();
        return { view, documents: after.documentsRead.used - before.documentsRead.used };
      });
    const all = [{ mode: "twig" }, { mode: "ppn" }, { mode: "twig", staffYear: 2026 }];
    const before = await Promise.all(all.map(read));
    await t.mutation(internal.sowEvents.keepSowEvents, {});
    const after = await Promise.all(all.map(read));
    expect(after.map((r) => r.view)).toEqual(before.map((r) => r.view));
    expect(after[0].view?.years.map((y) => y.key)).toEqual(["2027", "2026"]);
    expect(before[0].documents).toBeGreaterThan(300);
    expect(after[0].documents).toBeLessThan(60);
  });
});

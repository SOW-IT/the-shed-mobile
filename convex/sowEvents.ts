import { v } from "convex/values";
import { internalMutation, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { sowModeOf, type SowMode } from "../shared/sowInsights";

const MAX_TAGS = 500;

type Tags = Map<Id<"attendanceTags">, Doc<"attendanceTags">>;

const modeOf = (event: Doc<"events">, tags: Tags) => sowModeOf((event.tagIds ?? []).flatMap((id) => tags.get(id) ?? []));

const allTags = async (ctx: QueryCtx): Promise<Tags> =>
  new Map((await ctx.db.query("attendanceTags").take(MAX_TAGS)).map((tag) => [tag._id, tag]));

const isBuilt = async (ctx: QueryCtx) => (await ctx.db.query("sowEvents").first()) !== null;

export type SowEventAt = { eventId: Id<"events">; dateStart: number };

/**
 * Every TWIG or PPN that has started, newest first. The Insights tab used to read every event there has ever been to find
 * these few; `sowEvents` lists them, kept in step by `syncSowEvent` and `rebuildSowEvents`. An empty list may not have
 * been built yet, so then the events themselves are read.
 */
export async function sowEventsUntil(ctx: QueryCtx, mode: SowMode, now: number): Promise<SowEventAt[]> {
  if (await isBuilt(ctx)) {
    const rows = await ctx.db
      .query("sowEvents")
      .withIndex("by_mode_and_dateStart", (q) => q.eq("mode", mode).lte("dateStart", now))
      .order("desc")
      .collect();
    return rows.map(({ eventId, dateStart }) => ({ eventId, dateStart }));
  }
  const tags = await allTags(ctx);
  const found: SowEventAt[] = [];
  for await (const event of ctx.db
    .query("events")
    .withIndex("by_dateStart", (q) => q.lte("dateStart", now))
    .order("desc")) {
    if (modeOf(event, tags) === mode) found.push({ eventId: event._id, dateStart: event.dateStart });
  }
  return found;
}

/** After an event is made, changed or deleted. A list that isn't built yet is left for `keepSowEvents`. */
export async function syncSowEvent(ctx: MutationCtx, eventId: Id<"events">) {
  if (!(await isBuilt(ctx))) return;
  const row = await ctx.db
    .query("sowEvents")
    .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
    .unique();
  const event = await ctx.db.get("events", eventId);
  const tags = await Promise.all((event?.tagIds ?? []).map((id) => ctx.db.get("attendanceTags", id)));
  const mode = sowModeOf(tags.filter((tag) => tag !== null));
  if (!event || !mode) {
    if (row) await ctx.db.delete("sowEvents", row._id);
  } else if (!row) await ctx.db.insert("sowEvents", { eventId, mode, dateStart: event.dateStart });
  else if (row.mode !== mode || row.dateStart !== event.dateStart) await ctx.db.patch("sowEvents", row._id, { mode, dateStart: event.dateStart });
}

/** Works the whole list out again: after a tag is renamed, moved to the other list or deleted, and weekly. */
export async function rebuildSowEvents(ctx: MutationCtx) {
  const tags = await allTags(ctx);
  const rows = new Map((await ctx.db.query("sowEvents").collect()).map((row) => [row.eventId, row]));
  for await (const event of ctx.db.query("events")) {
    const mode = modeOf(event, tags);
    if (!mode) continue;
    const row = rows.get(event._id);
    rows.delete(event._id);
    if (!row) await ctx.db.insert("sowEvents", { eventId: event._id, mode, dateStart: event.dateStart });
    else if (row.mode !== mode || row.dateStart !== event.dateStart) await ctx.db.patch("sowEvents", row._id, { mode, dateStart: event.dateStart });
  }
  for (const row of rows.values()) await ctx.db.delete("sowEvents", row._id);
}

/** Run daily (crons.ts): builds the list if there is none, and on Mondays checks all of it. `force` checks it now, for after a restore. */
export const keepSowEvents = internalMutation({
  args: { force: v.optional(v.boolean()) },
  handler: async (ctx, { force }) => {
    if (!force && (await isBuilt(ctx)) && new Date().getUTCDay() !== 1) return;
    await rebuildSowEvents(ctx);
  },
});

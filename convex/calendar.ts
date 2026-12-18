import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import { mutation, MutationCtx, query } from "./_generated/server";
import {
  calendarCategoryOf,
  entryCategory,
  entryProblem,
  MAX_SPAN_MS,
  normalizeEntry,
} from "../shared/calendar";
import { entryChanges } from "../shared/calendarAudit";
import { normalizeSubgroups } from "../shared/rollcall";
import { logCalendarAction } from "./calendarAudit";
import { entryFields } from "./calendarData";
import { openableEventRequest } from "./eventRequestAccess";
import { calendarSyncConfigured } from "./googleCalendar";
import { viewsAsAdmin } from "./actingAs";
import { type CallerContext, Ctx, isAdminProfile, optionalProfile, requireProfile } from "./model";

const RANGE_LIMIT = 500;
const LONGEST_EVENT_MS = MAX_SPAN_MS;

const canEditEntry = async (ctx: Ctx, caller: CallerContext, entry: Doc<"calendarEntries">) =>
  entry.createdBy === caller.email || (await isAdminProfile(ctx, caller.profile));

async function checkedEntry(_ctx: Ctx, args: Omit<Doc<"calendarEntries">, "_id" | "_creationTime" | "createdBy">) {
  const entry = normalizeEntry(args);
  const problem = entryProblem(entry);
  if (problem) throw new ConvexError(problem);
  return entry;
}

async function requireEditableEntry(ctx: MutationCtx, id: Id<"calendarEntries">) {
  const caller = await requireProfile(ctx);
  const entry = await ctx.db.get("calendarEntries", id);
  if (!entry) throw new ConvexError("We couldn't find that calendar entry. It may have been deleted.");
  if (entry.eventRequestId) {
    throw new ConvexError("This comes from an event request, so change it there.");
  }
  if (!(await canEditEntry(ctx, caller, entry))) {
    throw new ConvexError("Only whoever added it, or an admin, can change this entry.");
  }
  return { caller, entry };
}

// When an entry starts taking attendance it becomes an attendance event: the
// event is created and the entry removed in the same transaction.
export async function replaceEntryWithEvent(
  ctx: MutationCtx,
  entryId: Id<"calendarEntries">,
  insertEvent: () => Promise<Id<"events">>
) {
  const { caller, entry } = await requireEditableEntry(ctx, entryId);
  await ctx.db.delete("calendarEntries", entryId);
  await syncEntry(ctx, entryId);
  const eventId = await insertEvent();
  await logCalendarAction(ctx, caller.email, "attendance", entryId, entry, { eventId });
  return eventId;
}

export async function syncEntry(ctx: MutationCtx, entryId: Id<"calendarEntries">) {
  if (calendarSyncConfigured()) {
    await ctx.scheduler.runAfter(0, internal.googleCalendar.syncEntry, { entryId });
  }
}

export const addEntry = mutation({
  args: entryFields,
  handler: async (ctx, args) => {
    const caller = await requireProfile(ctx);
    const fields = await checkedEntry(ctx, args);
    const id = await ctx.db.insert("calendarEntries", { ...fields, createdBy: caller.email });
    await logCalendarAction(ctx, caller.email, "added", id, fields);
    await syncEntry(ctx, id);
    return id;
  },
});

export const updateEntry = mutation({
  args: { id: v.id("calendarEntries"), ...entryFields },
  handler: async (ctx, { id, ...args }) => {
    const { caller, entry } = await requireEditableEntry(ctx, id);
    const fields = await checkedEntry(ctx, args);
    await ctx.db.patch("calendarEntries", id, fields);
    const changes = entryChanges(entry, fields);
    if (changes.length > 0) await logCalendarAction(ctx, caller.email, "edited", id, fields, { changes });
    await syncEntry(ctx, id);
    return null;
  },
});

export const removeEntry = mutation({
  args: { id: v.id("calendarEntries") },
  handler: async (ctx, { id }) => {
    const { caller, entry } = await requireEditableEntry(ctx, id);
    await ctx.db.delete("calendarEntries", id);
    await logCalendarAction(ctx, caller.email, "removed", id, entry);
    await syncEntry(ctx, id);
    return null;
  },
});

// Every attendance event and calendar entry that touches the window.
export const range = query({
  args: { from: v.number(), to: v.number() },
  handler: async (ctx, { from, to }) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    // Skip ones that ended before the window as they're read, so they can't fill the cap.
    const events: Doc<"events">[] = [];
    for await (const event of ctx.db
      .query("events")
      .withIndex("by_dateStart", (q) => q.gte("dateStart", from - LONGEST_EVENT_MS).lt("dateStart", to))) {
      if (event.dateEnd < from) continue;
      events.push(event);
      if (events.length >= RANGE_LIMIT) break;
    }
    const entries: Doc<"calendarEntries">[] = [];
    for await (const entry of ctx.db
      .query("calendarEntries")
      .withIndex("by_dateStart", (q) => q.gte("dateStart", from - LONGEST_EVENT_MS).lt("dateStart", to))) {
      if (entry.dateEnd < from) continue;
      entries.push(entry);
      if (entries.length >= RANGE_LIMIT) break;
    }
    const tagIds = [...new Set(events.flatMap((event) => event.tagIds ?? []))];
    const tags = new Map(
      (await Promise.all(tagIds.map((id) => ctx.db.get("attendanceTags", id)))).flatMap((tag) =>
        tag ? [[tag._id, tag] as const] : []
      )
    );
    const isAdmin = await viewsAsAdmin(ctx, caller);
    const fromEvents = await Promise.all(events.map(async (event) => {
      const eventTags = (event.tagIds ?? []).flatMap((id) => {
        const tag = tags.get(id);
        return tag ? [tag] : [];
      });
      return {
        kind: "attendance" as const,
        id: event._id,
        name: event.name,
        dateStart: event.dateStart,
        dateEnd: event.dateEnd,
        subgroups: normalizeSubgroups(event.subgroups),
        category: calendarCategoryOf(event, eventTags),
        tags: eventTags.map((tag) => ({ name: tag.name, colour: tag.colour })),
        colour: null as string | null,
        notes: null,
        due: null,
        eventRequestId: await openableEventRequest(ctx, caller, event.eventRequestId),
        fromEventRequest: event.eventRequestId !== undefined,
        canEdit: false,
      };
    }));
    const fromEntries = await Promise.all(entries.map(async (entry) => ({
      kind: "entry" as const,
      id: entry._id,
      name: entry.name,
      dateStart: entry.dateStart,
      dateEnd: entry.dateEnd,
      subgroups: [] as string[],
      category: entryCategory(entry),
      tags: [],
      colour: entry.colour ?? null,
      notes: entry.notes ?? null,
      due: entry.due ?? null,
      eventRequestId: await openableEventRequest(ctx, caller, entry.eventRequestId),
      fromEventRequest: entry.eventRequestId !== undefined,
      // One from an event request follows the request instead.
      canEdit: !entry.eventRequestId && (isAdmin || entry.createdBy === caller.email),
    })));
    return [...fromEvents, ...fromEntries];
  },
});

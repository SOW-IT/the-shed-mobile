import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, type MutationCtx, query } from "./_generated/server";
import { requireEmail } from "./model";
import { parseDayKey } from "../shared/calendar";
import {
  hasDevotionalContent,
  latestDevotionalDate,
  monthBounds,
  sameDevotionalContent,
  validateDevotionalDate,
  validateDevotionalInput,
  validateDevotionalMonth,
} from "../shared/devotionals";
import { effectiveSharingLevel } from "../shared/devotionalGroups";

const devotionalRowValidator = v.object({
  date: v.string(),
  passage: v.string(),
  notes: v.string(),
  prayerPoints: v.string(),
  updatedAt: v.number(),
});

export const byDate = query({
  args: { date: v.string() },
  returns: v.union(v.null(), devotionalRowValidator),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const key = parseDayKey(args.date);
    if (!key) return null;
    const row = await ctx.db
      .query("devotionals")
      .withIndex("by_email_and_date", (q) => q.eq("email", email).eq("date", key))
      .unique();
    if (!row) return null;
    return {
      date: row.date,
      passage: row.passage,
      notes: row.notes,
      prayerPoints: row.prayerPoints,
      updatedAt: row.updatedAt,
    };
  },
});

export const byMonth = query({
  args: { year: v.number(), month: v.number() },
  returns: v.array(devotionalRowValidator),
  handler: async (ctx, { year, month }) => {
    const email = await requireEmail(ctx);
    if (!validateDevotionalMonth(year, month)) {
      throw new ConvexError("Pick a valid month.");
    }
    const { from, to } = monthBounds(year, month);
    const rows = await ctx.db
      .query("devotionals")
      .withIndex("by_email_and_date", (q) => q.eq("email", email).gte("date", from).lte("date", to))
      .take(31);
    return rows.map((row) => ({
      date: row.date,
      passage: row.passage,
      notes: row.notes,
      prayerPoints: row.prayerPoints,
      updatedAt: row.updatedAt,
    }));
  },
});

export const save = mutation({
  args: {
    date: v.string(),
    passage: v.string(),
    notes: v.string(),
    prayerPoints: v.string(),
    base: v.union(v.number(), v.null()),
  },
  returns: v.union(
    v.object({
      status: v.literal("saved"),
      date: v.string(),
      passage: v.string(),
      deleted: v.boolean(),
      updatedAt: v.number(),
    }),
    v.object({ status: v.literal("conflict"), date: v.string() })
  ),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const now = Date.now();
    const dateCheck = validateDevotionalDate(args.date, latestDevotionalDate(now));
    if (!dateCheck.ok) throw new ConvexError(dateCheck.error);

    const contentCheck = validateDevotionalInput({
      passage: args.passage,
      notes: args.notes,
      prayerPoints: args.prayerPoints,
    });
    if (!contentCheck.ok) throw new ConvexError(contentCheck.error);

    const content = contentCheck.normalized;
    const date = dateCheck.date;
    const existing = await ctx.db
      .query("devotionals")
      .withIndex("by_email_and_date", (q) => q.eq("email", email).eq("date", date))
      .unique();
    const keep = hasDevotionalContent(content);

    if (existing ? sameDevotionalContent(existing, content) : !keep) {
      return {
        status: "saved" as const,
        date,
        passage: content.passage,
        deleted: !existing,
        updatedAt: existing?.updatedAt ?? now,
      };
    }
    if ((existing?.updatedAt ?? null) !== args.base) return { status: "conflict" as const, date };

    if (!keep) {
      if (existing) await ctx.db.delete("devotionals", existing._id);
      return { status: "saved" as const, date, passage: "", deleted: true, updatedAt: now };
    }
    if (existing) {
      await ctx.db.patch("devotionals", existing._id, { ...content, updatedAt: now });
    } else {
      await ctx.db.insert("devotionals", { email, date, ...content, updatedAt: now });
    }
    return { status: "saved" as const, date, passage: content.passage, deleted: false, updatedAt: now };
  },
});

/** Rows moved from each table in one go: an entry can hold 40,000 characters. */
const MOVE_BATCH = 50;

const joined = (before: string, after: string) =>
  before.trim() === after.trim() ? after : [before, after].filter((text) => text.trim()).join("\n\n");

const accountsWith = (ctx: MutationCtx, email: string) =>
  ctx.db
    .query("users")
    .withIndex("email", (q) => q.eq("email", email))
    .take(2);

/**
 * Brings someone's devotionals, groups and sharing choice to their new email. A profile can be matched to the wrong
 * person, and these are private, so nothing moves while an account still has the old email or two have the new one.
 * If they wrote under the new email before this ran, one day's words are joined and the choice that shares less is kept.
 */
export const moveToEmail = internalMutation({
  args: { from: v.string(), to: v.string() },
  returns: v.null(),
  handler: async (ctx, { from, to }) => {
    if (from === to) return null;
    if ((await accountsWith(ctx, from)).length > 0 || (await accountsWith(ctx, to)).length !== 1) return null;
    const entries = await ctx.db
      .query("devotionals")
      .withIndex("by_email_and_date", (q) => q.eq("email", from))
      .take(MOVE_BATCH);
    for (const entry of entries) {
      const taken = await ctx.db
        .query("devotionals")
        .withIndex("by_email_and_date", (q) => q.eq("email", to).eq("date", entry.date))
        .unique();
      if (!taken) {
        await ctx.db.patch("devotionals", entry._id, { email: to });
        continue;
      }
      if (!sameDevotionalContent(entry, taken)) {
        const besideTheirs = taken.passage && entry.passage && taken.passage !== entry.passage;
        await ctx.db.patch("devotionals", taken._id, {
          passage: taken.passage || entry.passage,
          notes: joined(besideTheirs ? `${entry.passage}\n${entry.notes}` : entry.notes, taken.notes),
          prayerPoints: joined(entry.prayerPoints, taken.prayerPoints),
          updatedAt: Date.now(),
        });
      }
      await ctx.db.delete("devotionals", entry._id);
    }

    const reminders = await ctx.db
      .query("devotionalReminderLogs")
      .withIndex("by_email_and_date", (q) => q.eq("email", from))
      .take(MOVE_BATCH);
    for (const reminder of reminders) {
      const taken = await ctx.db
        .query("devotionalReminderLogs")
        .withIndex("by_email_and_date", (q) => q.eq("email", to).eq("date", reminder.date))
        .first();
      if (taken) await ctx.db.delete("devotionalReminderLogs", reminder._id);
      else await ctx.db.patch("devotionalReminderLogs", reminder._id, { email: to });
    }

    const settings = await ctx.db
      .query("devotionalSharingSettings")
      .withIndex("by_email", (q) => q.eq("email", from))
      .take(MOVE_BATCH);
    for (const setting of settings) {
      const taken = await ctx.db
        .query("devotionalSharingSettings")
        .withIndex("by_email", (q) => q.eq("email", to))
        .first();
      if (taken) {
        await ctx.db.patch("devotionalSharingSettings", taken._id, { level: effectiveSharingLevel(taken.level, setting.level) });
        await ctx.db.delete("devotionalSharingSettings", setting._id);
      } else {
        await ctx.db.patch("devotionalSharingSettings", setting._id, { email: to });
      }
    }

    const owned = await ctx.db
      .query("devotionalGroups")
      .withIndex("by_ownerEmail", (q) => q.eq("ownerEmail", from))
      .take(MOVE_BATCH);
    for (const group of owned) await ctx.db.patch("devotionalGroups", group._id, { ownerEmail: to });

    const memberships = await ctx.db
      .query("devotionalGroupMembers")
      .withIndex("by_email_and_status_and_groupEndDate", (q) => q.eq("email", from))
      .take(MOVE_BATCH);
    for (const membership of memberships) {
      const taken = await ctx.db
        .query("devotionalGroupMembers")
        .withIndex("by_groupId_and_email", (q) => q.eq("groupId", membership.groupId).eq("email", to))
        .unique();
      if (!taken) {
        await ctx.db.patch("devotionalGroupMembers", membership._id, { email: to });
        continue;
      }
      const group = await ctx.db.get("devotionalGroups", membership.groupId);
      if (membership.status !== "member") {
        await ctx.db.delete("devotionalGroupMembers", membership._id);
      } else if (taken.status !== "member") {
        await ctx.db.delete("devotionalGroupMembers", taken._id);
        await ctx.db.patch("devotionalGroupMembers", membership._id, { email: to });
      } else {
        if (group) {
          await ctx.db.patch("devotionalGroups", group._id, { memberCount: Math.max(1, group.memberCount - 1) });
          await ctx.db.patch("devotionalGroupMembers", taken._id, {
            sharingLevel: effectiveSharingLevel(taken.sharingLevel ?? group.sharingLevel, membership.sharingLevel),
          });
        }
        await ctx.db.delete("devotionalGroupMembers", membership._id);
      }
    }

    if ([entries, reminders, settings, owned, memberships].some((rows) => rows.length === MOVE_BATCH)) {
      await ctx.scheduler.runAfter(0, internal.devotionals.moveToEmail, { from, to });
    }
    return null;
  },
});

import { ConvexError, v } from "convex/values";
import { parseDayKey } from "../shared/calendar";
import { isDateInRange } from "../shared/devotionalGroups";
import { earliestTodayDevotionalDate, monthBounds, validateDevotionalInput, validateDevotionalMonth } from "../shared/devotionals";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { GROUP_LIMIT, membershipOf } from "./devotionalGroups";
import { type Ctx, requireEmail } from "./model";

const passageOn = (ctx: Ctx, groupId: Id<"devotionalGroups">, date: string) =>
  ctx.db
    .query("devotionalGroupPassages")
    .withIndex("by_groupId_and_date", (q) => q.eq("groupId", groupId).eq("date", date))
    .unique();

export const set = mutation({
  args: { groupId: v.id("devotionalGroups"), date: v.string(), passage: v.string() },
  returns: v.null(),
  handler: async (ctx, { groupId, ...args }) => {
    const email = await requireEmail(ctx);
    const group = await ctx.db.get("devotionalGroups", groupId);
    if (!group) throw new ConvexError("We couldn't find that group. It may have been deleted.");
    if (group.ownerEmail !== email) throw new ConvexError("Only the group owner can choose the group's passage.");
    const date = parseDayKey(args.date);
    if (!date || !isDateInRange(date, group.startDate, group.endDate)) {
      throw new ConvexError("Choose a day between the group's start and end dates.");
    }
    if (date < earliestTodayDevotionalDate(Date.now())) throw new ConvexError("You can only choose the passage for today or a later day.");
    const checked = validateDevotionalInput({ passage: args.passage, notes: "", prayerPoints: "" });
    if (!checked.ok) throw new ConvexError(checked.error);
    const { passage } = checked.normalized;
    const existing = await passageOn(ctx, groupId, date);
    if (!passage) {
      if (existing) await ctx.db.delete("devotionalGroupPassages", existing._id);
    } else if (existing) {
      await ctx.db.patch("devotionalGroupPassages", existing._id, { passage });
    } else {
      await ctx.db.insert("devotionalGroupPassages", { groupId, date, passage });
    }
    return null;
  },
});

export const month = query({
  args: { groupId: v.id("devotionalGroups"), year: v.number(), month: v.number() },
  returns: v.record(v.string(), v.string()),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    if (!validateDevotionalMonth(args.year, args.month)) throw new ConvexError("Pick a valid month.");
    if ((await membershipOf(ctx, args.groupId, email))?.status !== "member") return {};
    const { from, to } = monthBounds(args.year, args.month);
    const rows = await ctx.db
      .query("devotionalGroupPassages")
      .withIndex("by_groupId_and_date", (q) => q.eq("groupId", args.groupId).gte("date", from).lte("date", to))
      .take(31);
    return Object.fromEntries(rows.map((row) => [row.date, row.passage]));
  },
});

export const forMe = query({
  args: { date: v.string() },
  returns: v.array(v.object({ groupId: v.id("devotionalGroups"), groupName: v.string(), passage: v.string() })),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const date = parseDayKey(args.date);
    if (!date) return [];
    const memberships = await ctx.db
      .query("devotionalGroupMembers")
      .withIndex("by_email_and_status_and_groupEndDate", (q) => q.eq("email", email).eq("status", "member"))
      .take(GROUP_LIMIT);
    const passages = [];
    for (const { groupId } of memberships) {
      const row = await passageOn(ctx, groupId, date);
      const group = row && (await ctx.db.get("devotionalGroups", groupId));
      if (group && isDateInRange(date, group.startDate, group.endDate)) passages.push({ groupId, groupName: group.name, passage: row.passage });
    }
    return passages;
  },
});

import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  ActionCtx,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  QueryCtx,
} from "./_generated/server";
import { stillWantsGroupPush } from "./devotionalGroups";
import { optionalEmail, requireEmail } from "./model";
import { unreadCountOf } from "./notifications";

export type PushTarget = { token: string; badge: number };

export const register = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const existing = await ctx.db
      .query("pushTokens")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (existing) {
      if (existing.email !== email) {
        await ctx.db.patch("pushTokens", existing._id, { email });
      }
      return null;
    }
    await ctx.db.insert("pushTokens", { email, token: args.token });
    return null;
  },
});

export const unregister = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const email = await optionalEmail(ctx);
    if (!email) return null;
    const existing = await ctx.db
      .query("pushTokens")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (existing?.email === email) await ctx.db.delete("pushTokens", existing._id);
    return null;
  },
});

const targetsFor = async (ctx: QueryCtx, email: string): Promise<PushTarget[]> => {
  const rows = await ctx.db
    .query("pushTokens")
    .withIndex("by_email", (q) => q.eq("email", email))
    .take(20);
  if (rows.length === 0) return [];
  const badge = await unreadCountOf(ctx, email);
  return rows.map((row) => ({ token: row.token, badge }));
};

export const tokensForEmail = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args): Promise<PushTarget[]> => await targetsFor(ctx, args.email),
});

export const removeToken = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("pushTokens")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (existing) await ctx.db.delete("pushTokens", existing._id);
    return null;
  },
});

const EXPO_BATCH = 100;

type ExpoErrorDetails = { error?: string; apns?: { reason?: string } };

const isDeadToken = (details: ExpoErrorDetails | undefined) =>
  details?.error === "DeviceNotRegistered" || details?.apns?.reason === "BadDeviceToken";

async function pushToTokens(
  ctx: ActionCtx,
  targets: PushTarget[],
  message: { title: string; body: string; url?: string }
): Promise<void> {
  const receipts: { id: string; token: string }[] = [];
  for (let start = 0; start < targets.length; start += EXPO_BATCH) {
    const batch = targets.slice(start, start + EXPO_BATCH);
    let result: {
      data?: { status: string; id?: string; details?: ExpoErrorDetails }[];
    };
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          batch.map(({ token, badge }) => ({
            to: token,
            sound: "default",
            title: message.title,
            body: message.body,
            badge,
            data: message.url ? { url: message.url } : {},
          }))
        ),
      });
      if (!response.ok) {
        console.error("Expo push error", response.status, await response.text());
        continue;
      }
      result = (await response.json()) as typeof result;
    } catch (error) {
      console.error("Expo push failed", error);
      continue;
    }
    for (let i = 0; i < (result.data ?? []).length; i++) {
      const ticket = result.data![i];
      if (ticket.status === "error" && isDeadToken(ticket.details)) {
        await ctx.runMutation(internal.push.removeToken, { token: batch[i].token });
      } else if (ticket.status === "ok" && ticket.id) {
        receipts.push({ id: ticket.id, token: batch[i].token });
      }
    }
  }
  if (receipts.length > 0) {
    await ctx.scheduler.runAfter(15 * 60 * 1000, internal.push.checkReceipts, {
      receipts,
    });
  }
}

export const send = internalAction({
  args: {
    to: v.string(),
    title: v.string(),
    body: v.string(),
    url: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const targets: PushTarget[] = await ctx.runQuery(internal.push.tokensForEmail, {
      email: args.to,
    });
    await pushToTokens(ctx, targets, args);
    return null;
  },
});

export const tokensForEmails = internalQuery({
  args: { emails: v.array(v.string()), devotionalGroupId: v.optional(v.id("devotionalGroups")) },
  handler: async (ctx, args): Promise<PushTarget[]> => {
    const targets: PushTarget[] = [];
    for (const email of args.emails) {
      if (args.devotionalGroupId && !(await stillWantsGroupPush(ctx, args.devotionalGroupId, email))) continue;
      targets.push(...(await targetsFor(ctx, email)));
    }
    return targets;
  },
});

export const sendMany = internalAction({
  args: {
    to: v.array(v.string()),
    title: v.string(),
    body: v.string(),
    url: v.optional(v.string()),
    // Set for a push only the group's members should get.
    devotionalGroupId: v.optional(v.id("devotionalGroups")),
  },
  handler: async (ctx, args) => {
    const targets: PushTarget[] = await ctx.runQuery(internal.push.tokensForEmails, {
      emails: args.to,
      devotionalGroupId: args.devotionalGroupId,
    });
    await pushToTokens(ctx, targets, { title: args.title, body: args.body, url: args.url });
    return null;
  },
});

export const checkReceipts = internalAction({
  args: {
    receipts: v.array(v.object({ id: v.string(), token: v.string() })),
  },
  handler: async (ctx, args) => {
    let result: {
      data?: Record<string, { status: string; details?: ExpoErrorDetails }>;
    };
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/getReceipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: args.receipts.map((r) => r.id) }),
      });
      if (!response.ok) {
        console.error("Expo receipts error", response.status, await response.text());
        return null;
      }
      result = (await response.json()) as typeof result;
    } catch (error) {
      console.error("Expo receipts fetch failed", error);
      return null;
    }
    for (const { id, token } of args.receipts) {
      const receipt = result.data?.[id];
      if (receipt?.status === "error" && isDeadToken(receipt.details)) {
        await ctx.runMutation(internal.push.removeToken, { token });
      }
    }
    return null;
  },
});

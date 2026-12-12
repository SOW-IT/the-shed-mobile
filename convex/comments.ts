import { ConvexError, v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { mutation, query, QueryCtx } from "./_generated/server";
import { lensFor } from "./actingAs";
import {
  type CallerContext,
  commentBody,
  currentStaffYear,
  getApprovers,
  memoAsync,
  optionalProfile,
  requireProfile,
  resolveName,
  withDelegatesForYear,
} from "./model";
import {
  actionOwnerEmail,
  canSeeRequest,
  involvedApproverEmails,
  isOpenAcrossYears,
  makeRequestVisibility,
  mineTabRequests,
  notify,
  openRequestsAcrossYears,
  requestUrl,
  seesAllRequests,
  viewsRequest,
} from "./requests";
import { ALLOWED_REACTIONS, APPROVED, eventStaffYear } from "../shared/flow";
import { formatAmount } from "../shared/money";

export const add = mutation({
  args: { requestId: v.id("requests"), body: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireProfile(ctx);
    const { email } = caller;
    const body = commentBody(args.body);
    const request = await ctx.db.get("requests", args.requestId);
    if (!request || !(await canSeeRequest(ctx, caller, request))) {
      throw new ConvexError("We couldn't find that request. It may have been removed.");
    }

    const commentId = await ctx.db.insert("requestComments", {
      requestId: args.requestId,
      authorEmail: email,
      body,
    });

    const recipients = new Set<string>();
    const owner = await actionOwnerEmail(ctx, request);
    const reqYear = eventStaffYear(request._creationTime);
    if (owner && owner !== email) {
      for (const year of new Set([reqYear, currentStaffYear()])) {
        for (const to of await withDelegatesForYear(ctx, year, owner)) {
          if (to !== email) recipients.add(to);
        }
      }
    }
    if (request.requesterEmail !== email) recipients.add(request.requesterEmail);
    const approvers = await getApprovers(ctx, reqYear, request.department);
    for (const approver of involvedApproverEmails(request, approvers, [APPROVED])) {
      if (approver !== email) recipients.add(approver);
    }
    if (recipients.size > 0) {
      const authorName = (await resolveName(ctx, email, reqYear)) ?? email;
      for (const to of recipients) {
        await notify(ctx, {
          to,
          actor: email,
          subject: `New comment on the $${formatAmount(request.amount)} ${request.department} request`,
          pushTitle: "New comment",
          body: `${authorName} commented:\n"${body}"`,
          url: requestUrl(to, request, { thread: true }),
          requestId: request._id,
        });
      }
    }
    return commentId;
  },
});

type ReactionGroup = {
  emoji: string;
  count: number;
  mine: boolean;
};

export const list = query({
  args: { requestId: v.id("requests") },
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const request = await ctx.db.get("requests", args.requestId);
    if (!request || !(await viewsRequest(ctx, caller, request, await lensFor(ctx, caller)))) {
      return null;
    }

    const comments = (
      await ctx.db
        .query("requestComments")
        .withIndex("by_request", (q) => q.eq("requestId", args.requestId))
        .collect()
    ).sort((a, b) => a._creationTime - b._creationTime);

    const threadYear = eventStaffYear(request._creationTime);
    const nameFor = memoAsync((email: string) => resolveName(ctx, email, threadYear));

    const result = [];
    for (const comment of comments) {
      // Oldest first, so emoji with the same count keep the order they were first used.
      const reactions = (
        await ctx.db
          .query("commentReactions")
          .withIndex("by_comment_user_emoji", (q) => q.eq("commentId", comment._id))
          .collect()
      ).sort((a, b) => a._creationTime - b._creationTime);
      const byEmoji = new Map<string, ReactionGroup>();
      for (const reaction of reactions) {
        const group =
          byEmoji.get(reaction.emoji) ??
          { emoji: reaction.emoji, count: 0, mine: false };
        group.count++;
        if (reaction.userEmail === caller.email) group.mine = true;
        byEmoji.set(reaction.emoji, group);
      }
      result.push({
        id: comment._id,
        authorEmail: comment.authorEmail,
        authorName: await nameFor(comment.authorEmail),
        body: comment.body,
        at: comment._creationTime,
        isMine: comment.authorEmail === caller.email,
        reactions: [...byEmoji.values()].sort((a, b) => b.count - a.count),
      });
    }
    return result;
  },
});

async function unreadCountFor(
  ctx: QueryCtx,
  requestId: Id<"requests">,
  email: string
): Promise<number> {
  const read = await ctx.db
    .query("commentReads")
    .withIndex("by_request_and_user", (q) =>
      q.eq("requestId", requestId).eq("userEmail", email)
    )
    .unique();
  const lastReadAt = read?.lastReadAt ?? 0;
  const unread = await ctx.db
    .query("requestComments")
    .withIndex("by_request", (q) =>
      q.eq("requestId", requestId).gt("_creationTime", lastReadAt)
    )
    .collect();
  return unread.filter((c) => c.authorEmail !== email).length;
}

export const canComment = query({
  args: { requestId: v.id("requests") },
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    const request = await ctx.db.get("requests", args.requestId);
    return !!caller && !!request && (await canSeeRequest(ctx, caller, request));
  },
});

export const unreadCount = query({
  args: { requestId: v.id("requests") },
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const request = await ctx.db.get("requests", args.requestId);
    const lens = await lensFor(ctx, caller);
    if (!request || !(await viewsRequest(ctx, caller, request, lens))) return null;
    if (lens.kind !== "self" && !(await canSeeRequest(ctx, caller, request))) return 0;
    return await unreadCountFor(ctx, args.requestId, caller.email);
  },
});

// Up to this many threads are counted one by one. Past it, the counts come from one
// read of the newest comments and one of the caller's read markers: probing two
// indexes for every thread cost about 200 bytes each even when it had no comments,
// so Finance's badge over the whole year read ~157 KiB a run for 10 documents
// (production logs, Nov 2026). Production had under 20 comments in all then; once
// there are more than COMMENT_SCAN_LIMIT, this goes back to probing each thread.
const PROBE_THREADS_UP_TO = 8;
const COMMENT_SCAN_LIMIT = 200;
const READ_MARKER_LIMIT = 1000;

/** Every comment, newest first, and when the caller last read each thread, or null when there are too many to read at once. */
const scanComments = async (ctx: QueryCtx, email: string) => {
  const comments = await ctx.db
    .query("requestComments")
    .order("desc")
    .take(COMMENT_SCAN_LIMIT + 1);
  if (comments.length > COMMENT_SCAN_LIMIT) return null;
  const markers = await ctx.db
    .query("commentReads")
    .withIndex("by_user", (q) => q.eq("userEmail", email))
    .take(READ_MARKER_LIMIT + 1);
  if (markers.length > READ_MARKER_LIMIT) return null;
  return { comments, lastReadAt: new Map(markers.map((m) => [m.requestId, m.lastReadAt])) };
};

async function unreadCountsFor(
  ctx: QueryCtx,
  requestIds: Iterable<Id<"requests">>,
  email: string
): Promise<Map<Id<"requests">, number>> {
  const ids = new Set(requestIds);
  const counts = new Map<Id<"requests">, number>();
  const probeEach = async () => {
    for (const id of ids) counts.set(id, await unreadCountFor(ctx, id, email));
    return counts;
  };
  if (ids.size <= PROBE_THREADS_UP_TO) return await probeEach();
  const scan = await scanComments(ctx, email);
  if (!scan) return await probeEach();
  const { comments, lastReadAt } = scan;
  for (const id of ids) counts.set(id, 0);
  for (const comment of comments) {
    const count = counts.get(comment.requestId);
    if (count === undefined || comment.authorEmail === email) continue;
    if (comment._creationTime > (lastReadAt.get(comment.requestId) ?? 0)) {
      counts.set(comment.requestId, count + 1);
    }
  }
  return counts;
}

async function unreadInVisibleThreads(
  ctx: QueryCtx,
  caller: CallerContext,
  requestIds: Id<"requests">[]
): Promise<Map<Id<"requests">, number>> {
  const unreadByRequest = new Map<Id<"requests">, number>();
  const canSee = makeRequestVisibility(ctx, caller);
  for (const [id, unread] of await unreadCountsFor(ctx, requestIds, caller.email)) {
    if (unread === 0) continue;
    const request = await ctx.db.get("requests", id);
    if (request && (await canSee(request))) unreadByRequest.set(id, unread);
  }
  return unreadByRequest;
}

export const unreadTotalForRequests = query({
  args: { requestIds: v.array(v.id("requests")) },
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return 0;
    let total = 0;
    for (const unread of (await unreadInVisibleThreads(ctx, caller, args.requestIds)).values()) {
      total += unread;
    }
    return total;
  },
});

/**
 * Finance's badge on All: unread comments across every request that list
 * holds (requests.allRequests). It starts from the comments, so it reads only
 * the requests with an unread one, and a request being submitted, approved or
 * paid doesn't rerun it. Older apps read the whole list for its ids and ask
 * unreadTotalForRequests.
 */
export const allRequestsUnreadTotal = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const caller = await optionalProfile(ctx);
    if (!caller || !(await seesAllRequests(ctx, caller))) return 0;
    const { email, year } = caller;
    const scan = await scanComments(ctx, email);
    if (!scan) {
      const ids = (await openRequestsAcrossYears(ctx, year)).map((r) => r._id);
      let total = 0;
      for (const unread of (await unreadInVisibleThreads(ctx, caller, ids)).values()) total += unread;
      return total;
    }
    const unreadIn = new Map<Id<"requests">, number>();
    for (const { requestId, authorEmail, _creationTime } of scan.comments) {
      if (authorEmail === email || _creationTime <= (scan.lastReadAt.get(requestId) ?? 0)) continue;
      unreadIn.set(requestId, (unreadIn.get(requestId) ?? 0) + 1);
    }
    const canSee = makeRequestVisibility(ctx, caller);
    let total = 0;
    for (const [id, unread] of unreadIn) {
      const request = await ctx.db.get("requests", id);
      if (request && isOpenAcrossYears(request, year) && (await canSee(request))) total += unread;
    }
    return total;
  },
});

export const unreadCountsForRequests = query({
  args: { requestIds: v.array(v.id("requests")) },
  handler: async (ctx, args): Promise<Record<Id<"requests">, number>> => {
    const caller = await optionalProfile(ctx);
    const counts: Record<Id<"requests">, number> = {};
    if (!caller) return counts;
    for (const [requestId, unread] of await unreadInVisibleThreads(ctx, caller, args.requestIds)) {
      counts[requestId] = unread;
    }
    return counts;
  },
});

export const myUnreadTotal = query({
  args: {},
  handler: async (ctx) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return 0;
    const { email, year } = caller;
    const mine = await mineTabRequests(ctx, email, year);
    let total = 0;
    for (const unread of (await unreadCountsFor(ctx, mine.map((r) => r._id), email)).values()) {
      total += unread;
    }
    return total;
  },
});

export const markRead = mutation({
  args: { requestId: v.id("requests") },
  handler: async (ctx, args) => {
    const caller = await requireProfile(ctx);
    const { email } = caller;
    const request = await ctx.db.get("requests", args.requestId);
    if (!request) throw new ConvexError("We couldn't find that request. It may have been removed.");
    if (!(await canSeeRequest(ctx, caller, request))) return null;
    const newest = await ctx.db
      .query("requestComments")
      .withIndex("by_request", (q) => q.eq("requestId", args.requestId))
      .order("desc")
      .first();
    const lastReadAt = Math.max(Date.now(), newest?._creationTime ?? 0);
    const existing = await ctx.db
      .query("commentReads")
      .withIndex("by_request_and_user", (q) =>
        q.eq("requestId", args.requestId).eq("userEmail", email)
      )
      .unique();
    if (existing) {
      await ctx.db.patch("commentReads", existing._id, { lastReadAt });
    } else {
      await ctx.db.insert("commentReads", {
        requestId: args.requestId,
        userEmail: email,
        lastReadAt,
      });
    }
    return null;
  },
});

export const toggleReaction = mutation({
  args: { commentId: v.id("requestComments"), emoji: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireProfile(ctx);
    const { email } = caller;
    const emoji = args.emoji.trim();
    if (!emoji || !ALLOWED_REACTIONS.has(emoji)) {
      throw new ConvexError("Pick a single emoji.");
    }
    const comment = await ctx.db.get("requestComments", args.commentId);
    const request = comment && (await ctx.db.get("requests", comment.requestId));
    if (!request || !(await canSeeRequest(ctx, caller, request))) {
      throw new ConvexError("We couldn't find that comment. It may have been deleted.");
    }
    const existing = await ctx.db
      .query("commentReactions")
      .withIndex("by_comment_user_emoji", (q) =>
        q.eq("commentId", args.commentId).eq("userEmail", email).eq("emoji", emoji)
      )
      .unique();
    if (existing) {
      await ctx.db.delete("commentReactions", existing._id);
      return false;
    }
    await ctx.db.insert("commentReactions", {
      commentId: args.commentId,
      userEmail: email,
      emoji,
    });
    return true;
  },
});

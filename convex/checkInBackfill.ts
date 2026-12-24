import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";

type MemberId = Id<"attendanceMembers">;
type EventId = Id<"events">;
type Merge = { from: MemberId; into: MemberId; at: number };

/** The merge that removed a member: who was kept, and when. */
async function mergeOf(ctx: MutationCtx, memberId: MemberId): Promise<Merge | null> {
  const entry = await ctx.db
    .query("attendanceAuditLog")
    .withIndex("by_member_and_action", (q) => q.eq("memberId", memberId).eq("action", "member.mergedAway"))
    .first();
  const id = entry?.detail?.match(/^Kept as (\S+)$/)?.[1];
  const into = id ? ctx.db.normalizeId("attendanceMembers", id) : null;
  return entry && into ? { from: memberId, into, at: entry._creationTime } : null;
}

/** The merges that removed another member and kept this one. */
async function mergesInto(ctx: MutationCtx, memberId: MemberId): Promise<Merge[]> {
  const merges: Merge[] = [];
  for await (const entry of ctx.db
    .query("attendanceAuditLog")
    .withIndex("by_member_and_action", (q) => q.eq("memberId", memberId).eq("action", "member.merge"))) {
    const id = entry.detail?.match(/^Removed member .* \((\S+)\)$/m)?.[1];
    const removed = id ? ctx.db.normalizeId("attendanceMembers", id) : null;
    const merge = removed && (await mergeOf(ctx, removed));
    if (merge) merges.push(merge);
  }
  return merges;
}

/** Every merge from a removed member to the one still here, oldest first; null if the trail ends before one. */
async function mergesFrom(ctx: MutationCtx, gone: MemberId) {
  const merges: Merge[] = [];
  for (let member = gone; ; ) {
    const merge = await mergeOf(ctx, member);
    if (!merge) return null;
    merges.push(merge);
    if (await ctx.db.get("attendanceMembers", merge.into)) return { merges, last: merge };
    member = merge.into;
  }
}

async function lastEntry(ctx: MutationCtx, memberId: MemberId, eventId: EventId, action: string, before: number) {
  for await (const row of ctx.db
    .query("attendanceAuditLog")
    .withIndex("by_member_and_action", (q) =>
      q.eq("memberId", memberId).eq("action", action).lt("_creationTime", before)
    )
    .order("desc")) {
    if (row.eventId === eventId) return row._creationTime;
  }
  return 0;
}

/**
 * Whether a member was signed in to an event just before a time, read back from the audit log; null if it doesn't say.
 * A merge brings the removed member's sign-in along without an entry of its own, so those count too.
 */
async function wasSignedIn(
  ctx: MutationCtx,
  memberId: MemberId,
  eventId: EventId,
  before: number
): Promise<boolean | null> {
  const signIn = await lastEntry(ctx, memberId, eventId, "attendance.signIn", before);
  const signOut = await lastEntry(ctx, memberId, eventId, "attendance.signOut", before);
  if (signIn > signOut) return true;
  let known = signOut > 0;
  for (const merge of await mergesInto(ctx, memberId)) {
    if (merge.at <= signOut || merge.at >= before) continue;
    const brought = await wasSignedIn(ctx, merge.from, eventId, merge.at);
    if (brought) return true;
    if (brought === false) known = true;
  }
  return known ? false : null;
}

const confirmedAt = (request: Doc<"checkInRequests">) => request.decidedAt ?? request.requestedAt;

/**
 * `moveCheckIns`' rule (staffMembers.ts), for every merge a confirmed check-in has been through: one a leader took back
 * mustn't count again because the other member was signed in.
 */
async function broughtBack(ctx: MutationCtx, request: Doc<"checkInRequests">, trail: readonly Merge[], kept: MemberId) {
  const { eventId } = request;
  const revives = async (holder: MemberId, other: MemberId, at: number) =>
    !((await wasSignedIn(ctx, holder, eventId, at)) ?? true) && (await wasSignedIn(ctx, other, eventId, at)) === true;
  let since = confirmedAt(request);
  for (const { holder, until, next } of [
    ...trail.map(({ from, into, at }) => ({ holder: from, until: at, next: into })),
    { holder: kept, until: Infinity, next: null },
  ]) {
    for (const { from, at } of await mergesInto(ctx, holder)) {
      if (at > since && at < until && (await revives(holder, from, at))) return true;
    }
    if (next && (await revives(holder, next, until))) return true;
    since = until;
  }
  return false;
}

/**
 * Repairs self check-ins left on members that merges removed before merges moved them (#1073). Without `apply` it
 * changes nothing and only counts. Safe to run again: a repaired check-in's member exists, so it is passed over.
 *
 *   npx convex run checkInBackfill:run
 *   npx convex run checkInBackfill:run '{"apply": true}'
 *
 * One transaction on purpose: once moved, a check-in looks like the kept member's own, so everything is worked out
 * before anything is written, and a run too big for one transaction fails having changed nothing.
 */
export const run = internalMutation({
  args: { apply: v.optional(v.boolean()) },
  returns: v.object({
    applied: v.boolean(),
    /** Check-ins read. */
    checked: v.number(),
    /** Moved to the member who was kept. */
    moved: v.number(),
    /** Of those moved, the ones a leader had taken back, now marked so. */
    takenBack: v.number(),
    /** The kept member's own check-ins put right alongside. */
    keptFixed: v.number(),
    /** Left alone: their member is gone and no merge says who was kept. */
    noKeptMember: v.number(),
  }),
  handler: async (ctx, { apply = false }) => {
    const dismissed = { status: "dismissed" as const, decidedAt: Date.now() };
    const patches = new Map<Id<"checkInRequests">, Partial<Doc<"checkInRequests">>>();
    const kept = new Set<Id<"checkInRequests">>();
    const counts = { checked: 0, moved: 0, takenBack: 0, noKeptMember: 0 };
    for await (const request of ctx.db.query("checkInRequests")) {
      counts.checked++;
      if (!request.memberId || (await ctx.db.get("attendanceMembers", request.memberId))) continue;
      const trail = await mergesFrom(ctx, request.memberId);
      if (!trail) {
        counts.noKeptMember++;
        continue;
      }
      const { from, into, at } = trail.last;
      const confirmed = request.status === "confirmed";
      const back = confirmed && (await broughtBack(ctx, request, trail.merges, into));
      counts.moved++;
      if (back) counts.takenBack++;
      // Undo has done nothing for this phone since the merge, and the sign-in may stand for someone else's too.
      patches.set(request._id, { memberId: into, attendanceId: undefined, ...(back ? dismissed : {}) });
      if (!confirmed || !((await wasSignedIn(ctx, from, request.eventId, at)) ?? true)) continue;
      // The kept member's own check-ins to that event, from before the merge brought this sign-in.
      for await (const own of ctx.db
        .query("checkInRequests")
        .withIndex("by_memberId", (q) => q.eq("memberId", into))) {
        if (own.eventId !== request.eventId || own.status !== "confirmed" || confirmedAt(own) >= at) continue;
        const stood = (await wasSignedIn(ctx, into, own.eventId, at)) ?? true;
        if (stood && !own.attendanceId) continue;
        kept.add(own._id);
        patches.set(own._id, { ...patches.get(own._id), ...(stood ? { attendanceId: undefined } : dismissed) });
      }
    }
    if (apply) for (const [id, patch] of patches) await ctx.db.patch("checkInRequests", id, patch);
    return { applied: apply, ...counts, keptFixed: kept.size };
  },
});

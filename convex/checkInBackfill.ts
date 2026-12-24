import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, type MutationCtx } from "./_generated/server";

type MemberId = Id<"attendanceMembers">;
type EventId = Id<"events">;

const BATCH = 100;

const countsValidator = v.object({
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
});

/** The merge that removed a member: who was kept, and when. */
async function mergeOf(ctx: MutationCtx, memberId: MemberId) {
  const entry = await ctx.db
    .query("attendanceAuditLog")
    .withIndex("by_member_and_action", (q) => q.eq("memberId", memberId).eq("action", "member.mergedAway"))
    .first();
  const id = entry?.detail?.match(/^Kept as (\S+)$/)?.[1];
  const into = id ? ctx.db.normalizeId("attendanceMembers", id) : null;
  return entry && into ? { from: memberId, into, at: entry._creationTime } : null;
}

/** Every merge from a removed member to the one still here, oldest first; null if the trail ends before one. */
async function mergesFrom(ctx: MutationCtx, gone: MemberId) {
  const merges = [];
  for (let member = gone; ; ) {
    const merge = await mergeOf(ctx, member);
    if (!merge) return null;
    merges.push(merge);
    if (await ctx.db.get("attendanceMembers", merge.into)) return { merges, kept: merge.into, last: merge.at };
    member = merge.into;
  }
}

/** Whether a member's last sign-in or sign-out at an event between two times was a sign-in; null if there was neither. */
async function lastMark(ctx: MutationCtx, memberId: MemberId, eventId: EventId, after: number, before: number) {
  const latest = async (action: string) => {
    for await (const row of ctx.db
      .query("attendanceAuditLog")
      .withIndex("by_member_and_action", (q) =>
        q.eq("memberId", memberId).eq("action", action).gt("_creationTime", after).lt("_creationTime", before)
      )
      .order("desc")) {
      if (row.eventId === eventId) return row._creationTime;
    }
    return 0;
  };
  const [signIn, signOut] = [await latest("attendance.signIn"), await latest("attendance.signOut")];
  return signIn === signOut ? null : signIn > signOut;
}

const confirmedAt = (request: Doc<"checkInRequests">) => request.decidedAt ?? request.requestedAt;

/**
 * What `moveCheckIns` (staffMembers.ts) would have found at each merge, read back from the audit log: whether the
 * check-in's own sign-in was still there at the last merge, and whether a merge made one a leader took back count again.
 */
async function replay(
  ctx: MutationCtx,
  request: Doc<"checkInRequests">,
  { merges, kept, last }: NonNullable<Awaited<ReturnType<typeof mergesFrom>>>
) {
  if (request.status !== "confirmed") return { signedIn: false, revived: false };
  const { eventId } = request;
  let signedIn = true;
  let revived = false;
  let since = confirmedAt(request);
  for (const { from, into, at } of merges) {
    signedIn = (await lastMark(ctx, from, eventId, since, at)) ?? signedIn;
    if (!signedIn && (await lastMark(ctx, into, eventId, 0, at))) revived = true;
    since = at;
  }
  if (!signedIn && !revived) {
    // A sign-in here now that no leader made since the merge came from the merge, even if its own log is under a third member.
    const now = await ctx.db
      .query("attendance")
      .withIndex("by_event_and_member", (q) => q.eq("eventId", eventId).eq("memberId", kept))
      .first();
    revived = now !== null && !(await lastMark(ctx, kept, eventId, last, Infinity));
  }
  return { signedIn, revived };
}

/** One page of `run`. */
export const repairPage = internalMutation({
  args: { apply: v.boolean(), cursor: v.union(v.string(), v.null()) },
  returns: v.object({ counts: countsValidator, isDone: v.boolean(), continueCursor: v.string() }),
  handler: async (ctx, { apply, cursor }) => {
    const { page, isDone, continueCursor } = await ctx.db
      .query("checkInRequests")
      .paginate({ cursor, numItems: BATCH });
    const counts = { checked: page.length, moved: 0, takenBack: 0, keptFixed: 0, noKeptMember: 0 };
    const takenBack = { status: "dismissed" as const, decidedAt: Date.now() };
    const seen = new Set<Id<"checkInRequests">>();
    for (const request of page) {
      if (!request.memberId || (await ctx.db.get("attendanceMembers", request.memberId))) continue;
      const trail = await mergesFrom(ctx, request.memberId);
      if (!trail) {
        counts.noKeptMember++;
        continue;
      }
      const { kept, last } = trail;
      const { signedIn, revived } = await replay(ctx, request, trail);
      seen.add(request._id);
      counts.moved++;
      if (revived) counts.takenBack++;
      if (apply) {
        await ctx.db.patch("checkInRequests", request._id, {
          memberId: kept,
          // Undo has done nothing for this phone since the merge, and the sign-in may stand for someone else's too.
          attendanceId: undefined,
          ...(revived ? takenBack : {}),
        });
      }
      if (!signedIn) continue;
      // The kept member's own check-ins to that event, from before the merge brought this sign-in.
      for await (const own of ctx.db
        .query("checkInRequests")
        .withIndex("by_memberId", (q) => q.eq("memberId", kept))) {
        if (own.eventId !== request.eventId || own.status !== "confirmed") continue;
        if (seen.has(own._id) || confirmedAt(own) >= last) continue;
        const stood = (await lastMark(ctx, kept, own.eventId, confirmedAt(own), last)) ?? true;
        if (stood && !own.attendanceId) continue;
        seen.add(own._id);
        counts.keptFixed++;
        if (apply) await ctx.db.patch("checkInRequests", own._id, stood ? { attendanceId: undefined } : takenBack);
      }
    }
    return { counts, isDone, continueCursor };
  },
});

/**
 * Repairs self check-ins left on members that merges removed before merges moved them (#1073). Without `apply` it
 * changes nothing and only counts. Safe to run again: a repaired check-in's member exists, so it is passed over.
 *
 *   npx convex run checkInBackfill:run
 *   npx convex run checkInBackfill:run '{"apply": true}'
 */
export const run = internalAction({
  args: { apply: v.optional(v.boolean()) },
  returns: countsValidator.extend({ applied: v.boolean() }),
  handler: async (ctx, { apply = false }) => {
    const total = { checked: 0, moved: 0, takenBack: 0, keptFixed: 0, noKeptMember: 0 };
    let cursor: string | null = null;
    for (;;) {
      const result: { counts: typeof total; isDone: boolean; continueCursor: string } = await ctx.runMutation(
        internal.checkInBackfill.repairPage,
        { apply, cursor }
      );
      total.checked += result.counts.checked;
      total.moved += result.counts.moved;
      total.takenBack += result.counts.takenBack;
      total.keptFixed += result.counts.keptFixed;
      total.noKeptMember += result.counts.noKeptMember;
      if (result.isDone) return { ...total, applied: apply };
      cursor = result.continueCursor;
    }
  },
});

import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { SELF_CHECK_IN_ACTOR } from "./checkIn";

type MemberId = Id<"attendanceMembers">;
type EventId = Id<"events">;
type Merge = { from: MemberId; into: MemberId; at: number };

/** When #1073 merged. Merges from then on may have put the check-ins right themselves. */
const MERGES_MOVE_CHECK_INS = Date.parse("2026-12-24T12:32:29Z");

/** The audit log can't settle what happened, so the check-in is left alone. */
class Unsure extends Error {}

/** `seen` keeps what this run has read already: a function can only make so many reads. */
type RunCtx = MutationCtx & { seen: Map<string, Promise<unknown>> };

function once<T>(ctx: RunCtx, key: string, read: () => Promise<T>): Promise<T> {
  const seen = ctx.seen.get(key) as Promise<T> | undefined;
  if (seen) return seen;
  const reading = read();
  ctx.seen.set(key, reading);
  return reading;
}

/** A member's audit entries of one kind, oldest first. */
const entriesOf = (ctx: RunCtx, memberId: MemberId, action: string) =>
  once(ctx, `${action} ${memberId}`, () =>
    ctx.db
      .query("attendanceAuditLog")
      .withIndex("by_member_and_action", (q) => q.eq("memberId", memberId).eq("action", action))
      .collect()
  );

/** The merge that removed a member: who was kept, and when. */
async function mergeOf(ctx: RunCtx, memberId: MemberId): Promise<Merge | null> {
  const [entry] = await entriesOf(ctx, memberId, "member.mergedAway");
  const id = entry?.detail?.match(/^Kept as (\S+)$/)?.[1];
  const into = id ? ctx.db.normalizeId("attendanceMembers", id) : null;
  return entry && into ? { from: memberId, into, at: entry._creationTime } : null;
}

/** The merges that removed another member and kept this one. */
async function mergesInto(ctx: RunCtx, memberId: MemberId): Promise<Merge[]> {
  const merges: Merge[] = [];
  for (const entry of await entriesOf(ctx, memberId, "member.merge")) {
    const id = entry.detail?.match(/Removed member "[\s\S]*" \((\S+)\)$/)?.[1];
    const removed = id ? ctx.db.normalizeId("attendanceMembers", id) : null;
    const merge = removed && (await mergeOf(ctx, removed));
    if (merge) merges.push(merge);
  }
  return merges;
}

/** Every merge from a removed member to the one still here, oldest first; null if the trail ends before one. */
async function mergesFrom(ctx: RunCtx, gone: MemberId) {
  const merges: Merge[] = [];
  for (let member = gone; ; ) {
    const merge = await mergeOf(ctx, member);
    if (!merge) return null;
    merges.push(merge);
    if (await ctx.db.get("attendanceMembers", merge.into)) return { merges, last: merge };
    member = merge.into;
  }
}

async function lastEntry(ctx: RunCtx, memberId: MemberId, eventId: EventId, action: string, before: number) {
  const entries = await entriesOf(ctx, memberId, action);
  return entries.findLast((e) => e.eventId === eventId && e._creationTime < before)?._creationTime ?? 0;
}

/**
 * Whether a member was signed in to an event just before a time, read back from the audit log; null if it doesn't say.
 * A merge brings the removed member's sign-in along without an entry of its own, so those count too.
 */
async function wasSignedIn(
  ctx: RunCtx,
  memberId: MemberId,
  eventId: EventId,
  before: number
): Promise<boolean | null> {
  const signIn = await lastEntry(ctx, memberId, eventId, "attendance.signIn", before);
  const signOut = await lastEntry(ctx, memberId, eventId, "attendance.signOut", before);
  if (signIn > signOut) return true;
  if (signIn && signIn === signOut) throw new Unsure();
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
async function broughtBack(ctx: RunCtx, request: Doc<"checkInRequests">, trail: readonly Merge[], kept: MemberId) {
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
 * Whether a phone's Undo has since withdrawn its approvals for a member a merge kept. Undo couldn't reach this one, left
 * on the removed member, so moving it would bring a withdrawn approval back. A merge since #1073 takes the undone
 * check-in along, so it may be on any member further down the trail.
 */
async function undoneSince(ctx: RunCtx, { clientKey }: Doc<"checkInRequests">, trail: readonly Merge[]) {
  const dismissed = await once(ctx, `dismissed ${clientKey}`, () =>
    ctx.db
      .query("checkInRequests")
      .withIndex("by_clientKey_and_status_and_forSomeoneElse", (q) =>
        q.eq("clientKey", clientKey).eq("status", "dismissed")
      )
      .collect()
  );
  return dismissed.some(
    (other) =>
      other.decidedBy === SELF_CHECK_IN_ACTOR &&
      confirmedAt(other) >= trail[0].at &&
      trail.some(({ into }) => other.memberId === into)
  );
}

/** What a check-in whose member was merged away needs. */
async function repairMoved(ctx: RunCtx, request: Doc<"checkInRequests">, trail: readonly Merge[], kept: MemberId) {
  const confirmed = request.status === "confirmed";
  if (confirmed && (await undoneSince(ctx, request, trail))) throw new Unsure();
  // Undo has done nothing for this phone since the merge, and the sign-in may stand for someone else's too.
  return {
    patch: { memberId: kept, attendanceId: undefined },
    takenBack: confirmed && (await broughtBack(ctx, request, trail, kept)),
  };
}

/**
 * What a kept member's own check-in needs: no Undo of a sign-in that also stands for a member merged into them, and not
 * brought back by that member's sign-in. Null if nothing. Merges from before the check-in don't touch it.
 */
async function repairKept(ctx: RunCtx, request: Doc<"checkInRequests">, kept: MemberId, merges: readonly Merge[]) {
  if (request.status !== "confirmed") return null;
  const since = merges.filter(({ at }) => at >= confirmedAt(request));
  let shared = false;
  let takenBack = false;
  for (const { from, at } of since) {
    if (at >= MERGES_MOVE_CHECK_INS || !(await wasSignedIn(ctx, from, request.eventId, at))) continue;
    shared = true;
    if (!((await wasSignedIn(ctx, kept, request.eventId, at)) ?? true)) takenBack = true;
  }
  if (!shared || (!takenBack && !request.attendanceId)) return null;
  // It may have been a removed member's: moved by this repair, which clears attendanceId, or by a merge since #1073.
  // Whoever it was, taking its Undo away is safe. Marking it taken back isn't.
  if (takenBack && (!request.attendanceId || since.some(({ at }) => at >= MERGES_MOVE_CHECK_INS))) throw new Unsure();
  return { patch: { attendanceId: undefined }, takenBack };
}

/**
 * Repairs self check-ins that merges before #1073 left on the members they removed, and the kept members' own. Without
 * `apply` it changes nothing and only counts. Safe to run again: a repaired check-in is passed over.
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
    /** The kept members' own check-ins put right. */
    keptFixed: v.number(),
    /** Left alone: their member is gone and no merge says who was kept. */
    noKeptMember: v.number(),
    /** Left alone: what they need isn't certain. After a repair this can list check-ins it moved. */
    unsure: v.array(v.id("checkInRequests")),
  }),
  handler: async (mutationCtx, { apply = false }) => {
    const ctx: RunCtx = { ...mutationCtx, seen: new Map() };
    const dismissed = { status: "dismissed" as const, decidedAt: Date.now() };
    const patches = new Map<Id<"checkInRequests">, Partial<Doc<"checkInRequests">>>();
    const counts = { checked: 0, moved: 0, takenBack: 0, keptFixed: 0, noKeptMember: 0 };
    const unsure: Id<"checkInRequests">[] = [];
    const byMember = new Map<MemberId, Doc<"checkInRequests">[]>();
    for await (const request of ctx.db.query("checkInRequests")) {
      counts.checked++;
      if (!request.memberId) continue;
      const others = byMember.get(request.memberId);
      if (others) others.push(request);
      else byMember.set(request.memberId, [request]);
    }
    for (const [memberId, requests] of byMember) {
      const here = await ctx.db.get("attendanceMembers", memberId);
      const merges = here ? await mergesInto(ctx, memberId) : [];
      const trail = here ? null : await mergesFrom(ctx, memberId);
      if (!here && !trail) counts.noKeptMember += requests.length;
      for (const request of requests) {
        try {
          const repair = trail
            ? await repairMoved(ctx, request, trail.merges, trail.last.into)
            : await repairKept(ctx, request, memberId, merges);
          if (!repair) continue;
          if (!trail) counts.keptFixed++;
          else {
            counts.moved++;
            if (repair.takenBack) counts.takenBack++;
          }
          patches.set(request._id, { ...repair.patch, ...(repair.takenBack ? dismissed : {}) });
        } catch (error) {
          if (!(error instanceof Unsure)) throw error;
          unsure.push(request._id);
        }
      }
    }
    if (apply) for (const [id, patch] of patches) await ctx.db.patch("checkInRequests", id, patch);
    return { applied: apply, ...counts, unsure };
  },
});

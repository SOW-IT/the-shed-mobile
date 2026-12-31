import { REAP_LIMITS } from "../shared/reapGroups";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import type { Ctx } from "./model";

type GroupId = Id<"reapGroups">;
type MemberId = Id<"attendanceMembers">;
type Place = Doc<"reapGroupPeople">;

export const placeOf = (ctx: Ctx, groupId: GroupId, memberId: MemberId): Promise<Place | null> =>
  ctx.db
    .query("reapGroupPeople")
    .withIndex("by_groupId_and_memberId", (q) => q.eq("groupId", groupId).eq("memberId", memberId))
    .unique();

export const placesIn = (ctx: Ctx, groupId: GroupId, status: Place["status"]): Promise<Place[]> =>
  ctx.db
    .query("reapGroupPeople")
    .withIndex("by_groupId_and_status", (q) => q.eq("groupId", groupId).eq("status", status))
    .take(2 * REAP_LIMITS.people);

export const placesOf = (ctx: Ctx, memberId: MemberId, most: number = REAP_LIMITS.groups): Promise<Place[]> =>
  ctx.db
    .query("reapGroupPeople")
    .withIndex("by_memberId", (q) => q.eq("memberId", memberId))
    .order("desc")
    .take(most);

async function eachPlaceOf(ctx: MutationCtx, memberId: MemberId, move: (place: Place) => Promise<void>) {
  for (let places = await placesOf(ctx, memberId); places.length > 0; places = await placesOf(ctx, memberId)) {
    for (const place of places) await move(place);
  }
}

export const takeOutOfReapGroups = (ctx: MutationCtx, memberId: MemberId) =>
  eachPlaceOf(ctx, memberId, (place) => ctx.db.delete("reapGroupPeople", place._id));

export const moveReapGroups = (ctx: MutationCtx, from: MemberId, into: MemberId) =>
  eachPlaceOf(ctx, from, async (place) => {
    for (const invited of place.isLeader ? await placesIn(ctx, place.groupId, "invited") : []) {
      if (invited.invitedBy === from) await ctx.db.patch("reapGroupPeople", invited._id, { invitedBy: into });
    }
    const kept = await placeOf(ctx, place.groupId, into);
    if (!kept) {
      await ctx.db.patch("reapGroupPeople", place._id, { memberId: into });
      return;
    }
    await ctx.db.patch("reapGroupPeople", kept._id, {
      status: kept.status === "in" || place.status === "in" ? "in" : "invited",
      isLeader: kept.isLeader || place.isLeader,
    });
    await ctx.db.delete("reapGroupPeople", place._id);
  });

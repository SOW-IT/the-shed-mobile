import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, query, type MutationCtx } from "./_generated/server";
import { isPlainsMap, maxHp, settledProgress } from "../shared/plains";
import { jobOf } from "../shared/plainsJobs";
import { PARTY_RECONNECT_MS, rosterWith, rosterWithout, type PartyRoster, type PartyView } from "../shared/plainsParty";
import { ROOM_CAP, WORLD_PLACE } from "../shared/world";
import { shortName } from "../shared/names";
import { optionalEmail, optionalUser, requireEmail, type Ctx } from "./model";
import { memberByEmail, nameFor } from "./world";
import { profileOf } from "./plainsRest";

const refusal = v.union(v.literal("full"), v.literal("busy"), v.literal("same"), v.literal("gone"), v.literal("declined"), v.literal("timeout"), v.literal("unsupported"), v.literal("asked"));
export const partyViewValidator = v.object({ id: v.string(), leader: v.string(), members: v.array(v.string()) });

const membershipByUser = (ctx: Ctx, userId: string) =>
  ctx.db
    .query("plainsPartyMembers")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();

const membershipsOnEmail = (ctx: Ctx, email: string) =>
  ctx.db
    .query("plainsPartyMembers")
    .withIndex("by_email", (q) => q.eq("email", email))
    .collect();

const membershipOfCaller = async (ctx: Ctx, email: string) => {
  const user = await optionalUser(ctx);
  return user ? await membershipByUser(ctx, user._id) : ((await membershipsOnEmail(ctx, email))[0] ?? null);
};

const rowsOf = (ctx: Ctx, partyId: Id<"plainsParties">) =>
  ctx.db
    .query("plainsPartyMembers")
    .withIndex("by_partyId", (q) => q.eq("partyId", partyId))
    .take(8);

const bySince = (rows: Doc<"plainsPartyMembers">[]) => [...rows].sort((a, b) => a.since - b.since);

const viewOf = async (ctx: Ctx, partyId: Id<"plainsParties">): Promise<PartyView | null> => {
  const party = await ctx.db.get("plainsParties", partyId);
  if (!party) return null;
  const rows = bySince(await rowsOf(ctx, partyId));
  return { id: partyId, leader: party.leader, members: rows.map((r) => r.userId) };
};

export const partyOfUser = async (ctx: Ctx, userId: string): Promise<PartyView | null> => {
  const mine = await membershipByUser(ctx, userId);
  return mine ? await viewOf(ctx, mine.partyId) : null;
};

export const partyOfCaller = async (ctx: Ctx, email: string): Promise<{ me: string; party: PartyView } | null> => {
  const mine = await membershipOfCaller(ctx, email);
  const party = mine && (await viewOf(ctx, mine.partyId));
  return mine && party ? { me: mine.userId, party } : null;
};

const emailOfUser = async (ctx: Ctx, userId: string) => {
  const id = ctx.db.normalizeId("users", userId);
  const user = id ? await ctx.db.get("users", id) : null;
  return user?.email?.toLowerCase() ?? null;
};

const leaveParty = async (ctx: MutationCtx, row: Doc<"plainsPartyMembers">) => {
  const party = await ctx.db.get("plainsParties", row.partyId);
  const rows = await rowsOf(ctx, row.partyId);
  const roster: PartyRoster = { leader: party?.leader ?? row.userId, members: rows.map((r) => ({ userId: r.userId, since: r.since })) };
  const next = rosterWithout(roster, row.userId);
  await ctx.db.delete("plainsPartyMembers", row._id);
  if (next === null) {
    for (const other of rows) if (other._id !== row._id) await ctx.db.delete("plainsPartyMembers", other._id);
    if (party) await ctx.db.delete("plainsParties", party._id);
    return;
  }
  if (party && party.leader !== next.leader) await ctx.db.patch("plainsParties", party._id, { leader: next.leader });
};

export const leavePartyOf = async (ctx: MutationCtx, userId: Id<"users">) => {
  const mine = await membershipByUser(ctx, userId);
  if (mine) await leaveParty(ctx, mine);
};

export const partyFor = internalQuery({
  args: { userId: v.string() },
  returns: v.union(partyViewValidator, v.null()),
  handler: async (ctx, { userId }) => await partyOfUser(ctx, userId),
});

export const joinParty = internalMutation({
  args: { host: v.string(), guest: v.string() },
  returns: v.union(v.object({ party: partyViewValidator }), v.object({ refused: refusal })),
  handler: async (ctx, { host, guest }) => {
    const [hostEmail, guestEmail] = await Promise.all([emailOfUser(ctx, host), emailOfUser(ctx, guest)]);
    if (!hostEmail || !guestEmail) return { refused: "gone" as const };
    const hostRow = await membershipByUser(ctx, host);
    const guestRow = await membershipByUser(ctx, guest);
    if (guestRow) return { refused: hostRow && hostRow.partyId === guestRow.partyId ? ("same" as const) : ("busy" as const) };
    const now = Date.now();
    const party = hostRow ? await ctx.db.get("plainsParties", hostRow.partyId) : null;
    const rows = party ? await rowsOf(ctx, party._id) : [];
    const roster: PartyRoster | null = party ? { leader: party.leader, members: rows.map((r) => ({ userId: r.userId, since: r.since })) } : null;
    const next = rosterWith(roster, host, guest, now);
    if (typeof next === "string") return { refused: next };
    const partyId = party?._id ?? (await ctx.db.insert("plainsParties", { leader: host, createdAt: now }));
    if (!party) await ctx.db.insert("plainsPartyMembers", { partyId, userId: host, email: hostEmail, since: now });
    await ctx.db.insert("plainsPartyMembers", { partyId, userId: guest, email: guestEmail, since: now });
    const view = await viewOf(ctx, partyId);
    return view ? { party: view } : { refused: "gone" as const };
  },
});

export const leave = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const email = await requireEmail(ctx);
    const mine = await membershipOfCaller(ctx, email);
    if (mine) await leaveParty(ctx, mine);
    return null;
  },
});

export const kick = mutation({
  args: { member: v.string() },
  returns: v.null(),
  handler: async (ctx, { member }) => {
    const email = await requireEmail(ctx);
    const mine = await membershipOfCaller(ctx, email);
    const party = mine ? await ctx.db.get("plainsParties", mine.partyId) : null;
    if (!mine || !party || party.leader !== mine.userId) throw new ConvexError("Only the party's leader can kick.");
    const theirs = await membershipByUser(ctx, member);
    if (!theirs || theirs.partyId !== mine.partyId || theirs._id === mine._id) throw new ConvexError("They're not in your party.");
    await leaveParty(ctx, theirs);
    return null;
  },
});

const memberShown = v.object({
  userId: v.string(),
  name: v.string(),
  level: v.number(),
  hp: v.number(),
  maxHp: v.number(),
  place: v.optional(v.string()),
  away: v.boolean(),
});

export const mine = query({
  args: {},
  returns: v.union(v.null(), v.object({ id: v.string(), leader: v.string(), me: v.string(), members: v.array(memberShown) })),
  handler: async (ctx) => {
    const email = await optionalEmail(ctx);
    if (!email) return null;
    const me = await membershipOfCaller(ctx, email);
    if (!me) return null;
    const party = await ctx.db.get("plainsParties", me.partyId);
    if (!party) return null;
    const rows = bySince(await rowsOf(ctx, me.partyId));
    const members = await Promise.all(
      rows.map(async (row) => {
        const [profile, member] = await Promise.all([profileOf(ctx, row.email), memberByEmail(ctx, row.email)]);
        const job = jobOf(profile?.job);
        const level = profile ? settledProgress(profile).level : 1;
        const top = maxHp(level, job);
        const hp = profile && profile.hp !== undefined && level === profile.level ? Math.min(top, profile.hp) : top;
        const name = member ? shortName(member.name) : shortName(await nameFor(ctx, row.email));
        return { userId: row.userId, name, level, hp, maxHp: top, ...(member ? { place: member.place ?? WORLD_PLACE } : {}), away: row.goneAt !== undefined };
      })
    );
    return { id: party._id, leader: party.leader, me: me.userId, members };
  },
});

export const partyGone = async (ctx: MutationCtx, email: string, now: number) => {
  for (const { _id, goneAt } of await membershipsOnEmail(ctx, email)) {
    if (goneAt !== undefined) continue;
    await ctx.db.patch("plainsPartyMembers", _id, { goneAt: now });
    await ctx.scheduler.runAfter(PARTY_RECONNECT_MS, internal.plainsParty.dropGone, { member: _id, goneAt: now });
  }
};

export const partyBack = async (ctx: MutationCtx, email: string) => {
  const mine = await membershipOfCaller(ctx, email);
  if (mine && (mine.goneAt !== undefined || mine.email !== email)) await ctx.db.patch("plainsPartyMembers", mine._id, { email, goneAt: undefined });
};

export const dropGone = internalMutation({
  args: { member: v.id("plainsPartyMembers"), goneAt: v.number() },
  returns: v.null(),
  handler: async (ctx, { member, goneAt }) => {
    const row = await ctx.db.get("plainsPartyMembers", member);
    if (row && row.goneAt === goneAt) await leaveParty(ctx, row);
    return null;
  },
});

export const partyRoomOn = async (ctx: Ctx, email: string, place: string): Promise<Doc<"worldRooms"> | null> => {
  if (!isPlainsMap(place)) return null;
  const mine = await membershipOfCaller(ctx, email);
  if (!mine) return null;
  for (const row of bySince(await rowsOf(ctx, mine.partyId))) {
    if (row._id === mine._id) continue;
    const mate = await memberByEmail(ctx, row.email);
    if (!mate || mate.place !== place) continue;
    const room = await ctx.db.get("worldRooms", mate.roomId);
    if (room && room.memberCount < ROOM_CAP) return room;
  }
  return null;
};

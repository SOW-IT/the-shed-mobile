import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { settledProgress } from "../shared/plains";
import { afterWin, dungeonLevel, dungeonRefusal, DUNGEON_READY_MS, winsToday, type DungeonMember, type DungeonStart } from "../shared/plainsDungeon";
import { refusalCopy } from "../shared/plainsDungeonCopy";
import { MAX_COPY } from "../shared/plainsRoom";
import { sydneyDayKey } from "../shared/calendar";
import { shortName } from "../shared/names";
import { PARTY_MAX, type PartyView } from "../shared/plainsParty";
import { DUNGEON_DOOR, isDungeonPlace, type DungeonPlace } from "../shared/world";
import { optionalEmail, requireEmail, type Ctx, nameFor } from "./model";
import { partyOfCaller, partyOfUser } from "./plainsParty";
import { profileOf } from "./plainsRest";
import { memberByEmail } from "./world";

const RUN_MS = 60 * 60_000;
const CALLED_OFF_SHOWN_MS = 12_000;
const RUN_ROWS = 2 * PARTY_MAX;

const dungeonArg = v.optional(v.union(v.literal("temple"), v.literal("cellar"), v.literal("quarry")));
const FIRST_DUNGEON: DungeonPlace = "temple";
const dungeonOf = (run: Pick<Doc<"plainsDungeonRuns">, "dungeon">): DungeonPlace => run.dungeon ?? FIRST_DUNGEON;

const mineOf = (ctx: Ctx, email: string) =>
  ctx.db
    .query("plainsDungeonMembers")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

const rowsOf = (ctx: Ctx, runId: Id<"plainsDungeonRuns">) =>
  ctx.db
    .query("plainsDungeonMembers")
    .withIndex("by_runId", (q) => q.eq("runId", runId))
    .take(RUN_ROWS);

const deleteRun = async (ctx: MutationCtx, runId: Id<"plainsDungeonRuns">) => {
  for (const row of await rowsOf(ctx, runId)) await ctx.db.delete("plainsDungeonMembers", row._id);
  const run = await ctx.db.get("plainsDungeonRuns", runId);
  if (!run) return;
  const room = run.roomId && (await ctx.db.get("worldRooms", run.roomId));
  if (room && room.memberCount === 0) await ctx.db.delete("worldRooms", room._id);
  await ctx.db.delete("plainsDungeonRuns", runId);
};

const callOff = async (ctx: MutationCtx, run: Doc<"plainsDungeonRuns">, why: "calledOff" | "timedOut", name: string) => {
  await ctx.db.patch("plainsDungeonRuns", run._id, { status: "off", off: { why, name } });
  await ctx.scheduler.runAfter(CALLED_OFF_SHOWN_MS, internal.plainsDungeon.clear, { run: run._id });
};

/** With `userId`, only if the place in the run is that account's. */
export const leaveRun = async (ctx: MutationCtx, email: string, userId?: Id<"users">): Promise<boolean> => {
  const mine = await mineOf(ctx, email);
  if (!mine || (userId && mine.userId !== userId)) return false;
  await ctx.db.delete("plainsDungeonMembers", mine._id);
  const { length: size } = await rowsOf(ctx, mine.runId);
  if (size === 0) {
    await deleteRun(ctx, mine.runId);
    return true;
  }
  const run = await ctx.db.get("plainsDungeonRuns", mine.runId);
  if (run?.status === "running") await ctx.db.patch("plainsDungeonRuns", run._id, { size });
  if (run?.status === "asking") await callOff(ctx, run, "calledOff", mine.name);
  return true;
};

export const heldByRun = async (ctx: Ctx, room: Doc<"worldRooms">) =>
  isDungeonPlace(room.place) &&
  (await ctx.db
    .query("plainsDungeonRuns")
    .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
    .first()) !== null;

const leftParty = async (ctx: Ctx, run: Doc<"plainsDungeonRuns">, rows: Doc<"plainsDungeonMembers">[]) => {
  const party = await partyOfUser(ctx, run.leaderId);
  if (party?.leader !== run.leaderId) return rows.find((row) => row.userId === run.leaderId);
  return rows.find((row) => !party.members.includes(row.userId));
};

const goingRun = async (ctx: Ctx, email: string, dungeon: DungeonPlace) => {
  const mine = await mineOf(ctx, email);
  const run = mine && (await ctx.db.get("plainsDungeonRuns", mine.runId));
  return run && dungeonOf(run) === dungeon && (run.status === "running" || run.status === "over") ? run : null;
};

export const mayEnterDungeon = async (ctx: Ctx, email: string, dungeon: DungeonPlace, now: number) => {
  const run = await goingRun(ctx, email, dungeon);
  return run !== null && run.expiresAt > now;
};

export const dungeonRoom = async (ctx: MutationCtx, email: string, dungeon: DungeonPlace, now: number): Promise<Doc<"worldRooms"> | null> => {
  const run = await goingRun(ctx, email, dungeon);
  if (!run || run.expiresAt <= now) return null;
  const kept = run.roomId && (await ctx.db.get("worldRooms", run.roomId));
  if (kept) return kept;
  const rooms = await ctx.db
    .query("worldRooms")
    .withIndex("by_place_and_instance", (q) => q.eq("place", dungeon))
    .take(MAX_COPY);
  const used = new Set(rooms.map((room) => room.instance));
  let instance = 1;
  while (used.has(instance)) instance += 1;
  if (instance > MAX_COPY) return null;
  const roomId = await ctx.db.insert("worldRooms", { place: dungeon, instance, memberCount: 0 });
  await ctx.db.patch("plainsDungeonRuns", run._id, { roomId });
  return await ctx.db.get("worldRooms", roomId);
};

export const dungeonJoined = async (ctx: Ctx, email: string, dungeon: DungeonPlace, profile: Pick<Doc<"plainsProfiles">, DungeonPlace> | null): Promise<{ run: DungeonStart & { id: Id<"plainsDungeonRuns"> }; wonOn?: string } | null> => {
  const run = await goingRun(ctx, email, dungeon);
  if (!run) return null;
  const room = run.roomId && (await ctx.db.get("worldRooms", run.roomId));
  const last = profile?.[dungeon];
  return { run: { id: run._id, since: room ? room._creationTime : run._creationTime, level: run.level, size: run.size, ...(room ? { copy: room.instance } : {}), ...(run.status === "over" ? { over: true } : {}) }, ...(last ? { wonOn: last.day } : {}) };
};

export const dungeonWon = async (ctx: MutationCtx, dungeon: DungeonPlace, runId: string | undefined, saved: Doc<"plainsProfiles">[DungeonPlace], wonAt: number) => {
  const id = runId === undefined ? null : ctx.db.normalizeId("plainsDungeonRuns", runId);
  const run = id && (await ctx.db.get("plainsDungeonRuns", id));
  if (run?.status === "running" && dungeonOf(run) === dungeon) await ctx.db.patch("plainsDungeonRuns", run._id, { status: "over" });
  return afterWin(saved, sydneyDayKey(wonAt));
};

const peopleOf = async (ctx: Ctx, party: PartyView): Promise<(DungeonMember & { email: string })[]> => {
  const people = await Promise.all(
    party.members.map(async (userId) => {
      const id = ctx.db.normalizeId("users", userId);
      const email = (id && (await ctx.db.get("users", id)))?.email?.toLowerCase();
      if (!email) return [];
      const [profile, member, known] = await Promise.all([profileOf(ctx, email), memberByEmail(ctx, email), nameFor(ctx, email)]);
      const name = shortName(member?.name ?? known);
      return [{ userId, email, name, level: profile ? settledProgress(profile).level : 1, ...(member?.place ? { place: member.place } : {}) }];
    }),
  );
  const onePerAddress = new Map<string, (typeof people)[number][number]>();
  for (const person of people.flat()) if (!onePerAddress.has(person.email) || person.userId === party.leader) onePerAddress.set(person.email, person);
  return [...onePerAddress.values()];
};

const readyToGo = async (ctx: Ctx, me: string, party: PartyView | null, dungeon: DungeonPlace) => {
  const people = party ? await peopleOf(ctx, party) : [];
  return { people, refused: dungeonRefusal(me, party?.leader ?? null, people, dungeon) };
};

export const ask = mutation({
  args: { dungeon: dungeonArg },
  returns: v.null(),
  handler: async (ctx, { dungeon = FIRST_DUNGEON }) => {
    const email = await requireEmail(ctx);
    const found = await partyOfCaller(ctx, email);
    const { people, refused } = await readyToGo(ctx, found?.me ?? "", found?.party ?? null, dungeon);
    if (refused || !found) throw new ConvexError(refusalCopy(refused ?? { why: "needParty" }, dungeon));
    const now = Date.now();
    const mine = await mineOf(ctx, email);
    const open = mine && (await ctx.db.get("plainsDungeonRuns", mine.runId));
    if (open?.status === "asking" && open.leaderId === found.me && dungeonOf(open) === dungeon && open.expiresAt > now) return null;
    for (const person of people) await leaveRun(ctx, person.email);
    const run = await ctx.db.insert("plainsDungeonRuns", {
      dungeon,
      leaderId: found.me,
      level: dungeonLevel(people.map((person) => person.level)),
      size: people.length,
      status: "asking",
      expiresAt: now + DUNGEON_READY_MS,
    });
    for (const { userId, email: theirs, name } of people) await ctx.db.insert("plainsDungeonMembers", { runId: run, userId, email: theirs, name, ready: userId === found.me });
    await ctx.scheduler.runAfter(DUNGEON_READY_MS, internal.plainsDungeon.timeOut, { run });
    return null;
  },
});

export const answer = mutation({
  args: { run: v.id("plainsDungeonRuns"), ready: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const mine = await mineOf(ctx, email);
    const run = mine && (await ctx.db.get("plainsDungeonRuns", mine.runId));
    const now = Date.now();
    if (!mine || !run || run._id !== args.run || run.status !== "asking" || run.expiresAt <= now) return null;
    if (!args.ready) {
      await callOff(ctx, run, "calledOff", mine.name);
      return null;
    }
    await ctx.db.patch("plainsDungeonMembers", mine._id, { ready: true });
    const rows = await rowsOf(ctx, run._id);
    if (rows.some((row) => !row.ready && row._id !== mine._id)) return null;
    const quitter = await leftParty(ctx, run, rows);
    if (quitter) {
      await callOff(ctx, run, "calledOff", quitter.name);
      return null;
    }
    for (const row of rows) {
      const member = await memberByEmail(ctx, row.email);
      if (member?.place === DUNGEON_DOOR[dungeonOf(run)]) continue;
      await callOff(ctx, run, "calledOff", row.name);
      return null;
    }
    await ctx.db.patch("plainsDungeonRuns", run._id, { status: "running", expiresAt: now + RUN_MS });
    await ctx.scheduler.runAfter(RUN_MS, internal.plainsDungeon.clear, { run: run._id });
    return null;
  },
});

export const timeOut = internalMutation({
  args: { run: v.id("plainsDungeonRuns") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const run = await ctx.db.get("plainsDungeonRuns", args.run);
    if (run?.status !== "asking") return null;
    const slow = (await rowsOf(ctx, run._id)).find((row) => !row.ready);
    if (slow) await callOff(ctx, run, "timedOut", slow.name);
    return null;
  },
});

export const clear = internalMutation({
  args: { run: v.id("plainsDungeonRuns") },
  returns: v.null(),
  handler: async (ctx, { run }) => {
    await deleteRun(ctx, run);
    return null;
  },
});

export const mine = query({
  args: { day: v.string(), dungeon: dungeonArg },
  returns: v.object({
    fullReward: v.boolean(),
    run: v.union(
      v.null(),
      v.object({
        id: v.id("plainsDungeonRuns"),
        status: v.union(v.literal("asking"), v.literal("running"), v.literal("over"), v.literal("off")),
        me: v.string(),
        leaderId: v.string(),
        expiresAt: v.number(),
        off: v.optional(v.object({ why: v.union(v.literal("calledOff"), v.literal("timedOut")), name: v.string() })),
        members: v.array(v.object({ userId: v.string(), name: v.string(), ready: v.boolean() })),
      }),
    ),
  }),
  handler: async (ctx, { day, dungeon = FIRST_DUNGEON }) => {
    const email = await optionalEmail(ctx);
    if (!email) return { fullReward: true, run: null };
    const fullReward = winsToday((await profileOf(ctx, email))?.[dungeon], day) === 0;
    const mine = await mineOf(ctx, email);
    const run = mine && (await ctx.db.get("plainsDungeonRuns", mine.runId));
    if (!mine || !run || dungeonOf(run) !== dungeon) return { fullReward, run: null };
    const members = (await rowsOf(ctx, run._id)).map(({ userId, name, ready }) => ({ userId, name, ready }));
    return { fullReward, run: { id: run._id, status: run.status, me: mine.userId, leaderId: run.leaderId, expiresAt: run.expiresAt, ...(run.off ? { off: run.off } : {}), members } };
  },
});

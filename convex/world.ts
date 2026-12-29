import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { partyBack, partyGone, partyRoomOn } from "./plainsParty";
import { dungeonRoom, heldByRun, leaveRun, mayEnterDungeon } from "./plainsDungeon";
import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { shutTo } from "./environment";
import { isPlainsMap, settledProgress, tooLowFor, tooLowNotice } from "../shared/plains";
import { jobOf } from "../shared/plainsJobs";
import {
  ASK_MS,
  CHAT_LOG_SIZE,
  CHAT_KEEP_MS,
  CHAT_PAGE,
  COMINGS_KEEP_MS,
  COMINGS_SHOWN_MS,
  CHAT_ROOM_CAP,
  CHAT_ROOM_CAP_MS,
  SAY_KEEP_MS,
  cleanLine,
  cleanPoke,
  MAX_SAY_LENGTH,
  sayTooLong,
  OFFLINE_LIST_SIZE,
  OFFLINE_ALL_MAX,
  POKE_EVERY_MS,
  POKED_GAP_MS,
  arrivalSpot,
  canTravel,
  canTeleport,
  listedPlace,
  clearSpot,
  coversPadLabel,
  ELSEWHERE_NAMES,
  standIn,
  isPlace,
  PLACES,
  PLACE_TITLES,
  type Place,
  clampTarget,
  distance,
  fullBucket,
  INTERACT_RADIUS,
  isEmote,
  isAskKind,
  isDuelPick,
  duelWinner,
  DUEL_AGAIN_MS,
  DUEL_FIRST_MS,
  DUEL_MAX_ROUNDS,
  DUEL_PICK_CHANGES,
  DUEL_PICK_ORDER,
  DUEL_REVEAL_MS,
  EMOTE_MS,
  isValidLook,
  LOOK_SAVE_GAP_MS,
  MAX_BLOCKS,
  lookFor,
  withHeight,
  posAt,
  LEAVE_GRACE_MS,
  PRESENCE_TOUCH_MS,
  PRESENCE_TTL_MS,
  REPORT_CONTEXT_LINES,
  REPORT_OWN_LINES,
  REPORT_WINDOW_MS,
  REPORTS_PER_WINDOW,
  ROOM_CAP,
  spawnFor,
  SWEEP_EVERY_MS,
  takeToken,
  THROTTLE_KEEP_MS,
  TYPING_REFRESH_MS,
  isPingBars,
  PING_PUBLISH_MS,
  WORLD_PLACE,
  DUNGEON_DOOR,
  isDungeonPlace,
  HOME,
  HOME_ARRIVAL,
  BACKYARD,
  isPrivatePlace,
  ARRIVE_NEAR,
  INVITE_MS,
  KNOCK_AGAIN_MS,
  KNOCK_MS,
  POKE_ARRIVAL_MS,
  type StateBucket,
  JOINED_WORLD,
} from "../shared/world";
import { accountName, shortName } from "../shared/names";
import { HOME_CAP, homeObstacles, seatHere, type Placed } from "../shared/home";
import { BALL_PLACE, ballAt, KICK_GAP_MS, KICK_REACH, kickBall as rollFromKick, kickDirection, restingBall } from "../shared/ball";
import { sanitizePath } from "../shared/worldPath";
import { NAP_AFTER_MS } from "../shared/nap";
import { isGameId, type GameId } from "../shared/games";
import { gameIdValidator } from "./gameScoreData";
import { worldAskValidator, worldLookValidator, worldReplyValidator, worldWalkFields, worldWaypointValidator } from "./worldData";
import { Ctx, currentStaffYear, getProfile, optionalEmail, requireEmail, resolveName } from "./model";
import { CAFE_PLACE } from "../shared/cafeGames";
import { cafeMoved, cafeSat, dropStaleWatches, dropWatchesOf } from "./cafeGames";
import { handOnIn, heldRoomOf, mahjongMoved, mahjongSit, mahjongStood } from "./mahjong";
import { IN_APP_MS, IN_APP_SCAN } from "../shared/appPresence";
import { appPresenceOf } from "./presence";
import { giveStarterSeeds } from "./farmData";
import { byFountain, walkStaysByFountain } from "../shared/plainsFountain";
import { restAt, profileOf } from "./plainsRest";

// Shed World, the Garden. See docs/adr/0021-shed-world-garden-without-gl.md for the write budget.
// Every mutation writes at most the caller's own state row, plus their
// presence mark at most once every PRESENCE_TOUCH_MS, plus one chat line for
// `say`. An action the rate limit turns away writes nothing.

/** Rooms of one place looked at when picking one with space. */
const ROOM_SCAN = 50;
/** Rows the sweeper deletes of each kind per run. */
const SWEEP_BATCH = 50;

export const nameFor = async (ctx: Ctx, email: string): Promise<string> => {
  const resolved = await resolveName(ctx, email, currentStaffYear());
  if (resolved) return resolved;
  const user = await ctx.db
    .query("users")
    .withIndex("email", (q) => q.eq("email", email))
    .first();
  return accountName(user?.name, email);
};

const savedLook = (ctx: Ctx, email: string) =>
  ctx.db
    .query("worldLooks")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

export const memberByEmail = (ctx: Ctx, email: string) =>
  ctx.db
    .query("worldMembers")
    .withIndex("by_email", (q) => q.eq("email", email))
    .first();

/**
 * The game someone is in right now. The game screen keeps their gamePlayers
 * row up to date (in, switching, out, or quiet too long), so this is the one
 * place the People list, its "In the app" list and the arcade all read. A
 * game this backend doesn't have yet (a staging app's, on dev) reads as none.
 */
export const gameOf = async (ctx: Ctx, email: string): Promise<GameId | undefined> => {
  const game = (
    await ctx.db
      .query("gamePlayers")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first()
  )?.game;
  return game !== undefined && isGameId(game) ? game : undefined;
};

const stateOf = (ctx: Ctx, memberId: Id<"worldMembers">) =>
  ctx.db
    .query("worldState")
    .withIndex("by_memberId", (q) => q.eq("memberId", memberId))
    .unique();

export const fountainArrival = async (ctx: Ctx, email: string, now: number) => {
  const member = await memberByEmail(ctx, email);
  if (!member || placeOf(member) !== WORLD_PLACE) return null;
  const state = await stateOf(ctx, member._id);
  return state && byFountain(WORLD_PLACE, { x: state.toX, z: state.toZ }) ? Math.max(now, posAt(state, now).arrivesAt) : null;
};

const pingOf = (ctx: Ctx, memberId: Id<"worldMembers">) =>
  ctx.db
    .query("worldPings")
    .withIndex("by_memberId", (q) => q.eq("memberId", memberId))
    .unique();

const presenceOf = (ctx: Ctx, memberId: Id<"worldMembers">) =>
  ctx.db
    .query("worldPresence")
    .withIndex("by_memberId", (q) => q.eq("memberId", memberId))
    .unique();

const blocks = async (ctx: Ctx, email: string, other: string) =>
  (await ctx.db
    .query("worldBlocks")
    .withIndex("by_email_and_blockedEmail", (q) => q.eq("email", email).eq("blockedEmail", other))
    .first()) !== null;

/** Whether either of two people has blocked the other. */
export const blockedEither = async (ctx: Ctx, a: string, b: string) =>
  a !== b && ((await blocks(ctx, a, b)) || (await blocks(ctx, b, a)));

/**
 * Who a profile card is for: someone in the World by their member id, or
 * someone who isn't (People's In the app and Not here right now lists) by
 * their staff profile. Their email, or null when neither is found.
 */
export const personArgs = { memberId: v.optional(v.id("worldMembers")), profileId: v.optional(v.id("staffProfiles")) };
export const personEmail = async (ctx: Ctx, who: { memberId?: Id<"worldMembers">; profileId?: Id<"staffProfiles"> }) => {
  if (who.memberId) return (await ctx.db.get("worldMembers", who.memberId))?.email ?? null;
  if (who.profileId) return (await ctx.db.get("staffProfiles", who.profileId))?.email ?? null;
  return null;
};

/** The caller's member and state rows. Throws when they aren't in the world. */
export const requireMe = async (ctx: MutationCtx) => {
  const email = await requireEmail(ctx);
  const member = await memberByEmail(ctx, email);
  const state = member && (await stateOf(ctx, member._id));
  if (!member || !state) throw new ConvexError("You've left the garden. Open it again to come back.");
  return { email, member, state };
};

/** Marks a member present, unless they were marked moments ago. */
export const touchPresence = async (ctx: MutationCtx, memberId: Id<"worldMembers">, now: number) => {
  const presence = await presenceOf(ctx, memberId);
  if (!presence) await ctx.db.insert("worldPresence", { memberId, lastSeen: now });
  else if (now - presence.lastSeen >= PRESENCE_TOUCH_MS) {
    await ctx.db.patch("worldPresence", presence._id, { lastSeen: now });
  }
};

/**
 * Takes someone out of the Garden for good when their account is deleted:
 * their member, state and presence go, the room count follows, and no rate
 * limits are kept (they'd hold the deleted email).
 */
export const removeFromWorld = async (ctx: MutationCtx, email: string) => {
  const member = await memberByEmail(ctx, email);
  if (member) await removeMember(ctx, member, { keepLimits: false });
  await leaveRun(ctx, email);
  const now = Date.now();
  for (const home of await ctx.db.query("worldRooms").withIndex("by_owner", (q) => q.eq("owner", email)).take(HOME_CAP)) {
    const guests = await ctx.db
      .query("worldMembers")
      .withIndex("by_roomId", (q) => q.eq("roomId", home._id))
      .take(HOME_CAP);
    for (const guest of guests) {
      const here = await ctx.db.get("worldRooms", home._id);
      const state = await stateOf(ctx, guest._id);
      if (!here || !state) continue;
      const garden = await roomWithSpace(ctx);
      await switchRoom(ctx, guest, here, garden, WORLD_PLACE);
      const { x, z } = await landIn(ctx, garden, spawnFor(guest.email), now, guest._id);
      await ctx.db.patch("worldState", state._id, { fromX: x, fromZ: z, toX: x, toZ: z, startedAt: now, ...FRESH_IN_ROOM });
    }
    if (await ctx.db.get("worldRooms", home._id)) await deleteRoom(ctx, home._id);
  }
};

export const leaveRunOf = async (ctx: MutationCtx, email: string, userId: Id<"users">) => {
  if (!(await leaveRun(ctx, email, userId))) return;
  const member = await memberByEmail(ctx, email);
  const here = member && (await ctx.db.get("worldRooms", member.roomId));
  const state = member && (await stateOf(ctx, member._id));
  if (!member || !here || !state || !isDungeonPlace(here.place)) return;
  const door = DUNGEON_DOOR[here.place];
  const now = Date.now();
  const room = await roomWithSpace(ctx, door);
  await switchRoom(ctx, member, here, room, door);
  const arrival = arrivalSpot(here.place, door);
  const { x, z } = await landIn(ctx, room, arrival, now, member._id);
  const heading = arrival.heading === undefined ? {} : { heading: arrival.heading };
  await ctx.db.patch("worldState", state._id, { ...FRESH_IN_ROOM, fromX: x, fromZ: z, toX: x, toZ: z, startedAt: now, ...heading });
};

const visitorOf = (ctx: Ctx, email: string) =>
  ctx.db
    .query("worldVisitors")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

type LeftAt = { lastPlace: Place; lastX: number; lastZ: number };

const markSeen = async (ctx: MutationCtx, email: string, name: string, now: number, leftAt?: LeftAt | { arrivedAt: number }) => {
  const row = await visitorOf(ctx, email);
  if (row) await ctx.db.patch("worldVisitors", row._id, { name, lastSeenAt: now, ...leftAt });
  else await ctx.db.insert("worldVisitors", { email, name, lastSeenAt: now, ...leftAt });
};

/** Notes where someone was when they went to a home, so its door takes them back there. */
const rememberHomeFrom = async (ctx: MutationCtx, email: string, name: string, from: Place, now: number) => {
  const row = await visitorOf(ctx, email);
  if (row) await ctx.db.patch("worldVisitors", row._id, { homeFrom: from });
  else await ctx.db.insert("worldVisitors", { email, name, lastSeenAt: now, homeFrom: from });
};

/** Where a home's door takes someone: back where they came from, else the Garden. */
export const homeBackTo = async (ctx: Ctx, email: string): Promise<Place> => {
  const from = (await visitorOf(ctx, email))?.homeFrom;
  if (isDungeonPlace(from)) return DUNGEON_DOOR[from];
  return from !== undefined && isPlace(from) && !isPrivatePlace(from) && !shutTo(from) ? from : WORLD_PLACE;
};

type Arrival = { place: Place; owner?: string; roomId?: Id<"worldRooms">; spot: { x: number; z: number } };

type KnownPlaces = { backyard: boolean; terraces: boolean; cloudtops: boolean };

const LATER_CLOUDTOPS: readonly Place[] = ["cloudtop2", "cloudtop3"];

const unknownPlace = (place: Place, known: KnownPlaces) => (place.startsWith("terraces") && !known.terraces) || (LATER_CLOUDTOPS.includes(place) && !known.cloudtops);

const gardenFor = (email: string): Arrival => ({ place: WORLD_PLACE, spot: spawnFor(email) });

const whereKnown = (arrival: Arrival, known: KnownPlaces, email: string): Arrival => {
  if (unknownPlace(arrival.place, known)) return gardenFor(email);
  return arrival.place === BACKYARD && !known.backyard ? { place: HOME, owner: arrival.owner, spot: { ...HOME_ARRIVAL } } : arrival;
};

const cameBackTo = (visitor: Doc<"worldVisitors"> | null, known: KnownPlaces): Arrival | null => {
  if (!visitor || !isPlace(visitor.lastPlace) || shutTo(visitor.lastPlace) || visitor.lastX === undefined || visitor.lastZ === undefined) return null;
  const spot = clampTarget(visitor.lastX, visitor.lastZ, visitor.lastPlace);
  return whereKnown(isPrivatePlace(visitor.lastPlace) ? { place: visitor.lastPlace, owner: visitor.email, spot } : { place: visitor.lastPlace, spot }, known, visitor.email);
};

const throttleOf = (ctx: Ctx, email: string) =>
  ctx.db
    .query("worldThrottle")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

type ChatLine = { text: string; kind?: "join" | "leave"; toWorld?: boolean };

/**
 * Who heard a line said at a home or in a backyard, and whose place it was:
 * they keep it in their log wherever they go (chatReader). Join and leave
 * lines, and lines said to the World, need neither.
 */
const hearers = async (ctx: MutationCtx, speaker: Speaker, line: ChatLine) => {
  if (!isPrivatePlace(speaker.place) || line.kind !== undefined || line.toWorld === true) return {};
  const room = await ctx.db.get("worldRooms", speaker.roomId);
  const members = await ctx.db
    .query("worldMembers")
    .withIndex("by_roomId", (q) => q.eq("roomId", speaker.roomId))
    .take(HOME_CAP);
  const heard = [...new Set([speaker.email, ...members.map((member) => member.email)])];
  return room?.owner === undefined ? { heard } : { owner: room.owner, heard };
};

type Speaker = { memberId: Id<"worldMembers">; roomId: Id<"worldRooms">; place: Place; email: string; name: string };

const speakerOf = (member: Doc<"worldMembers">): Speaker => ({
  memberId: member._id,
  roomId: member.roomId,
  place: placeOf(member),
  email: member.email,
  name: member.name,
});

/**
 * Adds a line, keeping the room within CHAT_ROOM_CAP lines from the last
 * CHAT_ROOM_CAP_MS: only that hour is read, however long the room's week of
 * lines is.
 */
const addChatLine = async (ctx: MutationCtx, speaker: Speaker, line: ChatLine, now: number) => {
  await ctx.db.insert("worldChat", { ...speaker, at: now, ...line, ...(await hearers(ctx, speaker, line)) });
  const lines = await ctx.db
    .query("worldChat")
    .withIndex("by_roomId_and_at", (q) => q.eq("roomId", speaker.roomId).gt("at", now - CHAT_ROOM_CAP_MS))
    .order("desc")
    .take(CHAT_ROOM_CAP + 5);
  for (const row of lines.slice(CHAT_ROOM_CAP)) await ctx.db.delete("worldChat", row._id);
};

const joinedLine = (member: Doc<"worldMembers">): ChatLine => {
  const place = placeOf(member);
  return { text: isPrivatePlace(place) ? "came in" : isPlainsMap(place) ? `came to ${PLACE_TITLES[place]}` : JOINED_WORLD, kind: "join" };
};

const ballOf = (ctx: Ctx, roomId: Id<"worldRooms">) =>
  ctx.db
    .query("worldBalls")
    .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
    .unique();

const deleteRoom = async (ctx: MutationCtx, roomId: Id<"worldRooms">) => {
  const ball = await ballOf(ctx, roomId);
  if (ball) await ctx.db.delete("worldBalls", ball._id);
  await ctx.db.delete("worldRooms", roomId);
};

const leaveRoom = async (ctx: MutationCtx, room: Doc<"worldRooms">) => {
  if (room.memberCount > 1) await ctx.db.patch("worldRooms", room._id, { memberCount: room.memberCount - 1 });
  else if ((await handOnIn(ctx, room._id)) || (await heldByRun(ctx, room))) await ctx.db.patch("worldRooms", room._id, { memberCount: 0 });
  else await deleteRoom(ctx, room._id);
};

export const dropRoomIfEmpty = async (ctx: MutationCtx, roomId: Id<"worldRooms">) => {
  const room = await ctx.db.get("worldRooms", roomId);
  if (room && room.memberCount === 0 && !(await handOnIn(ctx, roomId)) && !(await heldByRun(ctx, room))) await deleteRoom(ctx, roomId);
};

const LEFT_LINE: ChatLine = { text: "left", kind: "leave" };

const backWithinGrace = (visitor: Doc<"worldVisitors"> | null, now: number) =>
  visitor !== null && now - visitor.lastSeenAt < LEAVE_GRACE_MS;

export const sayLeft = internalMutation({
  args: {
    memberId: v.id("worldMembers"),
    roomId: v.id("worldRooms"),
    place: v.string(),
    email: v.string(),
    name: v.string(),
    leftAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { leftAt, ...speaker }) => {
    if (await memberByEmail(ctx, speaker.email)) return null;
    const visitor = await visitorOf(ctx, speaker.email);
    if (visitor && visitor.lastSeenAt > leftAt) return null;
    const place = isPlace(speaker.place) ? speaker.place : WORLD_PLACE;
    await addChatLine(ctx, { ...speaker, place }, LEFT_LINE, Date.now());
    return null;
  },
});

const leaveWorld = async (ctx: MutationCtx, member: Doc<"worldMembers">) => {
  if (placeOf(member) === WORLD_PLACE) await restAt(ctx, member.email, false, Date.now());
  await removeMember(ctx, member);
  const leftAt = (await visitorOf(ctx, member.email))?.lastSeenAt ?? Date.now();
  await ctx.scheduler.runAfter(LEAVE_GRACE_MS, internal.world.sayLeft, { ...speakerOf(member), leftAt });
};

/**
 * Takes everything of one member out of the world, and their room if it
 * empties. Their rate limits are kept for a while, so coming straight back
 * doesn't refill them.
 */
const removeMember = async (ctx: MutationCtx, member: Doc<"worldMembers">, { keepLimits = true } = {}) => {
  const state = await stateOf(ctx, member._id);
  if (state && keepLimits) {
    const { moveBucket, actBucket, sayBucket } = state;
    const now = Date.now();
    const kept = await throttleOf(ctx, member.email);
    if (kept) await ctx.db.patch("worldThrottle", kept._id, { moveBucket, actBucket, sayBucket, at: now });
    else {
      await ctx.db.insert("worldThrottle", {
        email: member.email,
        moveBucket,
        actBucket,
        sayBucket,
        joinBucket: fullBucket("join", now),
        at: now,
      });
    }
  }
  if (keepLimits) {
    const now = Date.now();
    const spot = state ? posAt(state, now) : null;
    const room = await ctx.db.get("worldRooms", member.roomId);
    const someoneElses = isPrivatePlace(placeOf(member)) && room?.owner !== member.email;
    const leftAt = spot && !someoneElses ? { lastPlace: placeOf(member), lastX: spot.x, lastZ: spot.z } : undefined;
    await markSeen(ctx, member.email, member.name, now, leftAt);
  }
  if (state) await ctx.db.delete("worldState", state._id);
  await cafeMoved(ctx, member.email, null, Date.now());
  await mahjongMoved(ctx, member.email, null, Date.now());
  await dropWatchesOf(ctx, member.email);
  await partyGone(ctx, member.email, Date.now());
  const presence = await presenceOf(ctx, member._id);
  if (presence) await ctx.db.delete("worldPresence", presence._id);
  const ping = await pingOf(ctx, member._id);
  if (ping) await ctx.db.delete("worldPings", ping._id);
  await ctx.db.delete("worldMembers", member._id);
  const room = await ctx.db.get("worldRooms", member.roomId);
  if (room) await leaveRoom(ctx, room);
};

const sweeperMeta = (ctx: Ctx) =>
  ctx.db
    .query("worldMeta")
    .withIndex("by_key", (q) => q.eq("key", "sweeper"))
    .unique();

/**
 * Makes sure a sweep is coming. The sweeper reschedules itself while anyone
 * is in the world and stops when it's empty, so an empty world costs nothing.
 */
const ensureSweeper = async (ctx: MutationCtx, now: number) => {
  const meta = await sweeperMeta(ctx);
  // A run is due soon, and not overdue enough to have been lost. One booked
  // far ahead (for the last chat lines to expire) is too late for presence.
  if (meta?.sweepAt !== undefined && meta.sweepAt > now - SWEEP_EVERY_MS && meta.sweepAt <= now + SWEEP_EVERY_MS) return;
  const sweepAt = now + SWEEP_EVERY_MS;
  if (meta) await ctx.db.patch("worldMeta", meta._id, { sweepAt });
  else await ctx.db.insert("worldMeta", { key: "sweeper", sweepAt });
  await ctx.scheduler.runAt(sweepAt, internal.world.sweep, {});
};

export const placeOf = (member: Doc<"worldMembers">): Place => (isPlace(member.place) ? member.place : WORLD_PLACE);

export const homeOf = async (ctx: Ctx, member: Doc<"worldMembers">): Promise<string | null> => {
  if (placeOf(member) !== HOME) return null;
  return (await ctx.db.get("worldRooms", member.roomId))?.owner ?? null;
};

export const ownerOf = async (ctx: Ctx, member: Doc<"worldMembers">): Promise<string | null> => {
  if (!isPrivatePlace(placeOf(member))) return null;
  return (await ctx.db.get("worldRooms", member.roomId))?.owner ?? null;
};

export const homeRowOf = (ctx: Ctx, owner: string) =>
  ctx.db
    .query("worldHomes")
    .withIndex("by_owner", (q) => q.eq("owner", owner))
    .unique();

const homeItemsOf = async (ctx: Ctx, member: Doc<"worldMembers">): Promise<readonly Placed[]> => {
  const owner = await homeOf(ctx, member);
  return owner ? ((await homeRowOf(ctx, owner))?.items ?? []) : [];
};

const obstaclesIn = async (ctx: Ctx, member: Doc<"worldMembers">) => homeObstacles(await homeItemsOf(ctx, member));

const liveInvite = async (ctx: Ctx, owner: string, guest: string, now: number) => {
  const row = await ctx.db
    .query("worldInvites")
    .withIndex("by_owner_and_guest", (q) => q.eq("owner", owner).eq("guest", guest))
    .first();
  return row && row.expiresAt > now ? row : null;
};

const mayEnterHome = async (ctx: Ctx, owner: string, email: string, now: number) =>
  owner === email || ((await liveInvite(ctx, owner, email, now)) !== null && !(await blockedEither(ctx, owner, email)));

const privateRoom = async (ctx: MutationCtx, place: Place, owner: string): Promise<Doc<"worldRooms"> | null> => {
  const found = await ctx.db
    .query("worldRooms")
    .withIndex("by_owner_and_place", (q) => q.eq("owner", owner).eq("place", place))
    .first();
  if (found) return found.memberCount < HOME_CAP ? found : null;
  const roomId = await ctx.db.insert("worldRooms", { place, instance: 1, memberCount: 0, owner });
  return (await ctx.db.get("worldRooms", roomId))!;
};

const roomFor = async (ctx: MutationCtx, place: Place, owner: string | undefined) =>
  isPrivatePlace(place) ? (owner ? await privateRoom(ctx, place, owner) : null) : await roomWithSpace(ctx, place);

const roomWithSpace = async (ctx: MutationCtx, place: Place = WORLD_PLACE): Promise<Doc<"worldRooms">> => {
  if (isPrivatePlace(place)) return await roomWithSpace(ctx, WORLD_PLACE);
  const rooms = await ctx.db
    .query("worldRooms")
    .withIndex("by_place_and_instance", (q) => q.eq("place", place))
    .take(ROOM_SCAN);
  const open = rooms.find((room) => room.memberCount < ROOM_CAP);
  if (open) return open;
  let instance = 1;
  if (rooms.length < ROOM_SCAN) {
    // Every room was seen: the lowest instance number none is using.
    const used = new Set(rooms.map((room) => room.instance));
    while (used.has(instance)) instance++;
  } else {
    // More rooms than the scan: one past the highest, which is never taken.
    const highest = await ctx.db
      .query("worldRooms")
      .withIndex("by_place_and_instance", (q) => q.eq("place", place))
      .order("desc")
      .first();
    instance = (highest?.instance ?? 0) + 1;
  }
  const roomId = await ctx.db.insert("worldRooms", { place, instance, memberCount: 0 });
  return (await ctx.db.get("worldRooms", roomId))!;
};

/**
 * Enters the garden: the first room with space, or a new one. Someone already
 * in it (another tab, or a phone that lost signal) keeps their place.
 */
const beside = (at: { x: number; z: number }, place: Place, extra: ReturnType<typeof homeObstacles>) =>
  clampTarget(at.x + ARRIVE_NEAR * 0.8, at.z + ARRIVE_NEAR * 0.6, place, extra);

const pokedTo = async (ctx: MutationCtx, email: string, rawId: string, now: number, known: KnownPlaces): Promise<Arrival | null> => {
  const pokeId = ctx.db.normalizeId("worldPokes", rawId);
  const poke = pokeId && (await ctx.db.get("worldPokes", pokeId));
  if (!poke || poke.to !== email || now - poke.at > POKE_ARRIVAL_MS || (await blockedEither(ctx, email, poke.from))) return null;
  const poker = await memberByEmail(ctx, poke.from);
  const pokerState = poker && (await stateOf(ctx, poker._id));
  if (poker && pokerState && !shutTo(placeOf(poker))) {
    const place = placeOf(poker);
    const owner = (await ownerOf(ctx, poker)) ?? undefined;
    if (!owner || (await mayEnterHome(ctx, owner, email, now))) {
      const there = { place, owner, roomId: poker.roomId, spot: beside(posAt(pokerState, now), place, await obstaclesIn(ctx, poker)) };
      return whereKnown(there, known, email);
    }
  }
  if (!isPlace(poke.place) || shutTo(poke.place)) return null;
  if (isPrivatePlace(poke.place) && (!poke.owner || !(await mayEnterHome(ctx, poke.owner, email, now)))) return null;
  const extra = poke.place === HOME && poke.owner ? homeObstacles((await homeRowOf(ctx, poke.owner))?.items ?? []) : [];
  return whereKnown({ place: poke.place, owner: poke.owner, spot: beside({ x: poke.x, z: poke.z }, poke.place, extra) }, known, email);
};

const invitedTo = async (ctx: MutationCtx, email: string, rawId: string, now: number): Promise<Arrival | null> => {
  const inviteId = ctx.db.normalizeId("worldInvites", rawId);
  const invite = inviteId && (await ctx.db.get("worldInvites", inviteId));
  if (!invite || invite.guest !== email || invite.expiresAt <= now || (await blockedEither(ctx, email, invite.owner))) return null;
  return { place: HOME, owner: invite.owner, spot: { ...HOME_ARRIVAL } };
};

const dungeonOr = async (ctx: MutationCtx, email: string, wanted: Arrival | null, now: number): Promise<Arrival | null> => {
  if (!wanted || !isDungeonPlace(wanted.place)) return wanted;
  const room = await dungeonRoom(ctx, email, wanted.place, now);
  const door = DUNGEON_DOOR[wanted.place];
  return room ? { ...wanted, roomId: room._id } : { place: door, spot: arrivalSpot(wanted.place, door) };
};

const arrivalRoom = async (ctx: MutationCtx, wanted: Arrival, current?: Doc<"worldRooms">) => {
  const stays = current && current.place === wanted.place && current.owner === wanted.owner;
  if (stays && (wanted.roomId === undefined || wanted.roomId === current._id)) return current;
  const kept = wanted.roomId ? await ctx.db.get("worldRooms", wanted.roomId) : null;
  const cap = isPrivatePlace(wanted.place) ? HOME_CAP : ROOM_CAP;
  if (kept && kept.place === wanted.place && kept.owner === wanted.owner && kept.memberCount < cap) return kept;
  return await roomFor(ctx, wanted.place, wanted.owner);
};

const switchRoom = async (ctx: MutationCtx, member: Doc<"worldMembers">, here: Doc<"worldRooms">, room: Doc<"worldRooms">, place: Place) => {
  await ctx.db.patch("worldRooms", room._id, { memberCount: room.memberCount + 1 });
  await leaveRoom(ctx, here);
  await ctx.db.patch("worldMembers", member._id, { roomId: room._id, place });
  await cafeMoved(ctx, member.email, room._id, Date.now());
  await mahjongMoved(ctx, member.email, room._id, Date.now());
  await dropWatchesOf(ctx, member.email);
  if (isDungeonPlace(here.place) && place !== here.place) await leaveRun(ctx, member.email);
};

const landIn = async (ctx: MutationCtx, room: Doc<"worldRooms">, spot: { x: number; z: number }, now: number, except?: Id<"worldMembers">) => {
  const members = await ctx.db
    .query("worldMembers")
    .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
    .take(ROOM_CAP);
  const taken = [];
  for (const other of members) {
    if (other._id === except) continue;
    const state = await stateOf(ctx, other._id);
    if (state) taken.push(posAt(state, now));
  }
  const place = isPlace(room.place) ? room.place : WORLD_PLACE;
  const extra = room.place === HOME && room.owner ? homeObstacles((await homeRowOf(ctx, room.owner))?.items ?? []) : [];
  return clearSpot(place, spot, { taken, extra, labels: !coversPadLabel(place, spot) });
};

/** The Café room someone's mahjong table is in, when they hold a seat mid-hand and it has space. */
const tableRoomFor = async (ctx: MutationCtx, email: string) => {
  const roomId = await heldRoomOf(ctx, email);
  const room = roomId && (await ctx.db.get("worldRooms", roomId));
  return room && room.place === CAFE_PLACE && room.memberCount < ROOM_CAP ? room : null;
};

/** Coming back to the Café mid-hand goes back to the table's room, so the seat can be sat in again. */
const backToTable = async (ctx: MutationCtx, email: string, wanted: Arrival | null): Promise<Arrival | null> => {
  if (wanted?.place !== CAFE_PLACE) return wanted;
  const room = await tableRoomFor(ctx, email);
  return room ? { ...wanted, roomId: room._id } : wanted;
};

const FRESH_IN_ROOM = {
  say: undefined,
  ask: undefined,
  reply: undefined,
  answered: undefined,
  away: undefined,
  playing: undefined,
  reading: undefined,
  seat: undefined,
  typing: undefined,
  path: undefined,
  heading: undefined,
};

export const join = mutation({
  args: { poke: v.optional(v.string()), invite: v.optional(v.string()), backyard: v.optional(v.boolean()), terraces: v.optional(v.boolean()), cloudtops: v.optional(v.boolean()), rejoin: v.optional(v.id("worldMembers")) },
  returns: v.object({
    roomId: v.id("worldRooms"),
    memberId: v.id("worldMembers"),
    instance: v.number(),
    place: v.string(),
    serverNow: v.number(),
  }),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const now = Date.now();
    const known = { backyard: args.backyard === true, terraces: args.terraces === true, cloudtops: args.cloudtops === true };
    const lastVisit = await visitorOf(ctx, email);
    const quietReturn = backWithinGrace(lastVisit, now);
    // Back within the grace, it's the same visit: it keeps its arrival.
    const arrivedAt = quietReturn ? (lastVisit?.arrivedAt ?? now) : now;
    let member = await memberByEmail(ctx, email);
    if (member && !(await stateOf(ctx, member._id))) {
      await removeMember(ctx, member);
      member = null;
    }
    let room = member && (await ctx.db.get("worldRooms", member.roomId));
    const askedFor = async () =>
      (args.invite !== undefined ? await invitedTo(ctx, email, args.invite, now) : null) ??
      (args.poke !== undefined ? await dungeonOr(ctx, email, await pokedTo(ctx, email, args.poke, now, known), now) : null);
    if (!member || !room) {
      if (member) await removeMember(ctx, member);
      // Back soon after leaving: the rate limits carry on where they were,
      // and joining itself is limited.
      const kept = await throttleOf(ctx, email);
      let buckets = { moveBucket: fullBucket("move", now), actBucket: fullBucket("act", now), sayBucket: fullBucket("say", now) };
      if (kept) {
        const token = takeToken("join", kept.joinBucket, now);
        if (!token.ok) {
          throw new ConvexError(`You've come and gone a few times. Try again in ${Math.ceil(token.retryInMs / 1000)}s.`);
        }
        await ctx.db.patch("worldThrottle", kept._id, { joinBucket: token.bucket, at: now });
        buckets = { moveBucket: kept.moveBucket, actBucket: kept.actBucket, sayBucket: kept.sayBucket };
      }
      const wanted = (await askedFor()) ?? (await dungeonOr(ctx, email, await backToTable(ctx, email, cameBackTo(await visitorOf(ctx, email), known)), now));
      const wantedRoom = wanted && (await arrivalRoom(ctx, wanted));
      const back = wantedRoom ? wanted : null;
      room = wantedRoom ?? (await roomWithSpace(ctx));
      const spawn = await landIn(ctx, room, back?.spot ?? spawnFor(email), now);
      const plains = await profileOf(ctx, email);
      const job = jobOf(plains?.job);
      const memberId = await ctx.db.insert("worldMembers", {
        roomId: room._id,
        email,
        name: await nameFor(ctx, email),
        look: withHeight((await savedLook(ctx, email))?.look ?? lookFor(email), email),
        joinedAt: arrivedAt,
        ...(back && back.place !== WORLD_PLACE ? { place: back.place } : {}),
        ...(job ? { job } : {}),
      });
      await ctx.db.insert("worldState", {
        memberId,
        fromX: spawn.x,
        fromZ: spawn.z,
        toX: spawn.x,
        toZ: spawn.z,
        startedAt: now,
        ...buckets,
      });
      await ctx.db.patch("worldRooms", room._id, { memberCount: room.memberCount + 1 });
      member = (await ctx.db.get("worldMembers", memberId))!;
      if (placeOf(member) === WORLD_PLACE) await restAt(ctx, email, byFountain(WORLD_PLACE, spawn), now);
      await cafeMoved(ctx, email, room._id, now);
      await mahjongMoved(ctx, email, room._id, now);
      await markSeen(ctx, email, member.name, now, { arrivedAt });
      if (!quietReturn) await addChatLine(ctx, speakerOf(member), joinedLine(member), now);
    } else {
      // Another tab or device joining the same member: count the visit.
      // A recovery rejoin belongs to an existing visit, so it keeps the count as is.
      if (args.rejoin !== member._id) {
        await ctx.db.patch("worldMembers", member._id, { visits: (member.visits ?? 1) + 1 });
      }
      // Still in a place that has closed since: out to The Garden, as a new visit would be.
      const wanted = await askedFor();
      const wantedRoom = wanted && (await arrivalRoom(ctx, wanted, room));
      const mustLeave = shutTo(placeOf(member)) || unknownPlace(placeOf(member), known);
      const asked = wantedRoom ? wanted : mustLeave ? gardenFor(email) : null;
      const there = wantedRoom ?? (asked && (await arrivalRoom(ctx, asked, room)));
      if (asked && there) {
        const fromGarden = placeOf(member) === WORLD_PLACE;
        if (there._id !== room._id) await switchRoom(ctx, member, room, there, asked.place);
        const state = (await stateOf(ctx, member._id))!;
        const { x, z } = await landIn(ctx, there, asked.spot, now, member._id);
        await ctx.db.patch("worldState", state._id, { fromX: x, fromZ: z, toX: x, toZ: z, startedAt: now, ...FRESH_IN_ROOM });
        if (fromGarden || asked.place === WORLD_PLACE) await restAt(ctx, member.email, byFountain(asked.place, { x, z }), now);
        room = (await ctx.db.get("worldRooms", there._id))!;
        member = (await ctx.db.get("worldMembers", member._id))!;
      }
    }
    await touchPresence(ctx, member._id, now);
    await partyBack(ctx, email);
    await ensureSweeper(ctx, now);
    if (placeOf(member) === BACKYARD && room.owner === email) await giveStarterSeeds(ctx, email, now);
    return { roomId: room._id, memberId: member._id, instance: room.instance, place: placeOf(member), serverNow: now };
  },
});

/**
 * Ends one visit. The member goes when their last visit does (another tab
 * may still be open). A phone that can't say goodbye is swept later.
 */
export const leave = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const email = await requireEmail(ctx);
    const member = await memberByEmail(ctx, email);
    if (!member) return null;
    const visits = member.visits ?? 1;
    if (visits > 1) await ctx.db.patch("worldMembers", member._id, { visits: visits - 1 });
    else {
      await leaveWorld(ctx, member);
    }
    return null;
  },
});

const turnedAway = v.object({ ok: v.literal(false), retryInMs: v.number(), serverNow: v.number() });

const spend = (kind: StateBucket, state: Doc<"worldState">, now: number) =>
  takeToken(kind, state[`${kind}Bucket`], now);

/**
 * Walks to a spot: one write per tap. The walk starts where the server says
 * the person is now, so nobody can teleport, and ends inside the courtyard.
 * With `stand` (behind the lectern), the spot and the way you then face come
 * from the place's stands, the same for everyone watching.
 */
export const move = mutation({
  args: { toX: v.number(), toZ: v.number(), path: v.optional(v.array(worldWaypointValidator)), stand: v.optional(v.string()) },
  returns: v.union(v.object({ ok: v.literal(true), ...worldWalkFields, serverNow: v.number() }), turnedAway),
  handler: async (ctx, { toX, toZ, path, stand: standId }) => {
    const { member, state } = await requireMe(ctx);
    const place = placeOf(member);
    const stand = standId === undefined ? null : standIn(place, standId);
    if (standId !== undefined && !stand) throw new ConvexError("That isn't somewhere you can stand.");
    const now = Date.now();
    const token = spend("move", state, now);
    if (!token.ok) return { ok: false as const, retryInMs: token.retryInMs, serverNow: now };
    const from = posAt(state, now);
    const extra = await obstaclesIn(ctx, member);
    const to = stand ?? clampTarget(toX, toZ, place, extra);
    const cleanPath = sanitizePath(path, place, extra);
    const heading = stand?.heading;
    if (state.seat !== undefined) await mahjongStood(ctx, member.email, now);
    const walk = {
      fromX: from.x,
      fromZ: from.z,
      toX: to.x,
      toZ: to.z,
      startedAt: now,
      ...(cleanPath ? { path: cleanPath } : {}),
      ...(heading === undefined ? {} : { heading }),
    };
    await ctx.db.patch("worldState", state._id, {
      fromX: walk.fromX,
      fromZ: walk.fromZ,
      toX: walk.toX,
      toZ: walk.toZ,
      startedAt: walk.startedAt,
      path: cleanPath,
      heading,
      away: undefined,
      playing: undefined,
      reading: undefined,
      seat: undefined,
      moveBucket: token.bucket,
    });
    if (place === WORLD_PLACE) await restAt(ctx, member.email, byFountain(place, to), now, posAt(walk, now).arrivesAt, walkStaysByFountain(walk));
    await touchPresence(ctx, member._id, now);
    return { ok: true as const, ...walk, serverNow: now };
  },
});

export const sit = mutation({
  args: { seat: v.string(), path: v.optional(v.array(worldWaypointValidator)) },
  returns: v.union(v.object({ ok: v.literal(true), ...worldWalkFields, serverNow: v.number() }), turnedAway),
  handler: async (ctx, args) => {
    const { member, state } = await requireMe(ctx);
    const place = placeOf(member);
    // At a home the seats are its placed furniture's.
    const items = await homeItemsOf(ctx, member);
    const seat = seatHere(place, args.seat, items);
    if (!seat) throw new ConvexError("That isn't somewhere you can sit.");
    const now = Date.now();
    const token = spend("move", state, now);
    if (!token.ok) return { ok: false as const, retryInMs: token.retryInMs, serverNow: now };
    await mahjongSit(ctx, member, state.seat, seat.id, now);
    const from = posAt(state, now);
    const cleanPath = sanitizePath(args.path, place, homeObstacles(items));
    const walk = { fromX: from.x, fromZ: from.z, toX: seat.x, toZ: seat.z, startedAt: now, ...(cleanPath ? { path: cleanPath } : {}) };
    await ctx.db.patch("worldState", state._id, {
      fromX: walk.fromX,
      fromZ: walk.fromZ,
      toX: walk.toX,
      toZ: walk.toZ,
      startedAt: walk.startedAt,
      path: cleanPath,
      heading: undefined,
      away: undefined,
      playing: undefined,
      reading: undefined,
      seat: seat.id,
      moveBucket: token.bucket,
    });
    await cafeSat(ctx, member, seat.id, now);
    if (place === WORLD_PLACE) await restAt(ctx, member.email, byFountain(place, seat), now, posAt(walk, now).arrivesAt, walkStaysByFountain(walk));
    await touchPresence(ctx, member._id, now);
    return { ok: true as const, ...walk, serverNow: now };
  },
});

const done = v.union(v.object({ ok: v.literal(true), serverNow: v.number() }), turnedAway);

export const travel = mutation({
  args: { to: v.string(), invite: v.optional(v.string()), door: v.optional(v.boolean()), teleport: v.optional(v.boolean()) },
  returns: v.union(
    v.object({
      ok: v.literal(true),
      roomId: v.id("worldRooms"),
      instance: v.number(),
      place: v.string(),
      ...worldWalkFields,
      serverNow: v.number(),
    }),
    turnedAway
  ),
  handler: async (ctx, args) => {
    const { to } = args;
    if (!isPlace(to) || shutTo(to)) throw new ConvexError("That isn't somewhere you can go.");
    const { email, member, state } = await requireMe(ctx);
    const now = Date.now();
    const from = placeOf(member);
    const homeExit = from === HOME ? await homeBackTo(ctx, email) : WORLD_PLACE;
    const byPad = canTravel(from, to, homeExit);
    const teleport = from !== to && (args.teleport === true || (!byPad && canTeleport(from, to)));
    const dungeon = isDungeonPlace(to) && from !== to ? to : null;
    if (dungeon ? from !== DUNGEON_DOOR[dungeon] || !(await mayEnterDungeon(ctx, email, dungeon, now)) : teleport ? !canTeleport(from, to) : !byPad) throw new ConvexError(`There's no way to ${PLACE_TITLES[to]} from here.`);
    const here = (await ctx.db.get("worldRooms", member.roomId))!;
    let owner: string | undefined;
    if (isPrivatePlace(to)) {
      const inviteId = args.invite === undefined ? null : ctx.db.normalizeId("worldInvites", args.invite);
      const invite = inviteId && (await ctx.db.get("worldInvites", inviteId));
      if (args.invite !== undefined && (!invite || invite.guest !== email)) throw new ConvexError("That invite isn't yours.");
      if (invite && args.door === true) throw new ConvexError("That isn't a way in.");
      const throughDoor = args.door === true && isPrivatePlace(from) && from !== to && here.owner !== undefined;
      owner = invite ? invite.owner : throughDoor ? here.owner! : email;
      const allowed = owner === email || (throughDoor ? !(await blockedEither(ctx, owner, email)) : await mayEnterHome(ctx, owner, email, now));
      if (!allowed) throw new ConvexError("That invite has run out. Ask them for another.");
    }
    if (from === to && here.owner === owner) {
      const { fromX, fromZ, toX, toZ, startedAt, path, heading } = state;
      return {
        ok: true as const,
        roomId: here._id,
        instance: here.instance,
        place: from,
        fromX,
        fromZ,
        toX,
        toZ,
        startedAt,
        ...(path ? { path } : {}),
        ...(heading === undefined ? {} : { heading }),
        serverNow: now,
      };
    }
    // A map above your level is shut to you, from anywhere (world map, portal, any trip); being in one already is fine.
    if (teleport && isPlainsMap(to)) {
      const profile = await profileOf(ctx, email);
      if (tooLowFor(profile ? settledProgress(profile).level : 1, to)) throw new ConvexError(tooLowNotice(to));
    }
    const token = spend("act", state, now);
    if (!token.ok) return { ok: false as const, retryInMs: token.retryInMs, serverNow: now };
    const dungeonCopy = dungeon ? await dungeonRoom(ctx, email, dungeon, now) : null;
    if (dungeon && !dungeonCopy) throw new ConvexError(`There's no way to ${PLACE_TITLES[to]} from here.`);
    const room = dungeonCopy ?? (to === CAFE_PLACE ? await tableRoomFor(ctx, email) : null) ?? (await partyRoomOn(ctx, email, to)) ?? (await roomFor(ctx, to, owner));
    if (!room) throw new ConvexError(`Their ${to === BACKYARD ? "backyard" : "home"} is full. Try again in a bit.`);
    await switchRoom(ctx, member, here, room, to);
    if (from === WORLD_PLACE) await restAt(ctx, email, false, now);
    if (isPrivatePlace(to) && !isPrivatePlace(from)) await rememberHomeFrom(ctx, email, member.name, from, now);
    if (to === BACKYARD && owner === email) await giveStarterSeeds(ctx, email, now);
    // Through a pad: on the pad back to where you came from, facing into the
    // room (or the nearest clear spot when someone's on it), the same for
    // everyone watching.
    const arrival = from === to ? null : arrivalSpot(from, to);
    const spot = await landIn(ctx, room, arrival ?? posAt(state, now), now, member._id);
    const heading = arrival?.heading;
    const walk = { fromX: spot.x, fromZ: spot.z, toX: spot.x, toZ: spot.z, startedAt: now, ...(heading === undefined ? {} : { heading }) };
    await ctx.db.patch("worldState", state._id, { ...FRESH_IN_ROOM, ...walk, actBucket: token.bucket });
    await touchPresence(ctx, member._id, now);
    return { ok: true as const, roomId: room._id, instance: room.instance, place: to, ...walk, serverNow: now };
  },
});

export const BLOCKED_BY_SCAN = 200;

/** Whether someone is hidden from `email` by a World block either way, checking pairs once the preloaded blocks run out. */
export const loadBlockFilter = async (ctx: Ctx, email: string) => {
  const hidden = new Set<string>();
  const mine = await ctx.db
    .query("worldBlocks")
    .withIndex("by_email_and_blockedEmail", (q) => q.eq("email", email))
    .take(MAX_BLOCKS + 1);
  for (const row of mine) hidden.add(row.blockedEmail);
  const askMine = mine.length > MAX_BLOCKS;
  const ofMe = await ctx.db
    .query("worldBlocks")
    .withIndex("by_blockedEmail", (q) => q.eq("blockedEmail", email))
    .take(BLOCKED_BY_SCAN + 1);
  for (const row of ofMe) hidden.add(row.email);
  const askOfMe = ofMe.length > BLOCKED_BY_SCAN;
  return async (other: string) =>
    other !== email &&
    (hidden.has(other) ||
      (askMine && (await blocks(ctx, email, other))) ||
      (askOfMe && (await blocks(ctx, other, email))));
};

export const elsewhere = query({
  args: {},
  returns: v.array(
    v.object({
      place: v.string(),
      count: v.number(),
      names: v.array(v.string()),
      people: v.array(
        v.object({ memberId: v.id("worldMembers"), name: v.string(), look: worldLookValidator, ping: v.optional(v.number()), playing: v.optional(gameIdValidator) })
      ),
    })
  ),
  handler: async (ctx) => {
    const email = await requireEmail(ctx);
    const me = await memberByEmail(ctx, email);
    const isBlocked = await loadBlockFilter(ctx, email);
    const found = new Map<Place, { place: Place; count: number; names: string[]; people: { memberId: Id<"worldMembers">; name: string; look: Doc<"worldMembers">["look"]; ping?: number; playing?: GameId }[] }>();
    for (const place of [...PLACES, HOME, BACKYARD] as const) {
      const listed = listedPlace(place);
      const spot = found.get(listed) ?? { place: listed, count: 0, names: [], people: [] };
      const rooms = await ctx.db
        .query("worldRooms")
        .withIndex("by_place_and_instance", (q) => q.eq("place", place))
        .take(ROOM_SCAN);
      for (const room of rooms) {
        if (room._id === me?.roomId) continue;
        const members = await ctx.db
          .query("worldMembers")
          .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
          .take(isPrivatePlace(place) ? HOME_CAP : ROOM_CAP);
        for (const member of members) {
          if (member.email === email || (isPrivatePlace(place) && member.email !== room.owner) || (await isBlocked(member.email))) continue;
          spot.count++;
          if (spot.names.length < ELSEWHERE_NAMES) {
            spot.names.push(member.name);
            spot.people.push({
              memberId: member._id,
              name: member.name,
              look: withHeight(member.look, member.email),
              ping: (await pingOf(ctx, member._id))?.bars,
              playing: await gameOf(ctx, member.email),
            });
          }
        }
      }
      if (spot.count > 0) found.set(listed, spot);
    }
    return [...found.values()];
  },
});

/** Rooms read when counting everyone online, across every place. */
const ONLINE_ROOM_SCAN = 500;

/**
 * How many people are in the world right now, in every place: the sum of
 * the rooms' member counts, which join, leave, travel and the presence sweep
 * keep in step. One indexed read of the live rooms (empty rooms are deleted),
 * and it reruns only when someone comes, goes or travels, never per step.
 * The sidebar, the Games list and the People button share it. Zero when
 * signed out.
 */
export const onlineCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    if (!(await optionalEmail(ctx))) return 0;
    const rooms = await ctx.db.query("worldRooms").withIndex("by_place_and_instance").take(ONLINE_ROOM_SCAN);
    return rooms.reduce((total, room) => total + room.memberCount, 0);
  },
});

export const places = query({
  args: {},
  returns: v.record(v.string(), v.number()),
  handler: async (ctx) => {
    await requireEmail(ctx);
    const counts: Record<string, number> = Object.fromEntries(PLACES.map((place) => [place, 0]));
    const rooms = await ctx.db.query("worldRooms").withIndex("by_place_and_instance").take(ONLINE_ROOM_SCAN);
    for (const room of rooms) {
      if (Object.hasOwn(counts, room.place)) counts[room.place] += room.memberCount;
    }
    return counts;
  },
});

/**
 * Off at the arcade, or back. Which game they're in isn't kept here: it's
 * read from gamePlayers (gameOf), which follows them from game to game.
 * `game` is still accepted from older apps and ignored; `playing` is only
 * ever cleared, so a value an older server wrote goes on the next trip.
 */
export const away = mutation({
  args: { at: v.union(v.literal("arcade"), v.null()), game: v.optional(v.string()) },
  returns: done,
  handler: async (ctx, { at }) => {
    const { member, state } = await requireMe(ctx);
    const now = Date.now();
    if ((state.away ?? null) === at && state.playing === undefined) return { ok: true as const, serverNow: now };
    if (at === null) await ctx.db.patch("worldState", state._id, { away: undefined, playing: undefined });
    else {
      const token = spend("act", state, now);
      if (!token.ok) return { ok: false as const, retryInMs: token.retryInMs, serverNow: now };
      await ctx.db.patch("worldState", state._id, { away: at, playing: undefined, actBucket: token.bucket });
    }
    await touchPresence(ctx, member._id, now);
    return { ok: true as const, serverNow: now };
  },
});

/** Stamps closer together than this write nothing (see shared/nap.ts). */
const ACTIVE_DEDUPE_MS = 5000;

/**
 * "Busy here": the time this person last did something only their own phone
 * sees, so other phones don't draw them napping. The phone sends it at most
 * every ACTIVE_STAMP_MS while they're busy, and never while they're still.
 * The time is clamped to the last NAP_AFTER_MS, and one close to the last
 * stamp writes nothing.
 */
export const active = mutation({
  args: { at: v.number() },
  returns: done,
  handler: async (ctx, { at }) => {
    const { member, state } = await requireMe(ctx);
    const now = Date.now();
    const stamp = Math.round(Math.min(now, Math.max(now - NAP_AFTER_MS, at)));
    if (state.activeAt !== undefined && stamp - state.activeAt < ACTIVE_DEDUPE_MS) return { ok: true as const, serverNow: now };
    await ctx.db.patch("worldState", state._id, { activeAt: stamp });
    await touchPresence(ctx, member._id, now);
    return { ok: true as const, serverNow: now };
  },
});

export const reading = mutation({
  args: { on: v.boolean() },
  returns: done,
  handler: async (ctx, { on }) => {
    const { member, state } = await requireMe(ctx);
    const now = Date.now();
    if (Boolean(state.reading) === on) return { ok: true as const, serverNow: now };
    await ctx.db.patch("worldState", state._id, { reading: on ? true : undefined });
    await touchPresence(ctx, member._id, now);
    return { ok: true as const, serverNow: now };
  },
});

/** An emote over your head, played on every phone. */
export const act = mutation({
  args: { emote: v.string() },
  returns: done,
  handler: async (ctx, { emote }) => {
    if (!isEmote(emote)) throw new ConvexError("That emote isn't one of the choices.");
    const { member, state } = await requireMe(ctx);
    const now = Date.now();
    const token = spend("act", state, now);
    if (!token.ok) return { ok: false as const, retryInMs: token.retryInMs, serverNow: now };
    await ctx.db.patch("worldState", state._id, { act: { emote, at: now }, actBucket: token.bucket });
    await touchPresence(ctx, member._id, now);
    return { ok: true as const, serverNow: now };
  },
});

const ballFields = { x: v.number(), z: v.number(), vx: v.number(), vz: v.number(), at: v.number() };

export const ball = query({
  args: { roomId: v.id("worldRooms") },
  returns: v.union(v.null(), v.object(ballFields)),
  handler: async (ctx, { roomId }) => {
    if (!(await meIn(ctx, roomId))) return null;
    const row = await ballOf(ctx, roomId);
    return row ? { x: row.x, z: row.z, vx: row.vx, vz: row.vz, at: row.at } : null;
  },
});

/**
 * Kicks the Beach's ball: one write. The kicker must be beside it, and the
 * ball takes a kick at most every KICK_GAP_MS, whoever kicks it.
 */
export const kickBall = mutation({
  args: { dirX: v.number(), dirZ: v.number() },
  returns: v.union(v.object({ ok: v.literal(true), ball: v.object(ballFields), serverNow: v.number() }), turnedAway),
  handler: async (ctx, { dirX, dirZ }) => {
    const { member, state } = await requireMe(ctx);
    if (placeOf(member) !== BALL_PLACE) throw new ConvexError("There's no ball here.");
    const now = Date.now();
    const row = await ballOf(ctx, member.roomId);
    if (row && now - row.at < KICK_GAP_MS) return { ok: false as const, retryInMs: KICK_GAP_MS - (now - row.at), serverNow: now };
    const before = row ?? restingBall();
    const there = ballAt(before, now);
    const me = posAt(state, now);
    if (distance(me, there) > KICK_REACH) throw new ConvexError("Walk up to the ball to kick it.");
    const next = rollFromKick(before, kickDirection(me, there, { x: dirX, z: dirZ }), now);
    if (row) await ctx.db.patch("worldBalls", row._id, next);
    else await ctx.db.insert("worldBalls", { roomId: member.roomId, ...next });
    return { ok: true as const, ball: next, serverNow: now };
  },
});

/** A chat line: the bubble over your head, and a line in the room's log. */
export const say = mutation({
  args: { text: v.string() },
  returns: done,
  handler: async (ctx, args) => {
    const text = cleanLine(args.text);
    if (!text) throw new ConvexError("Write something first.");
    if (sayTooLong(args.text)) throw new ConvexError(`Keep it to ${MAX_SAY_LENGTH} characters.`);
    const { member, state } = await requireMe(ctx);
    const now = Date.now();
    // The same line again straight after is a double tap, not a new line.
    if (state.say?.text === text && now - state.say.at < 5000) return { ok: true as const, serverNow: now };
    const token = spend("say", state, now);
    if (!token.ok) return { ok: false as const, retryInMs: token.retryInMs, serverNow: now };
    await ctx.db.patch("worldState", state._id, { say: { text, at: now }, typing: undefined, sayBucket: token.bucket });
    // What's said in a backyard reaches the whole World; at home it stays in.
    await addChatLine(ctx, speakerOf(member), placeOf(member) === BACKYARD ? { text, toWorld: true } : { text }, now);
    await touchPresence(ctx, member._id, now);
    return { ok: true as const, serverNow: now };
  },
});

export const typing = mutation({
  args: { on: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { on }) => {
    const { member, state } = await requireMe(ctx);
    const now = Date.now();
    const was = state.typing;
    if (on) {
      if (was && now - was.at < TYPING_REFRESH_MS) return null;
      await ctx.db.patch("worldState", state._id, { typing: { at: now, on: true } });
      await touchPresence(ctx, member._id, now);
    } else if (was?.on) {
      await ctx.db.patch("worldState", state._id, { typing: { at: was.at, on: false } });
    }
    return null;
  },
});

export const ping = mutation({
  args: { bars: v.optional(v.number()) },
  returns: v.object({ published: v.boolean(), serverNow: v.number() }),
  handler: async (ctx, { bars }) => {
    const email = await requireEmail(ctx);
    const now = Date.now();
    if (bars === undefined) return { published: false, serverNow: now };
    if (!isPingBars(bars)) throw new ConvexError("Ping bars go from 1 to 4.");
    const member = await memberByEmail(ctx, email);
    const row = member && (await pingOf(ctx, member._id));
    if (!member || row?.bars === bars) return { published: false, serverNow: now };
    if (row && now - row.at < PING_PUBLISH_MS) return { published: false, serverNow: now };
    if (row) await ctx.db.patch("worldPings", row._id, { bars, at: now });
    else await ctx.db.insert("worldPings", { memberId: member._id, bars, at: now });
    return { published: true, serverNow: now };
  },
});

const refused = v.object({ ok: v.literal(false), reason: v.string(), serverNow: v.number() });

/**
 * Someone else in the caller's room, close enough for a mutual action, and
 * neither has blocked the other. Returns why not, or both state rows.
 */
type Partner = { reason: string } | { reason?: undefined; other: Doc<"worldMembers">; otherState: Doc<"worldState"> };

const partner = async (
  ctx: MutationCtx,
  me: Awaited<ReturnType<typeof requireMe>>,
  otherId: Id<"worldMembers">,
  now: number
): Promise<Partner> => {
  const other = await ctx.db.get("worldMembers", otherId);
  const otherState = other && (await stateOf(ctx, other._id));
  if (!other || !otherState || other.roomId !== me.member.roomId) return { reason: "They've left the garden." };
  if (other._id === me.member._id) return { reason: "That's you." };
  if (await blockedEither(ctx, me.email, other.email)) return { reason: "They've left the garden." };
  if (otherState.away) return { reason: "They're playing at the arcade." };
  if (otherState.reading) return { reason: "They're doing their devotional." };
  if (distance(posAt(me.state, now), posAt(otherState, now)) > INTERACT_RADIUS) return { reason: "Get a bit closer first." };
  return { other, otherState };
};

/**
 * Asks someone nearby for a mutual action ("High five?"). One write, on the
 * caller's own row, which everyone in the room already receives. It lapses
 * after ASK_MS; declining writes nothing.
 */
export const ask = mutation({
  args: { to: v.id("worldMembers"), kind: v.string() },
  returns: v.union(v.object({ ok: v.literal(true), at: v.number(), serverNow: v.number() }), turnedAway, refused),
  handler: async (ctx, { to, kind }) => {
    if (!isAskKind(kind)) throw new ConvexError("That isn't something you can do together.");
    const me = await requireMe(ctx);
    const now = Date.now();
    const found = await partner(ctx, me, to, now);
    if (found.reason !== undefined) return { ok: false as const, reason: found.reason, serverNow: now };
    const token = spend("act", me.state, now);
    if (!token.ok) return { ok: false as const, retryInMs: token.retryInMs, serverNow: now };
    await ctx.db.patch("worldState", me.state._id, { ask: { kind, to, at: now }, actBucket: token.bucket });
    await touchPresence(ctx, me.member._id, now);
    return { ok: true as const, at: now, serverNow: now };
  },
});

/**
 * Accepts an ask made of the caller, while it's still open and they're
 * still close. One write, on the caller's own row; every phone plays the
 * action from the ask and this answer together.
 */
export const accept = mutation({
  // `askAt` is the ask the prompt showed, so a tap never accepts a newer one.
  args: { from: v.id("worldMembers"), askAt: v.number() },
  returns: v.union(v.object({ ok: v.literal(true), at: v.number(), serverNow: v.number() }), turnedAway, refused),
  handler: async (ctx, { from, askAt }) => {
    const me = await requireMe(ctx);
    const now = Date.now();
    const found = await partner(ctx, me, from, now);
    if (found.reason !== undefined) return { ok: false as const, reason: found.reason, serverNow: now };
    const asked = found.otherState.ask;
    if (!asked || asked.to !== me.member._id || asked.at !== askAt || now - asked.at >= ASK_MS) {
      return { ok: false as const, reason: "That's gone. Ask them again.", serverNow: now };
    }
    // One answer per ask, however many others came between: accepting it
    // again returns the first answer and spends nothing.
    const open = (me.state.answered ?? []).filter((a) => now - a.askAt < ASK_MS);
    const before = open.find((a) => a.to === from && a.askAt === asked.at);
    if (before) return { ok: true as const, at: before.at, serverNow: now };
    const token = spend("act", me.state, now);
    if (!token.ok) return { ok: false as const, retryInMs: token.retryInMs, serverNow: now };
    if (asked.kind === "rps") {
      if ((await liveDuelOf(ctx, me.member._id)) || (await liveDuelOf(ctx, from))) {
        return { ok: false as const, reason: "One of you is already playing.", serverNow: now };
      }
      const duelId = await ctx.db.insert("worldDuels", {
        roomId: me.member.roomId,
        a: from,
        b: me.member._id,
        round: 1,
        startsAt: now,
        endsAt: now + DUEL_FIRST_MS,
        aChanges: 0,
        bChanges: 0,
      });
      await ctx.scheduler.runAt(now + DUEL_FIRST_MS, internal.world.resolveDuel, { duelId, round: 1 });
    }
    const reply = { kind: asked.kind, to: from, askAt: asked.at, at: now };
    await ctx.db.patch("worldState", me.state._id, { reply, answered: [...open, reply], actBucket: token.bucket });
    await touchPresence(ctx, me.member._id, now);
    return { ok: true as const, at: now, serverNow: now };
  },
});

const liveDuelOf = async (ctx: Ctx, memberId: Id<"worldMembers">) => {
  for (const index of ["by_a", "by_b"] as const) {
    const rows = await ctx.db
      .query("worldDuels")
      .withIndex(index, (q) => q.eq(index === "by_a" ? "a" : "b", memberId))
      .take(5);
    const live = rows.find((row) => row.doneAt === undefined);
    if (live) return live;
  }
  return null;
};

const randomPick = () => DUEL_PICK_ORDER[Math.floor(Math.random() * DUEL_PICK_ORDER.length)];

export const duelPick = mutation({
  args: { duelId: v.id("worldDuels"), round: v.number(), pick: v.string() },
  returns: v.union(v.object({ ok: v.literal(true) }), v.object({ ok: v.literal(false), reason: v.string() })),
  handler: async (ctx, { duelId, round, pick }) => {
    if (!isDuelPick(pick)) throw new ConvexError("Pick scissors, paper or rock.");
    const { member } = await requireMe(ctx);
    const duel = await ctx.db.get("worldDuels", duelId);
    const now = Date.now();
    if (!duel || duel.doneAt !== undefined || (duel.a !== member._id && duel.b !== member._id)) {
      return { ok: false as const, reason: "That game's over." };
    }
    if (duel.round !== round || now < duel.startsAt || now >= duel.endsAt) {
      return { ok: false as const, reason: "Too late for this round." };
    }
    const isA = duel.a === member._id;
    const changes = isA ? duel.aChanges : duel.bChanges;
    if (changes >= DUEL_PICK_CHANGES) return { ok: false as const, reason: "Make up your mind!" };
    if ((isA ? duel.aPick : duel.bPick) !== pick) {
      await ctx.db.patch("worldDuels", duel._id, isA ? { aPick: pick, aChanges: changes + 1 } : { bPick: pick, bChanges: changes + 1 });
    }
    return { ok: true as const };
  },
});

export const resolveDuel = internalMutation({
  args: { duelId: v.id("worldDuels"), round: v.number() },
  returns: v.null(),
  handler: async (ctx, { duelId, round }) => {
    const duel = await ctx.db.get("worldDuels", duelId);
    if (!duel || duel.round !== round || duel.doneAt !== undefined) return null;
    const a = await ctx.db.get("worldMembers", duel.a);
    const b = await ctx.db.get("worldMembers", duel.b);
    if (!a || !b || a.roomId !== duel.roomId || b.roomId !== duel.roomId) {
      await ctx.db.delete("worldDuels", duel._id);
      return null;
    }
    const aPick = isDuelPick(duel.aPick) ? duel.aPick : randomPick();
    const bPick = isDuelPick(duel.bPick) ? duel.bPick : randomPick();
    const winner = duelWinner(aPick, bPick);
    const at = Math.max(duel.endsAt, Date.now());
    const shown = { a: aPick, b: bPick, at, winner };
    if (winner === "draw" && round < DUEL_MAX_ROUNDS) {
      const startsAt = at + DUEL_REVEAL_MS;
      const endsAt = startsAt + DUEL_AGAIN_MS;
      await ctx.db.patch("worldDuels", duel._id, {
        shown,
        round: round + 1,
        startsAt,
        endsAt,
        aPick: undefined,
        bPick: undefined,
        aChanges: 0,
        bChanges: 0,
      });
      await ctx.scheduler.runAt(endsAt, internal.world.resolveDuel, { duelId, round: round + 1 });
      return null;
    }
    await ctx.db.patch("worldDuels", duel._id, { shown, doneAt: at });
    await ctx.scheduler.runAt(at + DUEL_REVEAL_MS + EMOTE_MS, internal.world.clearDuel, { duelId });
    return null;
  },
});

export const clearDuel = internalMutation({
  args: { duelId: v.id("worldDuels") },
  returns: v.null(),
  handler: async (ctx, { duelId }) => {
    const duel = await ctx.db.get("worldDuels", duelId);
    if (duel?.doneAt !== undefined) await ctx.db.delete("worldDuels", duelId);
    return null;
  },
});

const DUEL_SCAN = 40;
const DUEL_STALE_MS = 60_000;

export const duels = query({
  args: { roomId: v.id("worldRooms") },
  returns: v.union(
    v.null(),
    v.array(
      v.object({
        id: v.id("worldDuels"),
        a: v.id("worldMembers"),
        b: v.id("worldMembers"),
        round: v.number(),
        startsAt: v.number(),
        endsAt: v.number(),
        myPick: v.optional(v.string()),
        shown: v.optional(
          v.object({
            a: v.string(),
            b: v.string(),
            at: v.number(),
            winner: v.union(v.literal("a"), v.literal("b"), v.literal("draw")),
          })
        ),
        done: v.boolean(),
      })
    )
  ),
  handler: async (ctx, { roomId }) => {
    const me = await meIn(ctx, roomId);
    if (!me) return null;
    const rows = await ctx.db
      .query("worldDuels")
      .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
      .take(DUEL_SCAN);
    const isBlocked = rows.length > 0 ? await loadBlockFilter(ctx, me.email) : null;
    const hidden = new Map<Id<"worldMembers">, boolean>();
    const hides = async (memberId: Id<"worldMembers">) => {
      if (memberId === me._id) return false;
      const known = hidden.get(memberId);
      if (known !== undefined) return known;
      const member = await ctx.db.get("worldMembers", memberId);
      const hide = !member || (isBlocked !== null && (await isBlocked(member.email)));
      hidden.set(memberId, hide);
      return hide;
    };
    const visible = [];
    for (const row of rows) if (!(await hides(row.a)) && !(await hides(row.b))) visible.push(row);
    return visible.map((row) => ({
      id: row._id,
      a: row.a,
      b: row.b,
      round: row.round,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      myPick: row.a === me._id ? row.aPick : row.b === me._id ? row.bPick : undefined,
      shown: row.shown,
      done: row.doneAt !== undefined,
    }));
  },
});

/**
 * "Still here", sent only after HEARTBEAT_IDLE_MS without another action.
 * `present: false` tells the app it was swept and should join again.
 */
export const heartbeat = mutation({
  args: {},
  returns: v.object({ present: v.boolean(), serverNow: v.number() }),
  handler: async (ctx) => {
    const email = await requireEmail(ctx);
    const now = Date.now();
    const member = await memberByEmail(ctx, email);
    if (!member) return { present: false, serverNow: now };
    await touchPresence(ctx, member._id, now);
    return { present: true, serverNow: now };
  },
});

/** The caller's member row, when they're in this room. */
const meIn = async (ctx: Ctx, roomId: Id<"worldRooms">) => {
  const email = await requireEmail(ctx);
  const member = await memberByEmail(ctx, email);
  return member?.roomId === roomId ? member : null;
};

/**
 * Who's in the room, without anyone blocked either way. Changes only when
 * someone joins or leaves. Null when the caller isn't in the room.
 */
export const roster = query({
  args: { roomId: v.id("worldRooms") },
  returns: v.union(
    v.null(),
    v.object({
      instance: v.number(),
      place: v.string(),
      members: v.array(
        v.object({
          memberId: v.id("worldMembers"),
          name: v.string(),
          look: worldLookValidator,
          isMe: v.boolean(),
          job: v.optional(v.union(v.literal("mage"), v.literal("archer"), v.literal("rogue"), v.literal("warrior"))),
        })
      ),
    })
  ),
  handler: async (ctx, { roomId }) => {
    const me = await meIn(ctx, roomId);
    const room = me && (await ctx.db.get("worldRooms", roomId));
    if (!me || !room) return null;
    const rows = await ctx.db
      .query("worldMembers")
      .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
      .take(ROOM_CAP);
    const isBlocked = await loadBlockFilter(ctx, me.email);
    const members = [];
    for (const row of rows) {
      if (await isBlocked(row.email)) continue;
      members.push({ memberId: row._id, name: row.name, look: withHeight(row.look, row.email), isMe: row._id === me._id, ...(row.job ? { job: row.job } : {}) });
    }
    return { instance: room.instance, place: room.place, members };
  },
});

export const pings = query({
  args: { roomId: v.id("worldRooms") },
  returns: v.union(v.null(), v.array(v.object({ memberId: v.id("worldMembers"), bars: v.number() }))),
  handler: async (ctx, { roomId }) => {
    const me = await meIn(ctx, roomId);
    if (!me) return null;
    const rows = await ctx.db
      .query("worldMembers")
      .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
      .take(ROOM_CAP);
    const isBlocked = await loadBlockFilter(ctx, me.email);
    const found = [];
    for (const row of rows) {
      if (await isBlocked(row.email)) continue;
      const ping = await pingOf(ctx, row._id);
      if (ping) found.push({ memberId: row._id, bars: ping.bars });
    }
    return found;
  },
});

const withoutOldSay = <Row extends { say?: { at: number } }>(row: Row | null) =>
  row?.say && Date.now() - row.say.at >= SAY_KEEP_MS ? { ...row, say: undefined } : row;

/**
 * One member's walk, emote and line. Each phone subscribes once per person,
 * so a tap pushes one small row, not the whole room.
 */
export const state = query({
  args: { memberId: v.id("worldMembers") },
  returns: v.union(
    v.null(),
    v.object({
      ...worldWalkFields,
      act: v.optional(v.object({ emote: v.string(), at: v.number() })),
      say: v.optional(v.object({ text: v.string(), at: v.number() })),
      ask: v.optional(worldAskValidator),
      reply: v.optional(worldReplyValidator),
      // The asks this person accepted that are still open (which ask and
      // when, nothing more), so an asker sees their ask was answered even
      // after the other person accepted someone else's too.
      answered: v.optional(v.array(worldReplyValidator)),
      away: v.optional(v.literal("arcade")),
      // The game they're in, from gamePlayers (gameOf), not this row.
      playing: v.optional(gameIdValidator),
      reading: v.optional(v.boolean()),
      seat: v.optional(v.string()),
      typing: v.optional(v.number()),
      activeAt: v.optional(v.number()),
    })
  ),
  handler: async (ctx, { memberId }) => {
    const member = await ctx.db.get("worldMembers", memberId);
    const me = member && (await meIn(ctx, member.roomId));
    if (!member || !me || (member._id !== me._id && (await blockedEither(ctx, me.email, member.email)))) return null;
    const row = withoutOldSay(await stateOf(ctx, memberId));
    if (!row) return null;
    const { fromX, fromZ, toX, toZ, startedAt, path, heading, act, say, ask, reply, answered, away: awayAt, reading: readingFlag, seat, activeAt } = row;
    const typingAt = row.typing?.on ? row.typing.at : undefined;
    const playing = await gameOf(ctx, member.email);
    return { fromX, fromZ, toX, toZ, startedAt, path, heading, act, say, ask, reply, answered, away: awayAt, playing, reading: readingFlag, seat, typing: typingAt, activeAt };
  },
});

/** Rows a chatLog run reads at most, skipping lines it can't show. */
const CHAT_SCAN = 2000;
/** Rows a chatPage run reads at most; past it, the page ends early and says where to go on. */
const CHAT_PAGE_SCAN = 500;

const chatLineValidator = v.object({
  id: v.id("worldChat"),
  memberId: v.id("worldMembers"),
  name: v.string(),
  text: v.string(),
  at: v.number(),
  isMe: v.boolean(),
  place: v.optional(v.string()),
  here: v.boolean(),
  kind: v.optional(v.union(v.literal("join"), v.literal("leave"))),
});

/**
 * Where an older page starts: just before this line (by time, then by when
 * it was written), or with no `id`, at and before `at`.
 */
const chatCursorValidator = v.object({
  at: v.number(),
  id: v.optional(v.id("worldChat")),
  // The line's _creationTime, so the page after it starts in the right place
  // even once the line is gone (an old join or leave line, deleted). Older
  // apps send cursors without it.
  seq: v.optional(v.number()),
});
/** A page that stops on a line you can't see says only which minute it stopped in. */
const HIDDEN_CURSOR_MS = 60_000;

/**
 * The line a member in `roomId` may see for a row, or null: a private
 * place's lines stay in their room (unless said to the World from a
 * backyard), and with whoever heard them there, wherever they go next; no
 * one blocked either way is shown. The live log and older pages both go
 * through this, so paging back shows nothing the log hides.
 */
const chatReader = async (ctx: Ctx, roomId: Id<"worldRooms">, me: Doc<"worldMembers">) => {
  const isBlocked = await loadBlockFilter(ctx, me.email);
  const hidden = new Map<string, boolean>();
  const where = placeOf(me);
  // A home is a new room each time someone comes back to it: its lines are here by its owner.
  const owner = isPrivatePlace(where) ? (await ctx.db.get("worldRooms", roomId))?.owner : undefined;
  const heardIt = (row: Doc<"worldChat">) => row.kind === undefined && (row.email === me.email || row.heard?.includes(me.email) === true);
  const sameRoom = (row: Doc<"worldChat">) => row.roomId === roomId || (owner !== undefined && row.place === where && row.owner === owner);
  return async (row: Doc<"worldChat">) => {
    if (isPrivatePlace(row.place) && row.toWorld !== true && !sameRoom(row) && !heardIt(row)) return null;
    if (!hidden.has(row.email)) hidden.set(row.email, await isBlocked(row.email));
    if (hidden.get(row.email)) return null;
    return {
      id: row._id,
      memberId: row.memberId,
      name: row.name,
      text: row.text,
      at: row.at,
      isMe: row.email === me.email,
      place: row.place,
      here: row.place === undefined || isPrivatePlace(row.place) ? sameRoom(row) : row.place === where,
      kind: row.kind,
    };
  };
};

/**
 * Whether a row that passed chatReader shows to `me`: lines people said
 * always do; a join or leave line only from COMINGS_SHOWN_MS before they
 * came into the World. The cutoff is fixed by their arrival, so a line
 * that came in while they're here never goes from under them, and pages
 * fetched later agree with the live log. A released app needs nothing new:
 * it just gets fewer of these lines.
 */
const comingShown = (me: Doc<"worldMembers">) => {
  const from = me.joinedAt - COMINGS_SHOWN_MS;
  return (row: Doc<"worldChat">) => row.kind === undefined || row.at >= from;
};

/**
 * The room's latest lines, newest first: the live end of the log. `after`
 * keeps it to the lines since then, so a new line re-reads only those.
 */
export const chatLog = query({
  args: { roomId: v.id("worldRooms"), limit: v.optional(v.number()), after: v.optional(v.number()), before: v.optional(v.number()) },
  returns: v.union(v.null(), v.array(chatLineValidator)),
  handler: async (ctx, { roomId, limit, after, before }) => {
    const me = await meIn(ctx, roomId);
    if (!me) return null;
    const cap = limit === undefined || !Number.isFinite(limit) ? CHAT_LOG_SIZE : Math.min(CHAT_LOG_SIZE, Math.max(1, Math.floor(limit)));
    const see = await chatReader(ctx, roomId, me);
    const shown = comingShown(me);
    const oldest = Date.now() - CHAT_KEEP_MS;
    const rows = ctx.db
      .query("worldChat")
      .withIndex("by_at", (q) => {
        const from = after !== undefined && after > oldest ? q.gte("at", after) : q.gt("at", oldest);
        return before === undefined ? from : from.lt("at", before);
      })
      .order("desc");
    const lines = [];
    let scanned = 0;
    for await (const row of rows) {
      if (lines.length === cap || scanned++ === CHAT_SCAN) break;
      const line = await see(row);
      if (line && shown(row)) lines.push(line);
    }
    return lines;
  },
});

/**
 * Up to CHAT_PAGE lines from before `before`, newest first, back to
 * CHAT_KEEP_MS ago. The app fetches it once per page as the log is scrolled
 * up, never as a subscription, so new lines don't re-run it. `next` is where
 * the page after this one starts, or null at the start of the week's chat.
 * It never gives away a line the caller can't see: a page that stops on one
 * (CHAT_PAGE_SCAN rows of someone's home, say) starts the next at the end of
 * that minute, with no id, and the next page reads that minute again (the
 * app shows each line once).
 */
export const chatPage = query({
  args: { roomId: v.id("worldRooms"), before: chatCursorValidator },
  returns: v.union(v.null(), v.object({ lines: v.array(chatLineValidator), next: v.union(v.null(), chatCursorValidator) })),
  handler: async (ctx, { roomId, before }) => {
    const me = await meIn(ctx, roomId);
    if (!me) return null;
    const oldest = Date.now() - CHAT_KEEP_MS;
    if (before.at <= oldest) return { lines: [], next: null };
    const see = await chatReader(ctx, roomId, me);
    const shown = comingShown(me);
    // Lines written in the same millisecond as the cursor's come first, the
    // ones written before it; then everything older.
    const from = before.id === undefined ? null : await ctx.db.get("worldChat", before.id);
    const seq = from ? (from.at === before.at ? from._creationTime : undefined) : before.id === undefined ? undefined : before.seq;
    const same = ctx.db
      .query("worldChat")
      .withIndex("by_at", (q) => (seq !== undefined ? q.eq("at", before.at).lt("_creationTime", seq) : q.eq("at", before.at)))
      .order("desc");
    const older = ctx.db
      .query("worldChat")
      .withIndex("by_at", (q) => q.gt("at", oldest).lt("at", before.at))
      .order("desc");
    const lines = [];
    let scanned = 0;
    let last: { row: Doc<"worldChat">; seen: boolean } | null = null;
    const ats: number[] = [];
    type Cursor = { at: number; id?: Id<"worldChat">; seq?: number };
    const exactly = (row: Doc<"worldChat">): Cursor => ({ at: row.at, id: row._id, seq: row._creationTime });
    const nextFrom = (stop: NonNullable<typeof last>): Cursor => {
      if (stop.seen) return exactly(stop.row);
      const minute = Math.ceil(stop.row.at / HIDDEN_CURSOR_MS) * HIDDEN_CURSOR_MS;
      // The next page reads again what this one read in that minute. Only if
      // that was all of it would it never move on; then the exact line it is.
      const again = ats.filter((at) => at <= minute).length;
      return minute < before.at && again < ats.length ? { at: minute } : exactly(stop.row);
    };
    for (const rows of [same, older]) {
      for await (const row of rows) {
        if (lines.length === CHAT_PAGE || scanned === CHAT_PAGE_SCAN) return { lines, next: last && nextFrom(last) };
        scanned++;
        ats.push(row.at);
        const line = await see(row);
        last = { row, seen: line !== null };
        // An old join or leave line is skipped but isn't secret, so the
        // page can still stop on it exactly.
        if (line && line.id !== before.id && shown(row)) lines.push(line);
      }
    }
    return { lines, next: null };
  },
});

export const saveLook = mutation({
  args: { look: worldLookValidator },
  returns: v.object({ ok: v.boolean() }),
  handler: async (ctx, { look }) => {
    const email = await requireEmail(ctx);
    if (!isValidLook(look)) throw new ConvexError("That look has a choice that doesn't exist.");
    const now = Date.now();
    const row = await savedLook(ctx, email);
    if (!row) await ctx.db.insert("worldLooks", { email, look, updatedAt: now });
    else if (now - row.updatedAt < LOOK_SAVE_GAP_MS) return { ok: false };
    else await ctx.db.patch("worldLooks", row._id, { look, updatedAt: now });
    const member = await memberByEmail(ctx, email);
    if (member) await ctx.db.patch("worldMembers", member._id, { look });
    return { ok: true };
  },
});

/** Never see someone in the world again, and they never see you. */
export const block = mutation({
  args: { memberId: v.id("worldMembers") },
  returns: v.null(),
  handler: async (ctx, { memberId }) => {
    const email = await requireEmail(ctx);
    const other = await ctx.db.get("worldMembers", memberId);
    if (!other) throw new ConvexError("They've already left the garden.");
    if (other.email === email) throw new ConvexError("You can't block yourself.");
    if (!(await blocks(ctx, email, other.email))) {
      const mine = await ctx.db
        .query("worldBlocks")
        .withIndex("by_email_and_blockedEmail", (q) => q.eq("email", email))
        .take(MAX_BLOCKS);
      if (mine.length >= MAX_BLOCKS) throw new ConvexError(`You've blocked ${MAX_BLOCKS} people. Unblock someone under People here first.`);
      await ctx.db.insert("worldBlocks", { email, blockedEmail: other.email, blockedName: other.name });
    }
    // Drop pending requests to visit either home, so a blocked guest's row
    // can't take one of the owner's few request slots until it expires.
    for (const [owner, guest] of [[email, other.email], [other.email, email]]) {
      const knock = await ctx.db
        .query("worldKnocks")
        .withIndex("by_owner_and_guest", (q) => q.eq("owner", owner).eq("guest", guest))
        .first();
      if (knock) await ctx.db.delete("worldKnocks", knock._id);
    }
    return null;
  },
});

export const unblock = mutation({
  args: { blockId: v.id("worldBlocks") },
  returns: v.null(),
  handler: async (ctx, { blockId }) => {
    const email = await requireEmail(ctx);
    const row = await ctx.db.get("worldBlocks", blockId);
    if (row?.email === email) await ctx.db.delete("worldBlocks", blockId);
    return null;
  },
});

/** The people the caller has blocked. */
export const myBlocks = query({
  args: {},
  returns: v.array(v.object({ id: v.id("worldBlocks"), name: v.string() })),
  handler: async (ctx) => {
    const email = await requireEmail(ctx);
    const rows = await ctx.db
      .query("worldBlocks")
      .withIndex("by_email_and_blockedEmail", (q) => q.eq("email", email))
      .take(MAX_BLOCKS);
    return rows.map((row) => ({ id: row._id, name: row.blockedName }));
  },
});

const OFFLINE_SCAN_MAX = 200;
/** The most staff profiles one page of the offline list reads. */
const OFFLINE_PAGE_MAX = 50;

export const offline = query({
  args: {},
  returns: v.object({
    people: v.array(v.object({ id: v.id("worldVisitors"), name: v.string(), lastSeenAt: v.number() })),
    pokeAgainAt: v.number(),
  }),
  handler: async (ctx) => {
    const email = await requireEmail(ctx);
    const isBlocked = await loadBlockFilter(ctx, email);
    const people = [];
    let scanned = 0;
    for await (const row of ctx.db.query("worldVisitors").withIndex("by_lastSeenAt").order("desc")) {
      if (people.length === OFFLINE_LIST_SIZE || scanned === OFFLINE_SCAN_MAX) break;
      scanned++;
      if (row.email === email) continue;
      if (await memberByEmail(ctx, row.email)) continue;
      if (await isBlocked(row.email)) continue;
      people.push({ id: row._id, name: row.name, lastSeenAt: row.lastSeenAt });
    }
    const mine = await visitorOf(ctx, email);
    return { people, pokeAgainAt: mine?.lastPokeAt === undefined ? 0 : mine.lastPokeAt + POKE_EVERY_MS };
  },
});

const pokedOf = (ctx: Ctx, email: string) =>
  ctx.db
    .query("worldPoked")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

/**
 * Sends one poke from someone in the garden to someone who isn't, within
 * the limits: one poke an hour each, and nobody poked twice in
 * POKED_GAP_MS. The two pokes (by visitor or by staff profile) share it.
 */
const placeWords = (place: Place) => (place === HOME ? "my home" : place === BACKYARD ? "my backyard" : PLACE_TITLES[place].replace(/^The /, "the "));

const upsertInvite = async (ctx: MutationCtx, me: { email: string; member: Doc<"worldMembers"> }, guest: string, now: number) => {
  const found = await ctx.db
    .query("worldInvites")
    .withIndex("by_owner_and_guest", (q) => q.eq("owner", me.email).eq("guest", guest))
    .first();
  const fields = { ownerName: me.member.name, at: now, expiresAt: now + INVITE_MS };
  if (found) {
    await ctx.db.patch("worldInvites", found._id, fields);
    return found._id;
  }
  return await ctx.db.insert("worldInvites", { owner: me.email, guest, ...fields });
};

const sendPoke = async (
  ctx: MutationCtx,
  target: { email: string; name: string },
  message: string | undefined,
  kind: "poke" | "invite" = "poke"
) => {
  const me = await requireMe(ctx);
  const now = Date.now();
  if (target.email === me.email || (await blockedEither(ctx, me.email, target.email))) {
    throw new ConvexError("They can't be poked right now.");
  }
  if (await memberByEmail(ctx, target.email)) throw new ConvexError(`${shortName(target.name)} is already in the garden.`);
  const visitor = await visitorOf(ctx, target.email);
  const poked = await pokedOf(ctx, target.email);
  const lastPokedAt = Math.max(visitor?.lastPokedAt ?? -Infinity, poked?.lastPokedAt ?? -Infinity);
  if (now - lastPokedAt < POKED_GAP_MS) {
    throw new ConvexError(`${shortName(target.name)} was poked a moment ago. Give them a few minutes.`);
  }
  const mine = await visitorOf(ctx, me.email);
  const waited = now - (mine?.lastPokeAt ?? 0);
  if (waited < POKE_EVERY_MS) return { ok: false as const, retryInMs: POKE_EVERY_MS - waited };
  await markSeen(ctx, me.email, me.member.name, now);
  await ctx.db.patch("worldVisitors", (await visitorOf(ctx, me.email))!._id, { lastPokeAt: now });
  if (visitor) await ctx.db.patch("worldVisitors", visitor._id, { lastPokedAt: now });
  else if (poked) await ctx.db.patch("worldPoked", poked._id, { lastPokedAt: now });
  else await ctx.db.insert("worldPoked", { email: target.email, lastPokedAt: now });
  const place = placeOf(me.member);
  const owner = (await ownerOf(ctx, me.member)) ?? undefined;
  let url: string;
  let title: string;
  let fallback: string;
  if (kind === "invite") {
    url = `/world?invite=${await upsertInvite(ctx, me, target.email, now)}`;
    title = `${shortName(me.member.name)} invited you home`;
    fallback = "Come over to my home.";
  } else {
    const spot = posAt(me.state, now);
    if (owner === me.email) await upsertInvite(ctx, me, target.email, now);
    const pokeId = await ctx.db.insert("worldPokes", { from: me.email, to: target.email, place, owner, x: spot.x, z: spot.z, at: now });
    url = `/world?poke=${pokeId}`;
    title = `${shortName(me.member.name)} poked you`;
    fallback = `Come and join me in ${placeWords(place)}.`;
  }
  const body = (message === undefined ? null : cleanPoke(message)) ?? fallback;
  await ctx.db.insert("notifications", { userEmail: target.email, title, body, url, read: false });
  await ctx.scheduler.runAfter(0, internal.push.send, { to: target.email, title, body, url });
  return { ok: true as const };
};

const pokeReply = v.union(v.object({ ok: v.literal(true) }), v.object({ ok: v.literal(false), retryInMs: v.number() }));

export const inviteStaff = mutation({
  args: { profileId: v.id("staffProfiles"), message: v.optional(v.string()) },
  returns: pokeReply,
  handler: async (ctx, args) => {
    const profile = await ctx.db.get("staffProfiles", args.profileId);
    if (!profile) throw new ConvexError("They can't be invited right now.");
    return await sendPoke(ctx, { email: profile.email, name: profileName(profile) }, args.message, "invite");
  },
});

export const invite = mutation({
  args: { memberId: v.id("worldMembers") },
  returns: v.union(v.object({ ok: v.literal(true), serverNow: v.number() }), turnedAway, refused),
  handler: async (ctx, { memberId }) => {
    const me = await requireMe(ctx);
    const now = Date.now();
    const other = await ctx.db.get("worldMembers", memberId);
    if (!other || (await blockedEither(ctx, me.email, other.email))) return { ok: false as const, reason: "They've left the World.", serverNow: now };
    if (other.email === me.email) return { ok: false as const, reason: "That's you.", serverNow: now };
    const token = spend("act", me.state, now);
    if (!token.ok) return { ok: false as const, retryInMs: token.retryInMs, serverNow: now };
    await ctx.db.patch("worldState", me.state._id, { actBucket: token.bucket });
    await upsertInvite(ctx, me, other.email, now);
    return { ok: true as const, serverNow: now };
  },
});

export const invites = query({
  args: {},
  returns: v.array(
    v.object({ id: v.id("worldInvites"), ownerName: v.string(), look: worldLookValidator, at: v.number(), expiresAt: v.number() })
  ),
  handler: async (ctx) => {
    const email = await requireEmail(ctx);
    const rows = await ctx.db
      .query("worldInvites")
      .withIndex("by_guest_and_at", (q) => q.eq("guest", email))
      .order("desc")
      .take(INVITES_SHOWN);
    const isBlocked = rows.length > 0 ? await loadBlockFilter(ctx, email) : null;
    const out = [];
    for (const row of rows) {
      if (isBlocked !== null && (await isBlocked(row.owner))) continue;
      const look = (await savedLook(ctx, row.owner))?.look ?? lookFor(row.owner);
      out.push({ id: row._id, ownerName: row.ownerName, look, at: row.at, expiresAt: row.expiresAt });
    }
    return out;
  },
});

const INVITES_SHOWN = 5;
const KNOCKS_SCAN = 50;
/** The most asks to visit one person can have in play (open, or in their wait), and all that visits reads. */
const VISIT_ASKS_SHOWN = 10;

/**
 * Asks someone in the World to invite you to their home, wherever they are.
 * One open request per pair, none again within KNOCK_AGAIN_MS of the last
 * (answered or not), and none between people who have blocked each other.
 * Holding a live invite from them already sends nothing: the reply carries
 * the invite so the phone takes you there.
 */
export const knock = mutation({
  args: { memberId: v.id("worldMembers") },
  returns: v.union(v.object({ ok: v.literal(true), serverNow: v.number(), invite: v.optional(v.id("worldInvites")) }), turnedAway, refused),
  handler: async (ctx, { memberId }) => {
    const me = await requireMe(ctx);
    const now = Date.now();
    const other = await ctx.db.get("worldMembers", memberId);
    if (!other || (await blockedEither(ctx, me.email, other.email))) return { ok: false as const, reason: "They've left the World.", serverNow: now };
    if (other.email === me.email) return { ok: false as const, reason: "That's you.", serverNow: now };
    if ((await ownerOf(ctx, me.member)) === other.email) return { ok: false as const, reason: "You're already at their home.", serverNow: now };
    const invite = await liveInvite(ctx, other.email, me.email, now);
    if (invite) return { ok: true as const, serverNow: now, invite: invite._id };
    const found = await ctx.db
      .query("worldKnocks")
      .withIndex("by_owner_and_guest", (q) => q.eq("owner", other.email).eq("guest", me.email))
      .first();
    const name = shortName(other.name);
    if (found && found.expiresAt > now) return { ok: false as const, reason: `You've asked ${name} already. Give them a moment to answer.`, serverNow: now };
    if (found && now < found.at + KNOCK_AGAIN_MS) {
      const minutes = Math.ceil((found.at + KNOCK_AGAIN_MS - now) / 60_000);
      return { ok: false as const, reason: `You asked ${name} a little while ago. Try again in ${minutes} min.`, serverNow: now };
    }
    // Your own asks past their wait go now (the sweep would later), so the
    // asks still in play are all there are, and never more than visits reads.
    const mine = await ctx.db
      .query("worldKnocks")
      .withIndex("by_guest", (q) => q.eq("guest", me.email))
      .take(VISIT_ASKS_SHOWN * 2);
    let inPlay = 0;
    for (const row of mine) {
      if (row._id === found?._id) continue;
      if (row.at + KNOCK_AGAIN_MS <= now) await ctx.db.delete("worldKnocks", row._id);
      else inPlay++;
    }
    if (inPlay >= VISIT_ASKS_SHOWN) {
      return { ok: false as const, reason: "You've asked a lot of people just now. Give them a few minutes to answer.", serverNow: now };
    }
    const token = spend("act", me.state, now);
    if (!token.ok) return { ok: false as const, retryInMs: token.retryInMs, serverNow: now };
    await ctx.db.patch("worldState", me.state._id, { actBucket: token.bucket });
    await touchPresence(ctx, me.member._id, now);
    const fields = { guestName: me.member.name, at: now, expiresAt: now + KNOCK_MS };
    // A row for them here is past its wait (newer ones were refused above): reuse it.
    if (found) await ctx.db.patch("worldKnocks", found._id, { ...fields, declined: undefined });
    else await ctx.db.insert("worldKnocks", { owner: other.email, guest: me.email, ...fields });
    return { ok: true as const, serverNow: now };
  },
});


/**
 * The caller's side of visiting homes, for the door button: who in the World
 * has a live invite out to them, and their requests to visit (open, or
 * within the wait before asking again). Reads at most INVITES_SHOWN invites
 * and VISIT_ASKS_SHOWN requests, by the guest's index.
 */
export const visits = query({
  args: {},
  returns: v.object({
    invited: v.array(v.object({ memberId: v.id("worldMembers"), inviteId: v.id("worldInvites") })),
    asked: v.array(v.object({ memberId: v.id("worldMembers"), name: v.string(), at: v.number(), expiresAt: v.number(), declined: v.boolean() })),
  }),
  handler: async (ctx) => {
    const email = await optionalEmail(ctx);
    if (!email) return { invited: [], asked: [] };
    const now = Date.now();
    const invites = await ctx.db
      .query("worldInvites")
      .withIndex("by_guest_and_at", (q) => q.eq("guest", email))
      .order("desc")
      .take(INVITES_SHOWN);
    const knocks = await ctx.db
      .query("worldKnocks")
      .withIndex("by_guest", (q) => q.eq("guest", email))
      .take(VISIT_ASKS_SHOWN * 2);
    const isBlocked = invites.length + knocks.length > 0 ? await loadBlockFilter(ctx, email) : null;
    const invited = [];
    for (const row of invites) {
      if (row.expiresAt <= now || (isBlocked !== null && (await isBlocked(row.owner)))) continue;
      const owner = await memberByEmail(ctx, row.owner);
      if (owner) invited.push({ memberId: owner._id, inviteId: row._id });
    }
    const asked = [];
    for (const row of knocks) {
      if (row.at + KNOCK_AGAIN_MS <= now || (isBlocked !== null && (await isBlocked(row.owner)))) continue;
      const owner = await memberByEmail(ctx, row.owner);
      if (owner) asked.push({ memberId: owner._id, name: owner.name, at: row.at, expiresAt: row.expiresAt, declined: row.declined === true });
    }
    return { invited, asked };
  },
});

export const knocks = query({
  args: {},
  returns: v.array(
    v.object({ id: v.id("worldKnocks"), guestName: v.string(), look: worldLookValidator, at: v.number(), expiresAt: v.number() })
  ),
  handler: async (ctx) => {
    const email = await requireEmail(ctx);
    const now = Date.now();
    const rows = await ctx.db
      .query("worldKnocks")
      .withIndex("by_owner_and_at", (q) => q.eq("owner", email))
      .order("desc")
      .take(KNOCKS_SCAN);
    const isBlocked = rows.length > 0 ? await loadBlockFilter(ctx, email) : null;
    const out = [];
    for (const row of rows) {
      if (out.length >= INVITES_SHOWN) break;
      if (row.expiresAt <= now) continue;
      if (isBlocked !== null && (await isBlocked(row.guest))) continue;
      const look = withHeight((await savedLook(ctx, row.guest))?.look ?? lookFor(row.guest), row.guest);
      out.push({ id: row._id, guestName: row.guestName, look, at: row.at, expiresAt: row.expiresAt });
    }
    return out;
  },
});

export const answerKnock = mutation({
  args: { knockId: v.id("worldKnocks"), allow: v.boolean() },
  returns: v.union(v.object({ ok: v.literal(true), serverNow: v.number() }), turnedAway, refused),
  handler: async (ctx, { knockId, allow }) => {
    const me = await requireMe(ctx);
    const now = Date.now();
    const row = await ctx.db.get("worldKnocks", knockId);
    if (!row || row.owner !== me.email) return { ok: false as const, reason: "That request has gone.", serverNow: now };
    // Not now: the row stays, already over, so they can't ask again at once (the sweep clears it).
    if (!allow) {
      if (row.expiresAt > now) await ctx.db.patch("worldKnocks", row._id, { expiresAt: now, declined: true });
      return { ok: true as const, serverNow: now };
    }
    if (row.expiresAt <= now) return { ok: false as const, reason: "That request has run out.", serverNow: now };
    const guest = await memberByEmail(ctx, row.guest);
    if (!guest || (await blockedEither(ctx, me.email, row.guest))) {
      await ctx.db.delete("worldKnocks", row._id);
      return { ok: false as const, reason: "They've left the World.", serverNow: now };
    }
    const token = spend("act", me.state, now);
    if (!token.ok) return { ok: false as const, retryInMs: token.retryInMs, serverNow: now };
    await ctx.db.patch("worldState", me.state._id, { actBucket: token.bucket });
    await touchPresence(ctx, me.member._id, now);
    await upsertInvite(ctx, me, row.guest, now);
    await ctx.db.delete("worldKnocks", row._id);
    return { ok: true as const, serverNow: now };
  },
});

/** Pokes someone who has been in the garden before (older apps' list). */
export const poke = mutation({
  args: { visitorId: v.id("worldVisitors"), message: v.optional(v.string()) },
  returns: pokeReply,
  handler: async (ctx, args) => {
    const target = await ctx.db.get("worldVisitors", args.visitorId);
    if (!target) throw new ConvexError("They can't be poked right now.");
    return await sendPoke(ctx, target, args.message);
  },
});

/** Pokes anyone with a staff profile, whether or not they've been in the garden. */
export const pokeStaff = mutation({
  args: { profileId: v.id("staffProfiles"), message: v.optional(v.string()) },
  returns: pokeReply,
  handler: async (ctx, args) => {
    const profile = await ctx.db.get("staffProfiles", args.profileId);
    if (!profile) throw new ConvexError("They can't be poked right now.");
    return await sendPoke(ctx, { email: profile.email, name: profileName(profile) }, args.message);
  },
});

const profileName = (profile: Doc<"staffProfiles">) => accountName(profile.name, profile.email);

/**
 * Everyone with a staff profile this year who isn't in the garden, by name,
 * a page at a time: not you, not anyone online, nobody blocked either way. A
 * page can come back shorter than asked when it skipped people; keep loading
 * until it's done.
 */
export const offlineStaff = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(
    v.object({ id: v.id("staffProfiles"), name: v.string(), lastSeenAt: v.union(v.number(), v.null()) })
  ),
  handler: async (ctx, { paginationOpts }) => {
    const email = await requireEmail(ctx);
    const isBlocked = await loadBlockFilter(ctx, email);
    const result = await ctx.db
      .query("staffProfiles")
      .withIndex("by_year_and_name", (q) => q.eq("year", currentStaffYear()))
      .paginate({ ...paginationOpts, numItems: Math.min(OFFLINE_PAGE_MAX, Math.max(1, paginationOpts.numItems)) });
    const page = [];
    for (const row of result.page) {
      if (row.email === email) continue;
      if (await memberByEmail(ctx, row.email)) continue;
      if (await isBlocked(row.email)) continue;
      const visitor = await visitorOf(ctx, row.email);
      page.push({ id: row._id, name: profileName(row), lastSeenAt: visitor?.lastSeenAt ?? null });
    }
    return { ...result, page };
  },
});

/** lastSeen rows the offline list reads at most, newest first. */
const OFFLINE_SEEN_SCAN = 1000;
/** Staff profiles it reads at most for people never seen online. */
const OFFLINE_NEVER_SCAN = 2000;

/** Everyone whose app was open just now (IN_APP_MS), latest first. */
const inAppRows = (ctx: Ctx, now: number) =>
  ctx.db
    .query("appPresence")
    .withIndex("by_appSeenAt", (q) => q.gt("appSeenAt", now - IN_APP_MS))
    .order("desc")
    .take(IN_APP_SCAN);

/**
 * Everyone with a staff profile this year who isn't in the garden, most
 * recently online in the app first, then people never seen, by name. Not
 * you, not anyone in the garden, nobody blocked either way. It returns at
 * most `limit` people with their looks, and whether there are more, so the
 * list starts short and grows on "Show all".
 *
 * Every app heartbeat reruns it, so it looks nobody up who is in the app (the
 * order lastSeen gives starts with them), and reads stale appPresence rows as
 * one range instead of one lookup a person.
 */
export const offlineRecent = query({
  args: { limit: v.number(), skipInApp: v.optional(v.boolean()), tick: v.optional(v.number()) },
  returns: v.object({
    people: v.array(
      v.object({ id: v.id("staffProfiles"), name: v.string(), lastOnlineAt: v.union(v.number(), v.null()), look: worldLookValidator })
    ),
    more: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const isBlocked = await loadBlockFilter(ctx, email);
    const year = currentStaffYear();
    const limit = Math.min(OFFLINE_ALL_MAX, Math.max(1, Math.floor(args.limit)));
    const inAppSince = Date.now() - IN_APP_MS;
    const skipped = args.skipInApp ? await inAppRows(ctx, inAppSince + IN_APP_MS) : [];
    const inApp = new Set(skipped.map((row) => row.email));
    const hidden = async (other: string) => other === email || inApp.has(other) || (await isBlocked(other));
    const inWorld = async (other: string) => (await memberByEmail(ctx, other)) !== null;
    const profileIfAway = async (other: string) => {
      if (await hidden(other)) return null;
      const profile = await getProfile(ctx, other, year);
      return profile && !(await inWorld(other)) ? profile : null;
    };
    const found: { profile: Doc<"staffProfiles">; lastOnlineAt: number | null }[] = [];
    const listed = new Set<string>();
    const everSeen = new Set<string>();
    let more = false;
    let scanned = 0;
    for await (const row of ctx.db.query("lastSeen").withIndex("by_at").order("desc")) {
      if (scanned++ === OFFLINE_SEEN_SCAN) break;
      everSeen.add(row.email);
      if (listed.has(row.email)) continue;
      const profile = await profileIfAway(row.email);
      if (!profile) continue;
      if (found.length === limit) {
        more = true;
        break;
      }
      listed.add(profile.email);
      found.push({ profile, lastOnlineAt: row.at });
    }
    if (!more) {
      const sawAll = scanned <= OFFLINE_SEEN_SCAN;
      const wasSeen = async (other: string) =>
        everSeen.has(other) ||
        (!sawAll &&
          (await ctx.db
            .query("lastSeen")
            .withIndex("by_email", (q) => q.eq("email", other))
            .first()) !== null);
      scanned = 0;
      for await (const profile of ctx.db.query("staffProfiles").withIndex("by_year_and_name", (q) => q.eq("year", year))) {
        if (scanned++ === OFFLINE_NEVER_SCAN) break;
        if (listed.has(profile.email) || (await wasSeen(profile.email))) continue;
        if ((await hidden(profile.email)) || (await inWorld(profile.email))) continue;
        if (found.length === limit) {
          more = true;
          break;
        }
        listed.add(profile.email);
        found.push({ profile, lastOnlineAt: null });
      }
    }
    // The app can have been open since their lastSeen row, which is only written every few minutes. A row from
    // before everyone found changes nothing, so this reads from the last of them on, without the people skipped above.
    const seenFloor = found.at(-1)?.lastOnlineAt ?? 0;
    const room = IN_APP_SCAN - skipped.filter((row) => row.appSeenAt > seenFloor).length;
    const opened =
      args.skipInApp && (seenFloor >= inAppSince || room === 0)
        ? []
        : await ctx.db
            .query("appPresence")
            .withIndex("by_appSeenAt", (q) => (args.skipInApp ? q.gt("appSeenAt", seenFloor).lte("appSeenAt", inAppSince) : q.gt("appSeenAt", seenFloor)))
            .order("desc")
            .take(room);
    const openedAt = new Map(opened.map((row) => [row.email, row.appSeenAt]));
    const readAllOpened = opened.length < room;
    for (const entry of found) {
      const other = entry.profile.email;
      const appSeenAt = openedAt.get(other) ?? (readAllOpened ? undefined : (await appPresenceOf(ctx, other))?.appSeenAt);
      if (appSeenAt !== undefined && appSeenAt > (entry.lastOnlineAt ?? 0)) entry.lastOnlineAt = appSeenAt;
    }
    if (more) {
      for (const row of opened) {
        if (listed.has(row.email)) continue;
        const profile = await profileIfAway(row.email);
        if (!profile) continue;
        listed.add(profile.email);
        found.push({ profile, lastOnlineAt: row.appSeenAt });
      }
    }
    found.sort((a, b) => (b.lastOnlineAt ?? 0) - (a.lastOnlineAt ?? 0));
    const people = [];
    for (const { profile, lastOnlineAt } of found.slice(0, limit)) {
      const look = withHeight((await savedLook(ctx, profile.email))?.look ?? lookFor(profile.email), profile.email);
      people.push({ id: profile._id, name: profileName(profile), lastOnlineAt, look });
    }
    return { people, more };
  },
});

export const inApp = query({
  args: { limit: v.number(), tick: v.number() },
  returns: v.object({
    people: v.array(v.object({ id: v.id("staffProfiles"), name: v.string(), look: worldLookValidator, playing: v.optional(gameIdValidator) })),
    more: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const isBlocked = await loadBlockFilter(ctx, email);
    const year = currentStaffYear();
    const limit = Math.min(OFFLINE_ALL_MAX, Math.max(1, Math.floor(args.limit)));
    // Each with the email they're signed in as, which their game is kept under.
    const found: { profile: Doc<"staffProfiles">; signedIn: string }[] = [];
    for (const { email: other } of await inAppRows(ctx, Date.now())) {
      if (other === email || (await memberByEmail(ctx, other)) || (await isBlocked(other))) continue;
      const profile = await getProfile(ctx, other, year);
      if (profile) found.push({ profile, signedIn: other });
    }
    found.sort((a, b) => profileName(a.profile).localeCompare(profileName(b.profile)));
    const people = [];
    for (const { profile, signedIn } of found.slice(0, limit)) {
      const look = withHeight((await savedLook(ctx, profile.email))?.look ?? lookFor(profile.email), profile.email);
      people.push({ id: profile._id, name: profileName(profile), look, playing: await gameOf(ctx, signedIn) });
    }
    return { people, more: found.length > limit };
  },
});

/** When the caller can poke again (0 when they can now). */
export const pokeWait = query({
  args: {},
  returns: v.object({ pokeAgainAt: v.number() }),
  handler: async (ctx) => {
    const mine = await visitorOf(ctx, await requireEmail(ctx));
    return { pokeAgainAt: mine?.lastPokeAt === undefined ? 0 : mine.lastPokeAt + POKE_EVERY_MS };
  },
});

const saidLines = async (rows: AsyncIterable<Doc<"worldChat">>, count: number) => {
  const said: Doc<"worldChat">[] = [];
  if (count <= 0) return said;
  for await (const row of rows) {
    if (row.kind !== undefined) continue;
    said.push(row);
    if (said.length === count) break;
  }
  return said;
};

/**
 * Reports someone, copying their recent lines and the room's around them, so
 * the report outlives the week the chat keeps.
 */
export const report = mutation({
  args: { memberId: v.id("worldMembers"), reason: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const reason = Array.from(args.reason.trim()).slice(0, 500).join("");
    if (!reason) throw new ConvexError("Say what happened.");
    const other = await ctx.db.get("worldMembers", args.memberId);
    if (!other) throw new ConvexError("They've already left the garden.");
    if (other.email === email) throw new ConvexError("You can't report yourself.");
    const now = Date.now();
    const recent = await ctx.db
      .query("worldReports")
      .withIndex("by_reporterEmail_and_createdAt", (q) =>
        q.eq("reporterEmail", email).gt("createdAt", now - REPORT_WINDOW_MS)
      )
      .take(REPORTS_PER_WINDOW);
    if (recent.length >= REPORTS_PER_WINDOW) {
      throw new ConvexError("You've sent a lot of reports. Try again in a few minutes, or talk to a leader.");
    }
    const room = await ctx.db.get("worldRooms", other.roomId);
    // Their own latest lines, however busy the room has been since, and the
    // room's latest lines around them, in the order they were said.
    const own = await saidLines(
      ctx.db
        .query("worldChat")
        .withIndex("by_roomId_and_email_and_at", (q) =>
          q.eq("roomId", other.roomId).eq("email", other.email).gt("at", now - CHAT_KEEP_MS)
        )
        .order("desc"),
      REPORT_OWN_LINES
    );
    // Only lines still in the log, as the room would see them.
    const context = await saidLines(
      ctx.db
        .query("worldChat")
        .withIndex("by_roomId_and_at", (q) => q.eq("roomId", other.roomId).gt("at", now - CHAT_KEEP_MS))
        .order("desc"),
      REPORT_CONTEXT_LINES
    );
    const byId = new Map([...own, ...context].map((row) => [row._id, row]));
    const rows = [...byId.values()].sort((a, b) => a.at - b.at);
    await ctx.db.insert("worldReports", {
      reporterEmail: email,
      reportedEmail: other.email,
      reportedName: other.name,
      place: room?.place ?? WORLD_PLACE,
      instance: room?.instance ?? 0,
      reason,
      lines: rows.map((row) => ({ name: row.name, text: row.text, at: row.at, reported: row.email === other.email })),
      createdAt: now,
    });
    return null;
  },
});

/**
 * Replaces a deleted account's email in World reports, as the reporter and as
 * the one reported, with `tag`, up to `batch` of each. The reports stay, so
 * leaders keep what happened, and one person's reports still share a tag.
 * A changed row leaves both indexes' `email` range, so a pass run again
 * changes nothing. Says whether more may be left.
 */
export const forgetReportsOf = async (ctx: MutationCtx, email: string, tag: string, batch: number): Promise<boolean> => {
  const made = await ctx.db
    .query("worldReports")
    .withIndex("by_reporterEmail_and_createdAt", (q) => q.eq("reporterEmail", email))
    .take(batch);
  for (const row of made) await ctx.db.patch("worldReports", row._id, { reporterEmail: tag });
  const about = await ctx.db
    .query("worldReports")
    .withIndex("by_reportedEmail", (q) => q.eq("reportedEmail", email))
    .take(batch);
  for (const row of about) await ctx.db.patch("worldReports", row._id, { reportedEmail: tag });
  return made.length === batch || about.length === batch;
};

/** Chat lines deleted per run; a full batch schedules another run straight away. */
const CHAT_PURGE_BATCH = 200;

/**
 * Deletes chat lines past CHAT_KEEP_MS, oldest first, a batch at a time by
 * the `by_at` index. Says whether more may be left.
 */
const purgeOldChat = async (ctx: MutationCtx, now: number) => {
  const old = await ctx.db
    .query("worldChat")
    .withIndex("by_at", (q) => q.lt("at", now - CHAT_KEEP_MS))
    .take(CHAT_PURGE_BATCH);
  for (const row of old) await ctx.db.delete("worldChat", row._id);
  return old.length === CHAT_PURGE_BATCH;
};

/** Join and leave lines deleted per kind per run; a full batch schedules another run straight away. */
const COMINGS_PURGE_BATCH = 100;

/**
 * Deletes join and leave lines nobody can see any more: older than
 * COMINGS_KEEP_MS, and older than the window of whoever has been in the
 * World longest (chatLog shows them lines from COMINGS_SHOWN_MS before they
 * came in). Reads only rows with kind "join" or "leave" by the
 * `by_kind_and_at` index, oldest first, a batch of each; a line someone
 * said has no kind, so it is never read here, let alone deleted. Says
 * whether more may be left.
 */
const purgeOldComings = async (ctx: MutationCtx, now: number) => {
  const earliest = await ctx.db.query("worldMembers").withIndex("by_joinedAt").first();
  // Someone who left inside the leave grace may come back to the same visit.
  const returning = await ctx.db
    .query("worldVisitors")
    .withIndex("by_lastSeenAt", (q) => q.gt("lastSeenAt", now - LEAVE_GRACE_MS))
    .take(COMINGS_PURGE_BATCH);
  const arrivals = [earliest?.joinedAt, ...returning.map((row) => row.arrivedAt)].filter((at): at is number => at !== undefined);
  const before = Math.min(now - COMINGS_KEEP_MS, ...arrivals.map((at) => at - COMINGS_SHOWN_MS));
  let more = false;
  for (const kind of ["join", "leave"] as const) {
    const old = await ctx.db
      .query("worldChat")
      .withIndex("by_kind_and_at", (q) => q.eq("kind", kind).lt("at", before))
      .take(COMINGS_PURGE_BATCH);
    for (const row of old) {
      if (row.kind === kind) await ctx.db.delete("worldChat", row._id);
    }
    if (old.length === COMINGS_PURGE_BATCH) more = true;
  }
  return more;
};

/** Carries on deleting old join and leave lines until none are left. */
export const purgeComings = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (await purgeOldComings(ctx, Date.now())) await ctx.scheduler.runAfter(0, internal.world.purgeComings, {});
    return null;
  },
});

/** Carries on deleting expired chat lines until none are left. */
export const purgeChat = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (await purgeOldChat(ctx, Date.now())) await ctx.scheduler.runAfter(0, internal.world.purgeChat, {});
    return null;
  },
});

const clearOldSays = async (ctx: MutationCtx, now: number) => {
  const oldSay = await ctx.db
    .query("worldState")
    .withIndex("by_say_at", (q) => q.gt("say.at", 0).lt("say.at", now - SAY_KEEP_MS))
    .take(SWEEP_BATCH);
  for (const row of oldSay) await ctx.db.patch("worldState", row._id, { say: undefined });
  return oldSay.length === SWEEP_BATCH;
};

export const clearSays = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (await clearOldSays(ctx, Date.now())) await ctx.scheduler.runAfter(0, internal.world.clearSays, {});
    return null;
  },
});

/**
 * When the sweeper next needs to run: soon while anyone is in, at the next
 * expiry while only chat lines (join and leave lines go first) or kept rate
 * limits are left, or never.
 */
const nextSweep = async (ctx: MutationCtx, now: number): Promise<number | undefined> => {
  if ((await ctx.db.query("worldPresence").first()) !== null) return now + SWEEP_EVERY_MS;
  const chat = await ctx.db.query("worldChat").withIndex("by_at").first();
  const kept = await ctx.db.query("worldThrottle").withIndex("by_at").first();
  // Only with no member left is age all that holds a join or leave line
  // back; waking for one a member still holds would wake again and again.
  const anyone = (await ctx.db.query("worldMembers").first()) !== null;
  const comings = anyone
    ? []
    : await Promise.all(
        (["join", "leave"] as const).map((kind) => ctx.db.query("worldChat").withIndex("by_kind_and_at", (q) => q.eq("kind", kind)).first())
      );
  const due = [chat && chat.at + CHAT_KEEP_MS, kept && kept.at + THROTTLE_KEEP_MS, ...comings.map((row) => row && row.at + COMINGS_KEEP_MS)].filter(
    (at): at is number => typeof at === "number"
  );
  if (due.length === 0) return undefined;
  return Math.max(Math.min(...due) + 1000, now + SWEEP_EVERY_MS);
};

/**
 * Removes people who went quiet, old chat lines (from the log and from the
 * bubbles on state rows), join and leave lines nobody can see any more, kept rate limits and empty rooms. Runs every
 * SWEEP_EVERY_MS while anyone is in the world, then once more when the last
 * lines expire, and once a day as a backstop.
 */
export const sweep = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const stale = await ctx.db
      .query("worldPresence")
      .withIndex("by_lastSeen", (q) => q.lt("lastSeen", now - PRESENCE_TTL_MS))
      .take(SWEEP_BATCH);
    for (const presence of stale) {
      const member = await ctx.db.get("worldMembers", presence.memberId);
      if (member) {
        await leaveWorld(ctx, member);
      } else await ctx.db.delete("worldPresence", presence._id);
    }
    // Each room's cap is kept as lines arrive (addChatLine), so the sweep
    // only ages lines out: reading every room's week each run would cost
    // far more than the lines do.
    if (await purgeOldChat(ctx, now)) await ctx.scheduler.runAfter(0, internal.world.purgeChat, {});
    // Join and leave lines go much sooner, once nobody in the World can see them.
    if (await purgeOldComings(ctx, now)) await ctx.scheduler.runAfter(0, internal.world.purgeComings, {});
    // A line someone said long ago stays on their state row until they say
    // another; take it off once it's past SAY_KEEP_MS.
    if (await clearOldSays(ctx, now)) await ctx.scheduler.runAfter(0, internal.world.clearSays, {});
    const oldThrottles = await ctx.db
      .query("worldThrottle")
      .withIndex("by_at", (q) => q.lt("at", now - THROTTLE_KEEP_MS))
      .take(SWEEP_BATCH);
    for (const row of oldThrottles) await ctx.db.delete("worldThrottle", row._id);
    const staleDuels = await ctx.db
      .query("worldDuels")
      .withIndex("by_endsAt", (q) => q.lt("endsAt", now - DUEL_STALE_MS))
      .take(SWEEP_BATCH);
    for (const row of staleDuels) await ctx.db.delete("worldDuels", row._id);
    const oldPokes = await ctx.db
      .query("worldPokes")
      .withIndex("by_at", (q) => q.lt("at", now - POKE_ARRIVAL_MS))
      .take(SWEEP_BATCH);
    for (const row of oldPokes) await ctx.db.delete("worldPokes", row._id);
    const oldInvites = await ctx.db
      .query("worldInvites")
      .withIndex("by_expiresAt", (q) => q.lt("expiresAt", now))
      .take(SWEEP_BATCH);
    for (const row of oldInvites) await ctx.db.delete("worldInvites", row._id);
    const oldKnocks = await ctx.db
      .query("worldKnocks")
      .withIndex("by_expiresAt", (q) => q.lte("expiresAt", now - KNOCK_AGAIN_MS))
      .take(SWEEP_BATCH);
    for (const row of oldKnocks) await ctx.db.delete("worldKnocks", row._id);
    await dropStaleWatches(ctx, now);

    const meta = await sweeperMeta(ctx);
    const next = await nextSweep(ctx, now);
    if (next === undefined) {
      if (meta) await ctx.db.patch("worldMeta", meta._id, { sweepAt: undefined });
      return null;
    }
    // The chained run reschedules; the daily backstop only restarts a lost chain.
    if (meta?.sweepAt === undefined || meta.sweepAt <= now + 1000) {
      if (meta) await ctx.db.patch("worldMeta", meta._id, { sweepAt: next });
      else await ctx.db.insert("worldMeta", { key: "sweeper", sweepAt: next });
      await ctx.scheduler.runAt(next, internal.world.sweep, {});
    }
    return null;
  },
});

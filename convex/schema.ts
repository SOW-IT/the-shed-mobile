import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { TEAM_JOBS } from "../shared/teams";
import { personaValidator } from "./actingAsData";
import {
  announcementStatusValidator,
  audienceValidator,
} from "./announcementData";
import { calendarAuditActionValidator, entryChangeValidator, entryFields } from "./calendarData";
import {
  devotionalMemberStatusValidator,
  devotionalSharingLevelValidator,
} from "./devotionalGroupData";
import {
  designAnswersValidator,
  designStatusValidator,
} from "./designRequestData";
import {
  eventStatusValidator,
  financeDataValidator,
  financeStepValidator,
  riskDataValidator,
  subFormKindValidator,
  subFormStatusValidator,
} from "./eventRequestData";
import { cafeBoardValidator, cafeResultValidator, cafeSideValidator } from "./cafeGamesData";
import { scoreGameIdValidator, storedGameIdValidator } from "./gameScoreData";
import { mahjongHandValidator, mahjongPhaseValidator, mahjongSeatValidator, mahjongSettingsValidator, mahjongSettledValidator } from "./mahjongData";
import {
  worldAskValidator,
  worldBucketValidator,
  worldLookValidator,
  worldReplyValidator,
  worldReportLineValidator,
  worldPlacedValidator,
  worldWalkFields,
} from "./worldData";
import { grievanceFields, grievanceStatusValidator } from "./grievanceData";
import { homeBlockValidator } from "./homeData";
import { metricsDataValidator, staffTrendsValidator } from "./metricsData";
import {
  personCategoryValidator,
  termFactsFields,
  weeklyBlockValidator,
  weeklyCategoryValidator,
  weeklyMarkValidator,
  weeklySettingsFields,
} from "./weeklyInsightsData";
import { plainsHudValidator } from "./plainsHudData";
import { studyPartValidator, studyStatusValidator } from "./studyData";
import { plainsCombatValidator } from "./plainsCombatData";

export const approvalStatus = v.union(
  v.literal("PENDING"),
  v.literal("APPROVED"),
  v.literal("DECLINED"),
);

export default defineSchema({
  ...authTables,

  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    churchId: v.optional(v.id("churches")),
    memberId: v.optional(v.id("attendanceMembers")),
    avatarId: v.optional(v.id("_storage")),
    reminderEmails: v.optional(v.boolean()),
    devotionalReminders: v.optional(v.boolean()),
    // Devotional group invites sent on their latest Sydney day of inviting.
    devotionalInvites: v.optional(v.object({ day: v.string(), sent: v.number() })),
    // Set by account.wipe on its first pass: what stands in for the email on World reports, the same for every
    // pass and for a second wipe of the same account. Gone with the row.
    deletionTag: v.optional(v.string()),
  })
    .index("email", ["email"])
    .index("by_churchId", ["churchId"])
    .index("by_memberId", ["memberId"])
    .index("by_avatarId", ["avatarId"]),

  churches: defineTable({
    name: v.string(),
    nameKey: v.string(),
    address: v.optional(v.string()),
    services: v.optional(
      v.array(v.object({ day: v.number(), time: v.string() })),
    ),
    website: v.optional(v.string()),
    instagram: v.optional(v.string()),
    addedBy: v.string(),
    updatedBy: v.optional(v.string()),
    location: v.optional(v.object({ lat: v.number(), lng: v.number() })),
    locatedAt: v.optional(v.number()),
  }).index("by_nameKey", ["nameKey"]),

  staffProfiles: defineTable({
    email: v.string(),
    year: v.number(),
    assignments: v.optional(
      v.array(
        v.object({
          role: v.string(),
          department: v.optional(v.string()),
          division: v.optional(v.string()),
          university: v.optional(v.string()),
        }),
      ),
    ),
    name: v.optional(v.string()),
    userId: v.optional(v.id("users")),
    importId: v.optional(v.string()),
    memberId: v.optional(v.id("attendanceMembers")),
    searchText: v.optional(v.string()),
  })
    .index("by_email_and_year", ["email", "year"])
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- many readers rely on by_year; this PR only adds indexes
    .index("by_year", ["year"])
    // The Garden's "Not here right now" list pages through a year by name.
    .index("by_year_and_name", ["year", "name"])
    .index("by_userId", ["userId"])
    .index("by_importId", ["importId"])
    .index("by_memberId_and_year", ["memberId", "year"])
    .searchIndex("search_text", { searchField: "searchText" }),

  divisions: defineTable({
    year: v.number(),
    name: v.string(),
    headEmail: v.optional(v.string()),
  }).index("by_year_and_name", ["year", "name"]),

  departments: defineTable({
    year: v.number(),
    name: v.string(),
    division: v.string(),
    headEmail: v.optional(v.string()),
    colour: v.optional(v.string()),
  })
    .index("by_year_and_name", ["year", "name"])
    .index("by_year_and_headEmail", ["year", "headEmail"]),

  universities: defineTable({
    year: v.number(),
    name: v.string(),
  }).index("by_year_and_name", ["year", "name"]),

  roles: defineTable({
    year: v.number(),
    name: v.string(),
    standsFor: v.optional(v.string()),
  })
    .index("by_year_and_name", ["year", "name"])
    .index("by_year_and_standsFor", ["year", "standsFor"]),

  appInstalls: defineTable({
    email: v.string(),
    platform: v.union(v.literal("ios"), v.literal("android")),
    version: v.string(),
    // The store build it runs (iOS build number, Android version code), when
    // the app can tell: what a minimum store build would block.
    build: v.optional(v.number()),
    seenAt: v.number(),
  })
    .index("by_email_and_platform", ["email", "platform"])
    .index("by_seenAt", ["seenAt"]),

  // Each person's best run of each offline mini-game, for its leaderboard.
  // Shed World, the Garden (convex/world.ts). Storage grows with the people
  // in the world, not with time: per-person rows are upserted and deleted
  // when they leave, chat lines last CHAT_KEEP_MS, and empty rooms go.

  // One room per instance of a place: ("garden", 1), ("garden", 2)…
  worldRooms: defineTable({
    place: v.string(),
    instance: v.number(),
    // Kept in step by join and leave; it enforces ROOM_CAP.
    memberCount: v.number(),
    owner: v.optional(v.string()),
  })
    .index("by_place_and_instance", ["place", "instance"])
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- the schema change stays additive; account removal reads every room an owner has by_owner
    .index("by_owner", ["owner"])
    .index("by_owner_and_place", ["owner", "place"]),

  // Who's in a room. Written on join and leave only.
  worldMembers: defineTable({
    roomId: v.id("worldRooms"),
    email: v.string(),
    name: v.string(),
    look: worldLookValidator,
    joinedAt: v.number(),
    place: v.optional(v.string()),
    // Open visits sharing this member (tabs, devices). Leave removes the
    // member only when the last one goes. Missing means one.
    visits: v.optional(v.number()),
    ping: v.optional(v.number()),
    pingAt: v.optional(v.number()),
    job: v.optional(v.union(v.literal("mage"), v.literal("archer"), v.literal("rogue"), v.literal("warrior"))),
  })
    .index("by_roomId", ["roomId"])
    .index("by_email", ["email"])
    // The earliest arrival still in the World: join and leave lines they can
    // see aren't deleted.
    .index("by_joinedAt", ["joinedAt"]),

  // Each member's latest walk, emote and line: upserted, never appended. The
  // rate-limit buckets live here too, so checking one writes nothing.
  worldState: defineTable({
    memberId: v.id("worldMembers"),
    ...worldWalkFields,
    act: v.optional(v.object({ emote: v.string(), at: v.number() })),
    say: v.optional(v.object({ text: v.string(), at: v.number() })),
    // A high five (or later another mutual action) asked of someone nearby,
    // and the answer to one asked of you. Overwritten, never appended.
    ask: v.optional(worldAskValidator),
    reply: v.optional(worldReplyValidator),
    // The asks this person accepted that are still open, so accepting one
    // again replays nothing even after they've accepted another since.
    answered: v.optional(v.array(worldReplyValidator)),
    away: v.optional(v.literal("arcade")),
    playing: v.optional(v.string()),
    reading: v.optional(v.boolean()),
    seat: v.optional(v.string()),
    typing: v.optional(v.object({ at: v.number(), on: v.boolean() })),
    // The last time this person was busy with something only their own
    // phone sees (a menu, decorating), stamped only while they're busy, so
    // other phones can tell them from someone napping (shared/nap.ts).
    activeAt: v.optional(v.number()),
    moveBucket: worldBucketValidator,
    actBucket: worldBucketValidator,
    sayBucket: worldBucketValidator,
  })
    .index("by_memberId", ["memberId"])
    // For clearing lines older than the chat TTL off the state rows.
    .index("by_say_at", ["say.at"]),

  // Someone's rate limits, kept for THROTTLE_KEEP_MS after they leave, so
  // leaving and joining again can't refill them. Swept after that.
  worldDuels: defineTable({
    roomId: v.id("worldRooms"),
    a: v.id("worldMembers"),
    b: v.id("worldMembers"),
    round: v.number(),
    startsAt: v.number(),
    endsAt: v.number(),
    aPick: v.optional(v.string()),
    bPick: v.optional(v.string()),
    aChanges: v.number(),
    bChanges: v.number(),
    shown: v.optional(
      v.object({
        a: v.string(),
        b: v.string(),
        at: v.number(),
        winner: v.union(v.literal("a"), v.literal("b"), v.literal("draw")),
      })
    ),
    doneAt: v.optional(v.number()),
  })
    .index("by_roomId", ["roomId"])
    .index("by_a", ["a"])
    .index("by_b", ["b"])
    .index("by_endsAt", ["endsAt"]),

  // The Beach's ball, one per room: where the last kick left it and how fast.
  // Every phone rolls it on from there, so each kick is the only write.
  worldBalls: defineTable({
    roomId: v.id("worldRooms"),
    x: v.number(),
    z: v.number(),
    vx: v.number(),
    vz: v.number(),
    at: v.number(),
  }).index("by_roomId", ["roomId"]),

  worldPings: defineTable({
    memberId: v.id("worldMembers"),
    bars: v.number(),
    at: v.number(),
  }).index("by_memberId", ["memberId"]),

  worldThrottle: defineTable({
    email: v.string(),
    moveBucket: worldBucketValidator,
    actBucket: worldBucketValidator,
    sayBucket: worldBucketValidator,
    joinBucket: worldBucketValidator,
    at: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_at", ["at"]),

  // When each member was last heard from. No query reads this table for the
  // app, so marking someone present pushes nothing to anyone.
  worldPresence: defineTable({
    memberId: v.id("worldMembers"),
    lastSeen: v.number(),
  })
    .index("by_memberId", ["memberId"])
    .index("by_lastSeen", ["lastSeen"]),

  // The room's recent lines, for the list view. Capped per room, swept after
  // CHAT_KEEP_MS. Name and email are copied so a line outlives its member.
  worldChat: defineTable({
    roomId: v.id("worldRooms"),
    place: v.optional(v.string()),
    memberId: v.id("worldMembers"),
    email: v.string(),
    name: v.string(),
    text: v.string(),
    at: v.number(),
    kind: v.optional(v.union(v.literal("join"), v.literal("leave"))),
    // Said in a backyard to the whole World. Other lines from a home or a
    // backyard stay in that room, as did backyard lines said before this.
    toWorld: v.optional(v.boolean()),
    // A line said at a home or in a backyard (not to the World): whose
    // place it was, and the emails of everyone in the room when it was
    // said. They keep seeing it after they move on, and the room's id goes
    // when it empties. Lines from before this have neither.
    owner: v.optional(v.string()),
    heard: v.optional(v.array(v.string())),
  })
    .index("by_roomId_and_at", ["roomId", "at"])
    .index("by_roomId_and_email_and_at", ["roomId", "email", "at"])
    .index("by_at", ["at"])
    // Join and leave lines by age, for deleting old ones. Lines people said
    // have no kind, so no range of this index can reach them.
    .index("by_kind_and_at", ["kind", "at"]),

  // A look someone saved in the character editor, kept across visits. The
  // roster reads it, so a save shows on everyone's screen with no new query.
  worldLooks: defineTable({
    email: v.string(),
    look: worldLookValidator,
    updatedAt: v.number(),
  }).index("by_email", ["email"]),

  // Someone a person never wants to see in the world, in either direction.
  worldBlocks: defineTable({
    email: v.string(),
    blockedEmail: v.string(),
    blockedName: v.string(),
  })
    .index("by_email_and_blockedEmail", ["email", "blockedEmail"])
    .index("by_blockedEmail", ["blockedEmail"]),

  // Notices an admin pins to the World's notice board, beside each person's
  // own notifications. Read newest first; the board holds a few dozen.
  worldNotices: defineTable({
    authorEmail: v.string(),
    authorName: v.string(),
    title: v.optional(v.string()),
    text: v.string(),
    editedAt: v.optional(v.number()),
    editedBy: v.optional(v.string()),
  }),

  worldVisitors: defineTable({
    email: v.string(),
    name: v.string(),
    lastSeenAt: v.number(),
    lastPlace: v.optional(v.string()),
    lastX: v.optional(v.number()),
    lastZ: v.optional(v.number()),
    lastPokeAt: v.optional(v.number()),
    lastPokedAt: v.optional(v.number()),
    // The place someone was in when they went to a home, where its door
    // takes them back. Kept after they leave the World.
    homeFrom: v.optional(v.string()),
    // When their visit to the World began. Coming back within the leave
    // grace carries it on, so the join and leave lines they could see
    // (convex/world.ts, comingShown) stay. Missing on rows from before it.
    arrivedAt: v.optional(v.number()),
  })
    .index("by_email", ["email"])
    .index("by_lastSeenAt", ["lastSeenAt"]),

  // When someone who has never been in the Garden was last poked, so they
  // aren't poked twice in a few minutes. Visitors keep it on their own row.
  worldPoked: defineTable({
    email: v.string(),
    lastPokedAt: v.number(),
  }).index("by_email", ["email"]),

  // A report keeps its lines after the chat is swept, for leaders to review.
  // Deleting an account swaps its email on either side for a `deleted-` tag
  // of its own (account.wipe), keeping the report.
  worldReports: defineTable({
    reporterEmail: v.string(),
    reportedEmail: v.string(),
    reportedName: v.string(),
    place: v.string(),
    instance: v.number(),
    reason: v.string(),
    lines: v.array(worldReportLineValidator),
    createdAt: v.number(),
  })
    .index("by_reporterEmail_and_createdAt", ["reporterEmail", "createdAt"])
    .index("by_reportedEmail", ["reportedEmail"])
    .index("by_createdAt", ["createdAt"]),

  worldPokes: defineTable({
    from: v.string(),
    to: v.string(),
    place: v.string(),
    owner: v.optional(v.string()),
    x: v.number(),
    z: v.number(),
    at: v.number(),
  })
    .index("by_at", ["at"])
    .index("by_from", ["from"])
    .index("by_to", ["to"]),

  worldInvites: defineTable({
    owner: v.string(),
    ownerName: v.string(),
    guest: v.string(),
    at: v.number(),
    expiresAt: v.number(),
  })
    .index("by_owner_and_guest", ["owner", "guest"])
    .index("by_guest_and_at", ["guest", "at"])
    .index("by_expiresAt", ["expiresAt"]),

  worldKnocks: defineTable({
    owner: v.string(),
    guest: v.string(),
    guestName: v.string(),
    at: v.number(),
    expiresAt: v.number(),
    // The owner said "Not now". The row stays (already expired) until
    // KNOCK_AGAIN_MS after `at`, so the guest can't ask again at once.
    declined: v.optional(v.boolean()),
  })
    .index("by_owner_and_guest", ["owner", "guest"])
    .index("by_owner_and_at", ["owner", "at"])
    .index("by_guest", ["guest"])
    .index("by_expiresAt", ["expiresAt"]),

  worldHomes: defineTable({
    owner: v.string(),
    wallpaper: v.string(),
    items: v.array(worldPlacedValidator),
    bucket: worldBucketValidator,
  }).index("by_owner", ["owner"]),

  worldFarms: defineTable({
    owner: v.string(),
    plots: v.number(),
    seeds: v.record(v.string(), v.number()),
    crops: v.record(v.string(), v.number()),
    giftAt: v.optional(v.number()),
    reminders: v.optional(v.boolean()),
    pushedDay: v.optional(v.string()),
    pushedAt: v.optional(v.number()),
    feed: v.optional(v.record(v.string(), v.number())),
    goods: v.optional(v.record(v.string(), v.number())),
    nameTags: v.optional(v.number()),
    wandered: v.optional(v.array(v.string())),
  }).index("by_owner", ["owner"]),

  worldBuildings: defineTable({
    owner: v.string(),
    kind: v.string(),
    boughtAt: v.number(),
  }).index("by_owner_and_kind", ["owner", "kind"]),

  worldAnimals: defineTable({
    owner: v.string(),
    kind: v.string(),
    name: v.string(),
    boughtAt: v.number(),
    feedings: v.array(v.object({ at: v.number(), email: v.string(), name: v.string() })),
    collectedAt: v.optional(v.number()),
  }).index("by_owner_and_kind", ["owner", "kind"]),

  worldFeeders: defineTable({
    email: v.string(),
    owner: v.string(),
  })
    .index("by_email_and_owner", ["email", "owner"])
    .index("by_owner", ["owner"]),

  worldPlants: defineTable({
    owner: v.string(),
    plot: v.number(),
    crop: v.string(),
    plantedAt: v.number(),
    waterings: v.array(v.object({ at: v.number(), email: v.string(), name: v.string() })),
  }).index("by_owner_and_plot", ["owner", "plot"]),

  worldWaterers: defineTable({
    email: v.string(),
    owner: v.string(),
  })
    .index("by_email_and_owner", ["email", "owner"])
    .index("by_owner", ["owner"]),

  worldWallets: defineTable({
    email: v.string(),
    balance: v.number(),
    earnedDay: v.string(),
    earnedToday: v.number(),
    items: v.record(v.string(), v.number()),
    wallpapers: v.array(v.string()),
    // What the bank has paid this person for beating mahjong bots today
    // (shared/mahjong/coins.ts caps it), and which Sydney day that was.
    mahjongBankDay: v.optional(v.string()),
    mahjongBankToday: v.optional(v.number()),
    // The rules this person last set as a mahjong host, for the next table they open.
    mahjongSettings: v.optional(mahjongSettingsValidator),
  }).index("by_email", ["email"]),

  coinLedger: defineTable({
    email: v.string(),
    delta: v.number(),
    kind: v.union(v.literal("start"), v.literal("game"), v.literal("buy"), v.literal("seed-buy"), v.literal("crop-sell"), v.literal("plot-buy"), v.literal("building-buy"), v.literal("animal-buy"), v.literal("feed-buy"), v.literal("nametag-buy"), v.literal("product-sell"), v.literal("mahjong"), v.literal("rewin"), v.literal("quest"), v.literal("gear-buy"), v.literal("gear-sell"), v.literal("spoil-sell"), v.literal("potion-buy"), v.literal("job-reset"), v.literal("gift"), v.literal("path-reset"), v.literal("golf-day")),
    runId: v.optional(v.string()),
    game: v.optional(v.string()),
    item: v.optional(v.string()),
    // A game payout's leaderboard place (1 to 3) and board (`boardOf`).
    // Payouts from before 2.12.49 paid by score and have neither. A "rewin"
    // row pays for taking 1st back on a board, with place 1 and the board.
    place: v.optional(v.number()),
    board: v.optional(v.string()),
    at: v.number(),
  })
    .index("by_email_and_runId", ["email", "runId"])
    .index("by_email_and_at", ["email", "at"])
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- unused since re-wins (by_email_and_board_and_kind); kept because schema changes here are additive only, drop it in its own PR
    .index("by_email_and_board", ["email", "board"])
    .index("by_email_and_board_and_kind", ["email", "board", "kind"]),

  // One-off jobs that have finished, by name, so a cron that runs a job
  // after a deploy does it once (see convex/coinsBackfill.ts).
  oneOffRuns: defineTable({
    name: v.string(),
    at: v.number(),
  }).index("by_name", ["name"]),

  // Singleton bookkeeping: when the self-scheduling sweeper next runs.
  worldMeta: defineTable({
    key: v.literal("sweeper"),
    sweepAt: v.optional(v.number()),
  }).index("by_key", ["key"]),

  cafeChallenges: defineTable({
    roomId: v.id("worldRooms"),
    from: v.string(),
    fromName: v.string(),
    to: v.string(),
    toName: v.string(),
    kind: v.optional(v.string()),
    pickedBy: v.optional(v.string()),
    table: v.optional(v.string()),
    at: v.number(),
    expiresAt: v.number(),
  })
    .index("by_from", ["from"])
    .index("by_to", ["to"]),

  cafeQuiet: defineTable({
    pair: v.string(),
    at: v.number(),
  }).index("by_pair", ["pair"]),

  cafeGames: defineTable({
    roomId: v.id("worldRooms"),
    kind: v.string(),
    a: v.string(),
    b: v.string(),
    aName: v.string(),
    bName: v.string(),
    startedAt: v.number(),
    endedAt: v.optional(v.number()),
    result: v.optional(cafeResultValidator),
    awayA: v.optional(v.number()),
    awayB: v.optional(v.number()),
    rematch: v.optional(cafeSideValidator),
    next: v.optional(v.id("cafeGames")),
    closedA: v.optional(v.boolean()),
    closedB: v.optional(v.boolean()),
  })
    .index("by_a", ["a"])
    .index("by_b", ["b"])
    .index("by_roomId_and_endedAt", ["roomId", "endedAt"]),

  cafeBoards: defineTable({
    gameId: v.id("cafeGames"),
    board: cafeBoardValidator,
    moves: v.number(),
    turnEndsAt: v.number(),
    // Memory Match: where each picture lies. Never sent to a client; the
    // board only shows the cards that are face up.
    layout: v.optional(v.array(v.number())),
  }).index("by_gameId", ["gameId"]),

  cafeWatchers: defineTable({
    gameId: v.id("cafeGames"),
    email: v.string(),
    visit: v.optional(v.string()),
    at: v.number(),
  })
    .index("by_gameId_and_email", ["gameId", "email"])
    .index("by_email", ["email"])
    .index("by_at", ["at"]),

  cafeRecords: defineTable({
    email: v.string(),
    kind: v.string(),
    wins: v.number(),
    losses: v.number(),
    draws: v.number(),
  }).index("by_email_and_kind", ["email", "kind"]),

  plainsProfiles: defineTable({
    email: v.string(),
    level: v.number(),
    exp: v.number(),
    kills: v.number(),
    deaths: v.number(),
    spoils: v.record(v.string(), v.number()),
    batch: v.number(),
    credit: v.number(),
    creditAt: v.number(),
    savedAt: v.number(),
    quests: v.optional(v.record(v.string(), v.object({ kills: v.number(), killsBy: v.optional(v.record(v.string(), v.number())), acceptedAt: v.number(), doneAt: v.optional(v.number()), progress: v.optional(v.record(v.string(), v.number())), goal: v.optional(v.record(v.string(), v.number())), oldGoal: v.optional(v.boolean()) }))),
    gear: v.optional(v.record(v.string(), v.number())),
    equipped: v.optional(v.object({ sword: v.optional(v.string()), helmet: v.optional(v.string()), body: v.optional(v.string()) })),
    potions: v.optional(v.record(v.string(), v.number())),
    potionSlot: v.optional(v.string()),
    temple: v.optional(v.object({ day: v.string(), wins: v.number() })),
    cellar: v.optional(v.object({ day: v.string(), wins: v.number() })),
    quarry: v.optional(v.object({ day: v.string(), wins: v.number() })),
    hp: v.optional(v.number()),
    restSince: v.optional(v.number()),
    visits: v.optional(v.array(v.object({ visit: v.number(), batch: v.number(), map: v.string(), at: v.number() }))),
    skills: v.optional(v.array(v.object({ id: v.string(), level: v.number() }))),
    job: v.optional(v.union(v.literal("mage"), v.literal("archer"), v.literal("rogue"), v.literal("warrior"))),
    jobSkills: v.optional(v.array(v.object({ id: v.string(), level: v.number() }))),
    /** The upgrades taken from class skills at their top rank, saved beside `jobSkills` so older apps still read that list (docs/adr/0026). */
    jobUpgrades: v.optional(v.array(v.object({ id: v.string(), level: v.number() }))),
    /**
     * Everything the class learned, skills and upgrades, in ranks 1 to 5 (17 Dec 2026). Once it is saved, `jobSkills` and
     * `jobUpgrades` are its copy in the old ranks 1 to 10 for older apps; a profile without it is read from them.
     */
    classRanks: v.optional(v.array(v.object({ id: v.string(), level: v.number() }))),
    /** The class points that came back when ranks went to 5, until the app has shown the notice. */
    ranksBack: v.optional(v.number()),
    /** `jobSkills` and `jobUpgrades` as they were in the old ranks, saved when `classRanks` was first written, so the refund can be checked. */
    ranksBefore: v.optional(v.object({ jobSkills: v.optional(v.array(v.object({ id: v.string(), level: v.number() }))), jobUpgrades: v.optional(v.array(v.object({ id: v.string(), level: v.number() }))) })),
    jobSince: v.optional(v.number()),
    classQuest: v.optional(
      v.object({
        accepted: v.optional(v.record(v.string(), v.number())),
        killedAt: v.optional(v.number()),
        doneAt: v.optional(v.number()),
      }),
    ),
    hud: v.optional(plainsHudValidator),
    combat: v.optional(plainsCombatValidator),
  }).index("by_email", ["email"]),

  // A Plains party (shared/plainsParty.ts): its leader, by user id. Members
  // are rows of plainsPartyMembers; the party goes when one member is left.
  plainsParties: defineTable({
    leader: v.string(),
    createdAt: v.number(),
  }),

  // One row per person in a party. `goneAt`: when they left the World; they
  // drop out PARTY_RECONNECT_MS later unless they came back.
  plainsPartyMembers: defineTable({
    partyId: v.id("plainsParties"),
    userId: v.string(),
    email: v.string(),
    since: v.number(),
    goneAt: v.optional(v.number()),
  })
    .index("by_partyId", ["partyId"])
    .index("by_userId", ["userId"])
    .index("by_email", ["email"]),

  plainsDungeonRuns: defineTable({
    dungeon: v.optional(v.union(v.literal("temple"), v.literal("cellar"), v.literal("quarry"))),
    leaderId: v.string(),
    level: v.number(),
    size: v.number(),
    status: v.union(v.literal("asking"), v.literal("running"), v.literal("over"), v.literal("off")),
    expiresAt: v.number(),
    roomId: v.optional(v.id("worldRooms")),
    off: v.optional(v.object({ why: v.union(v.literal("calledOff"), v.literal("timedOut")), name: v.string() })),
  }).index("by_roomId", ["roomId"]),

  plainsDungeonMembers: defineTable({
    runId: v.id("plainsDungeonRuns"),
    userId: v.string(),
    email: v.string(),
    name: v.string(),
    ready: v.boolean(),
  })
    .index("by_runId", ["runId"])
    .index("by_email", ["email"]),

  // Head to head per pair and game, from 2 Dec 2026 on: each Café game kind
  // and "mahjong" (hands both sat at the same table). `a` sorts before `b`.
  // Café games before then are only in cafeVersus, as one total.
  worldVersus: defineTable({
    a: v.string(),
    b: v.string(),
    game: v.string(),
    played: v.number(),
    aWins: v.number(),
    bWins: v.number(),
    draws: v.number(),
  })
    .index("by_a_and_b_and_game", ["a", "b", "game"])
    .index("by_b", ["b"]),

  cafeVersus: defineTable({
    a: v.string(),
    b: v.string(),
    aWins: v.number(),
    bWins: v.number(),
    draws: v.number(),
  })
    .index("by_a_and_b", ["a", "b"])
    .index("by_b", ["b"]),

  // A mahjong table in a Café room: who sits where, the host, the settings
  // and the phase. Small, so everyone in the Café can read it.
  mahjongTables: defineTable({
    roomId: v.id("worldRooms"),
    table: v.string(),
    phase: mahjongPhaseValidator,
    host: v.optional(v.string()),
    seats: v.array(mahjongSeatValidator),
    // Each seat's coins won or lost at this table, for its score.
    net: v.array(v.number()),
    settings: mahjongSettingsValidator,
    handNo: v.number(),
    firstDealer: v.optional(v.number()),
    dealer: v.optional(v.number()),
    roundWind: v.number(),
    allAwayAt: v.optional(v.number()),
    // When the host's start countdown ends and the first hand deals (lobby only).
    startsAt: v.optional(v.number()),
  }).index("by_roomId_and_table", ["roomId", "table"]),

  // Who's at which table, so a move or a leave finds their seat at once.
  mahjongPlayers: defineTable({
    email: v.string(),
    tableId: v.id("mahjongTables"),
    seat: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_tableId", ["tableId"]),

  // The hand being played at a table: the wall and every hand. Only the
  // server reads it whole; each phone gets its own view (mahjong.mine).
  mahjongHands: defineTable({
    tableId: v.id("mahjongTables"),
    handNo: v.number(),
    // Bumped on every change; a scheduled tick for an older beat does nothing.
    beat: v.number(),
    state: mahjongHandValidator,
    // Once the hand is over: each seat's coins won or lost, and what the bank paid.
    settled: v.optional(mahjongSettledValidator),
  }).index("by_tableId", ["tableId"]),

  devotionals: defineTable({
    email: v.string(),
    date: v.string(),
    passage: v.string(),
    notes: v.string(),
    prayerPoints: v.string(),
    updatedAt: v.number(),
  }).index("by_email_and_date", ["email", "date"]),

  devotionalGroups: defineTable({
    name: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    sharingLevel: devotionalSharingLevelValidator,
    ownerEmail: v.string(),
    memberCount: v.number(),
    lastPokedAt: v.optional(v.number()),
    // Telling members about a new sharing level: `jobId` is the notice waiting to go out, `sentAt` the last that did.
    levelNotice: v.optional(
      v.object({
        toldLevel: devotionalSharingLevelValidator,
        changedAt: v.number(),
        jobId: v.optional(v.id("_scheduled_functions")),
        sentAt: v.optional(v.number()),
      })
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_ownerEmail", ["ownerEmail"])
    .index("by_endDate", ["endDate"]),

  devotionalGroupMembers: defineTable({
    groupId: v.id("devotionalGroups"),
    email: v.string(),
    status: devotionalMemberStatusValidator,
    invitedBy: v.optional(v.string()),
    invitedAt: v.number(),
    joinedAt: v.optional(v.number()),
    joinedOn: v.optional(v.string()),
    // The most this member agreed to share here; missing while the group's level is the one they joined with.
    sharingLevel: v.optional(devotionalSharingLevelValidator),
    groupEndDate: v.optional(v.string()),
  })
    .index("by_groupId_and_email", ["groupId", "email"])
    .index("by_groupId_and_status", ["groupId", "status"])
    .index("by_email_and_status_and_groupEndDate", ["email", "status", "groupEndDate"]),

  devotionalGroupPassages: defineTable({
    groupId: v.id("devotionalGroups"),
    date: v.string(),
    passage: v.string(),
  }).index("by_groupId_and_date", ["groupId", "date"]),

  devotionalSharingSettings: defineTable({
    email: v.string(),
    level: devotionalSharingLevelValidator,
    updatedAt: v.number(),
  }).index("by_email", ["email"]),

  devotionalReminderLogs: defineTable({
    email: v.string(),
    date: v.string(),
    sentAt: v.number(),
  }).index("by_email_and_date", ["email", "date"]),

  gameScores: defineTable({
    email: v.string(),
    game: scoreGameIdValidator,
    score: v.number(),
    // The phone's id for the run, so a retried submit changes nothing.
    runId: v.string(),
    durationMs: v.number(),
    playedAt: v.number(),
    updatedAt: v.number(),
    version: v.optional(v.number()),
  })
    .index("by_game_and_score", ["game", "score"])
    .index("by_email_and_game_and_version", ["email", "game", "version"])
    .index("by_game_and_version_and_score", ["game", "version", "score"]),

  golfRounds: defineTable({
    email: v.string(),
    course: v.string(),
    rules: v.number(),
    hits: v.number(),
    holes: v.array(v.number()),
    playedAt: v.number(),
  })
    .index("by_email_and_course", ["email", "course"])
    .index("by_course_and_hits", ["course", "hits"]),

  // Who's in a game right now, one row per person. Written when they go in,
  // switch game or leave, so the Games list's query only reruns then.
  gamePlayers: defineTable({
    email: v.string(),
    game: storedGameIdValidator,
    name: v.string(),
    since: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_game_and_since", ["game", "since"]),

  // When each player's phone was last heard from in a game. No query reads
  // this for the app, so a heartbeat pushes nothing to anyone; a player not
  // heard from for PLAYING_TTL_MS is cleared (gamePlayers.expire).
  gamePlayerBeats: defineTable({
    email: v.string(),
    lastSeen: v.number(),
  }).index("by_email", ["email"]),

  // Guess! decks people share (public decks). Private decks never leave the
  // phone. The words are in guessDeckWords, so listing decks reads names and
  // counts only.
  guessDecks: defineTable({
    ownerEmail: v.string(),
    ownerName: v.string(),
    name: v.string(),
    wordCount: v.number(),
    // public: everyone sees it, signed out too. hidden: reported by
    // REPORTS_TO_HIDE people, or shared again after a take-down (held),
    // waiting for an admin. takenDown: an admin took it down.
    status: v.union(v.literal("public"), v.literal("hidden"), v.literal("takenDown")),
    reportCount: v.number(),
    // Set while it has reports, or a hold, an admin hasn't dealt with.
    reportedAt: v.optional(v.number()),
    editedAt: v.number(),
    // Shared again by an owner with a hidden or taken-down deck like it:
    // hidden until an admin puts it up.
    held: v.optional(v.boolean()),
    // Its owner made it private while it was hidden or taken down: kept, with
    // its reports, for admins, and so a republish of it is held.
    ownerLeft: v.optional(v.boolean()),
  })
    .index("by_status", ["status"])
    // An owner's shared decks (ownerLeft unset), and their decks that admins acted on (hidden or taken down, made private since or not).
    .index("by_ownerEmail_and_ownerLeft", ["ownerEmail", "ownerLeft"])
    .index("by_ownerEmail_and_status", ["ownerEmail", "status"])
    .index("by_reportedAt", ["reportedAt"]),

  guessDeckWords: defineTable({
    deckId: v.id("guessDecks"),
    words: v.array(v.string()),
    // The words joined, for search. Its deck's status, to search public ones only.
    text: v.string(),
    status: v.union(v.literal("public"), v.literal("hidden"), v.literal("takenDown")),
  })
    .index("by_deckId", ["deckId"])
    .searchIndex("search_text", { searchField: "text", filterFields: ["status"] }),

  guessDeckReports: defineTable({
    deckId: v.id("guessDecks"),
    reporterEmail: v.string(),
    reason: v.string(),
    createdAt: v.number(),
  })
    .index("by_deckId_and_reporterEmail", ["deckId", "reporterEmail"])
    .index("by_reporterEmail", ["reporterEmail"]),

  appUpdatePolicy: defineTable({
    platform: v.union(v.literal("ios"), v.literal("android")),
    minimum: v.optional(v.string()),
    recommended: v.optional(v.string()),
    latestOta: v.optional(v.string()),
    message: v.optional(v.string()),
    // The version the store has live, looked up hourly (iOS only: Google Play
    // has no dependable public lookup).
    storeLive: v.optional(v.string()),
    // The oldest store build allowed (iOS build number, Android version code),
    // and the version that build shipped with: iOS enforces it only once
    // storeLive reaches that version (shared/appLinks.ts, minimumBuildInForce).
    minimumBuild: v.optional(v.number()),
    minimumBuildVersion: v.optional(v.string()),
  }).index("by_platform", ["platform"]),

  lastSeen: defineTable({
    email: v.string(),
    at: v.number(),
  })
    .index("by_email", ["email"])
    // The World's offline list reads this newest first.
    .index("by_at", ["at"]),

  appPresence: defineTable({
    email: v.string(),
    appSeenAt: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_appSeenAt", ["appSeenAt"]),

  pushTokens: defineTable({
    email: v.string(),
    token: v.string(),
  })
    .index("by_email", ["email"])
    .index("by_token", ["token"]),

  directoryUsers: defineTable({
    email: v.string(),
    name: v.optional(v.string()),
    photoId: v.optional(v.id("_storage")),
    photoEtag: v.optional(v.string()),
  }).index("by_email", ["email"]),

  syncState: defineTable({
    key: v.string(),
    at: v.number(),
    detail: v.optional(v.string()),
    lastSuccessAt: v.optional(v.number()),
  }).index("by_key", ["key"]),

  // One row: the years it is now, for queries, which shouldn't read the clock
  // (staffYear.ts).
  currentYears: defineTable({
    staffYear: v.number(),
    calendarYear: v.number(),
  }),

  yearSettings: defineTable({
    year: v.number(),
    budgetManagerEmail: v.optional(v.string()),
    praiseManagerEmails: v.optional(v.array(v.string())),
    directorEmail: v.optional(v.string()),
    directorApprovalThreshold: v.optional(v.number()),
    eventDirectorApprovalThreshold: v.optional(v.number()),
    rolloverCopiedFrom: v.optional(v.number()),
    rolloverCompletedAt: v.optional(v.number()),
  }).index("by_year", ["year"]),

  approverDelegations: defineTable({
    year: v.number(),
    fromEmail: v.string(),
    toEmail: v.string(),
    // Set while fromEmail is a new Director and no admin has confirmed the row yet: it does nothing until then.
    awaitingAdmin: v.optional(v.boolean()),
  })
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- listDelegations takes the first 500 in creation order; the longer index would pick by email once it hits the cap
    .index("by_year", ["year"])
    .index("by_year_and_to", ["year", "toEmail"])
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- delegatesForYear takes the first 500 in creation order; the longer index would pick by toEmail once it hits the cap
    .index("by_year_and_from", ["year", "fromEmail"])
    .index("by_year_and_from_and_to", ["year", "fromEmail", "toEmail"]),

  actingAs: defineTable({
    email: v.string(),
    persona: personaValidator,
  }).index("by_email", ["email"]),

  mentorships: defineTable({
    year: v.number(),
    menteeEmail: v.string(),
    mentorEmail: v.optional(v.string()),
    externalMentorId: v.optional(v.id("externalMentors")),
    updatedBy: v.string(),
    updatedAt: v.number(),
    legacyKey: v.optional(v.string()),
  })
    .index("by_year", ["year"])
    .index("by_menteeEmail_and_year", ["menteeEmail", "year"])
    .index("by_mentorEmail_and_year", ["mentorEmail", "year"])
    .index("by_externalMentorId", ["externalMentorId"]),

  externalMentors: defineTable({
    name: v.string(),
    nameKey: v.string(),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    notes: v.optional(v.string()),
    updatedBy: v.string(),
    updatedAt: v.number(),
    legacyKey: v.optional(v.string()),
  })
    .index("by_nameKey", ["nameKey"])
    .index("by_email", ["email"]),

  leavers: defineTable({
    year: v.number(),
    email: v.string(),
  })
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- the Leaving list and leaverEmailSet take the first 1,000 in creation order; the longer index would pick by email once it hits the cap
    .index("by_year", ["year"])
    .index("by_year_and_email", ["year", "email"]),

  savedBankAccounts: defineTable({
    email: v.string(),
    accountName: v.string(),
    bsb: v.string(),
    accountNumber: v.string(),
    lastUsedAt: v.number(),
    preferred: v.optional(v.boolean()),
  })
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- saved-account reads take the first 100 in creation order; the longer index would pick by BSB once it hits the cap
    .index("by_email", ["email"])
    .index("by_email_bsb_accountNumber", ["email", "bsb", "accountNumber"]),

  requestComments: defineTable({
    requestId: v.id("requests"),
    authorEmail: v.string(),
    body: v.string(),
  }).index("by_request", ["requestId"]),

  commentReactions: defineTable({
    commentId: v.id("requestComments"),
    userEmail: v.string(),
    emoji: v.string(),
  }).index("by_comment_user_emoji", ["commentId", "userEmail", "emoji"]),

  commentReads: defineTable({
    requestId: v.id("requests"),
    userEmail: v.string(),
    lastReadAt: v.number(),
  })
    .index("by_request_and_user", ["requestId", "userEmail"])
    .index("by_user", ["userEmail"]),

  requestEvents: defineTable({
    requestId: v.id("requests"),
    action: v.string(),
    step: v.optional(v.string()),
    actorEmail: v.string(),
    detail: v.optional(v.string()),
  })
    .index("by_request", ["requestId"])
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- reviewedHistory pages and the year probe range by_actor in creation order; by_actor_and_action orders by action first
    .index("by_actor", ["actorEmail"])
    .index("by_actor_and_action", ["actorEmail", "action"]),

  requests: defineTable({
    requesterEmail: v.string(),
    department: v.string(),
    description: v.string(),
    amount: v.number(),

    approvedByHOD: approvalStatus,
    approvedByBudgetManager: approvalStatus,
    approvedByDirector: v.optional(approvalStatus),
    approvedByFinanceHead: approvalStatus,

    declineReason: v.optional(v.string()),
    approvedTime: v.optional(v.number()),
    declinedTime: v.optional(v.number()),
    lastReminderAt: v.optional(v.number()),
    reminderCount: v.optional(v.number()),

    receipt: v.optional(
      v.object({
        totalAmount: v.number(),
        recipients: v.array(
          v.object({
            accountName: v.string(),
            bsb: v.string(),
            accountNumber: v.string(),
            amount: v.number(),
            attachments: v.optional(
              v.array(
                v.object({
                  storageId: v.id("_storage"),
                  name: v.string(),
                  deleted: v.optional(v.boolean()),
                }),
              ),
            ),
          }),
        ),
      }),
    ),
    paid: v.optional(v.boolean()),
    paidAmount: v.optional(v.number()),
    payComment: v.optional(v.string()),
    paidTime: v.optional(v.number()),
  })
    .index("by_requester", ["requesterEmail"])
    .index("by_department", ["department"])
    .index("by_paid", ["paid"]),

  notifications: defineTable({
    userEmail: v.string(),
    title: v.string(),
    body: v.string(),
    url: v.optional(v.string()),
    requestId: v.optional(v.id("requests")),
    designRequestId: v.optional(v.id("designRequests")),
    eventRequestId: v.optional(v.id("eventRequests")),
    announcementId: v.optional(v.id("announcements")),
    grievanceId: v.optional(v.id("grievances")),
    devotionalGroupId: v.optional(v.id("devotionalGroups")),
    reapGroupId: v.optional(v.id("reapGroups")),
    read: v.boolean(),
  })
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- the feed paginates newest first, which no longer index can give
    .index("by_user", ["userEmail"])
    .index("by_user_and_read", ["userEmail", "read"])
    .index("by_user_and_request_and_read", ["userEmail", "requestId", "read"])
    .index("by_user_and_designRequest_and_read", [
      "userEmail",
      "designRequestId",
      "read",
    ])
    .index("by_user_and_eventRequest_and_read", [
      "userEmail",
      "eventRequestId",
      "read",
    ])
    .index("by_user_and_announcement_and_read", [
      "userEmail",
      "announcementId",
      "read",
    ])
    .index("by_user_and_grievance_and_read", [
      "userEmail",
      "grievanceId",
      "read",
    ])
    .index("by_user_and_devotionalGroup_and_read", [
      "userEmail",
      "devotionalGroupId",
      "read",
    ])
    .index("by_user_and_reapGroup_and_read", ["userEmail", "reapGroupId", "read"])
    .index("by_announcement_and_read", ["announcementId", "read"])
    .index("by_request", ["requestId"])
    .index("by_grievance", ["grievanceId"])
    .index("by_devotionalGroup", ["devotionalGroupId"]),

  announcements: defineTable({
    senderEmail: v.string(),
    year: v.optional(v.number()),
    title: v.string(),
    message: v.string(),
    audience: audienceValidator,
    people: v.optional(v.array(v.string())),
    sendEmail: v.boolean(),
    emailWithoutApp: v.optional(v.boolean()),
    status: announcementStatusValidator,
    sendAt: v.number(),
    jobId: v.optional(v.id("_scheduled_functions")),
    sentAt: v.optional(v.number()),
    cancelledAt: v.optional(v.number()),
    cancelledBy: v.optional(v.string()),
    recipientCount: v.optional(v.number()),
    pushCount: v.optional(v.number()),
    emailCount: v.optional(v.number()),
  })
    .index("by_sender_and_status", ["senderEmail", "status"])
    .index("by_status_and_sendAt", ["status", "sendAt"]),

  designRequests: defineTable({
    year: v.number(),
    number: v.number(),
    requesterEmail: v.string(),
    submittedAt: v.number(),
    answers: designAnswersValidator,
    department: v.string(),
    dueDate: v.string(),
    title: v.string(),
    status: designStatusValidator,
    editedAt: v.optional(v.number()),
    decidedAt: v.optional(v.number()),
    decidedBy: v.optional(v.string()),
    declineReason: v.optional(v.string()),
    completedAt: v.optional(v.number()),
    completedBy: v.optional(v.string()),
    completionNote: v.optional(v.string()),
    cancelledAt: v.optional(v.number()),
    lastReminderAt: v.optional(v.number()),
    reminderCount: v.optional(v.number()),
    legacyKey: v.optional(v.string()),
  })
    .index("by_year_and_number", ["year", "number"])
    .index("by_requester_and_year", ["requesterEmail", "year"])
    .index("by_requester_and_status", ["requesterEmail", "status"])
    .index("by_status", ["status"]),

  designRequestEvents: defineTable({
    designRequestId: v.id("designRequests"),
    action: v.string(),
    actorEmail: v.string(),
    detail: v.optional(v.string()),
  }).index("by_designRequest", ["designRequestId"]),

  designRequestComments: defineTable({
    designRequestId: v.id("designRequests"),
    authorEmail: v.string(),
    body: v.string(),
    postedAt: v.number(),
    legacyKey: v.optional(v.string()),
  })
    .index("by_designRequest_and_postedAt", ["designRequestId", "postedAt"]),

  designRequestCommentReads: defineTable({
    designRequestId: v.id("designRequests"),
    userEmail: v.string(),
    lastReadAt: v.number(),
    // The newest unread comment the daily reminder has already mentioned.
    remindedAt: v.optional(v.number()),
  }).index("by_designRequest_and_user", ["designRequestId", "userEmail"]),

  eventRequests: defineTable({
    year: v.number(),
    number: v.number(),
    requesterEmail: v.string(),
    department: v.string(),
    submittedAt: v.number(),
    answers: designAnswersValidator,
    name: v.string(),
    startsAt: v.string(),
    endsAt: v.string(),
    location: v.string(),
    status: eventStatusValidator,
    editedAt: v.optional(v.number()),
    approvedAt: v.optional(v.number()),
    cancelledAt: v.optional(v.number()),
    cancelledBy: v.optional(v.string()),
    cancelNote: v.optional(v.string()),
    legacyKey: v.optional(v.string()),
    // What approving it put on the Calendar: an attendance event when it takes
    // attendance, otherwise a calendar event (see convex/eventRequestLinks.ts).
    attendanceEventId: v.optional(v.id("events")),
    calendarEntryId: v.optional(v.id("calendarEntries")),
  })
    .index("by_year_and_number", ["year", "number"])
    .index("by_requester_and_year", ["requesterEmail", "year"])
    .index("by_requester_and_status", ["requesterEmail", "status"])
    .index("by_department_and_year", ["department", "year"])
    .index("by_department_and_status", ["department", "status"])
    .index("by_status", ["status"]),

  eventSubForms: defineTable({
    eventRequestId: v.id("eventRequests"),
    kind: subFormKindValidator,
    status: subFormStatusValidator,
    step: v.optional(financeStepValidator),
    answers: v.optional(designAnswersValidator),
    risk: v.optional(riskDataValidator),
    finance: v.optional(financeDataValidator),
    updatedAt: v.optional(v.number()),
    submittedAt: v.optional(v.number()),
    submittedBy: v.optional(v.string()),
    directorApprovedAt: v.optional(v.number()),
    directorApprovedBy: v.optional(v.string()),
    decidedAt: v.optional(v.number()),
    decidedBy: v.optional(v.string()),
    changesReason: v.optional(v.string()),
    lastReminderAt: v.optional(v.number()),
    reminderCount: v.optional(v.number()),
    // The last reminder someone sent by hand to finish it (see eventSubForms.remind).
    nudgedAt: v.optional(v.number()),
    nudgedBy: v.optional(v.string()),
  })
    .index("by_eventRequest_and_kind", ["eventRequestId", "kind"])
    .index("by_submittedBy", ["submittedBy"]),

  eventRequestEvents: defineTable({
    eventRequestId: v.id("eventRequests"),
    form: v.optional(subFormKindValidator),
    action: v.string(),
    actorEmail: v.string(),
    detail: v.optional(v.string()),
  }).index("by_eventRequest", ["eventRequestId"]),

  eventRequestComments: defineTable({
    eventRequestId: v.id("eventRequests"),
    form: subFormKindValidator,
    authorEmail: v.string(),
    body: v.string(),
    postedAt: v.number(),
  }).index("by_eventRequest_and_form_and_postedAt", [
    "eventRequestId",
    "form",
    "postedAt",
  ]),

  eventRequestCommentReads: defineTable({
    eventRequestId: v.id("eventRequests"),
    form: subFormKindValidator,
    userEmail: v.string(),
    lastReadAt: v.number(),
    // The newest unread comment the daily reminder has already mentioned.
    remindedAt: v.optional(v.number()),
  }).index("by_eventRequest_and_form_and_user", [
    "eventRequestId",
    "form",
    "userEmail",
  ]),

  requestNudges: defineTable({
    requestId: v.id("requests"),
    nudgerEmail: v.string(),
    sentAt: v.number(),
  })
    .index("by_request", ["requestId"])
    .index("by_nudger_and_request", ["nudgerEmail", "requestId"]),

  events: defineTable({
    name: v.string(),
    dateStart: v.number(),
    dateEnd: v.number(),
    subgroups: v.array(v.string()),
    tagIds: v.optional(v.array(v.id("attendanceTags"))),
    weekly: v.optional(weeklyMarkValidator),
    // The approved event request this attendance event comes from.
    eventRequestId: v.optional(v.id("eventRequests")),
    checkIn: v.optional(
      v.object({
        token: v.string(),
        enabledAt: v.number(),
        enabledBy: v.string(),
      }),
    ),
  })
    .index("by_dateStart", ["dateStart"])
    .index("by_checkIn_token", ["checkIn.token"]),

  // One Google Calendar write at a time per event or entry (convex/googleCalendar.ts).
  googleSyncLocks: defineTable({
    targetId: v.string(),
    owner: v.string(),
    lockedUntil: v.number(),
    pending: v.boolean(),
  }).index("by_targetId", ["targetId"]),

  // Calendar entries that don't take attendance; attendance events show on the calendar too.
  calendarEntries: defineTable({
    ...entryFields,
    subgroups: v.optional(v.array(v.string())),
    createdBy: v.string(),
    // The approved event request this calendar event comes from.
    eventRequestId: v.optional(v.id("eventRequests")),
  }).index("by_dateStart", ["dateStart"]),

  calendarAuditLog: defineTable({
    actorEmail: v.string(),
    action: calendarAuditActionValidator,
    entryId: v.id("calendarEntries"),
    name: v.string(),
    when: v.string(),
    changes: v.optional(v.array(entryChangeValidator)),
    eventId: v.optional(v.id("events")),
  }),

  // The TWIGs and PPNs among the events, so the Insights tab needn't read every event to find them (sowEvents.ts).
  sowEvents: defineTable({
    eventId: v.id("events"),
    mode: v.union(v.literal("twig"), v.literal("ppn")),
    dateStart: v.number(),
  })
    .index("by_eventId", ["eventId"])
    .index("by_mode_and_dateStart", ["mode", "dateStart"]),

  eventAttendanceCounts: defineTable({
    eventId: v.id("events"),
    count: v.number(),
  }).index("by_eventId", ["eventId"]),

  checkInRequests: defineTable({
    eventId: v.id("events"),
    clientKey: v.string(),
    name: v.string(),
    campus: v.optional(v.string()),
    yearLevel: v.optional(v.string()),
    forSomeoneElse: v.optional(v.boolean()),
    memberId: v.optional(v.id("attendanceMembers")),
    attendanceId: v.optional(v.id("attendance")),
    sameNameCount: v.optional(v.number()),
    status: v.union(
      v.literal("pending"),
      v.literal("confirmed"),
      v.literal("dismissed"),
    ),
    requestedAt: v.number(),
    decidedAt: v.optional(v.number()),
    decidedBy: v.optional(v.string()),
  })
    .index("by_event_and_status", ["eventId", "status"])
    .index("by_event_and_clientKey_and_name", ["eventId", "clientKey", "name"])
    .index("by_clientKey_and_status_and_forSomeoneElse", [
      "clientKey",
      "status",
      "forSomeoneElse",
    ])
    .index("by_memberId", ["memberId"]),

  attendanceAuditLog: defineTable({
    actorEmail: v.string(),
    entityType: v.union(
      v.literal("event"),
      v.literal("member"),
      v.literal("tag"),
      v.literal("metadata"),
      v.literal("attendance"),
    ),
    action: v.string(),
    summary: v.string(),
    eventId: v.optional(v.id("events")),
    memberId: v.optional(v.id("attendanceMembers")),
    subjectEmail: v.optional(v.string()),
    detail: v.optional(v.string()),
  })
    .index("by_event", ["eventId"])
    .index("by_actor", ["actorEmail"])
    .index("by_member_and_action", ["memberId", "action"]),

  attendanceTags: defineTable({
    name: v.string(),
    colour: v.optional(v.string()),
    subgroups: v.optional(v.array(v.string())),
    list: v.optional(v.union(v.literal("weeklies"), v.literal("events"))),
  }),

  attendanceMetadata: defineTable({
    key: v.string(),
    type: v.union(v.literal("select"), v.literal("input")),
    order: v.number(),
    values: v.optional(v.record(v.string(), v.string())),
    subgroup: v.optional(v.string()),
    lockedValues: v.optional(v.array(v.string())),
  }),

  attendanceMembers: defineTable({
    name: v.string(),
    email: v.optional(v.string()),
    metadata: v.optional(v.record(v.string(), v.string())),
    churchId: v.optional(v.id("churches")),
    alumniYear: v.optional(v.number()),
    notesArriving: v.optional(v.boolean()),
  })
    .index("by_email", ["email"])
    .index("by_name", ["name"])
    .index("by_churchId", ["churchId"])
    .searchIndex("search_name", { searchField: "name" }),

  attendanceMemberCount: defineTable({
    count: v.number(),
    countedAt: v.number(),
  }),

  mergeSuggestionDismissals: defineTable({
    staffEmail: v.string(),
    memberId: v.id("attendanceMembers"),
    dismissedBy: v.string(),
    dismissedAt: v.number(),
  }).index("by_staff_and_member", ["staffEmail", "memberId"]),

  memberPairSuggestions: defineTable({
    memberA: v.id("attendanceMembers"),
    memberB: v.id("attendanceMembers"),
    status: v.union(v.literal("open"), v.literal("dismissed")),
    builtAt: v.number(),
    statsA: v.optional(
      v.object({
        signIns: v.number(),
        lastSignIn: v.union(v.number(), v.null()),
      }),
    ),
    statsB: v.optional(
      v.object({
        signIns: v.number(),
        lastSignIn: v.union(v.number(), v.null()),
      }),
    ),
    dismissedBy: v.optional(v.string()),
    dismissedAt: v.optional(v.number()),
  })
    .index("by_members", ["memberA", "memberB"])
    .index("by_status_and_builtAt", ["status", "builtAt"]),

  attendance: defineTable({
    eventId: v.id("events"),
    memberId: v.id("attendanceMembers"),
    signInTime: v.number(),
    addedAt: v.optional(v.number()),
    notes: v.optional(v.string()),
    selfCheckIn: v.optional(v.boolean()),
  })
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- the Insights builds take the first 2,000 and 5,000 sign-ins in creation order; the longer index would pick by member once it hits the cap
    .index("by_event", ["eventId"])
    .index("by_event_and_member", ["eventId", "memberId"])
    .index("by_member", ["memberId"]),

  // People signed in to one event by name only, e.g. someone's parents. They
  // count toward that event's headcount but aren't attendance members, so they
  // never show in member lists, search or member stats.
  eventGuests: defineTable({
    eventId: v.id("events"),
    name: v.string(),
    addedAt: v.number(),
    addedBy: v.string(),
  }).index("by_event", ["eventId"]),

  grievances: defineTable({
    ref: v.string(),
    // The staff year it's listed under; open ones move to the new year on 1 October.
    year: v.number(),
    submittedAt: v.number(),
    accountEmail: v.optional(v.string()),
    // Whose it is, whatever their email is by now. Unset on one sent signed out, and on one from before this field until
    // its account next signs in; accountEmail says whose those are.
    raisedBy: v.optional(v.id("users")),
    // In-app updates waiting for a sign-in when it is certain whose they are.
    keptUpdates: v.optional(v.array(v.string())),
    ...grievanceFields,
    status: grievanceStatusValidator,
    assigneeEmail: v.optional(v.string()),
    inProgressAt: v.optional(v.number()),
    closedAt: v.optional(v.number()),
    closedBy: v.optional(v.string()),
    closingNote: v.optional(v.string()),
  })
    .index("by_year", ["year"])
    .index("by_status_and_year", ["status", "year"])
    .index("by_accountEmail_and_raisedBy", ["accountEmail", "raisedBy"])
    .index("by_raisedBy_and_accountEmail", ["raisedBy", "accountEmail"])
    .index("by_raisedBy_and_keptUpdates", ["raisedBy", "keptUpdates"])
    .index("by_assigneeEmail_and_status", ["assigneeEmail", "status"]),

  studies: defineTable({
    title: v.string(),
    summary: v.string(),
    status: studyStatusValidator,
    tagIds: v.array(v.id("studyTags")),
    partCount: v.number(),
    questionCount: v.number(),
    revision: v.number(),
    publishedAt: v.optional(v.number()),
    updatedBy: v.string(),
    updatedAt: v.number(),
  }).index("by_status", ["status"]),

  studyContents: defineTable({
    studyId: v.id("studies"),
    parts: v.array(studyPartValidator),
  }).index("by_studyId", ["studyId"]),

  studyFiles: defineTable({
    studyId: v.id("studies"),
    storageId: v.id("_storage"),
    saved: v.boolean(),
  })
    .index("by_studyId_and_saved", ["studyId", "saved"])
    .index("by_saved", ["saved"])
    .index("by_storageId", ["storageId"]),

  studyTags: defineTable({
    name: v.string(),
    nameKey: v.string(),
  }).index("by_nameKey", ["nameKey"]),

  reapGroups: defineTable({
    name: v.string(),
    campus: v.optional(v.string()),
    studyId: v.optional(v.id("studies")),
    pastStudyIds: v.array(v.id("studies")),
    linkToken: v.optional(v.string()),
    endedAt: v.optional(v.number()),
  })
    .index("by_linkToken", ["linkToken"])
    .index("by_campus", ["campus"]),

  reapGroupPeople: defineTable({
    groupId: v.id("reapGroups"),
    memberId: v.id("attendanceMembers"),
    status: v.union(v.literal("invited"), v.literal("in")),
    isLeader: v.boolean(),
    invitedBy: v.optional(v.id("attendanceMembers")),
  })
    .index("by_groupId_and_memberId", ["groupId", "memberId"])
    .index("by_groupId_and_status", ["groupId", "status"])
    .index("by_memberId", ["memberId"]),

  studyNotes: defineTable({
    groupId: v.id("reapGroups"),
    memberId: v.id("attendanceMembers"),
    userId: v.id("users"),
    studyId: v.id("studies"),
    partId: v.string(),
    questionId: v.string(),
    question: v.string(),
    text: v.string(),
    shared: v.boolean(),
    fromMerge: v.boolean(),
  })
    .index("by_groupId_and_studyId_and_memberId_and_fromMerge_and_questionId", ["groupId", "studyId", "memberId", "fromMerge", "questionId"])
    .index("by_groupId_and_studyId_and_shared_and_questionId", ["groupId", "studyId", "shared", "questionId"])
    .index("by_memberId", ["memberId"])
    .index("by_userId", ["userId"]),

  reapMeetings: defineTable({
    groupId: v.id("reapGroups"),
    date: v.string(),
    covered: v.optional(v.object({ studyId: v.id("studies"), partId: v.string(), part: v.string() })),
    came: v.number(),
  }).index("by_groupId_and_date", ["groupId", "date"]),

  reapMeetingPeople: defineTable({
    meetingId: v.id("reapMeetings"),
    groupId: v.id("reapGroups"),
    memberId: v.id("attendanceMembers"),
  })
    .index("by_meetingId_and_memberId", ["meetingId", "memberId"])
    .index("by_memberId_and_groupId", ["memberId", "groupId"]),

  teamJobs: defineTable({
    year: v.number(),
    job: v.union(...TEAM_JOBS.map((job) => v.literal(job))),
    department: v.string(),
  }).index("by_year_and_job", ["year", "job"]),

  admins: defineTable({
    email: v.string(),
    addedBy: v.string(),
    addedAt: v.number(),
  }).index("by_email", ["email"]),

  grievanceSettings: defineTable({
    departments: v.array(v.string()),
    categories: v.array(v.string()),
  }),

  grievanceEvents: defineTable({
    grievanceId: v.id("grievances"),
    action: v.string(),
    actorEmail: v.string(),
    detail: v.optional(v.string()),
  }).index("by_grievance", ["grievanceId"]),

  // A campus leader asking to miss a TWIG; the HR division decides.
  // docs/sow-insights.md, "Absences".
  twigAbsences: defineTable({
    requesterEmail: v.string(),
    // The staff year of `day`, for HR's list.
    staffYear: v.number(),
    // The Sydney day of the TWIG, "2027-02-01". A request made before the
    // TWIG event exists attaches to any TWIG on that day.
    day: v.string(),
    eventId: v.optional(v.id("events")),
    reason: v.string(),
    status: v.union(v.literal("PENDING"), v.literal("APPROVED"), v.literal("DECLINED")),
    decidedBy: v.optional(v.string()),
    decidedAt: v.optional(v.number()),
    note: v.optional(v.string()),
  })
    .index("by_requesterEmail_and_day", ["requesterEmail", "day"])
    .index("by_day", ["day"])
    .index("by_eventId", ["eventId"])
    .index("by_staffYear_and_status", ["staffYear", "status"]),

  grievanceRateLimit: defineTable({
    fromEmail: v.string(),
    signedIn: v.boolean(),
    submittedAt: v.number(),
  })
    .index("by_email_and_time", ["fromEmail", "submittedAt"])
    .index("by_signedIn_and_time", ["signedIn", "submittedAt"])
    .index("by_time", ["submittedAt"]),

  contactRateLimit: defineTable({
    fromEmail: v.string(),
    submittedAt: v.number(),
  })
    .index("by_email_and_time", ["fromEmail", "submittedAt"])
    .index("by_time", ["submittedAt"]),

  appErrors: defineTable({
    fingerprint: v.string(),
    message: v.string(),
    stack: v.optional(v.string()),
    route: v.optional(v.string()),
    platform: v.string(),
    version: v.optional(v.string()),
    lastEmail: v.optional(v.string()),
    count: v.number(),
    firstAt: v.number(),
    lastAt: v.number(),
  })
    .index("by_fingerprint", ["fingerprint"])
    .index("by_lastAt", ["lastAt"]),

  attendanceMetricsSnapshots: defineTable({
    subgroup: v.string(),
    rangeWeeks: v.number(),
    includeCollaborative: v.boolean(),
    staffYear: v.number(),
    computedAt: v.number(),
    data: metricsDataValidator,
  }).index("by_subgroup_range_year", [
    "subgroup",
    "rangeWeeks",
    "includeCollaborative",
    "staffYear",
  ]),

  rosterHistorySnapshots: defineTable({
    year: v.number(),
    builtAt: v.number(),
    fullAt: v.optional(v.number()),
    events: v.array(
      v.object({
        eventId: v.id("events"),
        dateStart: v.number(),
        tagIds: v.array(v.string()),
        subgroups: v.array(v.string()),
        weekly: v.optional(v.boolean()),
        count: v.optional(v.number()),
      }),
    ),
    members: v.optional(
      v.array(
        v.object({
          memberId: v.id("attendanceMembers"),
          events: v.array(v.number()),
        }),
      ),
    ),
    memberIds: v.optional(v.array(v.id("attendanceMembers"))),
    memberEvents: v.optional(v.array(v.string())),
  }).index("by_year", ["year"]),

  rollCallOrders: defineTable({
    eventId: v.id("events"),
    inputKey: v.string(),
    builtAt: v.number(),
    memberIds: v.array(v.id("attendanceMembers")),
    scores: v.array(v.number()),
  }).index("by_eventId", ["eventId"]),

  staffTrendsSnapshots: defineTable({
    staffYear: v.number(),
    trends: staffTrendsValidator,
  }),

  campusAttendanceSnapshots: defineTable({
    computedAt: v.number(),
    years: v.array(v.number()),
    campuses: v.array(
      v.object({ campus: v.string(), averages: v.array(v.number()) }),
    ),
  }),

  weeklyInsightsSettings: defineTable({
    ...weeklySettingsFields,
    version: v.number(),
  }),

  weeklyTermFacts: defineTable(termFactsFields).index(
    "by_subgroup_and_termKey",
    ["subgroup", "termKey"],
  ),

  weeklyInsightViews: defineTable({
    subgroup: v.string(),
    periodKey: v.string(),
    computedAt: v.number(),
    blocks: v.array(weeklyBlockValidator),
  }).index("by_subgroup_and_periodKey", ["subgroup", "periodKey"]),

  weeklyInsightIndex: defineTable({
    subgroup: v.string(),
    computedAt: v.number(),
    periods: v.array(
      v.object({
        key: v.string(),
        label: v.string(),
        group: v.optional(v.string()),
        short: v.optional(v.string()),
        kind: v.optional(v.union(v.literal("term"), v.literal("year"))),
        slot: v.optional(v.number()),
      }),
    ),
    currentKey: v.union(v.string(), v.null()),
    weeklies: v.array(
      v.object({ at: v.number(), count: v.number(), joint: v.boolean() }),
    ),
    settingsVersion: v.number(),
    viewVersion: v.optional(v.number()),
    auditSeen: v.number(),
    eventsSeen: v.number(),
    nextCompareAt: v.number(),
  }).index("by_subgroup", ["subgroup"]),

  weeklyCategories: defineTable({
    subgroup: v.string(),
    termKey: v.string(),
    people: v.array(personCategoryValidator),
  }).index("by_subgroup", ["subgroup"]),

  weeklyCategoryPeople: defineTable({
    subgroup: v.string(),
    key: v.string(),
    category: weeklyCategoryValidator,
  })
    .index("by_key", ["key"])
    .index("by_subgroup", ["subgroup"]),

  homeTabs: defineTable({
    key: v.string(),
    blocks: v.union(v.array(homeBlockValidator), v.null()),
    revision: v.number(),
    updatedAt: v.number(),
    updatedBy: v.string(),
  }).index("by_key", ["key"]),

  // A song request from any signed-in member, to be approved or declined by a Praise Manager.
  musicRequests: defineTable({
    albumArtUrl: v.optional(v.string()),
    requesterEmail: v.string(),
    title: v.string(),
    artist: v.string(),
    link: v.string(),
    isrc: v.optional(v.string()),

    // Normalized values for duplicate detection
    spotifyTrackId: v.optional(v.string()),
    youtubeVideoId: v.optional(v.string()),
    normalizedSongKey: v.optional(v.string()),

    status: approvalStatus,
    reviewedByEmail: v.optional(v.string()),
    reviewedTime: v.optional(v.number()),
    requestComment: v.optional(v.string()),
    declineComment: v.optional(v.string()),

    titleSort: v.optional(v.string()),
    artistSort: v.optional(v.string()),
    searchText: v.optional(v.string()),
    releaseDate: v.optional(v.string()),
  })
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- "My requests" paginates newest first; by_requester_and_status would group by status
    .index("by_requester", ["requesterEmail"])
    .index("by_requester_and_status", ["requesterEmail", "status"])
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- the review, declined and approved lists paginate newest first
    .index("by_status", ["status"])
    .index("by_status_and_reviewed_time", ["status", "reviewedTime"])
    .index("by_status_and_release_date", ["status", "releaseDate"])
    .index("by_status_and_title_sort", ["status", "titleSort"])
    .index("by_status_and_artist_sort", ["status", "artistSort"])
    .index("by_spotify_track_id", ["spotifyTrackId"])
    .index("by_youtube_video_id", ["youtubeVideoId"])
    .index("by_isrc", ["isrc"])
    .index("by_normalized_song_key", ["normalizedSongKey"])
    .searchIndex("search_songs", { searchField: "searchText", filterFields: ["status"] }),

  spotifyAppTokens: defineTable({
    encryptedAccessToken: v.string(),
    expiresAt: v.number(),
  }),

  spotifySearchUsage: defineTable({
    userKey: v.string(),
    windowStart: v.number(),
    count: v.number(),
  }).index("by_userKey", ["userKey"]),

  // A Spotify connection for a user, to view their requested playlists for the Praise List.
  spotifyConnections: defineTable({
    userId: v.id("users"),
    encryptedAccessToken: v.string(),
    encryptedRefreshToken: v.string(),
    expiresAt: v.number(),
    connectedAt: v.number(),
    updatedAt: v.number(),
  }).index("by_userId", ["userId"]),
});

import { describe, expect, test } from "vitest";
import { TableNames } from "./_generated/dataModel";
import schema from "./schema";

// What deleting an account (`wipe` in account.ts) does with each table, as the code stands.
//
// A new table doesn't typecheck until it has a line here, and a table that's gone doesn't until its line goes. Four
// tables with a person's email were added without one and stayed behind after a deletion until #1039 and #1042:
// plainsProfiles, guessDecks, guessDeckReports and worldReports.
//
// Say what the code does, not what it should do. A new `stays` is the reviewer's cue to ask whether it may.

// Rows kept by email (deleteByEmail) go with the last account on that email: while another has it, they stay, except
// push tokens, and a place in a dungeon run that is the deleted account's.

/** The wipe deletes the person's rows, or rewrites them so they lead to no one. */
const wiped = (how = "") => ({ fate: "wiped", how }) as const;
/** The wipe doesn't touch it, and the rows that hold the person go another way: say which. */
const leaves = (how: string) => ({ fate: "leaves", how }) as const;
/** Nothing deletes it: say what of the person stays. */
const stays = (what: string) => ({ fate: "stays", how: what }) as const;
/** Nothing in it is kept by a person's account, email or name. */
const none = (how = "") => ({ fate: "none", how }) as const;

type Fate = ReturnType<typeof wiped | typeof leaves | typeof stays | typeof none>;

const byMember = "kept by attendance member, not by account";
const seatInPlay = "during a hand a bot takes the seat (giveUpSeatOf)";
const withMembership = "goes with their place in the World (removeMember)";

const ON_ACCOUNT_DELETION = {
  // Sign-in.
  users: wiped(),
  authAccounts: wiped(),
  authSessions: wiped(),
  authRefreshTokens: wiped("purgeRefreshTokens, a batch at a time"),
  authVerificationCodes: wiped(),
  authVerifiers: none("the sign-in library's: a session id and a signature"),
  authRateLimits: stays("the sign-in library's count of failed sign-in codes, kept by what was typed to sign in"),
  appInstalls: wiped(),
  lastSeen: wiped(),
  appPresence: wiped(),
  pushTokens: wiped(),
  actingAs: wiped(),
  savedBankAccounts: wiped(),
  notifications: wiped(
    "all of them for an account outside the organisation; a staff account's stay, except those about a grievance it raised"
  ),
  spotifyConnections: wiped(),
  spotifySearchUsage: wiped(),

  // The World.
  worldRooms: wiped("their home's room; its guests go back to the Garden (removeFromWorld)"),
  worldMembers: wiped("removeFromWorld"),
  worldState: wiped(withMembership),
  worldPresence: wiped(withMembership),
  worldPings: wiped(withMembership),
  worldDuels: none("member ids only"),
  worldBalls: none(),
  worldThrottle: wiped(),
  worldChat: leaves(
    "their lines keep their email and name, and lines they heard at a home, or guests said at theirs while they were out, keep their email, until purgeOldChat deletes them, CHAT_KEEP_MS (7 days) after"
  ),
  worldLooks: wiped(),
  worldBlocks: wiped("the blocks they made and the blocks made of them"),
  worldNotices: stays("a notice keeps its author's email and name"),
  worldVisitors: wiped(),
  worldPoked: wiped(),
  worldReports: wiped("the email becomes a random tag (forgetReportsOf); the name and the chat lines stay for leaders"),
  worldPokes: wiped(),
  worldInvites: wiped(),
  worldKnocks: wiped(),
  worldHomes: wiped(),
  worldFarms: wiped(),
  worldBuildings: wiped(),
  worldAnimals: wiped(),
  worldFeeders: wiped(),
  worldPlants: wiped(),
  worldWaterers: wiped(),
  worldWallets: wiped(),
  coinLedger: wiped(),
  worldVersus: wiped(),
  worldMeta: none(),
  oneOffRuns: none(),

  // The Café and mahjong.
  cafeChallenges: leaves("deleted when answered, or by the sweep once expiresAt has passed"),
  cafeQuiet: leaves("a pair of emails, deleted CAFE_QUIET_MS after"),
  cafeGames: leaves("a live game is ended by the wipe (endLiveGameOf); `clear` deletes it CAFE_KEEP_MS after it ends"),
  cafeBoards: none("goes with its game"),
  cafeWatchers: leaves("dropped when they leave the World (dropWatchesOf), which the wipe makes them do"),
  cafeRecords: wiped(),
  cafeVersus: wiped(),
  mahjongTables: leaves(`their email and name go as they leave the World (mahjongMoved); ${seatInPlay}`),
  mahjongPlayers: leaves(`their row goes as they leave the World (mahjongMoved); ${seatInPlay}`),
  mahjongHands: none("goes with its table"),

  // The Plains.
  plainsProfiles: wiped(),
  plainsParties: leaves("it keeps its leader's user id until they drop out: then the lead passes on, or the party ends (leaveParty)"),
  plainsPartyMembers: leaves(
    "dropGone removes them PARTY_RECONNECT_MS after they leave the World; while another account has the email, the wipe takes the deleted account's out at once (leavePartyOf)"
  ),
  plainsDungeonRuns: leaves(
    "it keeps its leader's user id, and the name of whoever it was called off over, until its last member leaves or `clear` deletes it: 12 s after it's called off, an hour after it starts"
  ),
  plainsDungeonMembers: wiped(
    "removeFromWorld takes them out of their run (leaveRun), and a run left empty is deleted; while another account has the email, only the deleted account's place goes, and the World presence on the email moves out to the door (leaveRunOf)"
  ),

  // Games.
  gameScores: wiped(),
  golfRounds: wiped(),
  gamePlayers: wiped(),
  gamePlayerBeats: wiped(),
  guessDecks: wiped(
    "a Guest's decks, and a Leader's public ones (forgetDecksOf); a Leader's hidden or taken-down deck stays for admins, with its owner's email and name"
  ),
  guessDeckWords: wiped("with its deck, and they stay when it does"),
  guessDeckReports: wiped("the reports they sent, and the reports of a deck that is deleted"),

  // Devotionals.
  devotionals: wiped(),
  devotionalGroups: wiped("the groups they own, with everything in them (deleteGroupData)"),
  devotionalGroupMembers: wiped(),
  devotionalGroupPassages: none(),
  devotionalSharingSettings: wiped(),
  devotionalReminderLogs: wiped(),

  // Music.
  musicRequests: stays("a song request keeps its requester's email, and the email of who reviewed it"),
  spotifyAppTokens: none(),

  // The organisation's own records. The wipe leaves all of them.
  staffProfiles: stays("the profile, with its email and name; the wipe only unlinks it from the account"),
  directoryUsers: stays("the copy of the Google directory: email, name and photo"),
  admins: stays("the admin's email"),
  divisions: stays("the head's email"),
  departments: stays("the head's email"),
  universities: none(),
  roles: none(),
  teamJobs: none(),
  yearSettings: stays("the emails of the Budget Manager, the Praise Managers and the Director"),
  approverDelegations: stays("both emails"),
  mentorships: stays("the mentee's and the mentor's emails"),
  externalMentors: stays("a mentor's name, email and phone"),
  leavers: stays("the email"),
  churches: stays("the email of who added it and of who last changed it"),
  homeTabs: stays("the email of who last changed it"),
  studies: stays("the email of who last changed it"),
  studyContents: none(),
  studyTags: none(),
  studyFiles: none(),
  reapGroups: none(),
  reapGroupPeople: none(byMember),
  reapMeetings: none(),
  reapMeetingPeople: none(byMember),
  studyNotes: wiped("the ones that account last wrote; the member's place in the group stays"),
  requests: stays("the requester's email"),
  requestComments: stays("the author's email"),
  commentReactions: stays("the email"),
  commentReads: stays("the email"),
  requestEvents: stays("the email of who acted"),
  requestNudges: stays("the email of who nudged"),
  announcements: stays("the sender's email and the people it went to"),
  designRequests: stays("the requester's email"),
  designRequestEvents: stays("the email of who acted"),
  designRequestComments: stays("the author's email"),
  designRequestCommentReads: stays("the email"),
  eventRequests: stays("the requester's email"),
  eventSubForms: stays("the emails of who submitted, approved and decided"),
  eventRequestEvents: stays("the email of who acted"),
  eventRequestComments: stays("the author's email"),
  eventRequestCommentReads: stays("the email"),
  grievances: wiped(
    "the ones their account raised; one they look after stays with their email, and so does one sent signed out"
  ),
  grievanceEvents: wiped("with the grievance; on someone else's, the email of who acted stays"),
  grievanceSettings: none(),
  grievanceRateLimit: leaves("the sender's email, deleted by a later submission once it is stale"),
  contactRateLimit: leaves("the sender's email, deleted by a later submission once it is stale"),
  twigAbsences: stays("the requester's email and who decided"),
  appErrors: leaves("the email of the last person to hit the error; purgeOld deletes a row 30 days after"),

  // Attendance and the calendar: kept by member, with the staff who acted named by email.
  attendanceMembers: stays("the member, with their name and email"),
  attendance: none(byMember),
  attendanceAuditLog: stays("the email of who acted, and of the member it was about"),
  attendanceTags: none(),
  attendanceMetadata: none(),
  attendanceMemberCount: none(),
  attendanceMetricsSnapshots: stays("the names, and photo links, in its follow-up list"),
  checkInRequests: stays("the name they gave, and the email of who decided"),
  mergeSuggestionDismissals: stays("the staff email, and who dismissed it"),
  memberPairSuggestions: stays("the email of who dismissed it"),
  eventGuests: stays("the guest's name, and the email of who added them"),
  events: stays("the email of who turned on self check-in, until it is turned off"),
  eventAttendanceCounts: none(),
  sowEvents: none(),
  calendarEntries: stays("the email of who made it"),
  calendarAuditLog: stays("the email of who acted"),
  googleSyncLocks: none("the owner is a run's own id"),
  rosterHistorySnapshots: none(byMember),
  rollCallOrders: none(byMember),
  staffTrendsSnapshots: none(byMember),
  campusAttendanceSnapshots: none(byMember),
  weeklyInsightsSettings: none(),
  weeklyTermFacts: none(byMember),
  weeklyInsightViews: stays("the names, and photo links, in its lists of people"),
  weeklyInsightIndex: none(byMember),
  weeklyCategories: none(byMember),
  weeklyCategoryPeople: none(byMember),

  // Settings and sync.
  appUpdatePolicy: none(),
  currentYears: none("the staff and calendar years"),
  syncState: none(),
} satisfies Record<TableNames, Fate>;

describe("what deleting an account does with each table", () => {
  test("every table in the schema has a line, and no line is for a table that's gone", () => {
    expect(Object.keys(ON_ACCOUNT_DELETION).sort()).toEqual(Object.keys(schema.tables).sort());
  });

  test("a table the wipe leaves says what stays or how it goes", () => {
    const silent = Object.entries(ON_ACCOUNT_DELETION)
      .filter(([, { fate, how }]) => (fate === "stays" || fate === "leaves") && how.trim() === "")
      .map(([table]) => table);
    expect(silent).toEqual([]);
  });
});

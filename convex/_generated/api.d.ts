/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as account from "../account.js";
import type * as actingAs from "../actingAs.js";
import type * as actingAsData from "../actingAsData.js";
import type * as admin from "../admin.js";
import type * as admins from "../admins.js";
import type * as animals from "../animals.js";
import type * as announcementData from "../announcementData.js";
import type * as announcements from "../announcements.js";
import type * as appErrors from "../appErrors.js";
import type * as appInstalls from "../appInstalls.js";
import type * as appleIdentity from "../appleIdentity.js";
import type * as appleRevoke from "../appleRevoke.js";
import type * as attendance from "../attendance.js";
import type * as attendanceAudit from "../attendanceAudit.js";
import type * as attendanceCounts from "../attendanceCounts.js";
import type * as attendanceExport from "../attendanceExport.js";
import type * as attendanceMembers from "../attendanceMembers.js";
import type * as attendanceMetadata from "../attendanceMetadata.js";
import type * as attendanceMetrics from "../attendanceMetrics.js";
import type * as attendanceTags from "../attendanceTags.js";
import type * as auth from "../auth.js";
import type * as avatars from "../avatars.js";
import type * as bankAccounts from "../bankAccounts.js";
import type * as cafeGames from "../cafeGames.js";
import type * as cafeGamesData from "../cafeGamesData.js";
import type * as calendar from "../calendar.js";
import type * as calendarAudit from "../calendarAudit.js";
import type * as calendarData from "../calendarData.js";
import type * as categoryPeople from "../categoryPeople.js";
import type * as checkIn from "../checkIn.js";
import type * as checkInBackfill from "../checkInBackfill.js";
import type * as churches from "../churches.js";
import type * as cleanup from "../cleanup.js";
import type * as coins from "../coins.js";
import type * as coinsBackfill from "../coinsBackfill.js";
import type * as coinsGift from "../coinsGift.js";
import type * as comments from "../comments.js";
import type * as contact from "../contact.js";
import type * as crons from "../crons.js";
import type * as designRequestComments from "../designRequestComments.js";
import type * as designRequestData from "../designRequestData.js";
import type * as designRequestForm from "../designRequestForm.js";
import type * as designRequests from "../designRequests.js";
import type * as devotionalGroupData from "../devotionalGroupData.js";
import type * as devotionalGroupPassages from "../devotionalGroupPassages.js";
import type * as devotionalGroups from "../devotionalGroups.js";
import type * as devotionals from "../devotionals.js";
import type * as directory from "../directory.js";
import type * as directorySync from "../directorySync.js";
import type * as emails from "../emails.js";
import type * as environment from "../environment.js";
import type * as eventGuests from "../eventGuests.js";
import type * as eventRequestAccess from "../eventRequestAccess.js";
import type * as eventRequestComments from "../eventRequestComments.js";
import type * as eventRequestData from "../eventRequestData.js";
import type * as eventRequestForm from "../eventRequestForm.js";
import type * as eventRequestLinks from "../eventRequestLinks.js";
import type * as eventRequests from "../eventRequests.js";
import type * as eventSubForms from "../eventSubForms.js";
import type * as events from "../events.js";
import type * as farm from "../farm.js";
import type * as farmData from "../farmData.js";
import type * as gameCharacters from "../gameCharacters.js";
import type * as gamePlayers from "../gamePlayers.js";
import type * as gameScoreData from "../gameScoreData.js";
import type * as gameScores from "../gameScores.js";
import type * as generalMetrics from "../generalMetrics.js";
import type * as golf from "../golf.js";
import type * as googleAuth from "../googleAuth.js";
import type * as googleCalendar from "../googleCalendar.js";
import type * as googleIdentity from "../googleIdentity.js";
import type * as grievanceData from "../grievanceData.js";
import type * as grievances from "../grievances.js";
import type * as guessDecks from "../guessDecks.js";
import type * as history from "../history.js";
import type * as homeContent from "../homeContent.js";
import type * as homeData from "../homeData.js";
import type * as http from "../http.js";
import type * as mahjong from "../mahjong.js";
import type * as mahjongData from "../mahjongData.js";
import type * as memberAccounts from "../memberAccounts.js";
import type * as memberCount from "../memberCount.js";
import type * as memberPairSuggestions from "../memberPairSuggestions.js";
import type * as memberProfile from "../memberProfile.js";
import type * as memberRoles from "../memberRoles.js";
import type * as mentoring from "../mentoring.js";
import type * as mergeSuggestions from "../mergeSuggestions.js";
import type * as metricsData from "../metricsData.js";
import type * as model from "../model.js";
import type * as musicReleaseDates from "../musicReleaseDates.js";
import type * as musicRequests from "../musicRequests.js";
import type * as notifications from "../notifications.js";
import type * as orgSearch from "../orgSearch.js";
import type * as pagination from "../pagination.js";
import type * as photo from "../photo.js";
import type * as plains from "../plains.js";
import type * as plainsCombatData from "../plainsCombatData.js";
import type * as plainsDungeon from "../plainsDungeon.js";
import type * as plainsHudData from "../plainsHudData.js";
import type * as plainsParty from "../plainsParty.js";
import type * as plainsRest from "../plainsRest.js";
import type * as plainsServer from "../plainsServer.js";
import type * as presence from "../presence.js";
import type * as profile from "../profile.js";
import type * as push from "../push.js";
import type * as reapAdmin from "../reapAdmin.js";
import type * as reapGroupPeople from "../reapGroupPeople.js";
import type * as reapGroups from "../reapGroups.js";
import type * as reapMeetingPeople from "../reapMeetingPeople.js";
import type * as reapMeetings from "../reapMeetings.js";
import type * as reminders from "../reminders.js";
import type * as requests from "../requests.js";
import type * as rollCallOrder from "../rollCallOrder.js";
import type * as rosterHistory from "../rosterHistory.js";
import type * as shared_musicLinks from "../shared/musicLinks.js";
import type * as shared_signInRedirect from "../shared/signInRedirect.js";
import type * as shared_youtube from "../shared/youtube.js";
import type * as sowEvents from "../sowEvents.js";
import type * as sowInsights from "../sowInsights.js";
import type * as spotify from "../spotify.js";
import type * as spotifyConnections from "../spotifyConnections.js";
import type * as spotifyCrypto from "../spotifyCrypto.js";
import type * as staffLeavers from "../staffLeavers.js";
import type * as staffMembers from "../staffMembers.js";
import type * as staffYear from "../staffYear.js";
import type * as stepTiming from "../stepTiming.js";
import type * as storageBackup from "../storageBackup.js";
import type * as studies from "../studies.js";
import type * as studyData from "../studyData.js";
import type * as studyNoteData from "../studyNoteData.js";
import type * as studyNotes from "../studyNotes.js";
import type * as teamJobs from "../teamJobs.js";
import type * as teams from "../teams.js";
import type * as twigAbsences from "../twigAbsences.js";
import type * as userLink from "../userLink.js";
import type * as versus from "../versus.js";
import type * as waitingOnMe from "../waitingOnMe.js";
import type * as weeklyInsights from "../weeklyInsights.js";
import type * as weeklyInsightsData from "../weeklyInsightsData.js";
import type * as world from "../world.js";
import type * as worldData from "../worldData.js";
import type * as worldHome from "../worldHome.js";
import type * as worldNotices from "../worldNotices.js";
import type * as youtube from "../youtube.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  account: typeof account;
  actingAs: typeof actingAs;
  actingAsData: typeof actingAsData;
  admin: typeof admin;
  admins: typeof admins;
  animals: typeof animals;
  announcementData: typeof announcementData;
  announcements: typeof announcements;
  appErrors: typeof appErrors;
  appInstalls: typeof appInstalls;
  appleIdentity: typeof appleIdentity;
  appleRevoke: typeof appleRevoke;
  attendance: typeof attendance;
  attendanceAudit: typeof attendanceAudit;
  attendanceCounts: typeof attendanceCounts;
  attendanceExport: typeof attendanceExport;
  attendanceMembers: typeof attendanceMembers;
  attendanceMetadata: typeof attendanceMetadata;
  attendanceMetrics: typeof attendanceMetrics;
  attendanceTags: typeof attendanceTags;
  auth: typeof auth;
  avatars: typeof avatars;
  bankAccounts: typeof bankAccounts;
  cafeGames: typeof cafeGames;
  cafeGamesData: typeof cafeGamesData;
  calendar: typeof calendar;
  calendarAudit: typeof calendarAudit;
  calendarData: typeof calendarData;
  categoryPeople: typeof categoryPeople;
  checkIn: typeof checkIn;
  checkInBackfill: typeof checkInBackfill;
  churches: typeof churches;
  cleanup: typeof cleanup;
  coins: typeof coins;
  coinsBackfill: typeof coinsBackfill;
  coinsGift: typeof coinsGift;
  comments: typeof comments;
  contact: typeof contact;
  crons: typeof crons;
  designRequestComments: typeof designRequestComments;
  designRequestData: typeof designRequestData;
  designRequestForm: typeof designRequestForm;
  designRequests: typeof designRequests;
  devotionalGroupData: typeof devotionalGroupData;
  devotionalGroupPassages: typeof devotionalGroupPassages;
  devotionalGroups: typeof devotionalGroups;
  devotionals: typeof devotionals;
  directory: typeof directory;
  directorySync: typeof directorySync;
  emails: typeof emails;
  environment: typeof environment;
  eventGuests: typeof eventGuests;
  eventRequestAccess: typeof eventRequestAccess;
  eventRequestComments: typeof eventRequestComments;
  eventRequestData: typeof eventRequestData;
  eventRequestForm: typeof eventRequestForm;
  eventRequestLinks: typeof eventRequestLinks;
  eventRequests: typeof eventRequests;
  eventSubForms: typeof eventSubForms;
  events: typeof events;
  farm: typeof farm;
  farmData: typeof farmData;
  gameCharacters: typeof gameCharacters;
  gamePlayers: typeof gamePlayers;
  gameScoreData: typeof gameScoreData;
  gameScores: typeof gameScores;
  generalMetrics: typeof generalMetrics;
  golf: typeof golf;
  googleAuth: typeof googleAuth;
  googleCalendar: typeof googleCalendar;
  googleIdentity: typeof googleIdentity;
  grievanceData: typeof grievanceData;
  grievances: typeof grievances;
  guessDecks: typeof guessDecks;
  history: typeof history;
  homeContent: typeof homeContent;
  homeData: typeof homeData;
  http: typeof http;
  mahjong: typeof mahjong;
  mahjongData: typeof mahjongData;
  memberAccounts: typeof memberAccounts;
  memberCount: typeof memberCount;
  memberPairSuggestions: typeof memberPairSuggestions;
  memberProfile: typeof memberProfile;
  memberRoles: typeof memberRoles;
  mentoring: typeof mentoring;
  mergeSuggestions: typeof mergeSuggestions;
  metricsData: typeof metricsData;
  model: typeof model;
  musicReleaseDates: typeof musicReleaseDates;
  musicRequests: typeof musicRequests;
  notifications: typeof notifications;
  orgSearch: typeof orgSearch;
  pagination: typeof pagination;
  photo: typeof photo;
  plains: typeof plains;
  plainsCombatData: typeof plainsCombatData;
  plainsDungeon: typeof plainsDungeon;
  plainsHudData: typeof plainsHudData;
  plainsParty: typeof plainsParty;
  plainsRest: typeof plainsRest;
  plainsServer: typeof plainsServer;
  presence: typeof presence;
  profile: typeof profile;
  push: typeof push;
  reapAdmin: typeof reapAdmin;
  reapGroupPeople: typeof reapGroupPeople;
  reapGroups: typeof reapGroups;
  reapMeetingPeople: typeof reapMeetingPeople;
  reapMeetings: typeof reapMeetings;
  reminders: typeof reminders;
  requests: typeof requests;
  rollCallOrder: typeof rollCallOrder;
  rosterHistory: typeof rosterHistory;
  "shared/musicLinks": typeof shared_musicLinks;
  "shared/signInRedirect": typeof shared_signInRedirect;
  "shared/youtube": typeof shared_youtube;
  sowEvents: typeof sowEvents;
  sowInsights: typeof sowInsights;
  spotify: typeof spotify;
  spotifyConnections: typeof spotifyConnections;
  spotifyCrypto: typeof spotifyCrypto;
  staffLeavers: typeof staffLeavers;
  staffMembers: typeof staffMembers;
  staffYear: typeof staffYear;
  stepTiming: typeof stepTiming;
  storageBackup: typeof storageBackup;
  studies: typeof studies;
  studyData: typeof studyData;
  studyNoteData: typeof studyNoteData;
  studyNotes: typeof studyNotes;
  teamJobs: typeof teamJobs;
  teams: typeof teams;
  twigAbsences: typeof twigAbsences;
  userLink: typeof userLink;
  versus: typeof versus;
  waitingOnMe: typeof waitingOnMe;
  weeklyInsights: typeof weeklyInsights;
  weeklyInsightsData: typeof weeklyInsightsData;
  world: typeof world;
  worldData: typeof worldData;
  worldHome: typeof worldHome;
  worldNotices: typeof worldNotices;
  youtube: typeof youtube;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};

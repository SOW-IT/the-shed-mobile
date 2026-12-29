import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// No job starts at minute 0 UTC, the busiest minute on the clock.

crons.cron("stale request reminders", "7 22 * * *", internal.reminders.remindStale, {});

crons.cron("clear study uploads nobody saved", "20 15 * * *", internal.studies.clearOldUploads, {});

crons.cron("google directory sync", "11 21 * * 1", internal.directorySync.run, {});

crons.cron("staff year prefill", "3 11 30 9 *", internal.admin.prefillNextStaffYear, {});

crons.cron("purge old receipt files", "4 15 30 9 *", internal.cleanup.purgeOldReceiptFiles, {});

crons.cron(
  "staff rollover members",
  "30 15 30 9 *",
  internal.staffLeavers.staffRolloverOnOct1,
  {}
);

// Hourly, so it runs a minute after midnight in Sydney with or without daylight saving, and a restored backup's old
// years last an hour at most. It reads one row and writes only when a year has changed.
crons.cron("keep the current years", "1 * * * *", internal.staffYear.keepYears, {});

// 00:01 on 1 October in Sydney, just after the staff year changes.
crons.cron("carry open grievances into the new staff year", "1 14 30 9 *", internal.grievances.carryForward, {});
crons.cron("carry finance settings into the new staff year", "1 14 30 9 *", internal.admin.carryFinanceSettingsForward, {});
crons.cron("remind last year's grievance handlers", "1 13 30 11 *", internal.grievances.remindOutgoingHandlers, {});

crons.cron("attendance metrics daily rebuild", "6 16 * * *", internal.attendanceMetrics.recomputeAll, { nightly: true });

crons.cron("church map locations", "8 17 * * *", internal.churches.locateAll, { nightly: true });

crons.cron("weekly insights nightly build", "30 16 * * *", internal.weeklyInsights.rebuildAll, { nightly: true });

crons.cron("keep the list of TWIGs and PPNs", "52 16 * * *", internal.sowEvents.keepSowEvents, {});

crons.cron("purge old app errors", "45 17 * * *", internal.appErrors.purgeOld, {});

crons.cron("recount attendance members", "15 17 * * *", internal.memberCount.recount, { nightly: true });

// The garden's sweeper schedules itself while anyone is in it; this restarts
// it if a scheduled run was ever lost.
crons.cron("shed world sweep backstop", "23 18 * * *", internal.world.sweep, {});

// The store prompt follows the App Store's live version (appInstalls.ts).
crons.cron("app store live version", "41 * * * *", internal.appInstalls.checkStoreVersions, {});

crons.cron("backyard farm reminders", "13 * * * *", internal.farm.remind, {});

crons.cron("devotional group reminders", "1 9,10 * * *", internal.devotionalGroups.sendDailyReminders, {});

// 2.13.1: pays the people already in a game's top 3, once, within an hour
// of the deploy. Every later run reads one row and stops. Remove it, and
// coinsBackfill.ts, once production's ledger shows the backfill ran.
crons.cron("pay the standing top 3 once", "19 * * * *", internal.coinsBackfill.payStandingTop3, {});

// Dec 2026: gives every wallet made before the deploy 50 more coins, once,
// within an hour of the deploy (coinsGift.ts). Every later run reads one row
// and stops. Remove it, and coinsGift.ts, once production's ledger shows the
// gift ran.
crons.cron("give every wallet 50 coins once", "29 * * * *", internal.coinsGift.giveEveryone50, {});

crons.cron("mini golf daily winner", "37 * * * *", internal.golf.payDayWinner, {});

export default crons;

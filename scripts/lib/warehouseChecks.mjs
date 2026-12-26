// What scripts/warehouse-checks.mjs compares between this week's BigQuery
// load and last week's row counts. Kept apart from the script so the rules
// can be tested with fixtures (warehouseChecks.test.mjs).

// Tables that must always have rows. An empty one means the export or the
// load lost it.
export const NEVER_EMPTY = ["users", "staffProfiles", "events", "attendance", "attendanceMembers", "requests"];

// Tables that shrink in normal use: logs that are cleared or pruned, queues
// and locks whose rows go once they're handled, presence that ends, and
// caches rebuilt from other tables. A drop here is reported as information,
// never as a failed check. Every other table keeps the drop guard (a fall of
// more than the drop ratio fails the run), since there a drop means lost data.
// Each entry says what removes its rows.
export const SHRINKABLE_TABLES = {
  // Logs
  appErrors: "Clear on Admin > System > App errors, and purgeOld drops rows after 30 days (appErrors.ts)",
  // Locks and rate limits
  googleSyncLocks: "removed when a Google Calendar sync finishes (googleCalendar.finishSync)",
  grievanceRateLimit: "old windows dropped by grievances.checkRateLimit",
  contactRateLimit: "old windows dropped by contact.submit",
  // Presence and short-lived game state
  appPresence: "removed when someone leaves the app (presence.appAway)",
  worldPresence: "removed by world.sweep and when someone leaves the garden",
  worldThrottle: "old rows removed by world.sweep",
  worldChat: "capped per room and aged out by world.sweep and world.purgeOldChat",
  worldDuels: "removed when a duel ends or by world.sweep",
  worldPokes: "aged out by world.sweep",
  worldInvites: "aged out by world.sweep",
  worldKnocks: "removed when answered or by world.sweep",
  cafeChallenges: "removed when answered or expired (cafeGames.expire)",
  cafeWatchers: "removed when someone stops watching (cafeGames.dropStaleWatches)",
  mahjongHands: "replaced each hand and removed with the table (mahjong.ts)",
  // Caches rebuilt from other tables
  attendanceMetricsSnapshots: "rebuilt nightly for SOW and on Saturdays for the campuses (attendanceMetrics.writeSnapshots)",
  campusAttendanceSnapshots: "rebuilt by generalMetrics.recomputeCampusWeeklyAttendance",
  sowEvents: "kept in step with the events, and rebuilt weekly (sowEvents.keepSowEvents)",
  staffTrendsSnapshots: "rebuilt by generalMetrics.recomputeStaffTrends",
  rosterHistorySnapshots: "rebuilt by rosterHistory.rebuild",
  weeklyCategories: "rebuilt nightly (weeklyInsights.saveIndex)",
  weeklyInsightViews: "periods no longer kept are dropped by weeklyInsights.saveIndex",
  weeklyTermFacts: "rebuilt nightly (weeklyInsights.saveFacts)",
  weeklyCategoryPeople: "rebuilt from the roster (categoryPeople.syncAll)",
  memberPairSuggestions: "pruned by memberPairSuggestions.prune",
};

const isShrinkable = (table) => Object.hasOwn(SHRINKABLE_TABLES, table);

// counts / previousCounts: { table: rows }. views: Set of view names in the
// warehouse. Returns problems (fail the run) and notes (information only),
// each { table?, text }.
export const compareWarehouse = ({ counts, previousCounts, views, reportViews, dataset, warehouse, dropRatio = 0.2 }) => {
  const problems = [];
  const notes = [];

  for (const table of NEVER_EMPTY) {
    if (!(table in counts)) problems.push({ table, text: `table ${table} is missing from ${dataset}` });
    else if (counts[table] === 0) problems.push({ table, text: `table ${table} has no rows` });
  }
  for (const [table, before] of Object.entries(previousCounts ?? {})) {
    const after = counts[table];
    const shrinkable = isShrinkable(table);
    if (after === undefined) {
      (shrinkable ? notes : problems).push({ table, text: `table ${table} was in the last run's snapshot and is gone` });
    } else if (shrinkable && after < before) {
      notes.push({ table, text: `table ${table} fell from ${before} to ${after} rows (allowed: ${SHRINKABLE_TABLES[table]})` });
    } else if (!shrinkable && before > 0 && after < before * (1 - dropRatio)) {
      problems.push({ table, text: `table ${table} fell from ${before} to ${after} rows` });
    }
  }
  for (const view of reportViews) {
    if (!views.has(view.name)) problems.push({ text: `report view ${view.name} is missing from ${warehouse}` });
  }
  return { problems, notes };
};

# Insights: General, and the attendance Snapshots

> Insights → **Weeklies** is built from weekly meetings
> ([weekly-insights.md](weekly-insights.md)) and **TWIG** and **PPN** from
> their own query ([sow-insights.md](sow-insights.md)). What follows describes
> **General**, and the Snapshots behind the old Attendance → SOW → Campuses
> view. No current app shows that view: `attendanceMetrics.view` stays for
> phones on an older bundle, and the Snapshots also feed BigQuery.

A leader-facing dashboard that turns raw sign-in data into trends and gentle
follow-up prompts for a sub-group and time range.

- **UI (server-driven):** `api.attendanceMetrics.view` returns the tab as a
  list of typed blocks (`cards`, `bars`, `breakdown`, `followUps`, `label`,
  `heading`, `updated`, `empty`), laid out by `shared/attendanceMetricsView.ts`.
  `src/components/attendance/InsightsBlocks.tsx` only draws each block type and
  skips types it doesn't know (`bars`, `stacked` and `followUps` are drawn by
  older apps only), so what the tab shows, its wording and its
  order change with a **Convex deploy**, not an app release. The range presets
  come from `api.attendanceMetrics.rangeOptions` the same way. A brand-new
  block type still needs an app release before it appears.
- **Insights → General** works the same way: `api.generalMetrics.view({ scope, lines })`
  returns blocks built by `shared/generalMetricsView.ts` plus the year list for
  the scope picker. All years, labelled once ("2027 vs 2026"), in sections:
  **People serving** (Overall / Staff / Student leaders cards, then Staff &
  student leaders and Student leaders by campus), **Retention**, **Years
  served** (Average years served cards, then Average years served and Served
  2+ years) and **Weeklies** (Weeklies average by campus). One year: the same
  sections as cards, plus that year's leaders by campus and calendar-year
  weeklies averages. Both tabs draw through
  `src/components/attendance/InsightsBlocks.tsx`. Colours travel as theme
  tokens (`text`, `primary`, `accent`, `success`) or campus hex colours.
- **Who's serving and for how long** (`computeStaffTrends`): someone serves in
  staff year Y if they have a staff profile that year with a staff or student
  leader role (Outsource alone doesn't count). Head counts are distinct
  people. **Average years served** for Y counts every year each person serving
  in Y has served, in any role, up to and including Y (never later years),
  divided by how many are serving; Staff and Student leaders split those
  people by their role in Y. So a staff member's student leader years count,
  and Overall always sits between the two groups. **Served 2+ years** is the
  share of the same people with two or more such years. **Retention** is the
  share of last year's group (overall, staff or student leaders) still serving
  this year in any role, so a student leader who joins staff is retained.
  Retention has no post-rollover grace: the newest year's rate shows from
  1 October and reflects the copied roster until leavers are marked.
- **General's charts** for those four series are staff and student leader bars
  side by side with Overall as a line over them (the `multiBars` block's
  `line`), with `%` on the Retention and Served 2+ years axes (`unit`).
  The app still sends `lines: true`, which the server ignores since 2.10.0.
- **Weeklies average by campus** is bucketed by Sydney calendar year (the
  chart says so) and follows the weekly Insights' `jointWeeklies` setting:
  off, a weekly shared by several campuses counts for none of them, like the
  campus page.
- **Logic (pure, shared, tested):** `shared/attendanceMetrics.ts`
  (`shared/attendanceMetrics.test.ts`).
- **Backend precompute + read API:** `convex/attendanceMetrics.ts`
  (validators in `convex/metricsData.ts`, table in `convex/schema.ts`,
  cron in `convex/crons.ts`).

## How the data flows

The dashboard never scans attendance history on the device. Snapshots are
rebuilt by one cron, fanning out one bounded recompute per sub-group:

- **Nightly rebuild** (`attendance metrics daily rebuild`, **16:06 UTC ≈
  02:06–03:06 Sydney**) — `recomputeAll` recomputes **SOW** for the
  current staff year, and **every campus** on Saturday's run. The app reads
  only the SOW snapshots; each campus's Insights are built from its weeklies
  since 2.5.0 (see [weekly-insights.md](weekly-insights.md)). The campus
  snapshots feed the BigQuery `insights_*` report views, loaded from the
  weekly backup (`convex-backup.yml`, Sundays at 15:17 UTC), so building them
  the other six nights read about 6 MB a night for nobody. Before loading a
  backup taken on another day, run `recomputeAll` by hand: that always
  rebuilds the campuses. Roll-call and event changes therefore show up in
  Insights the next morning, not within minutes; the trade-off is that the
  backend no longer re-reads a megabyte of snapshots every 15 minutes.
- **Rollover** — the October 1 prefill job (`prefillNextStaffYear`) kicks a
  `recomputeAll` for the year that has just ended so the incoming year's
  snapshots start honest. While a current-year snapshot is missing, the
  Attendance tab shows "Not ready yet".
- **General tab campus chart** — the same nightly `recomputeAll` also rebuilds
  `campusAttendanceSnapshots` (`generalMetrics.recomputeCampusWeeklyAttendance`),
  so Insights → General reads one small row instead of every weekly meeting's
  attendance. `weeklyInsights:setSettings` rebuilds it straight away too, so a
  `jointWeeklies` change reaches General with the campus pages. After a deploy
  that changes how these numbers are counted, run
  `npx convex run attendanceMetrics:recomputeAll` (or wait for the night).

Each recompute runs as an **action** (`recomputeSubgroup`) so it can page the
large attendance read across several bounded query transactions instead of
reading every event's attendance in one mutation. It:

1. Loads that sub-group's events since the **earlier** of the staff-year start
   or 52 weeks ago (`HISTORY_WEEKS`; one bounded gather that serves every
   range — the look-back feeds the absolute-time reasons: lapsed /
   re-engaged), scanning at most `MAX_EVENT_SCAN` and keeping the sub-group's
   newest `MAX_EVENTS` (`gatherEvents`). Because the look-back equals the
   longest preset range, the **Past year** tab has no earlier period to
   compare against, so its "change vs previous period" is always blank.
2. Marks events with a term and week (`weekly`) as weekly meetings.
3. Reads attendance in chunks of `ATTENDANCE_CHUNK` events per transaction
   (`gatherAttendanceChunk`), keyed by the shared `personKey`.
4. Resolves each attendee's display name / subtitle / photo and cheap breakdown
   fields (Campus, Role) (`gatherPersons`).
5. Runs `computeSubgroupMetrics` for every preset range (**past week / month /
   year** — `RANGE_WEEKS` = 1 / 4 / 52) × collaborative-included/excluded, and
   upserts one `attendanceMetricsSnapshots` row per combination
   (`writeSnapshots`, resilient to duplicate rows so racing recomputes can't
   wedge later reads). The SOW campus comparison reads each campus's recent
   weekly head counts from its `weeklyInsightIndex` row.
   **Custom** date ranges were removed in 2.0.1: they recomputed everything
   from raw attendance on each view. The whole-**staff-year** range is supported by
   the pure logic (`STAFF_YEAR_RANGE`) but is **not** currently precomputed
   (`ALL_RANGES = [...RANGE_WEEKS]`).

The view reads the newest snapshot, which tolerates a
stale prior-staff-year row (treated as "not ready") and a rare duplicate row
(takes the newest). Because the nightly cron keeps snapshots current
automatically, **there is no manual refresh control in the UI**. To force a
rebuild, run `attendanceMetrics:recomputeAll` by hand.

Authorization is server-side and identical to the rest of Attendance: any
provisioned staff member of the current staff year can read.

## Definitions & thresholds

All thresholds live in `METRICS_THRESHOLDS` (`shared/attendanceMetrics.ts`) so
they can be tuned in one place. Current values:

| Concept | Rule | Constant |
| --- | --- | --- |
| **Regular** | Attended ≥ 3 relevant events in the **selected range**, **or** ≥ 50% of the recent weekly meetings | `regularMinEvents`, `regularWeeklyRate`, `recentWeeklyWindow` |
| **At risk** | A regular who attended **0** of the last 3 weekly meetings held → *"Missed the last 3 weekly meetings"* | `atRiskMissedWeeklies` |
| **Lapsed** | Attended enough historically to be a regular, but nothing in the last 30 days → *"Used to attend regularly, absent for N"* | `lapsedDays` |
| **Newcomer** | First-ever attendance within the **more recent** of the period start and the last 30 days — so a short range uses the period, and a long range (e.g. staff year) still only counts people new in the last 30 days (counted in the summary) | `newcomerDays` |
| **Newcomer needs follow-up** | First attended once, a relevant weekly meeting has since occurred, and they haven't returned → *"Newcomer: first attended N ago, hasn't returned"* | `newcomerDays` |
| **Re-engaged** | Attended within the last 30 days after a prior gap of ≥ 30 days → *"Returned after N away"* | `reengagedGapDays` |
| **Weekly average** | Mean sign-ins per Weekly Meeting **that happened**: a Weekly Meeting with no sign-ins (cancelled or holiday week) is left out of the average and the weekly chart; the General/SOW per-campus averages use the same rule | — |
| **Average per event** | Mean sign-ins per event that someone signed in to; an event with no roll is left out, for this period and the one before | n/a |
| **Declining** | Fewer attendances in the recent half of the **selected range** than in the half before it → *"Attending less than before"* | — (splits the range in half) |

A person appears in **Needs follow-up** at most once, using the most pressing
reason (at risk → lapsed → declining → newcomer-no-return → re-engaged).

### What the tab shows

- **SOW:** under **Weeklies**, the weeklies average for each campus over the
  chosen range (from each campus's recent weeklies); under **SOW events**,
  Average per event, People and New people.
  There's no follow-up list at org level. Only apps from before Insights had
  a TWIG, PPN, Weeklies and General tab show this.
- **A campus (before 2.5.0, historical):** three numbers, one chart and Needs
  follow-up, from these Snapshots. A campus is now its weeklies view; see
  [weekly-insights.md](weekly-insights.md).

Charts are plain React Native `View`s (no charting dependency). The pure
module still computes the older series (rolling average, unique by month, new
vs returning, breakdowns) because the BigQuery `insights_*` report views read
them from the snapshot.

## Language

Follow-up copy is deliberately pastoral and non-judgemental. These are people,
not scores.

## Notes / future extensions

- Breakdowns currently cover **Campus** and **Role** (cheap to derive without
  metadata-id resolution). Metadata-field breakdowns (Year, Gender) can be added
  by resolving those fields in `resolvePersons` and attaching them to
  `MetricsPerson.breakdown` — `computeSubgroupMetrics` already renders any fields
  it's given.
- Person identity uses the shared `personKey` (`staff:<email>` / `member:<id>`).

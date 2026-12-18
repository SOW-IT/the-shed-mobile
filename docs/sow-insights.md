# Insights → Attendance for SOW: TWIG and PPN

From 2.9.0, Insights → Attendance with **SOW** selected has a switcher:
**Campuses | TWIG | PPN**. Campuses is the older SOW view
([attendance-metrics.md](attendance-metrics.md)), with its range picker and
collaborative switch. TWIG and PPN have a staff-year picker instead. Why it
works this way: [ADR 0011](adr/0011-sow-twig-ppn-insights.md). Words:
[Attendance](context/attendance.md).

## Everything comes from the server

The app draws what the server sends and holds none of the content:

- **The switcher** is `sowInsights.tabs`: each tab's key, label, which picker
  it uses (`range` for the Campuses view, `years` for a staff-year view) and
  the picker's title. Change the labels, reorder or remove tabs with a Convex
  deploy. A tab with the `range` picker shows `attendanceMetrics.view`; a tab
  with `years` shows `sowInsights.view({ mode: <its key> })`.
- **Each view** is `sowInsights.view({ mode, staffYear? })`: the staff years to
  pick from and the blocks to draw, built by `shared/sowInsightsView.ts` from
  the rules in `shared/sowInsights.ts`. Cards, charts, wording, who is counted,
  follow-up rules: all a deploy.
- A mode the server no longer knows (an old tab still on screen) gets a "Not
  available" note, never an error.
- What needs an app release: a brand-new block type. The app skips block
  types it doesn't know. 2.9.0 added `monthRows` for the PPN view; 2.9.8
  replaced it with cards and charts, so nothing sends it any more and the
  validator and renderer are gone (older apps still have the renderer).

Apps older than 2.9.0 don't show the switcher; they keep the Campuses view.

## Words

| Word | Meaning |
| --- | --- |
| TWIG event | An event with the Other-events **TWIG** tag and without the Other-events PPN tag. |
| PPN event | An event with both the Other-events **TWIG** and **PPN** tags. A campus event tagged PPN alone (Intercampus PPN) isn't one, and neither is a weekly's PPN tag. |
| Held | At least one sign-in. A TWIG or PPN with none is left out of every number and listed under **No roll taken**. |
| Staff year | 1 Oct to 30 Sep. A view shows one staff year, compared with the one before. |
| Campus leader | A staff profile that staff year with a university role (Student Leader, President, Vice President, Executive). Their campus is that role's university. |
| Organiser | A staff profile that staff year with at least one assignment, none of them a university role. |
| No staff profile | No staff profile that staff year, a profile with no assignments (which doesn't make anyone staff, as everywhere in the app), or a sign-in with no member. |

## TWIG

Only campus leaders count in the numbers. Organisers are listed but not
counted; people with no staff profile are listed and flagged.

- **Cards**: Average attendance (campus leaders per held TWIG), People
  (different campus leaders), Regulars (campus leaders at half or more of the
  year's held TWIGs, `regularShare`, counted once more than `followUpMisses`
  TWIGs have a roll; until then the card shows "–, After 3 TWIGs" and nobody
  is tagged Regular). The year in progress is compared with
  last staff year **up to the same date**; a past year with the whole year
  before. When last year had no TWIG with a roll by that date, the caption
  says so and the cards show no comparison.
- **TWIG by TWIG**: campus leaders at each TWIG in order, against the same
  TWIG (1st with 1st) last staff year in grey.
- **Campus leader sign-ins by campus**.
- **Needs follow-up** (year in progress only): regulars who missed the last
  `followUpMisses` (2) held TWIGs.
- **Everyone**: searchable, grouped Campus leaders / Organisers (other staff)
  / No staff profile, each with their share of held TWIGs and when they last
  came. Every campus leader of the staff year is listed, including those who
  haven't come this staff year (`0/n · 0%`, "Hasn't come to a TWIG this staff
  year"): the server loads the year's campus leader profiles as a roster.
  Filters by group, Regular and **Not yet** (those campus leaders). The cards
  still count only people who came.
- **No roll taken**.
- A year with no TWIG (or PPN) roll yet shows an empty state with a button to
  the latest earlier staff year.

## Absences (TWIG absence requests)

From the release after 2.15.0, a campus leader can ask to miss a TWIG, and
the **Human Resources** division approves or declines it. Code:
`convex/twigAbsences.ts`, rules in `shared/twigAbsence.ts`.

- **Asking** (the round button at the bottom left of Attendance opens a
  pop-up of your requests, with **Request absence** and an info icon that
  explains the process; `/attendance?absences=mine|review|new` opens it, and
  the old `/attendance/twig-absence` links redirect there): campus leaders only (a university role on their staff profile for the TWIG's staff
  year). They pick a TWIG event from the last 60 days or the next year, one of
  the next six Mondays that has no TWIG event yet, or another day, and give a
  reason. One request per day at a time: while one is pending, or once one
  is approved, they can't ask again. After a decline they can ask again for
  that day with a new reason; HR decides the new request, and the declined
  one stays in their list as history. A pending request can be withdrawn. A leader whose staff profile isn't linked to an
  attendance member can't ask (Insights couldn't show it). HR's list holds
  every request still to decide from last, this and next staff year, and the
  decided ones of the staff year picked, in the same pop-up (its button shows
  how many are waiting).
- **A day without an event**: the request keeps the Sydney day. Any TWIG
  event later created on that day picks it up (matched on read, so nothing
  needs to run when the event is made).
- **Deciding**: every member of the HR division: an assignment in it (its
  Head of Division), in one of its departments (People and Culture, Training
  and Development), or its named head. A decision is final: a decided
  request can't be decided again, and HR's sheet shows it read-only. A
  repeat shows HR the request it replaced (its reason, decision and note).
  Insights goes by a leader's newest request for the day, so an older one
  it replaced can't be decided either. Only
  HR and the requester see the reason. The division's name is locked against
  renaming in Admin, as Chaplaincy is.
- **Notifications**: each HR member gets an in-app and push notification for
  a new request (no email); the leader gets one, and an email, when HR
  decides.

In **Insights → TWIG**, an **Absences** section takes every campus leader of
the staff year at each TWIG with a roll and sorts them:

| Kind | Meaning |
| --- | --- |
| Came | Signed in. |
| Approved leave | Didn't sign in; HR approved a request. Not counted as attended: the numbers above stay as they were. |
| Leave pending | Asked, HR hasn't decided, and the TWIG hasn't ended yet. |
| Absent without leave | **Flagged.** A TWIG on or after 1 Jan 2027 (Sydney), with no request, a declined one, or one still undecided when the TWIG ended. |
| Absent (before 2027) | A TWIG before 2027: the absence is only noted, never flagged, as there was no form then. |

It shows cards, a stacked bar per TWIG, **Absences at each TWIG**, and in
**Everyone** a warning and an "Absent without leave" filter on flagged
leaders. **Absences at each TWIG** has a row per held TWIG, newest first (the
newest open), with its counts; it opens to the names of the campus leaders
who were away, in three groups: **Approved absence**, **Not approved** (each
marked Declined, Waiting for HR, or Not decided before the TWIG) and **No
request**. Whoever sees the TWIG tab sees the names; the reason a leader
wrote stays with them and HR. (It replaced two lists, Absent without leave
and Other absences, in the release after 2.15.5.)

## PPN

Everyone counts; people with no staff profile are noted, never flagged.

- A caption with the staff year's number of PPNs.
- **Turnout**: Average per PPN (sign-ins per held PPN) and People cards. The
  average is compared with last staff year's PPNs **up to the same date**
  (each counted once; a past year with the whole year before), like TWIG.
  Then **PPN by PPN**: everyone at each PPN, oldest first, against the PPN in
  the same calendar month last staff year in grey. A PPN with none that month
  leaves the grey bar's place empty rather than showing a zero.
- **Who came**: Campus leaders (their share of sign-ins) and First-timers
  (their first PPN ever, across every year) cards, then **Who came** (each
  PPN stacked by campus leaders / other staff / no staff profile),
  **First-timers** (first PPN against came before) and **Sign-ins by campus**
  in campus colours. In the campus split, other staff with no campus count
  under SOW, and anyone else without a university role uses their member
  Campus field, else "No campus".
- **No roll taken**.

## The query

`convex/sowInsights.ts` computes on each read. There's no snapshot or cron:
prod has about 40 TWIG/PPN events and 1,500 sign-ins. It reads every event,
newest first (`MAX_EVENTS`, so if the cap is ever reached it's the oldest that
drop off), keeps the ones the tags make TWIG or PPN, and lists every staff
year that has one of that kind (plus the current year) in the picker. It
reads their sign-ins (`attendance.by_event`) and resolves people with the
weekly Insights' `resolvePeople`, by staff year. It's reactive, so a sign-in shows straight
away. If it ever gets slow, precompute per staff year the way
`weeklyInsightViews` does.

`regularShare` and `followUpMisses` come from the weekly Insights settings
(`weeklyInsights:setSettings`).

# Insights → TWIG and PPN

Insights opens on **TWIG**: the latest TWIG with a roll, how many campus
leaders came, and the names of those who didn't. Its tabs are TWIG, PPN,
Weeklies ([weekly-insights.md](weekly-insights.md)) and General
([attendance-metrics.md](attendance-metrics.md)). Why TWIG and PPN work this
way: [ADR 0011](adr/0011-sow-twig-ppn-insights.md). Words:
[Attendance](context/attendance.md).

## Everything comes from the server

The app draws what the server sends and holds none of the content:

- **The TWIG and PPN tabs** are `sowInsights.tabs`: each tab's key, label,
  picker title and whether it has a campus picker (`campusPicker`). Change the
  labels, reorder or remove tabs with a Convex deploy. Weeklies and General
  are the app's own.
- **Each view** is `sowInsights.view({ mode, staffYear?, campus? })`: the staff
  years and campuses to pick from and the blocks to draw, built by
  `shared/sowInsightsView.ts` from the rules in `shared/sowInsights.ts`. Cards,
  charts, wording and who is counted: all a deploy.
- A mode the server no longer knows (an old tab still on screen) gets a "Not
  available" note, never an error.
- What needs an app release: a brand-new block type. The app skips block
  types it doesn't know. The latest TWIG's card is the `twigAbsences` block
  with optional fields (`name`, `date`, `came`, `expected`, `segments`,
  `info`); an older app draws the same block as a list of TWIGs.

Apps from before the four tabs keep TWIG and PPN under Attendance → SOW, in
the new order, without the Campuses tab: its weeklies by campus are in
General, and its averages mixed TWIGs, PPNs and every other SOW event.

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
counted; people with no staff profile are listed and flagged. Top to bottom:

- **Pickers**: campus and staff year. With a campus picked the server counts
  only that campus's leaders, everywhere on the page; a TWIG none of them came
  to still counts as held. A campus leader starts on their own campus,
  everyone else on all campuses.
- **The latest TWIG**, then **Earlier TWIGs**: see Absences below.
- **Upcoming approved leave** (year in progress only, when there is any): who
  HR has excused, by day, from today to the end of the staff year. A day
  whose TWIG has a roll is left out, as its names are under that TWIG.
  Requests still waiting or declined aren't listed.
- **No roll taken**.
- **Cards**: Average attendance (campus leaders per held TWIG) and Regulars
  (campus leaders at half or more of the year's held TWIGs, `regularShare`,
  counted once more than `followUpMisses` TWIGs have a roll; until then the
  card shows "–, After 3 TWIGs" and nobody is tagged Regular). The year in
  progress is compared with last staff year **up to the same date**; a past
  year with the whole year before.
- **Campus leaders at each TWIG**: came, on leave or absent, with last staff
  year's count at the same TWIG (1st with 1st) as a line.
- **Attendance rate by campus** (all campuses only): the share of a campus's
  leaders who came, over every held TWIG.
- **Everyone**: searchable, grouped Campus leaders / Organisers (other staff)
  / No staff profile, each with how many held TWIGs they came to and when they
  last came. Every campus leader of the staff year is listed, including those
  who haven't come. Filters by group, Regular, **Not yet** (those campus
  leaders) and Absent without leave.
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

**Insights → TWIG** takes every campus leader of the staff year at each TWIG
with a roll and sorts them:

| Kind | Meaning |
| --- | --- |
| Came | Signed in. |
| Approved leave | Didn't sign in; HR approved a request. Not counted as attended: the numbers above stay as they were. |
| Leave pending | Asked, HR hasn't decided, and the TWIG hasn't ended yet. |
| Absent without leave | **Flagged**, once the TWIG has ended. A TWIG on or after 1 Jan 2027 (Sydney), with no request, a declined one, or one still undecided when it ended. |
| Absent | A TWIG that hasn't ended yet, or one before 2027: the absence is only noted. Before 2027 it is never flagged, as there was no form then. |

The latest TWIG shows how many came, a bar of these kinds, and the names of
those who were away in three groups: **No request**, **Not approved** (each
marked Declined, Waiting for HR, or Not decided before the TWIG) and
**Approved leave**. Each name says when they last came.
**Earlier TWIGs** has a row each, newest first, that opens to the same groups.
In **Everyone**, flagged leaders have a warning and an "Absent without leave"
filter. TWIG has no Needs follow-up list: that is for weeklies. Whoever sees
the TWIG tab sees the names, upcoming leave included; the reason a leader wrote
stays with them and HR.

## PPN

Everyone counts; people with no staff profile are noted, never flagged.

- **Cards**: Average per PPN (sign-ins per held PPN, against last staff year's
  PPNs **up to the same date**, each counted once; a past year with the whole
  year before), People, First-timers (their first PPN ever, across every year)
  and Campus leaders (their share of sign-ins).
- **Who came to each PPN**: campus leaders / other staff / no staff profile,
  oldest first. Once two PPNs have one in the same calendar month last staff
  year, those are a line over the bars.
- **Sign-ins by campus** in campus colours. Other staff with no campus count
  under SOW, and anyone else without a university role uses their member
  Campus field, else "No campus".
- **No roll taken**.

## The query

`convex/sowInsights.ts` computes on each read: there's no snapshot, so a
sign-in shows straight away. Prod has about 40 TWIG/PPN events and 1,500
sign-ins. The events come from `sowEvents`, a short list of the TWIGs and PPNs
that every change to an event or a tag keeps in step (`convex/sowEvents.ts`);
reading every event to find them was about 40% of what opening the tab read, on
made-up data the size of prod. A
daily job builds the list if there is none (until then every event is read) and
checks all of it on Mondays; after restoring a backup or editing events in the
Convex dashboard, run `sowEvents:keepSowEvents` with `{"force": true}`. The years in the picker are the staff years that
have one of that kind, plus the current year. Then it reads the sign-ins of the
events it needs (`attendance.by_event`) and resolves people with the weekly
Insights' `resolvePeople`, by staff year. If it ever gets slow, precompute per
staff year the way `weeklyInsightViews` does.

`regularShare` and `followUpMisses` come from the weekly Insights settings
(`weeklyInsights:setSettings`).

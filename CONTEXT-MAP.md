# Context Map

THE SHED is one Expo + Convex codebase holding twelve bounded contexts. They
share a deployment, a sign-in and a notification feed, and little else: the
approval chain's words (Budget Manager, receipt, Director threshold) never
appear in Attendance, and Attendance's words (Member, Sub-group, roll-call,
Snapshot) never appear in the chain.

The contexts don't follow directories (`convex/`, `shared/` and `src/` each
hold code for all of them), so each glossary lives under `docs/context/`.

## Contexts

- [Org](./docs/context/org.md): who serves SOW, in what role, in which staff
  year. The shared kernel: every other context reads it, and none owns it.
  Announcements, Mentoring and Acting as live here too.
- [Reimbursements](./docs/context/reimbursements.md): the money, from a
  submitted Request to a paid receipt.
- [Attendance](./docs/context/attendance.md): who came to what, and the
  Insights built from it.
- [Calendar](./docs/context/calendar.md): everything SOW has on, in one
  calendar mirrored to Google Calendar.
- [Design Requests](./docs/context/design-requests.md): asks of the Marketing
  team, from submitted to designed. Not for events.
- [Event Requests](./docs/context/event-requests.md): an event and its
  Marketing, Risk and Finance forms, from first draft to approved.
- [Grievances](./docs/context/grievances.md): a confidential complaint, from
  raised to resolved, seen only by its submitter and the grievance team.
- [Praise List](./docs/context/praise-list.md): the worship songs SOW plays,
  from song request to approved or declined.
- [World](./docs/context/world.md): the online place people walk around in,
  with chat, homes, backyard farms and the Café's table games.
- [Games](./docs/context/games.md): the single-player arcade games, playable
  offline, and their leaderboards.
- [Devotionals](./docs/context/devotionals.md): each person's private daily
  Bible reading, and the groups that share their progress.
- [REAP](./docs/context/reap.md): the Studies small groups read together, the
  groups themselves, and who came. Agreed on 29 December 2026, not built yet.

## Shared language

These words mean the same thing in every context that uses them.

**Request** (alone):
Always a reimbursement Request. Every other kind is named in full: design
request, event request, song request, check-in request.

**SOW coins**:
The app's play money. Everyone starts with some; leaderboard podiums,
mahjong hands (when the host plays for coins) and produce sold at the farm
shop pay it, and the World's shops, plots and animals cost it. Nothing outside
the World and Games uses it.
_Avoid_: points, credits, currency

**Notification feed**:
A person's in-app list of what has happened that concerns them, opened from
the **bell**. Every context writes to it; push and email go out alongside.
_Avoid_: inbox, activity

**Reminder**:
The automatic morning message that chases work that hasn't moved: a day after
it last moved, then three days later, then weekly. It goes to whoever the work
is waiting on; nothing is escalated. Each context's glossary says who that is.
Grievances and the Praise List send none.
_Avoid_: nag, escalation, nudge (a nudge is sent by a person)

**Daily digest**:
One person's reminders for the day, from Reimbursements, Design Requests and
Event Requests, sent as one push and one email, with any comment still unread
after a day. Nobody with nothing waiting hears anything.
_Avoid_: summary, newsletter

**Waiting since**:
When a piece of work reached the step it is waiting at. Review queues show it
("Waiting 6 days") and list the longest waiting first.

**Waiting on you**:
Home's count of everything waiting on the signed-in person: Requests to review,
pay or receipt, design requests to approve or finish, event forms to review or
fill in, and songs to review.
_Avoid_: to-do, tasks

## Relationships

- **Org → everyone**: who may approve, review, fill in or see anything is
  worked out from that staff year's roles, departments, divisions and team
  jobs. No other context stores org structure of its own.
- **Org → Attendance**: the staff year's Universities become Attendance's
  Sub-groups, and each staff profile points at its person's Member, which
  Attendance owns. Attendance never writes Org data.
- **Attendance and Event Requests → Calendar**: attendance events show on the
  Calendar as they are; an approved event request adds an attendance event or
  a calendar entry and keeps it in step. The Calendar owns only its entries.
- **Design Requests ↔ Event Requests**: an event's design and promotion is its
  Marketing form, never a design request. They share the server-driven form
  engine and the notification feed, but no table and no status.
- **Reimbursements, Design Requests and Event Requests → the daily digest,
  Waiting on you and step timing**: these read each context's open work the
  same way and own nothing. Waiting on you also counts songs to review.
- **Grievances** stay out of the daily digest, Waiting on you, All views and
  Acting as ([ADR 0017](./docs/adr/0017-admins-see-every-view-and-can-act-as-a-role.md)).
  The grievance team is read from Org.
- **Acting as → Reimbursements, Design Requests, Event Requests, the Praise
  List and Waiting on you**: it decides what each lists, never what may be
  done.
- **World → Calendar, Praise List, Devotionals and Games**: the Garden's
  boards, the Chapel's piano and pews, and the arcade cabinet open those
  contexts' screens. The World owns none of what they show.
- **Games and World → SOW coins**: Games pays coins for podium places; the
  World pays and spends them everywhere else.
- **Attendance and Org → REAP**: a REAP group's people are Members, its group
  leaders are that staff year's Leaders, and the Study team is a team job.
- **REAP → Attendance**: a Member's profile shows their REAP groups and
  meetings beside their weeklies and events. Insights never counts them.
- **Org → World and Devotionals**: almost nothing. Both need only a signed-in
  account; the World reads names and who is Staff (for pokes), and
  Devotionals reads nobody's role.
- **Reimbursements ↔ Attendance**: no relationship. They share no table, no
  term and no flow; a change to one should never require reading the other.
- **The staff year is Org's**: the other contexts key their data by it and
  roll over with it on 1 October, but none controls it. See
  [ADR 0003](./docs/adr/0003-october-1-staff-year-rollover.md).

## Outside the contexts

- **App links**: every page exists in every supported app version, and a
  release that adds a linked page raises the update policy's minimum version.
  The web never hands `/checkin` to the app
  ([ADR 0012](./docs/adr/0012-check-in-links-open-the-app.md)).
- **Minimum store build**: the oldest store build (iOS build number, Android
  version code) the update policy lets in. Unlike the minimum version, an
  over-the-air update can't get a phone past it; an older build is sent to
  its store (README, "Forcing phones onto a new store build").
- **The warehouse**: a weekly BigQuery copy of production Convex, for SQL and
  reports. A snapshot, never a source of truth; the app doesn't read it. See
  [ADR 0004](./docs/adr/0004-convex-to-bigquery-snapshot.md),
  [ADR 0005](./docs/adr/0005-typed-bigquery-warehouse-views.md) and
  [ADR 0006](./docs/adr/0006-looker-sheets-report-views.md).

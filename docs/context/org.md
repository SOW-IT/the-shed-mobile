# Org

Who serves SOW, in what role, in which staff year. The shared kernel: every
other context reads it, and none owns it.

## Staff year

**Staff year**:
The year SOW plans and staffs against, running 1 October to 30 September, so
from 1 October 2026 it is already 2027. Every role, department and university
belongs to one staff year.
_Avoid_: year (unqualified), financial year, school year

**Next staff year**:
The staff year after the current one. Admins edit only the current and next
staff years.

**Rollover**:
The moment the staff year advances: Sydney midnight on 1 October. It comes from
the clock and is not a job.
_Avoid_: using this word for the prefill

**Incoming staff year**:
The staff year that starts at the coming 1 October (2027 on both 30 September
and 1 October 2026).

**Prefill**:
The yearly copy of the incoming staff year's org into the year after it, so the
next staff year is already filled in when the rollover comes. See
[ADR 0003](../adr/0003-october-1-staff-year-rollover.md).
_Avoid_: rollover (for the copy)

**Rollover grace**:
1 October to 1 January, while the calendar year has not caught up with the
staff year. Last year's people keep some access during it: someone with no
current profile can still sign in as last year's Staff, and last year's
grievance team can still handle grievances. New work always lands in the new
staff year.
_Avoid_: auth grace, October grace, grace period, rollover window

## People

**Staff profile**:
A person's record for one staff year: their name, their assignments and their
staff email. Having one says nothing on its own; what someone is that year
comes from its assignments.
_In code_: `staffProfiles`

**Assignment**:
One role held for one staff year, with the department, division or university
that role requires.

**Staff**:
Someone whose staff profile that year holds at least one staff role. Being Staff
is always a fact about one staff year, and someone can be Staff and a campus
leader in the same year.
_Avoid_: employee, worker, team member, organiser (SOW Insights' label for
Staff who aren't campus leaders; keep it to that screen)

**Staff role**:
Any role above the campus roles: Staff, Head of Department, Head of Division,
Director, the chaplain roles and Outsource. The role named "Staff" is one of
these; written alone it is "the Staff role".

**Campus leader**:
Someone whose staff profile that year holds a campus role, whatever else it
holds. Campus leaders can't be chosen as admins, don't use event requests, and
are the only possible mentees.
_Avoid_: student staff

**Leader**:
Anyone who is Staff or a campus leader in a staff year. A staff profile with no
assignments makes nobody a Leader: that person reads as a plain Member, and
signs in like a Guest. Insights' **Leaders** category is narrower: campus
leaders only.
_Avoid_: volunteer (the same group; say Leader), staff (for campus leaders),
user

**Campus role**:
A role held at a University: Student Leader, President, Vice President or
Executive.

**Years served**:
How many staff years someone has served, in any role, up to and including the
one in question. Later years never count.
_Avoid_: tenure

**Previously staff**:
Someone with a staff profile in an earlier staff year but not the one being
edited. Assigning them creates that year's profile and links it to their
earlier ones by email.
_Avoid_: rehire, returning employee, alumni

**Org search**:
The Org Chart's search, which looks through every staff year at once and lists
each year a person matches as its own result. See
[ADR 0022](../adr/0022-org-search-stores-its-text.md).
_Avoid_: directory search, people search

**Workspace directory**:
SOW's Google Workspace user list, copied into the app so admins can find
people (and their photos) to assign.
_Avoid_: contacts, address book

**Guest**:
A signed-in account that isn't a Leader, usually from Apple sign-in. Not a
Role: a non-student at events is a hand-set Visitor, or an Event guest if they
come once (see [Attendance](./attendance.md)).
_Avoid_: visitor, public user, non-staff

**Local church**:
The church someone attends, chosen from a shared list of churches with where
each meets and its service times.
_Avoid_: home church, church (alone, which could mean SOW)

## Structure

**Division**:
The top level of the org structure, holding departments.

**Department**:
A team within a division. Most Staff belong to one.

**Campus**:
Any university a Member may belong to, including ones where SOW runs nothing.
The superset of University.
_Avoid_: uni, school

**University**:
A Campus where SOW runs activities. Every University is a Campus; not every
Campus is a University. See
[ADR 0002](../adr/0002-campus-is-a-superset-of-university.md).
_Avoid_: affiliated campus, SOW campus, partner university

**Team job**:
Work the app needs one department for, chosen per staff year in Admin → Teams:
the finance team, the events team, design requests, the reviewers of each
event form, and the always-admin department. A year with no choice of its own
uses the latest earlier year's. See
[ADR 0019](../adr/0019-team-jobs-not-department-names.md).
_Avoid_: hardcoded team, app-keyed department

## Roles

**Head of Department**:
The approver for their department's work.
_Avoid_: HOD (in prose), department lead, manager

**Head of Division**:
A staff role held for a whole division rather than a department, with no Head
of Department above it.

**Director**:
The one person per staff year who approves amounts at or above a Director
threshold.

**Chaplain roles**:
Senior Chaplain, Junior Chaplain and Intern Chaplain: staff roles always held
in the Chaplaincy department.

**Outsource**:
_Definition pending._

**Role title**:
What a role was called in a given staff year ("Department Overseer" for Head of
Department in 2019 and 2020). Each year shows its own titles, and renaming a
role never changes earlier years. See
[ADR 0015](../adr/0015-past-years-keep-their-role-titles.md).
_Avoid_: alias, display name

**Delegate**:
Someone set, for one staff year, to cover another person's approver steps
alongside them. A delegate can't approve their own work in the role they
cover.
_Avoid_: proxy, stand-in, backup approver
_In code_: `approverDelegations`

## Permissions

**Admin**:
A permission, not a role. The Director and the always-admin department are
always admins; other Staff are admins while an admin has chosen them. Nobody
changes their own role. See
[ADR 0018](../adr/0018-admins-are-chosen-not-derived.md).

**All views**:
What an admin sees by default: every list, queue and form any role would open,
read-only where the admin can't act. Grievances are not part of it.
_Avoid_: god mode, superuser

**Acting as**:
An admin's choice to see the app as one role instead of All views: the
Director, the Budget Manager, a Praise Manager, a campus leader, or the Staff
or Head of one department. It changes what they see, never what they can do.
See [ADR 0017](../adr/0017-admins-see-every-view-and-can-act-as-a-role.md).
_Avoid_: impersonation, view as
_In code_: `actingAs`, `persona`

**Home editor**:
A permission held by admins, the Marketing department and the Head of the
Engagement division: they edit the public Home tab.

## Announcements

**Announcement**:
A message from an admin to Leaders, sent to the bell, by push and optionally by
email to everyone or only to those with no push. It is **scheduled** until it goes out, then **sent**; a scheduled one
can be **cancelled**.
_Avoid_: broadcast, blast, notice

**All leaders**:
Every Leader in the current staff year. An announcement with no audience
chosen goes to all leaders.
_Avoid_: everyone, all staff

**Audience**:
Who an announcement goes to: chosen campuses, divisions and departments added
together and narrowed by chosen roles on the same assignment, or a list of
**specific people**. It is worked out again when the announcement goes out.

**No push**:
A recipient a push can't reach when the announcement goes out: they have
**notifications off**, or **no app**. The sender can email just these people.
_Avoid_: unsubscribed, opted out

## Mentoring

**Pairing**:
One campus leader and their mentor for one staff year. A mentee has at most one
mentor a year; a mentor may have many. Pairings never carry over.
_Avoid_: mentorship, match
_In code_: `mentorships`

**Mentee**:
The campus leader in a pairing.

**Mentor**:
Someone who is Staff that year and not also a campus leader, or an external
mentor.

**External mentor**:
A mentor from outside SOW's leaders, kept on a reusable list so they can be
paired again in later years.

**Imported pairing**:
A pairing copied once from the old SHED app's mentoring records.

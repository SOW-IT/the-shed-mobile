# Attendance

Roll-call at SOW events, and the Insights leaders read from it. Ported from
*time-to-rollcall*. Reads people and universities from [Org](./org.md) and
writes neither.

## People

**Member**:
A person in the attendance pool, with one member row for life. Most Members
have no account and no staff profile; every Leader is a Member too.
_Avoid_: attendee, participant, person
_In code_: `attendanceMembers`

**Staff on top**:
Staff is a layer over a Member, one staff year at a time. In a year where
someone has a staff profile with an assignment, their name, Campus and Role come
from it; in every other year they read as the plain Member underneath. See
[ADR 0009](../adr/0009-staff-on-top-of-members.md).
_Avoid_: overlay, shadow row

**Staff email** / **Personal email**:
A staff email lives only on a staff profile. A Member's own email is always
personal, and can never be an SOW address or anyone's staff email.
_Avoid_: work email, org email (for the personal one)

**Staff leaver**:
Someone who held a staff profile last staff year and holds none this year.
Nothing moves when they leave; from the new year they simply read as their
plain Member.
_Avoid_: alumni (that's a Role set when someone graduates), ex-staff

**Home campus**:
The Campus a Member belongs to. It may be a Campus where SOW runs nothing.
_Avoid_: member campus, university

**Role**:
What a person is, worked out and never typed in: their staff profile's role
that year, else a hand-set Visitor or Alumni, else their Insights category at
their Home campus, else **the Member Role**, the fallback when nothing else
applies.
_Avoid_: status, type, Guest

**Other Information**:
A free-text field about the person. Notes about one event belong on that
event's sign-in instead (**Notes for this event**).
_Avoid_: notes (for the member field)

**Locked option**:
A choice on a member field that comes from Org and can't be deleted: the Campus
field's Universities, and the Role field's roles.

**Event guest**:
Someone signed in to one event by name only, like a member's parents at a
one-off night. They count in that event's headcount but are not a Member, so
they appear in no member list, merge or Insights built from people.
_Avoid_: guest (alone), temporary member, Visitor

**Member profile**:
One person's page: what they have come to and led, across the whole of their
time at SOW, whatever their Role was then. It is the Member, seen over time,
and never a second record. Any Leader can see it, and so can the person, without
Other Information or how regular Insights calls them. See
[ADR 0028](../adr/0028-accounts-belong-to-a-member.md).
_Avoid_: staff profile (that's one staff year, in [Org](./org.md)), account,
member page

## Merging

**Merge**:
Folding two records of one person into one, keeping every sign-in. Someone who
is Staff in the year being viewed can't be merged away, and two people who were
Staff in the same year can't be merged.
_Avoid_: combine, dedupe, delete (deleting throws attendance away)

**Suggested merge**:
A Staff member of the current or next staff year whose name looks like a
Member not yet linked to anyone's staff profile. Shown on Possible duplicates
for a leader to merge or mark "Not the same".

**Suggested member pair**:
Two plain Members who may be one person entered twice: similar names, the same
Home campus, and never signed in to the same event. Shown on Possible
duplicates.
_Avoid_: duplicate (a leader confirms each one)

## Events and roll-call

**Sub-group**:
What Attendance slices by: that staff year's Universities plus the org-wide
`"SOW"`, which is never a University.
_Avoid_: group, campus, university

**Host**:
The first Sub-group on an event, the one that runs it. Under any other Sub-group
the event is "shared with us".

**Collaborative event**:
An event with more than one Sub-group. It appears under each.

**Multi-day event**:
An event that ends on a later day than it starts, like a camp. Still one event
with one sign-in per Member; it belongs to the day it starts.
_Avoid_: per-day attendance, series

**Roll-call**:
Signing Members in and out of an event. Once an event ends, a sign-in made
during it can only be undone for a short while.

**Roll call order**:
The order "Not signed in" lists people: most likely to come first, from how
recently and how often they've come to similar events. See
[ADR 0014](../adr/0014-precomputed-roll-call-order.md) and
[ADR 0016](../adr/0016-roll-call-lists-the-likely-fifty.md).
_Avoid_: frequency score, roster order

**Sign-in tag**:
The Newcomer or Visitor label beside a name on an event's sign-in screen, so a
leader can welcome them.
_Avoid_: badge (that's the campus pill)

**Self check-in**:
An event's QR code that lets a person sign themselves in by name. Each one
becomes a **check-in request** that a leader confirms against a Member or
dismisses, except from someone signed in to the app whose account is matched to
a Member: they are signed straight in. See [ADR 0012](../adr/0012-check-in-links-open-the-app.md).
_Avoid_: self sign-in, kiosk

**Known phone**:
A phone with a confirmed check-in request under a name. It is signed straight
in the next time it checks in under that name.
_Avoid_: trusted device, remembered member

## Insights

**Weekly**:
A campus's weekly meeting: an event marked with a Term and week, named by its
week code ("T3W5", "S2W5"). It counts as held only if someone signed in. A
weekly shared between campuses isn't any campus's weekly. See
[ADR 0010](../adr/0010-weekly-is-its-mark.md).
_Avoid_: meeting, event (for this)

**Term**:
A run of a campus's held Weeklies, worked out from their dates and named by the
month it starts. UNSW runs Terms (T1–T3); other campuses run **Semesters**
(Sem 1, Sem 2). Terms use calendar years, not staff years.
_Avoid_: semester (for UNSW), staff year

**Regular** / **Irregular**:
For one Term, a Regular came to at least half its held Weeklies, counting last
Term's too until four have been held; an Irregular is anyone else who came. See
[weekly-insights.md](../weekly-insights.md) for the full rules.
_Avoid_: member, active, inactive

**Newcomer**:
Someone whose first-ever Weekly at this campus was this Term, until they've
come four times at the Regular share, when they count as Regular.
_Avoid_: new member, first-timer

**Visitor**:
Someone from another Home campus who has come to few of this campus's Weeklies
this Term, or anyone a leader has marked as a Visitor.
_Avoid_: guest (an account, see [Org](./org.md), or an Event guest), other
campus

**Needs follow-up**:
The current Term's list of Regulars who missed the last two Weeklies, then
recent Newcomers who missed the last one. A prompt, never a judgement.

**Snapshot**:
A precomputed Insights total for one Sub-group, one range and one staff year.
Insights reads Snapshots and Weeklies, never raw attendance.
_Avoid_: aggregate, cache, rollup

**Nightly rebuild**:
The overnight work that refreshes Snapshots, Weeklies, General's staff trends
and roll call order. A roll-call change shows in Insights the next morning.
_Avoid_: dirty, dirty recompute

**TWIG** / **PPN**:
In SOW Insights, a TWIG is an event tagged TWIG and not PPN; a PPN is tagged
both (SOW's monthly night). A campus PPN has the PPN tag alone. See
[sow-insights.md](../sow-insights.md) and
[ADR 0011](../adr/0011-sow-twig-ppn-insights.md).

**TWIG absence request**:
A campus leader asking the Human Resources division to excuse them from a
TWIG, for a TWIG event or a day. **Approved leave** excuses the absence but
isn't attendance. From 2027, a TWIG absence without approved leave is
**flagged** ("absent without leave") once the TWIG has ended. Until then it
reads **pending** while a request is pending, and is only noted otherwise;
absences before 2027 are only noted. HR's decision is final: a leader who was declined can ask again
with a new reason, and HR decides that newer request, the one Insights goes
by. An approval stands; it can't be asked about again. A leader whose staff profile has no linked member can't ask. See
[sow-insights.md](../sow-insights.md), "Absences".
_Avoid_: leave form, sick note, excuse

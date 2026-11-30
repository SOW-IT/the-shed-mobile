# Design Requests

Staff ask the Marketing team to design something: a poster, a reel, merch.
Not for events: an event's design and promotion is the Marketing form of its
[event request](./event-requests.md). This context owns the design request,
its review and its conversation. Who approves and who does the work comes from
[Org](./org.md).

## Language

**Design request**:
One ask of the Marketing team, named by what it asks for ("Design request:
Booklet, Poster"). Only the requester, the Marketing team and admins
(read-only) see it.
_Avoid_: request (alone, which means a reimbursement), design ticket, job,
brief

**Form**:
The questions a requester answers. They are defined on the server, so a
question changes with a backend deploy rather than an app release.
_Avoid_: schema, template

**Answers**:
What the requester filled in, one per question. The requester can edit them
until the design request closes, and Marketing is told what changed.

**Marketing Head**:
The Head of the Marketing department for the staff year, with their delegates.
The only person who approves or declines. The Head's own design requests are
approved automatically; a delegate's own one waits for the Head.
_Avoid_: design lead, approver

**Marketing team**:
The staff year's Marketing department and its Head. Anyone on it can mark an
approved design request complete. The team's emails go to one shared inbox.

**Marketing queue** / **archive**:
The team's two views. The queue is every open design request from any year;
the archive is every design request, by staff year, for looking back.

**Status**:
`Waiting for approval → Approved → Complete`, or closed early as `Declined`
(by the Marketing Head, with a reason) or `Cancelled` (by the requester).
Waiting and Approved are **open**. Nothing is deleted.

**Legacy request**:
One of the design requests imported from the old web app. It keeps its old
number and dates, and the questions the old form didn't ask are empty.

Reminders, the daily digest and Waiting since are shared with the other
request contexts; see [Shared language](../../CONTEXT-MAP.md#shared-language).
Here, a reminder goes to the Marketing Head while a design request waits for
approval, and to the Marketing team once it is approved and not yet finished.

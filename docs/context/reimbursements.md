# Reimbursements

Staff spend their own money on SOW's behalf and get it back. This context owns
the approval chain and the money. It owns no org structure: who may approve
what is a question for [Org](./org.md).

## Language

**Request**:
A claim to be repaid money already spent, moving through the approval chain.
Written alone, "Request" always means this; every other kind of request in the
app is named in full.
_Avoid_: claim, expense, reimbursement (for one Request)

**Approval chain**:
The fixed order a Request goes through:
`Submit → Head of Department → Budget Manager → (Director, at or above the threshold) → Finance Head → Receipt → Payment`.
Each step is actioned only by its approver or their delegate, only in order,
and never on their own Request.
_Avoid_: workflow, pipeline, approval flow

**Step**:
One position in the approval chain, with its own approver and its own state.

**Auto-approval**:
A step that passes on its own because its approver is the requester. Finance
department Requests have no Head of Department step at all.
_Avoid_: skip, bypass

**Budget Manager**:
The one approver per staff year who reviews every Request after its Head of
Department. Always a member of the finance team.
_Avoid_: budget holder, finance approver

**Director threshold**:
The amount, set per staff year, at or above which a Request needs a Director
step. Separate from the event Director threshold in
[Event Requests](./event-requests.md).

**Deadlock prevention**:
Refusing a submission when the staff year lacks an approver that Request would
need, so it never gets stuck halfway. The error names the missing approver.

**Receipt**:
Proof of spending, attached after approval and before payment. A Request exists
well before its receipt does.

**Receipt file**:
The uploaded file on a Receipt. Kept for the current and previous staff years
only; after that the Request keeps the file's name but the download is gone.
_Avoid_: invoice

**Past years**:
Requests from before the current staff year, on the **Past** tab. A Request
belongs to the staff year it was made in, even when it was reviewed in the
next.
_Avoid_: history, archive

**Nudge**:
A one-off ping from the requester, or an approver who has already approved,
to whoever the Request is waiting on. At most one per person per Request per
day.
_Avoid_: reminder (that's the automatic morning one), chase

**On the request**:
The people who may see a Request, its trail and its comments: the requester,
the finance team, its approvers and their delegates, anyone who has actioned
it, and admins (read-only).
_Avoid_: participant

**Step timing**:
How long each step waited before it was actioned over a staff year: the median
and longest waits, and who actioned it most.

Reminders, the daily digest and Waiting since are shared with the other
request contexts; see [Shared language](../../CONTEXT-MAP.md#shared-language).

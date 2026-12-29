# An account belongs to a Member

A Member has had one row for life since [ADR 0009](./0009-staff-on-top-of-members.md),
but an account has only ever been matched to Staff, by their SOW email. For a
profile that follows someone from member to leader to alumni, and for REAP
groups people join themselves, an account has to say which Member it is. So an
account links to one Member, and one Member can have several accounts: a leader
often has their own Google or Apple account and, later, a `sow.org.au` one. What
a person writes belongs to the Member, so it follows them between the two.

An account links by itself only when its verified email is the one on a Member.
A matching name never links anyone: names clash, and a wrong link shows one
person another's history. Someone with no match becomes a new Member at once, so
a group link works straight away, and looks like a duplicate until a leader
merges them on Possible duplicates, which keeps every sign-in.

## Considered Options

**A separate profile record for accounts.** Rejected: it would be a second
record of one person, to be kept in step with the Member, which is the drift ADR
0009 removed.

**Ask the person to pick themselves from a list.** Rejected: it shows strangers
the names of members, and anyone could claim to be anyone.

**Hold them at the door until a leader matches them.** Rejected: the first thing
a new person would see is a wait.

## Consequences

- Any Google account can sign in, as a Guest with no staff access. Today only
  `sow.org.au` ones can.
- Merging two Members must also move their accounts, REAP groups and Study notes.
- Deleting an account deletes its Study notes and leaves the Member and their
  attendance, which only an admin can delete.

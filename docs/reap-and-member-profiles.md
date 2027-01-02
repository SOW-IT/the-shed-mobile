# REAP and member profiles: the plan

Agreed with Daniel on 29 December 2026, over three rounds of questions. The
words are in [REAP](./context/reap.md) and [Attendance](./context/attendance.md),
and why accounts belong to Members is in
[ADR 0028](./adr/0028-accounts-belong-to-a-member.md). Four pull requests, in
this order, each useful by itself.

## 1. Member profiles

- Any Google account with a verified email can sign in, as a Guest with no staff
  access, once the Google sign-in is open to people outside SOW. Accounts on
  SOW's old domain still can't.
- An account is matched to the Member with its verified email. Signing in never
  makes a new Member; joining a REAP group does, in part 3.
- A matched account is signed straight in at an event's check-in code.
- A leader's own account and their `sow.org.au` one open the same profile, when
  the own account's email is on the Member and on no other.
- The profile shows weeklies, events, and roles over the years: Member, Student
  Leader, Staff, Alumni. Marking someone as Alumni saves the year.
- Any Leader can see a profile, and so can the person, without Other Information
  or how regular Insights calls them.
- Deleting an account leaves the Member and their attendance.

## 2. Studies

- The Study team is a team job, Training and Development to begin with. Admins
  can edit too.
- The editor has headings, text, Bible passages and questions, in parts, on a
  phone or the web, with a preview. PDFs attach to a part and open in the
  phone's own viewer, so no store build is needed.
- Drafts, published and retired; tags from a list the Study team keeps.
- Edits reach every group at once. Notes on a question since removed are kept.
- Any Leader can browse the library.

## 3. REAP groups

- Any Leader can start one, at one Campus or none, with more than one group
  leader if they like, and pick a published Study.
- People join by invitation or by the group link, and become a new Member if
  their account matches nobody. One that looks like somebody already there shows
  on Possible duplicates. A leader can also add a Member
  who has no account.
- Members read each part in the app and write notes beside the questions. Notes
  are private, and an answer can be shared with the group.
- Two notifications: an invitation, and the group starting a new Study.
- An ended group can only be read.

Built as two pull requests: the groups, then the notes. Decided while building:

- An invitation is for a Member who has an account. One without is put in at once.
- Someone new is asked for their name if their account has none, and for their
  campus if the group has none, so Possible duplicates can match them.
- The last group leader can't leave or step down. If they stop being a Leader in
  SOW, or their Member is deleted, any Leader already in the group can run it and
  become its group leader. For a group with no Leader in it, an admin can.
- An ended group can't be started again, and its link stops.
- For now the REAP screen is in the menu for staff only, not campus leaders
  (Daniel, 31 Dec). Links and notifications still open a group for anyone in it.
- Shared answers show only while their writer is in the group. Someone who comes
  back finds their notes again.
- A note kept on a removed question shows under Removed questions in its part.
- Merging two Members with a note on the same question keeps both, each private
  or shared as it was, and the person can delete the second.
- A note is kept on the device until it's saved, for the account that wrote it.
  One changed on another device since is kept as well, as in a merge. One that
  can't be saved is shown to its writer, to copy or delete.
- Signing out sends what's waiting first. What can't be sent stays on a phone
  for that account, and is deleted from a browser, which says so first.

## 4. REAP meetings

- A group leader adds a meeting, picks the part it covers and ticks off who came.
- REAP groups and meetings show on the Member profile, and never in Insights or
  on the shared calendar.
- Admins see every group, by campus: its leaders, people, Study and attendance,
  and never private notes.

Decided while building:

- A meeting is added once it has happened, never for a day to come.
- Who came is ticked from the people in the group. Someone who leaves later stays
  ticked, and a part since taken out of the study stays on its meeting.
- The group sees when it met, the part and how many came. Its group leaders and
  admins see who.

## Not in this plan

The leadership program, clans, the campus leaderboard, and spending SOW coins on
discount codes. Taking the mental health content off Home is a small pull request
of its own.

## Before members can use Google

The Google sign-in's audience has to be External, in Google Cloud.

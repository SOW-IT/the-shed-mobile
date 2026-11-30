# Praise List

The worship songs SOW plays at weeklies and events, and the song requests that
add to it. This context owns the songs, their review and the duplicate checks.
Who may request comes from that year's staff profiles, and who reviews comes
from the staff year's settings in [Org](./org.md).

## Language

**Song**:
One recording: a title, artist and link (Spotify, YouTube or any other), with
optional artwork, recording code (ISRC) and note. It is **Pending** until a
Praise Manager reviews it, then **Approved** or **Declined**.
_Avoid_: track, music request
_In code_: `musicRequests`

**Praise List**:
Every Approved song. Only Leaders of the current staff year open it.
_Avoid_: playlist, song list

**Song request**:
A Pending song and the person who asked for it. Asking for several songs at
once makes one song request per song.
_Avoid_: request (alone, which means a reimbursement), submission, ticket

**Praise Manager**:
Someone an admin has chosen for one staff year to approve and decline song
requests. Their own songs go straight onto the Praise List. Last year's Praise
Managers can't review during the rollover grace.
_Avoid_: worship leader, music admin, reviewer

**Song history**:
Who suggested a song and when, then who approved or declined it and when.
_Avoid_: audit log

**Release date**:
The release date of a Spotify song's album, looked up after the song is saved.
Other links have none.

**Same recording**:
Two songs with the same Spotify track, YouTube video or ISRC. A recording that
is Pending or Approved can't be requested again.
_Avoid_: duplicate (alone), copy

**Possible duplicate**:
A different recording with the same title and artist. The requester is asked
before sending.

**Declined before**:
A song whose only match is Declined. It blocks nothing: it can be requested
again as a new song request, and the declined one stays as it was.
_Avoid_: rejected, blocked

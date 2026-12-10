# The Plains: Convex numbers each visit, and the newest visit wins

A map room saves each player's milestones to Convex in numbered batches, so a
resend counts once. Until PR 8 the numbers came from the profile's single
`batch`, read when the room let the player in. The same account in two rooms
at once (two copies of a map, two maps, two devices, or a reconnect racing a
stale room) made both rooms send the same number, and Convex dropped the
second as a resend. Combat must never call Convex, so the rooms can't ask
Convex for a number per save, and they can't talk to each other.

So Convex numbers each admission instead: the room's join (`plains.admitFor`)
adds a **visit** to the profile, and every save carries its visit and a batch
counted from 1 within it. Convex keeps a high-water batch per visit (the
newest 8 visits). Two rooms can never share a number, and a resend still
counts once.

The same account may be admitted to two rooms; **the newest visit wins once it
has saved**. A visit is overtaken only when a newer one has saved a batch, so an
admission that never plays (a phone that hung up mid-join) pushes no one out.
An overtaken room's next save is applied once (its kills, EXP, spoils, deaths and
potions count), but its HP is not kept, and Convex answers `replaced`. The
older room then closes the phone's socket with `replaced`, which every
released app already shows as "on another device or tab".

## Considered Options

- **Refuse a second admission while another room holds the person.** Convex
  can't tell a live room from one that crashed or lost its socket without a
  heartbeat from the room, which is a Convex call outside admission. A stale
  hold would lock the person out of the fields.
- **Refuse an older visit's saves.** Simpler, but a phone that fought on for
  a minute in the older room would lose those kills, which is the loss this
  change is meant to stop.
- **A batch range per admission on the single `batch`.** Two rooms' ranges
  still interleave, and one high-water number refuses whichever lands second.
- **A table row per visit.** Unbounded growth for no gain: 8 visits on the
  profile covers the 30 minutes a room keeps a departed player's unsaved
  claims, unless someone is admitted 8 more times within them.

## Consequences

- An older room keeps the person standing in it until the newer room has
  saved and the older one saves again, or until they leave. Its saves can't collide, so nothing is lost meanwhile.
- A claim from a visit that has fallen out of the newest 8 is refused.
- Every admission writes the profile once. Combat still writes nothing.
- Rooms on the old protocol (no visit) keep the profile's `batch` and its old
  collision until the worker is redeployed; `/plains/join` stays for them.

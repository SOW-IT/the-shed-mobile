# The Plains: an upgrade is saved beside the skill it came from, and older phones are told the skill's name

A class skill at rank 10 opens two upgrades, and the one you choose replaces it in the skill slot (Daniel, 8 Dec 2026). Phones keep an older app for days, and an older app knows only the twelve class skills: it drops ids it doesn't know from `jobSkills`, and its drawing code has no entry for a cast it has never heard of. So an upgrade is saved in its own optional field on `plainsProfiles`, and the skill it came from stays in `jobSkills` at rank 10. The map room, which knows each phone's app version, treats a cast of the parent by someone who has its upgrade as a cast of the upgrade, and sends upgrade casts to older phones under the parent's name. An older phone keeps its slot, does the upgrade's damage (the room decides every hit) and draws the parent's effect until it updates.

## Considered Options

- **Add the upgrades to `jobSkills` and remove or keep the parent there.** One list, and the points sum stays simple. But an older app filters the unknown id out: with the parent removed its slot goes empty and the player loses the skill on that phone; with the parent kept, nothing in the row says which entry fills the slot without the newer code.
- **Send every phone the real id and let older ones ignore it.** Older apps treat any id that isn't a class skill as a beginner skill (`castName`, `castLasts`), and looking up its name reads a table entry that isn't there. PR 1 tests an upgrade cast against a released version rather than trusting this reading.
- **Hold upgrades back until every phone has updated** (a minimum app version, as classes had at 2.16.0). It works, but a merged feature is meant to be available, and the room can already tell versions apart.

## Tested against a released app (8 Dec 2026)

The web build of 2.17.34 (the release before this change), pointed at this branch's room and Convex functions on a local backend:

- **Watching.** A 2.17.34 Mage stood in The Plains 1 while a branch-build Mage cast Triple Claw three times. The branch build's own messages named `tripleclaw` (3 casts, 5 hits on Lv. 1 snails that die to one claw); every message to the 2.17.34 app named `twinclaw` (3 casts, 5 hits, the caster's `cast`), none named an upgrade, it drew the claws, stayed in the map and logged no error.
- **Playing.** The player who took Triple Claw then signed in on 2.17.34. Its Skills window showed Twin Claw 10/10 on Q and no second row. Pressing Q sent `twinclaw`; the room cast the upgrade and answered with `twinclaw` casts and hits, which the app drew. No error.
- **Points.** That Skills window showed 3 points where 1 was left (it doesn't count the 2 in Triple Claw). Spending the one that was real worked. A Mage with none left (Twin Claw 10, Fireball 3 at Lv. 20) was also shown 3: the spend was refused in the window with "You have no class points left. You get one each level." and nothing changed.
- **Fireball.** The same two runs with a Fireball: the 2.17.34 app was sent `twinclaw` for every cast and hit and drew claws on the monster; it has no ball or burst to draw.
- The room's messages to a phone that didn't say `upgrades` never name an upgrade (pinned in `shared/plainsRoom.test.ts`). Convex's `mine` does return `jobUpgrades` to every app; an older app doesn't read it.

How the room knows: a phone that can draw upgrades says `upgrades: true` in its hello. The room can't compare versions here, as the version this ships in isn't known until the PR merges.

## Consequences

- An older app's Skills window counts only `jobSkills`, so it shows the points spent on upgrades as free. Convex refuses the spend ("You have no class points left").
- Points spent are the sum of both fields; a class reset clears both.
- A third layer later is another entry in the same field, keyed by the upgrade it came from.

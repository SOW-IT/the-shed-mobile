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

## A second round of upgrades (8 Dec 2026, PR 2)

`upgrades: true` says a phone can draw upgrades, not which ones. Warp, Nova Step, Sanctuary and Guardian Light came one release after Triple Claw and Fireball, so 2.17.38 says `upgrades: true` and has no drawing code for them. Each upgrade row now carries the round it came in (`set`: 1 for Twin Claw's pair, 2 for these four), and a phone says the latest round it can draw: `upgradeSet: 2` beside `upgrades: true`. A hello with `upgrades: true` and no round is round 1. To a phone on an earlier round the room names a later upgrade by the skill it comes from (`knownBefore(skill, set)`), exactly as it does for a phone from before upgrades, and leaves it out of the welcome's `jobUpgrades`. A later class's PR adds a round and raises `UPGRADE_SET`; nothing else in the room changes.

Two things these four needed beyond a name:

- **Held against pressed.** Group Heal is held and let go; Guardian Light is one press. An older phone sends `charge` then `release` for Group Heal: for a Mage who took Guardian Light the room drops the `charge` and treats the `release` as the press.
- **The wormhole's drag.** The hit carries `pull` (the wormhole's middle). An older phone is sent `pushedFrom` instead, a point on the monster's far side, which 2.17.38 already plays as a push; a phone from before that sees the monster slide when its next position arrives.

Tested as PR 1 was, against the web builds of 2.17.38 (round 1) and 2.17.37 (before upgrades), pointed at this branch's room and Convex functions on a local backend:

- **Watching.** One Mage on each stood in The Plains 1 while branch-build Mages cast Warp, Guardian Light, Nova Step and Sanctuary. Each was sent 6 messages naming `blink` and 2 naming `groupheal`, 4 hits with `pushedFrom` from a wormhole that caught a snail, and none naming an upgrade or a `pull`. Both stayed in the map and logged no error. (`shieldUntil` on the fighter is sent to both; they don't read it.)
- **Playing.** The Mage who took Warp and Guardian Light, then the one who took Nova Step and Sanctuary, signed in on each version. Pressing Blink sent `blink:cast` and moved them 5.1 units, the upgrade's distance at rank 3 (Blink at rank 10 is 4.85). Holding and letting go of Group Heal sent `groupheal:charge` and `groupheal:release`: Guardian Light healed 64 HP at once, and Sanctuary, laid where the Mage stood, 90 HP over its 6 s (52 for the last Mage, who was then full). Nothing sent to them named an upgrade of the second round, and nothing they sent did. No error on either version.
- **Skills window.** 2.17.38 shows Twin Claw's pair as before and no row under Blink or Group Heal; 2.17.37 shows no second row. Both show 0 points for these Mages, who have none.

## A third round (9 Dec 2026, PR 3)

The Archer's six (Triple Shot, Piercing Arrow, Pinning Shot, Scatter Shot, Arrow Storm, Falling Star) are round 3, and this build says `upgradeSet: 3`. As the second round said, nothing else in the room changed: a phone on round 2 (2.17.44) or earlier is told each by the skill it comes from. None of the six needs more than the name: each is pressed or held exactly as its parent is, so an older phone's press casts it. Falling Star's 0.3 s hold is Arrow Rain's shortest, so any hold an older phone sends for Arrow Rain lets it go. The pin travels on the monster (`pinnedUntil`), which an older phone ignores. Tested in `shared/plainsRoom.test.ts` ("the third round of upgrades"): what phones on rounds 3, 2, 1 and before upgrades are sent for a Piercing Arrow and a Falling Star, their welcomes and their running cooldowns.

## A fourth round (9 Dec 2026, PR 4)

The Rogue's six (Triple Stab, Backstab, Shadow Step, Smoke Bomb, Blade Storm, Dagger Volley) are round 4, and this build says `upgradeSet: 4`. A phone on round 3 (2.17.45) or earlier is told each by the skill it comes from. Five are pressed or held as their parent is. Backstab is pressed but comes from Twin Stab, which is held: the room takes Twin Stab's charge and release from any phone as a Backstab press (`pressOnly`), so an older phone's hold casts it on letting go. Shadow Step's primed stab travels on the fighter (`primedUntil`) and Smoke Bomb's lost chase on the monster, neither of which an older phone reads. Tested in `shared/plainsRoom.test.ts` ("the fourth round of upgrades"): welcomes on rounds 4, 3, 1 and before upgrades, a Backstab told to older phones as Twin Stab, and `primedUntil` kept from a phone from before classes.

## A fifth round (9 Dec 2026, PR 5)

The Warrior's six (Crushing Blow, Whirlwind, Stunning Charge, Trample, Fortress, War Cry) are round 5, and this build says `upgradeSet: 5`. A phone from before this build (round 4 or earlier) is told each by the skill it comes from. Each is pressed or held as its parent is: Cleave's two are held with the same shortest and longest hold, so an older phone's Cleave hold and release casts either. A stun travels on the monster (`dazedUntil`) and Fortress's no-knockback on the fighter (`steady`), which an older phone ignores; a War Cry's guard on other players is their `wallUntil`, which every phone with classes already draws. Tested in `shared/plainsRoom.test.ts` ("the fifth round of upgrades"): welcomes on rounds 5, 4, 1 and before upgrades, a Crushing Blow told to older phones as Cleave, a stun sent to every phone, and `steady` kept from a phone from before classes.

## A sixth round: the Mage's layer 3 (18 Dec 2026, skills rework PR 3)

The Mage's six layer 3s (Claw Barrage, Pyroblast, Singularity, Shock Step, Hallowed Ground, Lifeward) are round 6, and this build says `upgradeSet: 6`. Each grows from one upgrade (`from` is the upgrade), opens at that upgrade's top rank, and is saved in `classRanks`, with its old-rank copy in `jobUpgrades` beside the upgrades. A phone on round 5 or earlier is told each by its upgrade (Claw Barrage as Triple Claw), and one from before upgrades by the class skill (as Twin Claw): `knownBefore` steps back one layer at a time. `classRanks` and `jobUpgrades` are sent to an older phone without what it doesn't know, so its Skills window shows the points spent on a layer 3 as free, and Convex refuses the spend. A press of the skill or the upgrade casts the layer 3 (`deepestTaken`), so an older phone's press works. Pyroblast's and Hallowed Ground's burns are hits with no `from`, and Singularity's collapse is the wormhole's last pulse, so every phone draws them as damage numbers. Lifeward's ward travels on the fighter (`wardUntil`), stripped for phones from before classes, and a saved fall is a heal with `saved: true`, which an older phone shows as a heal. Tested in `shared/plainsRoom.test.ts` ("the sixth round: the Mage's layer 3") and `shared/plainsMageLayer3.test.ts`.

Paths switch at Wilfred (`resetPath`): a layer 3 alone for 50 coins, or an upgrade with its layer 3 under it for 100, their ranks back as points. The class reset (200 coins) is unchanged. The coin ledger has a new kind, `path-reset`.

## A seventh round: the Archer's layer 3 (19 Dec 2026, skills rework PR 4)

The Archer's six (Deadeye, Ballista Bolt, Nailing Shot, Suppressing Fire, Storm Wall, Starfall) are round 7, and this build says `upgradeSet: 7`. They are saved and told to older phones as the Mage's are: a round-6 phone hears Deadeye as Triple Shot, one from before upgrades as Double Shot. Two casts change more than the name. A Storm Wall's `size` is the wall's length, so told as an Arrow Storm (or an Arrow Rain) it is halved, and that phone draws a circle across the wall. A Starfall told as a Falling Star has `lasts` of its first star's landing, so that phone's one star lands with the first. Storm Wall's and Starfall's casts carry the aim's heading (from the Archer to the spot), which the wall and the three marks are drawn from. Nailing Shot's bonus (`nailedUntil`) and Suppressing Fire's hold (`hushedUntil`) travel on the monster; an older phone ignores them. A Ballista Bolt's first hit carries `burst`, which this build draws as a shock ring and an older one ignores on an arrow. Tested in `shared/plainsRoom.test.ts` ("the seventh round: the Archer's layer 3") and `shared/plainsArcherLayer3.test.ts`.

## An eighth round: the Rogue's layer 3 (19 Dec 2026, skills rework PR 5)

The Rogue's six (Flurry, Assassinate, Twin Shadows, Smoke Screen, Cyclone, Barbed Volley) are round 8, and this build says `upgradeSet: 8`. They are saved and told to older phones as the Mage's and the Archer's are: a round-7 phone hears Cyclone as Blade Storm, one from before upgrades as Fan of Knives. Barbed Volley's barb travels on the monster (`barbedUntil`), and the hit that tears it out is marked `torn`; Twin Shadows' second primed stab travels on the fighter (`primedStabs`); a hit that makes Assassinate ready again is marked `again`. An older phone ignores all three: it draws a Twin Shadows with one glow, and starts Assassinate's cooldown on its own screen after a kill, though the room lets the Rogue cast it again at once. A Cyclone's Rogue walks at 60% of their pace while it spins, which an older phone doesn't predict: it corrects their place as the room's states come in. A torn barb, like a burn's tick, is marked `burn` and pushes nothing; a phone from before round 6 doesn't know `burn` and plays a knockback for any of its own hits that names a skill, so it is told either as a plain hit with no skill (from 19 Dec 2026, Pyroblast's burn too). Tested in `shared/plainsRoom.test.ts` ("the eighth round: the Rogue's layer 3") and `shared/plainsRogueLayer3.test.ts`.

## Consequences

- An older app's Skills window counts only `jobSkills`, so it shows the points spent on upgrades as free. Convex refuses the spend ("You have no class points left").
- Points spent are the sum of both fields; a class reset clears both.
- A third layer is another entry in the same field, keyed by the upgrade it came from (round 6, the Mage, 18 Dec 2026; round 7, the Archer, and round 8, the Rogue, 19 Dec 2026).

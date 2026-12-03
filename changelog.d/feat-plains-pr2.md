### Added

- **The Plains are shared.** Everyone in The Plains 1 now sees each other and fights the same snails, in rooms of up to 20 that run on a Cloudflare Durable Object. Your phone only sends its joystick and attack; the room decides every hit and saves your EXP, levels and shells to the app in batches, so nobody can claim a kill they didn't make.
- **Quests and a signpost.** A signpost by The Plains portal in the Garden explains how to play and offers the first quest, Snail trouble: beat 12 green snails for 3 SOW coins. In The Plains, a Quests button by Leave lists your quests, and your count shows on the right each time you beat a snail.

### Changed

- The Plains are closed in the production app for now: the Garden has no portal or World map, and the backend refuses the trip, so only the staging app can play.

- The Garden's portal to The Plains now looks like the portal inside The Plains, a little smaller, and stepping anywhere on it takes you through, not only its middle.
- In The Plains the minimap sits closer to the left edge and the chat log is bigger: five lines, and wider.
- Your sword swings the way you face: north, south and diagonals sweep an arc that way instead of the side-on chop.
- Your own walking and swings start the moment you press, without waiting for the room, so a slow connection no longer makes you stutter.
- The Plains are always played sideways on a phone, like Swoop and Mystic Man: an iPhone turns to landscape, and where it can't (or in a phone browser held upright) The Plains are drawn turned for you to hold the phone sideways. They stay that way while the connection drops and comes back.
- Snails and other players glide between the room's updates instead of jumping every tenth of a second. On a jittery connection they're drawn a little further behind, just enough that a late update no longer makes them jump.
- Your own fighter walks at an even speed from your joystick or tap alone; where the room disagrees, the difference is worked off over a few frames instead of tugging you back with every update.
- Your hits land on screen the moment your swing connects: a short hit-stop, the flash, the damage number and the full knockback, all at once, with no waiting for the room. The room checks the hit against where you saw the snail, so a hit you saw land counts. One the room didn't count blends back instead of snapping.
- A snail only hurts you when you see it reach you: your phone tells the room about the bump, and you're pushed back and see the damage straight away. The room checks the snail really was near you, and a snail that stays on you for a second hurts anyway.
- On iOS the attack button sits closer to the right edge, with half the gap it had. On web the skill rings show their keys: Q, E, R and F.
- While you're locked onto a snail you always face it, from the moment you lock on, even while walking another way.
- The minimap and the chat log fade when you or a snail are under it, so you can see what's behind it.
- You can chat in The Plains: a Chat button by Settings opens the chat box over the field.
- At the bottom edge of a map the view moves on a little, so you're never drawn under the HP and EXP bars.
- Stopping no longer slides you back on a slow connection, and the room sends far less each second: names and looks once, positions rounded.
- Putting the app in the background (or hiding the tab) takes you out of the room, so snails stop hitting you and nobody sees you standing there; coming back rejoins. A phone the room stops hearing from is dropped after 8 seconds.
- "Joining the field…" shows until the field is drawn, instead of a blank field with 0 HP.
- Green snails are a little smaller and a little slower: they wander at 0.42 of your walking speed (was 0.5) and chase at 0.58 (was 0.65).

### Fixed

- A snail fading away after it's beaten is drawn behind anyone standing in front of it, instead of over them.

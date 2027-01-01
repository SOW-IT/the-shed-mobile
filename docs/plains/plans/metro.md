# The Metro: a design to build from

A plan for a new area, worked out with Daniel in rounds, in the style of `docs/plains/plans/caverns.md`. Nothing is
built yet. The drawings are `metro/metro-maps.png` and `metro/metro-train-mock.png`
(`node docs/plains/plans/metro/draw.mjs`, from `metro/layouts.mjs`).

**Redrawn on curves, 2 Jan 2027** (`feat/plains-redraw-metro`): the shapes and numbers below are the first ones. Today's are in
`map-layouts/layouts.mjs` and DESIGN.md, "The Metro redrawn on curves".

Status, 15 Dec 2026: **round 1 answered, "go for it" (1:02pm): every recommendation stands.** The build follows
"Build plan", in its own PRs.

## Daniel's words

- 13 Dec, 11:19am, while brainstorming new maps: "do a metro after the revamp pr and the kaverns pr".
- The orchestrator's reading, told to him at 11:21am and not corrected since: a new map area, an underground railway,
  started once the map layouts revamp (#927 and its build, PRs up to #958) and The Caverns (#928 to #951) had merged.
  Both have.
- 15 Dec, 1:02pm, to round 1's five questions: "go for it".

Standing decisions that apply (Daniel, earlier): damage scales with level; 2 coins a spoil from Lv. 30 to 60; the
hardship comes from how many monsters there are, not how hard each is to kill (5 to 10 hits a kill is the guide);
each monster family moves and animates differently; a merged feature is open to everyone, with no flags or closed
lists; names, monsters and art are ours, nothing copied from another game.

## Agreed

- A new area, **The Metro**: an old underground railway under the island.
- It comes after The Caverns.
- **Round 1, all five as recommended** (1:02pm, "go for it"): Lv. 65 to 75 with the cap raised to 75 in its own PR
  first; four maps in from The Desert 3, gates drawn as train doors, no tunnel to The Caverns 4; trains every 20 to
  30 s, 20% of your HP and never your last, 30% of a monster's, no riding; the seven monsters as placed; the Runaway
  Engine with its levers, the Lv. 70 weapons and armour, and the Engineer's plate.

## Picked (mine to choose; say if any is wrong)

1. **Class points past 60 have nothing to buy for now** (from Lv. 67). Something to spend them on is a later design.
2. **The Lv. 70 gear is sold where the Lv. 60 gear is**: Daniel Kim in The Outpost and Wilfred in The Lantern Camp
   (`plainsShops.ts` stocks by level, so no code). No new shop or rest stop.
3. **The Lv. 70 names**: Railsteel bow, Railsteel dagger, Railsteel greatsword, Railsteel staff; the Railsteel helmet
   and plate. Their numbers are in "Raising the cap to 75".
4. **Starting numbers** (HP, touch, timings) are set in each build against `plainsDamageCurve.test.ts` and the pace
   test, as The Caverns' were.
5. **A monster a train finishes pays as any kill does** (Fable on #959): the train's 30% is not counted as anyone's
   damage, so EXP is split by the damage fighters dealt (`partyExp`), the spoil and the boss-free gear roll go to the
   top damage dealer as if they struck it, and the quest kill counts for those it would have. One nobody hit gives
   nothing. (The first draft paid whoever hit it last; main has no such field, and it let one tag steal a kill.)
6. **The cap goes to 75 before The Metro's maps, as Daniel answered.** Until they come, Lv. 65 to 75 is hunted on The
   Caverns 4: about 11.7 hours on the pace test's yardstick, against roughly 8.5 to 10 on The Metro once it is there,
   so grinding ahead in The Caverns 4 is the slow way and buys little. Accepted; the Metro maps follow PR 1 directly.

## What's being built (round 1's recommendations, all agreed)

- **The next area past the cap**: Lv. 65 to 75, with `MAX_LEVEL` raised from 65 to 75 in its own PR first.
- **Four maps**, like The Caverns: The Metro 1 (Lv. 65-67) has one kind of monster, The Metro 2, 3 and 4 three each,
  and a boss in The Metro 4.
- **In from The Desert 3**, by station stairs in the north-west of its bowl, so nobody crosses the Sand Wyrm's middle
  to reach them. From there the line runs east, map by map, to a dead end.
- **Trains** are the Metro's own thing, as the dark is The Caverns': they run along the tracks on a timetable, and a
  red lane warns of each one. Caught on the track, you lose some HP and are thrown off it; a monster caught takes a
  big hit, so luring monsters onto the line is the trick.
- **Seven kinds of monster** and a boss, **the Runaway Engine**, beaten by switching it into a buffer stop.
- **A Lv. 70 weapon for each class and a Lv. 70 armour set**, and one Metro-only prize from the boss.

## The maps

![The four maps from above](metro/metro-maps.png)

Each map is a rectangle with solid `blocks`, the shape every map has had since #927 (`metro/layouts.mjs`). New
fields: `tracks` (walkable bands the trains run along, edge to edge), `drains` (where drain eels live), and on the
boss map a loop of track, two `spurs` ending in buffer stops, and two `levers`.

| Map | Levels | Size | Ground | Shape | Gates |
| --- | --- | --- | --- | --- | --- |
| The Metro 1, "The Sunken Platform" | 65-67 | 30 x 16 | 110% | Two platforms and one line between them. You come down on the south platform and leave from the north one, so you learn to cross on green. | S The Desert 3; E The Metro 2 |
| The Metro 2, "The Junction" | 67-70 | 34 x 20 | 153% | Two lines crossing in the middle: four platforms, trains from two ways. Three drains. | W The Metro 1; E The Metro 3 |
| The Metro 3, "The Depot" | 70-73 | 34 x 20 | 150% | A yard of four parked carriages (solid, cover) on sidings, one live line between them. Four drains. | W The Metro 2; E The Metro 4 |
| The Metro 4, "The Terminus" | 73-75 | 34 x 20 | 154% | A concourse, a barrier, a strip of platform, and a loop of track round the old booking hall. No trains: the boss is the train. | W The Metro 3 |

- **They keep #927's rules**: no way through narrower than 5 units (the gaps between carriages and walls are 5 or
  more), no room smaller than 8 by 8, ground between 0.8 and 1.55 times The Plains 1's, and a gate left by one side
  arriving on the facing side of the next map. The Desert 3's new gate is on its north edge, so The Metro 1's is on
  its south.
- **Tracks are walkable ground.** Standing on one is safe until its signal turns red. Monsters walk over them too.
- **The Desert 3's end**: a stairway down at about (8, 0.6) of The Sink, between its north-west mesa and the road
  round the bowl. It is the map's second gate; The Sink keeps its shape.
- **Teleport** needs Lv. 65, 67, 70 and 73 (`levelToEnter`, the first number of each band); a gate takes anyone
  (Daniel, 6 Dec, Q89), with "Your level is too low for this area" over it below Lv. 65.
- **The World map**: The Metro has a framed panel of its own along the top beside The Caverns', above The Desert,
  its stations in a line with a railway between them, The Metro 1 at the east end joined to The Desert 3 by a dashed
  stairway (Daniel, 16 Dec 2026, to the question on PR 2: "Second box, map bigger"). The island moved down 130 and the
  board is 810 by 895; the least zoom is the whole board on a 375-point phone held sideways (375 / 895, about 0.419).
  `OFF_MAP` (`worldMapLayout.ts`) is empty: every Metro map has a spot and a teleport, with the usual level rule. Until
  then (PRs 1 to 3) The Metro was off the World map and you walked down from The Desert 3.
- **Gates between Metro maps can look like a train's doors** (question 2): you step in, the doors close during the
  gate's usual 1.5 s wait, and you step out onto the next platform. Only the drawing changes; the room treats it as
  any gate.

## Trains

Question 3 of round 1. The recommendation:

![A train's warning, flat shapes at a phone's landscape size](metro/metro-train-mock.png)

- A train runs along each track of The Metro 1, 2 and 3 about every 25 s (a random 20 to 30, so nobody times it to
  the second). On The Metro 2 the two lines take turns.
- **Warning first, always**: 2.5 s before, the signals at both ends turn red, the rails hum, and a red lane covers the
  whole track, drawn as monsters' lanes are and never dimmed or hidden. Then the train runs through in 1 s, edge to
  edge, out of one tunnel mouth and into the other.
- **One hit a train, at one instant**: whoever is in the lane when the train comes out of its tunnel (the end of
  the 2.5 s warning) is hit once, however long the train takes to pass.
- **Caught, you** lose 20% of your most HP, never below 1: the train's own floor, so a train can't kill you and never
  costs you EXP (Daniel's answer to question 3). You are thrown to the nearest open ground off the lane, found on the
  room's walk grid, not a set distance: in The Metro 3 that is the strip beside a carriage or the gap between two.
  A steady fighter (Rage, Fortress) takes the 20% but is not thrown, so stays in the lane: it is still one hit.
- **Guards** (Fable on #959): a train is not a monster's move. What makes you untouchable spares you from it too:
  Dodge's and Blink's moment, `isSafe`, and a fighter whose link has stalled (`away`), so nobody idle is worn to 1 HP
  every 25 s. The short guard after being hit (`guardUntil`) does not: a rat's bite doesn't make you train-proof.
- **Caught, a monster** loses 30% of its most HP (it can kill) and is thrown off the same way. A boss is never hit.
  Its EXP, spoil, gear roll and quest kill go as "Picked" 5 says.
- **Trains are the room's**: the timetable is a field of the map's room state, so every phone sees the same train at
  the same moment, and older phones see nothing (below). The red lane uses the lane drawing monsters' moves already
  have.
- **No riding**: you can't get on a train. Carrying fighters along at speed would be new netcode for the room and for
  every phone; the train doors on the gates give the feeling of it for free.

## Monsters

Question 4 of round 1. Seven kinds, each on one or two maps, with the mix The Caverns uses (three of the easiest, two
of the middle, one of the hardest). None moves like a monster already in the game.

| Monster | Lv. | Maps | How it moves | How it fights | Spoil |
| --- | --- | --- | --- | --- | --- |
| Tunnel rat | 66 | 1, 2 | Scurries along walls and platform edges in short dashes, stops to sniff. | Bites (touch), and lunges from 2.4 units off (since `feat/more-boss-moves`). Runs from a train's lane late, so it is often caught (as built in PR 2 it doesn't run at all: it is caught when it wanders into the lane). | Chewed ticket |
| Lamp moth | 68 | 2 | Flutters in loops round the platform lamps. | Shakes dust over you (a ring, 0.8 s): you walk slowly for 3 s (the Great Yeti's chill). | Moth dust |
| Drain eel | 69 | 2, 3 | Lives in a drain grate, one to a grate; only its eyes show. | Lunges out at anyone within 3 units (a lane, 0.8 s), then flops on the floor for 2 s, which is when you hit it, and slides back. | Eel fin |
| Track cricket | 71 | 3 | Leaps 4 to 5 units in an arc, chirps between leaps. | Lands on you (a ring where it will land, 0.9 s). Can't leap over a carriage. | Cricket wing |
| Rust centipede | 72 | 3, 4 | Runs fast along the rails, slowly on concrete. | Uses the line to cut you off; bites twice. On the track when a train comes, it takes the hit like anyone. | Rusty segment |
| Clockwork porter | 74 | 4 | A stiff march; a key turns in its back. | Pushes a luggage trolley in a long lane (1 s). After every third move it winds down and stands still for 2.5 s. | Brass cog |
| Fuse sprite | 75 | 4 | Zips along the wall cables from lamp to lamp. | Its shock jumps to everyone within 2 units of the one it hits, so a party spreads out. Up close it throws five sparks round itself (since `feat/more-boss-moves`). | Spark coil |

- The Metro 1: tunnel rat. The Metro 2: tunnel rat x3, lamp moth x2. The Metro 3: track cricket x2, rust centipede
  x1. The Metro 4: rust centipede x3, clockwork porter x2, fuse sprite x1.
- **Drain eels are outside the counted list** (Fable on #959): `monstersFor` sizes a map's list by its ground and
  head-count, so half of The Metro 3's 12 to 24 being eels would mean 6 to 12 eels for its grates. Instead each drain
  holds one eel, which comes back to its own grate the usual spawn time after it is beaten: The Metro 2's three
  drains and The Metro 3's four. A monster tied to a spot is new code (spawn, respawn, a spot of its own); the pace
  test counts the listed monsters only, as an eel is hit only after its lunge.
- **Built on what exists** (`shared/plains.ts`): the eel's lunge is the mole's pop-up, from its grate; the cricket's leap
  is a lunge with a ring; the porter's trolley is the bull's charge; the moth's dust is `chilledUntil`; the sprite's
  jump is new, a second hit to those near the first. New gaits: scurry, flutter, leap, march, zip, and the
  centipede's speed by ground.
- **Starting numbers**: HP for 7.5 average basic hits at the monster's own level with the best weapon you can hold
  (Sunforged below Lv. 70, so the lamp moth and the drain eel; the Lv. 70 weapon from the track cricket on), checked by `plainsDamageCurve.test.ts`; EXP is `monsterExp` (1,670 at
  Lv. 66 up to 3,152 at Lv. 75); touch carries on The Caverns' line, about 2 a level.
- **Art**: a standing and a defeated picture and a spoil for each, 21; with the boss, four fields, a train, a
  carriage, a signal, a drain, a lever and a buffer stop, about **35 pictures**, as The Caverns took. Stand-ins first
  and a repaint, as every area so far.

## The Runaway Engine

Question 5 of round 1. An old engine that started up on its own and won't stop. Lv. 76, one above The Metro 4's top,
by #872's rules for every boss: it comes 1 to 1.5 minutes after the room opens and after each kill, with a banner
("A whistle echoes down the tunnels of The Metro 4..."); steady; EXP split by damage; a move every 3 to 6 s.

1. **It runs round the loop**, only ever on its rails. Its path ahead is always a red lane.
2. **On the move it can't be hurt much** (it takes 25%). Standing in its lane, you are hit and thrown off.
3. **It stops at the loop's corners to vent steam**: a ring round itself, 1.2 s. Stopped, it takes full damage.
4. **It throws coal** at anyone far off: a ring where you stand, 0.9 s.
5. **Throw a lever as it comes** and it runs off the loop into that siding and hits the buffer stop: it is dazed
   for 4 s and takes double damage. Then it backs out and goes on. A lever needs 10 s before it works again.

The details (Fable on #959):

- **It laps the loop clockwise**, one lap about every 16 s, and stops at each of the four corners for 2.5 s: the
  1.2 s vent ring, then a moment standing still, when every class can hit it at full damage from beside the track.
- **A lever is thrown by standing on it for 0.5 s**, walking there yourself: a push onto it does nothing, as a gate
  ignores pushes. Thrown, the points stay set for 5 s or until the engine passes that junction, whichever is first,
  and the spur's red lane shows meanwhile. Thrown too early, it is wasted for 10 s.
- **Someone standing on the spur** when the engine comes in is hit by it as by its lane, and thrown off.
- **The way in**: past the barrier is a strip of platform 2.5 units wide before the loop's east side, so you don't
  step straight from the gate onto its lane.

One player can do it; friends make it quicker (one throws levers, the others hit).

## What you win

Question 5 of round 1, with the cap's numbers in question 1.

- **A Lv. 70 weapon for each class**, on #876's rule (range one wider, gap one wider): Damage 108-120, 900 coins
  (width 12, gap 8; each price half as much again as the last): the Railsteel bow, dagger, greatsword and staff.
- **A Lv. 70 armour set**, the Railsteel helmet (Defence 21, 390 coins) and plate (Defence 27, 520 coins), a step above
  Sunforged (18 and 23) as Sunforged was above Dragonscale; the helmet is one above the Crystal helmet's 20.
- **One Metro-only prize**: the **Engineer's plate**, Lv. 75, from the Runaway Engine (its own 1 in 20 to the top damage dealer, as the Crystal helmet's `prize`,
  beside the usual 1 in 10 for a Lv. 70 piece), a little better than the Lv. 70 plate (Defence 29), never sold; it sells back for what Railsteel plate does, and has a
  look of its own (tier 12, a soot-black iron with brass), as the Crystal helmet took tier 10.
- 2 coins a spoil, as from Lv. 30, and three quests a signpost. The Lv. 70 gear is sold where the Lv. 60 gear is
  ("Picked" 2).

## Raising the cap to 75 (its own PR, before The Metro)

- `MAX_LEVEL` 65 to 75. The EXP bar keeps its 9% a level from Lv. 30 (`TOP_GROWTH`): Lv. 65 to 75 is about **5.1
  million EXP**, roughly **8.5 to 10 hours** on The Metro by the pace model (Lv. 50 to 65 is 2.7 million and about 11
  hours). Until The Metro's maps come it is hunted on The Caverns 4, about 11.7 hours ("Picked" 6): PR 1 paces the
  test to 75 that way, and each Metro map moves those levels onto itself. The damage curve test stays at the top of
  the highest map's band (65) until then: past it no monster is of your level.
- **Class points**: `jobPoints` gives 58 at Lv. 65 and 68 at Lv. 75. 60 points fill a class (three skills and their
  upgrades, ten ranks each), so from Lv. 67 points have nothing to buy. Either that is fine for now, or a class gets
  something new to spend them on: a separate design.
- A Lv. 70 weapon for each class and the Lv. 70 armour set, above. `GearSpec.tier` goes to 11 for the new metal.
- The Desert 3 and The Caverns 4 keep their levels.

## What the room must know

- Each Metro map's trains: when the next one comes on which track. It is part of the map's room state like a boss's
  timers, sent as an event when a warning starts, so phones draw the lane and the train from one message.
- A train's hit is the room's own, not `hurtWith` (that is a monster's hit on a fighter, with death at 0 HP): it
  takes the HP with the train's floor, spares the guards "Trains" lists, and throws by the walk grid. On a monster it
  is a hit with no fighter, outside `target.damage`, and a kill goes through the same payout as `strike`'s.
- Levers and the engine's place on its loop, for the boss.
- Nothing calls Convex per train; the Metro sends Convex what every map does (milestones, batched).

## Older app versions

As The Ruins, The Mountains, The Desert and The Caverns went (`caverns.md`, "Older app versions"):

- An older phone doesn't know the ids `metro1` to `metro4`. A player saved there sees the Garden (`placeFrom`,
  `src/world/useWorld.ts`) and never opens a Metro room; their World map has no Metro.
- **In The Desert 3** an older phone draws no second gate. Standing on its spot, the room sends `portal` to a Metro
  map, which the older phone ignores because its own `portalAt` finds no portal there (#750's guard). The Desert 3's
  way back west works as before, so nobody is stuck: the accepted gap of every new gate so far.
- Trains, levers and the seven monsters exist only in Metro rooms, which older phones never join, so no new field or
  event reaches them.
- **The cap**: an older phone has `MAX_LEVEL` 65, and `settledProgress` clamps what it reads, so for someone past
  Lv. 65 its bar reads "Top" and its Skills card counts 58 points. The HUD's level is the room's and right. Harmless:
  the room and Convex keep the real level.
- The Lv. 70 armour and the Engineer's plate look like no armour to an older phone, and a Railsteel weapon like the
  Starter sword (`gearSeen`).
- **Convex**: `travel` and `acceptClaim` read the maps from `PLAINS`; `world.places` returns four more counts. No
  function is removed or renamed.

## Schema

None expected: places are strings (`convex/schema.ts`), gear and spoils are kept by id, and the level is a number.

## Build plan

Agreed 15 Dec ("go for it"). One PR each, in order:

1. The cap to 75 and the Lv. 70 gear.
2. The Metro 1 with its trains, and The Desert 3's gate, measured on the shared iPhone and on web. (The first draft
   had trains on a test map first, as The Caverns' dark had; with no flags and no closed lists a test map would be a
   map everyone can enter and later lose, so The Metro 1, one line and one monster, is the test map.)
   As built: the rat has 17,000 HP, not the 7.5 Railsteel hits first sketched (14,100), as at 14,100 Lv. 65 levelled
   15% faster than Lv. 64 on The Caverns 4, past the pace rule's 10% (`plainsPace.test.ts`); at 17,000 each level
   takes 0.98 to 1.09 times the one before. The Metro 1 is the highest main-road map from Lv. 65, so the 65 to 75 hunt
   in the pace model moved there from The Caverns 4: about 9.5 to 11 hours.
3. The Metro 2 and 3. As built: The Metro 2 alone (`DESIGN.md`, "The Metro 2 as built"), The Metro 3 the next PR, a
   map a PR as The Caverns went. The lamp moth has 18,000 HP and the drain eel 19,000 for the pace rule; the moth
   doesn't circle lamps (there are none yet); the two lines' trains take turns, one every 10 to 15 s between them.
   The Metro 3 (`DESIGN.md`, "The Metro 3 as built"): the track cricket has 25,000 HP and the rust centipede 26,500
   for the pace rule; the cricket's leap is a move of its own (`leap`), not a lunge with a ring; the centipede "bites
   twice" as two short charges; it doesn't chirp between leaps yet. The cricket leaps at any range up to 5, touching
   too, and a train passes under one in the air. The carriages are where this plan's `layouts.mjs` puts them; two
   drains and the signpost moved off the north siding.
4. The Metro 4 and the Runaway Engine.
5. What the four left out (`DESIGN.md`, "The Metro finished"): the gates between Metro maps drawn as a train's doors,
   the track cricket's chirp, and the lamp moth's loops round The Metro 2's lamps (which came with the lighting, #972).

## Round 1: questions (15 Dec 2026)

Sent to Daniel as `queue/plains-metro-round-1.md`. Answered 15 Dec, 1:02pm: "go for it", yes to all five.

1. **Levels and the cap.** Lv. 65 to 75 with the cap raised to 75 (recommended), or a side area at Lv. 35 to 47 off
   The Outpost, beside The Mountains, with no cap change.
2. **How many maps, where it joins.** Four, in from The Desert 3, ending in a dead end with the boss; gates between
   Metro maps drawn as train doors. Other way: also a tunnel to The Caverns 4.
3. **Trains.** A warned hazard that can't kill you and hurts monsters more than you, no riding.
4. **Monsters.** The seven above, placed as listed.
5. **The boss and the prize.** The Runaway Engine with its levers, and the Engineer's plate.

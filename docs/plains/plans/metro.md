# The Metro: a design to build from

A plan for a new area, worked out with Daniel in rounds, in the style of `docs/plains/plans/caverns.md`. Nothing is
built yet. The drawings are `metro/metro-maps.png` and `metro/metro-train-mock.png`
(`node docs/plains/plans/metro/draw.mjs`, from `metro/layouts.mjs`).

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
| The Metro 3, "The Depot" | 70-73 | 34 x 20 | 150% | A yard of four parked carriages (solid, cover) on sidings, one live line between them. Two drains. | W The Metro 2; E The Metro 4 |
| The Metro 4, "The Terminus" | 73-75 | 34 x 20 | 154% | A concourse, a barrier, and a loop of track round the old booking hall. No trains: the boss is the train. | W The Metro 3 |

- **They keep #927's rules**: no way through narrower than 5 units (the gaps between carriages and walls are 5 or
  more), no room smaller than 8 by 8, ground between 0.8 and 1.55 times The Plains 1's, and a gate left by one side
  arriving on the facing side of the next map. The Desert 3's new gate is on its north edge, so The Metro 1's is on
  its south.
- **Tracks are walkable ground.** Standing on one is safe until its signal turns red. Monsters walk over them too.
- **The Desert 3's end**: a stairway down at about (8, 0.6) of The Sink, between its north-west mesa and the road
  round the bowl. It is the map's second gate; The Sink keeps its shape.
- **Teleport** needs Lv. 65, 67, 70 and 73 (`levelToEnter`, the first number of each band); a gate takes anyone.
- **The World map**: The Metro goes in the "Underground" inset The Caverns have, as a line of four stations with a
  railway between them, joined to The Desert 3's spot.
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
- **Caught, you** lose 20% of your most HP and are thrown to the nearer platform. It never takes your last HP: a
  train can't kill you. (Other way: it can, like any monster's hit.)
- **Caught, a monster** loses 30% of its most HP and is thrown off. A boss is never hit. The EXP of a monster a train
  finishes goes to whoever hit it last; one no one hit gives nothing.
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
| Tunnel rat | 66 | 1, 2 | Scurries along walls and platform edges in short dashes, stops to sniff. | Bites (touch). Runs from a train's lane late, so it is often caught. | Chewed ticket |
| Lamp moth | 68 | 2 | Flutters in loops round the platform lamps. | Shakes dust over you (a ring, 0.8 s): you walk slowly for 3 s (the Great Yeti's chill). | Moth dust |
| Drain eel | 69 | 2, 3 | Lives in a drain grate; only its eyes show. | Lunges out at anyone within 3 units (a lane, 0.8 s), then flops on the floor for 2 s, which is when you hit it, and slides back. | Eel fin |
| Track cricket | 71 | 3 | Leaps 4 to 5 units in an arc, chirps between leaps. | Lands on you (a ring where it will land, 0.9 s). Can't leap over a carriage. | Cricket wing |
| Rust centipede | 72 | 3, 4 | Runs fast along the rails, slowly on concrete. | Uses the line to cut you off; bites twice. On the track when a train comes, it takes the hit like anyone. | Rusty segment |
| Clockwork porter | 74 | 4 | A stiff march; a key turns in its back. | Pushes a luggage trolley in a long lane (1 s). After every third move it winds down and stands still for 2.5 s. | Brass cog |
| Fuse sprite | 75 | 4 | Zips along the wall cables from lamp to lamp. | Its shock jumps to everyone within 2 units of the one it hits, so a party spreads out. | Spark coil |

- The Metro 1: tunnel rat. The Metro 2: tunnel rat x3, lamp moth x2, drain eel x1. The Metro 3: drain eel x3,
  track cricket x2, rust centipede x1. The Metro 4: rust centipede x3, clockwork porter x2, fuse sprite x1.
- **Built on what exists** (`shared/plains.ts`): the eel is the mole's pop-up from a fixed spot; the cricket's leap
  is a lunge with a ring; the porter's trolley is the bull's charge; the moth's dust is `chilledUntil`; the sprite's
  jump is new, a second hit to those near the first. New gaits: scurry, flutter, leap, march, zip, and the
  centipede's speed by ground.
- **Starting numbers**: HP for 7.5 average basic hits at the monster's own level with the best weapon you can hold
  (the Lv. 70 weapon from the Metro 2 on), checked by `plainsDamageCurve.test.ts`; EXP is `monsterExp` (1,670 at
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
5. **Throw a lever as it comes** (walk into it; the lever's spur flashes) and it runs off the loop into that siding
   and hits the buffer stop: it is dazed for 4 s and takes double damage. Then it backs out and goes on. A lever
   needs 10 s before it works again.

One player can do it; friends make it quicker (one throws levers, the others hit).

## What you win

Question 5 of round 1, with the cap's numbers in question 1.

- **A Lv. 70 weapon for each class**, on #876's rule (range one wider, gap one wider): Damage 108-120, 900 coins
  (width 12, gap 8; each price half as much again as the last): the Railsteel bow, dagger, greatsword and staff.
- **A Lv. 70 armour set**, the Railsteel helmet (Defence 21, 390 coins) and plate (Defence 27, 520 coins), a step above
  Sunforged (18 and 23) as Sunforged was above Dragonscale; the helmet is one above the Crystal helmet's 20.
- **One Metro-only prize**: the **Engineer's plate**, Lv. 75, from the Runaway Engine (its own 1 in 20 to the killer,
  beside the usual 1 in 10 for a Lv. 70 piece), a little better than the Lv. 70 plate (Defence 29), never sold; it sells back for what Railsteel plate does. Other ways: no
  prize of its own; or a helmet to go with it.
- 2 coins a spoil, as from Lv. 30, and three quests a signpost. Where the Lv. 70 gear is sold is open: Wilfred at The
  Lantern Camp, or a shop of its own (a later question, with a rest stop like The Lantern Camp if he wants one).

## Raising the cap to 75 (its own PR, before The Metro)

- `MAX_LEVEL` 65 to 75. The EXP bar keeps its 9% a level from Lv. 30 (`TOP_GROWTH`): Lv. 65 to 75 is about **5.1
  million EXP**, roughly **10 hours** of hunting by the pace model (Lv. 50 to 65 is 2.7 million and about 11 hours).
  The build reruns the pace test (`PACED_UNTIL` to 75) and pins the total.
- **Class points**: `jobPoints` gives 58 at Lv. 65 and 68 at Lv. 75. 60 points fill a class (three skills and their
  upgrades, ten ranks each), so from Lv. 67 points have nothing to buy. Either that is fine for now, or a class gets
  something new to spend them on: a separate design.
- A Lv. 70 weapon for each class and the Lv. 70 armour set, above. `GearSpec.tier` goes to 11 for the new metal.
- The Desert 3 and The Caverns 4 keep their levels.

## What the room must know

- Each Metro map's trains: when the next one comes on which track. It is part of the map's room state like a boss's
  timers, sent as an event when a warning starts, so phones draw the lane and the train from one message.
- A train's hit on a fighter or monster goes through `hurtWith`, as every push does, so the push and gate rules stay
  the room's.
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
- The Lv. 70 armour and the Engineer's plate look like no armour to an older phone (`gearSeen`).
- **Convex**: `travel` and `acceptClaim` read the maps from `PLAINS`; `world.places` returns four more counts. No
  function is removed or renamed.

## Schema

None expected: places are strings (`convex/schema.ts`), gear and spoils are kept by id, and the level is a number.

## Build plan

Agreed 15 Dec ("go for it"). One PR each, in order:

1. The cap to 75 and the Lv. 70 gear.
2. Trains on a test map, measured on the shared iPhone and on web, with the room's timetable.
3. The Metro 1 and The Desert 3's gate.
4. The Metro 2 and 3.
5. The Metro 4 and the Runaway Engine.

## Round 1: questions (15 Dec 2026)

Sent to Daniel as `queue/plains-metro-round-1.md`. Answered 15 Dec, 1:02pm: "go for it", yes to all five.

1. **Levels and the cap.** Lv. 65 to 75 with the cap raised to 75 (recommended), or a side area at Lv. 35 to 47 off
   The Outpost, beside The Mountains, with no cap change.
2. **How many maps, where it joins.** Four, in from The Desert 3, ending in a dead end with the boss; gates between
   Metro maps drawn as train doors. Other way: also a tunnel to The Caverns 4.
3. **Trains.** A warned hazard that can't kill you and hurts monsters more than you, no riding.
4. **Monsters.** The seven above, placed as listed.
5. **The boss and the prize.** The Runaway Engine with its levers, and the Engineer's plate.

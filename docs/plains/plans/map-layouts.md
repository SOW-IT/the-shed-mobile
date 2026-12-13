# Plan: every Plains map its own size, shape, path and gates

Daniel, 13 Dec 2026 11:05am: "especially the maps, it is just the same size, same path shape, same rectangle, same
portal positions / can we make it more varied and interesting?" And at 11:06am, on the art: "use agy and make it look
like the revamp improvement for #925".

This is the design, for Daniel to pick from. Nothing in the game changes in this PR.

## Pictures

Top-down and flat, all to one scale. Drawn from `map-layouts/layouts.mjs` by `node scripts/plains-map-layouts.mjs`.

| Picture | What it shows |
| --- | --- |
| [overview.png](map-layouts/overview.png) | Today's map beside all 21 proposed, with today's size dashed over each |
| [plains.png](map-layouts/plains.png) | The Plains 1 to 3 |
| [forest.png](map-layouts/forest.png) | The Forest 1 to 3 |
| [beach.png](map-layouts/beach.png) | The Beach 1 and 2 |
| [highlands.png](map-layouts/highlands.png) | The Highlands 1 to 3 |
| [ruins.png](map-layouts/ruins.png) | The Ruins 1 to 3 |
| [outpost.png](map-layouts/outpost.png) | The Outpost |
| [mountains.png](map-layouts/mountains.png) | The Mountains 1 to 3 |
| [desert.png](map-layouts/desert.png) | The Desert 1 to 3 |

![Today's map beside the 21 proposed](map-layouts/overview.png)

## Questions for Daniel

Three, each with a recommendation. The rest is decided below and can be changed by saying so.

1. **These 21 layouts: go, or change some?** Recommended: go as drawn. Name any map you'd like different and how; each
   is a dozen numbers in one file until it is built.
2. **A phone that hasn't updated yet, in a map that has changed.** It still has the old picture, the old gates and
   the old edges, while the room runs the new ones.
   - **A (recommended): ask it to update.** Entering a changed map shows "This map has changed. Update to play it."
     with the Update button and a way back to the Garden. Unchanged maps play as normal. Cheap to build, and nobody
     sees a broken map.
   - **B: let it play on a plain stand-in.** The room sends the new shape and the phone draws it on flat ground with
     no painted picture until it updates. Nobody waits, but it is about a week more work and a second way to draw
     every map that has to be kept right.
3. **How big may the biggest map be?** As drawn, The Desert 1 has 1.5 times today's ground (and 1.5 times the
   monsters, so the hunting pace is the same), and The Beach 1 is 36 units long against today's 22.8.
   Recommended: yes, cap it there. If that feels like too much walking, the Desert comes down to 1.2 times.

## What is there today (origin/main, 13 Dec)

- `shared/plains.ts` has 21 maps in `PLAINS` and one `MAP_BOUNDS` for all of them (x -11.4 to 11.4, z -8 to 9.3:
  22.8 by 17.3 units, 394 square units), one `MAP_ART` box, three gate spots (`NEAR_GATE` bottom left, `FAR_GATE` top
  right, `BRANCH_GATE` bottom middle), one `SIGNPOST_SPOT` and one `start`.
- `inMap(at)` takes no map. Everything that moves goes through it or `inBounds`: walking and tap-to-walk, pushes, the
  phone's prediction, wander targets, lunges (`reachInMap`), spawns (`spawnSpot`), the avalanche's lanes
  (`avalancheLanes`, `boulderZ`), star rings (`starMarks`) and a flier's orbit (`orbitSpot`).
- The phone draws from `MAP_ART`: the camera's stops and `TILT` (`plainsCamera.ts`), the field picture and the
  minimap (`PlainsView.tsx`), the fence (`fenceLayout.ts`), butterflies, scenery and the avalanche lanes (`MoveFx.tsx`).
- Each field is one 1376 by 768 picture stretched over `MAP_ART`, with the path painted in. The path means nothing to
  the rules, except that trees and deep snow are kept off it by hand.
- The only solid things are tree trunks and the Outpost's keeper (`solidsOf`). Monsters walk round a trunk
  (`aroundTrees`); people slide round it. Nobody finds a way round anything bigger.
- The phone has its own copy of all of this in its bundle. Nothing about a map's shape goes over the wire.

A phone in landscape sees about 14 by 10.5 units, so today's map is 1.6 screens each way.

## The shape tools

Six additions. Each map then becomes data: `PLAINS[map].layout`.

| Tool | What it gives | What it costs |
| --- | --- | --- |
| **Per-map size** | Long, small or big maps | `inMap` and the nine readers above take the map. The camera, minimap, fence and field picture read the map's own art box. `TILT` comes from the picture's pixels a unit (57.3 across, 35.6 down), which stay the same for every map, so nothing looks stretched. |
| **Blocks** | Every outline that isn't a rectangle. A block is a rectangle or an oval of ground nobody can stand on: thicket, cliff, wall, water, mesa. An L is a rectangle with a corner block; a ring is one with an oval in the middle; a pass is two blocks facing each other; a bridge is two water blocks with a gap. | `outOfBlocks` beside `outOfTrees` (push out to the nearest edge, so you slide along it). `reachPastBlocks` beside `reachPastTrees` so a lunge or charge stops at a wall. Spawns and star rings skip blocked ground. |
| **Finding the way round** | Tap-to-walk and chasing monsters go round a block instead of pushing into it | A small route finder in `shared/` (the padded corners of the map's blocks as waypoints, shortest way by sight lines; a few dozen corners at most). The room and the phone run the same code, as they do for `moveToward`. Monsters use it in place of `aroundTrees`' one-trunk steer. Fliers ignore blocks, as they ignore trunks today. |
| **Gates on any side** | West, east, north (a gap in the fence) or south | Each gate carries its side. `arrivalSpot` steps in from that side; today it steps toward the map's centre at (0, 0), which is wrong once maps aren't centred there. |
| **Boss ground** | A boss wakes at a set spot and stays in its hall | `boss.at` in place of a random `spawnSpot`, and `boss.keep`: a box it won't chase out of (it turns back, as a monster does past `GIVE_UP_DISTANCE`). Only where drawn: The Ruins 3 and The Mountains 3. |
| **Monsters by ground** | The same hunting pace on a bigger or smaller map | `monsterCount` is 6 + 2 a person today whatever the map. It is multiplied by the map's walkable ground over today's 394, and the cap of 20 becomes 24. |

Paths stay paint. A fork or a loop is drawn, and trunks and snow keep off it, but walking on it does nothing.

**Rules every layout keeps** (each becomes a unit test over all 21 maps):

- No way through narrower than 5 units, and no room smaller than 8 by 8. A bull's charge, a push and two people
  passing all need the room.
- Every gate, signpost, start and arrival can be walked to from every other, by the route finder.
- A trunk keeps `TREE_EDGE_CLEAR` (3 units) from every edge and block, as now, so nothing gets wedged.
- Walkable ground between 0.8 and 1.55 times today's for a hunting map.
- A gate you leave by one side arrives on the facing side of the next map (west to east, north to south).
- No platforms and no jumping (Q4). A cliff is a wall, and a "ramp" is a gap in it.
- The Great Yeti's shelf has no block in it, so its avalanche lanes run fence to bottom as they do now.

**What stays the same:** the 21 maps, their names, levels, monsters, quests, bosses and links. The World map. The
fence along the top of every map and the sky above it. The tilted view, the camera's scale, trees as sprites, deep
snow. What is saved (a fighter's place is a map, never a spot). The wire, apart from one number in the hello (below).
No schema change and no native change.

## The 21 layouts

Sizes are width by depth in units. "Ground" is walkable ground against today's. Sides: W, E, N (the fence), S.

| Map | Name | Size | Ground | Gates | What shapes it | Boss |
| --- | --- | --- | --- | --- | --- | --- |
| The Plains 1 | The Meadow | 22.8 × 17.3 | 100% | SW The Garden, NE The Plains 2 | Nothing: unchanged to the unit | |
| The Plains 2 | The Long Meadow | 30 × 13 | 95% | W, E | A pond to walk round | |
| The Plains 3 | Snail Hollow | 26 × 20 | 103% | W, E | A T: the road across the top, a hollow below | Giant Snail, in the hollow |
| The Forest 1 | Three Clearings | 32 × 18 | 95% | W, E, S The Beach 1 | Three thickets leave three clearings | |
| The Forest 2 | The Winding Wood | 32 × 16 | 110% | W high, E low | Two thickets, one from the top, one from the bottom | |
| The Forest 3 | The Great Tree | 26 × 20 | 124% | W, E | A ring round one huge tree | Giant Monkey, north of the tree |
| The Beach 1 | The Long Shore | 36 × 10 | 89% | N The Forest 1, E | Long and thin, sea along the south | |
| The Beach 2 | The Sandbar | 34 × 10 | 82% | W | A bridge over an inlet to an islet | |
| The Highlands 1 | The Stair | 30 × 18 | 88% | W low, E high | Two cliffs make a broad step | |
| The Highlands 2 | The Crossroads | 28 × 20 | 103% | W, E, S The Ruins 1 | Four tors fill the corners: a cross | |
| The Highlands 3 | The Bull's Corner | 30 × 20 | 106% | W, S The Outpost | An L | Giant Bull, at the corner |
| The Ruins 1 | The Gatehouse | 28 × 16 | 109% | N The Highlands 2, E | Two courts, one doorway | |
| The Ruins 2 | The Four Courts | 26 × 20 | 122% | W, E, N The Outpost | Four rooms round a crossed wall | |
| The Ruins 3 | The Throne Hall | 34 × 14 | 109% | W | Antechamber, passage, hall | Golem King, kept in the hall |
| The Outpost | | 18 × 13 | 59% | N The Highlands 3, S The Ruins 2, E The Mountains 1 | Small; no monsters | |
| The Mountains 1 | The Pass Road | 24 × 20 | 104% | W The Outpost, S | A switchback of three ledges | |
| The Mountains 2 | The Horseshoe | 28 × 16 | 98% | N, N | Down and back up round a rock spur | |
| The Mountains 3 | The Summit Shelf | 26 × 18 | 113% | S, N The Desert 1, W The Caverns (later) | The pass up the west side, a shelf to the east | Great Yeti, kept on the shelf |
| The Desert 1 | The Oasis | 34 × 18 | 152% | S The Mountains 3, E | Wide open, one oasis | |
| The Desert 2 | The Canyon | 34 × 16 | 118% | W, E, S The Caverns (later) | A pass between two mesas | |
| The Desert 3 | The Sink | 26 × 22 | 125% | W | A bowl with its corners cut off | Sand Wyrm, in the middle |

Each picture says how its map plays. The gates follow the World map: the Beach is south of The Forest 1, the Ruins
south of The Highlands 2, the Outpost between The Ruins 2 (below it), The Highlands 3 (above and left) and The
Mountains 1 (right), and the Desert above The Mountains 3. The World map picture itself doesn't change.

### Room for The Caverns

Daniel, 13 Dec 11:19am, on the new Caverns area (Lv. 48 to 65): "go off of the mountains 3 and join into desert as
well for map 2 or 3". Both gates are drawn as "to The Caverns (later)"; `plains-caverns` builds what is behind them.

- **The Mountains 3** gets a third gate: a cave mouth in the west cliff of the pass, opposite the gap to the shelf.
  It is on the pass, so nobody has to cross the Great Yeti to reach it, and the shelf keeps no block and no gate: its
  avalanche lanes still run fence to bottom. It is 8.6 units from each of the pass's other two gates.
- **The Desert 2** gets a third gate: a sinkhole on the south edge of the east basin, with a fork of the road to it.
  The Desert 2 is the default; if `plains-caverns` picks The Desert 3 instead, the gate goes on the Sink's south edge
  and the bowl stays empty for the Sand Wyrm.
- **Sides.** Leave The Mountains 3 by its west gate and you arrive on the east side of The Caverns 1; the last
  Caverns map's north gate comes up through The Desert 2's south one.
- **The World map's plan.** The Caverns go in the empty bottom right of the board, under the Mountains: The
  Caverns 1 below The Mountains 3 (right of The Mountains 2), the next to its right, and the last up the right-hand
  edge, its road running up and left to The Desert 2. The board grows to the right by about one spot (110). That
  road passes close under The Desert 3, so The Desert 3 would be the tidier join on the map; that is
  `plains-caverns`' call. A cave mouth is the one gate whose side needn't match the map: it goes down, not across.
  The World map picture is redrawn in the Caverns' PR, not in the layout PRs.

The Plains 1 is left exactly as it is: it is where everyone starts, and it gives the rest something to differ from.

## The art

Daniel: "use agy and make it look like the revamp improvement for #925". So each changed map gets a new painted field
through agy (Garden classic, one picture a call), to the standard of #925's `field-ruins-1/2/3.jpg`.

**One painted picture a map, made from a guide the layout draws.** Not ground with a path drawn by code: that can't
reach #925's look. What keeps the paint from drifting from the bounds:

1. `scripts/plains-field-guide.mjs` draws each map's guide from `PLAINS[map].layout`, in the game's tilted view at
   the picture's real size: the horizon row, each block's outline, the path, each gate's pad. It is this plan's
   `scripts/plains-map-layouts.mjs` with the game's projection.
2. agy paints over the guide with "keep EXACTLY its composition", which is how #925's fields lined up to the pixel
   with the stand-ins they replaced.
3. A unit test fails when a layout changes and its guide hasn't been redrawn (the World map's art has the same test).
4. The web check for each area takes one screenshot with the layout's outlines drawn over the field (a test-only
   overlay), so a reviewer sees at once whether the painted cliff is where the wall is.

Q90 said nothing painted on the ground may look solid. That becomes: **what looks solid is solid.** Thickets, cliffs,
walls, water and mesas are painted, and each has a block under it. Trees stay sprites.

Picture size follows the map at today's pixels a unit: The Beach 1 is 2,133 by 510, The Desert 1 2,018 by 793,
against 1,376 by 768 today. One field is loaded at a time. Decoded, the biggest is 6.4 MB against 4.2 MB now. No map
may be wider than 46 units or deeper than 30, which keeps every picture under 2,752 pixels a side.

`plains-art-rest` leaves the Mountains and Desert fields alone; they are painted in their area PRs below.

## Risks, from the code

**Phones on an older version.** A phone's map is in its bundle, and the room is the authority. In a changed map an
older phone would draw the old picture and the old gates, predict against the old edges, and be pulled back by the
room (`predict.ts` snaps an error over 1.5 units). It could fight and leave by the World map (`world:travel` knows
nothing of shapes) but not find a gate. So the hello gains `layouts: <n>`, the round of layouts the phone has, the
way `upgrades` says which round of upgrades it can draw (`plainsRoom.ts`), and the room's welcome says each map's
round. Question 2 decides what a phone that is behind then does. A phone from before that groundwork can say
nothing, so the groundwork ships at least two days before the first map changes, and those few get the degraded map
described here until they relaunch: the same gap accepted when the Outpost's gates moved (#885).

**Two versions in one map.** There is one room and one layout in it: the room's. Nobody is ever in a different
shape from the person beside them; only an out-of-date phone's drawing can be wrong, and question 2 covers that.

**The store build.** No native change, so the fingerprint doesn't move and over-the-air updates keep flowing. A
store build's own bundle is as old as the build: a new install plays it once, then updates. With answer A it sees
the update notice on a changed map in that first session. A production build after the last area lands would spare
new installs that; it isn't required.

**Room and phone deploy apart.** `plains-deploy.yml` deploys the room and EAS Update the bundle, minutes apart. The
round number covers both orders: a new phone on an old room sees a lower round in the welcome and keeps the old
layout (each bundle keeps the last round's layout for the maps that PR changes, deleted in the next PR).

**Standing where there is no ground any more.** A place is saved as a map, never a spot, and the room keeps no
storage: a deploy empties it and everyone arrives by `arrivalSpot`. The 30 seconds a dropped phone's spot is held
(`KEEP_LOST_MS`) is in memory too. `newFighter` will still pass its spot through `inBounds`, and a test puts a
fighter at every old gate, start and signpost spot of each changed map and checks it lands on ground.

**Spawn density, kills a minute, EXP.** `monsterCount` ignores the map's size, so today a map half again as big
would have a third fewer monsters near you. With the count scaled by ground, a monster is as near as now: one for
every 49 square units alone. The pace model (`plainsPace.test.ts`) assumes 3 seconds' walk between kills; a new test
measures the mean distance to the nearest monster in each map and holds it within 15% of The Plains 1's. A bigger
map can't level anyone faster: `maxKillsPerMinute` caps what a map pays whatever its size. `spawnSpot` picks spots
at random in the rectangle and pushes them in bounds; with blocks it draws again instead, or monsters would pile up
along walls. It keeps its spare `random()` draw so seeded tests on unchanged maps stay the same (#828).

**Boss moves near walls.** A lunge or charge already stops at the edge (`reachInMap`) and at a trunk
(`reachPastTrees`); blocks join them. Star rings are already dropped off the map and will be dropped on blocks. The
avalanche's lanes run the whole depth at fixed x, which is why the Yeti's shelf has no block. A flier pinned in a
corner heads for "the middle of the field" (`orbitSpot`), which becomes a named open spot per map, since the middle
of a ring is a tree. The Golem King and the Great Yeti get `boss.keep` so they can't be led out and fought in a
doorway. The other four bosses stand in open ground and need nothing new.

**Tap-to-walk and monsters round corners.** Today both walk straight and slide. Round an L that leaves you pressed
into a wall. The route finder fixes both, and it is the largest new piece: a test walks from every gate to every
other gate in every map by tap alone, and chases a fighter with a monster from every room to every other, each
within the time a straight walk of that length would take plus a quarter.

**Speed on an iPhone.** The field is one image in a layer that slides (#766), so its cost doesn't grow with its
size; memory does, by about 2 MB at most. More monsters cost more: 12 alone in The Desert 1 against 8, and 24 at
most against 20. `scripts/plains-perf.mjs` runs on The Desert 1 with four people before that PR is marked ready, and
the cap comes back to 20 if a frame costs over 10% more than The Plains 1 does now.

**Checks that hard-code today's spots.**

| Where | What it pins | When it changes |
| --- | --- | --- |
| `scripts/lib/plainsBossCheck.mjs` (`GATES`, `EDGES`) | Both gates and the map's edges, for all six boss checks | Reads them from the page per map, in groundwork |
| `plains-flyers.web.mjs` (`GATES`) | All three gate spots | With the Ruins and Mountains |
| `plains-pierce-charge.web.mjs` (`GATES`, `BOUNDS`), `plainsPierceNumbers.test.mjs` | The Plains 1's gates and edges | Never: The Plains 1 doesn't change |
| `plains-top-fence.web.mjs` | Walks straight up in The Plains 1, The Forest 3 and The Beach 2 | Starts under open sky in the two that change |
| `plains-beach`, `-highlands`, `-ruins`, `-outpost`, `-mountains`, `-desert`, `-portal-level` (web) | Walk to a gate by holding keys in a fixed direction | Each in its area's PR; a shared `walkToGate` helper uses the route finder |
| `plains-mountains.ios.yaml`, `plains-outpost.ios.yaml`, `plains-ruins.ios.yaml` | Taps at fixed screen points after a teleport | Checked on the simulator in their area's PR |
| `predict.test.ts` (`GATE_SPOTS`), `plainsFence.test.ts`, `fenceLayout.test.ts`, `butterflies.test.ts` | The shared spots and `MAP_ART` | Loop over each map's own, in groundwork |

## Build plan

Staging first for every PR, as for all Plains work. Each PR that touches `shared/plains*.ts` is Plains netcode and
gets a CodeRabbit review of its head.

1. **Groundwork: a layout per map, all the same.** `PLAINS[map].layout` with today's numbers for all 21; `inMap`
   and every reader above take the map; gates carry a side; the hello's `layouts`. Nothing visible changes, and a
   test holds every map's bounds, gates, arrivals, spawns and a seeded two-minute replay to what they are today.
2. **Groundwork: blocks.** Blocks, the route finder, spawns that skip blocks, monsters by ground, `boss.at` and
   `boss.keep`, and whatever question 2 decides for a phone that is behind. No map uses them yet: they are tested on
   a map that exists only in tests. The boss check library reads gates and edges from the page.
3. **The guide script and its test**, with The Plains 2 and 3 as the first maps through the whole pipeline: layout,
   guide, agy picture, overlay screenshot, checks. The two simplest shapes, and where the fewest people would notice
   a mistake.
4. **The Forest 1 to 3 and The Beach 1 and 2.** First thickets, first three-gate map, the bridge.
5. **The Highlands 1 to 3.** Cliffs; the Giant Bull's corner.
6. **The Ruins 1 to 3 and The Outpost.** Walls and doorways; the first kept boss.
7. **The Mountains 1 to 3.** Deep snow moved onto the new ledges; the Yeti's shelf.
8. **The Desert 1 to 3.** The biggest map last, with the perf run.

Each area PR holds: the layouts, the painted fields, the area's tests (the rules above), its web and iOS checks, a
`changelog.d` note, and before and after screenshots. Areas 4 to 8 don't depend on each other and could be built
side by side once 3 has merged.

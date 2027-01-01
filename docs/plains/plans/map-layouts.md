# Plan: every Plains map its own size, shape, path and gates

Daniel, 13 Dec 2026 11:05am: "especially the maps, it is just the same size, same path shape, same rectangle, same
portal positions / can we make it more varied and interesting?" And at 11:06am, on the art: "use agy and make it look
like the revamp improvement for #925". At 11:22am, on the World map: "can you also make the map not just horizontal
mostly but more a square where the areas curve around or spread out more normally like a real map".

This is the design, approved on 13 Dec (see Decided). Nothing in the game changes in this PR.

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
| [terraces.png](map-layouts/terraces.png) | The Blossom Terraces 1 to 4, added with that area |
| [caverns.png](map-layouts/caverns.png) | The Caverns 1 to 4 and The Lantern Camp, added when they were redrawn |
| [metro.png](map-layouts/metro.png) | The Metro 1 to 4, added when they were redrawn |
| [cloudtop.png](map-layouts/cloudtop.png) | The Cloudtop 1 to 3, added when they were redrawn |
| [world-map.png](map-layouts/world-map.png) | The World map: today's strip beside the proposed island |

![Today's map beside the 21 proposed](map-layouts/overview.png)

## Decided (13 Dec 2026)

Daniel, 11:21am: "the layouts for the maps are good".

1. **The 21 layouts:** ✅ go as drawn. Since then five maps had a gate moved to another side so the gates agree with
   the squarer World map he asked for a minute later; shapes and names are as approved ("Gates moved for the World
   map", below).
2. **A phone that hasn't updated yet, in a map that has changed:** ✅ it gets a message to update. Daniel, 11:23am:
   "get a msg to update when they are on the older map" (replacing his 11:22am "older versions can just error").
   Entering a changed map shows "This map has changed. Update to play it." with the Update button and a way back
   to the Garden; unchanged maps play as normal. The option not taken was letting it play on a plain stand-in drawn
   from a shape the room sends.
3. **How big the biggest map may be:** ✅ 1.5 times. Daniel, 11:22am: "biggest map can be 1.5 times today's". The
   Desert 1 has 1.5 times today's ground, with 1.5 times the monsters, and nothing goes above that.

Not yet seen by Daniel: the World map below.

The build is `plains-map-build`'s, from the build plan below.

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

**Rules every layout keeps** (unit tests over every map, `shared/plainsMapShapes.test.ts`):

- No way through narrower than 5 units, and no room smaller than 8 by 8. A bull's charge, a push and two people
  passing all need the room.
- Every gate, signpost, start and arrival can be walked to from every other, by the route finder.
- A trunk keeps `TREE_EDGE_CLEAR` (3 units) from every edge and block, as now, so nothing gets wedged.
- Walkable ground between 0.8 and 1.55 times today's for a hunting map.
- A gate's side points at the next map on the World map, to within 60 degrees: go out of an east gate and the next
  map is to the east. The drawing script fails when one doesn't.
- No platforms and no jumping (Q4). A cliff is a wall, and a "ramp" is a gap in it.
- The Great Yeti's shelf has no block in it, so its avalanche lanes run fence to bottom as they do now.

**What stays the same:** the 21 maps, their names, levels, monsters, quests, bosses and links. The World map. The
fence along the top of every map and the sky above it. The tilted view, the camera's scale, trees as sprites, deep
snow. What is saved (a fighter's place is a map, never a spot). The wire, apart from one number in the hello (below).
No schema change and no native change.

## Drawing a curved map

A map's ground can be any closed shape, and so can what stands on it. `drawnLayout` (`shared/plainsLayout.ts`) takes
both as points in the drawing's units, from the top left corner, and smooths them into a curve through every point:

```ts
const GLADE = drawnLayout({
  round: 2,
  w: 32,
  d: 18,
  outline: [[0, 5], [3, 0], [12, 0], [16, 3], [21, 0], [29, 0], [32, 5], [28, 11], [32, 18], [16, 18], [2, 18], [4, 11]],
  curves: [[[13, 9], [16, 8], [19, 9.5], [18, 12], [14.5, 12]]],
});
```

- `outline` is the ground you can walk on; everything outside it is solid. Leave it out for a rectangle.
- `curves` are solid, as `boxes` and `ovals` are, and mix with them freely.
- A point on the map's edge runs on past it, so the ground (or the rock) is flat against the edge there. Put two or
  three points along the fence and the bottom, and one either side of a gate.
- Points can go either way round and turn inwards. Two close together make a tight corner; 8 to 18 are enough.
- Raise `round` whenever the shape changes.

In `map-layouts/layouts.mjs` the same map has `outline: { kind, points }` and `curves: [{ kind, points }]`, where
`kind` is one of `BLOCK_KINDS`. The plan's pictures, the guides, the stand-ins and the lighting bake all draw from it.

`shared/plainsMapShapes.test.ts` holds every map to the rules above, and says where a way is narrower than 5 units, a
wall is thinner than 1, a shape crosses itself, or a gate, signpost, start or boss can't be walked to.

**The dungeons** are sheets of sealed rooms, not maps you walk through, so they aren't in `layouts.mjs`. Their outline joins the rooms and
curves plug the joins: `docs/plains/DESIGN.md`, "The dungeons redrawn on curves".

## The 21 layouts

Sizes are width by depth in units. "Ground" is walkable ground against today's. Sides: W, E, N (the fence), S.

| Map | Name | Size | Ground | Gates | What shapes it | Boss |
| --- | --- | --- | --- | --- | --- | --- |
| The Plains 1 | The Meadow | 26 × 20 | 100% | W The Garden, E The Plains 2 | An hourglass: two meadows and a waist, a farm on one bank and a spring pond on the other | |
| The Plains 2 | The Long Meadow | 34 × 15 | 95% | W, E | An S between two hedge banks, with a willow pond and a brook to wade | |
| The Plains 3 | Snail Hollow | 29 × 22 | 100% | W, E | A snail's curl: the road across the top, and a neck that winds round a giant shell into a round hollow | Giant Snail, in the hollow |
| The Forest 1 | Three Clearings | 35 × 20 | 104% | W, E, S The Beach 1 | Three round clearings that meet at a stream, under a giant fallen log | |
| The Forest 2 | The Winding Wood | 35 × 17.5 | 116% | W The Forest 1, N The Forest 3 | An S round two thickets, a ford between them and giant toadstools on the second | |
| The Forest 3 | The Great Tree | 29 × 24 | 122% | S The Forest 2, W The Highlands 1 | A ring round one huge tree, with a cove on each side of a headland | Giant Monkey, north of the tree |
| The Beach 1 | The Long Shore | 37 × 14 | 82% | N The Forest 1, E | Sea all round: a shore that winds round a north cove with a sea arch and a south one with a rock pool | |
| The Beach 2 | The Sandbar | 36 × 14 | 81% | W | Sea all round: a sandbar past a wreck, then a ford to an islet | |
| The Highlands 1 | The High Tarn | 31 × 19 | 89% | E high The Forest 3, W low The Highlands 2 | A deep U between crags, round a tarn and its waterfall | |
| The Highlands 2 | The Crossroads | 30 × 21 | 99% | E The Highlands 1, W The Highlands 3, S The Ruins 1 | Three lobes that meet at the crossroads, a crag with a stone circle between two of them | |
| The Highlands 3 | The Bull's Corner | 31 × 20 | 97% | S The Highlands 2, W The Outpost | An S between crags, under a chalk bull | Giant Bull, at the broad corner |
| The Ruins 1 | The Gatehouse | 31 × 18.5 | 104% | N The Highlands 2, W The Ruins 2 | A horseshoe of round courts about a twin-towered gatehouse | |
| The Ruins 2 | The Four Courts | 30 × 22 | 122% | E The Ruins 1, S The Ruins 3, N The Outpost | Four round courts about a fallen colossus, two of them sharing an old shrine | |
| The Ruins 3 | The Throne Hall | 36 × 17 | 100% | N The Ruins 2 | A round antechamber, a broken passage, a scalloped hall with a giant throne | Golem King, kept in the hall |
| The Outpost | The Palisade | 19.8 × 14.6 | 53% | E The Highlands 3, S The Ruins 2, N The Mountains 1, W The Terraces 1 | Three hollows inside a winding palisade; no monsters | |
| The Mountains 1 | The Pass Road | 28 × 22 | 114% | W The Outpost, S | A switchback of three ledges, with a mammoth frozen in the ice between the lower two | |
| The Mountains 2 | The Horseshoe | 29 × 16.5 | 88% | N, N, W The Terraces 4 | Down and back up round a spur with a shrine and prayer flags on it | |
| The Mountains 3 | The Summit Shelf | 29 × 18 | 112% | S, N The Desert 1, W The Caverns 1 | The pass up the west side, two ice horns, and a round shelf under the Yeti's den | Great Yeti, kept on the shelf |
| The Desert 1 | The Oasis | 38.5 × 20.5 | 148% | S The Mountains 3, E | A valley bent round a mesa, with a palm island in a green pool in the west | |
| The Desert 2 | The Canyon | 37 × 17.5 | 124% | W, E, S The Caverns 2 | Two basins and a pass between two mesas, under a great stone arch | |
| The Desert 3 | The Sink | 27.5 × 23 | 125% | W, N The Metro 1 | A wide bowl with two coves in the east, a giant skull between them | Sand Wyrm, in the middle |

The Blossom Terraces came later (26 Dec 2026) and were redrawn on curves with the rest:

| Map | Name | Size | Ground | Gates | What shapes it | Boss |
| --- | --- | --- | --- | --- | --- | --- |
| The Terraces 1 | The First Steps | 31 × 18.5 | 106% | E The Outpost, W The Terraces 2 | A horseshoe round a terraced shrine hill and its great red gate, a brook down the east side | |
| The Terraces 2 | The Twin Falls | 33 × 19 | 119% | E The Terraces 1, N The Terraces 3 | An hourglass: two gardens and a neck under a pagoda, a fall and a brook on each side of it | |
| The Terraces 3 | The Lantern Walk | 24 × 28 | 118% | S The Terraces 2, N The Terraces 4 | An S between two long planted walls of lanterns, under a bell tower; the brook goes through one of them | |
| The Terraces 4 | The Festival Ground | 29 × 20.5 | 115% | S The Terraces 3, E The Mountains 2 | Four leaves about a round stone floor, the oldest tree at the back, stalls on the banks | Paper Dragon, in the middle |

The Caverns (13 and 14 Dec 2026) began in a plan of their own (`caverns/layouts.mjs`) and joined these drawings when they
were redrawn on curves:

| Map | Name | Size | Ground | Gates | What shapes it | Boss |
| --- | --- | --- | --- | --- | --- | --- |
| The Caverns 1 | The Cave Mouth | 31 × 17 | 83% | E The Mountains 3, W The Lantern Camp | A tunnel that winds round two spurs of rock, a glow-worm grotto in the first | |
| The Lantern Camp | | 28 × 18 | 95% | E The Caverns 1, W The Caverns 2 | A horseshoe round a pillar of dripstone hung with lanterns | |
| The Caverns 2 | The Burrows | 35 × 21 | 122% | E The Lantern Camp, W The Caverns 3, N The Desert 2 | Three chambers round two fangs of rock, the moles' mine in the back wall | |
| The Caverns 3 | The Crystal Ring | 31 × 21.8 | 118% | E The Caverns 2, W The Caverns 4 | A ring round The Geode, open at one end | |
| The Caverns 4 | The Spider's Hollow | 34 × 20 | 125% | E The Caverns 3 | An arch over a black chasm, then a round hollow under a great web | Crystal Spider, in the hollow |

The Metro (15 Dec 2026) began in a plan of its own (`metro/layouts.mjs`) and joined these drawings when it was redrawn on
curves:

| Map | Name | Size | Ground | Gates | What shapes it | Boss |
| --- | --- | --- | --- | --- | --- | --- |
| The Metro 1 | The Sunken Platform | 31 × 17 | 103% | S The Desert 3, E The Metro 2 | An S between two cave-ins, one line across it, sand falling through the roof | |
| The Metro 2 | The Junction | 35 × 20.5 | 152% | W The Metro 1, E The Metro 3 | Four bays round two lines that cross, under the station clock | |
| The Metro 3 | The Depot | 35 × 20.5 | 140% | W The Metro 2, E The Metro 4, S The Cloudtop 1 | Cave-ins with carriages sticking out of them on both sidings, a crane over the north one | |
| The Metro 4 | The Terminus | 36 × 20.4 | 140% | E The Metro 3 | The engine's loop round the booking hall, then a gap in the fallen roof and a round concourse | Runaway Engine, on the loop |

The Cloudtop (24 and 29 Dec 2026) began in a plan of its own (`cloudtop.md`) and joined these drawings when it was redrawn on
curves:

| Map | Name | Size | Ground | Gates | What shapes it | Boss |
| --- | --- | --- | --- | --- | --- | --- |
| The Cloudtop 1 | The Moorings | 35 × 20.3 | 134% | S The Metro 3, N The Cloudtop 2 | Four arms of cloud with a bay of sky between each two, an airship moored in the north one, a hole by the road | |
| The Cloudtop 2 | The Whale's Bay | 32 × 21.2 | 109% | S The Cloudtop 1, N The Cloudtop 3 | A claw round one great bay with a whale in it, a ring round a hole in the west | |
| The Cloudtop 3 | The Storm's Eye | 32 × 22.5 | 133% | S The Cloudtop 2 | A star round the eye of the storm, a shut castle behind its north edge | |

Each picture says how its map plays. Every gate's side follows the proposed World map (below), not today's strip.

### Room for The Caverns

Daniel, 13 Dec 11:19am, on the new Caverns area (Lv. 48 to 65): "go off of the mountains 3 and join into desert as
well for map 2 or 3". Both gates are drawn as "to The Caverns (later)"; `plains-caverns` builds what is behind them.

- **The Mountains 3** gets a third gate: a cave mouth in the west cliff of the pass, opposite the gap to the shelf.
  It is on the pass, so nobody has to cross the Great Yeti to reach it, and the shelf keeps no block and no gate: its
  avalanche lanes still run fence to bottom. It is 8.6 units from each of the pass's other two gates.
- **The Desert 2** gets a third gate: a sinkhole on the south edge of the east basin, with a fork of the road to it.
  The Desert 2 is the default; if `plains-caverns` picks The Desert 3 instead, the gate goes on the Sink's south edge
  and the bowl stays empty for the Sand Wyrm.
- **On the World map** the Caverns are underground, so they get an inset of their own (a framed "Underground"
  panel in the empty sea north-west of the Mountains) instead of a place on the island. A cave mouth is the one gate
  whose side needn't point anywhere on the map: it goes down. That keeps The Mountains 3's mouth on the pass, away
  from the Yeti's shelf, wherever the Caverns are drawn. If `plains-caverns` joins The Desert 3 instead, nothing on
  the island moves.

The Plains 1 was left exactly as it was until 1 Jan 2027, when Daniel asked for every map to be redrawn on curves. Its
old 22.8 by 17.3 rectangle stays as `FIRST_LAYOUT`, the ground every map's monster count is measured against.

## The World map

Daniel, 13 Dec 11:22am: "can you also make the map not just horizontal mostly but more a square where the areas
curve around or spread out more normally like a real map".

![The World map: today's strip beside the proposed island](map-layouts/world-map.png)

**Today** the board is a strip, 1,230 by 308: three rows, every area a band between two x values (`REGIONS` in
`worldMapLayout.ts`), the road running left to right.

**Proposed:** one island, 810 by 765. The Garden is in the south-west. The road runs east through the Plains along
the south, into the Forest in the south-east with the Beach below it on the south coast, north up the east side
through the Forest, back west across the middle through the Highlands, with the Ruins south of them, to the Outpost
in the west. From there it climbs north-east into the Mountains, and the Desert lies beyond them along the north
coast. Each area is its own patch of ground with its own border, not a band.

**Room kept, and not drawn in the app yet:** the sea in the north-west for the Caverns' underground inset (four
maps), and the bay between the Desert and the Forest for a later area. The board's art is drawn by a script from
the layout, so adding either is a new region in the layout and a rerun, not a redraw by hand.

### Gates moved for the World map

Shapes, sizes, names, blocks and bosses are as Daniel approved. Only these gates and the path ends that reach them
changed:

| Map | Was | Now |
| --- | --- | --- |
| The Forest 2 | E, low in the east clearing, to The Forest 3 | N, at the top of the east clearing, to The Forest 3 |
| The Forest 3 | W from The Forest 2, E to The Highlands 1 | S from The Forest 2 (the ring's south side), W to The Highlands 1 |
| The Ruins 1 | N in the west court, E to The Ruins 2 | N in the east court, W to The Ruins 2 |
| The Ruins 2 | W from The Ruins 1, E to The Ruins 3, N in the north-east room | E from The Ruins 1, S to The Ruins 3, N in the north-west room |
| The Ruins 3 | W into the antechamber | N into the antechamber |
| The Outpost | N at the west end to The Highlands 3, E to The Mountains 1 | N at the east end to The Mountains 1, E to The Highlands 3 |

Three more keep every gate where it was and swap where two of them lead, because the road now crosses the Highlands
from east to west: The Highlands 1 (E to The Forest 3, W to The Highlands 2), The Highlands 2 (E to The Highlands 1,
W to The Highlands 3) and The Highlands 3 (S to The Highlands 2, W to The Outpost). In The Highlands 3 you now come
in at the foot of the L and pass the Giant Bull's corner on the way to the Outpost, as before. Signposts moved to the
new arrival gate in the maps above. The other twelve maps are untouched.

`scripts/plains-map-layouts.mjs` checks all 43 gate ends against the World map (the Garden's own pad is in `shared/world.ts`) and fails if a road leaves a map
more than 60 degrees off its gate's side.

### On a landscape phone

- **When it opens:** centred on where you are, at the scale it opens at today (`worldMapZoom` gives 1 on a phone).
  A phone's window is about 640 by 300, so it shows your area and its neighbours: the dashed frame in the picture.
  Names, levels and counts are the size they are today.
- **The whole map:** the button still fits the whole board. A square board in a wide window fits at about 0.4,
  under today's floor of 0.5 (`MIN_SCALE`). The floor drops to 0.4, where the compact marks apply as they do today
  below 0.9: short names ("1", "Garden"), no level line, text never under 10 px. Neighbouring spots are at least 88 apart,
  35 px at that scale. The overlap test that sweeps 40 scales runs down to the new floor; if marks touch there, the
  floor stays at 0.5 and the whole-map view pans up and down by about 80 px instead.
- **Pan and zoom** work as now (`worldMapView.ts` clamps to the board's width and height, whatever they are): pinch
  round the fingers, one-finger drag, the three buttons, ctrl + wheel on web. There is now as much to pan up and
  down as across.
- **Kept:** the Garden and its hedge ring, locked spots and their notices, teleport on tap and its refusals, "You
  are here", the counts, and a tap that ends a drag not teleporting. Every spot keeps today's spacing from its
  neighbours (90 across or 88 down), which is what the touch-area tests need.

### Build (its own PR)

**Before the layouts, and it can go now.** It is drawing only: no room, no Convex, no netcode, nothing an older app
depends on (each phone draws the World map from its own bundle). Today's gates are in the same three spots on every
map, so nothing on the board agrees or disagrees with them yet; the layout PRs then arrive already matching it.

1. `worldMapLayout.ts`: the new `SPOTS` (the 22 in `layouts.mjs`' `WORLD`), `HEIGHT` 765, and `REGIONS` as a list
   of member spots in place of `from`/`to`/`top` bands; `regionOf` reads the list; each region's title gets a spot
   of its own.
2. `worldMapArt.ts`: an area's ground is drawn round its spots and roads (as the plan's picture does) with the same
   seeded wobble, dashed borders and decor as today; the coast goes round the whole island; `keepOut` as now.
   `node scripts/world-map-art.mjs` rewrites `world-map.png` and `docs/plains/art/world-map.svg`.
3. `worldMapView.ts`: `MIN_SCALE` 0.4, if the sweep allows.
4. Tests: `worldMapLayout.test.ts` (every road a gate both ways, spacing), `worldMapArt.test.ts` (art redrawn when
   the layout changes, decor on land and in its region), `worldMapView.test.ts` (the 40-scale sweep to the new floor,
   touch areas). Web checks `world-map-zoom` (it measures the board's height, and taps spots by where they are),
   `world-map-counts`, and every check that teleports by tapping a spot (`plains-teleport`, `plains-ruins` and the
   like). `plains-mountains.ios.yaml` taps at fixed screen points; it and the other two iOS checks that teleport are
   rerun on the simulator.
5. Not in this PR: the Caverns' inset and the later area. Each comes with its own area's PR.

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

Picture size follows the map at today's pixels a unit: The Beach 1 is 2,190 by 651, The Desert 1 2,018 by 793,
against 1,376 by 768 today. One field is loaded at a time. Decoded, the biggest is 6.4 MB against 4.2 MB now. No map
may be wider than 46 units or deeper than 30, which keeps every picture under 2,752 pixels a side.

`plains-art-rest` leaves the Mountains and Desert fields alone; they are painted in their area PRs below.

## Risks, from the code

**Phones on an older version.** A phone's map is in its bundle, and the room is the authority. In a changed map an
older phone would draw the old picture and the old gates, predict against the old edges, and be pulled back by the
room (`predict.ts` snaps an error over 1.5 units). It could fight and leave by the World map (`world:travel` knows
nothing of shapes) but not find a gate. So the hello gains `layouts: <n>`, the round of layouts the phone has, the
way `upgrades` says which round of upgrades it can draw (`plainsRoom.ts`), and the room's welcome says each map's
round. A phone that is behind shows the update notice (decided, 2). A phone from before that groundwork can say
nothing, so the groundwork ships at least two days before the first map changes, and those few get the degraded map
described here until they relaunch: the same gap accepted when the Outpost's gates moved (#885).

**Two versions in one map.** There is one room and one layout in it: the room's. Nobody is ever in a different
shape from the person beside them; only an out-of-date phone's drawing could be wrong, and it is asked to update
instead.

**The store build.** No native change, so the fingerprint doesn't move and over-the-air updates keep flowing. A
store build's own bundle is as old as the build: a new install plays it once, then updates. It sees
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
| `plains-pierce-charge.web.mjs` | The Plains 1's gates, edges and walls | Reads them from `shared/plains.ts` since The Plains was redrawn on curves (1 Jan 2027) |
| `plains-top-fence.web.mjs` | Walks straight up in The Plains 1, The Forest 3 and The Beach 2 | Starts under open sky in the two that change |
| `plains-beach`, `-highlands`, `-ruins`, `-outpost`, `-mountains`, `-desert`, `-portal-level` (web) | Walk to a gate by holding keys in a fixed direction | Each in its area's PR; a shared `walkToGate` helper uses the route finder |
| `plains-mountains.ios.yaml`, `plains-outpost.ios.yaml`, `plains-ruins.ios.yaml` | Taps at fixed screen points after a teleport | Checked on the simulator in their area's PR |
| `predict.test.ts` (`GATE_SPOTS`), `plainsFence.test.ts`, `fenceLayout.test.ts`, `butterflies.test.ts` | The shared spots and `MAP_ART` | Loop over each map's own, in groundwork |

## Build plan

The build doesn't wait on staging (Daniel, 9 Dec 12:36am). Each PR that touches `shared/plains*.ts` is Plains netcode and
gets a CodeRabbit review of its head.

1. **Groundwork: a layout per map, all the same.** `PLAINS[map].layout` with today's numbers for all 21; `inMap`
   and every reader above take the map; gates carry a side; the hello's `layouts`. Nothing visible changes, and a
   test holds every map's bounds, gates, arrivals, spawns and a seeded two-minute replay to what they are today.
2. **Groundwork: blocks.** Blocks, the route finder, spawns that skip blocks, monsters by ground, `boss.at` and
   `boss.keep`, and the update notice for a phone that is behind. No map uses them yet: they are tested on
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

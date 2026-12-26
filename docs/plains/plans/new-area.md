# The Blossom Terraces, Lv. 34 to 42

Daniel, 24 Dec 2026, 11:07pm: "create a new area that spans 4 maps that are for lvl 34-42 34-36, 36-38, 38-40, 40-42".
At 11:19pm, from three drafts: "blossom terraces, acquire the similar lighting and design from the other levels". At
11:21pm: "for the new area, base it off the lighting trial" (#1050, The Mountains 3).

Status: **the look is approved.** Daniel, 25 Dec 2026, 12:20am, asked if he was happy with it or what should change: "yes".
All four PRs below are built; "The
Blossom Terraces as built" in `docs/plains/DESIGN.md` says where the last one differs from the pictures here.

A hillside of low stone steps, pink trees and streams. You climb it from a spring morning at the bottom to a lantern
festival at night on top.

## The four maps

Each is drawn in the room's units, checked against the layout rules of #927: no way through narrower than 5 units, ground
0.8 to 1.55 times The Plains 1's, gates that face each other and turn at most 60 degrees off their road. One tree is the exception: it stands in The
Terraces 2's east stair, as in the picture, and leaves about 5 units on one side of it and 3 on the other.

| Map | Level | Size | What it is | Light |
| --- | --- | --- | --- | --- |
| The Terraces 1, The First Steps | 34-36 | 30 by 17.5 | One wall across the hill, one wide stair through it, a stream on the east side | Spring morning |
| The Terraces 2, The Twin Falls | 36-38 | 32 by 18 | A wall in the middle, a stair at each end, two streams | Sunny afternoon, petals drifting |
| The Terraces 3, The Lantern Walk | 38-40 | 22 by 27 | Two walls with stairs at opposite ends, so the road zigzags up | Golden evening |
| The Terraces 4, The Festival Ground | 40-42 | 28 by 20 | One open round, four stone lanterns, the oldest tree at the back | Lantern-lit night |

**Walls** are solid and the stairs are ordinary ground. **Streams** carry you downhill at 0.7 units a
second, about a third of a walk, so you can always walk out or up. Monsters stand firm in them. It never hurts, and never moves anyone into a wall or onto a gate.

![The four layouts](new-area/5-layouts.jpg)

A fight on each, drawn by the game itself on a test page, so the buttons and bars round the screen are missing. The
moves shown are the game's present ones, standing in for the new ones below:

![The Terraces 1, spring morning](new-area/1-spring-morning.jpg)
![The Terraces 2, sunny afternoon](new-area/2-sunny-afternoon.jpg)
![The Terraces 3, golden evening](new-area/3-golden-evening.jpg)
![The Terraces 4, lantern-lit night](new-area/4-lantern-night.jpg)

## Monsters

| Monster | Level | Maps | How it moves | How it fights |
| --- | --- | --- | --- | --- |
| Blossom hare | 35 | 1 | Quick zigzag hops, never straight at you | Thumps a ring round itself, then springs away backwards |
| Stray kite | 36 | 1, 2 | Flies on a string tied to a post | Swoops to the end of its string and is snapped back; out of its reach you are safe |
| Lantern keeper | 37 | 2 | A stone lantern rocking from foot to foot | Its flame sweeps slowly round like a clock hand: walk ahead of it |
| Drum panda | 38 | 2, 3 | Waddles three steps, sits, drums | Two beats: a ring, then a wider band. Step in after the first |
| Tile gecko | 40 | 3, 4 | Runs in bursts, straight over the terrace walls | Flicks three roof tiles in a fan: stand between them |
| Petal mantis | 42 | 4 | Sways on the spot, then glides in sideways | Two crossing cuts mark an X: the four corners are safe |

The kite is the only flyer. The hawk hovers and strafes, the bat weaves, the eagle stoops, the vulture glides over in
passes and the lamp moth loops round lamps; none of them is held to one place.

Their HP, damage and EXP follow the same curves as every monster: 5 to 10 hits a kill, and a spoil each worth 2 coins.

![The monsters and mini bosses](new-area/6-monsters.jpg)

## Mini bosses

One on each of maps 1 to 3, by the rules of #1069: the Big Blossom Hare, the Big Lantern Keeper and the Big Drum Panda.
Each is a map's own monster at about twice the size, with its name and a small HP bar over it. It comes about 20 s after
the room opens and 25 to 35 s after each kill, takes 20 to 35 s alone, and counts as its monster for quests. There is no
banner and no new prize.

## The final boss: the Paper Dragon, Lv. 43

The festival's great kite, which slipped its string and won't come down. It wakes in the middle of The Terraces 4.

- **Ribbon Run.** It flies a long S over the ground, marked first, then tangles on a stone lantern for 3 s. That is the
  time to hit it.
- **Firecrackers.** Five bangs in a row, each marked where someone stands.
- **The Coil.** It circles into a ring of fire with a safe middle: run in.

It keeps every boss's rules: 1 to 1.5 minutes to come back, and a 1 in 10 drop of the set and weapon of its level.

![The Paper Dragon's three moves](new-area/7-paper-dragon.jpg)

## Where it joins

- **In from The Outpost**, by a new gate on its west side (Daniel, 25 Dec, 12:13am). The Ruins 3 gets no gate: it still
  leads to nothing else.
- **Out to The Mountains 2** (Lv. 39-43), by a new gate on its west side.
- **On the World map** it fills the empty sea west of The Outpost. The board grows about 90 to the west; the least zoom
  depends on its height, so it stays as it is. The last stretch is dotted, as the Caverns' tunnels are. As built, it
  comes in to The Mountains 2 from the west: The Cloudtop has since taken the sky over the north.

![Where it joins the World map](new-area/8-world-map.jpg)

## The look

The maps use the systems the other maps use, with no renderer of their own:

1. **The field** is drawn from its layout, with its walls and stairs exactly on the room's blocks
   (`plainsFieldStandIn.mjs`), then goes through the shared bake (`plainsBake.mjs`) for plants, shadows and gate glow.
2. **The light** is #1050's: graded ground, haze at the back, a sun or moon edge on everyone, spells that light the ground,
   and something drifting in the air, here petals, with sparks at night. Each map is one entry of data
   in the shared system of #1093: `mapMoods.ts` for the game, `plainsMoods.mjs` for what `plains-mood.mjs` bakes.
3. **Stone lanterns** are lights as the gates are: a painted pool on the ground, and a warm edge on whoever stands near.

Pink never lies on the ground beyond a few pale petals, so a red mark is never lost in it. The build proves 3 to 1 contrast
for every warning on all four maps, as `moodLight.test.ts` does for The Mountains 3, the night above all.

## Quests, prizes and pace

- **Three quests a map**, twelve in all. Daniel's rule gives a map as many quests as the levels it spans, and never under
  three (`plains.test.ts`); each of these spans two or three.
- **No new gear.** Lv. 40 weapons already exist.
- **Levelling alone from Lv. 20 to 75 stays about 30 hours**, held by `plainsPace.test.ts`.
- **Older apps** see no gate. While the area was closed the servers refused them as they did everyone; now that it is open,
  standing where a gate is goes nowhere for them. Schema changes only add.

## The build, in small PRs

The area was closed until the last one. Closed means the servers refuse it, not only that no gate or World map spot shows
it: Convex turns away travel, teleports, pokes and saved places, and the map room turns away teleports and joins. One list,
`shared/closedPlaces.ts`, does all of it, and the last PR opened the area: it emptied the
list, added the gates to and from The Outpost and The Mountains 2, and put the maps on the World map. Someone whose saved place is
closed arrives in The Garden. Nothing of the look merges before Daniel's yes to the pictures.

**Going back, once the area is open.** A map room sends each save once it can, and takes any answer from Convex as final. A
Convex older than PR 2 answers a save from these maps and gives nothing for its kills. One from between PR 2 and PR 3 gives
less than it should for the Paper Dragon. Neither is put right when the newer Convex returns. So no older Convex may run while
a map room can still send it these kills:

1. Check that Convex is up and saving. Closing the area redeploys the map rooms, and whatever a room still holds in memory
   goes with the old one, as in every release. The two can't be closed one after the other: a run of Convex Deploy by hand
   reaches production only from `main`, where the merge has already started both.
2. Close the area with the newer Convex still running, and wait until nobody is on its maps. Put its four maps back on the
   list, and take them off the World map. Its types leave closed maps out, so the typecheck names what has to go: the spots,
   roads and region in `src/world/plains/worldMapLayout.ts`, the dotted way to The Mountains 2 in `worldMapArt.ts`, and the
   climb in `worldMapLayout.test.ts`.
3. Put the older map rooms back, if they are to go back.
4. Keep the newer Convex for 35 minutes more. A map room goes on trying a save that failed for 30 minutes after its player
   leaves (`KEEP_DEPARTED_MS`), then drops it. A save's three tries can take over half a minute, both before those 30 minutes
   start and after they end, and the rest is to spare. If Convex was down for any of that time, some saves may have been
   dropped: the wait makes it safe to go back, it doesn't prove that every save landed. Nobody can read how many are waiting
   (`waitingSaves`), which is only in the room's memory.
5. Then put the older Convex back, with `terraces` still among the arguments of `join` in `convex/world.ts`. Every app since
   the opening sends it, and a Convex that doesn't know it refuses them the whole World. One older than PR 2 doesn't know the
   Terraces' spoils either, so nobody can sell them until the newer one returns.

| PR | What | How it is checked |
| --- | --- | --- |
| 1 | The four maps, their light, their inner gates and the streams, closed on the servers | Layout, walking and older-app tests; walk every map on web and iPhone |
| 2 | The six monsters, their lit pictures, their moves and spoils, and the twelve quests (the game's rule: a map with monsters has its quests) | Damage curve, pace and coin tests; each warning read in the game |
| 3 | The three mini bosses and the Paper Dragon | Boss tests; a fight won alone and in a party |
| 4 | The World map, and the gates in and out | Contrast tests; a 16-monster fight as smooth as on The Mountains 3; staging for Daniel |

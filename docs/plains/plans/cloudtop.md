# The Cloudtop

Asked for on 24 Dec 2026: "work on a new map and 4th layer of skills new lvl 70". The skills are in
`skills-masteries.md`; this is the map. Nobody was asked about the choices below, so each is open to change.

**Redrawn on curves, 2 Jan 2027** (`feat/plains-redraw-cloudtop`): the sizes, holes and art below are the first ones. Today's are
in `map-layouts/layouts.mjs` and DESIGN.md, "The Cloudtop redrawn on curves".

## Picked

1. **Lv. 70 to 75, with the cap left at 75.** Only The Metro 3 and 4 cover those levels, so everyone up there hunts the
   same two maps. A higher cap would need new gear, a longer EXP curve and new bosses.
2. **Up from The Metro 3** (it was up from The Mountains 1 until 29 Dec, below). The Metro is dark and underground, so
   this one is bright and high. As at every gate, nobody is stopped: it warns that the level is too low, and the way
   back is a step from where you arrive. Teleport needs each map's first level.
3. **No final boss.** The Runaway Engine is the Lv. 70 to 75 boss, and its prizes are the best in the game. A second one
   would halve how often anyone fights it. A mini boss comes instead, as on every other map without a final boss.
4. **No new gear.** The Lv. 70 weapons stay the best.
5. **The same pace as The Metro.** Within 15% at every level, so people choose it for the view, not the EXP.
6. **Three maps** since 29 Dec, below.

## The monsters

| Monster | Level | Move | What to do |
| --- | --- | --- | --- |
| Cloud lamb | 71 | Bounces at you in a straight line | Step aside |
| Sky ray | 73 | Throws a gust from up to 5.5 away | Keep moving, or close in |
| Thunderhead | 75 | A star of six bolts round itself, near and then far | Step right up to it, or stand between the bolts |

## Left for later

- A final boss, if the cap goes past 75.
- Music of its own: it plays The Mountains'.

## Three maps, up from The Metro (29 Dec 2026)

Daniel, 29 Dec: "also fix clouudtop map, it should be 3-4 areas and accessible from metro, not from mountains".

| Map | Level | Size | What it is | Monsters | Mini boss |
| --- | --- | --- | --- | --- | --- |
| The Cloudtop 1 | 70-72 | 34 by 20 | The figure of eight round two holes, as before | Sky jelly 70, cloud lamb 71 | Big Cloud Lamb |
| The Cloudtop 2 | 71-73 | 32 by 20 | A ring round one great hole, a bay of sky bitten into each side | Cloud lamb 71, sky ray 73 | Big Sky Ray |
| The Cloudtop 3 | 73-75 | 30 by 22 | Three small holes in a triangle, the end of the line | Sky ray 73, thunderhead 75 | Big Thunderhead |

- **The line**: The Metro 3's new stairs on its south platform, between the two rows of carriages, lead up to The
  Cloudtop 1's gate at the bottom of the cloud. Its new north gate leads to The Cloudtop 2, whose north gate leads to
  The Cloudtop 3. The Mountains 1's gate up is gone.
- **No way through is under 5 units** on any of the three, and their pictures were drawn from the room's own holes
  by a script, until they were painted.
- **Quests**: three a map. The five from when it was one map keep their ids. Each asks for its old number of the two
  kinds still on its new map and none of the third: Counting sheep, Head in the clouds and Silver lining on The Cloudtop
  2, Storm in a teacup and Steal their thunder on The Cloudtop 3. Jelly legs, Walking on air and Cloud nine are new on
  The Cloudtop 1, and Eye of the storm on The Cloudtop 3. Each pays 1 coin: 9 for the nine, against 10 for the five.
- **Pace**: each map is a branch held to the main road's pace (`plainsPace.test.ts`), as The Cloudtop was.

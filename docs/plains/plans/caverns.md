# The Caverns: a design to build from

A plan, settled in one round with Daniel, in the style of `docs/plains/DESIGN.md`. The build follows "Build plan"
below, in its own PRs; PR 1, the dark on a test map, is built ("How the dark is drawn", "As built"), and PR 2, The
Caverns 1 ("Build plan", "As built (PR 2)"). The drawings are `caverns/caverns-maps.png` and `caverns/caverns-dark-mock.png`
(`node docs/plains/plans/caverns/draw.mjs`, from `caverns/layouts.mjs`).

**Redrawn on curves, 2 Jan 2027** (`feat/plains-redraw-caverns`): the shapes, crystals and art below are the first ones. Today's
are in `map-layouts/layouts.mjs` and DESIGN.md, "The Caverns redrawn on curves".

Status, 13 Dec 2026: **round 1 answered, "yes to all"; nothing is left open.** The level cap's rise to 65 is being
built by another agent (`plains-level-cap`) from its section below.

## Daniel's words

- 13 Dec, 11:08am: "in a new pr, brainstorm with me a new map".
- 11:14am, to the orchestrator's four ideas: "the caverns is a good idea". The pitch he said yes to: "It's dark, and
  you only see well near yourself and near glowing crystals. Hitting a crystal lights the area for a while."
  Monsters: glow-worms, moles that pop up under you, crystal crabs that only take full damage from behind. Boss: a
  Crystal Spider that puts out the lights.
- 11:17am: "4 maps with 1 monster for the first level and 3 monsters for the others for each level".
- 11:48am, to round 1's five questions and the level cap's three: "caverns questions yes to all".
- 11:48am, on #927's World map: "world map is good to build".
- 11:23am, on raising the level cap from 50 to 65: "level cap can go up yes".
- 11:19am: "do a metro after the revamp pr and the kaverns pr / for caverns 1, make the level suggestion just 2 levels,
  and for the others, 5 levels each / go off of the mountains 3 and join into desert as well for map 2 or 3 / start at
  around lvl 48".

Standing decisions that apply (Daniel, earlier): damage scales with level; 2 coins a spoil from Lv. 30 to 60; the
hardship comes from how many monsters there are, not how hard each is to kill (5 to 10 hits a kill is the guide);
each monster family moves and animates differently; a merged feature is open to everyone, with no flags or closed
lists; names, monsters and art are ours.

## Agreed

- A new area, **The Caverns**, of **four maps**. It is dark: you see well near yourself and near lit crystals, and
  hitting a crystal lights the area for a while.
- **The Caverns 1** has one kind of monster; **The Caverns 2, 3 and 4** have three kinds each. The **Crystal Spider**,
  a boss that puts out the lights, is on top of that, in The Caverns 4.
- Levels: The Caverns 1 **Lv. 48-50**, 2 **Lv. 50-55**, 3 **Lv. 55-60**, 4 **Lv. 60-65**.
- The way in is a gate from **The Mountains 3**. The area also joins **The Desert** from its second or third map.
- The Metro is a later area of its own, not designed here.

- **Round 1, all five as recommended** (11:48am, "yes to all"): seven kinds of monster, placed as listed below; dim,
  not black, with everyone's light adding up, red rings always showing and a "Cave light: Bright" setting; a hit
  crystal lights its whole chamber for 20 seconds for everyone there, and nothing else; the Crystal Spider's fight
  as written; and one Caverns-only item, the Crystal helmet, Lv. 65.
- **The level cap goes from 50 to 65** (11:23am), with the three choices in its section: about 11 hours for Lv. 50
  to 65, the Lv. 60 weapons and their names, and the Sand Wyrm's HP raised.

## Picked (mine to choose; say if any is wrong)

Choices with an obvious default, made here so the build doesn't wait.

1. **The Desert gate is The Caverns 2 to The Desert 2** (Lv. 50-55 beside Lv. 52-57), both ways, as #927 drew it.
2. **Each monster takes 5 to 10 basic hits at its own level**, as `shared/plainsDamageCurve.test.ts` holds every
   monster to since 10 Dec.
3. **Darkness only hides things on your phone.** The room never makes a hit miss or a monster stronger because you
   can't see. That is what lets the "Bright" setting be free to leave on.
4. **The mix on a three-kind map**: three of the easiest, two of the middle, one of the hardest.
5. **The numbers of light**: your own light 3.5 units, a crystal's 4.5, a glow-worm's puddle 2.5 for 8 s, daylight
   about 4 round The Caverns 1's gate.
6. **Each monster's level, HP, touch and timings**, the spoils' names, the maps' nicknames, the quests' counts and
   coins, and the boss's banner, all below. Quest titles are picked in the build, as every area's were.
7. **The Crystal helmet's numbers**: Defence 20 (Sunforged's is 18), Lv. 65, never sold or dropped by anything else,
   sells for what a Sunforged helmet does. It is its own roll, 1 in 20 to the killer, beside the boss's usual 1 in
   10. Worn in The Caverns, your own light reaches 4.5 units. Its colour is a pale cyan, a tenth metal in
   `tierMetal`.
8. **No cave exception to #927's rules**: the tunnels were widened to 5 units instead.

## The maps

![The four maps from above](caverns/caverns-maps.png)

Caves are rock with ground cut out of it, so each map is a rectangle with solid `blocks`, the shape the map layout
plan (#927, `docs/plains/plans/map-layouts.md`) gives every map. `caverns/layouts.mjs` holds the four in that shape, plus
`crystals`. They need #927's blocks in the game before they can be built this way; on today's plain rectangles a
cave would be an open field painted dark.

| Map | Levels | Size | Ground | Shape | Gates |
| --- | --- | --- | --- | --- | --- |
| The Caverns 1, "The Cave Mouth" | 48-50 | 30 x 16 | 88% | Daylight at the mouth, one tunnel, a second chamber. Three crystals. | E The Mountains 3; W The Caverns 2 (The Lantern Camp since 14 Dec) |
| The Caverns 2, "The Burrows" | 50-55 | 34 x 20 | 142% | Three chambers joined by two short tunnels, zig-zag. Three crystals. | E The Caverns 1 (The Lantern Camp since 14 Dec); W The Caverns 3; N The Desert 2 |
| The Caverns 3, "The Crystal Ring" | 55-60 | 30 x 20 | 126% | A ring tunnel round a block of rock, with a pocket in the middle, The Geode. Four crystals. | E The Caverns 2; W The Caverns 4 |
| The Caverns 4, "The Spider's Hollow" | 60-65 | 34 x 20 | 143% | An antechamber, one tunnel, a round hollow with five crystals in a ring round the boss. | E The Caverns 3 |

- **They keep #927's rules for every layout** (`docs/plains/plans/map-layouts.md`, "Rules every layout keeps"), with
  no cave exception: no way through narrower than 5 units (every tunnel is 5; the first draft's were 3.5 to 4); no
  room smaller than 8 by 8; walkable ground between 0.8 and 1.55 times today's; and a gate left by one side arrives
  on the facing side of the next map. So the area runs east to west: The Mountains 3's west gate comes in on the
  east of The Caverns 1, and The Desert 2's south gate is The Caverns 2's north one, as #927 has drawn both.
- **A crystal is solid like a trunk, so it keeps the trunk's rule**: 3 units from every edge and block. That puts
  crystals in chambers and never in a tunnel, which a 5-unit tunnel has no room for.
- **What #927 gives the build**: blocks and the route finder, gates on any side, the boss's set spot and the box it
  stays in (`boss.at`, `boss.keep`: the hollow), and monsters by ground (The Caverns 2 and 4 get about 1.4 times
  today's count).
- **The other ends of the gates** are #927's, and drawn there as "to The Caverns (later)": The Mountains 3's west
  gate, a cave mouth in the pass's cliff, and The Desert 2's south gate, a sinkhole in its east basin.
- **Teleport** needs Lv. 48, 50, 55 and 60 (`levelToEnter`, the first number of each band); a gate takes anyone.
- **The mouth of The Caverns 1 is lit by daylight** for about 4 units round the gate. The signpost stands in it, so
  the first thing you do in the dark is by choice.
- **The World map** (Daniel, 11:48am: "world map is good to build"): #927 gives The Caverns an inset of their own, a
  framed "Underground" panel in the empty sea north-west of the Mountains, since a cave mouth goes down and needn't
  point anywhere on the island. The inset's four spots and two roads are drawn in The Caverns' own PRs, not in the
  World map's.

## Light and dark

Settled (question 2 of round 1).

- **The dark is dim, never black.** Unlit ground is drawn at about 30% of its brightness, tinted blue. You can still
  make out walls, tunnels and the path.
- **Your own light** reaches 3.5 units: on a phone held sideways, a little under a third of the screen's width each
  side of you. It never goes out, except by the boss.
- **Everyone carries the same light, and lights add up.** Two people side by side see more than one. No party needed.
- **A lit crystal** lights 4.5 units round itself, most of a chamber of The Caverns 1.
- **What the dark hides**: a monster out of the light is a faint shape with a pair of bright eyes; its name and HP
  bar show only in light. **What it never hides**: anything about to hurt you (the red rings and lanes of monsters'
  moves), gates, the signpost's mark, loot on the ground, other players' names, and the whole HUD.
- **Auto-lock picks only monsters you can see.** You can still swing at a shape in the dark and hit it.
- **Glow-worms glow.** You see them anywhere. That is why they are the one monster of The Caverns 1.

![A mock of the dark on a phone held sideways](caverns/caverns-dark-mock.png)

A mock drawn by the script, at a phone's landscape size (667 x 375 points), of the layers "How the dark is drawn"
describes: the dim picture, your own window, a lit crystal's window, an unlit crystal, glows and eyes. It is flat
shapes, not the game's art: Gemini's image quota ran out on 13 Dec before the mood picture (it said about two and a
half hours to reset), so that one is still owed.

## Crystals

Settled (question 3 of round 1).

- A crystal is solid, like a tree: you walk round it.
- **Any hit lights it**: a basic attack, an arrow, a skill that reaches it. It lights 4.5 units round itself for
  **20 seconds, for everyone on the map**, flickering for its last 3. Hitting it again while lit starts the 20 again.
- Nothing else: no damage, no healing, no EXP. It can't be broken.
- Crystals matter to two monsters (the pale newt and the cave wisp, below) and to the boss.

## Monsters

Seven kinds, each on one or two maps (settled; question 1 of round 1). Every family
moves its own way, and none moves like a monster already in the game.

| Monster | Lv. | Maps | How it moves | How it fights | Spoil |
| --- | --- | --- | --- | --- | --- |
| Glow-worm | 49 | 1, 2 | Inches along: stretches out, then pulls its tail up. Its tail glows. | Its touch, and it spits glow at you from a few steps off (a ring; since `feat/more-boss-moves`). Beaten, it leaves a puddle of glow that lights 2.5 units for 8 s. | Glow sac |
| Mole | 51 | 2 | Underground, as a mound of earth that can't be hit. | Comes up under where you stand, with a 0.9 s ring first. Then it stays up, dizzy, for 2.5 s: that is when you hit it. | Mole claw |
| Pale newt | 53 | 2, 3 | Darts in short bursts, then freezes. | Blind: it hunts in the dark and falls asleep in light. In a lit crystal's reach it only fights back if hit. | Newt tail |
| Crystal crab | 56 | 3 | Scuttles sideways, always turning to face you. | Its crystal shell takes 40% of a hit from the front or sides, all of it from behind. After its claw snap (a 0.7 s lane) it is stuck for 1.5 s and can't turn. | Crystal shard |
| Boulder bug | 58 | 3, 4 | Walks slowly; curled up, it rolls. | Curls into a ball (0.8 s, a lane shows), rolls 7 units, bounces off one wall and rolls on. Curled it takes 40%. It ends on its back, legs in the air, for 2 s. | Bug plate |
| Cave wisp | 61 | 4 | Floats; blinks out and appears somewhere else every few seconds. | Keeps its distance and throws sparks (a ring where you stand, 0.8 s). It is a light itself, 2.5 units. Lit crystals draw it in close. | Wisp ember |
| Spiderling | 63 | 4 | Lowers itself from the roof on a thread; hops. | Pounces 3 units. Its web shot slows your walk for 3 s (the Great Yeti's chill). | Spider silk |

- **Which map has which**, and the mix. Today a map's `monsters` list repeats a kind to make it commoner (two of
  one, one of another). With three kinds: **three of the easiest, two of the middle, one of the hardest**, so half
  the map is the kind you met on the map before.
  - The Caverns 1: glow-worm.
  - The Caverns 2: glow-worm x3, mole x2, pale newt x1.
  - The Caverns 3: pale newt x3, crystal crab x2, boulder bug x1.
  - The Caverns 4: boulder bug x3, cave wisp x2, spiderling x1.
- **What already exists to build them on** (`shared/plains.ts`): the mole is the sand worm's `burrow` with time out
  of reach between (as a flyer is `aloftSince`); the boulder bug is the bull's `charge` with one bounce; the wisp's
  spark is the monkey's `throw`; the web's slow is `chilledUntil`; the crab's and the bug's 40% is new, a share on
  the hit by where it came from (`Monster.heading` is already in the room); the newt's sleep is a check of the
  room's lights. New gaits: inch, dart, float.
- **Starting numbers**, to be settled against `plainsDamageCurve.test.ts` and the pace test in the build. HP is 7.5
  average basic hits at the monster's own level with the best weapon you can hold; EXP is `monsterExp`; touch
  carries on The Desert's line (about 2 a level).

  | Monster | Lv. | HP | Touch | EXP |
  | --- | --- | --- | --- | --- |
  | Glow-worm | 49 | 3,900 | 103-116 | 503 |
  | Mole | 51 | 4,300 | 107-121 | 579 |
  | Pale newt | 53 | 4,800 | 111-125 | 667 |
  | Crystal crab | 56 | 5,700 | 117-132 | 824 |
  | Boulder bug | 58 | 6,400 | 121-136 | 949 |
  | Cave wisp | 61 | 8,600 | 127-143 | 1,173 |
  | Spiderling | 63 | 9,600 | 131-147 | 1,351 |
  | Crystal Spider (boss) | 66 | about 83,000 | 137-154 | about 11,700 |

  The wisp and the spiderling assume the Lv. 60 class weapon (below). The crab and the bug take more swings than their
  HP says when you hit the shell, which is the point of them; their HP may come down for it. Sunforged (41 Defence)
  cuts 29.5% of the spiderling's touch as drawn here, just under the 30% rule, so The Caverns 4's touches come down
  a point or two in the build.
- **Art**: each kind needs a standing picture, a defeated one and its spoil, so 21 pictures for seven kinds. Extras:
  the mole's mound, the boulder bug curled, the wisp's spark, the web. With the boss (standing and defeated), four
  fields, a crystal lit and unlit and a stalagmite, about **34 pictures**. Ten all-new kinds would be about 43.
  Gemini's image quota has run out partway through every area so far, so the build would ship stand-ins first and
  redraw, as The Ruins did (#874, then #925).

## The Crystal Spider

Settled (question 4 of round 1). Lv. 66, one above The Caverns 4's top, by #872's rules for every boss: it
comes 1 to 1.5 minutes after the room opens and after each kill, with a banner ("Something skitters in the dark of
The Caverns 4..."); steady (no hit stuns or pushes it); EXP split by damage; one move every 3 to 6 s.

1. **It walks in the dark.** You always see its eight red eyes. The five crystals round its hollow start unlit.
2. **Up close** it sweeps its legs: a ring round itself, 1.3 s to get out. By turns with that it charges, near or far
   (since `feat/more-boss-moves`): a lane through you, then it stands winded for a second.
3. **From further off** it shoots web: a ring where you stand. Caught, you walk slowly for 3 s.
4. **Lights out, about every 25 s.** It screeches for 1.5 s. Every lit crystal goes dark and everyone's own light
   shrinks to half for 8 s. It climbs its thread to the roof, where nothing can hit it, and drops on someone: a ring
   shows where, 1.2 s before it lands.
5. **Light is how you hurt it most.** Light a crystal while the spider is inside that crystal's reach and it is
   **dazzled for 3 s**: it stands still, does nothing, and takes hits as usual. Each crystal dazzles it once between
   two lights-outs. This is the one thing that stops it.
6. Alone, the fight is: dodge, lead it to a crystal, hit the crystal, hit the spider. With friends, one lights while
   the others hit.

It never needs the dark to be cheated through: a player on the "bright" setting sees the same rings and has the same
3 s windows.

## What you win

By the standing rules, with the cap at 65:

- **Coins**: 2 a spoil, each kind's spoil at 2.5%, the boss's at 20%. Quest coins carry on The Desert's ladder
  beside it: The Caverns 1 20 / 21 / 23 (The Desert 1's), 2 21 / 23 / 24, 3 23 / 24 / 26, 4 24 / 26 / 27.
- **Quests**: three a signpost. Today's two-kind goals are 10 and 5, 20 and 10, 32 and 16 (15, 30 and 48 kills). With
  three kinds, the same totals in the map's own mix: 8 / 5 / 2, then 15 / 10 / 5, then 24 / 16 / 8. The Caverns 1: 15,
  30 and 48 glow-worms. EXP from `questExp`, which reads the map's monsters.
- **EXP**: `monsterExp` for every kind; the pace test decides the rest (below).
- **Gear drops**: any monster drops gear around its level (`gearDropsAt`): Lv. 50 pieces in The Caverns 1 and 2,
  Lv. 60 pieces (Sunforged, and the Lv. 60 class weapons the cap PR adds) from Lv. 57 up.
- **The boss's drop**, 1 in 10, by the rule every boss follows: a Sunforged helmet, a Sunforged plate or the
  killer's Lv. 60 class weapon. The Sand Wyrm drops the same armour, so The Caverns has one thing of its own
  (question 5 of round 1): the **Crystal helmet** ("Picked", 7), which glows.
- **Kill credit** 20 a minute, as every map.

## The pace test

- The Caverns run beside The Desert (Lv. 47 to 62), so The Caverns 1 to 3 join the Beach and The Highlands 3 in
  `BRANCH_MAPS` (`shared/plainsPace.test.ts`): each level there must take within 15% of the main road's time at that
  level. From Lv. 62 The Caverns 4 is the only map, so it is the main road for Lv. 62 to 64.
- `PACED_UNTIL` goes to 65 with the cap. Today every level above 49 is untested.

## Raising the cap to 65 (its own PR, before The Caverns)

Daniel, 13 Dec 11:23am: "level cap can go up yes". Built by another agent (`plains-level-cap`) from this section;
its three open choices were settled at 11:48am ("yes to all") and are marked below. It adds no map and
nothing dark: it lets people past Lv. 50 into The Desert 2 and 3, which have been there since #878, and wear
Sunforged.

The numbers marked "model" are from `shared/plainsPace.test.ts`'s yardstick and `plainsDamageCurve.test.ts`'s
average build, run over Lv. 50 to 64 on the monsters in `main` today (2.17.108). The build reruns them in the tests.

**1. The cap.** `MAX_LEVEL` 50 to 65 (`shared/plains.ts`). As at 30 to 50 (#861), nothing else assumes the number:
the EXP bar and the fighter card show "Top" at `MAX_LEVEL` (`PlainsView.tsx`, `FighterCard.tsx`), and `gainExp` and
`settledProgress` stop there. A saved Lv. 50 row keeps its level with an empty bar and starts filling it. Teleport to
The Desert 2 (Lv. 52) and 3 (Lv. 57) opens by itself (`levelToEnter`).

**2. EXP a level past 50.** The bar keeps the shape it has from Lv. 30, 9% a level (`TOP_GROWTH`); no new constant.

| Level | EXP to the next | Hunting on | Minutes (model) | Against the level before |
| --- | --- | --- | --- | --- |
| 49 | 84,515 | The Desert 1 | 40 | |
| 50 | 92,121 | The Desert 1 | 36 | 0.91 (the Lv. 50 weapon) |
| 51 | 100,412 | The Desert 1 | 38 | 1.06 |
| 52 | 109,449 | The Desert 2 | 36 | **0.95** |
| 53 | 119,300 | The Desert 2 | 37 | 1.04 |
| 54 | 130,037 | The Desert 2 | 40 | 1.06 |
| 55 | 141,740 | The Desert 2 | 39 | 0.98 |
| 56 | 154,497 | The Desert 2 | 41 | 1.06 |
| 57 | 168,401 | The Desert 3 | 41 | 1.00 |
| 58 | 183,557 | The Desert 3 | 42 | 1.03 |
| 59 | 200,078 | The Desert 3 | 46 | 1.09 |
| 60 | 218,085 | The Desert 3 | 46 | 0.99 (the Lv. 60 weapon) |
| 61 | 237,712 | The Desert 3 | 46 | 1.02 |
| 62 | 259,106 | The Desert 3 | 49 | 1.05 |
| 63 | 282,426 | The Desert 3 | 49 | 1.01 |
| 64 | 307,844 | The Desert 3 | 54 | 1.09 |

- **Lv. 50 to 65 is 2.7 million EXP and about 11 hours of hunting** (model), the same as Lv. 30 to 50 takes since
  damage began to scale (the comment on `monsterExp`: "about 11 hours, was 15"). **Settled**: about 11 hours, so
  `TOP_GROWTH` stays 9%.
- **Two steps break the pace test's rule** that from Lv. 20 no level is more than 3% quicker than the one before, a
  weapon level aside: **Lv. 52 (0.95)**, on walking into The Desert 2, and Lv. 55 is on the line (0.98). The sand
  worm (Lv. 52, 4,800 HP, 621 EXP) is three times in four of The Desert 2's spawns and was sized when nobody could
  be Lv. 52. Raise its HP by about 5% (to about 5,050) or cut its EXP the same, and re-read the table; the vulture
  and the scorpion pass as they are.
  - Since 17 Dec 2026 (skills rework PR 2, #1003) the rule lets the first level on a new map be quicker: with the
    5% less a level above you gone, Lv. 52 is about 10% quicker than 51 (`NEW_MAP_QUICKER` in
    `shared/plainsPace.test.ts`), and the sand worm's base HP stays 4,800, with no 5% raise. The curve still grows it,
    as it grows every monster: 18,827 in the room (`monsterHp`).
- `PACED_UNTIL` goes to 65. Add `60` to `WEAPON_LEVELS` with the Lv. 60 weapon, and pin the total for Lv. 50 to 65.
  The test "The Desert 1, as far as the cap lets anyone hunt there" loses its reason; The Desert 2 and 3 get the same
  1% to 10% a level check instead.

**3. Points and skills.**

- **Class points**: `jobPoints` gives 3 at Lv. 10 and one a level, with no cap: 43 at Lv. 50, **58 at Lv. 65**. A class
  has three skills and, for each, one of two upgrades taken in its place once it is at rank 10
  (`shared/plainsJobs.ts`, ADR 0026), ten ranks apiece: **60 points fill a class**. So Lv. 65 falls two short of
  everything, and **no new skill or rank is needed**. Nothing to change.
- **Beginner skills**: `beginnerPoints` stops at 10 (`BEGINNER_POINT_CAP`), nine of which fill the three skills.
  Nothing to change.
- **Ultimates** fill from damage dealt (`meterSize` reads `basicDps`, which reads the level), so they keep their
  pace. Nothing to change.
- The class reset, the Class tab's Moves card and the skill tree read points from the level and show whatever is
  left. To check in the build: the tree with 58 points, and a row of 15 unspent points on someone who was Lv. 50
  before and levels fast.

**4. Weapons and armour, Lv. 50 to 65.**

- **A Lv. 60 weapon for each class**, on #876's rule (the range one wider, the gap one wider: widths 6, 7, 8, 9, 10
  and gaps 3, 4, 5, 6 so far): **Damage 89-100, 600 coins** (prices so far 80, 120, 180, 270, 400, each half as much
  again). It is the reward at Lv. 60 that Lv. 20, 30, 40 and 50 each had, and Sunforged armour has had no weapon
  beside it. Daniel Kim sells it by its level alone (`gearSellerOf`). Looks are colours, not pictures (`gearLook.ts`):
  one more row a class, a sixth size in `CLASS_SIZES`. **Names, settled**: Sunstrike bow, Sunfang dagger, Sunforged
  greatsword, Sunfire staff, to go with the armour.
- **Armour**: Sunforged (Lv. 60, helmet 18 and plate 23, 280 and 370 coins) is in `GEAR` and can now be worn. No
  Lv. 65 tier: armour comes every 10 levels. Dragonscale (Lv. 50) carries Lv. 50 to 59.
- **Defence**: the rule is that a full set cuts 30% to 45% of an on-level touch. Sunforged (41) against the vulture
  (119-134) cuts 32%, tested today. Against the Sand Wyrm it doesn't apply (bosses are left out).
- **Drops** need no change: `gearDropsAt` takes pieces within 3 levels or the nearest, so Lv. 50 pieces drop to
  Lv. 54, both from Lv. 55 and 56, Lv. 60 pieces from Lv. 57. The Sand Wyrm's 1 in 10 already lists Sunforged and
  "the killer's Lv. 50 class weapon"; make that the Lv. 60 one (`weaponLevel`), as each boss drops the tier at its
  level.

**5. Damage and hits a kill.** Damage already scales 5% a level from Lv. 20 (`damageScale`), with no top.

| You | Monster of your level | Basic hits, Mage / Archer / Rogue / Warrior (model) | The Sand Wyrm at 65,000 HP, yardstick hits |
| --- | --- | --- | --- |
| Lv. 50 | Scorpion (4,100) | 7 / 7 / 8 / 5 | 299 |
| Lv. 52 | Sand worm (4,800) | 7 / 7 / 8 / 6 | 237 |
| Lv. 56 | Sand worm | 6 / 6 / 6 / 5 | 131 |
| Lv. 57 | Vulture (7,600) | 8 / 8 / 9 / 7 | 115 |
| Lv. 59 | Vulture | 8 / 8 / 8 / 6 | 90 |
| Lv. 60, the Lv. 60 weapon | Vulture | 6 / 6 / 7 / 5 (7 / 7 / 8 / 6 without it) | 71 |
| Lv. 64 | Vulture | 5 / 5 / 6 / 4 (6 / 6 / 6 / 5 without it) | 49 |

- Every regular monster stays inside the 5 to 10 guide at every level from 50 to 64, with or without the new weapon.
  `plainsDamageCurve.test.ts` stops at Lv. 50 in three places (the `test.each` lists and the "11 to 50" loop): run
  them to 65.
- **The Sand Wyrm** (Lv. 63, 65,000 HP): at Lv. 62 to 64 it takes 49 to 57 yardstick hits. At today's damage the Golem
  King takes 67 at its own level and the Great Yeti 52. **Settled** (Daniel, 13 Dec 12:44pm: "sand wyrm should be
  suggested scaling similar to the other bosses"): 75,000 HP, 59 hits at Lv. 63, with its EXP kept per HP (7,600), in
  this PR. The table of every boss is in DESIGN.md, "Level cap 65".
- **Hurt taken** grows 8% for each level a monster is above you (`takenMultiplier`) and HP 10 a level (`maxHp`: 540
  at Lv. 50, 690 at Lv. 65 before the class's share). Nothing to change.

**6. Older app versions.**

- A phone from before this PR has `MAX_LEVEL` 50 in its bundle. It shows anyone above Lv. 50 as "Lv. 50, Top" in its
  own HUD, as older phones did at 30 (#861). The room and Convex use the real level, so EXP, levels, damage, HP and
  points are right underneath, and the phone catches up over the air on its next launch.
- Convex and the room deploy with the release, so a Lv. 50 on an older phone starts gaining EXP at once and can
  reach Lv. 51 without seeing it. Their level-up burst still plays (the room sends `level`).
- **To check in the build, with a phone's bundle from `main` against the branch's room** (the lesson from #775: a
  Node script can join a room as any app version): that its HP bar, sized from its own idea of the level, doesn't
  read over-full or let a potion look wasted; that its Class tab doesn't refuse to spend points it thinks it hasn't
  got (Convex decides; the phone only shows); and that its shop shows the Lv. 60 pieces it knows (Sunforged) as
  locked and doesn't crash on the four weapon ids it doesn't know (`gearSeen` draws an unknown sword as the Starter
  sword; its Bag leaves out what it can't name).
- Nothing a released app calls is removed or renamed. No new Convex function.

**7. Schema.** None: `plainsProfiles.level` is a number, and gear is kept by id.

**8. Tests and checks that name 50.** `shared/plainsPace.test.ts` and `plainsDamageCurve.test.ts` (above);
`shared/plainsGear.test.ts` (six weapon tiers, the spread rule, Lv. 60 drops); `shared/plainsDesert.test.ts` (the
quest test that skips maps at or over the cap now covers The Desert 2 and 3; the Sand Wyrm's drop and HP);
`convex/plains.test.ts` ("The Desert 2 and 3 shut at Lv. 50" becomes open at 52 and 57; a Lv. 50 row gains EXP;
equip at Lv. 60, not before); `src/world/plains/gearLook.test.ts` (a sixth size); the web check `plains-desert`
(its Lv. 50 Warrior sees The Desert 2 and 3 locked). It touches `shared/plains*.ts`, so it needs a review of its
head.

**9. Not in this PR.** The Caverns, any new skill, and the Crystal helmet.

## How the dark is drawn

From the code as it is on `main` (2.17.108). The rules: plain React Native views, nothing native added, no GL, and
no cost a frame that an iPhone would feel.

**What the field is today** (`Scene` in `src/world/plains/PlainsView.tsx`): one view holds the whole world (the
field's picture, the fence, moves' marks, portals, trees, plants and the cast) and slides under the camera with one
transform a frame. #875 and #898 measured where a frame goes: on iOS the cost is one Reanimated commit for each
frame in which anything animated changes, not the number of views; on web it is each style written. So the design
is: **nothing new may change every frame while you stand still, and as little as possible while you walk.**

**Ruled out**: Skia (it is in the app for the Café's Chase, but it is GL, and one full-screen canvas over the field
redraws whenever anything moves); an SVG mask (the app has no SVG library); one full-screen dark sheet with holes
(plain views can't cut more than one soft hole in a sheet, and lights overlap); a grid of dark tiles with their own
opacities (blocky, and dozens of views changing as you walk).

**The design: the dark is the picture, and each light is a window onto the lit one.**

1. **Two pictures a map.** The lit field picture is drawn as every field is. The dark one is made from it by a
   script (30% brightness, a blue tint), so the two line up to the pixel. `FieldArt` draws the dark one. That is the
   whole cost of darkness with nobody near: none.
2. **A light is a round window** in the world view: a view with `overflow: "hidden"` and a full `borderRadius`,
   squashed by the field's tilt as `DeepSnow`'s ovals are, holding the lit picture shifted so it lines up with the
   dark one under it. Inside, on top, a ring picture fades the window's edge back to the dark, so the edge is soft.
   The lit picture is the same image the dark one was made from, so iOS decodes it once however many windows
   show it.
3. **A crystal's window never moves.** It sits in the world view and slides with it for free. Lighting it is one
   opacity fade; lit, it costs nothing a frame. The daylight at The Caverns 1's mouth is the same, always on.
4. **Your own window moves with you**: two transforms a frame while you walk (the window, and the picture inside it
   the other way), in a frame your avatar already commits. Standing still: nothing.
5. **Other players and glow-worms** don't get a window. Each has a soft pale glow picture under its feet inside the
   view it already has, so it costs no new animated view. It brightens the ground without revealing it, which reads
   as a lantern at a distance. If two people stand together, yours reveals the ground for both.
6. **The cast** (monsters, players, stalagmites) is drawn over the ground, so the windows don't light it. Each one's
   opacity is set by how far it is from the nearest light: 1 in the light, down to about 0.25 in the dark, where it
   blends into the dark ground. That is one more number in the style a monster's view already writes
   (`poseOf`'s `useDerivedValue`, #898), not a new view. The eyes are a small picture at full brightness on top.
7. **Where two windows overlap**, the one on top draws its soft dark edge over the other's light. So crystals are
   placed with their windows apart or meeting only at their dim edges, and your own window fades out as you walk
   into a crystal's light, where it adds nothing.

**Battery saver** (the World's Motion setting on "saver", or Reduce Motion: `useBatterySaver`, which already holds
the field to 30 frames a second and stills the plants): no soft edges (the ring pictures are left out, so a light
is a plain oval), no fades (a crystal is lit or not; a monster is seen or not, checked 10 times a second on the art
clock), glows don't pulse, and the crystal's flicker before it goes out is a steady dimmer picture.

**To measure before any art is drawn**, with `scripts/plains-perf.mjs` (web `--styles`, and macOS `sample` on the
iOS Simulator as #898 did), on a field with six windows: standing still in a lit chamber adds no style writes;
walking adds two a frame; the Simulator's main thread stays within what one more animated view cost in The
Mountains (the snowfall's 5 to 9% of a core). If the clipped windows cost more than that on iOS, the fallback is
windows with hard edges only, which is the battery saver's version.

### As built (PR 1, The dark, measured)

On a map that exists only for checks (`src/world/plains/darkTest.ts`, shown at `/e2e-plains-dark`, which goes home
in a build people use). No map in the game is dark yet. Where it differs from the design above:

- **One picture, not two.** The dark ground is the lit picture itself at 30% (Bright: 60%) over the cave's navy,
  which is what "30% brightness, a blue tint" makes, lines up by construction, and costs no second download. Bright
  needs no picture of its own.
- **Windows blend with `mixBlendMode: "lighten"`** (a plain style: React Native 0.88 on iOS, CSS on web; no GL,
  nothing native). Where two lights overlap, the ground is as lit as the brighter makes it and neither draws its dark
  rim over the other, so point 7's workaround (fading your own window near a crystal) isn't needed, and **everyone in
  view carries a real window**, not a glow under their feet (point 5). A 2-point navy rim hides the hairline the
  window's own edge would leave.
- **Something in the dark** is drawn at 25% (Bright: 70%), its name and HP bar fade out before it does, and a monster
  shows its bright eyes until it is lit, where its picture has them (`eyes` in `MONSTER_ART`), leaning and stretching
  with its body. Other people's names are in light letters. A move's red mark is never dimmed.
- **A dark map leaves out** the fence, clouds, birds, plants and butterflies; a stalagmite is a new kind of tree.
- **The battery saver**: hard-edged ovals, no blend, no fades, the cast seen or not, lights worked out every 100 ms,
  and a lit crystal's last 3 seconds a steady dimmer light.
- **"Cave light"** is the World setting `plainsCaveLight` (Normal or Bright, kept on the phone). Its row, "Bright cave
  light", is in the Settings tab only where `SettingsTab` is given `caves`, and the game doesn't give it yet: it
  shows nobody a setting that does nothing for them. PR 2 turns it on with The Caverns 1.
- **Left for PR 2**, as they live in the room: auto-lock picking only monsters you can see, crystals lit by hits,
  glow-worm puddles, and what the minimap shows on a dark map.
- **Stand-in art**, drawn by `scripts/plains-cave-art.mjs`: the cave ground, stalagmite, crystal (unlit and lit) and
  the light's soft edge. The ground is The Ruins 3's layout recoloured.

**The numbers** (13 Dec 2026, `node scripts/plains-perf.mjs dark`, and the iOS Simulator's main thread through
`ps`). Web, at 844 x 390, style writes a frame:

| Scene | Standing | Walking |
| --- | --- | --- |
| The same scene on a map that isn't dark | 14.8 | 41.8 |
| Your light alone (the crystals out) | 2 | 33.2 |
| Six lights (five crystals and yours) | 2 | 32.4 |
| Six, hard edges | 2 | 32.4 |

The 2 standing are the golem's held red mark; your light adds exactly 2 a frame while you walk, and lit crystals none.
Every variant is the same scene, with everyone in the same places. iOS Simulator (iPhone 17 Pro, release bundle,
median of three 12 s spans, % of one core; the app had no backend, so it was retrying its connection throughout,
the same in every row):

| Scene | Main thread, standing | Main thread, walking | All threads, walking |
| --- | --- | --- | --- |
| The same scene on a map that isn't dark | 40.9 | 43.7 | 119 |
| Your light alone (the crystals out) | 20.1 | 26.6 | 73.4 |
| Six lights | 19.7 | 26.4 | 72.1 |
| Six, hard edges | 20.2 | 25.9 | 71.4 |

A dark map costs less than the same map lit, because it leaves out the plants, butterflies and clouds. Hard edges
save nothing measurable on the main thread, so **soft lights stay**, and hard edges are the battery saver's only.
The Simulator draws with the Mac's GPU, so these say nothing about blending's GPU cost on a real phone; a phone with
the battery saver on gets no blending at all. A map that isn't dark is no worse than on `main`: `plains-perf.mjs
web --styles` on The Plains 1, five runs each, median standing 809 writes a second (main 926) and fighting 1,363
not counting your own avatar's (main 1,291), with the same script time (78 ms a second), within the runs' spread.

## Readable for people who see poorly

- **Dim, not black**, as above: the darkest thing on screen is 30% of its lit self, and the path stays lighter than
  the ground around it in the dark picture too.
- **Danger is never dimmed.** Monsters' eyes, the red marks of their moves, poison and chill numbers, and the boss's
  drop ring are drawn at full strength over everything. A hidden monster can't start a move you can't see coming.
- **Shape as well as colour**: a lit crystal has rays and a wider outline, not only a brighter blue; a dazzled boss
  has stars over it; the crab's "shell" hit shows a small shield beside a smaller grey number.
- **A setting, "Cave light: Normal / Bright"**, with the World's other settings (kept on the phone, as Motion is).
  Bright draws the dark picture at 60%, your own light half as wide again, and nothing in the cast under 0.7. It
  changes nothing in a fight ("Picked", 3), so anyone may leave it on.
- **Names, HP bars and chat** over heads are drawn above the field (`FieldTalk`) and stay as bright as today; the
  HUD is untouched.
- **Checked** in the build with the web check's screenshots at both settings, and on the iOS Simulator at the
  lowest screen brightness.

## What the room must know

The room is `shared/plains.ts` run by the Durable Object (`plains-server/`). Combat never calls Convex.

- **Where the crystals are**: `MapSpec.crystals`, spots. Solid, through the same `solidsOf` that makes trees and
  Daniel Kim solid.
- **Which are lit, shared by everyone on the map**: `Field.crystals`, one `litUntil` on the room's clock for each.
  A swing or skill whose reach covers a crystal lights it. Phones get the list whole when they join and again only
  when it changes (five or six numbers), beside `fighters` and `monsters` in the `state` message, and a `lit` event
  for the flash. Nothing is sent as a crystal burns down: the phone has `litUntil` and its own copy of the clock.
- **Where light is**, for the pale newt, the wisp and the boss: lit crystals, and each fighter's spot and reach. The
  room has all of that already.
- **New on a fighter**: `dimmedUntil` (the boss halved your light), sent while it lasts as `chilledUntil` is.
- **New on a monster**: time under ground (the mole), as `aloftSince` is for flyers; `dazzledUntil` (the boss).
- **New on a hit**: `shell: true` when a crab or a curled bug took 40% of it, for the grey number.
- **Not the room's business**: what you can see. The glow-worm's puddle is drawn from the `kill` event the phone
  already gets.
- These files are the Plains netcode (`shared/plains*.ts`, `plains-server/`), so the build needs a review of its
  head at any size.

## Older app versions

As The Ruins, The Mountains, The Desert and The Outpost went (DESIGN.md, each one's "Older apps"):

- An older phone doesn't know the ids `caverns1` to `caverns4`. A player saved there sees the Garden (`placeFrom`,
  `src/world/useWorld.ts`) and never opens a Caverns room; their World map has no Caverns.
- **In The Mountains 3 and The Desert 2** an older phone draws no third gate. Standing on its spot for 1.5 s, the
  room sends `portal` to a Caverns map, which the older phone ignores because its own `portalAt` finds no portal
  there (#750's guard); the portal's aura repeats while it stands there. Both maps' other gates work as before, so
  nobody is stuck. This is the accepted gap of every new gate so far.
- Crystals, the seven monsters, the shell hits and the boss exist only in Caverns rooms, which older phones never
  join. So none of the new fields or events reaches them, no monster needs a `KNOWN_SINCE` version, and the boss
  needs no `SAID_BOSSES` entry.
- Someone in a Crystal helmet looks bare-headed to an older phone (`gearSeen` draws unknown armour as none), and its
  Bag can't show one.
- **Convex**: `travel` and `acceptClaim` read the maps from `PLAINS`; `world.places` returns four more counts. No
  function is removed or renamed.

## Schema

None expected, in either PR. Places are strings (`convex/schema.ts`), gear and spoils are kept by id, the level is a
number, and the "Cave light" setting stays on the phone. If the build finds it needs a field, it is optional and
listed in the PR.

**Added after the plan (14 Dec 2026):** The Lantern Camp, a lit rest place with no monsters between The Caverns 1
and 2, for Lv. 50+, where Wilfred sells the Lv. 60 gear (docs/plains/DESIGN.md, "The Lantern Camp as built"). It is
not in `caverns/layouts.mjs`: its shape is `CAVE_CAMP` in `shared/plains.ts`.

## Build plan

Four PRs of The Caverns' own, after two pieces of other people's work. Each touches `shared/plains*.ts`, so each is
Plains netcode and gets a review of its head; each carries its layouts, fields, tests, web and iOS checks, a
`changelog.d` note and screenshots, and its spots on the World map's "Underground" inset.

**Waits for:**

- **The level cap at 65** (`plains-level-cap`, above). Without it nobody can be the level of The Caverns 2 to 4, and
  there is no Lv. 60 weapon to size the last map's monsters by.
- **The map groundwork**: PRs 1 and 2 of `docs/plains/plans/map-layouts.md`'s build plan (a layout per map with
  gates on any side; then blocks, the route finder, monsters by ground, `boss.at` and `boss.keep`, and the update
  notice for a phone that is behind). Tunnels and chambers are blocks.
- **Not** the area redraws (that plan's PRs 3 to 8). Until The Mountains 3 and The Desert 2 are redrawn (its PRs 7
  and 8), the two gates stand at today's free `BRANCH_GATE` spot on each; each moves to its cave mouth or sinkhole
  in the PR that redraws its map.
- **Art** comes through Gemini's image quota, shared with every other Plains job: stand-ins first where it runs
  out, listed in the PR, as The Ruins did.

**The PRs, in order:**

1. **The dark, measured.** The two pictures a map, light windows, the cast's fade, the battery saver's version and
   the "Cave light" setting, on a map that exists only in tests and checks, with the numbers "How the dark is
   drawn" asks for (web style writes, the iOS Simulator's main thread). No new place to go yet. If the windows
   cost too much on iOS, this is where the hard-edged fallback is chosen, before any art.
2. **The Caverns 1.** The map, its gate from The Mountains 3, crystals in the room, glow-worms and their puddles,
   three quests. Waits for 1, the level cap and the groundwork.
3. **The Caverns 2 and 3.** Moles, pale newts, crystal crabs and boulder bugs (time under ground, sleeping in the
   light, the shell's 40%, the roll and its bounce), the gate to The Desert 2, six quests, the branch rows in the
   pace test. Waits for 2.
4. **The Caverns 4.** Cave wisps, spiderlings, the Crystal Spider (lights out, the drop from the roof, the dazzle)
   and the Crystal helmet, three quests, The Caverns 4 as the main road from Lv. 62 in the pace test. Waits for 3.

3 and 4 could be built side by side once 2 has merged: they share only the monster table.

### As built (PR 2, The Caverns 1)

Where it differs from the plan above:

- **The gate from The Mountains 3** is a west gate at its cave mouth, (-10.6, -0.6), not `BRANCH_GATE`, which
  stands in The Mountains 3's deep snow. The Mountains 3's layout fingerprint moves for the gate's opening.
- **The glow-worm has 4,100 HP**, not 3,900: at 3,900 The Caverns 1 ran 0.85 of the main road's time at Lv. 49, past
  the pace test's band for a branch. At 4,100 it runs 0.92 to 0.94 at Lv. 48 to 50.
- **The daylight reaches 4.8**, not about 4, so the signpost stands in it with room to read it.
- **The quests pay 14 / 14 / 16 coins**, The Desert 1's since the 30% cut of 10 Dec (the 20 / 21 / 23 above are
  from before it), and 15 / 30 / 48 glow-worms, as "What you win" has them. Since the second 30% cut (15 Dec),
  9 / 9 / 11.
- **Which crystals are lit** is `Field.lit`, a crystal's id to the room's time it goes out, sent in every `state`
  message while any is lit (at most three numbers), and left out otherwise; there is no `lit` event. A hit lights
  a crystal when it is ahead of the swing within the weapon's reach plus a trunk, as a swing reaches a tree; a cast
  lights it the same way as it starts, and an area skill (Cleave and Crushing Blow's arc, a ring such as Whirlwind's)
  lights what its own shape reaches when it lands.
- **The minimap marks each crystal** with a small diamond, lit or not, so it can be found in the dark.
- **Art**: the glow-worm, beaten and standing, and the Glow sac are painted (Gemini). The Caverns 1's field and the
  crystals are stand-ins drawn by `scripts/plains-cave-art.mjs`, the field from the map's layout so its rock and the
  room's blocks can't disagree; listed in the PR.

### As built (PR 3, The Caverns 2 and 3)

Where it differs from the plan above:

- **HP follows The Desert, not the table above.** The table was written before #930 raised The Desert's HP for the
  Lv. 60 weapon (the vulture went to 8,700 at Lv. 57), and at its numbers a boulder bug took 3 basic hits at Lv. 65.
  The four now sit on The Desert's curve between the sand worm (Lv. 52, 4,800) and the vulture: the mole 4,500,
  the pale newt 5,400, the crystal crab 7,700 and the boulder bug 9,300. Touch and EXP are as planned. The damage
  curve and the pace test pass with The Caverns 2 and 3 as branches within 15% of the main road.
- **A mole touches nobody.** Under ground it can't touch; up, it is dizzy (the room's `dazedUntil`, the same as a
  Stunning Charge's daze, so phones draw the stars), and a dazed monster touches nobody. Its burrow (a 0.9 s ring,
  123 to 139) is how it hurts. Phones tell it is under ground from `dazedUntil` too, so nothing new is sent.
- **Moles and pale newts go after anyone near** (6 and 5 units) without being hit first: a new `hunts` on the
  monster spec. A newt asleep in the light lets go of whoever it was hunting; a hit wakes it, light or not. The room
  sends `asleep: true` on a sleeping newt, and phones draw a "z z" over it.
- **Review fixes (CodeRabbit on #938):**
  - A sleeping newt doesn't hurt anyone who walks into it.
  - War Cry wakes a sleeping newt, and holds a hunting one on the Warrior when the light comes on.
  - Awakening's lifesteal heals from what the shell let through.
  - A longer daze (a Stunning Charge's) outlasts the boulder bug's rest on its back and the mole's time up.
  - A critical hit the shell took is drawn grey and small too.
- **The shell** is worked out as the hit lands, from where the hitter stands against the crab's facing (all but the
  back 90°); the room's `hit` event carries `shell: true` and phones draw the number grey with a shield.
- **The roll's bounce** turns off whatever stopped it (across, along or straight back, whichever leaves the most
  room) and rolls the rest with no wind-up, once. On its back the bug is dazed, so it draws as beaten and touches
  nobody. While curled it draws as a ball.
- **Gaits**: the newt's "dart" is new; the mole glides, the crab scuttles and the bug trots, as gaits already there.
- **Gates**: The Caverns 1's west gate to The Caverns 2 (its layout's round goes to 2), The Caverns 2's west to The
  Caverns 3, and its north gate up The Desert 2's sinkhole, a south gate at (7.4, 8.4) in its east basin. The Desert
  2's layout fingerprint moves for the sinkhole. The Caverns 3's west gate to The Caverns 4 waits for that map.
- **Daylight**: a little (3.5) under the sinkhole in The Caverns 2's middle chamber; none in The Caverns 3.
- **Quests** pay 14 / 16 / 16 and 16 / 16 / 18 coins, the table's 21 / 23 / 24 and 23 / 24 / 26 after the 30% cut. Since the second
  30% cut (15 Dec), 9 / 11 / 11 and 11 / 11 / 12.
- **The World map's inset** is wider (135 to 420 across) to hold three places in a row, with a second tunnel from The
  Desert 2; a cloud moved off it.
- **Art**: Gemini (Garden classic through agy, one picture a call) drew the mole, the beaten mole, its mound and the
  Mole claw (`docs/plains/art/`, copied to `assets/images/plains/`); the mole's eyes in the dark are measured from its
  picture. Its quota ran out after them, so the pale newt, the crystal crab, the boulder bug (standing, curled and
  beaten), their three spoils and both fields are stand-ins drawn by `scripts/plains-cave-art.mjs`, listed in the PR.

### As built (PR 4, The Caverns 4 and the Crystal Spider)

Where it differs from the plan above:

- **HP follows The Desert and the pace test, not the table.** The cave wisp has 12,300 (the table's 8,600) and the
  spiderling 14,000 (9,600), on The Desert's curve after #930 as in PR 3. With The Caverns 4 as the main road from
  Lv. 62, the pace test needs each level to take a little longer than the one before: at 11,300 and 12,800, Lv. 62
  went faster than Lv. 61 (0.98 of it). The damage curve stays at 5 to 10 basic hits, and Lv. 60 to 65 now takes 4.3
  hours on the main road (4.4 before). The Caverns 4 is a branch at Lv. 60 and 61, within 15% of The Desert 3.
- **The Crystal Spider has 89,000 HP** (about 83,000), 60 hits of the Lv. 60 weapon at Lv. 66, inside the bosses'
  52 to 67. Its EXP is 8,600 (about 11,700): the spiderling's EXP per HP, as the Sand Wyrm pays the vulture's.
- **Touch** came down two points for the 30% rule, as the table said it might: the spiderling 129-145, the spider
  135-151. The wisp's is as planned.
- **The map** (34 x 20, "The Spider's Hollow"): an antechamber at the east end with the gate back to The Caverns 3
  and one crystal, a tunnel, and the round hollow at the west end with five crystals in a ring round where the spider
  wakes. The spider keeps to the hollow. The Caverns 3's west gate leads here.
- **Lights out** starts its 25 s from the spider's first chase. The screech is a move with no ring; as it ends the
  room clears every lit crystal, sends each fighter's `dimmedUntil` (8 s), and the spider climbs (0.6 s, drawn up a
  thread to 4 units). A second later it crosses above whoever it chases (or the nearest fighter) and drops: a ring for
  1.2 s, lowering a little, then it lands there. With nobody left to drop on it comes down where it is. On the roof
  nothing can hit it, lock on to it or tap it.
- **The dazzle** is the room's `dazedUntil` (the stars a Stunning Charge draws) with its stun, and it drops whatever
  move or stomp the spider was making. A crystal dazzles it when lit by any hit, skill or ring while the spider is
  within the crystal's light (4.5 units). The spider keeps the crystals that dazzled it since the last lights out.
- **The Crystal helmet** is a `GearSpec` with `unsold: true`, so no shop lists it and no monster drops it; its own
  1 in 20 roll goes to whoever did the boss the most damage, the same one the boss's drop is rolled from. A save takes
  it only from The Caverns 4 (the boss's drops include it). Tier 10, pale cyan (`#BFF4F7`).
- **The wisp's blink** is 3 to 5 s apart, to a spot 2 to 4 units off with a clear way to it (8 tries, else it stays).
  The room sends `blinkAt` and phones fade it out and in. Its light counts in the room's `inLight` (auto-lock) as well
  as on phones. A lit crystal within 10 units draws a wandering wisp to drift within 2 of it.
- **The spiderling** comes down from 4 units over its birth. Its web throw's slow is a new `chillMs` on any ring
  that lands, which the spider's web uses too.
- **Quests**: "Rolling stones", "Will o' the wisp" and "The spider's hollow", paying 16 / 18 / 18 (24 / 26 / 27
  before the 30% cut).
- **The World map's inset** is wider to the west (38 to 420), with The Caverns 4 west of The Caverns 3; the compass
  and a cloud moved out of its way.
- **Art**: every new picture is a stand-in drawn by `scripts/plains-cave-art.mjs` (the wisp, the spiderling and the
  spider, each standing and beaten; the Wisp ember and Spider silk; The Caverns 4's field), listed in the PR.

## Round 1: questions and answers (13 Dec 2026)

Sent as `~/agent-ops/queue/plains-caverns-round-1.md`. Daniel, 11:48am: "caverns questions yes to all".

**Q1. Seven kinds of monster that carry over, ten all new, or five?**
Recommended: **seven** (the table above). Each of The Caverns 2, 3 and 4 has three kinds, one of them met on the map
before, as every other area does it. Ten all-new kinds means every map is a fresh set, about nine more pictures and
three more ways of fighting to build and balance. Five (the three from the pitch and two more) means each kind is
on two or three maps and The Caverns 4 feels like The Caverns 3.
_Status: ✅ as recommended (Daniel, 13 Dec 11:48am: "yes to all")._

**Q2. How dark, and do friends' lights add to yours?**
Recommended: **dim, not black; you light about a third of the screen each side of you; everyone's light adds up.**
The dark only hides: monsters fight the same, and you can still hit one you can't see. Auto-lock picks only what you
can see. For the player: walking alone is tense, walking together is easier, and nobody is ever blind.
_Status: ✅ as recommended (Daniel, 13 Dec 11:48am: "yes to all")._

**Q3. What does hitting a crystal do?**
Recommended: **it lights its whole chamber for 20 seconds, for everyone, and nothing else.** Any hit does it. For
the player: a reason to swing at something that isn't a monster, and a thing to do for the people behind you. The
other way is for crystals to do more (heal a little, or hurt monsters in their light), which makes standing by one
the best way to play every fight.
_Status: ✅ as recommended (Daniel, 13 Dec 11:48am: "yes to all")._

**Q4. The Crystal Spider: is this the fight?**
Recommended: **the six steps above.** It puts every light out and drops from the roof; you light a crystal beside
it to dazzle it for 3 seconds. For the player: the only boss you beat with the map, not only with your weapon, and
one a single player can do.
_Status: ✅ as recommended (Daniel, 13 Dec 11:48am: "yes to all")._

**Q5. What can you win only in The Caverns?**
Recommended: **a Crystal helmet from the Crystal Spider**, Lv. 65, never sold, a little better than Sunforged, and
it glows: your own light in The Caverns reaches further. Besides the usual 1 in 10 Sunforged piece or Lv. 60 weapon.
The other ways: nothing new (the Sand Wyrm's drops again), or a whole Crystal set (a helmet and a plate).
_Status: ✅ as recommended (Daniel, 13 Dec 11:48am: "yes to all")._

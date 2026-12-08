# Next work: implementation guide

Written 8 Dec 2026 from Daniel's decisions that day. Each section below is one
PR (or a short stack), in the order to build them. Every PR follows
`AGENTS.md` and `CODING_STANDARDS.md`: a `changelog.d` note, tests, a
`docs/plains/DESIGN.md` section quoting Daniel, glossary terms in
`docs/context/world.md`, and verification on web and the iOS simulator.

Already merged or in review, so not repeated here: the weapon tier spread
(#855), quest rewards (#858, revised by #860), class Ultimates (#857), the
level cap and level gap (#861), web keyboard shortcuts (#853).

## 1. Mobile performance

Daniel: "improve performance on mobile, it's laggy at the moment and uses a
lot of cpu/gpu, is there a way to optimise?"

Measure before changing anything, on the iOS simulator and on web:

- Scenes: The Plains with several monsters and other players, a fight with
  skills and an Ultimate (the Arcane Beam is the heaviest effect), and the
  Garden.
- Numbers: JS frame time, React commits per second per component (React
  profiler), and which animations run on the UI thread versus the JS thread.

Suspects to check, not assume:

- Room ticks causing a `setState` that re-renders the whole `PlainsView`, the
  HUD or the chat bar.
- Convex queries re-firing on every tick.
- JS-driven `Animated` where a Reanimated shared value would do.
- Many absolutely positioned views or effect layers redrawn every frame;
  shadows, blur and opacity layers.
- Timers and intervals that keep running off screen or with the app in the
  background.
- Lists without memoised rows; images without caching.

Fix the biggest costs with before/after numbers in the PR body. Keep gameplay
and visuals the same. No new native dependency unless the gain is large (it
needs a new App Store build); name it in the PR instead. Split into up to three
PRs if the work separates naturally, smallest first.

## 2. The Ruins 1-3 and The Outpost

### Decisions (Daniel, 8 Dec 2026)

| | |
|---|---|
| The Ruins 1 | Lv. 23-27, bats and skeletons |
| The Ruins 2 | Lv. 27-31, skeletons and mummies |
| The Ruins 3 | Lv. 31-35, mummies and stone golems; boss: the Golem King |
| Entry | The Highlands 2's shut gate (`RUINS`, `MapSpec.shut`, `shutGateAt`) becomes the portal to The Ruins 1 |
| Chain | Each Ruins map leads to the next through its far gate and back through its near gate |
| The Outpost | A branch off The Ruins 2 (a second portal); The Ruins 2's far portal still leads to The Ruins 3 |
| Outpost entry | Anyone can walk in through the portal; teleporting there needs Lv. 30 |
| Outpost look | Like the Garden, but landscape with joystick walking like the Plains; no monsters |
| Shopkeeper | Daniel Kim |
| Spoils | 2 coins each for Ruins spoils (`spoilPrice` already returns 2 for ids starting `ruins` after #860) |

Monster behaviour:

- **Bats** dart in and out, like the hawk's dive.
- **Skeletons** walk and swing.
- **Mummies** are slow and tough.
- **Stone golems** are slow and hit hard.

The boss follows the Giant Snail pattern (`BossSpec`, `bossDropFor`), with a
1 in 10 gear drop.

### Gear and the shops

- **Wilfred Teh** (the Garden) sells only gear below Lv. 30. The Lv. 30 Runed
  helmet and plate and the four Lv. 30 class weapons move to Daniel Kim.
- **Daniel Kim** (The Outpost) sells all Lv. 30+ gear, every potion plus two
  new ones, and buys spoils and gear like Wilfred.
- **New potions:** Elixir (250 HP) and Grand elixir (400 HP). Pack sizes and
  price follow the existing `Pack` rule (always 1 SOW coin a pack).
- **New armour**, every 10 levels from 30 (Daniel: "only add armour every 10
  lvls from 30"):

  | Level | Set | Helmet defence | Plate defence |
  |---|---|---|---|
  | 40 | Obsidian | about 13 | about 15 |
  | 50 | Dragonscale | about 15 | about 17 |

  Tune the defence against the new monsters' damage the way #848 did, so the
  share of damage armour blocks stays about the same.

- **New weapons:** each class gets one at Lv. 40 and one at Lv. 50, following
  #855's rule (width and gap both grow by 1 per tier): about 57-66 and 72-82.
  Confirm with a hits-to-kill table against Ruins and Mountains monster HP.
- **Drops:** Daniel Kim's gear joins the normal kill drop pool (1 in 200,
  within 3 levels of the monster). The Golem King drops a Runed piece.

### Where things live

- Maps: `PLAINS_MAPS`, `PLAINS` and `MapSpec` in `shared/plains.ts`; trees from
  `fieldTrees` with new seeds; quests in `QUESTS` (three per map, like the
  Highlands).
- Monsters: `MONSTERS` and `MonsterKind` in `shared/plains.ts`; follow the
  hawk's dive and the bull's charge for special moves; tests beside
  `shared/plainsHighlands.test.ts`.
- Places: `PLACES`, `PLACE_TITLES` and the per-place records in
  `shared/world.ts`. The Outpost is a new place with a `BUILDERS` entry, like
  `buildGarden`, but landscape.
- World map: `LOCKED_SPOTS` in `worldMapLayout.ts` (remove the Ruins lock),
  add The Ruins and The Outpost spots, and redraw with
  `node scripts/world-map-art.mjs`.
- Shops: `WilfredShop.tsx` and the gear catalogue in `shared/plainsGear.ts`.
  Give each gear piece a seller instead of hard-coding the Lv. 30 cut-off in
  the UI.
- Older apps: they don't know the new map ids. Follow the Highlands rules in
  DESIGN.md: `placeFrom` falls back to the Garden, and portals they don't know
  are ignored.

### PR split

1. The Ruins 1-3, their monsters, quests and the Golem King.
2. The Outpost and Daniel Kim's shop: the Lv. 30 gear moves, plus Elixirs.
3. Obsidian and Dragonscale armour and the Lv. 40/50 weapons, with the
   balance table.

## 3. The Mountains 1-3

| | |
|---|---|
| The Mountains 1 | Lv. 35-39, mountain goats and wolves |
| The Mountains 2 | Lv. 39-43, wolves and eagles |
| The Mountains 3 | Lv. 43-47, eagles and yetis; boss: the Great Yeti |
| Entry | The Ruins 3's far portal |
| Name | "The Mountains". Drop "mountains" from The Highlands' Avoid list in `docs/context/world.md` |
| Spoils | 2 coins each |

Monster behaviour:

- **Goats** butt, like the bull's charge.
- **Wolves** come in packs.
- **Eagles** dive.
- **Yetis** are big and slow, with a slam that hits an area.

The Great Yeti drops an Obsidian piece, 1 in 10. Dragonscale comes from Daniel
Kim's shop or rare Lv. 47+ drops.

## Open items, not decided yet

- Second-class skills and class progression past Lv. 30 (Daniel: "skill
  points are coming from a different pr anyway").
- Whether high-level players should take no damage from monsters far below
  them. Today every hit does at least 1, so idle players are slowly worn down
  by Lv. 1 snails.
- On web, holding a skill with one finger while moving the stick with another
  loses the skill release (found while verifying #851; older than that PR).

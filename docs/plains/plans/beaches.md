# Plan: The Beach 1 and 2

## Decided (Daniel, 6 Dec 2026, grill round 2: Q97 to Q106)

These answers settle this plan's open questions; where they differ from "Open questions" below, this section wins. Q106: "just put them as drafts with implementation guide for other agent to use": this stays a plan for another agent to build.

- **Q103, quest coins: yes, +5 a map** past The Forest 3's 40 (no cap at 30).
- **Q104: yes to all of this plan's recommendations**: keep its quest and spoil names; the lobster glides; the third gate at the middle of The Plains 3's bottom edge; older phones on that gate are sent to the Garden.
- **Q98** (monster EXP is fixed per kind, never by the player's level) and **Q97** (the levelling plan, #789): tune this plan's monster EXP against #789 if it has been built by then.

A plan only. Nothing here is built yet. It is written so another agent can build it without asking anything;
where something is still open it is listed under "Open questions" with a recommended answer.

- **Build on top of #787** (The Forest 2 and 3, `feat/plains-forest-2-3`): merge it first or stack on its branch.
  It holds the patterns this copies: maps in `PLAINS`, monsters in `MONSTERS` (with `MoveSpec`, not needed here),
  quests, spoils, the World map's `SPOTS`/`ROADS`/`REGIONS`, art, and the tests in `shared/plainsForest.test.ts`.
  Files and functions are cited as they stand on #787's head (`7a91ab41`).
- **Order** (Q96): after the QoL fixup (`docs/plains/plans/qol-fixup.md`), then the Highlands. Where the QoL fixup
  changes something this plan uses (per-map trees, portals at any level, quest EXP), both cases are written out:
  "with the fixup" and "without it".
- One PR (round 11's PR 3): rules, room, Convex and app together. Branch `feat/plains-beaches` from `origin/main`.

## 1. Decisions

From round 11 (6 Dec 2026). Daniel's brief: "beach branches off plains 3 and there are 2 beaches, just lv 13-14 and
lvl 15-16 and there are crabs, pigs, pigs with ribbons, and lobsters. … implement these by pr (beaches would be 1
pr) … make it feel more like the levelling system of maplestory, every level is harder and longer than previous but
not by a crazy amount."

- **Q80, map levels:** ✅ … The Beach 1 is 13-14 and The Beach 2 15-16, reached from The Plains 3. …
- **Q81, the pace:** ✅ Daniel's answer: +6% a level. … From Lv. 10 each level takes about 6% longer than the one
  before …
- **Q82, which monsters where:** ✅ Two kinds a map, the harder one two levels above the easier, both inside the
  map's range: … The Beach 1, crab 13 and pig 14; The Beach 2, ribboned pig 15 and lobster 16. … (In the Beaches the
  two are one level apart, as the ranges are two levels wide.)
- **Q83, special moves:** ✅ Daniel's answer: a few special moves, and all four offered: the bull, the hawk, the
  monkey, the snake. Everything else walks at you with its own gait. (So beach monsters have **no** special move;
  each has its own gait.)
- **Taken without asking** (round 11, said in DESIGN.md): ids `beach1`, `beach2` ("The Beach 1" is a field map,
  separate from the old Garden-side Beach older apps still reach); The Plains 3 gets a third portal for The Beach 1;
  every new map gets a first quest, a follow-up and a signpost as the others did, and each monster a 2-coin spoil; art
  is Garden classic through agy; schema changes are additive only.
- **The PR split:** … (3) the two Beaches; (4) The Highlands …
- **From round 12 (6 Dec 2026)**, if the QoL fixup has landed: Q89 (portals at any level; the World map teleport
  keeps the lock), Q90 (fields painted without anything that looks solid), Q91 (edge tree sprites, the middle clear),
  Q92 (quest EXP formula). See `qol-fixup.md` section 1 for the words.

## 2. Names, ids and the old Beach

- Map ids `beach1`, `beach2`; titles "The Beach 1", "The Beach 2"; the World map region "The Beach".
- The old Garden-side place `beach` ("The Beach", `PLACES`, `PORTALS.beach`, `OLD_WAYS` garden → beach,
  `placeScenes.buildBeach`) stays exactly as it is: older apps still walk there from the Garden. Never reuse its id,
  never add a pad between it and the new maps, and don't put it on the World map. `placeName("beach1")` is "Beach 1",
  so lists that show place names stay distinct.
- Spoils, quests and monster ids below avoid the word "beach" so nothing collides with the old place.

## 3. What to add, file by file

### 3.1 `shared/plains.ts`

- `PLAINS_MAPS`: append `"beach1", "beach2"` (after `forest3`; order is the World map's and the tests').
- `MonsterKind`: add `"crab" | "pig" | "ribboned-pig" | "lobster"`. `SpoilId`: add `"crab-claw" | "truffle" |
  "pink-ribbon" | "lobster-tail"`.
- `Gait`: add `"scuttle" | "trot" | "wiggle"` (3.3).
- `MONSTERS` (stats from section 5's model):

| Kind | name / plural | Level | HP | Touch | EXP | Wander / chase (x `WALK_SPEED`) | Gait | Spoil, chance |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `crab` | Crab / crabs | 13 | 280 | 35-40 | 25 | 0.40 / 0.62 | scuttle | `crab-claw` 2% |
| `pig` | Pig / pigs | 14 | 320 | 37-43 | 29 | 0.42 / 0.66 | trot | `truffle` 2.5% |
| `ribboned-pig` | Ribboned pig / ribboned pigs | 15 | 345 | 39-44 | 31 | 0.42 / 0.66 | wiggle | `pink-ribbon` 2.5% |
| `lobster` | Lobster / lobsters | 16 | 385 | 40-46 | 35 | 0.32 / 0.50 | glide | `lobster-tail` 2.5% |

  (Compare #787: horned mushroom 12: 250 / 33-38 / 23; blue slime 14: 310 / 37-43 / 28; monkey 16: 350 / 40-46 /
  34.) No `move`, no `keepAway`.
- `SPOILS`: `"crab-claw": { name: "Crab claw", price: 2 }`, `truffle: { name: "Truffle", price: 2 }`,
  `"pink-ribbon": { name: "Pink ribbon", price: 2 }`, `"lobster-tail": { name: "Lobster tail", price: 2 }`.
- New constant beside `NEAR_GATE`/`FAR_GATE` (the QoL fixup reserves the same spot in its tree rule):

  ```ts
  /** A third gate at the bottom edge, for a branch off the main road (the Beach off The Plains 3; the Ruins later). */
  const BRANCH_GATE = { x: 3.0, z: 7.9 };
  ```

  Why there: the two gates are at the bottom-left and top-right corners and the signpost at (-7.6, 5.0). The
  bottom-right corner sits under the attack button and skill rings on screen, and the top edge is the tree row; the
  bottom edge's middle is clear on screen (between the joystick and the attack button) and on the field: 13.6 from
  `NEAR_GATE`, 17.4 from `FAR_GATE`, 11.0 from the signpost, 12.6 from the start. Its arrival spot (1.7 toward the
  middle) is (2.40, 6.31). The plains3 art has a painted stump near (0.2, 7.7); the QoL repaint removes it, and
  without the fixup it's only paint.
- `PLAINS.plains3.portals`: append `{ to: "beach1", ...BRANCH_GATE, title: "The Beach 1" }`.
- New maps (same shape as `forest2`):

  ```ts
  beach1: {
    title: "The Beach 1",
    recommended: [13, 14],
    monsters: ["crab", "crab", "pig"],
    start: { x: -9.4, z: 6.4 },
    portals: [
      { to: "plains3", ...NEAR_GATE, title: "The Plains 3" },
      { to: "beach2", ...FAR_GATE, title: "The Beach 2" },
    ],
    signpost: { ...SIGNPOST_SPOT, quests: "beach1" },
    maxKillsPerMinute: 20,
    gearDrop: null,
    // with the QoL fixup: trees: <palm edge row, 3.4>
  },
  beach2: { title: "The Beach 2", recommended: [15, 16], monsters: ["ribboned-pig", "ribboned-pig", "lobster"],
    start: …, portals: [{ to: "beach1", ...NEAR_GATE, title: "The Beach 1" }], signpost: { …, quests: "beach2" },
    maxKillsPerMinute: 20, gearDrop: null },
  ```

  The Beach 1's way back to The Plains 3 is its near gate, so you arrive in The Plains 3 beside the branch gate
  (`arrivalSpot(plains3, "beach1")`) and in The Beach 1 beside its near gate.
- `QUESTS` (three a signpost, the Forest 2/3 shape: 10 + 5, 20 + 10, 32 + 16; coins rise by 5 a step and a map, the
  Beach 1 matching the Forest 2 and the Beach 2 the Forest 3):

| id | title | map | goal | coins | after |
| --- | --- | --- | --- | --- | --- |
| `pinch-and-oink` | Pinch and oink | beach1 | crab 10, pig 5 | 25 | |
| `snip-snap` | Snip snap | beach1 | crab 20, pig 10 | 30 | `pinch-and-oink` |
| `hog-wash` | Hog wash | beach1 | crab 32, pig 16 | 35 | `snip-snap` |
| `pretty-in-pink` | Pretty in pink | beach2 | ribboned-pig 10, lobster 5 | 30 | |
| `lobster-pot` | Lobster pot | beach2 | ribboned-pig 20, lobster 10 | 35 | `pretty-in-pink` |
| `shore-thing` | Shore thing | beach2 | ribboned-pig 32, lobster 16 | 40 | `lobster-pot` |

- Quest EXP, from `questExp` as it is when you build:
  - **with the QoL fixup** (middle level, share, x1.2 steps): The Beach 1 (middle 13): 1,346 / 1,616 / 1,939; The
    Beach 2 (middle 15): 1,564 / 1,877 / 2,252;
  - **without it** (10/20/30% of the bar at the lowest level): The Beach 1: 299 / 598 / 898; The Beach 2: 375 / 751
    / 1,126.
- Level checks: `levelToEnter("beach1")` = 13, so **without the fixup** the Plains 3 branch portal doesn't count down
  for anyone under 13 (Plains 3 is a 6-9 map, so most players there will see "Reach Lv. 13 to go through"), and
  Convex refuses the trip; **with the fixup** anyone walks through (with the red "Your level is too low for this area"
  under 13) and only the World map teleport needs Lv. 13.
- Trees (**with the fixup only**): palms, generated by the fixup's rule and script (appendix of `qol-fixup.md`) with
  seeds 31 (beach1) and 32 (beach2), step 2.6, single row, kind `palm`. Check none stands within 2.2 of
  `BRANCH_GATE` in plains3 (the rule already keeps it clear).

### 3.2 Convex caps and the room

Nothing new: `acceptClaim` reads `mapMonsterKinds(map)` and `maxExpPerKill(map)` (35 here) from `PLAINS` and
`MONSTERS`; `parseRoomPath` accepts `/rooms/beach1/<n>` once `isPlainsMap` does; the room reads `PLAINS[map]`.
`plains-server` needs no change. Schema: none (map ids are strings; `killsBy`, `quests`, `spoils` are records).

### 3.3 Gaits (`shared/plains.ts` and `PlainsView.tsx`)

- **Crab, scuttle**: moves in bursts, 0.6 of each 700 ms (`SCUTTLE_MS = 700`, `SCUTTLE_ON = 0.6`): `gaitPace` returns
  `1 / SCUTTLE_ON` in the burst and 0 between (like `hop`, so it covers the same ground on average). It is drawn
  **facing the camera whatever its heading** (no left/right flip), so every move reads as sideways, and rocks ±4°
  in each burst. No lift.
- **Pig, trot**: steady pace (`gaitPace` 1), a quick small bounce: `gaitLift` = `|sin(π · phase(TROT_MS = 380))|`,
  drawn at the small `0.16 k` scale bounce/glide gaits use.
- **Ribboned pig, wiggle**: the trot, plus a side-to-side rotation of ±7° on a 300 ms period while moving.
- **Lobster, glide**: as the snails (`glide`), slow and heavy; its claws are in the art. (Taken without asking; open
  question 3.)
- Room: `gaitPace` already scales chase and wander (`moveMonster`); scuttle needs nothing else. Phone: `MonsterArt`
  gains a `wobble` (degrees) and a `faceCamera` flag; `MonsterView` computes them from `MONSTERS[kind].gait` and the
  shown clock (`stepped(shownAt, ART_STEP_MS)`, as `gaitLift` is), only while `monster.moving`.

### 3.4 The World (`shared/world.ts`)

- `PLACES`: append `"beach1", "beach2"`. `PLACE_TITLES`: "The Beach 1", "The Beach 2".
- Every `Record<Place, …>` gets the two keys: in `shared/world.ts` `WATER`, `PLACE_OBSTACLES`, `SEATS`, `STANDS`
  (all `[]`); in the app `Overlays.tsx` `PLACE_ICONS` ("🦀" for both), `placeScenes.ts` `BUILDERS` (`buildGarden`, as
  the other field maps), `WorldScreen.tsx` `PLACE_MARKS` ("map"), and `WorldMapCard`'s `SPOTS` (3.5). TypeScript lists
  any you miss.
- `PORTALS` (World pads; for field maps they only decide `canTravel` and World-coordinate arrival):
  - `plains3`: add `{ to: "beach1", x: 3.2, z: 3 }` (on the right side, like the Chapel's Campfire pad; 2.25+ from
    the other pads).
  - `beach1: [{ to: "plains3", x: 0, z: 7 }, { to: "beach2", x: 0, z: -10 }]`, `beach2: [{ to: "beach1", x: 0, z: 7 }]`.
- `OLD_APPS_SEE`: add `beach1: "garden", beach2: "garden"` (or, with the fixup, add them to `FIELD_PLACES`, which
  `OLD_APPS_SEE` is built from). An older app whose player is in a beach map sees the Garden (`useWorld.ts`
  `placeFrom`), never opens its room, and so never meets crabs; no `KNOWN_SINCE` capability is needed (the Forest 2
  and 3 did the same).

### 3.5 The World map (`src/world/plains/WorldMapCard.tsx`)

The board gets a third row for branches, below the main road. To keep the card on a landscape phone (375 pt tall),
the main road's rows move up and the board grows from 208 to 278:

- `HEIGHT = 278`. Main road rows y 70 → **62** and 158 → **140** (every existing spot keeps its x). Branch row y
  **228**. Check: a spot's title and level end 48 below its y (140 + 48 = 188) and "You are here" starts 40 above it
  (228 − 40 = 188): they meet, no overlap; the top row's tag (62 − 40 = 22) clears the region names (8 to 20).
- `SPOTS`: `beach1: { x: 252, y: 228 }` (straight below The Plains 3), `beach2: { x: 362, y: 228 }`.
- `ROADS`: add `["plains3", "beach1"]`, `["beach1", "beach2"]`. The vertical road passes between The Plains 2's and
  The Forest 1's labels (182 and 322, 70 either side).
- `REGIONS` get an optional box: `{ title, from, to, top?: number, ground }`. Today's two stay full height
  (`top` undefined). Add `{ title: "The Beach", from: 200, to: 420, top: 196, ground: "beach" }`, drawn after the
  others (on top), its name at `top + 8`. The ground view uses `top` instead of 0.
- Palette (`src/world/palette.ts`, `plains`): `beachGround: "#F3E3B5"`, `beachSpot: "#E8C77A"`; the dot style picks
  `beachSpot` for ids starting with "beach" (`inBeach`, like `inForest`).
- Move `SPOTS`, `ROADS`, `REGIONS`, `HEIGHT`, `WIDTH` into a pure `src/world/plains/worldMapLayout.ts` so a test can
  check them (below). `WorldMapCard` imports them.
- If the card is taller than the window, the board scrolls vertically too: add `mapWindowHeight(screenHeight,
  boardHeight)` to `hudLayout.ts` (like `mapWindowWidth`: `min(boardHeight, screenHeight − 2 * (CARD_PADDING +
  SCREEN_MARGIN) − 60)`), wrap the horizontal `ScrollView` in a vertical one of that height (`nestedScrollEnabled`),
  and open on your spot's row as it already opens on its column.

### 3.6 Field art and monster art (agy)

Garden classic (flat shapes, dark teal outlines, the Garden's palette), via `~/agent-ops/agy-do.sh run "…"
--timeout 1800`, one picture a call (AGENT-RULES 14). Save to `docs/plains/art/`, check each yourself, copy to
`assets/images/plains/`, add to `plainsArt.ts` (`MONSTER_ART`, `SPOIL_ART`, `FIELD_ART`).

- Monsters, 256x256 transparent PNG, a 3/4 front view like `horned-mushroom.png`, each with a defeated pose
  (`-dying.png`, lying flat or flipped, eyes as X's like the others):
  - `crab.png`: a round orange-red crab facing the camera, two raised claws, eye stalks; `MONSTER_ART` width 1.0.
  - `pig.png`: a chubby pink pig, side-ish view, curly tail; width 1.1.
  - `ribboned-pig.png`: the same pig with a big pink bow on its head and a ribbon on its tail; width 1.12.
  - `lobster.png`: a dark red lobster, big claws forward, long feelers; width 1.2.
- Spoils, 160x139 transparent PNG like `banana.png`: `crab-claw.png`, `truffle.png` (a dark knobbly truffle),
  `pink-ribbon.png`, `lobster-tail.png`.
- Fields, 1376x768 JPG, the same composition as the others (sky band at the top, about 95 px; the field below;
  a path from the bottom-left to the top-right where the gates are) and **nothing that looks solid** (Q90's rule,
  whether or not the fixup has landed): no palms, rocks, driftwood logs, huts, boats or fences on the sand; the sea
  only as a strip in the far distance above the horizon line. Keep flat things small (about 30 px at most): shells,
  small starfish, pebbles, dune grass tufts, footprints, wet-sand patches.
  - `field-beach-1.jpg`: warm pale sand in soft bands, a darker damp-sand path, blue sea and sky in the top band.
  - `field-beach-2.jpg`: pinker coral sand, small tide-pool puddles (flat, as the Forest 2's), a sunset-tinted sky.
- If agy can't make an image (exit 2/3/4, or no file), use a recolour of the nearest existing picture as a stand-in
  (the Plains 2 field desaturated to sand; the stump or slime recoloured) and list it under "Art stand-ins" in
  DESIGN.md, as #787 did.

## 4. Older apps and rollout

- Older apps never reach the beach maps: they don't know the ids, see the Garden there (`placeFrom` and
  `OLD_APPS_SEE`), and their World map has no Beach. A player who walked into a Beach on a new phone and opens an old
  app sees the Garden; leaving from there goes where the Garden goes.
- An older phone in The Plains 3 doesn't draw the new branch portal (its `PLAINS` has two portals), and its prediction
  doesn't know it, but the room does: standing on that spot counts down (with the fixup) and the room sends `portal`
  to "beach1", which the old phone hands to `onPortal(to)` → `through` → `isPlainsMap("beach1")` is false on the old
  phone, so it **leaves to the Garden** instead. Acceptable (it's an invisible spot for them); note it in DESIGN.md.
  If Daniel wants it tighter, the room can skip `portal` events whose `to` the phone doesn't know (open question 4).
- Schema: none. No new Convex function.

## 5. The pace model (monster stats)

#787's model (DESIGN.md "The Forest 2 and 3 as built"): a classed player's basic attacks, damage per swing =
`(weapon average + level − 1) × dealtMultiplier(level, monster level)` with the Lv. 10 class weapon (24-30) to Lv. 19
and the Lv. 20 one (30-37) from Lv. 20, 1 s a swing, 3 s walking a kill, two easier monsters to one harder; minutes
for a level = `expToNext(L) / (EXP a minute)`. Target: 20 × 1.06^(L − 10) minutes. #787's forests run 0.91 to 0.95
of the target. The Beaches, tuned to the same band:

| Map | Level | Bar | Kills a minute | EXP a kill | Minutes | Target | Ratio |
| --- | --- | --- | --- | --- | --- | --- | --- |
| The Beach 1 | 13 | 2,992 | 5.14 | 26.3 | 22.1 | 23.8 | 0.93 |
| The Beach 1 | 14 | 3,352 | 5.81 | 26.3 | 21.9 | 25.2 | 0.87 |
| The Beach 2 | 15 | 3,754 | 4.74 | 32.3 | 24.5 | 26.8 | 0.92 |
| The Beach 2 | 16 | 4,204 | 4.86 | 32.3 | 26.7 | 28.4 | 0.94 |

Against the Forest at the same levels (the same model): Forest 2 at 13: 21.6, at 14: 23.4; Forest 3 at 15: 25.5, at
16: 26.0. The Beach is a side road at the same pace, a touch quicker at Lv. 14 (Lv. 14 hits both of the Beach 1's
monsters at full damage). Coins: about 5 kills a minute x 2-2.5% x 2 coins ≈ 12 to 15 coins an hour, as the other
maps aim for about 10.

The script (`node pace.mjs`) to rerun after any change:

```js
const weapon = (L) => (L >= 30 ? [38, 46] : L >= 20 ? [30, 37] : [24, 30]);
const bar = (L) => (L < 10 ? Math.round(80 * 1.44 ** (L - 1)) : Math.round(2130 * 1.12 ** (L - 10)));
const MON = { crab: [13, 280, 25], pig: [14, 320, 29], "ribboned-pig": [15, 345, 31], lobster: [16, 385, 35] };
const MAPS = { beach1: [13, 14, ["crab", "crab", "pig"]], beach2: [15, 16, ["ribboned-pig", "ribboned-pig", "lobster"]] };
for (const [map, [lo, hi, mix]] of Object.entries(MAPS)) for (let L = lo; L <= hi; L++) {
  let sec = 0, xp = 0;
  for (const k of mix) { const [ml, hp, e] = MON[k]; const [a, b] = weapon(L); const d = ((a + b) / 2 + L - 1) * Math.max(0.2, 1 - 0.1 * Math.max(0, ml - L)); sec += Math.ceil(hp / d) + 3; xp += e; }
  console.log(map, L, (bar(L) / ((xp / 3) * 60 / (sec / 3))).toFixed(1), "min, target", (20 * 1.06 ** (L - 10)).toFixed(1));
}
```

## 6. Tests

New `shared/plainsBeach.test.ts` (copy `plainsForest.test.ts`'s helpers `monster`, `fieldWith`, `ofKind`):

- The Plains 3 has three portals `["plains2", "forest1", "beach1"]`; the beach maps' portals are `["plains3",
  "beach2"]` and `["beach1"]`; `recommended` `[13, 14]` and `[15, 16]`; `recommendedLabel` "Lv. 13-14", "Lv. 15-16".
- The branch gate is at least 4 from the other gates, at least 3 from the signpost and the start, inside
  `MAP_BOUNDS`; `portalAt("plains3", BRANCH_GATE)?.to === "beach1"`; `arrivalSpot("plains3", "beach1")` is 1 to 2.5
  from the branch gate and not on any portal.
- Monster levels, HP, touch and EXP rise along crab → pig → ribboned pig → lobster, and each beach monster sits
  between the forest monsters a level either side (horned mushroom 12 < crab 13 < blue slime 14 …, by HP).
- Monsters spawn in their maps only (`new Set(PLAINS.beach1.monsters)`), two easy to one hard.
- Gaits: over one period, the average of `gaitPace("crab", id, t)` is 1 (to 0.01); trot and wiggle lift stay in
  [0, 1]; a scuttling crab advanced for 7 s covers about what a glide at the same speed would (±15%).
- Three quests on each beach signpost, two kinds each, each after the one before, coins and counts rising
  (`questsOn`, `questBefore`, `questTargets`), and `questGoal("pinch-and-oink")` reads "Beat 10 crabs and 5 pigs in
  The Beach 1".
- Spoils: the four are `isSpoilId`, price 2, and `acceptClaim("beach1", …)` keeps crab and pig kills and drops a
  lobster kill (`mapMonsterKinds`).
- `parseRoomPath("/rooms/beach2/3")` is `{ map: "beach2", copy: 3 }`.

Update:

- `shared/plains.test.ts` "it is reached from The Plains 3's far portal …": `PLAINS.plains3.portals` now has three.
  "every signpost offers three quests …" covers the new maps automatically. "the portal shows the map's recommended
  levels": add the beaches.
- `shared/world.test.ts`: the `canTravel` table's `fromGarden` list gains beach1 and beach2 (or reads
  `FIELD_PLACES`); add `canTravel("plains3", "beach1")`, `("beach1", "plains3")`, `("beach1", "beach2")` true,
  `("plains2", "beach1")` and `("garden", "beach1")` false; "you arrive on the pad that leads back": `pairs` 22 → 26;
  "every pad is somewhere you can stand …" covers the new pads.
- `convex/world.test.ts` `api.world.places` expectation: add `beach1: 0, beach2: 0`.
- `convex/plains.test.ts`: walk plains3 → beach1 at Lv. 13 (and, without the fixup, refused at 12 with "Reach Lv.
  13 to go to The Beach 1."); claim `pinch-and-oink` pays 25 coins and `questExp("pinch-and-oink")`.
- `src/world/plains/worldMapLayout.test.ts` (new): no two spots' boxes overlap (a spot's box: x ± 40, y − 40 to y +
  48), every road joins two spots, every spot sits inside the board and inside its region (by x, and by `top` for
  boxed regions), `WIDTH` is the last full-height region's `to`.
- With the fixup: the per-map tree test covers beach1 and beach2 (edge band, clear of gates, start, signpost).

## 7. Verify and hand test

- `node scripts/verify.mjs --dry-run`; the web half on CI; the iOS checks it lists, through the verify lock.
- Web check (extend `plains-teleport.web.mjs` if the fixup added it, else add `plains-beach.web.mjs`): seed a Lv. 15
  person (add one to `scripts/lib/sweepSeedData.mjs` next to `CLASSED`), open the World map, see "The Beach" region
  with both spots, teleport to The Beach 2 (`world-map-spot-beach2`, `teleport-yes`, `plains-me` attached), and
  screenshot the map scrolled to the branch.
- Hand test (the lessons' setup: `plains-server` under `wrangler dev`, a private local Convex, web driven with keys):
  walk from The Plains 3's branch gate into The Beach 1 and back (you come out beside the branch gate); watch each
  monster's gait for 10 s (crab sideways bursts, pig trot, ribboned pig wiggle, lobster glide); fight each at its
  level and time a few kills against the model's kills a minute; take and claim a quest on each signpost; the World
  map on a 667x375 landscape window and a 932x430 one (nothing cut off, the board scrolls if it must).
- Before/after screenshots (The Plains 3 with its new gate, both beaches, the World map) for the PR body and the
  Netlify explainer.

## 8. Docs when built

- `docs/plains/DESIGN.md`: "The Beach 1 and 2 as built (round 11's PR 3)", in #787's as-built shape: maps and the
  branch gate, the monster table (level, HP, touch, EXP, gait, spoil), gaits, quests, the World map's branch row and
  region box, art (and stand-ins), old apps, the hand test, schema: none.
- `docs/context/world.md` ("The Plains"): add **The Beach**: a side road off The Plains 3, for levels 13 to 16: The
  Beach 1 (Lv. 13-14, crabs that scuttle sideways and trotting pigs) and The Beach 2 (Lv. 15-16, pigs with ribbons
  and lobsters); not the Garden-side Beach older apps reach. Add **Branch gate**: a third portal at a map's bottom
  edge leading off the main road.
- `changelog.d/feat-plains-beaches.md` (### Added).

## 9. Open questions

1. **Names** (taken by this plan): quests Pinch and oink, Snip snap, Hog wash, Pretty in pink, Lobster pot, Shore
   thing; spoils Crab claw, Truffle, Pink ribbon, Lobster tail. *Recommended: keep them*; rename freely, they're data.
2. **Quest coins above 30.** On 5 Dec Daniel set the Forest 1's quests to 20/25/30 "so no quest pays more than 30",
   but #787 pays 25-35 and 30-40 for the Forest 2 and 3. *Recommended: follow #787* (25-35, 30-40 here) unless Daniel
   says the 30 cap still stands, in which case cap every new quest at 30.
3. **The lobster's gait.** *Recommended: glide* (slow and heavy, its claws do the talking); the alternative is the
   crab's scuttle facing forward.
4. **Older phones on the branch gate** walk to the Garden instead of the Beach (4). *Recommended: accept it* (the
   gate is invisible to them and they update within days); otherwise drop `portal` events to maps the phone's version
   doesn't know in `filterStateFor` and don't count down for them.
5. **Branch gate spot.** *Recommended: the bottom edge's middle (3.0, 7.9)*, clear of the HUD on screen; the
   alternative is the top-left corner (-10.6, -8.0), under the minimap.

# Plan: the QoL fixup (teleport anywhere, portals at any level, cleaner fields, more quest EXP)

## Decided (Daniel, 6 Dec 2026, grill round 2: Q97 to Q106)

These answers settle this plan's open questions; where they differ from "Open questions" below, this section wins. Q106: "just put them as drafts with implementation guide for other agent to use": this stays a plan for another agent to build.

- **Q101: yes to all of this plan's recommendations**: teleport works from anywhere in the World (Café, Chapel, home too); the forests keep only a faded treeline above the horizon; edge trees are image sprites; no tree dots on the minimap; the phone rejoins its map after any refused trip (portal or teleport).
- **Q97/Q98** (the levelling plan, #789) may change the EXP bar below Lv. 10; quest EXP follows whatever expToNext is when this is built.

A plan only. Nothing here is built yet. It is written so another agent can build it without asking anything;
where something is still open it is listed under "Open questions" with a recommended answer.

- **Build on top of #787** (The Forest 2 and 3, `feat/plains-forest-2-3`): merge it first or stack on its branch.
  Every file and function cited below is as it stands on #787's head (`7a91ab41`), not on main.
- **Order** (Daniel, Q96): this PR comes after #787 and before the Beaches and the Highlands, which both read the
  rules it sets (per-map trees, the field-art rule, the quest EXP formula).
- One PR: app, room and Convex together (AGENT-RULES 1). Branch `feat/plains-qol-fixup` from `origin/main` once #787
  has merged.

## 1. Decisions (round 12, 6 Dec 2026)

Daniel's brief (6 Dec 2026): "you should be able to teleport even if you don't have a portal leading to it, so you
can tp from plains 1 to plains 3. you can go through the portal for forest 1 even if you are lower than the lv
requirement (9), you just can't tp on the map. the map itself has trees you can walk over and fences you can walk
over, since trees are assets, remove the trees in the background. make quests give more exp than it currently does,
by 20% but also make it give about around a half or more of your level when you're lv 1-10, for lv 11-20, make it
about a third, and 21-30 it should be about a quarter of the exp bar of the average lvl of the player of that area."

Grilled the same day; Daniel answered yes to every recommendation. Copied as decided:

- **Q88, teleport anywhere:** ✅ The World map takes you from any field map or the Garden to any field map at or under
  your level, neighbour or not. The 6-second "you're being attacked" block stays. (Until now Convex's `canTravel`
  refused a jump between maps that aren't neighbours after the room had already said yes and closed, which left the
  phone in the old map with no room.)
- **Q89, portals don't check level:** ✅ Walking through a portal works at any level (a Lv. 5 player can walk into The
  Forest 1). Only the World map teleport keeps the "Reach Lv. N" lock. Standing on a portal to a map above your level
  shows the old red warning, "Your level is too low for this area", and still takes you.
- **Q90, the fields' art:** ✅ All six fields are repainted without anything that looks solid but isn't: trees,
  fences, logs, hay bales, big rocks, the Plains 2 pond, the Forest 3 palms. The flat ground stays (grass bands, the
  sandy path, flowers, ferns, small mushrooms, puddles).
- **Q91, edges:** ✅ Each map gets a row of real tree sprites (trunks you can't walk through) along its top and side
  edges; denser in the forests, palm-style in The Forest 3. The open middle stays clear for fighting. (Until now the
  same seven trees stood in every map.)
- **Q92, quest EXP:** ✅ Each quest pays a share of the EXP bar at the map's middle level (the lower whole level of the
  midpoint of its recommended range): a half for maps whose middle level is up to Lv. 10, easing smoothly to a quarter
  at Lv. 25 and beyond (about a third around Lv. 20), so no map pays less than the one before. A follow-up pays 20%
  more than the first quest, the third 20% more again. Roughly 7 times today's quest EXP.
- **Glossary** (docs/context/world.md): **Portal**: a gate at a map's edge to its neighbour; you walk onto it and
  stand for a moment; any level. **Teleport**: the World map's jump to any map at or under your level, from anywhere
  in the fields or the Garden. Avoid using "travel" for either in player-facing text.

Earlier decisions this plan relies on: Q73 (5 Dec, the level lock this plan narrows to teleports), the 4 Dec
`TELEPORT_CALM_MS` rule ("can't click on a place to tp to if you have been attacked recently"), and the 4 Dec trees
(`TREES`, "make them an actual thing that you have to go around and collision").

## 2. What the code does today (on #787)

### Trips between maps

- **The room's teleport** (`shared/plainsRoom.ts`, `PlainsRoom.message`, branch `message.t === "teleport"`): ok when
  `to` is `"garden"` or any `isPlainsMap(to)`, not the current map, not `tooLowFor(fighter.level, to)` and
  `mayTeleport(fighter, field.now)` (6 s calm). It replies `{ t: "teleport", to, ok, why?: "level" }`, then saves and
  closes the socket with "left" (it replays a `leave`). Any plains map is fine here, neighbour or not.
- **Convex `world.travel`** (`convex/world.ts`, `export const travel`): first `canTravel(from, to, homeExit)`
  (`shared/world.ts`): a pad in `PORTALS[from]` leading to `to`, the Garden or home from anywhere, the old Garden-side
  Beach, or what the Garden allows when an older app sees a field map as the Garden (`OLD_APPS_SEE`). The Garden's
  only pad into the fields is `plains1`, and each field map's pads are its two neighbours, so a jump to a map that
  isn't a neighbour throws "There's no way to The Plains 3 from here." Then, for `isPlainsMap(to)`,
  `tooLowFor(settledProgress(profile).level, to)` throws `tooLowNotice(to)` ("Reach Lv. 9 to go to The Forest 1.").
- **The phone's teleport from a map** (`src/world/plains/PlainsView.tsx`, `PlainsField`, the `teleport: Teleport`
  object): `game.teleport(to)` (`src/world/plains/usePlainsRoom.ts`, `teleport`) sends `{ t: "teleport" }`, waits for
  the yes and the close, then calls `onTravel(to, stayed)` → `WorldScreen.tsx` `go(to, undefined, undefined, false,
  failed)` → `useWorld.ts` `travel(to, { invite, door })` → `api.world.travel`. When Convex refuses, `stayed()` only
  clears `leavingRef`; the socket is already closed and `usePlainsRoom`'s `lost()` returned early because
  `leaving.current` was set (`if (done) return;`), so nothing reconnects: **the phone is stranded in the old map with
  no room.** The same happens to a portal walk whose `travel` fails (rate limit `turnedAway`, a level refusal).
- **The Garden's World map** (`WorldScreen.tsx`, `<WorldMapCard ... teleport={{ level, attacked: () => false, go:
  async (to) => (to === world.place ? "failed" : (go(to), "ok")) }} />`) calls `world.travel` directly, so from the
  Garden only The Plains 1 works; Plains 2 and later fail with "There's no way to …".
- **The World map** (`src/world/plains/WorldMapCard.tsx`): `locked(id)` = `tooLowFor(teleport.level, id)` draws a
  lock and the level in red, and `pick` shows `tooLowNotice` instead of asking. It is opened from the World menu
  (`world-menu-world-map`, in every World place) and from a map's minimap.

### Level checks (Q73, 5 Dec)

- `levelToEnter(map)` = `PLAINS[map].recommended[0]`; `tooLowFor(level, to)`; `tooLowNotice(to)` (all
  `shared/plains.ts`).
- Enforced in: `standOnPortal` (`shared/plains.ts`: returns before counting down when `tooLowFor`), the room
  teleport (above), Convex `world.travel` (above).
- Shown in: `PlainsView.tsx` `TooLow` ("Reach Lv. N to go through", testID `plains-too-low`, rendered when
  `onPortal && tooLowFor(view.me.level, onPortal.to)`), and `WorldMapCard` (lock + red level, testID
  `world-map-locked-<id>`).

### Trees and bounds

- `TREES` (`shared/plains.ts`): seven fixed spots (`north-west`, `north`, `east`, `middle`, `south-east`, `west`,
  `south`) used in **every** map. `TREE_TRUNK` 0.45. `outOfTrees` pushes a point out of any trunk; `inBounds(at)` =
  `outOfTrees(inMap(at))`, `inMap` clamps to `MAP_BOUNDS` (`x ±11.4`, `z -9.2..9.3`).
- `inBounds` takes no map. It is called by `arrivalSpot`, `pushEnd`, `spawnSpot`, `moveToward`, `slideStep`,
  `walkStep`, `moveFighter`, `startMove`, the wander in `moveMonster` (all `shared/plains.ts`), and on the phone by
  `predict.ts` (`moveOwn`: `walkStep`, `slideStep`, `moveToward`, `inBounds`), `smooth.ts` (`slideStep`) and
  `usePlainsRoom.ts` (`pushEnd`, three places).
- Drawn by `PlainsView.tsx` `Scene`: `TREES.map((tree) => inView(cam, tree, TREE_REACH, TREE_TALL) ? <Tree ... /> :
  null)`. `src/world/plains/Tree.tsx` draws a round tree with Views (trunk + four canopy balls), fades it near you
  (`treeFade`, to 35%).
- The painted fields (`assets/images/plains/field-*.jpg`, 1376x768, mapped onto `MAP_ART` `x -12..12`, `z -12..9.6`
  by `FieldArt`; also the minimap) are full of trees, fences, logs, hay bales, rocks, a pond and palms that have no
  collision. Scale: about 57 px a unit across and 36 px a unit down the picture.

### Quest EXP

- `questExp(id)` = `round(expToNext(PLAINS[map].recommended[0]) * questShare(id))` with `FIRST_QUEST_SHARE` 0.1,
  `FOLLOW_UP_SHARE` 0.2, `THIRD_SHARE` 0.3 (`shared/plains.ts`). Paid by Convex `plains.claimQuestFor`
  (`convex/plains.ts`, `const expGained = questExp(quest)`), shown by `QuestCard.tsx`.
- `classQuestExp()` = `round(expToNext(10) / 2)` = 1,065 (unchanged by this plan).

## 3. Design

### 3.1 Teleport vs walk in Convex

`api.world.travel` gains an optional `teleport: v.optional(v.boolean())` arg. A trip is a **teleport** when the phone
says so, or when it can only be one: a trip between the Garden or a field map and a field map (or the Garden) that no
pad joins.

New in `shared/world.ts` (next to `canTravel`):

```ts
/** The fields' maps, as places. OLD_APPS_SEE is built from it. */
export const FIELD_PLACES = ["plains1", "plains2", "plains3", "forest1", "forest2", "forest3"] as const satisfies readonly Place[];
const isField = (place: Place) => (FIELD_PLACES as readonly Place[]).includes(place);
/** The World map's teleport (Daniel, 6 Dec, Q88): to the Garden or any field map, from anywhere in the World. */
export const canTeleport = (from: Place, to: Place) => from !== to && (to === WORLD_PLACE || isField(to));
```

(`shared/world.ts` can't import `isPlainsMap` from `shared/plains.ts`, which imports `WALK_SPEED` from it; keep the
list here. A test pins `FIELD_PLACES` to `PLAINS_MAPS`.) "From anywhere" is open question 1; if Daniel says Garden
and fields only, add `&& (from === WORLD_PLACE || isField(from))`.

In `convex/world.ts` `travel`, replace the `canTravel` throw and the level block:

```ts
const walk = canTravel(from, to, homeExit);
// A teleport is asked for, or is the only way there (an older app's World map sends no flag).
const teleport = args.teleport === true || (!walk && canTeleport(from, to));
if (teleport ? !canTeleport(from, to) : !walk) throw new ConvexError(`There's no way to ${PLACE_TITLES[to]} from here.`);
...
// Only a teleport checks your level (Q89): a portal takes you anywhere it leads.
if (teleport && isPlainsMap(to)) { ...tooLowFor → throw tooLowNotice(to) }
```

Keep the `from === to` early return where it is (before the level block). Nothing else in `travel` changes:
`arrivalSpot(from, to)` (World coords) falls back to the spawn when no pad leads back, and the room puts a teleported
fighter at the map's `start` (`arrivalSpot(map, from)` in `shared/plains.ts` finds no portal back).

What a cheat could do with this: call `travel({ teleport: false })` to walk into a neighbour above their level (which
Q89 allows anyway), or `travel({ teleport: true })` from inside a map without asking the room, skipping the 6 s calm.
Convex can't see the calm; the room is the gate for honest phones, as it is for portal walks today. Accepted.

### 3.2 Portals at any level (room and phone)

- `standOnPortal` (`shared/plains.ts`): drop the `tooLowFor` condition, so the countdown runs for every portal.
- Room teleport: unchanged (keeps `low` and `why: "level"`).
- `PlainsView.tsx` `TooLow`: always the text "Your level is too low for this area" (drop the `isPlainsMap(portal.to) ?
  "Reach Lv. …"` branch). Keep the testID `plains-too-low`, the position under the portal label and the condition
  `onPortal && tooLowFor(view.me.level, onPortal.to)`. The portal timer (`plains-portal-timer`) now shows under it.
- `WorldMapCard`: unchanged (the lock stays for teleports).
- Update the doc comments on `levelToEnter`/`tooLowFor` ("Convex's travel, the room's portals and teleports all
  refuse it" becomes "the World map's teleport refuses it").

### 3.3 The phone asks for a teleport, and never strands itself

- `useWorld.ts` `travel(to, { invite, door, teleport })`: send `...(teleport ? { teleport: true } : {})`.
- `WorldScreen.tsx` `go`: add a trailing `teleport = false` parameter and pass it into `world.travel`. The Garden's
  `WorldMapCard` `go` becomes `(go(to, undefined, undefined, false, undefined, true), "ok")`.
- `PlainsView.tsx`: `Props.onTravel(to, failed, how?: "portal" | "teleport")`; `teleport.go` calls
  `onTravel(to, stayed, "teleport")`; `through` (portal) passes `"portal"`. `WorldScreen.tsx`'s `onTravel` passes
  `how === "teleport"` into `go`.
- **Rejoin after a refused trip**: `usePlainsRoom` returns `rejoin()`. Inside the connect effect keep
  `connectRef.current = () => { if (socket.current || closed) return; clearTimeout(retry); tries = 0; connect(); }`.
  `PlainsField`'s `stayed` (used as the `failed` callback of both portal and teleport trips) calls it through a ref
  (`stayed` is defined before `game`). The rejoin is an ordinary `hello` (not `back`), so you come out at `from`'s
  portal or the map's start, with the profile the room saved on the way out. Without this, any refused `travel`
  leaves the field frozen with no room.

### 3.4 Per-map edge trees (Q91)

Shape (`shared/plains.ts`):

```ts
export type TreeKind = "round" | "autumn" | "pine" | "palm";
export type FieldTree = Spot & { id: string; kind: TreeKind };
type MapSpec = { ...; trees: readonly FieldTree[] };
export const treesOf = (map: PlainsMap) => PLAINS[map].trees;
```

`TREES` goes. Collision becomes per map, so the map is threaded through every caller of `inBounds`:

- `inBounds(at: Spot, map: PlainsMap)` (required, so the compiler finds every call), `outOfTrees(at, map)`,
  `moveToward(thing, to, distance, map)`, `slideStep(at, push, dt, map)`, `walkStep(at, stick, dt, map, job?)`,
  `pushEnd(at, push, map)`. In the sim, pass `field.map` (`spawnSpot`, `moveFighter`, `slide`, `startMove`,
  `moveMonster`, `arrivalSpot` already has `map`). On the phone: `predict.ts` `Moving` gains `map` (from
  `usePlainsRoom`'s `map` argument at the `moveOwn` call), `smooth.ts`'s caller passes it, and the three `pushEnd`
  calls in `usePlainsRoom.ts` pass `map`.
- Don't use a module-level "current map": a Cloudflare isolate can hold several map rooms at once, so module state
  would be shared between them.
- `inMap` stays map-free (`rainSpot` and Blink use it on purpose: a spot is clamped to the edge, never pushed out of a
  trunk).
- Optional fast path in `outOfTrees`: skip the loop when `-9.3 < x < 9.3 && z > -7.2` (no tree there by the rule
  below). Only add it with a test that the rule holds for every map.

**The rule** every map's list keeps (a test checks it):

1. Every trunk is in the edge band: `z <= -7.2` (top) or `|x| >= 9.6` (sides). Nothing at the bottom edge (the
   camera looks from there; a tree would hide you).
2. Every trunk is at least 2.2 from: both gates (`NEAR_GATE` -10.6, 7.6; `FAR_GATE` 10.6, -8.0), the branch gate spot
   the Beach and the Ruins will use (`BRANCH_GATE` 3.0, 7.9, reserved now so later maps don't move trees), the three
   arrival spots beside them (1.7 toward the middle), the map's `start` (-9.4, 6.4) and the signpost (-7.6, 5.0).
3. Trunks at least 1.5 apart (gaps you can squeeze through; the row isn't a wall).
4. Inside `MAP_BOUNDS`.

Spacing: about 2.8 apart in the Plains, 2.0 in the Forest 1 and 2 (plus a few second-row trees at the top), 2.2 for
The Forest 3's palms. Kinds: Plains 1 and 2 `round`, Plains 3 `autumn` (its art is autumn), Forest 1 and 2 `pine` and
`round` alternating, Forest 3 `palm`.

The lists, generated by the rule above with a seeded jitter so no two maps look the same (ids are
`<map>-<index>`, e.g. `plains1-0`; round to one decimal as written):

- **plains1** (16, round): (-11, -8.9), (-8.2, -9), (-5.2, -8.7), (-2.7, -8.7), (0.1, -8.9), (3.2, -8.9), (5.8,
  -8.9), (-11, -6), (-11.1, -3.1), (11, -3.4), (-11, -0.5), (10.9, -0.6), (-11, 2.6), (11.1, 2.5), (10.8, 5.3),
  (11.1, 7.9)
- **plains2** (16, round): (-11, -8.9), (-8.3, -9), (-5.4, -8.8), (-2.5, -8.7), (0.4, -8.9), (3, -8.6), (5.8, -8.9),
  (-10.9, -6), (-10.7, -3.3), (10.9, -3.4), (-10.9, -0.4), (10.7, -0.3), (-11.1, 2.4), (10.8, 2.6), (11, 5.3), (11,
  7.9)
- **plains3** (16, autumn): (-11, -8.8), (-8, -8.9), (-5.5, -8.9), (-2.3, -8.8), (0.1, -8.9), (3.2, -8.7), (5.8,
  -8.9), (-10.8, -6), (-10.9, -3.1), (10.7, -3.3), (-10.9, -0.6), (11, -0.4), (-10.7, 2.3), (11.1, 2.2), (10.7, 5.2),
  (11, 8)
- **forest1** (26, pine/round alternating from pine): (-11, -8.9), (-9.1, -8.8), (-7, -8.9), (-5, -8.6), (-3.1,
  -8.7), (-1, -9), (0.9, -8.7), (3.3, -8.9), (5.3, -8.7), (7.2, -8.9), (-10.9, -6.7), (-10.9, -4.7), (10.9, -5),
  (-10.8, -2.9), (11, -3), (-11, -1), (10.9, -0.8), (-10.7, 1.3), (11, 1.3), (-11, 3.2), (11, 3.1), (10.9, 5.4),
  (11.1, 7.3), (-2.1, -7.5), (2.1, -7.6), (6.3, -7.5)
- **forest2** (27, pine/round alternating from pine): (-11, -8.9), (-8.7, -8.8), (-7.1, -9), (-4.7, -8.7), (-2.8,
  -8.7), (-0.8, -8.7), (0.9, -8.7), (2.9, -8.7), (4.9, -8.7), (7.3, -8.9), (-11.1, -6.7), (-11.1, -4.8), (10.8, -4.7),
  (-11, -2.8), (10.9, -2.7), (-10.8, -0.6), (10.9, -0.9), (-10.8, 1.3), (10.8, 1.3), (-10.7, 3), (10.8, 3.1), (11.1,
  5.1), (10.7, 7.3), (-7.8, -7.4), (-5.8, -7.5), (4, -7.4), (6.2, -7.7)
- **forest3** (23, palm): (-11, -8.9), (-8.7, -8.8), (-6.4, -8.7), (-4.4, -8.7), (-2.2, -8.6), (0, -8.8), (2.1,
  -8.7), (4.4, -8.9), (6.6, -8.7), (-10.9, -6.6), (-10.8, -4.4), (11, -4.5), (-11.1, -2.3), (11.1, -2.2), (-10.9,
  -0.1), (10.7, 0.1), (-11, 2), (11, 2.4), (-11.1, 4.4), (10.9, 4.4), (10.8, 6.6), (10.9, 9), (3.6, -7.6)

(Generated by the script in the appendix; rerun it if a spot has to move. Check the lists against the art once it's
repainted: move a tree that stands on the mouth of the painted path at an edge.)

**Drawing** (`Tree.tsx`): `Tree` takes `kind`, and draws a sprite (`Image`) per kind, foot at the trunk, over the same
ground shadow. Sizes in units (canopy half-width, height): round 1.25 x 2.9 (today's), autumn 1.25 x 2.9, pine 0.95 x
3.4, palm 1.4 x 3.6. `TREE_REACH`/`TREE_TALL` become `treeReach(kind)`/`treeTall(kind)` for `inView`, and
`treeFade(cam, at, near, kind)` uses the kind's size. Keep the fade (to 35% from 1.5 units). Scene draws
`treesOf(map).map(...)` with `key={tree.id}`. Sprites: `assets/images/plains/tree-{round,autumn,pine,palm}.png`
(art, below); a `TREE_ART` record in `plainsArt.ts`. If agy can't make them, keep today's View tree for round and
autumn (autumn = `colours.leaf` swapped for an orange and a red), and draw pine as three stacked rounded Views and palm
as a trunk with five rotated leaf ellipses; say which in DESIGN.md.

Performance: 16 to 27 trees a map, culled by `inView` (about 8 to 12 on screen). One `Image` and one shadow each is
cheaper than today's five Views. The trunk loop in `outOfTrees` goes from 7 to at most 27 checks a call: nothing.

### 3.5 Repainting the six fields (Q90)

Same file names, same size (1376x768 JPG), same composition: the sky band at the top (about the top 95 px), the
grass bands, and **the sandy path in exactly the same place and shape** (overlay the old picture to check). Garden
classic style (flat shapes, dark teal outlines, the Garden's palette). Remove everything that looks like you'd bump
into it; keep flat things no bigger than about 30 px across.

| Field | Remove | Keep |
| --- | --- | --- |
| `field-plains-1.jpg` | both fence runs along the horizon, the three round trees (top left, top right behind the fence, right edge), the five bushes, the grey and beige rocks | sky, striped grass, the S-shaped path, the pink and yellow flower clusters, grass tufts, pebbles no bigger than ~20 px |
| `field-plains-2.jpg` | both fence runs, the two trees (top right, bottom left), the five hay bales, the pond and its cattails | sky, grass, path, blue and purple flowers, tufts (put flowers where the pond was) |
| `field-plains-3.jpg` | the grey fence, the five autumn trees, the two stumps, the two logs | sky with clouds, the olive grass bands, path, the small mushroom clusters (keep them small), tufts |
| `field-forest-1.jpg` | every pine and round tree standing on the grass (left, right, top corners), the mossy boulders, the logs, the two big toadstools (repaint them small) | the path, grass bands, ferns (low), small red mushrooms; a hazy distant treeline **above the horizon only** (open question 2) |
| `field-forest-2.jpg` | as forest 1 (trees, boulders, logs, big purple toadstools) | path, bands, ferns, small purple mushrooms, the puddles; distant treeline above the horizon only |
| `field-forest-3.jpg` | the palms, the vine-hung jungle trees in the top corners, the mossy boulders, the big leafy bushes along the bottom corners, the coconut piles (they look like the monkey's coconuts) | path, bands, low grass tufts and small ferns; distant palms above the horizon only |

Real edge trees (3.4) replace the painted ones. The minimap draws `FIELD_ART`, so it gets the repaint for free.

### 3.6 Quest EXP (Q92)

In `shared/plains.ts`, replacing `FIRST_QUEST_SHARE`, `FOLLOW_UP_SHARE`, `THIRD_SHARE` and `questShare`:

```ts
/** The map's middle level: the lower whole level of the midpoint of its recommended range (Q92). */
export const questLevel = (map: PlainsMap) => {
  const [low, high] = PLAINS[map].recommended;
  return Math.floor((low + (high ?? low)) / 2);
};
const SHARE_HIGH = 0.5;
const SHARE_LOW = 0.25;
const EASE_FROM = 10;
const EASE_TO = 25;
/** A half of the bar up to Lv. 10, easing in a straight line to a quarter at Lv. 25 and beyond (a third at Lv. 20). */
export const questBarShare = (level: number) =>
  level <= EASE_FROM ? SHARE_HIGH : level >= EASE_TO ? SHARE_LOW : SHARE_HIGH - ((SHARE_HIGH - SHARE_LOW) * (level - EASE_FROM)) / (EASE_TO - EASE_FROM);
const NEXT_QUEST = 1.2;
/** 0 for a first quest, 1 for its follow-up, 2 for the third. */
const questStep = (id: QuestId): number => { const before = questBefore(id); return before ? 1 + questStep(before) : 0; };
export const questExp = (id: QuestId) => {
  const level = questLevel(QUESTS[id].map);
  return Math.round(expToNext(level) * questBarShare(level) * NEXT_QUEST ** questStep(id));
};
```

On #787's curve (`expToNext`: `80 * 1.44^(L-1)` to Lv. 9, `2,130 * 1.12^(L-10)` from Lv. 10):

| Map | Range | Middle level | Bar there | Share | First | Follow-up | Third | Today (#787) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| The Plains 1 | 1-3 | 2 | 115 | 0.500 | 58 | 69 | 83 | 8 / 16 / 24 |
| The Plains 2 | 3-6 | 4 | 239 | 0.500 | 120 | 143 | 172 | 17 / 33 / 50 |
| The Plains 3 | 6-9 | 7 | 713 | 0.500 | 357 | 428 | 513 | 50 / 99 / 149 |
| The Forest 1 | 9-12 | 10 | 2,130 | 0.500 | 1,065 | 1,278 | 1,534 | 148 / 296 / 444 |
| The Forest 2 | 12-15 | 13 | 2,992 | 0.450 | 1,346 | 1,616 | 1,939 | 267 / 534 / 802 |
| The Forest 3 | 15-18 | 16 | 4,204 | 0.400 | 1,682 | 2,018 | 2,422 | 375 / 751 / 1,126 |
| The Beach 1 (later) | 13-14 | 13 | 2,992 | 0.450 | 1,346 | 1,616 | 1,939 | |
| The Beach 2 (later) | 15-16 | 15 | 3,754 | 0.417 | 1,564 | 1,877 | 2,252 | |
| The Highlands 1 (later) | 18-21 | 19 | 5,907 | 0.350 | 2,067 | 2,481 | 2,977 | |
| The Highlands 2 (later) | 21-24 | 22 | 8,298 | 0.300 | 2,489 | 2,987 | 3,585 | |
| The Highlands 3 (later) | 24-27 | 25 | 11,659 | 0.250 | 2,915 | 3,498 | 4,197 | |

"Roughly 7 times today's": a Plains first quest is 7x (58 against 8); follow-ups are about 4x, and the Forest's
quests 3x to 4x, because today's shares already grow 0.1/0.2/0.3 and today's Forest bars are at the low level. The
formula is the decision; the 7x was the round-number estimate. Pay is never lower than the map before along the
road (the 12% bar growth beats the share's fall).

Effects to expect: a Lv. 1 player claiming Snail trouble (58 EXP, bar 80) is most of a level; Into the woods
(1,065) is half of the Lv. 10 bar. `classQuestExp()` stays 1,065.

## 4. Older apps and rollout

The release deploys Convex, the room (`plains-deploy.yml`) and the update together; phones on older JS meet the new
room and Convex until they update.

- **Older phone, portal to a map above its level**: the new room now counts down and sends `portal`; the phone calls
  `travel` with no flag; Convex sees a walk (a pad leads there) and skips the level check, so it works. The older
  phone shows its old line "Reach Lv. N to go through" while it counts down: wrong words for a few days, harmless.
- **Older phone, World map teleport from a map to a map that isn't a neighbour**: the room says yes and closes;
  Convex infers a teleport (no pad joins them) and checks the level, which the room already checked: it now works
  instead of stranding the phone.
- **Older phone, Garden World map to Plains 2+**: inferred teleport, level checked: works where it used to say "no way".
  Its World map still locks maps above its level client-side.
- **Older phone, trees**: it predicts against its own seven `TREES` while the room uses the edge rows. Where they
  differ, the room's position wins through the usual correction (`heardOwn`); you may slide a little near an old tree
  spot. It also draws the old trees and old art until it updates.
- **Older phone, quest EXP**: its Quest card shows the old numbers; Convex pays the new ones.
- **Schema**: none. `travel`'s new arg is optional; an older app never sends it.
- **New app, older Convex**: can't happen in a normal release (the update waits for the Convex deploy). If it did,
  the extra `teleport` arg would be refused by the old validator.

## 5. Tests

Change:

- `convex/plains.test.ts`:
  - "edge portals lead on and back, but the Garden leads only to The Plains 1": keep the walks; the last line
    (Garden → plains3 at Lv. 6) now succeeds as a teleport. Rename to "… the Garden's only pad is to The Plains 1,
    and the World map reaches the rest".
  - "travel refuses a map above your level, from a portal or the World map …": split into "a walk through a portal
    goes at any level" (Lv. 1: `travel({ to: "plains2" })` ok; then plains3, forest1 by walking) and "a teleport
    refuses a map above your level and lets you in once you reach it" (same ladder with `teleport: true`, same
    messages). Add: Garden → plains3 with no flag at Lv. 5 throws "Reach Lv. 6 to go to The Plains 3." (inferred
    teleport) and at Lv. 6 works; plains1 → plains3 `teleport: true` at Lv. 6 works; `teleport: true` to "cafe"
    throws "There's no way …".
  - "someone already in a map above their level …": plains3 → plains2 at Lv. 1 by walking now succeeds.
  - Quest tests that assume small quest EXP: "Snail trouble: … claiming pays 3 coins once" expects `levelled: false`
    (the saves add 42 EXP, and 42 + 58 = 100 ≥ 80, so it levels up: expect `levelled: true` or lower the saved EXP); "a claimed quest pays
    its EXP …" expects `level: 1, exp: 24 + questExp(...)` and later `level: 2` (now 82 ≥ 80 and 199 ≥ 80 + 115):
    write the expectation as `settledProgress({ level: 1, exp: <total> })`; "claiming a quest whose EXP levels you up
    fills your HP" still holds.
- `shared/plains.test.ts`:
  - "a portal into a map above your level never counts down …" → "a portal counts down at any level (Daniel, 6 Dec,
    Q89)": Lv. 2 on the Plains 2 portal gets the `portal` event after `PORTAL_STAND_MS`.
  - "quest EXP is a tenth (first) or a fifth (follow-up) …" → pin the table above for every quest in `QUESTS`, plus
    `questBarShare(10) === 0.5`, `questBarShare(20)` ≈ 1/3 (to 0.001), `questBarShare(25) === questBarShare(30) ===
    0.25`, `questLevel("forest2") === 13`, and pay never falling along `PLAINS_MAPS` order for first quests.
  - "every signpost offers three quests …" still passes (third > second by 1.2).
  - Tree tests move to the per-map lists (below).
- `src/world/plains/predict.test.ts` "trees" describe: use `treesOf("plains1")` (pick a side tree, e.g. index 8,
  approach from the middle); "every tree stands clear …" becomes per map with the rule in 3.4 (edge band, 2.2 from
  the keep-clear spots, 1.5 apart, inside bounds, `inBounds(t, map)` not inside a trunk). Every call to `moveOwn`,
  `inBounds`, `walkStep`, `slideStep`, `moveToward` gains the map.
- `shared/plainsJobSkills.test.ts` "Arrow Rain's spot … never pushed out of a tree trunk": loop over
  `treesOf("plains1")`.
- `src/world/plains/plainsCamera.test.ts`: `inBounds({ x: 0, z: 99 }, "plains1")`.
- `shared/world.test.ts`: `canTravel` table unchanged; add `canTeleport` cases (plains1 → plains3 true, garden →
  forest2 true, cafe → plains2 true per open question 1, plains2 → cafe false, plains1 → plains1 false) and
  `FIELD_PLACES` equals `PLAINS_MAPS`.

Add:

- `shared/plainsRoom.test.ts`: a teleport to a map that isn't a neighbour (plains1 → plains3 at Lv. 6) is ok and
  closes (the room never refused these; pin it).
- A trees-differ-per-map test: a spot that is a trunk in forest1 is free in plains1.
- `src/world/plains/usePlainsRoom` has no unit tests for sockets; cover `rejoin` in the hand test.

Run `npm run lint`, `npm run typecheck`, `npm run test:coverage` (coverage thresholds in CI).

## 6. Verify and hand test

- `node scripts/verify.mjs --dry-run` to read the plan. Web half: CI's "Verify web" (AGENT-RULES 3b). Add a web check
  `scripts/verify/checks/plains-teleport.web.mjs` (copy `plains-class-hud.web.mjs`'s sign-in; register it in
  `scripts/verify/feature-map.json` under `world.checks`): `CLASSED_PERSON` (Lv. 12 archer) in the Garden opens the
  World map: `world-map-locked-forest3` shows (a Lv. 15 map), and tapping `world-map-spot-forest3` shows
  `world-map-notice` "Reach Lv. 15 to go to The Forest 3."; then tapping `world-map-spot-plains3` and `teleport-yes`
  attaches `plains-me` (Convex took a trip no pad joins; verify runs no room, so don't wait on the room). Screenshot both.
- iOS: only the checks the dry run lists for the files you touched, through `~/agent-ops/verify-lock.sh`.
- **Hand test** (lessons: run `plains-server` with `wrangler dev` against a private local Convex that shares its
  server secret, `EXPO_PUBLIC_PLAINS_ROOM_URL=ws://…`; drive web with keys; a throwaway simulator for iOS):
  1. Lv. 1 in The Plains 1: walk onto the Plains 2 portal: red "Your level is too low for this area", the timer
     fills, you arrive in The Plains 2.
  2. World map from The Plains 1 at Lv. 6: teleport to The Plains 3 (not a neighbour): you arrive at its start, the
     room connects. Teleport to The Forest 1 at Lv. 6: locked with "Reach Lv. 9 to go to The Forest 1."
  3. Garden World map at Lv. 12: The Forest 2 works.
  4. Force a refusal (Convex `travel` rate limit: tap twice quickly, or stop the local Convex for a moment): the
     field reconnects to the same map instead of freezing.
  5. Each of the six maps: screenshot the whole field (zoom out the web window), walk into a top tree and a side tree
     (stopped at the trunk, slide round at an angle), walk behind a canopy (it fades), confirm nothing painted looks
     solid.
  6. Claim Snail trouble at Lv. 1: "+58 EXP" rises and the level-up burst plays.
- Before/after screenshots of every field for the PR body and the Netlify explainer (AGENTS.md workflow).

## 7. Art (agy)

Run from the worktree, one deliverable a call (AGENT-RULES 14), long timeouts:

- Six repaints: `~/agent-ops/agy-do.sh run "Repaint assets/images/plains/field-plains-1.jpg as a new 1376x768 JPG
  in the same Garden classic style (flat shapes, dark teal outlines). Keep the sky band, the grass bands and the
  sandy path exactly where and as they are. Remove: <the Remove cell from 3.5>. Keep: <the Keep cell>. Nothing taller
  or wider than about 30 px that looks like an object you could bump into. Save to docs/plains/art/field-plains-1.jpg
  and report the path." --timeout 1800`, then the next field.
- Four tree sprites: transparent PNG, 384 px wide, trunk foot centred on the bottom edge, Garden classic, one each:
  round (green, like today's tree), autumn (orange and red, like the Plains 3 trees), pine (dark green, like the
  forest pines), palm (like the Forest 3 palms). Save to `docs/plains/art/tree-<kind>.png`.
- Check every result yourself (overlay the old field to confirm the path didn't move), copy to
  `assets/images/plains/`, and list any stand-in in DESIGN.md. If agy can't make images (exit 2/3/4, or no file),
  edit the existing JPGs (paint over the objects with the surrounding grass band colours) and draw the trees with
  Views (3.4's fallback), and say so.

## 8. Docs when built

- `docs/plains/DESIGN.md`: a section "The QoL fixup as built (round 12)" in the as-built style: teleport vs walk
  (Convex `teleport`, inferred teleports), portals at any level and the warning, rejoin after a refused trip, the
  per-map tree rule and kinds, the repainted fields (and stand-ins), the quest EXP formula and table, old-app notes,
  what the hand test showed. Mark Q73's "a map is now shut to anyone below …" as replaced for portals.
- `docs/context/world.md` ("The Plains"): add **Portal** and **Teleport** exactly as the glossary bullet in section 1,
  and update **Map** (portals join neighbours, any level) and any line that says a map is shut below its level.
- `changelog.d/feat-plains-qol-fixup.md` (### Added / ### Changed), no version bump.

## 9. Open questions

1. **Teleport from the Café, Chapel, Library, Campfire, home or backyard?** Q88 says "from any field map or the
   Garden", but the World map is in every World place's menu, and today tapping a field there fails. *Recommended:
   allow it from anywhere in the World* (nothing hurts you there; `canTeleport` as written). If not, show the World
   map without teleporting outside the Garden and the fields (pass no `teleport` prop), so it never offers a trip
   that fails.
2. **The forests' distant treeline above the horizon.** Q90 removes trees, but the Forest pictures have a hazy
   treeline in the sky band, beyond the field's edge. *Recommended: keep a faded silhouette above the horizon only*
   (it reads as far away, and the real edge trees stand in front of it); remove every tree whose trunk is on the
   grass.
3. **Tree sprites or drawn trees?** *Recommended: sprites* for all four kinds (they match the painted fields, and one
   Image is cheaper than five Views); Views only as the fallback.
4. **The minimap.** It loses its painted trees with the repaint. *Recommended: leave it* (it shows the art and the
   portals); add tree dots only if Daniel asks.

## Appendix: the tree generator

Run with `node trees.mjs` (any Node). It prints the lists in 3.4.

```js
const NEAR = { x: -10.6, z: 7.6 }, FAR = { x: 10.6, z: -8.0 }, BRANCH = { x: 3.0, z: 7.9 };
const arrive = (p) => { const l = Math.hypot(p.x, p.z); return { x: p.x - (p.x / l) * 1.7, z: p.z - (p.z / l) * 1.7 }; };
const KEEP = [NEAR, FAR, BRANCH, arrive(NEAR), arrive(FAR), arrive(BRANCH), { x: -9.4, z: 6.4 }, { x: -7.6, z: 5.0 }];
const CLEAR = 2.2;
const seeded = (seed) => { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const r1 = (v) => Math.round(v * 10) / 10;
const rows = (seed, step, doubled) => {
  const rnd = seeded(seed);
  const out = [];
  const add = (x, z) => {
    x = r1(x + (rnd() - 0.5) * 0.5);
    z = r1(z + (rnd() - 0.5) * 0.4);
    if (KEEP.every((k) => Math.hypot(k.x - x, k.z - z) >= CLEAR) && out.every((t) => Math.hypot(t.x - x, t.z - z) >= 1.5)) out.push({ x, z });
  };
  for (let x = -10.9; x <= 10.9; x += step) add(x, -8.8);
  for (let z = -8.8 + step; z <= 8.8; z += step) { add(-10.9, z); add(10.9, z); }
  if (doubled) {
    for (let x = -10.9 + step / 2; x <= 10.9; x += step) add(x, -7.6);
    for (let z = -8.2 + step / 2; z <= 3.5; z += step) { add(-9.8, z); add(9.8, z); }
  }
  return out;
};
const MAPS = { plains1: [11, 2.8, false], plains2: [12, 2.8, false], plains3: [13, 2.8, false], forest1: [21, 2.0, true], forest2: [22, 2.0, true], forest3: [23, 2.2, true] };
for (const [map, [seed, step, doubled]] of Object.entries(MAPS)) console.log(map, JSON.stringify(rows(seed, step, doubled)));
```

Later maps (the Beaches, the Highlands) use the same rule and script with their own seeds.

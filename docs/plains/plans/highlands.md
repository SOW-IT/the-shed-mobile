# Plan: The Highlands 1 to 3, the bull's charge, the hawk's dive, and the shut Ruins gate

## Decided (Daniel, 6 Dec 2026, grill round 2: Q97 to Q106)

These answers settle this plan's open questions; where they differ from "Open questions" below, this section wins. Q106: "just put them as drafts with implementation guide for other agent to use": this stays a plan for another agent to build.

- **Q103, quest coins: yes, +5 a map** past the Beaches.
- **Q105: yes to all of this plan's recommendations**: hawks perch until hit, then circle and dive, and can be hit for 3 s after each dive; the bull's charge hurts anyone it runs over and it stands winded for 0.6 s after; "The Ruins / Coming soon" on the World map, "The Ruins aren't open yet" at its gate, the existing portal greyed with a lock.
- **Q98** (monster EXP is fixed per kind, never by the player's level) and **Q97** (the levelling plan, #789): tune this plan's monster EXP against #789 if it has been built by then.

A plan only. Nothing here is built yet. It is written so another agent can build it without asking anything;
where something is still open it is listed under "Open questions" with a recommended answer.

- **Build on top of #787** (The Forest 2 and 3, `feat/plains-forest-2-3`): merge it first or stack on its branch.
  It holds the special-move system this extends (`MoveSpec`, `Move`, `startMove`, `stepMove`, `inMoveMark`,
  `MOVE_WINDUP_MS`, the `landed` event, `MoveMark`/`MoveShot`) and the patterns for maps, monsters, quests, spoils,
  the World map and tests (`shared/plainsForest.test.ts`). Files and functions are cited as they stand on #787's head
  (`7a91ab41`).
- **Order** (Q96): QoL fixup, then the Beaches, then this. The Beaches plan (`docs/plains/plans/beaches.md`) adds
  things this one reuses (`BRANCH_GATE`, the `trot` gait, the World map's branch row and boxed regions,
  `worldMapLayout.ts`). Where they may not exist yet, this plan says what to add.
- One PR (round 11's PR 4): rules, room, Convex and app together. Branch `feat/plains-highlands` from `origin/main`.

## 1. Decisions

From round 11 (6 Dec 2026). Daniel's brief: "… highlands 1-3 is next … bulls, hawks, boars and deer … 18-21, 21-24
and 24-27. ruins 1-3 … branches off highlands but it is locked for now and don't implement any monsters or assets,
just a portal that isn't able to go through. it starts from lvl 23-26 for 1, then 26-29 and 29-32. implement these
by pr (beaches would be 1 pr) highlands would be another. make it feel more like the levelling system of maplestory,
every level is harder and longer than previous but not by a crazy amount."

- **Q80, map levels:** ✅ … The Highlands 1 to 3 are 18-21, 21-24 and 24-27, after The Forest 3. The Ruins 1 to 3
  (23-26, 26-29, 29-32) are locked for now: a portal that doesn't take you, no monsters or art.
- **Q81, the pace:** ✅ Daniel's answer: +6% a level. … about 36 minutes at Lv. 20, 48 at Lv. 25 and an hour at
  Lv. 29 …
- **Q82, which monsters where:** ✅ Two kinds a map, the harder one two levels above the easier, both inside the
  map's range: … The Highlands 1, deer 19 and boar 21; The Highlands 2, boar 21 and hawk 23; The Highlands 3, hawk 23
  and bull 26.
- **Q83, special moves:** ✅ Daniel's answer: a few special moves, and all four offered: the **bull charges** (stops,
  paws the ground, rushes about 5 units in a straight line, a big hit and knockback), the **hawk dives** (circles out
  of reach, dives at you, and can only be hit while low just after a dive), the monkey throws … and the snake lunges
  …. Everything else walks at you with its own gait.
- **Q84, the warning:** ✅ A 0.6 s wind-up and a red mark on the ground where the move will land or run. Walk or Dash
  out of it to dodge.
- **Q85, the Ruins' portal:** ✅ In The Highlands 2 (21-24), so the Ruins at 23-26 pick up at its top end.
- **Taken without asking** (round 11): ids `highlands1` to `highlands3`; every new map gets a first quest, a follow-up
  and a signpost, each monster a 2-coin spoil; art is Garden classic through agy; schema changes additive only.
- **The PR split:** … (4) The Highlands with the bull and the hawk, and the Ruins' shut portal.
- Level cap: `MAX_LEVEL` is 30 (Daniel, 5 Dec: "lvl cap is now 30"). The Ruins 3's 29-32 runs past it; that's for
  the PR that opens the Ruins.
- **From round 12**, if the QoL fixup has landed: portals at any level (Q89), fields with nothing that looks solid
  (Q90), edge trees (Q91), the quest EXP formula (Q92).

## 2. Maps (`shared/plains.ts`, `shared/world.ts`)

- `PLAINS_MAPS`: append `"highlands1", "highlands2", "highlands3"` (after the beaches if they're in).
- `PLAINS`:
  - `forest3.portals`: append `{ to: "highlands1", ...FAR_GATE, title: "The Highlands 1" }` (Forest 3's far corner is
    free today; the QoL tree rule keeps `FAR_GATE` clear in every map).
  - `highlands1`: `recommended: [18, 21]`, `monsters: ["deer", "deer", "boar"]`, portals near → `forest3`, far →
    `highlands2`.
  - `highlands2`: `[21, 24]`, `["boar", "boar", "hawk"]`, near → `highlands1`, far → `highlands3`, and
    `shut: { ...BRANCH_GATE, title: "The Ruins", note: "Coming soon" }` (section 6).
  - `highlands3`: `[24, 27]`, `["hawk", "hawk", "bull"]`, near → `highlands2` only.
  - All three: `start: { x: -9.4, z: 6.4 }`, `signpost: { ...SIGNPOST_SPOT, quests: <map> }`, `maxKillsPerMinute: 20`,
    `gearDrop: null`; with the QoL fixup, `trees` (below).
  - `BRANCH_GATE = { x: 3.0, z: 7.9 }`: add it beside `NEAR_GATE`/`FAR_GATE` if the Beaches PR hasn't.
- `shared/world.ts`: `PLACES` and `PLACE_TITLES` ("The Highlands 1" …); `WATER`, `PLACE_OBSTACLES`, `SEATS`, `STANDS`
  get `[]`; `PORTALS`: `forest3` gains `{ to: "highlands1", x: 0, z: -10 }`, `highlands1: [{ to: "forest3", x: 0, z:
  7 }, { to: "highlands2", x: 0, z: -10 }]`, `highlands2: [{ to: "highlands1", x: 0, z: 7 }, { to: "highlands3", x: 0,
  z: -10 }]`, `highlands3: [{ to: "highlands2", x: 0, z: 7 }]`; `OLD_APPS_SEE` (or `FIELD_PLACES`) gains the three.
  App tables: `Overlays.tsx` `PLACE_ICONS` "⛰️", `placeScenes.ts` `BUILDERS` `buildGarden`, `WorldScreen.tsx`
  `PLACE_MARKS` "map".
- Trees (with the QoL fixup): the fixup's script (appendix of `qol-fixup.md`) with seeds 41/42/43, step 2.4, single
  row; kinds alternate `pine` and `round` (open uplands, sparser than the forest). Keep `BRANCH_GATE` clear in
  highlands2 (the rule already does).
- Levels to enter (teleport, and portals without the fixup): 18, 21, 24.

## 3. Monsters

`MonsterKind` adds `"deer" | "boar" | "hawk" | "bull"`; `SpoilId` adds `"antler" | "boar-tusk" | "hawk-feather" |
"bull-horn"`; `MoveKind` becomes `"lunge" | "throw" | "charge" | "dive"`.

| Kind | Map | Level | HP | Touch | EXP | Wander / chase (x `WALK_SPEED`) | Gait | Move | Spoil (2 coins) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `deer` (Deer / deer) | Highlands 1 | 19 | 470 | 45-51 | 46 | 0.45 / 0.70 | bound | none | Antler, 2.5% |
| `boar` (Boar / boars) | Highlands 1 and 2 | 21 | 550 | 48-55 | 53 | 0.40 / 0.68 | trot | none | Boar tusk, 2.5% |
| `hawk` (Hawk / hawks) | Highlands 2 and 3 | 23 | 420 | 52-59 | 64 | 0.30 perched / 0.85 aloft | hop (perched) | dive | Hawk feather, 2.5% |
| `bull` (Bull / bulls) | Highlands 3 | 26 | 740 | 57-65 | 88 | 0.30 / 0.52 | trot | charge | Bull horn, 2.5% |

The hawk has less HP than the boar on purpose: it is only in reach part of the time (section 4.2), so a kill takes
longer than its HP says. (#787 for comparison: snake 18: 420 HP, 43-49, 40 EXP.)

Gaits:

- **Deer, bound**: like the monkey's `leap` but lower and quicker: `BOUND_MS = 1000`, `BOUND_AIR = 0.6`, lift scale
  1.0 (`leap` is 1.4). `gaitPace` `1 / BOUND_AIR` in the air, 0 on the ground.
- **Boar and bull, trot**: from the Beaches plan (`TROT_MS = 380`, a small quick bounce). If it isn't there yet, add
  it as written in `beaches.md` 3.3. The bull uses it at its slow speed, so it reads as a plod.
- **Hawk**: `hop` while perched (on the ground, not chasing, or in its low window). Aloft it ignores its gait (4.2).

## 4. The special moves

`MoveSpec` gains two optional fields: `recoverMs?: number` (charge: the monster stands winded after) and `lowMs?:
number` (dive: how long it stays on the ground after landing). `MOVE_WINDUP_MS` (600) for both, per Q84.

### 4.1 The bull charges

```ts
move: { kind: "charge", windupMs: MOVE_WINDUP_MS, flightMs: 450, cooldownMs: 5200, triggerRange: 4.5, reach: 5,
        radius: 0.75, damage: { min: 75, max: 86 }, knockback: 1.8, recoverMs: 600 },
```

- **Start** (`startMove`): as the lunge: it faces whoever it chases and its lane runs `reach` 5 units their way, `to`
  through `inBounds` (with the QoL fixup, `inBounds(…, field.map)`; a tree or the edge cuts the charge short).
  `m.trampled = []` (room only, never sent).
- **Wind-up** (0.6 s): it stands and paws the ground (phone: the crouch-and-shake wind-up `MonsterArt` already does,
  plus a `StompDust` puff at its front foot every 200 ms). The **lane mark** is the lunge's (`MoveMark`'s lane:
  `inMoveMark` treats `"charge"` like `"lunge"`): 5 units long, 1.5 wide (`radius` 0.75 against the snake's 0.55), so
  it reads longer and wider; fill as the wind-up runs.
- **Flight** (450 ms, about 11 units a second): `stepMove` moves it along the lane as it does a lunge. Unlike the
  lunge, which hits whoever is in the lane when it lands, **the charge hits whoever it runs over**: each step, any
  living fighter (same guards as today: not dead or away, past `guardUntil`, not piercing, not `isSafe`,
  `fightsWith`) within `radius` of the segment from its last spot to this one, and not yet in `m.trampled`, is hurt
  (`hurtWith(field, f, m, moveRoll(f, m, spec.damage), spec.knockback, events)`) and added to `m.trampled`. So a
  player standing at the far end, or crossing the lane mid-charge, is hit once.
- **End**: the `landed` event at `to` (`move: "charge"`), `m.nextMoveAt = now + cooldownMs`, and `m.stunUntil = now +
  recoverMs` (600 ms winded: a free hit window). It ends where the charge ends.
- Mid-move rules from #787 hold: it takes hits but isn't stunned or pushed, and its body doesn't hurt on touch.
- Phone: `MoveMark` handles `"charge"` as a lane; a dust trail behind the bull during the flight (`SkillTrail`'s
  `rush` look, or `StompDust` puffs along the lane); the stomp wave at the end (`landed`), as for the snake.

### 4.2 The hawk dives

```ts
move: { kind: "dive", windupMs: MOVE_WINDUP_MS, flightMs: 350, cooldownMs: 4200, triggerRange: 6, reach: 6,
        radius: 1.0, damage: { min: 60, max: 68 }, knockback: 0.9, lowMs: 3000 },
```

Constants: `TAKEOFF_MS = 400`, `HAWK_HIGH = 2.2` (drawn height in units), `ORBIT_RADIUS = 2.4`.

**State** (on `Monster`, sent to phones): `aloftSince?: number | null` (when it last took off; null or missing = on
the ground) and `lowUntil?: number` (end of the low window after a dive).

**"Out of reach", exactly:**

```ts
/** A diving monster high in the air (Q83): nothing can hit it, and it hurts no one by touch. */
export const outOfReach = (m: Pick<Monster, "aloftSince">, at: number) => m.aloftSince !== undefined && m.aloftSince !== null && at >= m.aloftSince;
```

It is out of reach from the moment it takes off, through circling, the wind-up and the dive's flight, until it lands.
Out of reach means:

1. `seenBy(field, f, rewind)` leaves it out when `outOfReach(m, field.now - rewind)`. Every attack picks its targets
   from `seenBy` (`landBasic`, `landSwing`, `landHeavy`, `beginCast`, `beginJobCast`, `landLineShot`, `landJobHit`,
   Twin Stab), so basic attacks, skills, Pierce, Heavy attack, Charge, Fan of Knives, Cleave and the line shots all
   pass over it. Using the rewound time is the same fairness the room gives hits: a swing the phone saw land while
   the hawk was low still lands.
2. Arrow Rain's volleys (`rain`, which filters `field.monsters` itself): add `!outOfReach(m, field.now)`.
3. `touches`: neither the reported nor the near monster may be out of reach (its body hurts only on the ground).
4. Locking: allowed (a locked hawk keeps you facing it as it circles), but no attack uses the lock while it's out of
   reach; the swing falls back to the nearest monster in reach, as it does when a lock is out of range.
5. On the phone: filter `shownMonsters` with `!outOfReach(m, now)` before `jobMotion`, `pierceTarget` and the lock
   target in `skillAim` (`usePlainsRoom.ts`, the `pressSkill`/release paths), so the phone's predicted lunges and
   aims match the room.

**Behaviour** (in `moveMonster`, for a monster whose `spec.move?.kind === "dive"`, before the generic chase code):

1. **Perched** (not chasing): on the ground, `aloftSince` null, hops about like any wanderer. It can be hit.
2. **Takes off** the first time it is struck (striking sets `chasing`) and whenever its low window ends while it still
   chases: `aloftSince = now`. Check the low window's end **before** the stun check, so a hit during the low window
   stuns it but never keeps it down longer.
3. **Rising** for `TAKEOFF_MS`: stays put (drawn rising).
4. **Circling**: flies round whoever it chases at `ORBIT_RADIUS`, at its aloft speed: aim at the point on the circle a
   little ahead (angle + `0.8 · speed · dt / ORBIT_RADIUS`) and `moveToward` it. The usual give-up applies (8 units
   for 5 s): giving up, it lands where it is (`aloftSince = null`) and perches.
5. **Dive**: when `now >= nextMoveAt` and its target is within `triggerRange` 6: `startMove` with `to` = where the
   target stands (`inBounds`), a ring mark of `radius` 1.0 there (as the monkey's throw). Wind-up 0.6 s (it hovers
   and shakes over its spot), then the flight: 350 ms from its spot to the ring (`stepMove` moves it, as a lunge).
6. **Lands**: whoever is in the ring is hit (the throw's end check, `inMoveMark` with `"dive"` as a ring), the
   `landed` event, `aloftSince = null`, `lowUntil = now + lowMs` (3 s), `nextMoveAt = now + cooldownMs` (4.2 s).
7. **Low** for 3 s: it sits on the ground where it landed (no walking; hits stun and push it as any monster), it can
   be hit, and its body hurts on touch. Then back to 2.

A dive cycle is 4.2 s + 0.95 s ≈ 5.15 s, 3 s of it in reach (58%).

**Wire and phone:**

- `SeenMonster` gains `aloftSince?: number | null` and `lowUntil?: number`; `seenMonster()` adds them when set;
  `usePlainsRoom` moves them by `behind` like `stompAt` (the `seenMonsters` mapping, `…(m.stompAt … ? { stompAt:
  m.stompAt + behind } : {})`).
- `MonsterView`/`MonsterArt`: drawn height: during the dive's wind-up `HAWK_HIGH` with a small hover bob; in flight
  `HAWK_HIGH · (1 − flown)`; aloft `HAWK_HIGH · min(1, (now − aloftSince) / TAKEOFF_MS)`; when `aloftSince` goes back
  to null without a dive (giving up), ease down over 300 ms; on the ground, the hop. A ground shadow under it that
  shrinks with height. Wings: `hawk-flying.png` while aloft, flapping by a quick `scaleY` (0.85 to 1); `hawk.png`
  perched or low. The lock ring and the hit flash go with the drawn hawk; the ring mark is `MoveMark`'s ring.
- The dive mark is the throw's ring; the landing plays the stomp wave (`landed`).

## 5. Pace (monster stats)

#787's model (its DESIGN.md "The Forest 2 and 3 as built"): a classed player's basic attacks, damage a swing =
`(weapon average + level − 1) × dealtMultiplier(level, monster level)`, the Lv. 10 class weapon (24-30) to Lv. 19 and
the Lv. 20 one (30-37) from Lv. 20, 1 s a swing, 3 s walking a kill, two easier monsters to one harder. Added for the
moves: a hawk kill takes its swings / 0.583 (it is in reach 3 s of each 5.15 s cycle), a bull kill 1.5 s more
(stepping out of charges). Target: 20 × 1.06^(L − 10) minutes; #787's forests run 0.91 to 0.95 of it.

| Map | Level | Bar | Kills a minute | EXP a kill | Minutes | Target | Ratio |
| --- | --- | --- | --- | --- | --- | --- | --- |
| The Forest 3 (#787) | 17 | 4,709 | 4.74 | 36.0 | 27.6 | 30.1 | 0.92 |
| The Highlands 1 | 18 | 5,274 | 3.53 | 48.3 | 30.9 | 31.9 | 0.97 |
| The Highlands 1 | 19 | 5,907 | 3.83 | 48.3 | 31.9 | 33.8 | 0.94 |
| The Highlands 1 | 20 | 6,615 | 4.62 | 48.3 | 29.7 | 35.8 | 0.83 |
| The Highlands 2 | 21 | 7,409 | 3.74 | 56.7 | 35.0 | 38.0 | 0.92 |
| The Highlands 2 | 22 | 8,298 | 3.88 | 56.7 | 37.8 | 40.2 | 0.94 |
| The Highlands 2 | 23 | 9,294 | 4.21 | 56.7 | 38.9 | 42.7 | 0.91 |
| The Highlands 3 | 24 | 10,410 | 3.28 | 72.0 | 44.1 | 45.2 | 0.98 |
| The Highlands 3 | 25 | 11,659 | 3.40 | 72.0 | 47.6 | 47.9 | 0.99 |
| The Highlands 3 | 26 | 13,058 | 3.53 | 72.0 | 51.3 | 50.8 | 1.01 |
| The Highlands 3 | 27 | 14,625 | 3.53 | 72.0 | 57.5 | 53.9 | 1.07 |
| The Highlands 3 | 28 | 16,380 | 3.79 | 72.0 | 60.1 | 57.1 | 1.05 |
| The Highlands 3 | 29 | 18,345 | 3.79 | 72.0 | 67.3 | 60.5 | 1.11 |

Lv. 20's dip is the Lv. 20 weapon (a 25% damage jump); buying it should feel like that. Lv. 27 to 29 stay in The
Highlands 3 while the Ruins are shut, so they run a little slow (an hour at Lv. 29, as Q81 said). Coins: about 3.5
kills a minute × 2.5% × 2 ≈ 10 an hour.

The script (`node pace.mjs`):

```js
const weapon = (L) => (L >= 30 ? [38, 46] : L >= 20 ? [30, 37] : [24, 30]);
const bar = (L) => (L < 10 ? Math.round(80 * 1.44 ** (L - 1)) : Math.round(2130 * 1.12 ** (L - 10)));
// [level, hp, exp, extra seconds a kill, share of the time in reach]
const MON = { deer: [19, 470, 46], boar: [21, 550, 53], hawk: [23, 420, 64, 0, 3.0 / 5.15], bull: [26, 740, 88, 1.5] };
const MAPS = { highlands1: [18, 20, ["deer", "deer", "boar"]], highlands2: [21, 23, ["boar", "boar", "hawk"]], highlands3: [24, 29, ["hawk", "hawk", "bull"]] };
for (const [map, [lo, hi, mix]] of Object.entries(MAPS)) for (let L = lo; L <= hi; L++) {
  let sec = 0, xp = 0;
  for (const k of mix) { const [ml, hp, e, extra = 0, share = 1] = MON[k]; const [a, b] = weapon(L); const d = ((a + b) / 2 + L - 1) * Math.max(0.2, 1 - 0.1 * Math.max(0, ml - L)); sec += Math.ceil(hp / d) / share + 3 + extra; xp += e; }
  console.log(map, L, (bar(L) / ((xp / 3) * 60 / (sec / 3))).toFixed(1), "min, target", (20 * 1.06 ** (L - 10)).toFixed(1));
}
```

Tune on staging (DESIGN.md asks the same of every map): if hawks feel like a chore, shorten `cooldownMs` or lengthen
`lowMs` before touching HP.

## 6. The Ruins: a gate that takes no one

**Model: not a map.** `"ruins"` is not added to `PLAINS_MAPS`, `PLACES` or anything Convex reads. Instead
`MapSpec` gains:

```ts
/** A gate drawn like a portal that takes no one (the Ruins, Q80, Q85): never in `portals`, so nothing counts down on it. */
type ShutGate = Spot & { title: string; note: string };
type MapSpec = { …; shut?: ShutGate };
/** The Ruins 1 to 3, Lv. 23-26, 26-29 and 29-32 (Q80), shut for now. */
export const RUINS = { title: "The Ruins", recommended: [23, 32] as const, note: "Coming soon" };
export const shutGateAt = (map: PlainsMap, at: Spot) => { const gate = PLAINS[map].shut; return gate && Math.hypot(gate.x - at.x, gate.z - at.z) < PORTAL_REACH ? gate : null; };
```

and `highlands2.shut = { ...BRANCH_GATE, title: RUINS.title, note: RUINS.note }`.

Why not a `PLAINS_MAPS` entry: a map id brings a room path the worker accepts (`parseRoomPath`), a World place, a
Convex level gate, a teleport target on the World map, `OLD_APPS_SEE`, and a `MapSpec` that needs monsters, a start
and art. Each of those is a way in that would then need shutting again, and the real Ruins (three maps, `ruins1` to
`ruins3`) would have to replace a fake one. A gate that is not a portal can't be walked through, teleported to or
joined, by construction; opening the Ruins later is adding three maps and turning this gate into a portal.

Shown:

- **On the field** (`PlainsView.tsx` `Scene`): drawn by `PortalView` with a `shut` flag: the portal art at 45%
  opacity with an Ionicons `lock-closed` over its middle, the label's first line "The Ruins", second line "Coming
  soon" (testID `plains-portal-ruins`). Standing on it (`shutGateAt(map, view.me)`): a line under the label in the
  `TooLow` spot and style, muted ink rather than red: "The Ruins aren't open yet" (testID `plains-shut-note`). No
  timer, no aura. No collision.
- **On the World map**: a locked spot that isn't a `Place`: `LOCKED_SPOTS = [{ id: "ruins", title: "The Ruins", note:
  "Coming soon", x: 602, y: 228 }]` in `worldMapLayout.ts`, a grey dot with a lock, "Coming soon" under the title,
  a dashed road from The Highlands 2 (`borderStyle: "dashed"`), a boxed grey region `{ title: "The Ruins", from: 540,
  to: 680, top: 196, ground: "ruins" }`. Tapping it shows the notice "The Ruins aren't open yet." and never asks to
  teleport (accessibility label "The Ruins, coming soon, locked"; testID `world-map-spot-ruins`).
- Room, Convex, schema, `shared/world.ts`: nothing.

## 7. Quests (three a signpost; coins +5 a step and a map, as #787 and the Beaches)

| id | title | map | goal | coins | after |
| --- | --- | --- | --- | --- | --- |
| `oh-deer` | Oh deer | highlands1 | deer 10, boar 5 | 35 | |
| `tusks-and-antlers` | Tusks and antlers | highlands1 | deer 20, boar 10 | 40 | `oh-deer` |
| `the-hills-are-alive` | The hills are alive | highlands1 | deer 32, boar 16 | 45 | `tusks-and-antlers` |
| `boar-hunt` | Boar hunt | highlands2 | boar 10, hawk 5 | 40 | |
| `hawkeye` | Hawkeye | highlands2 | boar 20, hawk 10 | 45 | `boar-hunt` |
| `eyes-on-the-skies` | Eyes on the skies | highlands2 | boar 32, hawk 16 | 50 | `hawkeye` |
| `seeing-red` | Seeing red | highlands3 | hawk 10, bull 5 | 45 | |
| `by-the-horns` | By the horns | highlands3 | hawk 20, bull 10 | 50 | `seeing-red` |
| `top-of-the-world` | Top of the world | highlands3 | hawk 32, bull 16 | 55 | `by-the-horns` |

Quest EXP from `questExp` when you build: **with the QoL fixup** Highlands 1 (middle 19) 2,067 / 2,481 / 2,977,
Highlands 2 (middle 22) 2,489 / 2,987 / 3,585, Highlands 3 (middle 25) 2,915 / 3,498 / 4,197; **without it** (10/20/30%
of the bar at the lowest level) 527 / 1,055 / 1,582, 741 / 1,482 / 2,223, 1,041 / 2,082 / 3,123.

## 8. The World map

On top of the Beaches' layout (rows 62 / 140 / 228, `HEIGHT` 278, boxed regions, `worldMapLayout.ts`; if they aren't
in, make those changes as `beaches.md` 3.5 describes):

- `SPOTS`: `highlands1: { x: 532, y: 62 }`, `highlands2: { x: 602, y: 140 }`, `highlands3: { x: 672, y: 62 }`.
- `ROADS`: `["forest3", "highlands1"]`, `["highlands1", "highlands2"]`, `["highlands2", "highlands3"]`, and the dashed
  `highlands2` → `ruins` road.
- `REGIONS`: The Forest's `to` 520 → 497; add `{ title: "The Highlands", from: 497, to: 740, ground: "highlands" }`
  and the Ruins box (section 6). `WIDTH` 740 (the board scrolls on every phone, opening on your spot).
- Palette (`src/world/palette.ts`, `plains`): `highlandsGround: "#D8E3B0"`, `highlandsSpot: "#8DA35B"`,
  `ruinsGround: "#DDD8CE"`, `ruinsSpot: "#9A9387"`; dot colour by id (`inHighlands`).

## 9. Art (agy)

Garden classic, `~/agent-ops/agy-do.sh run "…" --timeout 1800`, one picture a call; save to `docs/plains/art/`,
check, copy to `assets/images/plains/`, add to `plainsArt.ts`.

- Monsters (256x256 transparent PNG, 3/4 view like `horned-mushroom.png`) and their defeated poses (`-dying.png`):
  `deer.png` (a slim fawn-brown deer with small antlers; width 1.25), `boar.png` (a dark bristly boar with tusks;
  1.15), `hawk.png` (perched, wings folded; 0.9) and `hawk-flying.png` (wings spread, seen from below and in front;
  1.3), `bull.png` (a big brown bull, horns, a ring in its nose; 1.5).
- Spoils (160x139 transparent PNG like `banana.png`): `antler.png`, `boar-tusk.png`, `hawk-feather.png`,
  `bull-horn.png`.
- Fields (1376x768 JPG, the same composition: sky band at the top, the path from the bottom-left to the top-right),
  **nothing that looks solid** (Q90): no trees, boulders, cairns, fences, walls, streams or ponds on the grass; distant
  hills or mountains only above the horizon. Flat small things only (about 30 px at most): heather tufts,
  wildflowers, small flat stones, short grass.
  - `field-highlands-1.jpg`: green rolling meadow, purple heather, a dirt path; soft hills on the horizon.
  - `field-highlands-2.jpg`: higher, yellow-green grass, a flagstone path (flat stones set in the ground); bigger
    hills behind. The Ruins gate sits at the bottom edge's middle: leave that spot plain grass.
  - `field-highlands-3.jpg`: windswept tawny grass under a pale sky, snowy peaks on the horizon.
- The Ruins: no new art (the portal picture, greyed, with a lock).
- If agy can't make an image, recolour the nearest existing one as a stand-in (the stump into the boar, the Plains 3
  field into Highlands 3) and list it under "Art stand-ins" in DESIGN.md.

## 10. Older apps and rollout

- Older apps never reach the Highlands (unknown ids: they see the Garden; `OLD_APPS_SEE`), so no `KNOWN_SINCE`
  capability is needed for the new monsters, moves or monster fields.
- An older phone in The Forest 3 doesn't draw the new far portal; if it stands there the room counts down (always
  with the QoL fixup; from Lv. 18 without) and sends `portal` to `highlands1`, which the old phone's `through` treats
  as not a map and **leaves to the Garden**. Accept it, as in the Beaches plan (open question 5 there).
- Schema: none (map ids and records). No Convex function changes; the claim caps follow `MONSTERS` (max 88 EXP a kill
  in Highlands 3).

## 11. Tests

New `shared/plainsHighlands.test.ts` (helpers from `plainsForest.test.ts`):

- Maps: `forest3.portals` → `["forest2", "highlands1"]`; the three highlands' portals and ranges; `highlands3` has one
  portal; `recommendedLabel` "Lv. 18-21" etc.; the monsters per map, two easy to one hard.
- Ladder: levels deer 19 < boar 21 < hawk 23 < bull 26, touch and EXP rising; HP rising except the hawk (say why in
  the test name).
- Bull: winds up 600 ms without moving; then crosses 5 units in 450 ms along its lane; a fighter standing in the lane
  2 units ahead is hit once, a fighter 1 unit to the side of the lane isn't; a fighter who steps out during the wind-up
  isn't; the bull ends at the lane's end with `stunUntil` 600 ms ahead; a charge toward the map edge stops at the
  edge; `inMoveMark({ kind: "charge", … })` is a lane; its body doesn't hurt on touch mid-charge.
- Hawk: a perched hawk is hit by a swing; struck, it sets `aloftSince` on the next step; aloft, a swing in reach
  misses (a `miss`, no `hit`), Fan of Knives and an Arrow Rain volley over it don't hit, standing on it doesn't hurt;
  it circles within ORBIT_RADIUS ± 0.5 of its target; it dives when `nextMoveAt` passes: the ring at the target's
  spot, landing 950 ms later, hurting a fighter 0.8 from the ring's middle and not one 1.3 away; after landing a swing
  lands, for `lowMs`, and a hit then doesn't keep it down past `lowUntil`; then it takes off again; told to give up
  (target 9 units away for 5 s) it lands and perches; `outOfReach` with a rewound time: a swing whose rewind falls
  in the low window lands.
- Wire: `seenMonster` carries `aloftSince` and `lowUntil`; `filterStateFor` passes them through for a current phone.
- The Ruins: `highlands2.shut` at `BRANCH_GATE`; `portalAt("highlands2", BRANCH_GATE)` is null and standing there for
  5 s gives no `portal` event; `shutGateAt` finds it; `isPlainsMap("ruins")`, `isPlace("ruins")` false;
  `parseRoomPath("/rooms/ruins/1")` null; no tree within 2.2 of it (with the fixup).
- Quests: three a signpost, each after the one before, coins and counts rising.

Update:

- `shared/world.test.ts`: the `canTravel` table's field list; `forest3` ↔ `highlands1` and the highlands pairs;
  `pairs` +6 (22 → 28, or 26 → 32 after the Beaches).
- `convex/world.test.ts` `api.world.places` keys; `convex/plains.test.ts`: walk forest3 → highlands1 (at Lv. 18
  without the fixup; any level with it); claim `oh-deer` pays 35 coins and `questExp("oh-deer")`.
- `src/world/plains/worldMapLayout.test.ts`: the new spots, the locked spot and the roads fit the board and don't
  overlap; `WIDTH` 740.

## 12. Verify and hand test

- `node scripts/verify.mjs --dry-run`; the web half on CI; the iOS checks it lists, through the verify lock.
- Web check (extend the teleport check): a seeded Lv. 24 classed player opens the World map, scrolls to The
  Highlands, sees `world-map-spot-ruins` "Coming soon", taps it (notice, no dialog), teleports to The Highlands 2,
  and the field shows `plains-portal-ruins`.
- Hand test (the lessons' local room and Convex, web driven with keys): stand in a bull's lane and get run over; step
  out during the paw and dodge it; cross the lane mid-charge and get hit once; hit the bull in its winded 600 ms. Hit
  a perched hawk, watch it circle (swings whiff, no numbers), dodge a dive by walking out of the ring, then land hits
  in its low window; count how many swings a low window gives a Rogue and a Warrior. Stand on the Ruins gate for 5 s:
  nothing happens but the note. Screenshot each.
- Time a few kills of each monster against the model's kills a minute; note the hawk's real time a kill in DESIGN.md.

## 13. Docs when built

- `docs/plains/DESIGN.md`: "The Highlands 1 to 3 as built (round 11's PR 4)": maps, the monster table, gaits, the
  charge and the dive (state, out of reach, timings, marks), the pace table, quests, the Ruins gate and why it isn't a
  map, the World map, art and stand-ins, old apps, the hand test, schema: none.
- `docs/context/world.md` ("The Plains"): **The Highlands** (Lv. 18 to 27, after The Forest 3: deer, boars, hawks that
  dive and bulls that charge); **The Ruins** (a gate in The Highlands 2 that takes no one yet; three maps for Lv. 23
  to 32 later); under **Special move**, add the charge (runs over everyone in its lane) and the dive (out of reach
  while aloft, in reach for 3 s after landing); **Out of reach**: a hawk in the air: no attack or skill can hit it and
  it can't hurt you by touch.
- `changelog.d/feat-plains-highlands.md` (### Added).

## 14. Open questions

1. **How a hawk fight starts.** Monsters chase only once hit (`strike` sets `chasing`), and a hawk can't be hit in
   the air, so it must start on the ground. *Recommended: hawks perch and hop until hit, then take off* (as above).
   The alternative is hawks that hunt anyone within 5 units on their own, which would be the first monster that
   starts a fight.
2. **The low window and the dive cycle.** *Recommended: 3 s low out of a 5.15 s cycle* (two or three swings for most
   classes, five or six stabs for a Rogue). If staging shows it's tedious, lengthen `lowMs` to 3.5 s first.
3. **The bull's charge hits along the way, not just at the end** (unlike the snake's lunge). *Recommended: yes*: a
   5-unit charge that only hurts whoever stands at its far end would feel wrong; it hits each person once.
4. **The bull's winded 600 ms after a charge.** Not in Q83. *Recommended: keep it*: it rewards a dodge and reads as a
   heavy animal skidding to a stop.
5. **Ruins copy.** *Recommended:* gate label "The Ruins" / "Coming soon"; standing on it "The Ruins aren't open yet";
   World map spot "The Ruins" / "Coming soon" with a lock; notice "The Ruins aren't open yet."
6. **Ruins gate art.** Q80 says no art; *recommended: the existing portal, greyed, with a lock*. A ruined stone arch
   sprite would be the one exception if Daniel wants the gate to look like ruins.
7. **Quest coins above 30**: as the Beaches plan's open question 2 (Daniel's 5 Dec cap against #787's 35-40).
   *Recommended: follow #787's +5 a map* (35 to 55 here).
8. **Names** (taken by this plan): quests and spoils as in sections 3 and 7. *Recommended: keep*; they're data.

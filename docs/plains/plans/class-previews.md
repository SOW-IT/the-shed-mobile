# Plan: the Moves card in the Class tab (class previews)

**Built in #799** (6 Dec 2026). What the game does now is in `docs/plains/DESIGN.md`, "The Class tab's Moves card as
built". Where the build differs from this plan: the timeline module is `moveTimeline.ts` (macOS can't hold
`movePreview.ts` beside `MovePreview.tsx`), the preview draws at 22 px a unit, not 18, Arrow Rain holds for half the
charge to rain its four volleys, and the web check opens Josh and Wilfred.

## Decided (Daniel, 6 Dec 2026, grill round 2: Q97 to Q106)

These answers settle this plan's open questions; where they differ from "Open questions" below, this section wins. Q106: "just put them as drafts with implementation guide for other agent to use": this stays a plan for another agent to build.

- **Q102: yes to all of this plan's recommendations**: the Moves card goes under the class card; the stand-in fighter wears a plain default look with the class's Lv. 10 weapon; Arrow Rain's preview shows 4 volleys; no pausing needed off screen.

A plan only. Nothing here is built yet. It is written so another agent can build it without asking anything;
where something is still open it is listed under "Open questions" with a recommended answer.

- **Build on top of #787** (The Forest 2 and 3, `feat/plains-forest-2-3`): merge it first or stack on its branch.
  Files and functions below are cited as they stand on #787's head (`7a91ab41`). This plan touches no game rules, so
  it doesn't depend on the QoL fixup or the new maps, and can go before or after them (Q96 lists it as its own PR).
- One PR, app only (no Convex, no room). Branch `feat/plains-class-moves` from `origin/main`.

## 1. Decisions (round 12, 6 Dec 2026)

Daniel's brief (6 Dec 2026): "for the classes tab for the 4 classes, show animations or previews in the tab of the
skills and attacks." Grilled the same day; Daniel answered yes to every recommendation:

- **Q93, the Classes tab's moves:** ✅ Each class's tab gets a "Moves" card: the basic attack and its three skills,
  each a row with a small looping preview (a stand-in fighter hitting a practice snail, drawn with the game's own
  effect renderers so it always matches the field), the name, one line on what it does, and its rank-1 numbers.
- **Q94, playing them:** ✅ One preview plays at a time, cycling down the list; tapping a row plays that one. Reduce
  Motion shows a still frame.
- **Q95, who sees them:** ✅ Everyone, under Lv. 10 or already in another class, so they help you choose.
- **Q96, the split:** ✅ Two PRs: the Classes previews, and the QoL fixup (Q88 to Q92), which follows The Forest 2 and
  3 (both change quest EXP and the maps). Then the Beaches, then the Highlands.

## 2. What the code does today (on #787)

- **Where the tab lives**: the Garden and Café NPC shop (`src/world/Shop.tsx`), panel `Math.min(440, width - 28)`
  wide, portrait (the World screen, not the landscape field). `SHOP_TABS` (`src/world/shopTabs.ts`) gives every
  class NPC a `class` tab; `KEEPER_JOB`: `sijin` → mage, `josh` → archer, `wilfred` → rogue, `joshq` → warrior.
  Shop renders `<ClassTab keeper={keeper} balance={balance} onDone={onBought} />` for that tab.
- **`src/world/plains/ClassTab.tsx`**: a `SharpScrollView` with a class card (`JobBadge`, name, "Weapon: …",
  `JOB_DESCRIPTIONS[npcJob]`, testID `class-tab-<job>`), then one status card by `classNpcStatus`: `too-low`
  ("Come back at Lv. 10"), `offer` (Beat the Giant Snail, Accept), `accepted`, `ready` (Become a …), or
  `class-current` (your class, reset at Wilfred). It shows **no attacks or skills**. Styles: `card` (padding 12,
  radius 16, `glass.row`), `className`, `desc`, `detail`.
- **The numbers** (`shared/plainsJobs.ts`): `JOB_BASICS` (name, shape, `ms`, `hitAtMs`, `reach`, `share`),
  `JOB_SKILL_TABLE` (each skill's `name`, `blurb`, `charge`, cooldown, hits, damage, radius, reach, distance …),
  `skillsOfJob(job)` (the three skills in table order), `jobSkillNumbers(id, rank)` (the Skills card's numbers
  line), `JOBS[job].swingSpeed` (Rogue 1.3), `critChance`/`critMultiplier`.
- **Renderers we can reuse**:
  - `src/world/plains/ClassFx.tsx` exports `ArrowShot`, `ClawShot`, `ZoneFx`, `HealCharge`, `RainCharge`,
    `StompDust`, `RushAura`, `CleaveCharge`, `IronWallGlow`, `CritSpark`, `Weapon`, `Bow`, `bowTipReach`, `SHOT_MS`.
    (There is no `ShotFx`: arrows are `ArrowShot` via `PlainsView`'s `FlyingArrow`, claws are `ClawShot`.)
  - `src/world/plains/SkillFx.tsx` exports `SkillTrail` (dash, pierce, blink rings, dodge, rollshot, twinstab, rush
    trails), `ChargeGlow`, `PierceAim`, `PortalAura`, `PortalRing`, `CooldownPie`, `TRAIL_MS`.
  - `src/world/plains/classPoses.ts` `motionOf(fighter, now)`: the bow draw, the staff, the stab, the greatsword
    swing and stomp, from a fighter's `swingAt`, `cast`, `charging`, `charged`.
  - `src/world/plains/plainsCamera.ts`: `originCamera(width, height)` (scale fixed by height: 44 to 84 px a unit,
    too big for a thumbnail); the private `cameraOn(width, height, k, focus)` does the projection.
- **The fighter's art is private to `PlainsView.tsx`**: `FighterView` → `FighterArt` (memo, `sameFighterArt`), which
  uses `useState` for `deadAt` and the swing `anchor`, and the file-local helpers `HoldAvatar`, `swordPose`,
  `RAISED`, `CHOPPED`, `HIT_SHARE`, `swooshOf`, `sweepAim`, `sweepAngle`, `sweepSwooshOf`, `swooshPivot`, `Swoosh`,
  `SwooshSegment`, `Sword`, `SwordArt`, `bowAngle`, `screenAim`, `nearest`, `ROLL_*`, `STOMP_*`, `SPLIT_HOLD`,
  `STILL_HOLD`, `NO_TRANSFORM`, `HERE`, `SETTLED`, `artClock`, plus `thrustPose` (`./thrust`), `gearedLook`,
  `weaponLook` (`./gearLook`), `Avatar`, `useAvatarLayers`, `figureFor`, `bodyPoint` (`../Person`). It takes a
  `SeenFighter` (`shared/plainsRoom.ts`: position, heading, `walking`, `swingAt`, `guardUntil`, `portalSince`,
  `dead`, `cast`, `charging`, `charged`, `chargedRank`, `wallUntil`, plus `Profile`: name, look, gear, job).
  Monsters are drawn by the private `MonsterArt` (memo) and `MonsterView`; arrows by the private `FlyingArrow`.
- **Reduce Motion**: `useBatterySaver()` (`src/world/settings.ts`) is true when the World's motion setting is
  "saver", or "auto" with the system's Reduce Motion on. `SkillFx.tsx` and `FountainHp.tsx` read
  `useReducedMotion` directly.

## 3. Design

### 3.1 What the player sees

Below the class card, before the status card, a **Moves** card (testID `class-moves-<job>`):

```
Moves
┌────────────┐ Arcane Claw                       Basic attack
│  preview   │ A claw of arcane light at your locked or closest monster in reach.
└────────────┘ 85% damage, 4.5 units away, every 0.8 s
┌────────────┐ Twin Claw
│  (still)   │ Two quick claw swipes at your locked or closest monster in reach.
└────────────┘ 2 x 75% damage, 4.5 units away, 6 s cooldown
… Blink, Group Heal
```

- Each row: a preview box 112 x 72 pt on the left (rounded 12, `glass.rowPressed` behind a faint ground ellipse),
  then the name (`questTitle` style), a small "Basic attack" tag on the first row, the one line (`desc`) and the
  numbers (`detail`). The playing row gets a 2 pt `hud.accent` border on its box. On a 320 pt phone the panel is 292
  wide, the card body 268, leaving 146 for text: the lines wrap, which is fine.
- The whole row is a `TapBox` (`accessibilityRole="button"`, label "<name>. <one line>. <numbers>. Play preview",
  testID `class-move-<id>`, the basic's id is `basic`). Tapping plays that row from its start.
- Shown for every status and every player (Q95): under Lv. 10, at the offer, with a class already (looking at
  another trainer), and in your own class.

### 3.2 The copy (all 16 rows)

Skills take their name and `blurb` from `JOB_SKILL_TABLE` and their numbers from `jobSkillNumbers(id, 1)` (so they
always match the Skills card). Basics get a new `JOB_BASIC_BLURBS` and `basicNumbers(job)` in `shared/plainsJobs.ts`
(numbers derived from `JOB_BASICS` and `JOBS`, never typed in):

| Class | Move | One line | Rank-1 numbers |
| --- | --- | --- | --- |
| Mage | Arcane Claw (basic) | A claw of arcane light at your locked or closest monster in reach. | 85% damage, 4.5 units away, every 0.8 s |
| Mage | Twin Claw | Two quick claw swipes at your locked or closest monster in reach. | 2 x 75% damage, 4.5 units away, 6 s cooldown |
| Mage | Blink | Vanish and reappear a short way off, the way the stick points or you face. | 3.5 units, 8 s cooldown |
| Mage | Group Heal | Hold to grow a healing circle, let go to heal you and everyone else inside it. | Heals up to 20 HP in 2.5 units, 15 s cooldown |
| Archer | Arrow (basic) | An arrow at your locked or closest monster in reach, or straight ahead when none is. | 90% damage, 5.5 units away, every 1 s |
| Archer | Double Shot | Two arrows in quick succession at your locked or closest monster in reach, or straight ahead when none is. | 2 x 70% damage, 5.5 units away, 6 s cooldown |
| Archer | Roll Shot | Roll backwards out of trouble while loosing an arrow at your target, or straight ahead. | 90% damage, 5.5 units away, 8 s cooldown |
| Archer | Arrow Rain | Hold to aim a volley, let go to rain arrows on the spot: the longer the hold, the longer the rain. | 40% damage a volley, up to 6, 5.5 units away, 14 s cooldown |
| Rogue | Stab (basic) | A quick stab at the monster in front of you; some land as critical hits. | 100% damage, 15% critical hits for 150%, every 0.55 s |
| Rogue | Twin Stab | Hold briefly, let go to lunge into the first monster in your way and stab it twice. | 2 x 90% damage, 8 s cooldown |
| Rogue | Dodge | A quick sidestep that nothing can touch for a moment. | 0.4 s untouchable, 2 s cooldown |
| Rogue | Fan of Knives | Throw knives all around you, hitting every monster close by. | 80% damage in 2.2 units, 9 s cooldown |
| Warrior | Greatsword arc (basic) | A wide greatsword swing that hits every monster in the arc in front of you. | 150% damage, 2 units, every 1.1 s |
| Warrior | Cleave | Hold to widen a great swing in front of you, let go to hit everything in it. | Up to 220% damage, 10 s cooldown |
| Warrior | Charge | Rush ahead into the first monster in your way, knocking it and those beside it back. | 150% damage, 9 s cooldown |
| Warrior | Iron Wall | Brace yourself: take less damage for a while. | 30% less damage for 6 s, 20 s cooldown |

`basicNumbers(job)`: `${pct(share)} damage, ${reach} units away` for ranged, `${pct(share)} damage, ${critChance}%
critical hits for ${critMultiplier}%` for the stab, `${pct(share)} damage, ${reach} units` for the arc, then `, every
${round(ms / swingSpeed) / 1000} s` (Rogue 715 / 1.3 = 550 ms → "0.55 s"). The skill numbers above are what
`jobSkillNumbers(id, 1)` prints on #787 (checked by running it).

### 3.3 The preview

`src/world/plains/MovePreview.tsx` draws one move at one moment:

- **Camera**: export `fixedCamera(width, height, k, focus)` from `plainsCamera.ts` (wrapping `cameraOn`). Preview
  scale `PREVIEW_K = 18` px a unit at 112 x 72: about 6.2 units across and 6.4 deep. The fighter stands at
  (-1.8, 0.3) facing right (heading π/2); the snail at (+1.2, 0.3) for melee moves and (+2.4, 0.3) for ranged ones
  (closer than the real 4.5 and 5.5 reach so both fit; the numbers line gives the real reach).
- **Stand-in fighter**: a `SeenFighter` built by the timeline (3.4) with `job` = the tab's class, `gear` =
  `{ sword: classWeaponOf(job) }` (the class's Lv. 10 weapon, so the bow, staff, dagger or greatsword shows, via
  `weaponLook`), and a fixed stand-in look: the World's default look, or a look per trainer (open question 2). Drawn
  by the extracted `FighterArt` (3.5) at `fighter.x/z`.
- **Practice snail**: the green snail (`MONSTER_ART["green-snail"]`) drawn by the extracted `MonsterArt` with `hit`
  true for 160 ms after each hit and a small knockback slide from the timeline; it never dies and shows no HP bar
  or damage numbers (the row's numbers do that job).
- **Effects** through the field's own renderers, so the preview always matches the field:
  - claws: `ClawShot` (Twin Claw's second one `crossed`);
  - arrows: the extracted `FlyingArrow` (it starts the arrow at the bow tip with `bowTipReach`);
  - zones: `ZoneFx` (groupheal, arrowrain, fanofknives; cleave in the ground layer, as `Scene` does);
  - trails: `SkillTrail` (blink rings, dodge, rollshot, twinstab, rush);
  - charges and auras come from `FighterArt` itself (`HealCharge`, `CleaveCharge`, `ChargeGlow`, `PierceAim` (drawn
    because the preview passes `name={null}`, like your own fighter), `RushAura`, `IronWallGlow`, `StompDust`);
  - crits: `CritSpark` over the snail for the Rogue's second stab each loop.
- **Clipping**: the box is a `View` with `overflow: "hidden"`; z-order by `depthOf` as in `Scene`.

### 3.4 The timeline (pure, testable)

`src/world/plains/movePreview.ts`, no React:

```ts
export type MoveId = "basic" | JobSkillId;
export const movesOf = (job: Job): MoveId[] => ["basic", ...skillsOfJob(job)];
export const PREVIEW_REST_MS = 500;           // still time after each move before the next row plays
export const previewLoopMs = (job: Job, move: MoveId): number;   // lead-in 300 ms + the move + recover, see table
export type PreviewFrame = {
  fighter: SeenFighter;                       // x, z, heading, swingAt / cast / charging / charged / chargedRank / wallUntil
  snail: { x: number; z: number; hitAt: number };
  effects: Effect[];                          // the same Effect shapes usePlainsRoom makes (shot, zone, trail), ids fixed per move
  crits: { x: number; z: number; at: number }[];
};
export const previewFrame = (job: Job, move: MoveId, t: number): PreviewFrame;   // t in 0..previewLoopMs
export const stillAt = (job: Job, move: MoveId): number;   // the frame Reduce Motion shows: the first hit
```

Times come from the same tables the room uses (never typed twice): `JOB_BASICS[job].ms / swingSpeedOf(job)` and
`hitAtMs(job)`, `jobSkillRow(id).hitsAtMs`, `lastsMs`, `fullMs`, `moveMs`, `jobDistance(id, 1)`, `rainVolley(1,
fullMs)`, `cleaveArea(1, fullMs)`, `healCircle(1, fullMs)`, `ironWallOf(1)`. The move starts at `LEAD_MS = 300`.

| Move | What the loop shows | Loop |
| --- | --- | --- |
| Arcane Claw | staff cast (`swingAt` = 300), claw lands on the snail at 300 + 350 | ~1.6 s |
| Twin Claw | `cast` twinclaw at 300, claws at +200 and +420 (second crossed) | ~1.8 s |
| Blink | `cast` blink; the fighter jumps 3.5 units scaled to fit (2.5 in the box) at once; blink trail rings at both ends | ~1.6 s |
| Group Heal | `charging` from 300 for `fullMs` 1.5 s (`HealCharge` grows), release: `zone` groupheal at the fighter, a "+20" heal text is not drawn | ~2.8 s |
| Arrow | bow draw (`swingAt`), arrow flies at +500 for `ARROW_FLIGHT_MS` 160 (`fieldEffects.ts`) | ~1.8 s |
| Double Shot | `cast` doubleshot, arrows at +250 and +450 | ~1.8 s |
| Roll Shot | `cast` rollshot (roll back 2.5, scaled to 1.8), arrow at +200, rollshot trail | ~1.6 s |
| Arrow Rain | `charging` + `charged: "arrowrain"` for 1.5 s (bow to the sky, `RainCharge` on the snail), release: `zone` arrowrain on the snail, 6 volleys every 400 ms | ~5 s (trim to 4 volleys, open question 3) |
| Stab | two stabs back to back (`swingAt` at 300 and 850), the second a crit (`CritSpark`) | ~1.7 s |
| Twin Stab | `charging` + `charged: "twinstab"` for 350 ms (`PierceAim`), release: lunge to the snail in 200 ms, stabs on arrival and 150 ms later, twinstab trail | ~1.8 s |
| Dodge | `cast` dodge: 1.8 units sideways in 150 ms, dodge trail; the snail's touch passes through (just the fighter sliding out) | ~1.4 s |
| Fan of Knives | `cast` fanofknives, `zone` at the fighter radius 2.2 at +150, snail flashes | ~1.4 s |
| Greatsword arc | `swingAt` (the big swing and swoosh), hit at +500 | ~1.8 s |
| Cleave | `charging` + `charged: "cleave"` for 1.2 s (`CleaveCharge` widens), release: `cast` cleave (stomp, shockwave), hit at +150 | ~2.6 s |
| Charge | `cast` rush: 1.2 units in 400 ms with `RushAura` and the rush trail, the snail knocked back 1.6 (scaled to 1.0) | ~1.8 s |
| Iron Wall | `cast` ironwall, `wallUntil` = cast + 6 s shown for 1.5 s (`IronWallGlow`) | ~2.0 s |

Every loop ends with the fighter back at its start (a move that moved it eases back during the rest), so loops join
without a jump. Distances inside the box are scaled by `PREVIEW_DISTANCE_SCALE = 0.7`; the text gives the real ones.

### 3.5 What to extract from PlainsView

Move without changing behaviour (a pure move; `PlainsView` imports them back):

- `src/world/plains/FighterArt.tsx`: `FighterArt`, `FighterArtProps`, `artClock`, `sameFighterArt`, `HoldAvatar`,
  `swordPose`, `RAISED`, `CHOPPED`, `HIT_SHARE`, `swooshOf`, `sweepAim`, `sweepAngle`, `sweepSwooshOf`,
  `swooshPivot`, `Swoosh`, `SwooshSegment`, `Sword`, `SwordArt`, `bowAngle`, `screenAim`, `nearest`, the `ROLL_*`
  and `STOMP_*` constants, `SPLIT_HOLD`, `STILL_HOLD`, `NO_TRANSFORM`, `HERE`, `SETTLED`, and the styles they use
  (`origin`, `fighterTag`, `fighterName`, the swoosh styles). Export `FighterArt`, `FighterView`, `FighterArtProps`,
  `HERE`. Add one prop, `bare?: boolean`, that leaves out the name tag and class badge (`FighterArt` draws them
  whenever `name || fighter.job`, and the stand-in has a job); the field never passes it.
- `src/world/plains/MonsterArt.tsx`: `MonsterArt` and its styles (`stompRing`, `stompFill`, the HP track styles).
  `MonsterView` can stay in `PlainsView`.
- `src/world/plains/FlyingArrow.tsx`: `FlyingArrow`, `LOOSED`.
- Keep `PlainsView.tsx`'s style of one long file for the rest. Run the existing tests (`classPoses.test.ts`,
  `lean.test.ts`, `plainsCamera.test.ts`) and a quick look at the field on web: no pixel should change.

### 3.6 One clock, one row at a time

`src/world/plains/MovesCard.tsx` (used by `ClassTab`):

- State: `playing` (row index), `startedAt` (ms). One `requestAnimationFrame` loop in `usePreviewClock(running)`
  that sets `now` in 50 ms steps (`Math.floor(t / 50) * 50`, 20 frames a second, as `stepped` does in the field), so
  React renders the playing row at most 20 times a second.
- Only the playing row gets `t = now - startedAt`; the other rows render their still frame (`stillAt`) once and are
  memoised (`memo` on `MoveRow` with `t` as a prop that doesn't change).
- When `t > previewLoopMs + PREVIEW_REST_MS`, move to the next row (`(playing + 1) % 4`) and restart. Tapping a row
  sets `playing` to it and `startedAt` to now; cycling carries on from there.
- Stops when: `useBatterySaver()` is true (every row shows its still frame and the clock never starts), the shop is
  closed or another tab is shown (the card unmounts), the app goes to the background (`AppState` not "active"), or
  the card is scrolled out of view (optional; open question 4).
- Pure helpers for the cycling go in `movePreview.ts` too: `nextPlaying(job, playing, startedAt, now)` returns the
  row and start to show, so the cycle is unit-tested without React.

Performance budget: one animated row (a fighter is about 30 Views with the split hold; plus at most a few effect
Views), at 20 fps, inside a scroll view, on the World screen. The field draws several fighters at 60 fps, so this is
well under it. Measure on the iOS Simulator with the Perf Monitor: the JS frame rate in the Shop should stay at 60
while a preview plays.

## 4. Older apps

App only. Older apps keep today's Class tab. No schema, no Convex, no room.

## 5. Tests

- `src/world/plains/movePreview.test.ts`:
  - `movesOf(job)` is basic + the class's three skills in `skillsOfJob` order, for all four classes (16 rows).
  - For each move, the hit times in the timeline equal the tables': e.g. Arcane Claw's snail `hitAt` is LEAD + 350;
    Twin Claw's two claw effects at LEAD + 200 and LEAD + 420; Twin Stab's charge lasts `minHoldMs` 350; Cleave's
    hold is `fullMs` 1,200; Arrow Rain's zone `lasts` is `rainVolley(1, fullMs).lastsMs` (or the trimmed value).
  - Every loop starts and ends with the fighter at its start spot (to 0.01) and the snail back home.
  - `stillAt` is inside the loop and shows the move (a frame where an effect or a `cast`/`swingAt` is live).
  - `nextPlaying`: cycles 0 → 1 → 2 → 3 → 0 after each loop plus `PREVIEW_REST_MS`; a tap restarts the tapped row.
  - Nothing in a frame lies outside the box (project with `fixedCamera(112, 72, PREVIEW_K, focus)` and check the
    fighter's foot and the snail are inside).
- `shared/plainsJobs.test.ts`: `basicNumbers` for the four classes equals the table in 3.2; every job has a
  `JOB_BASIC_BLURBS` line.
- `src/world/plains/plainsCamera.test.ts`: `fixedCamera` projects its focus to the box's middle.
- Existing tests unchanged; coverage thresholds hold (`npm run test:coverage`).

## 6. Verify

- `node scripts/verify.mjs --dry-run`. Web half on CI.
- Add a web check `scripts/verify/checks/plains-class-moves.web.mjs` (copy `farm-help-notices.web.mjs`'s way of
  opening Josh's shop, then `world-shop-tab-class`): `class-moves-archer` shows four rows (`class-move-basic`,
  `class-move-doubleshot`, `class-move-rollshot`, `class-move-arrowrain`); tap `class-move-rollshot` and screenshot
  twice 600 ms apart (the preview moved); register it under `world.checks` in `scripts/verify/feature-map.json`.
  Seeded people only in screenshots.
- iOS (through `~/agent-ops/verify-lock.sh`, only the checks the dry run lists) and a hand pass on a throwaway
  simulator: open all four trainers (Josh and Wilfred in the Garden, Sijin and Josh Quek in the Café) as a Lv. 3
  player, a Lv. 12 beginner and a classed player; screenshot each Moves card with a preview mid-move; turn on Reduce
  Motion (Settings → Accessibility → Motion) and confirm still frames; watch the Perf Monitor while a preview plays.
- Before/after screenshots of the Class tab on iOS and web for the PR body and the Netlify explainer.

## 7. Art

None new. If the stand-in look needs work, sketch keyframes with `~/agent-ops/agy-do.sh read` against screenshots
(as the skill-feel PR did), never new image files.

## 8. Docs when built

- `docs/plains/DESIGN.md`: "The Class tab's Moves card as built (round 12)": the rows and copy, the preview (camera,
  stand-in, snail, renderers), the one-clock rule, Reduce Motion, what moved out of `PlainsView`.
- `docs/context/world.md` ("The Plains"): add **Moves card**: the Class tab's list of a class's basic attack and
  three skills, each with a looping preview, its line and its rank-1 numbers.
- `changelog.d/feat-plains-class-moves.md` (### Added).

## 9. Open questions

1. **Where the card goes in the tab.** *Recommended: right under the class card, above the quest or status card*,
   so it's the first thing after the description at every status.
2. **Whose look the stand-in fighter wears.** *Recommended: a plain default look with the class's Lv. 10 weapon*,
   the same for everyone; using the trainer's own look (Josh, Sijin…) is cute but makes four different people
   demonstrate.
3. **Arrow Rain's length.** Six volleys take about 5 s. *Recommended: show four volleys* (about 3.8 s) and keep the
   numbers line's "up to 6".
4. **Pause off-screen.** The four rows fit on most phones; on a small phone the last row scrolls. *Recommended:
   don't bother* (only one row ever animates).

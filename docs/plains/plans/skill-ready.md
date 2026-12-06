# Plan: skill slots fade while cooling down and light up when ready

## Decided (Daniel, 6 Dec 2026, grill round 2: Q97 to Q106)

These answers settle this plan's open questions; where they differ from "Open questions" below, this section wins. Q106: "just put them as drafts with implementation guide for other agent to use": this stays a plan for another agent to build.

- **Q100: yes to all of this plan's recommendations**: keep the dark sweep without the number, fade the button while cooling, a 450 ms gold flash with a halo when ready, the potion slot fades during its gap with no flash, the World's own Motion setting quiets the flash, no haptic.

A plan only. Nothing here is built. It is written so an agent who has never seen this conversation can build it
without asking. Where it says "Daniel's answer", that is settled; everything under "Open questions" is a
recommendation waiting for him.

**Prerequisites:** none. Written against `main` at 2.16.3 (`9c8152fd`). App-only: no Convex, room or schema change.
#787 (The Forest 2 and 3) edits `PlainsView.tsx` but not the skill rings; if it merges first, re-check line numbers.

## Daniel's words

6 Dec 2026: "for the skills, don't add numbers in the middle that show the cooldown but just make an animation when
it becomes ready, it lights up and becomes faded when on cooldown".

## What's there today

- **The four skill rings** (`src/world/plains/PlainsView.tsx`, lines 645 to 678): `SKILL_RINGS.map` draws each slot as
  a `GestureDetector` round a `skillBox` (54 pt, `SKILL_BOX_SIZE`) holding a `skillRing` (50 pt, `SKILL_RING_SIZE`,
  1.5 pt `colours.ring` border on `colours.well`). Inside: the skill's Ionicon (22 pt, `SKILL_ICON_SIZE`,
  `SKILL_ICONS` from `skillIcons.ts`), then `<SkillCooldown>`, then on the web the key (Q, E, R, F) in a pill at the
  top-left corner (`skillKeyCorner`). A held charge skill thickens the border to `hud.accent` (`skillRingHeld`).
  Sizes and spots are in `hudLayout.ts`; the HUD editor (`HudEditor.tsx`) draws its own copies of the rings, with no
  cooldown.
- **The cooldown** (`PlainsView.tsx` line 795, `SkillCooldown`): reads, through `useFrame`, the skill's level
  (`castLevelOf`) and the time left, `readyAt[skill] − now`, rounded up to 50 ms steps (`COOLDOWN_STEP_MS`), so it
  re-renders at most 20 times a second while cooling. While anything is left it draws
  `CooldownPie` (`SkillFx.tsx` line 209): a dark sweep (`colours.cooldown`, `rgba(16, 28, 24, 0.62)`) over the
  share left of `castCooldownOf(skill, level)`, and **the seconds left as a number in the middle**
  (`styles.seconds`, 13 pt, weight 900). That number is what Daniel wants gone.
- **Where `readyAt` comes from** (`usePlainsRoom.ts`, `SkillsView.readyAt`, line 102): set on the phone when a cast is
  sent (line 564) or a charge is released (line 536) to `now + castCooldownOf(skill, level)`; set back to 0 when the
  room answers with a `fizzle` (line 306, the cooldown is refunded); cleared on reconnect (line 777). Class skills
  and beginner skills go through the same path.
- **Accessibility**: each ring is a button labelled with the skill's name (`castName`) or "Empty skill slot", with a
  hint for charge skills. Nothing says whether it's ready.
- **The potion slot** (line 629) has no number; while the 0.5 s drink gap runs its border goes to `colours.well`
  (`potionWait`).
- **Reduce Motion** in the Plains: `SkillFx.tsx` and `FountainHp.tsx` read `useReducedMotion()` from
  `react-native-reanimated` and drop moving parts (the portal aura's sparks, for example). The World also has its own
  Motion setting (`useBatterySaver` in `src/world/settings.ts`).

## Decisions

### While cooling: faded, no number

- **Remove the number.** `CooldownPie` loses its `seconds` prop and `styles.seconds`.
- **Fade the skill**: the icon goes to **35% opacity** and the ring's border to `colours.well` (as the potion slot's
  `potionWait` does), eased over 120 ms when the cooldown starts.
- **Keep the sweep** (`CooldownPie` without the number), drawn under the faded icon. It's the only way left to see
  how long is left, it isn't a number, and it reads at a glance. (Open question 1.)
- The web key pill stays at full strength, so you can still read which key is which.

### When it becomes ready: it lights up

A short flash, about **450 ms**, the moment `readyAt` passes:

| Time | Icon | Ring border | Halo |
| --- | --- | --- | --- |
| 0 ms | opacity jumps 0.35 → 1, scale 1 → 1.18 | light gold, 2.5 pt | a ring the size of the skill ring, light gold, opacity 0.9 |
| 0 to 150 ms | scale holds at 1.18 | gold | grows to 1.15× |
| 150 to 450 ms | scale eases back to 1 | eases back to `colours.ring`, 1.5 pt | grows to 1.45× and fades to 0 |

"Light gold" is a new plains palette colour, `skillReady: "#FFE08A"` (`src/world/palette.ts`, `plains`), brighter
than `hud.accent` (`#C9603A`, the orange a held charge ring uses), so ready and held don't look alike. Ease out
(`Easing.out(Easing.quad)`). The halo sits behind the ring (`pointerEvents="none"`, absolutely placed in the
`skillBox`, which has room since it's 4 pt bigger and doesn't clip), so it never covers the icon or the key pill.

- **When it flashes:** only when a slot goes from cooling to ready while the field is showing. Not on mount, not
  when the HUD editor changes which skill a slot holds, not for an empty slot. A **fizzle refund** (the room refused
  the cast, `readyAt` set to 0) flashes too: the skill is ready again, and saying so is right. A cooldown cleared by a
  **reconnect** doesn't flash (the flash would play for every cooling ring at once behind the "Reconnecting" state).
- **Every slot, every skill**: the four rings, Beginner skills (Heavy attack, Dash, Pierce) and every class skill
  (`CastSkill` covers both). Dodge's 2 s cooldown means a Rogue who spams it sees the flash every 2 s; at 450 ms it
  doesn't overlap itself.
- **While a charge is held** the ring keeps its held look (`skillRingHeld`); a charge skill can't be cooling and held
  at once, so nothing clashes.

### Reduce Motion

With Reduce Motion on (`useReducedMotion()`, as the rest of the Plains HUD): no scale and no halo. The fade still
happens but instantly, and "lights up" becomes the border turning light gold for 300 ms and back, with no movement.

### VoiceOver and the web's screen reader

The ring's label says the state: **"Heavy attack, ready"** or **"Heavy attack, cooling down"** (`castName(skill)`
plus the state). Empty slots stay "Empty skill slot". The ring stays activatable while cooling (a press then does
nothing, as now); don't mark it disabled. On the web this becomes `aria-label` (react-native-web passes
`accessibilityLabel` through); don't use `accessibilityState`, which react-native-web drops (use `aria-*` if a state
is ever needed). No spoken announcement when a skill becomes ready: four rings on short cooldowns would talk over
the fight.

### The potion slot

Unchanged apart from following the fade: while the 0.5 s drink gap runs, its icon fades to 35% as the skill icons
do (today only its border dulls). No ready flash: it's every half second while drinking and nobody waits on it.
(Open question 3.)

## Implementation

1. **A pure helper**, new `src/world/plains/skillReady.ts`, so the rules are tested without Reanimated:

   ```ts
   export const FLASH_MS = 450;
   export const STILL_FLASH_MS = 300;
   export const COOLING_ICON_OPACITY = 0.35;
   /** Time left on a skill's cooldown, in COOLDOWN_STEP_MS steps (moved here from PlainsView). */
   export const cooldownLeft = (readyAt: number | undefined, now: number, step = 50) => Math.max(0, Math.ceil(((readyAt ?? 0) - now) / step) * step);
   /** Whether a slot should flash: it was cooling, isn't now, and the change wasn't a reconnect. */
   export const flashes = (was: boolean, now: boolean, reconnected: boolean) => was && !now && !reconnected;
   /** The flash at share t (0 to 1) of FLASH_MS: icon scale, halo scale, halo opacity, border width. */
   export const flashAt = (t: number) => { … };
   ```

   `flashAt` returns the numbers in the table above, so the Reanimated worklet and a test read the same curve
   (mark it `"worklet"` or copy the numbers into the worklet; a worklet can call a plain function only if it is a
   worklet too).

2. **`SkillFx.tsx`, `CooldownPie`**: drop `seconds` and `styles.seconds`. Its `testID` stays
   `plains-skill-cooldown`.

3. **`PlainsView.tsx`**: replace `SkillCooldown` (line 795) with `SkillFace`, which draws the icon too, so the
   fade and flash own the whole inside of the ring:

   ```tsx
   const SkillFace = ({ skill, frames, still }: { skill: CastSkill; frames: Frames<FieldView>; still: boolean }) => {
     const level = useFrame(frames, …castLevelOf…);
     const left = useFrame(frames, (view) => (view ? cooldownLeft(view.skills.readyAt[skill], view.now) : 0));
     const cooling = level >= 1 && left > 0;
     // the flash: a shared value from 0 to 1, started from an effect when `cooling` goes true → false
     …
   };
   ```

   - The ring keeps rendering `left` in 50 ms steps for the sweep (as today); split the sweep into its own
     component if a profile shows the icon re-rendering with it. The fade and flash only depend on `cooling`, a
     boolean, so they change twice a cooldown.
   - Start the flash in a `useEffect` on `cooling`: keep the last value in a ref; when it goes from true to false
     and the slot's skill hasn't changed since (compare a ref of the skill id) and no reconnect happened, set the
     shared value to 0 and `withTiming(1, { duration: FLASH_MS, easing: Easing.out(Easing.quad) })`. To know about a
     reconnect, add a counter to `SkillsView` (`usePlainsRoom.ts`, e.g. `joins: number`) that goes up where
     `readyAt = {}` is cleared on a new connection (line 777); `SkillFace` passes `reconnected = joins !== lastJoins`
     to `flashes`.
     `cancelAnimation` on unmount.
   - `useAnimatedStyle` for the icon (`opacity`, `transform: [{ scale }]`), the halo (`transform: [{ scale }]`,
     `opacity`) and the border colour and width (interpolate `colours.ring` ↔ `colours.skillReady` with `interpolateColor`).
     The fade between faded and full uses `withTiming(…, { duration: 120 })`.
   - `still` comes from `useReducedMotion()` once in `PlainsView` and is passed down. With `still`: icon opacity set
     directly, no scale, no halo, the border gold for `STILL_FLASH_MS` then back.
   - The ring's `accessibilityLabel` becomes `` skill ? `${castName(skill)}, ${cooling ? "cooling down" : "ready"}` : "Empty skill slot" ``.
     `cooling` has to reach the ring, which is rendered by the map in `PlainsView`, not by `SkillFace`: read it with a
     `useFrame` boolean per slot there, or move the whole ring (box, gesture child, label) into a `SkillRing`
     component that owns both. The second is cleaner.
   - Imports: `Reanimated, { useSharedValue, useAnimatedStyle, withTiming, withSequence, Easing, interpolateColor,
     cancelAnimation, useReducedMotion }` from `react-native-reanimated` (already a dependency; used in
     `src/world/mahjong/Motion.tsx`, `TurnRing.tsx`, `WorldScreen.tsx`). No new dependency, no native change.

4. **The potion slot** (line 629): wrap `PotionIcon` in a view with opacity `COOLING_ICON_OPACITY` while
   `!drinkReady`; keep `potionWait`.

5. **Nothing else**: the room, Convex, `usePlainsRoom.ts` (except the optional reconnect counter), the HUD editor and
   the Skills card don't change. Old apps are untouched; this is a phone-only look.

### Tests

- `src/world/plains/skillReady.test.ts`: `cooldownLeft` (undefined → 0, past → 0, 1,234 ms left → 1,250, exact steps);
  `flashes` (cooling → ready flashes; ready → ready, ready → cooling, and a reconnect don't); `flashAt` at 0, 150 and
  450 ms gives the table's numbers, ends at rest (icon scale 1, halo opacity 0) and never scales the icon below 1.
- If `SkillRing` becomes its own component, a render test (the repo's React Native testing setup, if any; otherwise
  skip) that the label reads "ready" and "cooling down" from a fake frame.
- Run `npm run typecheck`, `npx eslint . --max-warnings 0`, `npx knip`, `npm run test:coverage`.

### Verify, screenshots and hand-test

- `node scripts/verify.mjs --dry-run`. `plains-class-hud` (web) reads the HUD editor's ring labels (`plains-hud-slot-n`)
  with a `/Double Shot/` match, so the field rings' new labels don't affect it.
- Hand-test with a private local Convex and a local room (AGENT-LESSONS: wrangler dev, `EXPO_PUBLIC_PLAINS_ROOM_URL`;
  verify runs no room, so this can't be a verify check). On the web, drive with keys (Q, E, R, F) as a Beginner with
  Heavy attack and Dash learned, and as a classed Archer:
  - **Before** (on `main`) and **after** screenshots of a ring mid-cooldown: before shows the number; after shows the
    faded icon and sweep, no number.
  - The flash: a screenshot about 100 ms after a cooldown ends (halo out, gold border) and one at rest; or a short
    screen recording of a Dash (cooldown 10/8/6 s) ending. Seeded names only.
  - Reduce Motion: on the iOS Simulator (Settings → Accessibility → Motion → Reduce Motion, through
    `~/agent-ops/verify-lock.sh`), the ring turns gold and back with no halo.
  - VoiceOver on the Simulator (or the web's accessibility tree): the ring reads "Dash, cooling down", then "Dash,
    ready".
  - A fizzle: cast Twin Claw with nothing in reach as a Mage, or a skill the room refuses, and see the ring come back
    with a flash; disconnect the room mid-cooldown and see no flash on reconnect.
  - Frame rate: with four skills cooling at once, the field shouldn't drop frames (the flash runs on the UI thread).

### Docs when built

- `docs/plains/DESIGN.md`: a "Skill rings fade and light up as built" section with Daniel's words and date, the
  table, Reduce Motion and the labels; and change "Each ring shows its skill and a cooldown sweep with the seconds
  left" in "PR 7: Skills as built" to point at it.
- `docs/context/world.md`, **Skill slot**: add "A slot fades while its skill cools down and lights up when it's ready
  again; there's no countdown number."
- `changelog.d/<branch>.md` (### Changed): skill slots fade while cooling and light up when ready, instead of
  showing the seconds left.

## Open questions (with recommendations)

1. **Keep the dark sweep while cooling, or only the fade?** *Recommended: keep it* (without the number). Daniel asked
   for no number and a fade; the sweep is the one cue of how long is left, and dropping it would leave a faded ring
   with no idea whether it's 1 s or 15 s away. If he wants it gone, delete `CooldownPie` from the ring and nothing
   else changes.
2. **How bright is "lights up"?** *Recommended: the 450 ms gold flash above.* A softer option is the border and icon
   only (no halo); a stronger one adds a second, later halo. The numbers are in `skillReady.ts`, easy to tune on
   staging.
3. **The potion slot**: fade during the 0.5 s gap but no flash? *Recommended: yes.*
4. **Should the World's own Motion setting ("saver") also quiet the flash**, as it does elsewhere in the World
   (`useBatterySaver`)? *Recommended: yes*: use `useBatterySaver()` in place of `useReducedMotion()` for this flash
   (it already includes the system Reduce Motion when the setting is on "auto"), and leave the other Plains effects
   as they are.
5. **A haptic tick when a skill is ready?** *Recommended: no.* Not asked for, and four rings would buzz constantly.

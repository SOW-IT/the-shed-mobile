# Next work: implementation guide

Written 8 Dec 2026 against `main` at `4af7237f` (release 2.17.40). If you are
the agent picking this up, this file and the repo are all you need: every
decision Daniel made, every number already chosen, the numbers you must tune
yourself and how, the code to change, the PR split, and the traps this repo
has already hit. Read it top to bottom once before starting any item.

Where this guide and the code disagree, the code on `main` wins for "what
exists", and this guide wins for "what Daniel decided". Where a later Daniel
message disagrees with this guide, the later message wins.

## Contents

1. Where things stand (open PRs, what is already shipped)
2. How to work (process rules)
3. Traps already hit in this repo
4. Work item 1: mobile performance
5. Decisions record for the Ruins, the Outpost and the Mountains (verbatim)
6. Work item 2a: The Ruins 1 to 3 and the Golem King
7. Work item 2b: The Outpost, Daniel Kim's shop, the Lv. 30 gear move, Elixirs
8. Work item 2c: Obsidian and Dragonscale armour, Lv. 40 and 50 weapons
9. Work item 3: The Mountains 1 to 3 and the Great Yeti
10. Open items, not decided yet

## 1. Where things stand

### Open PRs (checked 8 Dec 2026)

| PR | What | State | What it means for you |
|---|---|---|---|
| #861 `balance/level-cap-50-gap` | `MAX_LEVEL` 30 to 50, level gap -5% dealt per level (floor 40%), +8% taken; monster HP retune (slime 220, monkey 370, bull 970); `PACED_UNTIL = 30` in `shared/plainsPace.test.ts` | Merged 9 Dec (2.17.42) | **Items 2a, 2c and 3 build on it.** Wait for it to merge (or ask the orchestrator to merge it), then branch from `main`. Do not copy its changes into your branch. |
| #857 `feat/plains-ultimates` | One Ultimate per class, meter, `UltimateButton.tsx` | Open, ready | Touches `shared/plains.ts`, `shared/plainsRoom.ts`, `PlainsView.tsx`. Independent of your work, but expect merge conflicts: when it lands, `git merge origin/main` (never rebase) and re-run the tests. Line numbers below move by a few hundred in `shared/plains.ts` once it lands: search by symbol. |
| #853 `feat/web-keyboard-shortcuts` | Web keys (Enter, M, B, K, J, C, Esc, ?) | Open, ready | Touches `PlainsView.tsx` and `WorldScreen.tsx`. Same as above: merge `main` in when it lands. If you add a shop in a field, the Esc and "busy overlay" lists in `src/world/webKeys.ts` / `useWebShortcuts.ts` must count it. |
| #863 `balance/faster-levelling` | Faster levelling (Daniel, 9 Dec): EXP bars to Lv. 30 are 20% smaller (`LEVEL_10_BAR` 2,130 x `BAR_CUT` 0.8 = 1,704), and from Lv. 30 the bar grows 1.09 a level (`TOP_GROWTH`) instead of 1.12. Lv. 1 to 30 hunts about 20% faster, Lv. 30 to 50 about 15 hours on the plan below (was 25). Quest and class quest EXP unchanged (Daniel: "keep today's quest exp numbers"): they read `questBar`, the bar before the cut | Open | **Every minute and hour in this guide is on its curve.** Branch from `main` after it merges. Monster EXP and HP are unchanged, so the monster tables below stand. |
| #862 `docs/plains-next-work-guide` | This guide | Draft | Docs only. |

### Already shipped, do not redo

| Decision | Where it is |
|---|---|
| Weapon tier spread (Lv. 10 24-30, Lv. 20 33-40, Lv. 30 44-52) | #855, merged. `GEAR` in `shared/plainsGear.ts`; DESIGN.md "Class weapon tier spread" |
| Quest rewards and spoils by region (`SPOIL_PRICE` already has `ruins: 2, mountains: 2`) | #858 then #860, merged. DESIGN.md "Quest coins down, quest EXP +20%, spoils by region" |
| Q3 level cap 50 and Q4 level gap | #861, open (see above) |
| Monster gear drops 1 in 200 within 3 levels (`GEAR_DROP_CHANCE`, `gearDropsAt`) | #844, merged. DESIGN.md "Monsters drop gear around their level" |
| Armour defence tuned to monster damage | #848, merged: a full set cuts 30% to 45% of an on-level monster's average touch, pinned in `shared/plainsGear.test.ts` |

### Precedent PRs to model on

- **The Highlands, #804** (`feat/plains-highlands`, commit `6eb1cd84`): three maps, two special moves (the hawk's dive, the bull's charge), the shut Ruins gate, quests, spoils, world map, art. It touched `shared/plains.ts`, `shared/plainsHighlands.test.ts` (new, 755 lines), `shared/plains.test.ts`, `shared/plainsForest.test.ts`, `shared/plainsJobSkills.test.ts`, `shared/plainsPace.test.ts`, `shared/plainsRoom.ts`, `shared/world.ts`, `shared/world.test.ts`, `convex/plains.test.ts`, `convex/world.test.ts`, `src/world/Overlays.tsx` (`PLACE_ICONS`), `src/world/WorldScreen.tsx` (`PLACE_MARKS`), `src/world/placeScenes.ts` (`BUILDERS`), `src/world/palette.ts`, `src/world/plains/{MonsterArt,MoveFx,PlainsView,QuestCard,WorldMapCard,ClassFx}.tsx`, `plainsArt.ts`, `predict.ts`, `smooth.ts`, `usePlainsRoom.ts`, `worldMapArt.ts`, `worldMapLayout.ts` and their tests, `scripts/lib/sweepSeedData.mjs` (+ test), `scripts/verify/checks/plains-highlands.web.mjs` (new), `scripts/verify/feature-map.json`, `docs/context/world.md`, `docs/plains/DESIGN.md`, `docs/plains/art/*`, `assets/images/plains/*`, a `changelog.d` note. DESIGN.md section "The Highlands 1 to 3 as built" is the best single description of what a region PR contains. Read it.
- **The Beaches, #803**, then **#816** (moved the branch gate to The Forest 1). DESIGN.md "The Beach 1 and 2 as built" and "The Beach branches off The Forest 1" describe how a **branch gate** (`BRANCH_GATE`) works and how older apps behave around a gate they cannot draw.
- **Gear: #785** (armour to Lv. 30), **#848** (defence share), **#855** (weapon spread, with the hits-to-kill table in DESIGN.md you must reproduce for new gear).
- **Potions: #796** (greater and mega potions, the potion slot, `wilfred-potions` web check).

## 2. How to work

These rules are not optional. Most of them come from mistakes already made.

### Setup

- Repo `SOW-IT/the-shed-mobile`, main checkout `~/GitHub/the-shed-mobile`. Never check anything out in the main checkout; read `main` with `git show origin/main:<path>`.
- Read `AGENTS.md`, `CODING_STANDARDS.md`, `CONTEXT-MAP.md`, `docs/context/world.md` and `docs/plains/DESIGN.md` (at least the sections named in this guide) first.
- One worktree per PR: `git fetch origin` then `git worktree add -b <branch> ~/GitHub/worktrees/<name> origin/main`. Work only there. For `node_modules`, symlink the main checkout's (`ln -s ~/GitHub/the-shed-mobile/node_modules node_modules`) when your `package-lock.json` matches `main`'s; otherwise `npm ci`.
- Branch names: `feat/plains-<slug>` for Plains features (a push to `feat/plains-**` that touches `plains-server/**` or `shared/plains*.ts` can deploy the dev room, see `.github/workflows/plains-deploy.yml`; it only does so for the branch named in `PLAINS_DEV_BRANCH`), `perf/<slug>`, `balance/<slug>`, `fix/<slug>`. Never a version in a branch name or title.

### Hard rules

- No code comments of any kind (leave existing ones alone). No em dash characters anywhere: code, docs, commits, PR bodies.
- No `Co-Authored-By` or "Generated with" lines in commits or PRs.
- Act as GitHub user **kimchankwon**: `export GH_TOKEN=$(gh auth token -u kimchankwon)` before any `gh` call. Push with `git -c credential.helper='!f(){ echo username=kimchankwon; echo password=$(gh auth token -u kimchankwon); }; f' push origin HEAD:<branch>`.
- **No force-push, no rebase.** If `main` moves, `git merge origin/main`.
- Never bump versions (`package.json`, `package-lock.json`, `app.json`), never edit `package.json` scripts or `.gitignore` (the `.gitignore` is part of the Expo fingerprint), never read `.maestro/.env`, never print secrets.
- Every PR gets a `changelog.d/<branch with / as ->.md` note under `### Added` / `### Changed` / `### Fixed`, a DESIGN.md "as built" section quoting Daniel, and glossary terms in `docs/context/world.md`.
- Schema changes are additive only. Nothing a released app calls is removed or renamed. No new native dependency and no `runtimeVersion` change: everything ships over the air.
- Combat never calls Convex per hit, tick or kill. Convex gets batched milestones only.
- No agent creates a Cloudflare account, token, secret or worker. The room deploys only from CI.

### Shared machine: locks, memory, disk

- Full vitest only inside the test lock: `until mkdir /private/tmp/shed-tests.lock 2>/dev/null; do sleep 20; done; npx vitest run; rmdir /private/tmp/shed-tests.lock`. Single test files may run outside it.
- iOS Simulator only while holding `mkdir /private/tmp/shed-sim.lock` (release with `rmdir`). The local Convex backend (ports 3210 and 3211) only while holding `/private/tmp/shed-backend.lock`. Always release a lock, also when your command fails (use a `trap` or a `finally`).
- The Mac is short on memory: one heavy job at a time (eslint, tsc, vitest, `expo export`). Kill only processes you started, by PID. Never kill Metro on 8081. Before starting, check for orphan eslint or expo processes you left behind.
- Disk is tight: remove your worktree after the PR merges (`git worktree remove`), keep screenshots and clips out of the repo (they go on the `verification-artifacts` branch), and delete local build output (`dist/`, `web-build/`, check folders) when done.

### Before every push

1. `npm run typecheck`
2. `npx eslint <changed files> --max-warnings 0`
3. `npx knip` (CI fails on unused exports; removing a shut gate or a constant often leaves one)
4. The vitest files you touched, plus every test file that imports what you changed (`git grep -l <symbol> -- '*.test.ts'`). Full `npx vitest run` under the lock before asking for review.
5. If you changed a number or copy in `shared/`, `git grep` that number and copy in `scripts/verify` and `scripts/lib`, update the checks that pin it and run them. #824 broke `plains-class-moves` this way.

### Verification

- Web: `node scripts/verify.mjs` (the `verify` skill, `docs/verification.md`) runs lint, types, tests, then the web checks of the areas you touched. Pass `--before` for a visible change. CI also runs the web half on every PR. For the Plains you need a local room: `node scripts/plains-perf.mjs stack --port <first> --web` starts a throwaway local Convex with the sweep seed, the room from your branch and a production web export (hold the backend lock).
- iOS Simulator (`au.org.sow.theshed`), driven with **baguette**, not `idb`, while holding the sim lock: required for anything touching touch, gestures, layout in landscape or performance.
- The PR body embeds screenshots and short clips, before and after where it helps, pushed to the `verification-artifacts` branch under `pr-<n>-<name>-explain/` and linked with `https://raw.githubusercontent.com/SOW-IT/the-shed-mobile/verification-artifacts/...` URLs (`node scripts/verify.mjs --before --publish` does the upload). **Do not publish Netlify sites**, even though `.claude/skills/create-pr/SKILL.md` describes one.
- Seeded test names only in screenshots.

### Opening and shepherding the PR

- Write the body in `.pr-body.md` inside your worktree (never committed; never in a shared temp folder, where other agents overwrite files) and pass it with `gh pr create --body-file .pr-body.md`. Open against `main`, as kimchankwon, with a plain description of what changed and why, and the numbers tables.
- Never comment `@coderabbitai` or `@greptileai` and never wait for them. The orchestrator runs an agy (gemini-4-neon-high) review and sends you findings. If a CodeRabbit, Greptile, agy or Fable thread is open on your PR, fix it or reply with the reason, then resolve it as kimchankwon. Merging needs every thread resolved.
- Wait for CI green: `node scripts/pr-status.mjs <n>` (ignore its "review required" line and the "CodeRabbit review (big PRs)" check). Do not merge; the orchestrator merges.
- If the work splits naturally, open separate PRs, smallest first. Workflow (`.github/`) and dependency upgrades always go in their own PR.
- Finish with a short report: PR number, branch, full head SHA, what changed, how it was verified, anything Daniel must decide.

### Asking Daniel

Decide process, ownership, file layout and merge questions yourself. Ask Daniel only about how the feature behaves (numbers he cares about, names, looks). Before building, ask about anything a sentence could read two ways (AGENTS.md "Feature workflow" has two examples that cost reworks: #798 and #806). Quote his answers word for word in DESIGN.md.

## 3. Traps already hit in this repo

- **Older apps (released bundles live for days).** A phone that doesn't know a map id sees the Garden (`placeFrom` in `src/world/useWorld.ts` falls back to `"garden"`) and never opens that room, and its World map has no spot for it. A phone that doesn't know a gate draws nothing there; the room still sends `{ kind: "portal" }` after 1.5 s on the spot, the phone ignores it because its own `portalAt` finds no portal (the guard in `usePlainsRoom.ts`, `event.kind === "portal" && here && portalAt(map, here)`), and the portal aura repeats while it stands there. This is accepted (Beaches and Highlands both shipped with it). Every new map needs this written up in DESIGN.md's "Older apps" bullet, as #803, #804 and #816 did.
- **A gate an older phone still draws but the room removed** is "only a drawing" (#816). Nobody may ever be left in a map with no working way out: check each gate in every released version.
- **Convex deploys before the room.** A claim from a room on the old numbers must still be accepted. If a change lowers a map's best EXP a kill, add a `LEGACY_EXP_PER_KILL` entry (`shared/plains.ts`). Raising it needs nothing.
- **Pace tests.** `shared/plainsPace.test.ts` models hunting on the highest main-road map you may enter. A branch map at the same level must not become "the right map" (the Beaches had to be excluded; the Ruins change what "main road" means, see 2a). New maps usually need HP retuned until it passes; #861 found its HP by a grid search over the test's own model. Do not loosen its bounds without Daniel.
- **Hawk-style monsters**: a dive ends early if its target falls or leaves (CodeRabbit on #804), a hit rewound to before takeoff must not push it (`aloftSinceThen`), and a charge stops at trunks and at `FIELD_TOP` (the fence, #821). Copy those tests for bats, eagles and goats.
- **Verify checks** (`CODING_STANDARDS.md`, "Checks that can't pass by accident"): wait for state, not time; a check in a live room starts on the map it tests, stays off portal pads unless portals are the feature, and parks extra players away from pads (#802's check walked three portals and flaked; #800's watcher was knocked through the Garden portal). Trips and leaves retry when the room says to slow down (the act bucket holds 3 trips; see `plains-highlands.web.mjs`). After two portal walks, reload `/world` before Leave (#816 found Leave sometimes never left).
- **Portal pads and labels on small screens**: check a new gate's label on 667x375 and 900x700, clear of the joystick, the attack button, the skill slots and the potion (#816 did this for `BRANCH_GATE`).
- **The creep test** (`plains-ranged-creep`): a Warrior's knockback scales with the share of HP a hit takes, so changing HP of the creep test's kinds (horned mushroom) breaks it (#861).
- **HP order tests**: the Beach test pins HP order between its monsters; the Highlands test pins "deer < boar < bull, hawk under boar". Your new region test should pin its own ladder, and you must not break the old ones.
- **Shut-gate verify check**: `scripts/verify/checks/plains-highlands.web.mjs` lines 206 to 228 assert the Ruins are "Coming soon", that tapping them never asks to teleport, and walk onto the shut gate (`plains-minimap-shut`, `plains-shut-note`, `plains-portal-ruins`). Opening the Ruins breaks this check: change it in the same PR.
- **`plains-quest-maps` check** has a hard-coded `TOP_DOWN` list of every map with quests: add new maps to it.
- **`knip`**: removing the Ruins shut gate leaves `RUINS`, `shutGateAt`, `ShutNote` and `LOCKED_SPOTS` unused unless something else uses them (see 2a for how to keep them in use).
- **Balance numbers pinned in verify**: `git grep` every number you change in `scripts/verify` and `scripts/lib` (#824).
- **Never gate a merge on the older-build publish**: `LEGACY_RUNTIME_VERSIONS` was deleted on 7 Dec 2026.
- **Metro and worktrees**: confirm Metro on 8081 serves your worktree before trusting a sim check.
- **Perf measured on a dev build is wrong**: React's development build captures a stack per element and hides gains. Measure a production export (`scripts/plains-perf.mjs`), as DESIGN.md "The field out of the per-frame render" explains.

## 4. Work item 1: mobile performance

Daniel: "improve performance on mobile, it's laggy at the moment and uses a lot of cpu/gpu, is there a way to optimise?"

**Branch** `perf/mobile-world-frame-cost`, a new worktree off the latest `origin/main`. Independent of every other item; can start now.

### What already exists (do not redo, read first)

- DESIGN.md "The field out of the per-frame render" (4 Dec): frames are a store (`frames.ts`, `useFrame(frames, pick, same)`), one translated world layer (`plains-world`), depth by `zIndex: depthOf(z)`, plants in six memoised groups, `artClock` so still people are not rebuilt, slower ambient art. Measured on a production web export: standing 3.04 to 1.58 ms a frame, walking 2.98 to 1.86. Its "Left for later" names two known costs: a swing rebuilds the whole avatar every frame (`Person.tsx`, shared with the Garden; the swoosh is 32 views), and `FieldStage` still renders once a frame to move the wrappers (driving those transforms with Reanimated shared values would take React out of a quiet frame).
- DESIGN.md "Room deltas, the lead and the battery saver's field" (7 Dec): delta state on the wire (`shared/plainsDelta.ts`, `roomWire.ts`), the battery saver draws the field at most 30 times a second (`SAVER_FRAMES`) and freezes ambient art, cached `gearedLook` and `weaponLook`.
- Tools: `scripts/plains-perf.mjs` (`stack` starts local Convex + room + production web export; `web --base <url>` measures script time per frame in headless Chrome), `src/world/plains/lagSim.ts`.

### Steps

1. **Measure first**, on the iOS Simulator (sim lock) and on web with the React profiler and Chrome's performance panel, on a production export:
   - The Plains with several monsters and other players (seed extra players, park them away from pads).
   - A fight with skills and an Ultimate if #857 has merged (the Arcane Beam is the heaviest effect).
   - The Garden and the World (portrait).
   - Record: JS frame time, React commits per second per component, and what animates on the UI thread versus the JS thread.
2. **Find the real costs.** Suspects to check, not assume: per-frame `setState` or re-renders of whole views (`PlainsView`, the HUD, the chat bar) from room ticks; Convex queries re-firing every tick; JS-driven `Animated` where a Reanimated shared value would do; many absolutely positioned views or Skia nodes redrawn every frame; shadows, blur and opacity layers; timers and intervals that keep running off screen or with the app in the background; lists without memoised rows; images without caching.
3. **Fix the biggest costs** with measured before and after numbers. Keep gameplay and visuals the same. No new native dependency unless the gain is large (it needs a store build); if one would help, name it in the report instead.
4. Tests for any logic you change; typecheck, eslint, knip, the affected vitest files (full run under the lock); a web check and a sim check that nothing looks or plays differently.
5. Open the PR with a before and after table in the body. If the work splits naturally, up to three PRs, smallest first.

**Acceptance**: a table of before and after numbers per scene (JS ms a frame, commits a second for the top components), no visual or gameplay change visible in side-by-side clips, CI green, and a list of anything left that needs a native build.

## 5. Decisions record for the Ruins, the Outpost and the Mountains (verbatim)

Daniel's answers of 8 Dec 2026, as recorded that day. Do not reinterpret these; where a line is unclear, ask.

> Q1 The Ruins 1-3: Lv. 23-27, 27-31, 31-35 (contiguous, 4 levels per map), branch off The Highlands 2 (existing shut gate becomes the portal).
> Q2 The Mountains 1-3: Lv. 35-39, 39-43, 43-47, through The Ruins 3 far portal, main-road chain.
> Q3 MAX_LEVEL 30 -> 50, extend the EXP curve in its current shape.
> Q4 Level gap: dealt -5% per level above you, floor 40%; taken +8% per level. No bonus for outlevelling.
> Q5 Ruins monsters: Ruins 1 bats+skeletons, Ruins 2 skeletons+mummies, Ruins 3 mummies+stone golems. Golems slow heavy hitters; bats dart in/out like the hawk dive.
> Q6 Mountains monsters: Mountains 1 goats+wolves, 2 wolves+eagles, 3 eagles+yetis. Goats butt (bull charge), wolves packs, eagles dive, yeti big slow area slam.
> Q7 Bosses: Golem King in The Ruins 3, Great Yeti in The Mountains 3, 1/10 gear drop like the Giant Snail.
> Q8 Name "The Mountains" (maps The Mountains 1-3); drop "mountains" from The Highlands' Avoid list.
> Q9 Armour every 10 levels from 30: Runed stays at 30, Obsidian helmet+plate at Lv. 40, Dragonscale helmet+plate at Lv. 50. Defence tuned to monster damage like #848.
> Q10 Weapons: each class gets new weapons at Lv. 40 and 50.
> Q11 New base area after The Ruins 2, only Lv. 30+ may enter. Daniel Kim's shop there sells all Lv. 30+ equipment (the existing Lv. 30 Runed armour and Lv. 30 class weapons move from Wilfred to Daniel Kim, plus the new 40/50 gear). Wilfred Teh sells only gear below Lv. 30.
> Q12 Out of scope: skill points / class progression (another PR).
> Q13 The Outpost is a branch off The Ruins 2 (second portal); Ruins 2 far portal still goes to Ruins 3. Teleport to it from Lv. 30; below 30 you must walk in through the portal (Daniel: "can teleport once you are past lvl 30, but if not you need to walk your way through the portal if you are below that level"). So the portal takes anyone; only teleport is gated at 30. Its shop still only sells Lv. 30+ gear.
> Q14 The Outpost is like the Garden but landscape, joystick walking like the Plains, no monsters. Daniel Kim's shop there. One portal back to The Ruins 2.
> Q15 Daniel Kim sells Lv. 30+ gear, all potions plus higher potions healing 200-300+ (decided: Elixir 250 HP, Grand elixir 400 HP), buys spoils and gear.
> Q16 Daniel Kim's gear joins the 1/200 kill drop pool; Golem King drops a Runed piece, Great Yeti an Obsidian piece, each 1/10.
> Weapon spread (separate balance PR, first). Daniel: "increase dmg range between each jump, so 6 at lvl 10, 7 at lvl 20 and so on, and even the gap between each, so 3 between lvl 10 and 20, 4 between lvl 20 and 30, etc. don't take this as gospel, but do it according to the mob's health and levels and balancing with every other aspect". Starting sketch: Lv10 24-30, Lv20 33-40, Lv30 44-52, Lv40 57-66, Lv50 72-82 (width +1 and gap +1 per tier). Tune against monster HP and level (hits to kill at each map's levels).
> Q13 settled (Daniel 2026-12-08): players under Lv. 30 CAN walk into The Outpost through The Ruins 2's portal; only teleporting there needs Lv. 30.
> Spoils (Daniel): Wilfred/Daniel Kim buy each spoil for 1 coin in The Plains, Forest (and Beaches), 2 coins in The Highlands and The Ruins (Mountains: 2 unless Daniel says otherwise).

Other quotes that bind this work:

- Spoils, 8 Dec (#860): "Also spoils should give 1 coin for mobs in plains and forest, and 2 for highlands and ruins in the future".
- Armour, 8 Dec: "only add armour every 10 lvls from 30".
- Level gap, 8 Dec (#861): "make the damage you do and take be less per level, currently it's 10% per level that is lower".
- Levelling, 6 Dec (Q81, still in force): "every level is harder and longer than previous but not by a crazy amount".
- Levelling pace, 9 Dec (#863): "make it a bit easier to lvl overall so that 30-50 isn't 25 hrs but around 15 hrs, so 1-30 becomes even easier", then Lv. 1 to 30 about 20% faster than before, Lv. 30 to 50 about 15 hours, the "no level quicker" rule kept. This replaces Q3's "extend the EXP curve in its current shape" from Lv. 30.
- Skill points (Q12): "skill points are coming from a different pr anyway".

Status: Q3 and Q4 are #861 (merged); the EXP curve past Lv. 30 is #863. The weapon spread's Lv. 10 to 30 tiers are #855 (merged); the Lv. 40 and 50 tiers are item 2c. The spoil prices are #860 (merged).

## 6. Work item 2a: The Ruins 1 to 3 and the Golem King

**Goal**: open the Ruins. Daniel, Q1: "The Ruins 1-3: Lv. 23-27, 27-31, 31-35 (contiguous, 4 levels per map), branch off The Highlands 2 (existing shut gate becomes the portal)." Monsters and boss per Q5, Q7 and Q16 above.

**Branch** `feat/plains-ruins`. **Wait for #861** (cap 50, gap, `PACED_UNTIL`).

### Decided numbers

| | Decided |
|---|---|
| Map ids | `ruins1`, `ruins2`, `ruins3` (they must start with `ruins` so `regionOf` and `spoilPrice` give 2 coins) |
| Titles | The Ruins 1, The Ruins 2, The Ruins 3 |
| `recommended` | `[23, 27]`, `[27, 31]`, `[31, 35]` (so teleport needs 23, 27, 31; portals take anyone) |
| Entry | The Highlands 2's `BRANCH_GATE` (3.0, 7.9) becomes a portal `{ to: "ruins1", ...BRANCH_GATE, title: "The Ruins 1" }` |
| Chain | ruins1: near gate to highlands2, far gate to ruins2. ruins2: near to ruins1, far to ruins3, branch gate to the Outpost (item 2b). ruins3: near to ruins2, far gate to The Mountains 1 (item 3) |
| Monsters | Ruins 1 bats and skeletons; Ruins 2 skeletons and mummies; Ruins 3 mummies and stone golems |
| Behaviour | Bats "dart in/out like the hawk dive". Golems "slow heavy hitters". Skeletons and mummies: nothing decided, so plain chasers with no special move |
| Boss | Golem King in The Ruins 3, drops a Runed piece (`runed-helmet` or `runed-plate`) 1 time in 10 |
| Spoils | 2 coins each (automatic from `SPOIL_PRICE`) |
| Gear drops | 1 in 200, within 3 levels, automatic from `gearDropsAt` |
| Quests | Three per signpost |

### Numbers you tune, and the rule for each

Starting values below come from a re-implementation of `plainsPace.test.ts`'s yardstick with #861's numbers and #863's EXP curve (gap -5%/floor 40%, bull 970, `LEVEL_10_BAR` 1,704, 1.09 a level from Lv. 30, a Warrior's best class weapon rolled once a second, 3 s walk a kill, `maxKillsPerMinute` 20). Re-run the real test; it decides.

| Monster | Level | Spawn | Start HP | Start touch | Gait | Wander / chase (x `WALK_SPEED`) | Move | Spoil (2.5%) |
|---|---|---|---|---|---|---|---|---|
| Bat | 24 | Ruins 1 (2 of 3) | 680 | 53-60 | hop perched | 0.30 / 0.85 | `dive` (hawk's spec as a start) | Bat wing |
| Skeleton | 26 | Ruins 1 (1 of 3), Ruins 2 (2 of 3) | 770 | 57-65 | trot | 0.40 / 0.62 | none | Old bone |
| Mummy | 30 | Ruins 2 (1 of 3), Ruins 3 (2 of 3) | 1,120 | 65-74 | glide | 0.30 / 0.46 | none | Linen wrap |
| Stone golem | 34 | Ruins 3 (1 of 3) | 1,400 | 73-83 (heavy) | trot (plod) | 0.25 / 0.40 | none, or a slow heavy swing | Golem core |
| Golem King (boss) | 36 | Ruins 3 | about 6x the golem | about 1.5x the golem's touch | trot | 0.25 / 0.40 | the Giant Snail's stomp | Golem core, 20% |

Spoil names are suggestions; Daniel did not choose them.

- **Monster EXP** is always `monsterExp(level)` (a test pins it). Do not set EXP by hand, except a boss: `GIANT_SNAIL_EXP` 150 is 6x `monsterExp(10)`, so the Golem King starts at 6x `monsterExp(36)` (about 1,790).
- **Monster HP**: tune until `shared/plainsPace.test.ts` passes unchanged in its bounds: every level no quicker than the one before; at most 13% longer than the one before from Lv. 11; a weapon level is a clear jump. The model above gives these minutes a level: Lv. 22 18.9 (Highlands 2), Lv. 23 to 26 in Ruins 1 20.7, 21.8, 24.0, 26.3; Lv. 27 to 30 in Ruins 2 27.9, 30.2, 32.0, 30.3 (Lv. 30 is 5% quicker: the Lv. 30 weapon); Lv. 31 to 34 in Ruins 3 31.3, 33.0, 34.1, 36.5. From Lv. 31 the slower bar growth makes each Ruins 3 level 3.3% to 7.1% longer than the one before (it was 6% to 10%), so there is less room than before #863: a Ruins 3 HP below the start values can make a level quicker than the last. Hits a kill with the yardstick: 12 to 16 in Ruins 1, 10 to 22 in Ruins 2, 14 to 22 in Ruins 3 (a bull at Lv. 24 is 19).
- **Touch**: extend the Highlands' climb (about +2 a level: deer 19 48-55 to bull 26 57-65). The 30% to 45% armour test reads these, so the Runed set (24 Defence) must still cut 30% to 45% of the Lv. 30 on-level touch (a mummy at 65-74 gives 34.5%).
- **Bat dive**: start from the hawk's `MoveSpec` (`windupMs: MOVE_WINDUP_MS, flightMs: 350, gapMs: { min: 2900, max: 4300 }, triggerRange: 6, reach: 6, radius: 1.0, damage: { min: 60, max: 68 }, knockback: 0.9, lowMs: 2500`), damage about 15% over its touch as the hawk's is. "Dart in and out" suggests shorter gaps and a shorter `lowMs` than the hawk; tune by feel on web and say what you picked.
- **Boss**: Giant Snail ratios as the rule. HP 840 is 7.6x a stump's; stomp `STOMP_DAMAGE` 34-42 is about 1.55x its touch 22-27; level one above the map's top. First spawn 1 to 2 minutes after the room opens, then 3 to 5 minutes after each kill (`BOSS_*_MS`, shared).
- **Quest coins**: continue the Highlands after #860 (8/9/11, 9/11/12, 11/12/13): suggested Ruins 1 12/13/15, Ruins 2 13/15/16, Ruins 3 15/16/18, each follow-up more than the one before and each map's first at least the previous map's first. **Quest EXP** comes from `questExp` automatically (`questBarShare` at the map's middle level, capped at `QUEST_MOST_KILLS` 39 kills' worth): do not add `firstQuestExp`. Since #863 it reads `questBar`, the bar before the 20% cut, so quests up to Lv. 29 pay what they did on 8 Dec; The Ruins 3 (middle level 33) gets #863's slower-growing bar / 0.8, which is less than the old curve would have given. If Daniel wants Lv. 30+ quests on the old curve, say so in the PR. Goals follow the Highlands: 10 + 5, 20 + 10, 32 + 16 of the two kinds. Put the table of coins and EXP in DESIGN.md as #860 did.
- **Kill cap** `maxKillsPerMinute: 20`, as the Highlands.
- **Trees**: `fieldTrees("ruins1", kinds, spots)`, sides only (the fence took the top row), at least 2.2 from every `GATE_SPOTS` entry and clear of the signpost and start (copy the Highlands tree test). Ruins have no ruin-looking tree kind today (`TreeKind` is round, autumn, pine, palm); adding one means art plus `Tree.tsx`. Pines and round trees are fine to start.

### The main road and the pace test (decide this, do not skip it)

`plainsPace.test.ts` hunts on the highest main-road map you may enter (`mapFor`, `MAIN_ROAD = PLAINS_MAPS minus BRANCH_MAPS`). With Ruins 1 entered at Lv. 23 and The Highlands 3 at Lv. 24, the model would hunt Ruins 1 at Lv. 23 and Highlands 3 at Lv. 24 to 26. The Mountains are "main-road chain" through the Ruins (Q2), and The Highlands 3 becomes a dead end. So:

- Add `highlands3` to `BRANCH_MAPS` next to `beach1` and `beach2`, so the main road is Plains, Forest, Highlands 1 and 2, Ruins, Mountains. The branch test then holds The Highlands 3 within 15% of the main road at the same level (model: 21.3 / 22.7 / 23.7 against Ruins 1's 21.8 / 24.0 / 26.3 at Lv. 24 to 26: passes).
- Exclude the Outpost (no monsters) from both lists once it exists.
- Move `PACED_UNTIL` to 35 in this PR (the top of the Ruins), and to 50 in the Mountains PR.
- The weapon-level rule today exempts only `WEAPON_LEVEL = 20` ("5% to 15% less time than Lv. 19"). Extend it to every class weapon level the paced range reaches (30, and 40 in item 3). Lv. 30 comes out 5.2% quicker in the model.
- Write this choice and its numbers in DESIGN.md.

### Where the code is (on `main` at `4af7237f`; search by symbol, lines move)

`shared/plains.ts`:

- `PLAINS_MAPS` (line 43): append `"ruins1", "ruins2", "ruins3"`. `MonsterKind` (153), `SpoilId` (172), `SPOILS` (537), `MONSTERS` (217; each spec is `MonsterSpec` at 188).
- `PLAINS` (608), `MapSpec` (576), `BossSpec` (569), `fieldTrees` (595), `NEAR_GATE` / `FAR_GATE` / `BRANCH_GATE` (597 to 599), `GATE_SPOTS` (600), `SIGNPOST_SPOT` (606). Copy the `highlands2` entry's shape for each Ruins map (`start: { x: -9.4, z: 6.4 }`, `signpost: { ...SIGNPOST_SPOT, quests: "ruins1" }`).
- The shut gate: `RUINS` (590), `ShutGate` (589), `MapSpec.shut`, `shutGateAt` (2675). Remove `shut` from `highlands2` and add the portal. **Keep the shut-gate code alive** by putting a shut gate on The Ruins 3's `FAR_GATE` for The Mountains until item 3 ships: rename `RUINS` to a `MOUNTAINS` constant `{ title: "The Mountains", recommended: [35, 47], note: "Coming soon", closed: "The Mountains aren't open yet" }`. That keeps `shutGateAt`, `ShutNote`, `plains-shut-note`, `LOCKED_SPOTS` and the locked world-map spot in use (knip stays green) and gives players a sign of what is next.
- Boss: `GIANT_SNAIL_KIND` (154), `isBossKind` (155, hard-coded to the Giant Snail), `GIANT_SNAIL_BANNER`, `GIANT_SNAIL_DROPS`, `GIANT_SNAIL_DROP_CHANCE` (162 to 164), `STOMP_*` (165 to 170), `bossDropFor` (1047, returns null for anything but the Giant Snail), `spawnBoss` (1355), the stomp branch in `moveMonster` (2549 and 2578), `saveDue` (checks `killsBy[GIANT_SNAIL_KIND]`), the claim sort by `isBossKind` (2708). Generalise: `isBossKind(kind)` true for any map's `boss.kind`; `bossDropFor` reads the boss's `BossSpec` (`drops`, `dropChance`) instead of the Giant Snail constants; `saveDue` saves at once on any boss kill. Keep the class quest tied to the Giant Snail (`classQuestExp`, `CLASS_QUEST_*`); a Golem King kill is not a class quest kill. The `"giant-snail"` entry in `KNOWN_SINCE` (460) exists because older phones meet it in The Plains 3; a Ruins boss needs no entry because older phones never join Ruins rooms.
- The hawk's dive, to reuse for bats: `MoveSpec` (183) with `kind: "dive"` and `lowMs`; `flies` (2476: perched until chased, takes off for `TAKEOFF_MS` 400, circles at `ORBIT_RADIUS` 2.4, dives when `nextMoveAt` passes and the target is within `triggerRange`), `stepMove` (2389: the landing ring, `lowUntil`), `endDive` (1504), `hawkHeight` (2463, `HAWK_HIGH` 2.2), `outOfReach` (906), `aloftSince` / `lowUntil` on `Monster` (sent to phones), `Trail.aloft`, `aloftThen`, `outOfReachThen`, `aloftSinceThen` (1746 to 1754). `TAKEOFF_MS`, `HAWK_HIGH` and `ORBIT_RADIUS` are global: if bats fly lower or circle tighter, move them into optional `MoveSpec` fields with the hawk's values as defaults, and keep the hawk's numbers exactly (its tests pin them).
- Spawning: `monsterShares` (1282), `kindToSpawn` (1311), `spawn` (1327), `fillMonsters` (1521); the spawn list's order sets the shares ("two of the easier monster for each harder one").
- Teleport and portals: `levelToEnter` (781) is `recommended[0]`; `tooLowFor` (783) is used by Convex's `travel` for teleports only, the room's teleport, the World map lock and the "Your level is too low for this area" label on a portal (`FieldTooLow` in `PlainsView.tsx`). Portals take anyone (#798); nothing to change.
- Quests: `QUESTS` (2793), `questExp` (2864), `QUEST_MOST_KILLS` (2857), `questBarShare` (2851). Add three per map with `after` chains.
- Claims: `acceptClaim` (2732) and `mapGearDrops` (2729) read `PLAINS`, so new maps need nothing; `LEGACY_EXP_PER_KILL` (2701) only if a map's best kill gets lower.

Other files:

- `shared/world.ts`: `PLACES` (412), `PLACE_TITLES` (421), `PLACE_OBSTACLES` (452), `WATER` (239), `SEATS` (691), `STANDS` (751), `PORTALS` (531: World pads, `{ to, x: 0, z: 7 }` near, `{ x: 0, z: -10 }` far, `{ x: 3.2, z: 3 }` branch; every pad needs a pad back; `highlands2` gains `{ to: "ruins1", x: 3.2, z: 3 }`), `FIELD_PLACES` (603: drives `OLD_APPS_SEE`, `canTravel`, `canTeleport`). TypeScript lists every `Record<Place, ...>` you must fill.
- `src/world/Overlays.tsx` `PLACE_ICONS`, `src/world/WorldScreen.tsx` `PLACE_MARKS` (`"map"`), `src/world/placeScenes.ts` `BUILDERS` (`buildGarden`, as every field).
- `src/world/plains/plainsArt.ts`: `MONSTER_ART` (with `flying` and `flyingWidth` for a diving monster, as the hawk), `SPOIL_ART`, `FIELD_ART`. Art: "Garden classic" style through agy (Gemini 4 Neon), one picture a call, painted with nothing that looks solid on the ground, saved in `docs/plains/art/` and copied to `assets/images/plains/`. Monsters need a standing and a defeated pose; bats a flying one.
- `src/world/plains/MonsterArt.tsx`, `MoveFx.tsx`, `smooth.ts`, `predict.ts`, `usePlainsRoom.ts`: what #804 changed to draw and predict the dive and the charge. A new monster that reuses `dive` should need only art and size; check the dive's shadow and height look right for a bat.
- `src/world/plains/worldMapLayout.ts`: `SPOTS` (13), `ROADS` (27), `LOCKED_SPOTS` (40, today the Ruins under The Highlands 2 at x 602 on `BRANCH_ROW` 228), `REGIONS` (41, The Ruins box from x 540 to 700, top 196), `WIDTH` (from the regions). Lay the three Ruins out on the branch row from below The Highlands 2, widen the board, move the locked spot to The Mountains past The Ruins 3. `worldMapLayout.test.ts` holds every region name, dot, level and "You are here" tag clear of each other. Then `worldMapArt.ts` (it already paints the Ruins' columns and blocks) and redraw with `node scripts/world-map-art.mjs` (writes `docs/plains/art/world-map.svg` and `assets/images/plains/world-map.png`).
- `src/world/plains/WorldMapCard.tsx` uses `RUINS`, `LOCKED_SPOTS`, `tooLowFor`, `levelToEnter`.
- `plains-server/`: the Durable Object worker bundles `shared/`; it reads the map from the URL and checks it with `isPlainsMap`. Nothing to change beyond `shared/`; it deploys from CI after Convex.
- `convex/plains.ts` and `convex/world.ts` (`travel`, line 847; the teleport level check at 900): read `PLAINS` and `PLACES`; nothing new, no schema change.

### Tests to write (copy the Highlands)

- New `shared/plainsRuins.test.ts`, modelled on `shared/plainsHighlands.test.ts`: maps, levels and chain (each far gate leads on, each near gate back, arrival spots); spawn shares; trees clear of gates; the ladder (levels, HP, touch, EXP from `monsterExp`); the bat's dive (copy the hawk block: takes off when hit, circles, dives on cooldown, ends when the target falls or leaves, rewound hits don't push it, stops at `FIELD_TOP`); the Golem King (spawns on the timer, stomps, drops a Runed piece 1 in 10 at even odds and never a 1 in 200 piece too, saved at once); the shut Mountains gate takes no one; quests and spoils (2 coins, Convex keeps a map's own kills only).
- Update `shared/plainsHighlands.test.ts` ("the Ruins: a gate that takes no one" becomes "The Highlands 2's branch gate leads to The Ruins 1"), `shared/plainsGiantSnail.test.ts` (still passes with the generalised boss code), `shared/plains.test.ts`, `shared/plainsPace.test.ts`, `shared/plainsGear.test.ts` (the 30% to 45% cut with the new touches), `shared/world.test.ts` (pads both ways, `canTravel`), `convex/plains.test.ts` (walk Highlands 2 to Ruins 1 at any level, teleports from Lv. 23, 27 and 31, the first Ruins quest pays its coins and EXP), `convex/world.test.ts`, `src/world/plains/worldMapLayout.test.ts`, `worldMapArt.test.ts`.
- Web check: new `scripts/verify/checks/plains-ruins.web.mjs` copied from `plains-highlands.web.mjs`, with a new seeded person in `scripts/lib/sweepSeedData.mjs` (`RUINS_PERSON`, an unused index, levelled to 31 and classed; add it to the exclusions as `HIGHLANDS_PERSON` is, and to `sweepSeedData.test.mjs`): the World map shows the Ruins and the locked Mountains, teleport to The Ruins 2, The Highlands 2's branch gate walked into The Ruins 1, The Ruins 3's shut gate note. Register it in `scripts/verify/feature-map.json`. Update `plains-highlands.web.mjs` (no more shut Ruins gate) and `plains-quest-maps.web.mjs` (`TOP_DOWN`).

### Acceptance

- The Highlands 2's branch gate takes you to The Ruins 1 at any level; The Ruins 1 to 3 chain both ways; the World map teleports in from Lv. 23, 27 and 31; The Ruins 3's far gate is shut with "The Mountains / Coming soon".
- Bats dive, golems hit hard and move slowly, the Golem King spawns in The Ruins 3 and drops a Runed piece 1 time in 10.
- `plainsPace.test.ts` passes with its bounds unchanged and the main road as above; a hits-to-kill table for every Ruins monster at each map's levels is in DESIGN.md.
- Older apps: DESIGN.md says what 2.17.x phones see (a saved Ruins place shows the Garden; the old shut gate in The Highlands 2 is a drawing whose portal event they ignore).
- Verified on web (the new check and `plains-highlands`) and on the iOS Simulator (a bat's dive, the Golem King, the gate labels at 667x375).

## 7. Work item 2b: The Outpost, Daniel Kim's shop, the Lv. 30 gear move, Elixirs

**Goal**, Daniel, Q11, Q13 to Q15 (verbatim above): a base area off The Ruins 2, "like the Garden but landscape, joystick walking like the Plains, no monsters", with Daniel Kim's shop. Teleport there needs Lv. 30; the portal takes anyone: "can teleport once you are past lvl 30, but if not you need to walk your way through the portal if you are below that level".

**Branch** `feat/plains-outpost`, after 2a merges (it needs The Ruins 2).

### Decided

| | Decided |
|---|---|
| Name | The Outpost |
| Entry | The Ruins 2's branch gate (`BRANCH_GATE`); The Ruins 2's far gate still goes to The Ruins 3 |
| Exit | One portal back to The Ruins 2 |
| Level | Portal: anyone. Teleport: Lv. 30 |
| Monsters | None |
| Shopkeeper | Daniel Kim |
| Daniel Kim sells | All Lv. 30+ gear (Runed helmet and plate, the four Lv. 30 class weapons, and item 2c's Lv. 40 and 50 gear), every potion, and two new potions |
| Daniel Kim buys | Spoils and gear, like Wilfred |
| Wilfred Teh sells | Only gear below Lv. 30. He keeps selling potions, buying spoils and gear, and the class reset |
| New potions | Elixir, 250 HP. Grand elixir, 400 HP. Sold by Daniel Kim |

### How to build it: the Outpost is a field map with no monsters

Make the Outpost a `PlainsMap` (id `outpost`, title "The Outpost", `recommended: [30, null]`, `monsters: []`, no signpost, no boss) rather than a new World scene. That gives exactly what Q13 and Q14 ask with code that exists:

- Landscape, joystick walking, the camera, the fence and the portals are `PlainsView`'s.
- `recommended: [30, null]` makes `levelToEnter` 30 and the label "Lv. 30+" (`recommendedLabel` already handles `null`), so the World map and the room refuse a teleport below 30 (`tooLowFor`), and the portal from The Ruins 2 takes anyone (portals never check level). The portal will still show "Your level is too low for this area" to someone under 30 (`FieldTooLow`): Q13 says they may walk in, so skip that label for a map whose `monsters` is empty (or for the Outpost by id), and test it.
- Older apps don't know `outpost`: they see the Garden and never join it. Same as every new map.

What that needs:

- `shared/plains.ts`: `PLAINS.outpost` with one portal `{ to: "ruins2", ...NEAR_GATE, title: "The Ruins 2" }`; `PLAINS.ruins2.portals` gains `{ to: "outpost", ...BRANCH_GATE, title: "The Outpost" }`. Guard every place that assumes a map has monsters: `monsterShares`, `kindToSpawn`, `spawn` and `fillMonsters` must spawn nothing when `monsters` is empty (today `monsterCount` asks for at least 8); `questKillExp` divides by `monsters.length` (only called for maps with quests; keep it that way); `maxExpPerKill` spreads an empty list (`Math.max(0)` is fine, check it). `spoilPrice` and `regionOf` fall back to "plains" for `outpost`; nothing drops there anyway.
- `shared/plainsPace.test.ts`: exclude `outpost` from the main road.
- `shared/world.ts`: `outpost` in `PLACES`, `PLACE_TITLES`, every per-place record, `FIELD_PLACES`, `PORTALS` (`outpost: [{ to: "ruins2", x: 0, z: 7 }]`, and `ruins2` gains `{ to: "outpost", x: 3.2, z: 3 }`). Add a `DANIEL_KIM` NPC record shaped like `WILFRED` (line 1365: `id`, `name: "Daniel Kim"`, `place: "outpost"`, `x`, `z`, `heading`, `look`). His `look` is not decided: see Open items.
- Field art: `FIELD_ART.outpost` (a camp: tents, crates, a fire pit, nothing that looks solid where people walk), trees from `fieldTrees` along the sides.
- **Daniel Kim in the field.** No NPC stands in a field today. Draw him in `PlainsView`'s world layer at a fixed spot clear of the portal and the start, with a name tag like Wilfred's (`WILFRED_TAG` in `Garden.tsx`), and make a tap on him open his shop, the way a tap on the signpost opens the quests (`signpostAt` and the tap handling around line 414 of `PlainsView.tsx`). The room should treat his spot as an obstacle like a tree trunk so fighters don't walk through him (or accept walking through and say so).
- **The shop panel in a field.** `ShopPanel` is mounted only in `WorldScreen`'s Garden branch (around line 1900); the Plains branch (around line 2225) renders `PlainsView` and returns. Mount `ShopPanel` (or a field version of it) in the Plains branch for the Outpost, landscape-friendly, and add it to the web shortcuts' busy list (#853) if that has merged.
- `src/world/shopTabs.ts`: a new `Keeper` `"danielkim"` with tabs Weapons, Armour, Potions, Sell (no Class tab: the class reset stays with Wilfred), in `SHOP_TABS`, `KEEPERS` and `KEEPER_JOB` (pick any job; it only colours the Class tab, which he doesn't have, so check what `KEEPER_JOB` is used for).
- `src/world/plains/WilfredShop.tsx`: takes the keeper and lists only that keeper's gear and potions (line 255 builds the gear list from `gearOfSlot`; line 100 the potion rows from `POTIONS[id].onSale`). Rename it if it serves both (`FieldShop.tsx`), keeping testIDs the checks use.

### The seller rule (one place, read by the shop and Convex)

Give each gear piece and potion a seller in `shared/` and read it everywhere instead of hard-coding "level 30" in the UI. Recommended: a `sellerOf(id)` in `shared/plainsGear.ts` that returns `"danielkim"` when `GEAR[id].level >= 30` and `"wilfred"` otherwise, and a `seller` field (or the same rule) for potions, so Elixirs are Daniel Kim's and the three older potions are both keepers'.

Convex (`convex/plains.ts`):

- `atWilfred` (line 454) checks `placeOf(me.member) !== WILFRED.place`. Add `atKeeper(ctx, keeper)` for both, keyed on the keeper's place.
- `buyGear` (498) and `buyPotions` (598) take an optional `keeper` argument (additive; a released app calls them without it and means Wilfred), check you stand at that keeper, and refuse an item that keeper doesn't sell with the keeper's name ("Daniel Kim sells that in The Outpost."). `sellGear` (521) and `sellSpoils` (548) accept either keeper.
- Older apps: their Wilfred lists the Runed set and the Lv. 30 weapons; buying one is now refused with that message. That is a behaviour change for released apps, allowed because the error path exists (it shows as a toast); say so in the PR and DESIGN.md. Older apps never reach the Outpost.

### Elixirs

`shared/plainsPotions.ts` `POTIONS` (line 1): add `elixir` (Elixir, `restores: "hp"`, `amount: 250`) and `grand-elixir` (Grand elixir, `amount: 400`). Then `PotionIcon.tsx` `POTION_LOOK`, `palette.ts` `potions` and `drinkAura`, the Bag's potion slot choice (`slotPotionOf` already accepts any `hp` potion), `POTION_CARRY_MAX` (100 each, unchanged). The pack size and price are **not decided** (see Open items): every potion today is 300 HP a coin (red 10, greater 4, mega 2 a pack, `PACK_PRICE` 1), and 250 and 400 don't divide into whole potions a coin at that rate. Ask Daniel before building this part.

Older apps: someone else's Elixir drink must not crash an older phone. DESIGN.md says older phones drew greater and mega drinks "as a heal number and a red aura"; confirm the same fallback holds for an unknown potion id in `drinkAura` / `POTIONS` lookups on the phone, and that the room never sends an older phone a potion id it can't parse (check `isPotionId` use in `roomWire.ts` / `usePlainsRoom.ts`).

### Tests and checks

- `shared/plainsOutpost.test.ts`: the map has no monsters and spawns none with any number of people; its one portal leads to The Ruins 2 and The Ruins 2's branch gate leads in; arrival spots; `levelToEnter` 30; a Lv. 25 fighter walks in through the portal and is refused a teleport (room and `tooLowFor`); no too-low label in the Outpost.
- `shared/plainsGear.test.ts` and `shared/plainsPotions.test.ts`: the seller of every piece and potion; Wilfred sells nothing at Lv. 30 or above.
- `convex/plains.test.ts`: buying a Runed helmet from Wilfred is refused, from Daniel Kim in the Outpost works; a call without `keeper` behaves as before for Wilfred's items; selling spoils and gear to Daniel Kim; Elixirs only from Daniel Kim; teleport to the Outpost refused at Lv. 29, allowed at 30; walking in from The Ruins 2 at Lv. 25 allowed.
- `convex/world.test.ts`, `shared/world.test.ts` (pads both ways).
- Web: a new `plains-outpost.web.mjs` (seeded Lv. 30 person teleports in, taps Daniel Kim, sees Lv. 30+ gear and the Elixirs, buys one, sells a spoil; a seeded Lv. 25 person walks in from The Ruins 2), and update `wilfred-potions.web.mjs` if Wilfred's rows change. iOS Simulator: the shop panel in landscape, tapping Daniel Kim.

### Acceptance

- The Outpost opens from The Ruins 2's branch gate at any level and by teleport from Lv. 30; no monsters; one portal back.
- Daniel Kim's shop sells exactly the Lv. 30+ gear, all potions and the Elixirs, and buys spoils and gear; Wilfred's shop sells only gear below Lv. 30.
- Convex enforces both, and released apps keep working (refusal, not a crash).

## 8. Work item 2c: Obsidian and Dragonscale armour, Lv. 40 and 50 weapons

**Goal**: Q9 "Armour every 10 levels from 30: Runed stays at 30, Obsidian helmet+plate at Lv. 40, Dragonscale helmet+plate at Lv. 50. Defence tuned to monster damage like #848." Q10 "each class gets new weapons at Lv. 40 and 50." Weapon ranges per Daniel's spread quote above.

**Branch** `feat/plains-gear-40-50`. Needs #861 (cap 50). Best after 2b (the gear is Daniel Kim's) and before or with item 3 (its tuning needs the Mountains monsters' touch). If it ships before item 3, tune against the Ruins' top monsters and re-check in item 3.

### Decided and chosen numbers

| Piece | Level | Damage or Defence | Price (suggested) | Tier |
|---|---|---|---|---|
| Four Lv. 40 class weapons (one per class) | 40 | 57-66 (decided sketch) | 270 | 3 (class weapons all use 3) |
| Four Lv. 50 class weapons | 50 | 72-82 (decided sketch) | 400 | 3 |
| Obsidian helmet | 40 | about 16 | 140 | 7 |
| Obsidian plate | 40 | about 20 | 180 | 7 |
| Dragonscale helmet | 50 | about 19 | 200 | 8 |
| Dragonscale plate | 50 | about 22 | 260 | 8 |

- **Weapons**: the spread rule pinned by `shared/plainsGear.test.ts` ("each class weapon tier is one wider than the last and starts one further past its top"): widths 6, 7, 8, 9, 10 and gaps 3, 4, 5, 6. Extend that test to five tiers and `[10, 20, 30, 40, 50]`. Daniel: "don't take this as gospel, but do it according to the mob's health and levels". Confirm with a hits-to-kill table like #855's in DESIGN.md ("Class weapon tier spread"): every Ruins and Mountains monster at each map's first and last level, hits with the yardstick, hits under the gap, and seconds to kill for each class (`sustainedDps`). The pace test then decides whether 30, 40 and 50 are clear jumps (5% to 15% quicker than the level before).
- **Names**: one per class per tier, Daniel didn't choose. Follow the pattern (Apprentice, Hunter / Shadow / Knight / Sage, Ranger / Phantom / Champion / Archmage). Ask Daniel or pick and say so.
- **Defence**: the #848 rule, pinned by `shared/plainsGear.test.ts` "a full set cuts 30% to 45% off the touch of a monster at its level": for each tier, helmet + plate divided by the average touch of the monsters at that level (interpolated between the nearest monster levels; above the top monster, the top one's touch). Aim at about 40% as #848 did; each tier's helmet and plate must beat the last (Runed 11 and 13). With the start touches in this guide (wolf 38 81-91, eagle 42 89-100, yeti 46 97-109) the Lv. 40 on-level touch is about 90 (so a set of 36: 16 + 20) and Lv. 50 uses the yeti's 103 (41: 19 + 22). Recompute with the real touches.
- **Prices** follow the ladder (helmets 10, 15, 25, 35, 50, 70, 100; plates 15, 20, 30, 45, 65, 90, 130; class weapons 80, 120, 180). The test requires each tier pricier than the last.
- **Drops**: nothing to add for the 1 in 200 pool: `gearDropsAt` takes any priced piece within 3 levels of the monster, or the nearest level when none is that close. Check what your levels give: a Lv. 46 yeti's nearest piece is Lv. 50 (gap 4), so it drops Dragonscale and Lv. 50 weapons. The Great Yeti's Obsidian drop is its `BossSpec.drops` (item 3).

### Where the code is

- `shared/plainsGear.ts`: `GearSpec` (line 7; `tier: 0 | 1 | 2 | 3 | 4 | 5 | 6` must widen to 8), `GEAR` (10), `gearOfSlot`, `statOf`, `compareToWorn`, `GEAR_DROP_CHANCE` / `gearDropsAt` (156 to 171).
- `src/world/palette.ts` `tierMetal` (line 872, one colour per tier 0 to 6; add obsidian and dragonscale colours), `classWeapons` looks per class (add a fourth and fifth look each).
- `src/world/plains/gearLook.ts`: `CLASS_SIZES` (`[1, 1.1, 1.2]`, add two), `rankInClass`, `gearColour`. `GearThumb.tsx`, `FighterGear.tsx` draw from these.
- The shop (2b) lists them from `GEAR` by seller; no UI list to edit if 2b is done.
- Tests: `shared/plainsGear.test.ts` (catalogue, spread, cut, drops), `shared/plainsPace.test.ts`, `src/world/plains/gearLook.test.ts`, `convex/plains.test.ts` (buy from Daniel Kim, equip at the level, refused below it and for another class).
- Verify: `plains-bag-equip` and `plains-own-stats` read gear; grep both for the numbers you change.

### Acceptance

The catalogue tests pass with five weapon tiers and nine armour tiers, the 30% to 45% cut holds at Lv. 40 and 50, a hits-to-kill table is in DESIGN.md, the new pieces draw with their own colours and sizes on web and iOS, and Daniel Kim sells them.

## 9. Work item 3: The Mountains 1 to 3 and the Great Yeti

**Goal**, Daniel: Q2 "The Mountains 1-3: Lv. 35-39, 39-43, 43-47, through The Ruins 3 far portal, main-road chain." Q6 "Mountains 1 goats+wolves, 2 wolves+eagles, 3 eagles+yetis. Goats butt (bull charge), wolves packs, eagles dive, yeti big slow area slam." Q7 "Great Yeti in The Mountains 3, 1/10 gear drop like the Giant Snail." Q8 "Name "The Mountains" (maps The Mountains 1-3); drop "mountains" from The Highlands' Avoid list." Q16 "Great Yeti an Obsidian piece, each 1/10."

**Branch** `feat/plains-mountains`, after 2a (and 2c if its gear is to be tuned here).

### Decided

| | Decided |
|---|---|
| Map ids | `mountains1`, `mountains2`, `mountains3` (prefix `mountains` gives 2-coin spoils) |
| `recommended` | `[35, 39]`, `[39, 43]`, `[43, 47]` |
| Entry | The Ruins 3's far gate (replace the shut gate from 2a with a portal `{ to: "mountains1", ...FAR_GATE, title: "The Mountains 1" }`) |
| Chain | Main road: each far gate leads on, each near gate back; The Mountains 3 has only the way back |
| Monsters | M1 goats and wolves; M2 wolves and eagles; M3 eagles and yetis |
| Boss | Great Yeti in The Mountains 3, drops an Obsidian piece (`obsidian-helmet` or `obsidian-plate`) 1 in 10 |
| Spoils | 2 coins ("Mountains: 2 unless Daniel says otherwise") |
| Glossary | "The Mountains" in `docs/context/world.md`, and remove "mountains" from The Highlands' `_Avoid_: hills, mountains` line (line 209) |

### Numbers you tune (start values from the same model as 2a)

| Monster | Level | Spawn | Start HP | Start touch | Gait | Wander / chase | Move |
|---|---|---|---|---|---|---|---|
| Mountain goat | 36 | M1 (2 of 3) | 1,770 | 77-87 | bound | 0.45 / 0.70 | `charge` (the bull's spec as a start: a butt, so a shorter `reach` suits it) |
| Wolf | 38 | M1 (1 of 3), M2 (2 of 3) | 1,980 | 81-91 | trot | 0.45 / 0.80 | pack (below) |
| Eagle | 42 | M2 (1 of 3), M3 (2 of 3) | 2,560 | 89-100 | hop perched | 0.30 / 0.85 | `dive` |
| Yeti | 46 | M3 (1 of 3) | 3,700 | 97-109 | trot | 0.25 / 0.45 | slam (below) |
| Great Yeti (boss) | 48 | M3 | about 6x the yeti | about 1.5x the yeti's | trot | 0.25 / 0.42 | stomp |

The model's minutes a level, on #863's curve: Lv. 35 to 38 in M1 37.0 to 42.8; Lv. 39 to 42 in M2 44.3, 40.5 (Lv. 40 weapon, 9% quicker), 43.0, 45.6; Lv. 43 to 49 in M3 46.8 to 70.1. Lv. 30 to 50 hunting totals about 15 hours (14.95; Lv. 30 to 40 6.1, Lv. 40 to 50 8.8), as Daniel asked on 9 Dec. Hits a kill still climb to 24 to 43 in the Mountains with the yardstick: the HP above is unchanged, and the pace rule now has less slack (the smallest step, Lv. 34 to 35, is 1.2%), so lower HP would make some levels quicker than the one before. See Open items.

- **Goat butt**: `kind: "charge"` reuses `stepMove`'s `trample` (each step hits anyone within `radius` of the stretch covered, once; `m.trampled`), stops at trunks and `FIELD_TOP`, stands winded for `recoverMs`. Bull: `windupMs: MOVE_WINDUP_MS, flightMs: 450, gapMs: { min: 2000, max: 4800 }, triggerRange: 4.5, reach: 5, radius: 0.75, damage: { min: 75, max: 86 }, knockback: 1.8, recoverMs: 600` (damage about 1.3x touch).
- **Wolf packs**: nothing exists for this. Suggested: when a wolf starts chasing someone (`target.chasing = f.id` in `strike`, around line 1790, and wherever a monster picks a target), every wolf within a pack radius (say 4) that isn't chasing joins the chase; optionally spawn wolves near each other. Keep it in `shared/plains.ts`, room-only, no wire change. Ask Daniel if "packs" meant something else (more wolves, a pack leader).
- **Eagle dive**: the hawk's `dive` (see 2a). Eagles hit harder and could dive from further (`triggerRange`, `reach`).
- **Yeti slam**: a new `MoveKind` (for example `"slam"`): a long wind-up, then a ring centred on the yeti itself hits everyone inside (like the boss stomp, but as a `MoveSpec` so it uses the mark, the wind-up and `stepMove`'s landing). `markShape` returns `"ring"` for it; `startMove` sets `move.to` to the yeti's own spot. Phones draw the mark in `MoveFx.tsx`. Older phones never join Mountains rooms, so a new `MoveKind` value is safe; still check `isMoveKind`-style parsing on the phone tolerates it.
- **Quests**: coins continue from the Ruins (suggested M1 16/18/19, M2 18/19/21, M3 19/21/22), EXP automatic, three per map.
- **`PACED_UNTIL`** to 50 (or `MAX_LEVEL`), and the Lv. 40 weapon level added to the jump rule.

### Where the code is

Everything named in 2a, plus: `MoveKind` (line 181), `markShape` (184), `startMove` (2445), `stepMove` (2389), `trample`, the charge tests in `shared/plainsHighlands.test.ts` ("the bull charges", "the bull and the trees", "the Highlands and the fence along the top") to copy for goats. `LOCKED_SPOTS` goes empty: delete the locked-spot code then, or keep it typed for a future region, whichever leaves knip green. The `MOUNTAINS` shut-gate constant from 2a goes away with the shut gate; check `shutGateAt`, `ShutNote` and `plains-shut-note` for unused exports.

### Tests and checks

`shared/plainsMountains.test.ts` (maps, chain, trees, ladder, goat charge, wolf pack, eagle dive, yeti slam, Great Yeti spawn and drop, quests, spoils), updates as in 2a, a `plains-mountains.web.mjs` check with a seeded Lv. 43 person, `plains-quest-maps` `TOP_DOWN`, `plains-ruins` (no more shut gate), the world map layout and art.

### Acceptance

As 2a, for the Mountains: chain, teleports from 35, 39 and 43, the four behaviours, the Great Yeti's Obsidian drop 1 in 10, pace test passing to Lv. 49 with the main road through the Ruins, hits-to-kill table in DESIGN.md, world map without a locked spot, verified on web and iOS.

## 10. Open items, not decided yet

- **Elixir pack size and price.** Every potion is 300 HP a coin today (one pack, 1 coin). Elixir 250 HP and Grand elixir 400 HP don't divide into that. Options: 1 a pack each at 1 coin (Elixir 250 a coin, Grand elixir 400 a coin, the best value); or a per-potion price (for example Elixir 6 for 5 coins, Grand elixir 3 for 4 coins, both 300 a coin). Ask Daniel before 2b's potion part.
- **Daniel Kim's look** (hair, glasses, shirt colours, height) for his NPC, and whether the Outpost has anything else (a fountain that heals like the Garden's, benches). Ask Daniel.
- **Hits a kill in the Mountains.** #863 settled the Lv. 30 to 50 pace (Daniel, 9 Dec: about 15 hours, was about 25 on the old curve; Lv. 1 to 30 about 20% faster) by cutting the bar 20% to Lv. 30 and growing it 1.09 a level from there instead of 1.12. Monster HP is unchanged, so on-level monsters still need 24 to 43 hits each in the Mountains. If Daniel wants fewer hits, the lever left is a faster monster EXP growth past Lv. 30 (`MONSTER_EXP_LATE_GROWTH` 1.1) with HP lowered to match; ask him with the numbers before item 3.
- **Second-class skills and class progression past Lv. 30** (Daniel: "skill points are coming from a different pr anyway").
- **Whether high-level players should take no damage from monsters far below them.** Today every hit does at least 1 (`hitTaken` in `shared/plainsGear.ts`), so idle players are slowly worn down by Lv. 1 snails.
- **On web, holding a skill with one finger while moving the stick with another loses the skill release** (found while verifying #851; older than that PR).
- **Names**: spoil names, Lv. 40 and 50 weapon names, quest titles for six maps. Pick and say so in the PR, or ask.

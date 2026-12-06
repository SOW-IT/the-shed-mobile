# Plan: the levelling review (Lv. 1 to 30)

## Decided (Daniel, 6 Dec 2026, grill round 2: Q97 to Q106)

These answers settle this plan's open questions; where they differ from "Open questions" below, this section wins. Q106: "just put them as drafts with implementation guide for other agent to use": this stays a plan for another agent to build.

- **Q97, the Lv. 1-9 bar: yes, keep Lv. 1 quick.** Not the plan's 2,130 x 1.25^(L-10) as written (Lv. 1 would need 286 EXP, so a new player's first level would take 10-17 minutes instead of 3-5). Keep Lv. 1 at about 3-4 minutes of play (a bar of about 80-100 with green snails) and find the smoothest bar from there to Lv. 10's 2,130, accepting bigger steps a level below 10, but no zigzag (no level shorter than the one before on the right map). Re-run the model and replace the tables.
- **Q98, monster EXP: "no, monster exp doesnt change based on your lvl".** A monster's EXP is fixed by its kind (and so by its level), never scaled by the player's level: no bonus or penalty for killing above or below your level. Read that as allowing the per-monster-level rule (each kind's fixed EXP set by its level, so higher-level monsters give proportionally more, per Daniel's "increase exp received by mobs that are higher level"), and **the old monsters as well** (Daniel, 6 Dec, when asked to confirm: "old monsters as well"): the green, blue and red snails, the stump, the mushroom, the slime, the Giant Snail and The Forest 2 and 3's monsters all get their EXP from the rule.
- Quests stay outside the rule, as a bonus (Q101's QoL plan sets quest EXP).
- The other open questions: as recommended in this plan.

A plan only. Nothing here is built. It is written so an agent who has never seen this conversation can build it
without asking. Where it says "Daniel's answer", that is settled; everything under "Open questions" is a
recommendation waiting for him.

**Prerequisite: #787** (`feat/plains-forest-2-3`: The Forest 2 and 3, monster special moves, the Lv. 10+ EXP
curve). This plan is written against #787's code, not `main`: `expToNext` with `LATE_FROM`/`LATE_GROWTH`, the
forest monsters, `LEGACY_EXP_PER_KILL` and the three-quest maps all come from it. Build this only once #787 has
merged, on a branch from the `main` that has it. Every line number below is #787's (`git show
origin/feat/plains-forest-2-3:shared/plains.ts`); look the names up again before editing.

## Daniel's words

6 Dec 2026: "review the levelling system. levelling up should become harder per level (assuming they are hunting
mobs around their level), a bit harder than previous level but not out of hand. increase exp received by mobs that
are higher level according to this increase as well".

Earlier the same day (round 11, Q81 in `docs/plains/DESIGN.md`, "Round 11: the world past The Forest 1"): **+6% a
level** in time from Lv. 10, Lv. 1 to 10 left as they were. #787 built that as a bar of `2,130 × 1.12^(L − 10)` from
Lv. 10 with the new forest monsters' EXP tuned to it, and kept `80 × 1.44^(L − 1)` for Lv. 1 to 9 and the Plains and
Forest 1 monsters' EXP.

## What the review found

The model (its source is the appendix at the end; "The model" below says what it assumes) gives these minutes per
level for someone hunting on the right map for their level, with #787's numbers:

- **Lv. 1 to 9 go up and down.** Inside each Plains map a level takes about **35% longer than the last** (Lv. 4 and 5
  +38%, Lv. 7 and 8 +33%), then the next map's monsters cut it again (Lv. 3 **−25%**, Lv. 6 **−16%**). Lv. 9 to 10 is
  **+42%**.
- **Why:** a map's monsters give the same EXP for all three levels you spend there, and you only kill about 4% faster
  each level. So inside a map a level takes `bar growth ÷ 1.04` longer than the last: 1.44 ÷ 1.04 ≈ **+38%**. No
  choice of monster EXP can fix that while the bar grows 1.44 a level; the only way to make Lv. 1 to 9 smooth is a
  bar that grows less. For a level to take about X% longer than the last, the bar has to grow about
  `(1 + X) × 1.04` a level.
- **From Lv. 10, #787 is close.** 1.12 ÷ 1.04 ≈ +8% inside a map, and the forest monsters were tuned to fit:
  Lv. 11 to 17 take 2% to 9% longer each. The rough spots are where #787 has no numbers yet (The Highlands, here
  with #787's EXP line carried on: Lv. 18 +13%, 21 +14%, 24 +16%), the Lv. 20 weapon (−3%, the Lv. 20 class weapon
  is 20% stronger) and Lv. 27 to 29 (+12%, +12%, +7%: nothing is above The Highlands 3 until the Ruins open, so
  you're out-levelling its monsters).
- **Quests make it jagged on purpose.** Each map's three quests are done on arrival, so the first level or two on a
  map are quick and the last is slow (with today's quest EXP: Lv. 12 −25%, 14 +48%, 15 −26%). That isn't hunting
  "mobs around their level", so the rule is measured without quests and the quest columns are shown for information.

## Decisions this plan proposes

### (a) The bar

| | Lv. 1 to 9 | Lv. 10 to 29 |
| --- | --- | --- |
| #787 | `80 × 1.44^(L − 1)` | `2,130 × 1.12^(L − 10)` |
| **Proposed** | **`2,130 × 1.25^(L − 10)`** (counting down from Lv. 10) | `2,130 × 1.12^(L − 10)`, unchanged |

Lv. 10 to 30 keep #787's numbers exactly. Lv. 1 to 9 change, because the review shows the 1.44 bar breaks the rule
(above). The new bar meets the Lv. 10 bar with no step, so a Lv. 9 monster and a Lv. 11 one still sit on one EXP
line:

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| #787 bar | 80 | 115 | 166 | 239 | 344 | 495 | 713 | 1,027 | 1,479 | 2,130 |
| **Proposed bar** | **286** | **357** | **447** | **558** | **698** | **872** | **1,091** | **1,363** | **1,704** | 2,130 |

From Lv. 10: 2,130, 2,386, 2,672, 2,992, 3,352, 3,754 (Lv. 15), 4,204, 4,709, 5,274, 5,907, 6,615 (Lv. 20), 7,409,
8,298, 9,294, 10,410, 11,659 (Lv. 25), 13,058, 14,625, 16,380, 18,345 (Lv. 29). Lv. 30 is the cap (`expToNext` 0).
EXP to reach Lv. 10: **7,376** (was 4,658); Lv. 10 to 30 unchanged at 153,473.

### (b) Monster EXP by level

**Every monster gives `round(18 × 1.105^(level − 10))` EXP**: 18 at Lv. 10, **10.5% more for each level above** and
10.5% less for each level below. That is Daniel's "increase exp received by mobs that are higher level according to
this increase": the bar grows 12% a level from Lv. 10, a higher monster gives 10.5% more a level, and the last 1.5%
plus monsters' HP growing a little faster than your damage is what makes each level take a bit longer. The same
rule covers every monster, the Plains and Forest 1 ones included; nothing is tuned by hand any more.

| Monster | Map | Lv. | HP | EXP #787 | **EXP proposed** |
| --- | --- | --- | --- | --- | --- |
| Green snail | The Plains 1 | 1 | 24 | 2 | **7** |
| Blue snail | The Plains 2 | 3 | 45 | 4 | **9** |
| Red snail | The Plains 2 and 3 | 5 | 70 | 7 | **11** |
| Stump | The Plains 3 | 7 | 110 | 12 | **13** |
| Mushroom | The Forest 1 | 9 | 160 | 15 | **16** |
| Giant Snail (boss) | The Plains 3 | 10 | 840 | 15 | **18** (open question 3) |
| Slime | The Forest 1 | 11 | 230 | 22 | **20** |
| Horned mushroom | The Forest 2 | 12 | 250 | 23 | **22** |
| Blue slime | The Forest 2 | 14 | 310 | 28 | **27** |
| Monkey | The Forest 3 | 16 | 350 | 34 | **33** |
| Snake | The Forest 3 | 18 | 420 | 40 | **40** |
| Crab (planned) | The Beach 1 | 13 | 270* | - | **24** |
| Pig (planned) | The Beach 1 | 14 | 360* | - | **27** |
| Ribboned pig (planned) | The Beach 2 | 15 | 360* | - | **30** |
| Lobster (planned) | The Beach 2 | 16 | 370* | - | **33** |
| Deer (planned) | The Highlands 1 | 19 | 430* | - | **44** |
| Boar (planned) | The Highlands 1 and 2 | 21 | 510* | - | **54** |
| Hawk (planned) | The Highlands 2 and 3 | 23 | 610* | - | **66** |
| Bull (planned) | The Highlands 3 | 26 | 760* | - | **89** |

\* Not built yet. The HP is a placeholder this plan recommends to the Beach and Highlands PRs: the model searched
HP in steps of 10 (never less HP at a higher level) for the smoothest minutes per level. The pig and the ribboned pig
share a body, so sharing HP reads fine. The hawk's dive (hit only while it's low) and the bull's charge will make
their real kill times longer than HP alone says, so those PRs re-run the model with their final numbers and adjust
HP, never the EXP rule.

The forest monsters move by at most 2 EXP. The Plains monsters roughly triple, because their bars do too (286 at
Lv. 1 against 80): a green snail still fills about the same share of the Lv. 1 bar (41 kills, was 40).

### (c) Minutes per level

Hunting only, on the highest map open to you (The Forest 2 and 3 at Lv. 12 to 17; with The Beach instead the times
differ by under a minute and still grow every level). "With quests now" adds each map's three quests at today's
shares (10%, 20%, 30% of the bar at the map's lowest level); "with qol-fixup quests" uses the shares the qol-fixup
plan proposes as given in this plan's brief (first quest: the bar at the map's middle level times a share easing
from 1/2 at Lv. 1 to 1/4 at Lv. 25; the follow-ups 1.2 and 1.44 times the first). Times are in minutes.

| Lv | Map | Bar #787 | Bar | #787 | vs last | **Proposed** | **vs last** | With quests now | With qol-fixup quests |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | The Plains 1 | 80 | 286 | 4.1 | - | **4.2** | - | 3.7 | 1.7 |
| 2 | The Plains 1 | 115 | 357 | 5.2 | 25% | **4.6** | **9%** | 3.6 | 1.9 |
| 3 | The Plains 2 | 166 | 447 | 3.9 | −25% | **5.4** | **18%** | 4.2 | 2.3 |
| 4 | The Plains 2 | 239 | 558 | 5.4 | 38% | **6.5** | **20%** | 5.4 | 3.0 |
| 5 | The Plains 2 | 344 | 698 | 7.4 | 38% | **7.8** | **20%** | 6.4 | 6.3 |
| 6 | The Plains 3 | 495 | 872 | 6.2 | −16% | **9.2** | **18%** | 6.5 | 2.0 |
| 7 | The Plains 3 | 713 | 1,091 | 8.4 | 34% | **10.7** | **17%** | 8.1 | 4.6 |
| 8 | The Plains 3 | 1,027 | 1,363 | 11.2 | 33% | **12.4** | **16%** | 12.3 | 6.2 |
| 9 | The Forest 1 | 1,479 | 1,704 | 13.0 | 16% | **15.0** | **21%** | 10.5 | 6.8 |
| 10 | The Forest 1 | 2,130 | 2,130 | 18.4 | 42% | **18.4** | **23%** | 14.1 | 7.2 |
| 11 | The Forest 1 | 2,386 | 2,386 | 19.9 | 8% | **19.9** | **8%** | 19.8 | 12.1 |
| 12 | The Forest 2 | 2,672 | 2,672 | 20.5 | 3% | **21.3** | **7%** | 14.9 | 8.5 |
| 13 | The Forest 2 | 2,992 | 2,992 | 21.6 | 5% | **22.5** | **5%** | 16.5 | 8.5 |
| 14 | The Forest 2 | 3,352 | 3,352 | 23.4 | 9% | **24.4** | **9%** | 24.4 | 20.0 |
| 15 | The Forest 3 | 3,754 | 3,754 | 25.5 | 9% | **26.0** | **6%** | 18.0 | 11.0 |
| 16 | The Forest 3 | 4,204 | 4,204 | 26.0 | 2% | **26.4** | **2%** | 19.6 | 10.7 |
| 17 | The Forest 3 | 4,709 | 4,709 | 27.6 | 6% | **28.1** | **6%** | 28.1 | 24.7 |
| 18 | The Highlands 1 | 5,274 | 5,274 | 31.3 | 13% | **29.7** | **6%** | 20.8 | 12.0 |
| 19 | The Highlands 1 | 5,907 | 5,907 | 32.1 | 3% | **30.5** | **3%** | 22.2 | 11.9 |
| 20 | The Highlands 1 | 6,615 | 6,615 | 31.0 | −3% | **29.5** | **−3%** | 29.6 | 29.6 |
| 21 | The Highlands 2 | 7,409 | 7,409 | 35.3 | 14% | **31.2** | **6%** | 22.0 | 11.0 |
| 22 | The Highlands 2 | 8,298 | 8,298 | 37.7 | 7% | **33.4** | **7%** | 24.2 | 18.4 |
| 23 | The Highlands 2 | 9,294 | 9,294 | 40.2 | 7% | **35.6** | **7%** | 35.8 | 35.8 |
| 24 | The Highlands 3 | 10,410 | 10,410 | 46.8 | 16% | **37.7** | **6%** | 24.8 | 14.4 |
| 25 | The Highlands 3 | 11,659 | 11,659 | 50.2 | 7% | **40.4** | **7%** | 31.1 | 26.1 |
| 26 | The Highlands 3 | 13,058 | 13,058 | 53.8 | 7% | **43.3** | **7%** | 43.3 | 43.3 |
| 27 | The Highlands 3 | 14,625 | 14,625 | 60.3 | 12% | **48.5** | **12%** | 48.7 | 48.4 |
| 28 | The Highlands 3 | 16,380 | 16,380 | 67.5 | 12% | **54.4** | **12%** | 54.3 | 54.3 |
| 29 | The Highlands 3 | 18,345 | 18,345 | 72.1 | 7% | **58.1** | **7%** | 58.1 | 58.1 |

The #787 columns for The Highlands use the placeholder HP above and #787's forest EXP line carried on (deer 43,
boar 49, hawk 56, bull 66), since #787 has no Highlands numbers.

Totals, hunting only: **Lv. 1 to 10 1.3 hours** (#787 1.1), **Lv. 10 to 30 11.0 hours** (#787's model 12.4; Q81
said about 12), **12.3 hours in all**. With today's quests 10.5 hours; with qol-fixup's 8.3.

**What the pace is:** below Lv. 10 each level takes **about 17% longer** than the last (9% to 23%), from about 4
minutes at Lv. 1 to 15 at Lv. 9; it has to climb faster than 6% to get from a 4-minute Lv. 1 to the 18-minute Lv. 10
that #787 tuned the forest for. From Lv. 11 each level takes **about 6% longer** (2% to 9%). Three places don't
follow, and the plan keeps them:

- **Lv. 20, −3%:** the Lv. 20 class weapons (30-37 against 24-30). A new weapon making the next level quicker is
  the reward for buying it. Someone who doesn't buy it sees about +9%.
- **Lv. 27 and 28, +12%:** The Highlands 3 is 24-27 and nothing opens after it (the Ruins are shut), so from Lv. 27
  you're out-levelling the only map. When the Ruins open (23-26, 26-29, 29-32) their monsters on this rule bring
  these back to about +6%.
- **Lv. 9 and 10, +21% and +23%:** the jump from the Plains' small numbers to the forest's, at the top of the
  "about 17%" range. Fine for a level where you also pick a class.

### (d) Existing players

- **Lv. 10 and up: nothing changes.** Their bars are #787's.
- **Lv. 1 to 9 keep their level and their saved EXP.** Every new bar is bigger than the old one, so `settledProgress`
  never levels anyone up or down from this. What they lose is the share of the bar their EXP was: someone at Lv. 5
  with 340 EXP (4 short of the old bar, 344) now has 340 of 698. In time that is at most about 4 minutes of play
  (the most is at Lv. 5 and 6), because the kills now give more EXP too. Recommended: leave it (open question 5).
- **Nobody goes down a level.** Death still costs half the EXP towards the next level, as a share, so it costs the
  same share of a level as before.
- **Quest EXP moves with the bar** (`questExp` reads `expToNext` at the map's lowest level). With today's shares:
  The Plains 1's three quests give 29, 57, 86 (were 8, 16, 24); The Plains 2's 45, 89, 134 (17, 33, 50); The Plains
  3's 87, 174, 262 (50, 99, 149); The Forest 1's 170, 341, 511 (148, 296, 444). The Forest 2 and 3 don't change.
  Quests already claimed aren't paid again or topped up. The class quest's 1,065 (half the Lv. 10 bar) doesn't
  change.
- **Older apps** (a bundle from before this release) draw the EXP bar from their own copy of `expToNext`, so below
  Lv. 10 their bar fills against the old, smaller number and sits full (`expTrack` has `overflow: "hidden"`) until
  they update; the level, the EXP and the "+N EXP" numbers come from the room and Convex and are right. Their quest
  card shows the old quest EXP. They pick up the release over the air.

## The model

Its source is the appendix below: save it as `levelling-model.mjs` anywhere outside the repo (a `.mjs` under
`docs/` would fail `knip`'s unused-files check) and run it with Node 22. `node levelling-model.mjs` prints the
proposal; `--current` prints #787's numbers; `--beach` sends Lv. 13 to 16 to The Beach; `--quests=none|current|qol`
picks the quest EXP for the journey table; `--csv` for spreadsheets. It also exports `P`, `MONSTERS` and
`grindMinutes` so a search script can import it, and `LEVELLING_PARAMS='{"earlyGrowth":1.22}'` overrides the
proposal's numbers.

What it assumes (the yardstick #787's curve used, extended below Lv. 10):

- Below Lv. 10 a Beginner swings every 0.8 s (`SWING_MS`) with the best sword Wilfred sells for their level: Starter
  6-9, Bronze 9-12 from Lv. 3, Iron 13-17 from Lv. 6, Steel 18-23 from Lv. 9 (`GEAR` in `shared/plainsGear.ts`).
  From Lv. 10 a classed player swings once a second for one weapon roll: the Lv. 10 class weapon (24-30), the Lv. 20
  one (30-37) from Lv. 20. Every roll adds `level − 1` (`swordDamage`). No skills, crits, deaths or potions; the
  classes differ (`sustainedDps` in `shared/plainsJobs.ts`) but the shape doesn't.
- Damage is cut 10% for each level the monster is above you, to 20% at most (`dealtMultiplier`). `takenMultiplier`
  changes how many potions a level costs, not how long it takes, so it isn't in the model.
- 3 s of walking a kill. Hits a kill are whole swings (`ceil(HP ÷ damage)`).
- You hunt on the highest map whose lowest recommended level you've reached (`levelToEnter`), its spawn list in
  order (two of the first monster for each of the second), never faster than the map's `maxKillsPerMinute`.
- Quests (journey table only): each map's three quests in order, counted from the kills you make there, the forest
  quest shape (10 + 5, 20 + 10, 32 + 16) for maps not built yet.

How the numbers were picked: a grid search over the early bar growth (1.15 to 1.35), the EXP at Lv. 10 (14 to 30)
and the EXP growth (1.05 to 1.20), scoring each level's change against +18% below Lv. 10 and +6% from Lv. 11 and
Lv. 10 near 19 minutes, leaving out Lv. 20 (the weapon). One growth for every monster level did as well as separate
early and late ones, so the rule has one. A 1.22 early growth gives about +15% below Lv. 10 with Lv. 1 at 5.3
minutes and 1.5 hours to Lv. 10 (open question 2).

## Implementation

All game numbers live in `shared/plains.ts`; the room (`plains-server`, running `shared/`) and Convex read the same
file, so one edit changes both. No schema change, no new Convex function, no new message.

1. **The bar** (`shared/plains.ts`, the block above `expToNext`, #787 lines 45 to 60). Replace `EXP_BASE`,
   `EXP_GROWTH` and the derived `LATE_BASE` with:

   ```ts
   /** The bar at Lv. 10, where the early and late curves meet. */
   const LEVEL_10_BAR = 2130;
   /** Below Lv. 10 each bar is 1.25 times the one before (levelling review, 6 Dec 2026): about 17% more time a level. */
   const EARLY_GROWTH = 1.25;
   const LATE_FROM = 10;
   const LATE_GROWTH = 1.12;
   export const expToNext = (level: number) => {
     if (level >= MAX_LEVEL) return 0;
     const at = Math.max(1, level);
     return Math.round(LEVEL_10_BAR * (at < LATE_FROM ? EARLY_GROWTH : LATE_GROWTH) ** (at - LATE_FROM));
   };
   ```

   Keep the doc comments' history short: say the 4 Dec curve (80 × 1.44) and #787's 1.12 are what this replaced
   and kept. `classQuestExp` (half the Lv. 10 bar) doesn't change.

2. **The rule** (`shared/plains.ts`, above `MONSTERS`):

   ```ts
   /**
    * A monster's EXP by its level (levelling review, Daniel 6 Dec 2026: "increase exp received by mobs that are
    * higher level according to this increase"): 18 at Lv. 10 and 10.5% more a level above, 10.5% less a level below.
    */
   const MONSTER_EXP_AT_10 = 18;
   const MONSTER_EXP_GROWTH = 1.105;
   export const monsterExp = (level: number) => Math.max(1, Math.round(MONSTER_EXP_AT_10 * MONSTER_EXP_GROWTH ** (level - 10)));
   ```

   In `MONSTERS`, set every `exp:` to `monsterExp(<its level>)` (for example `exp: monsterExp(1)` for the green
   snail), the Giant Snail included unless Daniel answers open question 3 otherwise. Keep the `exp` field on
   `MonsterSpec`: `shareExp` (#787 line 1263) and `maxExpPerKill` (line 2049) read it. Drop the per-monster EXP
   history comments that this makes stale (the mushroom's and slime's "was 18 EXP"); keep their level and HP history.

3. **Old rooms during the release** (`LEGACY_EXP_PER_KILL`, #787 line 2047). Convex deploys before the room
   (`eas-update.yml`: the `plains` job needs `convex`), so for a minute or two a room on #787's numbers saves into
   Convex with these. Where a map's best EXP a kill goes down, Convex would cap those claims: The Forest 1's best
   goes 22 → 20 and The Forest 2's 28 → 27. Set `LEGACY_EXP_PER_KILL = { forest1: 22, forest2: 28 }` (replacing
   `forest1: 30`, which #785's comment says to drop with the next change to these monsters; this is it), with a
   comment to drop both with the next change. Every other map's best goes up or stays, which old rooms can't
   exceed. If #787's merged numbers differ from the ones above, recompute this from them.

4. **Quest EXP**: nothing to change; `questExp` (line 2178) follows the bar. If the qol-fixup plan has been built
   first, its formula reads the bar too; re-run the model with `--quests=qol` and put the numbers in the as-built
   section.

5. **The app**: nothing to change. The HUD's EXP bar (`PlainsView.tsx`, `need = expToNext(level)`), the Bag, the
   quest card and the Skills card all read `shared/plains.ts`.

6. **Comments and copy that quote the old curve**: grep `shared/`, `src/world/plains/`, `convex/` and
   `docs/context/world.md` for `1.44`, `80 \*` and `EXP_BASE` and update them.

### Tests

- `shared/plains.test.ts`, #787's "the EXP bar grows 1.44 times a level from 80 to Lv. 10, then 1.12 times a level
  to 30" (#787 line 114): rename it for 1.25 and 1.12, pin the first ten bars as in (a) (`286, 357, 447, 558, 698,
  872, 1091, 1363, 1704, 2130`; the rest are unchanged), the ratio check below Lv. 10 at `toBeCloseTo(1.25, 2)`, the
  total to Lv. 10 at 7,376 (153,473 from 10 to 30 unchanged), `gainExp({ level: 1, exp: 0 }, 7376)` to Lv. 10 and
  `gainExp({ level: 1, exp: 0 }, 20908)` to Lv. 15 (were 4,658 and 18,190).
- #787's "a quarter of an hour to an hour a level from 10 to 15" (line 1219) still passes (Forest 1's EXP a kill
  averages 17.3 before and after), but it measures against the 4 Dec design's kill rates. Replace it with the pace
  test below.
- `shared/plains.test.ts`: `monsterExp` gives the table in (b) for Lv. 1 to 26, and **every `MONSTERS` entry's
  `exp` equals `monsterExp(level)`** (so a new monster can't skip the rule).
- **A pace test**, new `shared/plainsPace.test.ts`: port `grindMinutes` from the model into the test, reading the
  real `MONSTERS`, `PLAINS` (spawn lists, `recommended`, `maxKillsPerMinute`), `GEAR` swords and `dealtMultiplier`,
  for every map that exists. Assert each level from 2 to 29 takes at least as long as the one before (Lv. 20 at least
  95%, for the weapon), at most 25% longer below Lv. 11 and at most 13% longer from Lv. 11. Keep the model's
  assumptions as named constants at the top of the test. The Beach and Highlands PRs then can't add monsters that
  break the pace without this test saying so. Keep it under `shared/` so `knip` sees it as a test, not dead code.
- `shared/plains.test.ts` / `shared/plainsForest.test.ts` (#787): any quest EXP or kill EXP they pin (Forest 1 quest
  EXP 148/296/444 → 170/341/511; Plains quest EXP above; slime 22 → 20, and so on). The quest EXP tests at #787
  lines 973 to 981 compute from `expToNext` and need no change. `plainsForest.test.ts`'s "each monster is two levels
  above the last … and harder each time" (line 76) still holds on the rule (20, 22, 27, 33, 40).
- `convex/plains.test.ts`: tests that save green-snail claims and expect a level up or a carry-over were written for
  80 and 115. At #787 (lines 129 to 230): `claim(1, { exp: 90, kills: 55 })` expecting Lv. 2 with 10 EXP (now Lv. 1
  with 90: use `exp: 296` for Lv. 2 with 10, keeping `kills` high enough for the per-kill cap of 7); the death and
  fled tests' halves; the carry-over test that patches `{ level: 7, exp: 979 }` and expects Lv. 8 with 266 (under
  the new Lv. 7 bar of 1,091 that no longer carries: use `exp: 1200` and expect Lv. 8 with 109). Work each one out
  from the new bars rather than copying these.
- `convex/plains.test.ts`: a Forest 1 claim at 22 EXP a kill and a Forest 2 claim at 28 a kill are still accepted
  whole (the legacy ceilings).
- Run `npm run typecheck`, `npx eslint . --max-warnings 0`, `npx knip`, `npm run test:coverage`.

### Verify and hand-test

- `node scripts/verify.mjs --dry-run` first. This changes numbers only (`shared/plains.ts`), no screen layout, so
  expect the plan to be the World area's web checks, which run on GitHub ("Verify web"); cite that run in the PR.
- Hand-test on web against a private local Convex and a local room (AGENT-LESSONS: wrangler dev with
  `EXPO_PUBLIC_PLAINS_ROOM_URL`): a fresh Lv. 1 account's EXP bar reads "0 of 286 EXP"; a green snail gives
  "+7 EXP"; The Plains 1's first quest pays 29 EXP; a profile patched to `{ level: 5, exp: 343 }` stays Lv. 5 with
  343 of 698 (no level up, no level down). Screenshot the HUD's EXP bar and the quest card, seeded names only.
- Re-run the model and paste its tables into the as-built section if any number moved while building.

### Docs when built

- `docs/plains/DESIGN.md`: a "The levelling review as built" section (Daniel's words and date, the bar, the rule,
  the minutes table, the three exceptions, what existing players see), and a one-line pointer from Q74's and #787's
  curve notes to it, so nobody builds from the old numbers.
- `docs/context/world.md`: the **Level** entry is stale ("from 1 to 15 … grows 1.44 times a level, from 100"):
  rewrite it as "from 1 to 30; the EXP to the next level grows 1.25 times a level up to Lv. 10 (2,130) and 1.12
  times after". Add to **Monster level**: "a monster gives 18 EXP at Lv. 10 and 10.5% more for each level above".
- `changelog.d/<branch>.md` (### Changed): the new Lv. 1 to 9 bars and every monster's EXP from one rule.

## Open questions (with recommendations)

1. **Change the Lv. 1 to 9 bar** (Q81 kept it)? *Recommended: yes*, to `2,130 × 1.25^(L − 10)`: with 1.44 a
   level, a Plains map's levels take about 35% longer each and the next map cuts the time by up to 25%, which no
   monster EXP can fix. The alternative is to keep 1.44 and accept that sawtooth below Lv. 10 (it's about an hour
   of play) while applying the EXP rule from Lv. 9 only.
2. **How fast below Lv. 10?** *Recommended: about +17% a level* (early growth 1.25: Lv. 1 about 4 minutes, 1.3 hours
   to Lv. 10). Gentler: 1.22 (about +15%, Lv. 1 5.3 minutes, 1.5 hours to Lv. 10). Steeper than 6% is needed either
   way to get from a quick Lv. 1 to #787's 18-minute Lv. 10.
3. **The Giant Snail's EXP**: on the rule (18, was 15) or a boss multiple? *Recommended: on the rule.* Its reward is
   the class quest (1,065 EXP); it respawns every 3 to 5 minutes and shares its EXP with everyone who hit it, so a
   big EXP would make camping it the best way to level.
4. **The three exceptions** (Lv. 20 −3% for the new weapon; Lv. 27 and 28 +12% until the Ruins open; Lv. 9 and 10
   about +22%)? *Recommended: keep them.* Smoothing them would need a hand-made bar or per-map EXP, which is what
   the single rule removes.
5. **Lv. 1 to 9 players' saved EXP**: leave it, or scale it to the same share of the new bar? *Recommended: leave
   it.* The most anyone loses is about 4 minutes of play, and scaling needs a marker on every profile (which curve
   its EXP was earned on) or a one-off migration run on production.
6. **Quests and the pace**: quests land on arrival, so a map's first levels are quick and its last slow. *Recommended:
   measure the rule on hunting only and leave quests as a bonus on top.* If qol-fixup's quest sizes are built
   (about 1.8 bars a map), arrival levels take about half as long as hunting alone; Daniel to say if that much is
   wanted.
7. **The Beach and Highlands HP**: *Recommended: start their PRs from the placeholders in (b)* and re-run the model
   with their moves (the hawk only hittable after a dive, the bull's charge) before fixing HP. EXP stays on the rule.
8. **Order**: *Recommended: its own PR right after #787 merges*, before The Beach. It moves #787's forest EXP by 1
   or 2 and adds `LEGACY_EXP_PER_KILL` entries that assume #787's numbers are live.

## Appendix: the model

```js
// The Plains levelling pace model (docs/plains/plans/levelling-review.md, "Appendix: the model"). Save as levelling-model.mjs.
//
// Usage:
//   node levelling-model.mjs            # the proposal: grind table, journey table, EXP table
//   node levelling-model.mjs --current  # the numbers in #787 (feat/plains-forest-2-3)
//   add --beach to send Lv. 13-16 to The Beach 1 and 2 instead of The Forest 2 and 3
//   add --quests=none|current|qol to choose the quest EXP in the journey table (default: current for --current, qol otherwise)
//   add --csv for comma-separated rows
//
// What it assumes (the yardstick #787's forest monsters were tuned with, extended below Lv. 10):
// - Below Lv. 10 a Beginner swings every 0.8 s (SWING_MS) with the best sword Wilfred sells for their level
//   (Starter 6-9, Bronze 9-12 from Lv. 3, Iron 13-17 from Lv. 6, Steel 18-23 from Lv. 9). From Lv. 10 a classed
//   player swings once a second for one weapon roll (share 1): the Lv. 10 class weapon (24-30), the Lv. 20 one
//   (30-37) from Lv. 20. Every roll adds level - 1 (swordDamage). No skills, no crits, no misses, no deaths.
// - Each kill also costs 3 s of walking and waiting for a spawn.
// - Damage dealt is cut 10% a level the monster is above you, to 20% at most (dealtMultiplier). EXP per kill is the
//   monster's whole EXP (one player alone).
// - A player hunts on the highest map whose lowest recommended level they have reached (levelToEnter), the
//   map's monster list in its spawn ratio (two of the first kind for each of the second).
// - Kills a minute never pass the map's maxKillsPerMinute (Convex's credit cap).
// - Monsters not built yet (The Beach, The Highlands) use placeholder HP (below), recommended for their PRs. The
//   hawk's dive and the bull's charge will make their real kill times longer: re-run this with their final numbers.

const args = process.argv.slice(2);
const CURRENT = args.includes("--current");
const BEACH = args.includes("--beach");
const CSV = args.includes("--csv");
const questArg = (args.find((a) => a.startsWith("--quests=")) ?? "").split("=")[1];
const QUEST_MODE = questArg || (CURRENT ? "current" : "qol");

const MAX_LEVEL = 30;
const BEGINNER_SWING_S = 0.8;
const CLASSED_SWING_S = 1.0;
const WALK_S = 3;

// ---- The EXP bar -----------------------------------------------------------------------------------------------
const EARLY = (L) => Math.round(80 * 1.44 ** (L - 1)); // Lv. 1-9, unchanged since 4 Dec
const LATE = (L) => Math.round(2130 * (CURRENT ? 1.12 : P.lateGrowth) ** (L - 10)); // #787: 1.12 from Lv. 10
// The proposal: the bar below Lv. 10 grows 1.25 a level down from 2,130 (was 1.44 up from 80), 1.12 from Lv. 10
// (#787), and every monster gives 18 EXP at Lv. 10, 10.5% more a level above and 10.5% less a level below.
export const P = { earlyGrowth: 1.25, lateGrowth: 1.12, e10: 18, g: 1.105 };
if (process.env.LEVELLING_PARAMS) Object.assign(P, JSON.parse(process.env.LEVELLING_PARAMS));
const PROPOSED_BAR = (L) => (L < 10 ? Math.round(2130 / P.earlyGrowth ** (10 - L)) : LATE(L));
const bar = (L) => (L >= MAX_LEVEL ? 0 : CURRENT ? (L < 10 ? EARLY(L) : LATE(L)) : PROPOSED_BAR(L));

// ---- Monsters --------------------------------------------------------------------------------------------------
// [level, hp, EXP in #787]
export const MONSTERS = {
  "green-snail": [1, 24, 2],
  "blue-snail": [3, 45, 4],
  "red-snail": [5, 70, 7],
  stump: [7, 110, 12],
  mushroom: [9, 160, 15],
  slime: [11, 230, 22],
  "horned-mushroom": [12, 250, 23],
  "blue-slime": [14, 310, 28],
  monkey: [16, 350, 34],
  snake: [18, 420, 40],
  // Planned (Q82), not built yet. HP: the plan's recommended placeholders for the Beach and Highlands PRs, picked
  // with this model so each level takes a bit longer than the last (searched in 10s, never less HP at a higher
  // level). EXP in --current mode: #787's forest line carried on (about +3 a level), only for comparison.
  crab: [13, 270, 26],
  pig: [14, 360, 28],
  "ribboned-pig": [15, 360, 31],
  lobster: [16, 370, 34],
  deer: [19, 430, 43],
  boar: [21, 510, 49],
  hawk: [23, 610, 56],
  bull: [26, 760, 66],
};

// The proposal's rule: EXP by monster level (the plan's "Monster EXP by level").
const ruleExp = (m) => Math.max(1, Math.round(P.e10 * P.g ** (m - 10)));
const expOf = (kind) => (CURRENT ? MONSTERS[kind][2] : ruleExp(MONSTERS[kind][0]));

// ---- Maps ------------------------------------------------------------------------------------------------------
// [id, recommended low, high, spawn list, maxKillsPerMinute, quests: [goal by kind, share step 0/1/2]]
const forestShape = (a, b) => [{ [a]: 10, [b]: 5 }, { [a]: 20, [b]: 10 }, { [a]: 32, [b]: 16 }];
const MAPS = [
  ["plains1", 1, 3, ["green-snail"], 60, [{ "green-snail": 12 }, { "green-snail": 24 }, { "green-snail": 40 }]],
  ["plains2", 3, 6, ["blue-snail", "blue-snail", "red-snail"], 40, [{ "blue-snail": 12 }, { "blue-snail": 20, "red-snail": 10 }, { "blue-snail": 30, "red-snail": 20 }]],
  ["plains3", 6, 9, ["red-snail", "stump", "stump"], 30, [{ stump: 10 }, { stump: 20, "red-snail": 10 }, { stump: 25, "red-snail": 20 }]],
  ["forest1", 9, 12, ["mushroom", "mushroom", "slime"], 20, forestShape("mushroom", "slime")],
  ["forest2", 12, 15, ["horned-mushroom", "horned-mushroom", "blue-slime"], 20, forestShape("horned-mushroom", "blue-slime")],
  ["beach1", 13, 14, ["crab", "crab", "pig"], 20, forestShape("crab", "pig")],
  ["forest3", 15, 18, ["monkey", "monkey", "snake"], 20, forestShape("monkey", "snake")],
  ["beach2", 15, 16, ["ribboned-pig", "ribboned-pig", "lobster"], 20, forestShape("ribboned-pig", "lobster")],
  ["highlands1", 18, 21, ["deer", "deer", "boar"], 20, forestShape("deer", "boar")],
  ["highlands2", 21, 24, ["boar", "boar", "hawk"], 20, forestShape("boar", "hawk")],
  ["highlands3", 24, 27, ["hawk", "hawk", "bull"], 20, forestShape("hawk", "bull")],
];
const mapNamed = (id) => MAPS.find((m) => m[0] === id);
const ROUTE = ["plains1", "plains2", "plains3", "forest1", "forest2", "forest3", "highlands1", "highlands2", "highlands3"];
const BEACH_ROUTE = ["plains1", "plains2", "plains3", "forest1", "forest2", "beach1", "beach2", "forest3", "highlands1", "highlands2", "highlands3"];
// With --beach: Lv. 13-14 hunt The Beach 1, Lv. 15-16 The Beach 2, then The Forest 3 from Lv. 17.
const mapFor = (L) => {
  if (BEACH && L >= 13 && L <= 14) return mapNamed("beach1");
  if (BEACH && L >= 15 && L <= 16) return mapNamed("beach2");
  return [...ROUTE].reverse().map(mapNamed).find((m) => m[1] <= L);
};

// ---- Damage and kills ------------------------------------------------------------------------------------------
const weapon = (L) => (L >= 20 ? [30, 37] : L >= 10 ? [24, 30] : L >= 9 ? [18, 23] : L >= 6 ? [13, 17] : L >= 3 ? [9, 12] : [6, 9]);
const swingS = (L) => (L >= 10 ? CLASSED_SWING_S : BEGINNER_SWING_S);
const dealt = (L, m) => Math.max(0.2, 1 - 0.1 * Math.max(0, m - L));
const killSeconds = (L, kind) => {
  const [m, hp] = MONSTERS[kind];
  const [a, b] = weapon(L);
  const perSwing = ((a + b) / 2 + L - 1) * dealt(L, m);
  return Math.ceil(hp / perSwing) * swingS(L) + WALK_S;
};
// One spawn cycle of a map (2:1), its seconds and EXP.
const cycle = (L, map) => {
  let s = 0, e = 0;
  for (const kind of map[3]) { s += killSeconds(L, kind); e += expOf(kind); }
  const kills = map[3].length;
  const cap = map[4];
  s = Math.max(s, (kills * 60) / cap);
  return { s, e, kills };
};
const expPerMinute = (L, map = mapFor(L)) => { const c = cycle(L, map); return (c.e * 60) / c.s; };

// ---- Quests ----------------------------------------------------------------------------------------------------
const SHARES = [0.1, 0.2, 0.3];
const qolShare = (mid) => (mid >= 25 ? 0.25 : 0.5 - (0.25 * (mid - 1)) / 24);
const questExp = (map, step) => {
  if (QUEST_MODE === "none") return 0;
  if (QUEST_MODE === "current") return Math.round(bar(map[1]) * SHARES[step]);
  const mid = Math.floor((map[1] + map[2]) / 2);
  return Math.round(bar(mid) * qolShare(mid) * [1, 1.2, 1.44][step]);
};

// ---- Tables ----------------------------------------------------------------------------------------------------
const pad = (s, n) => String(s).padStart(n);
const print = (head, rows) => {
  if (CSV) { console.log(head.join(",")); rows.forEach((r) => console.log(r.join(","))); return; }
  const w = head.map((h, i) => Math.max(String(h).length, ...rows.map((r) => String(r[i]).length)));
  console.log("| " + head.map((h, i) => String(h).padEnd(w[i])).join(" | ") + " |");
  console.log("| " + w.map((n) => "-".repeat(n)).join(" | ") + " |");
  rows.forEach((r) => console.log("| " + r.map((c, i) => pad(c, w[i])).join(" | ") + " |"));
};

export const grindMinutes = () => Array.from({ length: MAX_LEVEL - 1 }, (_, i) => bar(i + 1) / expPerMinute(i + 1));

const main = () => {
// 1. Grinding only: minutes for each level on the map for that level.
const grind = [];
let prev = null;
for (let L = 1; L < MAX_LEVEL; L++) {
  const map = mapFor(L);
  const min = bar(L) / expPerMinute(L, map);
  grind.push([L, map[0], bar(L), (cycle(L, map).e / cycle(L, map).kills).toFixed(1), ((cycle(L, map).kills * 60) / cycle(L, map).s).toFixed(1), min.toFixed(1), prev ? `${((min / prev - 1) * 100).toFixed(0)}%` : ""]);
  prev = min;
}
console.log(`\nGrinding only (${CURRENT ? "#787" : "proposal"}${BEACH ? ", Beach route" : ""})\n`);
print(["Lv", "Map", "Bar", "EXP/kill", "Kills/min", "Minutes", "vs last"], grind);
const total = grind.reduce((s, r) => s + +r[5], 0);
console.log(`\nTotal Lv. 1-30: ${(total / 60).toFixed(1)} h; Lv. 1-10: ${(grind.slice(0, 9).reduce((s, r) => s + +r[5], 0) / 60).toFixed(1)} h; Lv. 10-30: ${(grind.slice(9).reduce((s, r) => s + +r[5], 0) / 60).toFixed(1)} h`);

// 2. The journey: kill by kill, with each map's three quests done in order while hunting there.
const journey = () => {
  let L = 1, exp = 0, t = 0, since = 0;
  const rows = [];
  const done = new Set();
  let onMap = null, step = 0, counts = {}, k = 0, questGot = 0;
  while (L < MAX_LEVEL) {
    const map = mapFor(L);
    if (onMap !== map[0]) { onMap = map[0]; step = done.has(map[0]) ? 3 : 0; counts = {}; k = 0; }
    const kind = map[3][k++ % map[3].length];
    const c = cycle(L, map);
    t += (killSeconds(L, kind) * c.s) / map[3].reduce((s, x) => s + killSeconds(L, x), 0);
    exp += expOf(kind);
    counts[kind] = (counts[kind] ?? 0) + 1;
    if (step < 3) {
      const goal = map[5][step];
      if (Object.entries(goal).every(([g, n]) => (counts[g] ?? 0) >= n)) {
        const q = questExp(map, step);
        exp += q; questGot += q; step++; counts = {};
        if (step === 3) done.add(map[0]);
      }
    }
    while (L < MAX_LEVEL && exp >= bar(L)) {
      exp -= bar(L);
      rows.push({ L, map: map[0], min: (t - since) / 60, quest: questGot });
      questGot = 0;
      since = t; L++;
    }
  }
  return rows;
};
const j = journey();
console.log(`\nThe journey, quests: ${QUEST_MODE}${BEACH ? ", Beach route" : ""}\n`);
print(["Lv", "Map", "Quest EXP in it", "Minutes", "vs last"], j.map((r, i) => [r.L, r.map, r.quest, r.min.toFixed(1), i ? `${((r.min / j[i - 1].min - 1) * 100).toFixed(0)}%` : ""]));
console.log(`\nTotal Lv. 1-30: ${(j.reduce((s, r) => s + r.min, 0) / 60).toFixed(1)} h`);

// 3. EXP per monster.
console.log(`\nEXP per monster (${CURRENT ? "#787" : "rule"})\n`);
print(["Monster", "Lv", "HP", "EXP #787", "EXP rule"], Object.entries(MONSTERS).map(([k, [m, hp, e]]) => [k, m, hp, e, ruleExp(m)]));
};
if (import.meta.url === `file://${process.argv[1]}`) main();
```

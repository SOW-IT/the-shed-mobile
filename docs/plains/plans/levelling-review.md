# The levelling review (Lv. 1 to 30)

**Built in #789** (6 Dec 2026). "As built" below is what the game does now. The proposal's tables (a 1.25 bar below
Lv. 10 and `18 × 1.105^(L − 10)` monster EXP) were replaced by the real ones after Daniel's round 2 answers; the
proposal is in this file's history on the PR branch.

## Decided (Daniel, 6 Dec 2026, grill round 2: Q97 to Q106)

These answers settled the proposal's open questions (in this file's history); where they differed, these won. Q106: "just put them as drafts with implementation guide for other agent to use": another agent built it, in #789.

- **Q97, the Lv. 1-9 bar: yes, keep Lv. 1 quick.** Not the plan's 2,130 x 1.25^(L-10) as written (Lv. 1 would need 286 EXP, so a new player's first level would take 10-17 minutes instead of 3-5). Keep Lv. 1 at about 3-4 minutes of play (a bar of about 80-100 with green snails) and find the smoothest bar from there to Lv. 10's 2,130, accepting bigger steps a level below 10, but no zigzag (no level shorter than the one before on the right map). Re-run the model and replace the tables.
- **Q98, monster EXP: "no, monster exp doesnt change based on your lvl".** A monster's EXP is fixed by its kind (and so by its level), never scaled by the player's level: no bonus or penalty for killing above or below your level. Read that as allowing the per-monster-level rule (each kind's fixed EXP set by its level, so higher-level monsters give proportionally more, per Daniel's "increase exp received by mobs that are higher level"), and **the old monsters as well** (Daniel, 6 Dec, when asked to confirm: "old monsters as well"): the green, blue and red snails, the stump, the mushroom, the slime, the Giant Snail and The Forest 2 and 3's monsters all get their EXP from the rule.
- Quests stay outside the rule, as a bonus (Q101's QoL plan sets quest EXP).
- The other open questions: as recommended in this plan.

How the brief settled the rest (6 Dec): the Giant Snail is on the rule; the three exceptions stay, measured again on
the final numbers; Lv. 1 to 9 players' saved EXP is left as it is, with no migration; built at once, before The Beach.
Quest EXP stays as it is (`questExp` reads the bar, so it moves with it); the QoL plan (#792) changes it later.

## As built

All the numbers live in `shared/plains.ts`, which the room and Convex both run, so one edit changes both. No schema
change, no new Convex function, no new message. Times are minutes of hunting on the right map with the model's
yardstick ("The model" below); `shared/plainsPace.test.ts` runs the same model on the real `MONSTERS`, `PLAINS` and
`GEAR` and fails if a level gets quicker than the one before.

### The bar (`expToNext`)

- **Below Lv. 10** it counts down from Lv. 10's 2,130: each bar is **1.29 times the one before**, and **1.71 times
  on the first level of a new map** (Lv. 3, 6 and 9: The Plains 2, The Plains 3 and The Forest 1 open there). The
  monsters' EXP jumps when you change map, so the bar jumps with it there and grows less inside a map.
- **From Lv. 10**: `2,130 × 1.12^(L − 10)`, #787's, unchanged.

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Before (`80 × 1.44^(L − 1)`) | 80 | 115 | 166 | 239 | 344 | 495 | 713 | 1,027 | 1,479 | 2,130 |
| **Now** | **92** | **119** | **204** | **263** | **339** | **580** | **749** | **966** | **1,651** | 2,130 |

From Lv. 10: 2,130, 2,386, 2,672, 2,992, 3,352, 3,754 (Lv. 15), 4,204, 4,709, 5,274, 5,907, 6,615 (Lv. 20), 7,409,
8,298, 9,294, 10,410, 11,659 (Lv. 25), 13,058, 14,625, 16,380, 18,345 (Lv. 29); Lv. 30 is the cap (`expToNext` 0).
EXP to reach Lv. 10: **4,963** (was 4,658). Lv. 10 to 30: 153,473, unchanged.

### Monster EXP (`monsterExp`)

A monster's EXP comes from its level alone: **3 at Lv. 1, rising evenly (about 23% a level) to 20 at Lv. 10, then
10% more a level**. Your own level never changes it (Q98). Every `MONSTERS` entry is `exp: monsterExp(<its level>)`,
the Giant Snail included, and a test fails if one isn't. It is piecewise by monster level because one growth can't
give both a quick Lv. 1 (a green snail worth a thirtieth of the first bar) and the forest's numbers.

| Monster | Map | Lv. | HP | EXP before | **EXP now** |
| --- | --- | --- | --- | --- | --- |
| Green snail | The Plains 1 | 1 | 24 | 2 | **3** |
| Blue snail | The Plains 2 | 3 | 45 | 4 | **5** |
| Red snail | The Plains 2 and 3 | 5 | 70 | 7 | **7** |
| Stump | The Plains 3 | 7 | 110 | 12 | **11** |
| Mushroom | The Forest 1 | 9 | 160 | 15 | **16** |
| Giant Snail (boss) | The Plains 3 | 10 | 840 | 15 | **20** |
| Slime | The Forest 1 | 11 | 230 | 22 | **22** |
| Horned mushroom | The Forest 2 | 12 | 250 | 23 | **24** |
| Blue slime | The Forest 2 | 14 | 310 | 28 | **29** |
| Monkey | The Forest 3 | 16 | 350 | 34 | **35** |
| Snake | The Forest 3 | 18 | 420 | 40 | **43** |

For the maps still to come, the rule gives: crab (13) 27, pig (14) 29, ribboned pig (15) 32, lobster (16) 35, deer
(19) 47, boar (21) 57, hawk (23) 69, bull (26) 92. Their PRs set HP, never EXP, and check `plainsPace.test.ts`.

A green snail is now a thirtieth of the Lv. 1 bar (31 kills, was 40), so Lv. 1 takes about 3 minutes (was 4).

### Minutes per level, the maps that exist

Hunting only, on the highest map open to you. "Now, with quests" adds each map's three quests at today's shares.

| Lv | Map | Bar before | **Bar now** | Minutes before | vs last | **Minutes now** | **vs last** | Now, with quests |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | The Plains 1 | 80 | **92** | 4.1 | - | **3.2** | **-** | 2.9 |
| 2 | The Plains 1 | 115 | **119** | 5.2 | +25% | **3.6** | **+13%** | 3.1 |
| 3 | The Plains 2 | 166 | **204** | 3.9 | −25% | **4.2** | **+18%** | 3.9 |
| 4 | The Plains 2 | 239 | **263** | 5.4 | +38% | **5.2** | **+24%** | 4.4 |
| 5 | The Plains 2 | 344 | **339** | 7.4 | +38% | **6.4** | **+24%** | 5.3 |
| 6 | The Plains 3 | 495 | **580** | 6.2 | −16% | **7.8** | **+21%** | 5.8 |
| 7 | The Plains 3 | 713 | **749** | 8.4 | +34% | **9.4** | **+20%** | 7.0 |
| 8 | The Plains 3 | 1,027 | **966** | 11.2 | +33% | **11.2** | **+20%** | 11.1 |
| 9 | The Forest 1 | 1,479 | **1,651** | 13.0 | +16% | **14.0** | **+25%** | 9.7 |
| 10 | The Forest 1 | 2,130 | **2,130** | 18.4 | +42% | **17.8** | **+27%** | 13.6 |
| 11 | The Forest 1 | 2,386 | **2,386** | 19.9 | +8% | **19.1** | **+8%** | 19.2 |
| 12 | The Forest 2 | 2,672 | **2,672** | 20.5 | +3% | **19.7** | **+3%** | 13.8 |
| 13 | The Forest 2 | 2,992 | **2,992** | 21.6 | +5% | **20.7** | **+5%** | 15.1 |
| 14 | The Forest 2 | 3,352 | **3,352** | 23.4 | +9% | **22.5** | **+9%** | 22.6 |
| 15 | The Forest 3 | 3,754 | **3,754** | 25.5 | +9% | **24.4** | **+8%** | 17.1 |
| 16 | The Forest 3 | 4,204 | **4,204** | 26.0 | +2% | **24.8** | **+2%** | 18.2 |
| 17 | The Forest 3 | 4,709 | **4,709** | 27.6 | +6% | **26.4** | **+6%** | 26.4 |
| 18 | The Forest 3 | 5,274 | **5,274** | 28.5 | +3% | **27.2** | **+3%** | 27.2 |
| 19 | The Forest 3 | 5,907 | **5,907** | 31.9 | +12% | **30.5** | **+12%** | 30.3 |
| 20 | The Forest 3 | 6,615 | **6,615** | 31.6 | −1% | **30.2** | **−1%** | 30.3 |
| 21 | The Forest 3 | 7,409 | **7,409** | 35.4 | +12% | **33.9** | **+12%** | 33.9 |
| 22 | The Forest 3 | 8,298 | **8,298** | 39.7 | +12% | **37.9** | **+12%** | 37.9 |
| 23 | The Forest 3 | 9,294 | **9,294** | 44.5 | +12% | **42.5** | **+12%** | 42.5 |
| 24 | The Forest 3 | 10,410 | **10,410** | 49.8 | +12% | **47.6** | **+12%** | 47.5 |
| 25 | The Forest 3 | 11,659 | **11,659** | 55.8 | +12% | **53.3** | **+12%** | 53.4 |
| 26 | The Forest 3 | 13,058 | **13,058** | 58.4 | +5% | **55.9** | **+5%** | 55.7 |
| 27 | The Forest 3 | 14,625 | **14,625** | 65.5 | +12% | **62.6** | **+12%** | 62.7 |
| 28 | The Forest 3 | 16,380 | **16,380** | 70.8 | +8% | **67.6** | **+8%** | 67.5 |
| 29 | The Forest 3 | 18,345 | **18,345** | 79.3 | +12% | **75.8** | **+12%** | 75.9 |

Totals, hunting only: **Lv. 1 to 10: 65 minutes** (was 65), **Lv. 10 to 30: 12.3 hours** (was 12.9), **13.4 hours
in all** (was 14.0); with quests 12.7 hours (was 13.3).

With The Highlands as planned (the plan's placeholder HP, EXP on the rule), Lv. 18 to 29 would be:

| Lv | Map | Bar before | **Bar now** | Minutes before | vs last | **Minutes now** | **vs last** | Now, with quests |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 18 | The Highlands 1 | 5,274 | **5,274** | 31.3 | +13% | **27.9** | **+6%** | 19.4 |
| 19 | The Highlands 1 | 5,907 | **5,907** | 32.1 | +3% | **28.7** | **+3%** | 21.1 |
| 20 | The Highlands 1 | 6,615 | **6,615** | 31.0 | −3% | **27.7** | **−3%** | 27.9 |
| 21 | The Highlands 2 | 7,409 | **7,409** | 35.3 | +14% | **29.7** | **+7%** | 20.8 |
| 22 | The Highlands 2 | 8,298 | **8,298** | 37.7 | +7% | **31.7** | **+7%** | 23.1 |
| 23 | The Highlands 2 | 9,294 | **9,294** | 40.2 | +7% | **33.9** | **+7%** | 34.0 |
| 24 | The Highlands 3 | 10,410 | **10,410** | 46.8 | +16% | **36.2** | **+7%** | 24.8 |
| 25 | The Highlands 3 | 11,659 | **11,659** | 50.2 | +7% | **38.9** | **+7%** | 28.8 |
| 26 | The Highlands 3 | 13,058 | **13,058** | 53.8 | +7% | **41.6** | **+7%** | 41.8 |
| 27 | The Highlands 3 | 14,625 | **14,625** | 60.3 | +12% | **46.6** | **+12%** | 46.5 |
| 28 | The Highlands 3 | 16,380 | **16,380** | 67.5 | +12% | **52.2** | **+12%** | 52.3 |
| 29 | The Highlands 3 | 18,345 | **18,345** | 72.1 | +7% | **55.8** | **+7%** | 55.8 |

With The Highlands, Lv. 10 to 30 is 10.4 hours. Their PR tunes HP with the model, so these times will move.

### The pace, and the three exceptions

- **Lv. 2 to 10: each level takes 13% to 27% longer than the last** (about +21% on average), from 3.2 minutes at Lv. 1
  to 17.8 at Lv. 10. No level is quicker than the one before; moving to the next map no longer cuts the time
  (before: Lv. 3 −25%, Lv. 6 −16%, with +33% to +38% inside each map).
- **Lv. 11 to 18 (The Forest 1 to 3): +2% to +9% a level**, about +5.5% on average.
- **The three exceptions, kept:**
  - **Lv. 20: −1%** (−3% with The Highlands), the Lv. 20 class weapon, 20% stronger. Without it, +12% (+7% with
    The Highlands).
  - **Lv. 27 and 28: +12% and +8%** (with The Highlands, +12% and +12%): nothing is above the last map, so you
    out-level its monsters. On the maps that exist this starts at Lv. 19: every level from 19 to 29 is +5% to +12%,
    because The Forest 3 (15-18) is the top map. The Highlands bring Lv. 18 to 26 back to +3% to +7%, and the Ruins
    will do the same for 27 and 28.
  - **Lv. 9 and 10: +25% and +27%** (were +16% and +42%), the top of the early range. Lv. 9 is the step into The
    Forest 1, and at Lv. 10 a Beginner's 0.8 s swing becomes a class weapon's 1 s one.

### How the numbers were picked

A grid search (the appendix's `--search`) over the bar (one growth below Lv. 10, or a growth a level plus a bigger
one into Lv. 3, 6 and 9) and the EXP rule (its value at Lv. 1 and Lv. 10 and its growth after). Each candidate's
score adds: how far apart the Lv. 2 to 10 steps are, how far each Lv. 11 to 18 step is from +6%, a large penalty
for any level quicker than the one before, a penalty for Lv. 1 outside 3 to 4 minutes or a Lv. 1 bar outside 80 to
100, and Lv. 10 away from #787's 18.4 minutes. Lower is smoother.

| Option | Bars Lv. 1 to 9 | Minutes Lv. 1 to 10 (vs last) | Score |
| --- | --- | --- | --- |
| Before (#787) | 80, 115, 166, 239, 344, 495, 713, 1,027, 1,479 | 4.1, 5.2 (+25%), 3.9 (−25%), 5.4 (+38%), 7.4 (+38%), 6.2 (−16%), 8.4 (+34%), 11.2 (+33%), 13.0 (+16%), 18.4 (+42%) | 8.2 |
| The plan's proposal (1.25; `18 × 1.105`) | 286, 357, 447, 558, 698, 872, 1,091, 1,363, 1,704 | 4.2, 4.6 (+9%), 5.4 (+18%), 6.5 (+20%), 7.8 (+20%), 9.2 (+18%), 10.7 (+17%), 12.4 (+16%), 15.0 (+21%), 18.4 (+23%) | 2.7 (Lv. 1 bar 286) |
| Best with one growth (1.41; EXP 3 to 14, then 1.11) | 97, 136, 192, 271, 382, 539, 760, 1,071, 1,511 | 3.3, 4.1 (+22%), 4.8 (+18%), 6.5 (+36%), 8.8 (+35%), 9.6 (+8%), 12.6 (+31%), 16.4 (+31%), 17.3 (+5%), 24.0 (+39%) | 0.37 |
| No bar smaller than before (1.345 and 1.54; EXP 3 to 19, then 1.105) | 99, 132, 204, 274, 369, 568, 765, 1,028, 1,584 | 3.4, 4.0 (+16%), 4.2 (+6%), 5.4 (+29%), 7.0 (+29%), 8.2 (+17%), 10.3 (+25%), 12.8 (+25%), 14.2 (+11%), 18.8 (+33%) | 0.055 |
| **Built (1.29 and 1.71; EXP 3 to 20, then 1.10)** | **92, 119, 204, 263, 339, 580, 749, 966, 1,651** | **3.2, 3.6 (+13%), 4.2 (+18%), 5.2 (+24%), 6.4 (+24%), 7.8 (+21%), 9.4 (+20%), 11.2 (+20%), 14.0 (+25%), 17.8 (+27%)** | **0.020** |

Why not one growth: inside a map the monsters' EXP stays the same, so a level takes about `bar growth ÷ 1.08`
longer than the last. With Lv. 1 near 90 and Lv. 10 at 2,130 one growth has to be about 1.41, so levels inside a map
take +31% to +39% each and the first level on the next map only +5% to +8%. A bigger step into each new map is the
only way to make every level a similar amount harder. The honest cost: the bar itself jumps at Lv. 3, 6 and 9
(166 to 204 to 263 reads fine; 339 to 580 and 966 to 1,651 are big jumps on the HUD), but the time a level takes
doesn't.

Why not "no bar smaller than before": it would mean nobody's saved EXP passes a new bar, but Lv. 3 would be only +6%
and Lv. 10 +33%. Two bars shrink instead (below), which the game already handles.

### Existing players

- **Lv. 10 and up**: their bars don't change. Forest kills give a little more (mushroom 16, horned mushroom 24, blue
  slime 29, monkey 35, snake 43), so Lv. 10 to 18 is about 4% quicker than under #787.
- **Lv. 1 to 9 keep their level and their EXP** (no migration). Most bars got bigger, so the bar shows less full:
  someone at Lv. 6 with 400 EXP had 400 of 495 and now has 400 of 580. The most anyone needs on top is about **1.5
  minutes of play** (Lv. 9, just short of the old 1,479: 172 more EXP at 118 a minute); Lv. 6 about a minute, the rest
  under one.
- **Two bars got smaller: Lv. 5 (344 to 339) and Lv. 8 (1,027 to 966).** EXP saved past the new bar **carries
  over**, as it did for #787's Lv. 11 and up and Q79's curve: `settledProgress` (in `mine`, `joinFor`, the Bag and
  equipping) shows them a level up with the rest, the next save writes it, and they join with full HP as after any
  level up. Who: Lv. 5 with 339 to 343 EXP (to Lv. 6 with 0 to 4) and Lv. 8 with 966 to 1,026 (to Lv. 9 with 0 to
  60), people who were within 2% or 6% of levelling anyway. Nobody goes down a level. Tested in
  `shared/plains.test.ts` ("the levelling review moves nobody down…") and `convex/plains.test.ts` (a Lv. 8 profile
  with 1,000 EXP is shown, joined and saved as Lv. 9 with 34).
- **Quest EXP moves with the bar** (`questExp`, the bar at the map's lowest level; formula unchanged): The Plains 1's
  quests give 9, 18, 28 (were 8, 16, 24); The Plains 2's 20, 41, 61 (17, 33, 50); The Plains 3's 58, 116, 174 (50,
  99, 149); The Forest 1's 165, 330, 495 (148, 296, 444). The Forest 2 and 3 don't change, nor does the class quest
  (1,065). Quests already claimed aren't paid again.
- **Older apps** draw the EXP bar from their own copy of `expToNext` until the update reaches them: below Lv. 10 the
  bar fills against the old number (a full bar while the real one isn't, or a little short at Lv. 5 and 8), and the
  quest card shows the old quest EXP. Levels, EXP and "+N EXP" come from the room and Convex and are right.

### Rooms during the release (`LEGACY_EXP_PER_KILL`)

Convex deploys before the room, so for a minute or two a room still on the old numbers saves into a Convex with the
new ones. Convex caps a claim at kills × the map's best EXP a kill, so a map whose best went down would need its old
best as a ceiling. **None went down**: The Plains 1 2 to 3, The Plains 2 7 to 7, The Plains 3 15 to 20 (the Giant
Snail), The Forest 1 22 to 22, The Forest 2 28 to 29, The Forest 3 40 to 43. `LEGACY_EXP_PER_KILL` is now empty;
#785's `forest1: 30` went with it, as its comment asked. A test sends each map's old best and checks it's taken
whole.

### Tests

- `shared/plains.test.ts`: the bars (all 29, the steps, the totals), carry-over and the "nobody down" check,
  `monsterExp` for Lv. 1 to 30, every monster's `exp === monsterExp(level)`, old rooms' claims on every map, and the
  kill, quest and claim numbers that moved.
- `shared/plainsPace.test.ts` (new): the model on the real numbers. Lv. 1 takes 3 to 4 minutes, Lv. 10 16 to 20,
  Lv. 1 to 10 55 to 75; no level is quicker than the one before except Lv. 20 (at least 95%); Lv. 2 to 10 each +10%
  to +30%; from Lv. 11 at most +13% a level, The Forest's levels +4% to +8% on average. #787's "a quarter of an hour
  to an hour a level from 10 to 15", measured against the 4 Dec design's kill rates, is gone.
- `convex/plains.test.ts`, `convex/plainsServer.test.ts`, `shared/plainsJobs.test.ts`: claims, carry-over and the
  Beginner replay worked out again on the new bars and a 3-EXP green snail.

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

## The model

The appendix's source runs with Node 22 (`node levelling-model.mjs` prints the tables above; `--search` the search).
What it assumes, the yardstick #787's curve used, extended below Lv. 10:

- Below Lv. 10 a Beginner swings every 0.8 s (`SWING_MS`) with the best sword Wilfred sells for their level: Starter
  6-9, Bronze 9-12 from Lv. 3, Iron 13-17 from Lv. 6, Steel 18-23 from Lv. 9 (`GEAR` in `shared/plainsGear.ts`).
  From Lv. 10 a classed player lands one roll of the class weapon a second: the Lv. 10 one (24-30), the Lv. 20 one
  (30-37) from Lv. 20. Every roll adds `level − 1` (`swordDamage`). No skills, crits, deaths or potions; the classes
  differ (`sustainedDps` in `shared/plainsJobs.ts`) but the shape doesn't.
- Damage is cut 10% for each level the monster is above you, to 20% at most (`dealtMultiplier`).
- 3 s of walking a kill. Hits a kill are whole swings (`ceil(HP ÷ damage)`).
- You hunt on the highest map whose lowest recommended level you've reached (`levelToEnter`), its spawn list in
  order, never faster than the map's `maxKillsPerMinute`.
- Quests (the "with quests" column only): each map's three quests in order, counted from the kills you make there.

## Appendix: the model

```js
// The Plains levelling pace model, as built (docs/plains/plans/levelling-review.md, "Appendix: the model").
// Save as levelling-model.mjs outside the repo (a .mjs under docs/ fails knip) and run with Node 22:
//   node levelling-model.mjs            # the as-built tables, the alternatives and their scores
//   node levelling-model.mjs --search   # the grid search that picked the numbers (about 15 s)
// shared/plainsPace.test.ts is the same model in TypeScript, reading the real MONSTERS, PLAINS and GEAR.
//
// What it assumes (the yardstick #787's forest monsters were tuned with, extended below Lv. 10):
// - Below Lv. 10 a Beginner swings every 0.8 s with the best sword Wilfred sells for their level (Starter 6-9,
//   Bronze 9-12 from Lv. 3, Iron 13-17 from Lv. 6, Steel 18-23 from Lv. 9). From Lv. 10 a classed player lands one
//   roll of the class weapon a second (24-30, then 30-37 from Lv. 20). Every roll adds level - 1. No skills, crits,
//   deaths or potions. Each kill also costs 3 s of walking and waiting for a spawn.
// - Damage dealt is cut 10% a level the monster is above you, to 20% at most (dealtMultiplier).
// - A player hunts on the highest map whose lowest recommended level they have reached (levelToEnter), its spawn list
//   in order (two of the first kind for each of the second), never faster than the map's maxKillsPerMinute.
// - "built" uses only the maps on main; "planned" adds The Highlands with the plan's placeholder HP (not built).


const MAX_LEVEL = 30;
const BEGINNER_SWING_S = 0.8;
const CLASSED_SWING_S = 1.0;
const WALK_S = 3;

// [level, hp, EXP on main]
const MONSTERS = {
  "green-snail": [1, 24, 2],
  "blue-snail": [3, 45, 4],
  "red-snail": [5, 70, 7],
  stump: [7, 110, 12],
  mushroom: [9, 160, 15],
  "giant-snail": [10, 840, 15],
  slime: [11, 230, 22],
  "horned-mushroom": [12, 250, 23],
  "blue-slime": [14, 310, 28],
  monkey: [16, 350, 34],
  snake: [18, 420, 40],
  // Planned, not built: the plan's placeholder HP; EXP on main = #787's forest line carried on, for comparison only.
  crab: [13, 270, 26],
  pig: [14, 360, 28],
  "ribboned-pig": [15, 360, 31],
  lobster: [16, 370, 34],
  deer: [19, 430, 43],
  boar: [21, 510, 49],
  hawk: [23, 610, 56],
  bull: [26, 760, 66],
};

// [id, recommended low, spawn list, maxKillsPerMinute, quest goals]
const forestShape = (a, b) => [{ [a]: 10, [b]: 5 }, { [a]: 20, [b]: 10 }, { [a]: 32, [b]: 16 }];
const MAPS = [
  ["plains1", 1, ["green-snail"], 60, [{ "green-snail": 12 }, { "green-snail": 24 }, { "green-snail": 40 }]],
  ["plains2", 3, ["blue-snail", "blue-snail", "red-snail"], 40, [{ "blue-snail": 12 }, { "blue-snail": 20, "red-snail": 10 }, { "blue-snail": 30, "red-snail": 20 }]],
  ["plains3", 6, ["red-snail", "stump", "stump"], 30, [{ stump: 10 }, { stump: 20, "red-snail": 10 }, { stump: 25, "red-snail": 20 }]],
  ["forest1", 9, ["mushroom", "mushroom", "slime"], 20, forestShape("mushroom", "slime")],
  ["forest2", 12, ["horned-mushroom", "horned-mushroom", "blue-slime"], 20, forestShape("horned-mushroom", "blue-slime")],
  ["forest3", 15, ["monkey", "monkey", "snake"], 20, forestShape("monkey", "snake")],
  ["highlands1", 18, ["deer", "deer", "boar"], 20, forestShape("deer", "boar")],
  ["highlands2", 21, ["boar", "boar", "hawk"], 20, forestShape("boar", "hawk")],
  ["highlands3", 24, ["hawk", "hawk", "bull"], 20, forestShape("hawk", "bull")],
];
const BUILT = ["plains1", "plains2", "plains3", "forest1", "forest2", "forest3"];
const mapFor = (L, route = "built") =>
  [...MAPS].reverse().find((m) => m[1] <= L && (route === "planned" || BUILT.includes(m[0])));

const weapon = (L) => (L >= 20 ? [30, 37] : L >= 10 ? [24, 30] : L >= 9 ? [18, 23] : L >= 6 ? [13, 17] : L >= 3 ? [9, 12] : [6, 9]);
const swingS = (L) => (L >= 10 ? CLASSED_SWING_S : BEGINNER_SWING_S);
const dealt = (L, m) => Math.max(0.2, 1 - 0.1 * Math.max(0, m - L));
const killSeconds = (L, kind, weaponOf = weapon) => {
  const [m, hp] = MONSTERS[kind];
  const [a, b] = weaponOf(L);
  const perSwing = ((a + b) / 2 + L - 1) * dealt(L, m);
  return Math.ceil(hp / perSwing) * swingS(L) + WALK_S;
};

const mainBar = (L) => (L >= MAX_LEVEL ? 0 : L < 10 ? Math.round(80 * 1.44 ** (L - 1)) : Math.round(2130 * 1.12 ** (L - 10)));
const lateBar = (L) => (L >= MAX_LEVEL ? 0 : Math.round(2130 * 1.12 ** (L - 10)));
const mainExp = (kind) => MONSTERS[kind][2];

const cycle = (L, map, expOf, weaponOf = weapon) => {
  let s = 0, e = 0;
  for (const kind of map[2]) { s += killSeconds(L, kind, weaponOf); e += expOf(kind); }
  const kills = map[2].length;
  s = Math.max(s, (kills * 60) / map[3]);
  return { s, e, kills };
};

// Minutes for each level 1..29 (index 0 = Lv. 1), hunting only on the right map.
const grindMinutes = ({ bar, expOf, route = "built", weaponOf = weapon }) =>
  Array.from({ length: MAX_LEVEL - 1 }, (_, i) => {
    const L = i + 1;
    const c = cycle(L, mapFor(L, route), expOf, weaponOf);
    return bar(L) / ((c.e * 60) / c.s);
  });

// Kill-by-kill journey with each map's three quests at the shares now on main (10%, 20%, 30% of the bar at the map's low end).
const journey = ({ bar, expOf, route = "built" }) => {
  const SHARES = [0.1, 0.2, 0.3];
  let L = 1, exp = 0, t = 0, since = 0;
  const rows = [];
  const done = new Set();
  let onMap = null, step = 0, counts = {}, k = 0;
  while (L < MAX_LEVEL) {
    const map = mapFor(L, route);
    if (onMap !== map[0]) { onMap = map[0]; step = done.has(map[0]) ? 3 : 0; counts = {}; k = 0; }
    const kind = map[2][k++ % map[2].length];
    const c = cycle(L, map, expOf);
    t += (killSeconds(L, kind) * c.s) / map[2].reduce((s, x) => s + killSeconds(L, x), 0);
    exp += expOf(kind);
    counts[kind] = (counts[kind] ?? 0) + 1;
    if (step < 3) {
      const goal = map[4][step];
      if (Object.entries(goal).every(([g, n]) => (counts[g] ?? 0) >= n)) {
        exp += Math.round(bar(map[1]) * SHARES[step]); step++; counts = {};
        if (step === 3) done.add(map[0]);
      }
    }
    while (L < MAX_LEVEL && exp >= bar(L)) { exp -= bar(L); rows.push((t - since) / 60); since = t; L++; }
  }
  return rows;
};

const pct = (a, b) => `${((a / b - 1) * 100).toFixed(0)}%`;

const ENTRY = [3, 6, 9];
const chosen = {
  name: "chosen",
  bar: (() => {
    const t = { 10: 2130 };
    for (let L = 9; L >= 1; L--) t[L] = t[L + 1] / (ENTRY.includes(L + 1) ? 1.71 : 1.29);
    return (L) => (L >= 10 ? lateBar(L) : Math.round(t[L]));
  })(),
  rule: (m) => Math.max(1, Math.round(m < 10 ? 3 * (20 / 3) ** ((m - 1) / 9) : 20 * 1.1 ** (m - 10))),
};
chosen.expOf = (k) => chosen.rule(MONSTERS[k][0]);
const main = { name: "main", bar: mainBar, expOf: mainExp };
const planBody = {
  name: "plan body",
  bar: (L) => (L >= 10 ? lateBar(L) : Math.round(2130 / 1.25 ** (10 - L))),
  expOf: (k) => Math.max(1, Math.round(18 * 1.105 ** (MONSTERS[k][0] - 10))),
};
const geo = {
  name: "one growth (best: 1.41, EXP 3 -> 14 at Lv. 10, 1.11)",
  bar: (L) => (L >= 10 ? lateBar(L) : Math.round(2130 / 1.41 ** (10 - L))),
  expOf: (k) => { const m = MONSTERS[k][0]; return Math.max(1, Math.round(m < 10 ? 3 * (14 / 3) ** ((m - 1) / 9) : 14 * 1.11 ** (m - 10))); },
};
const noLower = {
  name: "no bar below today's (1.345 / 1.54, EXP 3 -> 19, 1.105)",
  bar: (() => { const t = { 10: 2130 }; for (let L = 9; L >= 1; L--) t[L] = t[L + 1] / (ENTRY.includes(L + 1) ? 1.54 : 1.345); return (L) => (L >= 10 ? lateBar(L) : Math.round(t[L])); })(),
  expOf: (k) => { const m = MONSTERS[k][0]; return Math.max(1, Math.round(m < 10 ? 3 * (19 / 3) ** ((m - 1) / 9) : 19 * 1.105 ** (m - 10))); },
};

// The search's score (lower is smoother): the spread of Lv. 2-10's steps around their own average, Lv. 11-18's
// distance from +6%, a big penalty for any level quicker than the last, Lv. 1 outside 3-4 minutes or a bar outside
// 80-100, and Lv. 10 away from #787's 18.4 minutes.
const score = (m, B1) => {
  const r = m.map((x, i) => (i ? x / m[i - 1] : NaN));
  const early = r.slice(1, 10), late = r.slice(10, 18);
  const lg = early.reduce((s, x) => s + Math.log(x), 0) / 9;
  let s = 0;
  for (const x of early) s += (Math.log(x) - lg) ** 2;
  for (const x of late) s += (Math.log(x) - Math.log(1.06)) ** 2;
  for (const x of [...early, ...late]) if (x < 1) s += 10 * (1 - x) + 1;
  if (m[0] < 3 || m[0] > 4) s += 1 + Math.abs(m[0] - 3.5);
  if (B1 < 80 || B1 > 100) s += 1;
  s += 4 * Math.log(m[9] / 18.4) ** 2;
  return s;
};

if (process.argv.includes("--search")) {
  // Bars: two growths (Gi a level, Ge into Lv. 3, 6 and 9) down from 2,130; EXP: A1 at Lv. 1 to E10 at Lv. 10, then g.
  const rows = [];
  for (const A1 of [2, 3, 4]) for (let E10 = 14; E10 <= 22; E10++) for (let g = 1.08; g <= 1.141; g += 0.005) {
    const rule = (m) => Math.max(1, Math.round(m < 10 ? A1 * (E10 / A1) ** ((m - 1) / 9) : E10 * g ** (m - 10)));
    const expOf = (k) => rule(MONSTERS[k][0]);
    for (let Gi = 1.2; Gi <= 1.36; Gi += 0.005) for (let Ge = 1.2; Ge <= 2.0; Ge += 0.01) {
      const t = { 10: 2130 };
      for (let L = 9; L >= 1; L--) t[L] = t[L + 1] / (ENTRY.includes(L + 1) ? Ge : Gi);
      const bar = (L) => (L >= 10 ? lateBar(L) : Math.round(t[L]));
      rows.push({ s: score(grindMinutes({ bar, expOf }), bar(1)), A1, E10, g, Gi, Ge });
    }
  }
  rows.sort((a, b) => a.s - b.s).slice(0, 10).forEach((r) => console.log(JSON.stringify(r)));
  process.exit(0);
}

const f = (x) => x.toFixed(1);
const p = (a, b) => `${a >= b ? "+" : "−"}${Math.abs((a / b - 1) * 100).toFixed(0)}%`;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

for (const route of ["built", "planned"]) {
  console.log(`\n### Minutes per level, hunting only, ${route} maps\n`);
  const A = grindMinutes({ ...main, route });
  const B = grindMinutes({ ...chosen, route });
  const Bq = journey({ ...chosen, route });
  const Aq = journey({ ...main, route });
  console.log("| Lv | Map | Bar now | Bar new | Now | vs last | **New** | **vs last** | New, with quests | Now, with quests |");
  console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (let i = 0; i < 29; i++) {
    const L = i + 1;
    console.log(`| ${L} | ${mapFor(L, route)[0]} | ${mainBar(L).toLocaleString("en")} | ${chosen.bar(L).toLocaleString("en")} | ${f(A[i])} | ${i ? p(A[i], A[i - 1]) : "-"} | **${f(B[i])}** | **${i ? p(B[i], B[i - 1]) : "-"}** | ${f(Bq[i])} | ${f(Aq[i])} |`);
  }
  console.log(`\nTotals (hours): to Lv. 10 now ${f(sum(A.slice(0, 9)) / 60)}, new ${f(sum(B.slice(0, 9)) / 60)}; Lv. 10-30 now ${f(sum(A.slice(9)) / 60)}, new ${f(sum(B.slice(9)) / 60)}; all now ${f(sum(A) / 60)}, new ${f(sum(B) / 60)}; with quests now ${f(sum(Aq) / 60)}, new ${f(sum(Bq) / 60)}`);
  console.log(`Totals (minutes): to Lv. 10 now ${f(sum(A.slice(0, 9)))}, new ${f(sum(B.slice(0, 9)))}`);
}

console.log("\n### Alternatives (built maps, Lv. 1-12)\n");
for (const c of [main, planBody, geo, noLower, chosen]) {
  const m = grindMinutes(c);
  console.log(`${c.name}: bars ${Array.from({ length: 9 }, (_, i) => c.bar(i + 1)).join(", ")}`);
  console.log(`   ${m.slice(0, 12).map((x, i) => `${f(x)}${i ? ` (${p(x, m[i - 1])})` : ""}`).join(", ")}; to Lv. 10 ${f(sum(m.slice(0, 9)) / 60)} h, 10-30 ${f(sum(m.slice(9)) / 60)} h`);
}

console.log("\n### Monster EXP\n");
console.log("| Monster | Lv. | HP | EXP now | EXP new |");
for (const [k, [m, hp, e]] of Object.entries(MONSTERS)) console.log(`| ${k} | ${m} | ${hp} | ${e} | ${chosen.rule(m)} |`);
console.log("rule 1..30:", Array.from({ length: 30 }, (_, i) => `${i + 1}:${chosen.rule(i + 1)}`).join(" "));
console.log("bars 1..29:", Array.from({ length: 29 }, (_, i) => chosen.bar(i + 1)).join(", "));
console.log("sum to 10:", sum(Array.from({ length: 9 }, (_, i) => chosen.bar(i + 1))), "now", sum(Array.from({ length: 9 }, (_, i) => mainBar(i + 1))));

// Kill-share of the Lv. 1 bar, and quest EXP at today's shares.
console.log("green snail kills for Lv. 1:", chosen.bar(1) / chosen.rule(1), "now", 80 / 2);
for (const [map, low] of [["plains1", 1], ["plains2", 3], ["plains3", 6], ["forest1", 9], ["forest2", 12], ["forest3", 15]])
  console.log(`quests ${map}: now ${[0.1, 0.2, 0.3].map((s) => Math.round(mainBar(low) * s)).join("/")} new ${[0.1, 0.2, 0.3].map((s) => Math.round(chosen.bar(low) * s)).join("/")}`);

console.log("\n### Scores");
for (const c of [main, planBody, geo, noLower, chosen]) console.log(`${c.name}: ${score(grindMinutes(c), c.bar(1)).toFixed(3)}`);
```

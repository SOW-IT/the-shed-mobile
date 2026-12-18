# The Plains: class skills go to rank 5, saved in a new list, with the old lists kept in old ranks for older apps

Class skills and upgrades topped out at rank 10. Daniel (17 Dec 2026, `docs/plains/plans/skills-layer3.md`, round 1 Q1 and Q2) made the top rank 5: rank r is worth the old rank 2r, rank 5 also does 10% more with a 10% shorter cooldown, and every rank a profile had above 5 comes back as a class point. Phones keep an older app for days, and an older app reads `jobSkills` and `jobUpgrades` in ranks 1 to 10: it opens an upgrade only with its skill at 10, and counts the points spent as the sum of the ranks.

So the new ranks are saved in a new optional list, `classRanks` (skills and upgrades together), and every save also writes `jobSkills` and `jobUpgrades` as that list in old ranks (rank r as 2r). An older app sees a skill at 5 at its top, its upgrade taken, and more points spent than there are, so it can't spend the points that came back until it updates. Convex refuses a raise past 5 whichever app sends it. The room decides every hit at the new ranks, and sends phones `classRanks` beside the two lists in old ranks; `chargedRank` in the state stays in old ranks.

The skill tables stay written in the old ranks: `atRank` reads rank r as old rank 2r. An upgrade carries its skill's rank-5 bonus at every rank, so its rank 1 still beats that skill at its top over a fight.

## Considered Options

- **Halve the numbers in place in `jobSkills`.** One list. But an older app would read Twin Claw at 5 as halfway, close its upgrades (they open at 10) and drop the upgrade from its slot.
- **A bulk migration over `plainsProfiles`.** Converts every row once. Database bandwidth is the Convex usage this app runs out of first, and nothing needs the rows rewritten: a profile without `classRanks` is read as converted (each old rank capped at 5) wherever it is read, Convex and the room alike, so it plays at the new ranks and has its points from the first release.
- **A minimum app version.** Older phones need none: below rank 5 the room sends them each rank as 2r, so their numbers match the room's; at rank 5 they show the old rank 10's cooldown and numbers, 10% short, and the room's hits are the real ones.

## The refund

The first save in the new ranks (a raise, or the app's "points came back" notice dismissed: `sawRanksBack`) writes `classRanks`, the two lists in old ranks, a copy of the old lists as they were (`ranksBefore`, so the refund can be checked or undone) and the number of points that came back (`ranksBack`), which the Skills window shows once. Reading never writes.

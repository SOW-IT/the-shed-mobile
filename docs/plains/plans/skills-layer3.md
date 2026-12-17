# Plan: the skills and combat rework (layer 3, a fourth class skill, rank 5, a new damage curve)

Status: **settled** (17 Dec 2026, 6:35pm). Nothing is built yet; the build follows the PR split below. Words: `docs/context/world.md` (Rank, Upgrade, Path, Skill tree).

## The settled design

Three grill rounds with Daniel (answers 1:23pm, 2:32pm and 6:35pm, plus 2:34pm on Arcane Orb and 2:36pm on the heal).
At 2:37pm he asked for no rounds after the third: anything still open was decided here, and is marked **(decided
without Daniel)** so he can change it. Where the rounds below differ from this list, this list wins.

**Ranks and points**
- Every skill, upgrade and layer 3 tops out at **rank 5**, 1 point a rank. Rank r is today's rank 2r; rank 5 also gets
  10% more damage (heal, guard, shield) and a 10% shorter cooldown than today's rank 10 (round 1 Q1).
- An **upgrade** carries its skill's rank-5 bonus at every rank, so its rank 1 still beats that skill at rank 5 over a
  fight; without it Triple Claw's rank 1 fell 5% short of Twin Claw's rank 5, and Fireball's 6% (found building PR 1;
  **decided without Daniel**). Layer 3 does the same (section 3).
- **The refund**: every rank above 5 drops to 5 and comes back as a point (round 1 Q2). How (**decided without
  Daniel**, after Fable's review):
  - Nothing runs over the table. Convex and the room read a profile that has only the old fields as if converted:
    each rank capped at 5, so it plays at the new ranks and its points are free to spend from the first release, on any
    app. Its saved fields don't change until it is saved again.
  - The first save in ranks 1 to 5 (a skill raised, or the notice dismissed on a new app) writes `classRanks` and, in
    the same patch, a copy of the old two lists as they were (`ranksBefore`), so the refund can be checked or undone.
    `jobSkills` and `jobUpgrades` are rewritten as `classRanks` in old units (rank r as 2r) for older apps.
  - A profile no new app has loaded keeps its old fields as they are; it is converted the same way whenever it is read.
  - A new app shows the notice once: "Skills now go to rank 5. Your skills kept their strength, and N class points came
    back for the skills still to come." (nothing new to spend them on until PR 3).
- **Older phones after PR 1** need no minimum version: the room decides every hit, and it sends them each rank as 2r, so
  below rank 5 their numbers match the room's exactly. At rank 5 an older phone shows today's rank-10 cooldown, 10%
  longer than the room's, so it casts a little later than it could, and its numbers lack the 10%. Nothing it does is
  wrong for the room (**decided without Daniel**).
- **Gates**: an upgrade opens at its class skill's rank 5, a layer 3 at its upgrade's rank 5, with no level gate; the
  fourth skill opens at Lv. 20 (rounds 1 and 2).
- **Paths**: one layer 3 under each upgrade. Switching costs 50 coins for a layer 3 and 100 for an upgrade with its layer 3,
  at Wilfred; the 200-coin class reset is unchanged (round 2 Q7).

**Damage and monsters**
- A hit is **(weapon + 2 a level) x 1.05 a level from Lv. 1** (round 3 Q1), about 9,700 at Lv. 75. No bonus for being
  above a monster (round 3 Q2).
- **Daniel's "let the lvl 30 kill in 2 hits"**: not reached for every class within his answers. A Lv. 30's basic
  attack takes, on a Lv. 16 lobster: Warrior 1.7 hits, Mage 2.3, Archer 2.3, Rogue 2.6 (3 swings for all but the
  Warrior; today 2.0, 2.6, 2.7, 3.1). Skills count, in the model's average, it is 1.7. n doesn't change it (monsters
  follow the curve). Reaching 2 basic hits for all four needs one of: monster HP up to Lv. 20 about 25% lower (fights
  there 25% shorter), or a small over-level bonus (+2.5% a level, 35% at 14 levels). **Open: for Daniel.**
- Monsters above you no longer take 5% less a level or hit 8% harder a level (round 2 Q3).
- **Monster HP** = today's HP x (the new hit / today's hit, at the monster's level) x the tree's power at that level, so
  same-level fights stay as long as today (round 2 Q4). The tree's power is the average class's best damage a second
  with the skills that exist then, over today's: 1.15 at Lv. 20, 1.30 at 30, 1.40 at 45, 1.42 at 75 once all ten PRs are
  in (section 5's best one-monster builds average +42%). Examples, all ten PRs in: lobster 385 → 1,141, mummy 1,120 → 5,051, yeti
  3,700 → 18,994, fuse sprite 29,500 → 147,390, Golem King 12,000 → 64,575, Runaway Engine 150,000 → 751,167.
- **Phased** (**decided without Daniel**): each PR sets the tree's power for what players have after it. PR 2 counts the
  rank-5 bonus only; each layer-3 and fourth-skill PR raises monster HP by its class's gain over four, re-pinning the
  pace test. So no PR leaves monsters ahead of the skills that answer them.
- Monster touches and moves hit 15% harder; player HP and Defence unchanged (round 2 Q5).
- Damage numbers of **10,000 and above show as K** ("12.4K"), one decimal under 100K, none from 100K ("640K"); 1M and up
  as "1.2M" (round 3 Q3; the format below 10,000 and the M step **decided without Daniel**).
- The room sends each monster's top HP, and older apps would draw HP bars against today's HP, so PR 2 raises the minimum
  app version (round 2 Q8), **after** its release is live, not the day it merges (**decided without Daniel**): once EAS
  Update has published that release, wait until the versions phones report (`appInstalls`) show it on at least 90% of the
  phones seen in The Plains over the last 7 days, and at least 2 days, then raise it. Until then an older phone's bars
  just sit fuller than they are.

**Layer 3** (section 3): the 24 skills there, with Sanctuary's now **Hallowed Ground**, a wider circle that heals
players and burns monsters (round 3 Q8). A layer 3 carries the rank-5 bonus of the upgrade it grows from at every rank
(10% more, 10% shorter cooldown on top of the numbers in section 3), so its rank 1 beats its upgrade at the new rank 5
in a cast and over a fight. Deadeye stays a tap, and Battering Ram's carried monsters take 75%, to keep the Warrior's
pack build within 15%. The other 23 names and numbers are **decided without Daniel**. **Path switching** (50 and 100
coins at Wilfred) ships with the first layer-3 PR (PR 3).

**The fourth skill** (section 4), on the F ring:
- Mage **Arcane Orb**: Meteor Orb → Meteor Shower; Orb Explosion → Chain Reaction (2:34pm, round 3 Q6, Q7).
- Archer **Hawk Companion**: pecks the monster you hit last; Raptor → Sky Hunter; Scout Hawk → Eagle Eye (round 3 Q5).
- Rogue **Shadow Clone**: clones that copy a rising share of your hits, always on the monsters you hit (round 3 Q4).
  Twin Fang → Shadow Dance copy your hits on your target only, at a bigger share (the one-monster path); Split Shade →
  Shadow Army are two and three clones that copy every hit you land, area hits too, at a smaller share each (the pack
  path) (**decided without Daniel**).
- Warrior **Leap**: Earthquake → Aftershock; Guardian Leap → Last Stand (round 2 Q6).
- Their upgrade and layer-3 numbers, and the Warrior's two upgrades, are **decided without Daniel**.

**The build**, one PR at a time, each off `main` (round 1 Q8): 1 ranks and refund; 2 the damage curve, monster HP (for
the rank-5 bonus) and strength, K numbers, top HP sent, then the minimum app version once live; 3 to 6 layer 3, one class
each (Mage, Archer, Rogue, Warrior), PR 3 also path switching; 7 to 10 the fourth skill, one class each. PRs 3 to 10 each
raise monster HP for their class. Each PR lists what it decided without Daniel.

**The 15% rule**, rechecked with the rank-5 bonus (section 5): measured against the strongest build after PR 1, not
today's, since the bonus lifts every class on purpose. Layer 3's strongest one-monster build is 14% over it, and the
strongest pack builds 15% (Archer) and 15% (Warrior).

Fable's review of this design (17 Dec 2026) changed: the layer-3 balance against the new rank 5, the tree's power, the
phasing of monster HP, the refund's snapshot, the minimum version's timing, Deadeye, Battering Ram, and the clone
paths. Numbers in the rounds below are as they were asked; this list and sections 3 to 5 are current.

## Round 3 (asked 17 Dec 2026, answered 6:35pm)

Daniel, 6:35pm: "1. n=2 / 2. no need to do more damage for each level you're above the monster, just let the lvl 30 kill in 2 hits instead / 3. switch to K / 4. yes, except shadow clone and split shade should hit the same monster you hit [...] / 5. yes / 6. yes / 7. yes / 8. yes"

Draft PR #991, `docs/plains/plans/skills-layer3.md`. This round is short: eight questions, each with a recommendation,
so "yes" accepts it. If nothing new comes out of it, the design is settled and PR 1 (ranks and refund) is next.

### Round 2 as answered (Daniel, 2:32pm), and how I read it

- **Q1/Q2, the curve**: a hit grows by +n and 5% a level, compounding from Lv. 1 (not +1 and 10%). Monsters follow the
  same curve through Q4's rule.
- **Q3**: monsters above you no longer take 5% less a level, and no longer hit 8% harder a level. A monster's numbers
  are its own level's, whoever fights it.
- **Q4, Q5, Q7, Q8**: yes (monster HP matched to the player's power, skills included; touches and moves 15% harder;
  50 coins to reset a layer 3, 100 for a layer 2 with its layer 3; send top HP and raise the minimum app version with
  PR 2).
- **Q6, the fourth skills**: Leap (Warrior) as drafted. Arcane Orb (Mage) with your 2:34pm upgrades (Q6 and Q7 below). Hawk Companion (Archer) and Shadow Clone
  (Rogue) redrawn your way, below.

Tell me if any of that is wrong.

### What the new curve does

The model is the same as round 2's: today's weapon of each level, the average class, monster HP by Q4's rule.

| Level | A hit today | +2 and 5% | +3 and 5% |
| --- | --- | --- | --- |
| 10 | 36 | 70 | 84 |
| 20 | 56 | 188 | 236 |
| 30 | 125 | 436 | 556 |
| 45 | 357 | 1,279 | 1,656 |
| 60 | 1,081 | 3,780 | 4,830 |
| 75 | 2,751 | 9,690 | 12,426 |

Monster HP with +2: slime 220 → 466, lobster 385 → 1,141, mummy 1,120 → 5,033, yeti 3,700 → 18,654, fuse sprite
29,500 → 125,559, Golem King 12,000 → 64,575, Runaway Engine 150,000 → 639,908.

**Hits to kill** (basic-attack hits, skills counted as round 2 did), monster 14 levels below / 5 below / same / 3 above:

| Level | Today | +2 and 5% | +2 and 5%, plus 5% a level over the monster |
| --- | --- | --- | --- |
| 10 | 0.6 / 1.6 / 5.3 / 7.6 | 0.3 / 1.3 / 5.5 / 8.0 | 0.2 / 1.0 / 5.5 / 8.0 |
| 20 | 1.6 / 5.2 / 9.3 / 7.6 | 0.7 / 3.7 / 9.1 / 6.7 | 0.4 / 3.0 / 9.1 / 6.7 |
| 30 | 2.6 / 6.4 / 7.4 / 11.6 | 1.7 / 6.3 / 7.4 / 9.8 | 1.0 / 5.3 / 7.4 / 9.8 |
| 45 | 2.6 / 6.0 / 9.1 / 10.6 | 2.4 / 6.1 / 8.8 / 9.8 | 1.4 / 5.3 / 8.8 / 9.8 |
| 60 | 2.8 / 5.9 / 10.0 / 12.7 | 3.2 / 6.1 / 9.5 / 10.7 | 1.9 / 5.1 / 9.5 / 10.7 |
| 75 | 3.7 / 7.6 / 8.9 / 8.9 | 3.9 / 7.5 / 8.9 / 8.9 | 2.3 / 6.2 / 8.9 / 8.9 |

Two things the numbers show:

1. **n hardly matters.** With +3 every row is within 0.1 of +2's, because the monsters grow with the player. n only
   changes how big the numbers on screen are.
2. **A Lv. 30 takes 1.7 hits on a Lv. 16 lobster**, not "almost one". 5% a level grows a hit about 2x over 14 levels,
   and today's grows about 1.5x. Most of today's 2.6 hits is the monster's HP, which grows nearly as fast as the hit.
   One hit needs a bonus for being above the monster: +5% a level over it gives 0.99 hits at Lv. 30, 1.4 at Lv. 45 and
   2.3 at Lv. 75. A same-level fight doesn't change.

### Q1. n = 2?

**Recommend: +2.** It is your number, and n doesn't change how long fights take. A Lv. 75 hit is about 9,700 (12,400
with +3) and the Runaway Engine has about 640,000 HP.

### Q2. +5% damage for each level you are above the monster, up to 20 levels (+100%)?

You answered round 2's Q2 "as above", which I read as "the +n and 5% instead". The table shows it doesn't reach your
Lv. 30 goal on its own: 1.7 hits on the lobster.

**Recommend: yes, +5% a level above, capped at 20 levels.** Without it the goal fails. With it, an over-level monster
dies in about one hit at Lv. 30, and an even fight is the same as without. The cap keeps a Lv. 75 from deleting a Lv. 30
boss in Plains 2 that a party is fighting. (Without the cap, the Lv. 76 Runaway Engine isn't affected anyway: it is above
every player.)

### Q3. Show big numbers as 12.4K?

With +2 the biggest hit is about 9,700 and a crit about 19,000, so damage pop-ups would hit 5 digits only at the top.

**Recommend: K only at 10,000 and above** ("9,690", then "12.4K"). The HP bar has no number, so monster HP needs nothing.

### Q4. Shadow Clone: does its damage grow over its life, or with rank?

You said the clone hits at a lower rate first, "then increase as it becomes higher". I read it as growing while it
lasts.

**Recommend: both.** The clone appears beside you and, each time you deal damage, deals a share of it to the same monster.
The share climbs across its life (it fades in, then fights at full strength). Its rank raises where it ends.

| | Lasts | Share of your damage, at its start → at its end | Cooldown |
| --- | --- | --- | --- |
| **Shadow Clone** (layer 1), rank 1 → 5 | 6 s | 10% → 15%, rising to 23% at rank 5 | 20 s |
| **Twin Fang** (upgrade A) | 7 s | 12% → 25% | 20 s |
| → **Shadow Dance** (its layer 3) | 8 s | 12% → 28%; it copies your crits as crits | 20 s |
| **Split Shade** (upgrade B, packs) | 7 s | 8% → 16%; it strikes the monster nearest it, not yours | 20 s |
| → **Shadow Army** (its layer 3) | 8 s | two clones, each 6% → 14% on the monster nearest it | 20 s |

It copies skill hits too, so a Rogue who saves Assassinate or Blade Storm for the clone's last seconds gets the most out of
it. It can't be hit and monsters ignore it. The Rogue's best build gains 8% on one monster (3.12, against 3.14 with
round 2's Poison Blade). A pack gains 31%.

### Q5. Hawk Companion: a share of the weapon, on the monster you last hit?

You said it hits the monsters you are hitting and leaves after a time limit. To keep it apart from the clone, the hawk
doesn't copy your damage. It pecks a share of your weapon hit once a second, always on the monster you hit last, so it
follows you from target to target.

**Recommend: yes, as below, leaving only when its time is up.** You don't lose it by stopping to dodge.

| | Lasts | Each peck (once a second) | Cooldown |
| --- | --- | --- | --- |
| **Hawk Companion** (layer 1), rank 1 → 5 | 10 s | 25% → 35% of a weapon hit | 20 s |
| **Raptor** (upgrade A) | 12 s | 40% | 20 s |
| → **Sky Hunter** (its layer 3) | 12 s | 40%, and every 4th peck is a dive: 70%, stunning 0.5 s (a boss not) | 22 s |
| **Scout Hawk** (upgrade B, parties) | 12 s | 30%; the monster it pecks takes 10% more from everyone | 20 s |
| → **Eagle Eye** (its layer 3) | 14 s | 30%; it marks each of the last three monsters you hit, 10% more from everyone, 4 s each | 20 s |

The Archer's best build reaches 2.87 on one monster (2.86 with Hunter's Trap). It stays behind the Rogue (3.12). On a pack it
reaches 5.01 (5.50 with the traps): the hawk is a one-target skill, so packs stay the traps' job, and the traps move to the
spare list.

### Q6. Arcane Orb's upgrades: a falling star and Orb Explosion

Your 2:34pm message: Arcane Orb can become a falling star, or an orb that explodes around each monster it touches.
They replace Frost Orb and Chaos Orb.

**Arcane Orb** (layer 1, as drafted): a slow orb 5 units ahead at 4 units a second, hitting each monster it passes 3
times. 3 x 40% → 3 x 60%, cooldown 11 s → 10 s.

**Recommend:**

| | What it does | Damage (rank 1 → 5) | Cooldown |
| --- | --- | --- | --- |
| **Meteor Orb** (upgrade A, a falling star) | Aim a spot up to 6 units away. 0.6 s later the orb falls on it as a burning star and hits everything within 2 units | 200% → 240% | 9 s |
| → **Meteor Shower** (its layer 3) | Three orbs fall on the spot 0.3 s apart, each hitting everything within 1.5 units | 3 x 85% → 3 x 95% | 10 s |
| **Orb Explosion** (upgrade B) | The orb travels as Arcane Orb's does, and each monster it touches sets off a burst that hits everything within 1.5 units of it, the touched monster too | 3 x 60% to the touched monster, bursts 40% → 50% | 9 s |
| → **Chain Reaction** (its layer 3) | As Orb Explosion, and a monster a burst kills bursts again (100%, 1.5 units), once per monster | bursts 50% → 55% | 9 s |

Meteor Orb is the one-monster pick: it hits harder and lands where you aim, after a short warning circle on the ground.
Orb Explosion is the pack pick: bunched monsters each catch every burst near them. The Mage's best build is 2.60 on one
monster with Meteor Shower (2.65 with round 2's Orb Storm), and 5.19 on a pack with Chain Reaction (5.11). It stays last on
one monster.

### Q7. The falling star's name

The Archer already has an upgrade called Falling Star (Arrow Rain's, with Starfall under it). Two skills of one name
would muddle the tree, the chat's "learned Falling Star" and older phones, which are told an upgrade by its name.

**Recommend: Meteor Orb, with Meteor Shower under it.** Other options: Falling Orb / Starfall Orb, or Comet / Comet Rain.


### Q8. The heal that also burns: Sanctuary's layer 3

Your 2:36pm message: the heal can grow into a bigger area that damages monsters in it and heals you and other players
in it. Sanctuary already lays a circle, so it fits as the layer 3 under Sanctuary, in place of round 1's Haven (a wider
circle where everyone takes less damage). Guardian Light is a single burst with a shield, not an area that lasts, and
taking an upgrade's place would leave Group Heal's tree with no pure heal.

**Recommend: Sanctuary → Hallowed Ground**, with these numbers:

| | Sanctuary (upgrade, rank 5) | **Hallowed Ground** (layer 3), rank 1 → 5 |
| --- | --- | --- |
| Radius | 4.0 units | 5.0 → 6.0 units |
| Heals a second, for 6 s | you 24, others 48 | you 28 → 36, others 56 → 72 |
| Damages a second, every monster in it | none | 15% → 25% of a weapon hit (about 2,400 at Lv. 75) |
| Cooldown | 10.5 s | 13.7 s |
| On screen | the green circle | the circle in gold, with rising sparks, and a small flare on each monster it hurts |

It drops Haven's "takes 20% less damage": the burn replaces it.

Balance (Lv. 75, the model above): the Mage's best one-monster build goes from 2.37 to 2.46 with it, still last
(Warrior 2.49). On a pack it goes from 4.18 to 4.50, 1% over today's strongest pack (Warrior 4.45), inside the 15% rule.
With the fourth skill too: 2.69 one monster, 5.51 pack. Standing in a Metro 3 pair, a Mage in it lasts about 10 s, Haven's
11.2 s without the damage cut, but the pair is burning the whole time.

If these eight are yes, the design is settled and I'll write it up as final in #991.

## Round 2 (asked 17 Dec 2026, answered 2:32pm: see round 3's first section)

### Round 1 as answered (Daniel, 1:23pm)

Word for word: "instead make it plus + 1 and plus 10% per level and scale the mobs to be like that as well (not just
from lv 20) / scale the monsters to match the power scaling of skills and the attack / it unlocks when the previous
layer's skill has been maxed / the fourth skill can be unlocked from lv 20 and give me drafts of what these would look
like with other skill suggestions / for switching paths, it can be 50 coins for each layer"

Read as:

- **Q1 (rank 5), Q2 (the refund) and Q8 (the split): yes**, unchanged.
- **Q3: no over-level bonus.** A hit grows +1 and 10% a level, compounding from Lv. 1 (today: +1, and 5% from Lv. 20).
  Monsters grow the same way.
- **Q4: no fixed bands.** Monster HP follows the players' power, skills and tree included (Q4 below).
- **Q5: no level gate.** A layer opens when the skill above it is at rank 5.
- **Q6: the fourth skill opens at Lv. 20**, and you pick it from drafts (Q6 below).
- **Q7: 50 coins a layer** (how it counts: Q7 below).

If any reading is wrong, say so with your answers.

Numbers come from the code on `main` (2.17.171) and the balance model in `docs/plains/plans/skills-layer3.md`.

---

❓ **Q1** - **Big numbers**: +10% a level from Lv. 1 makes a hit 1.1^74, about 1,160 times bigger at Lv. 75 than its
base. A hit with the weapon of your level, today → new: Lv. 10: 36 → 85; Lv. 20: 56 → 339; Lv. 30: 125 → 1,221; Lv. 45:
357 → 6,991; Lv. 60: 1,081 → 42,489; Lv. 75: 2,751 → 217,378. Monster HP follows (Q4): a Lv. 75 fuse sprite has about
2.8 million, the Runaway Engine about 15 million. **The numbers over hits, the HP bars' labels and the Skills window
show them short: 1,221; 42.5K; 217K; 2.8M** (full numbers up to 9,999).

➡️ Yes: +1 and x1.1 a level from Lv. 1, numbers from 10,000 shown as K and M.

---

❓ **Q2** - **Your goal holds at Lv. 30**: with the curve and Q4's monsters, a Lv. 30 kills a Lv. 16 lobster in **0.9
hits**. Hits of an average class's basic attack, the weapon of your level, your tree at your level:

| You | Monster 14 below | 5 below | same level | 3 above |
| --- | --- | --- | --- | --- |
| Lv. 10 | 0.2 (today 0.6) | 1.0 (1.6) | 5.6 (5.3) | 8.7 (7.6) |
| Lv. 20 | 0.4 (1.6) | 2.9 (5.2) | 9.4 (9.3) | 7.5 (7.6) |
| Lv. 30 | **0.9** (2.6) | 5.1 (6.4) | 7.4 (7.4) | 11.6 (11.6) |
| Lv. 45 | 1.2 (2.6) | 5.4 (6.0) | 9.1 (9.1) | 10.6 (10.6) |
| Lv. 60 | 1.6 (2.8) | 5.0 (5.9) | 9.9 (10.0) | 12.2 (12.7) |
| Lv. 75 | 2.0 (3.7) | 6.3 (7.6) | 8.9 (8.9) | 8.9 (8.9) |

Past Lv. 45 a monster 14 below takes more than one hit again (1.6 at Lv. 60, 2.0 at Lv. 75), because the Lv. 47 to 75
monsters were made tougher for their level than the low ones. The smallest fix, if you want one hit there too: **+5%
damage a level you are above the monster** (Lv. 60: 1.0, Lv. 75: 1.2; Lv. 30: 0.5). Without it, the curve is all you
asked for.

➡️ Yes: the curve alone; no over-level bonus.

---

❓ **Q3** - **Monsters above you**: today you deal 5% less a level a monster is above you (down to 40%). Under the new
curve a monster 3 above you already has about a third more HP, so keeping the 5% makes it 14.4 hits at Lv. 30 (today
11.6). **Drop the 5% less; keep taking 8% more a level from a monster above you.** The table in Q2 is without it.

➡️ Yes: drop "5% less a level above", keep "8% more taken".

---

❓ **Q4** - **The monster rule**: every monster's HP = **today's HP x (the new hit at its level / today's hit at its
level) x (how much stronger a fighter of its level is with the new tree)**. The last part, average class, one monster,
points spent layer by layer on the strongest path (rank 5 = today's rank 10 plus 10%; the fourth skill from Lv. 20):

| Level | 10 | 15 | 20 | 25 | 30 | 37 | 45 | 50 | 60 | 67 | 75 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tree power, new / today | 1.01 | 1.05 | 1.15 | 1.22 | 1.29 | 1.53 | 1.38 | 1.30 | 1.26 | 1.21 | 1.21 |

So same-level fights stay as long as today (the Q2 table's third column), which the pace test pins (5 to 10 basic hits,
Lv. 65 to 75 about 10 hours). Examples, today → new HP: green snail 24 → 24; slime (Lv. 11) 220 → 585; lobster (16) 385
→ 1,689; mummy (30) 1,120 → 14,089; yeti (46) 3,700 → 106,382; cave wisp (61) 12,300 → 641,650; fuse sprite (75) 29,500
→ 2,816,803. Bosses by the same rule: Giant Snail 1,050 → 2,512; Golem King 12,000 → 231,408; Sand Wyrm 75,000 →
4,215,962; Runaway Engine 150,000 → 15,004,762. The bump at Lv. 37 is where rank-5 upgrades are full and today's are
still filling; the rule follows it, so nothing there gets easier.

➡️ Yes: this rule for every monster and boss, re-pinned by the pace and damage curve tests.

---

❓ **Q5** - **Monster strength**: your HP stays 50 + 10 a level (Warrior x1.25, Mage x0.8 ...), so a touch growing 10% a
level would kill a Lv. 75 in one bump. **Touches and moves keep their share of your HP as today, plus 15% ("more
strength").** A track cricket's touch 145-161 → 167-185 on a Lv. 75's 790 HP (Warrior 988). Your armour's Defence stays.

➡️ Yes: touch and moves +15% everywhere; your HP and Defence as now.

---

❓ **Q6** - **The fourth skill: pick one per class.** Sketches: `docs/plains/plans/skills-layer3/fourth-skill-candidates.svg`.
Each has two upgrades (one damage, one group or control) and a layer 3 under each. On the F ring from Lv. 20.

![The fourth-skill candidates](skills-layer3/fourth-skill-candidates.svg)

**Mage**
- **A. Arcane Orb** (recommended): a slow orb that hits each monster it passes three times. Frost Orb (slows what it
  touches) → Glacier (freezes everything at its end). Chaos Orb (bounces to two more) → Orb Storm (splits in three).
- **B. Chain Lightning**: a bolt that jumps between up to three monsters. Storm Chain (five jumps) → Thunderstorm
  (bolts keep striking near you for 4 s). Static Field (monsters it hits shock when they touch a player) → Overload
  (the shock spreads).
- **C. Mirror Image**: two images of you appear and draw the monsters near them for 3 s. Phantasm (the images claw too)
  → Legion (four images). Displacement (swap places with an image) → Mirror Gate (party members can swap too).
- **D. Time Warp**: a bubble where monsters move and attack 40% slower for 4 s. Stasis (one monster frozen 3 s) → Time
  Stop (everything in the bubble frozen 2 s). Haste Field (players inside move and cast 20% faster) → Chrono Surge
  (cooldowns run 50% faster inside).

**Archer**
- **A. Hunter's Trap**: a trap at your feet that pins the first monster on it. Explosive Trap → Cluster Trap (three in a
  line). Net Trap (pins up to four) → Steel Net (holds longer, slows a boss).
- **B. Hawk Companion** (recommended): for 12 s your hawk dives at your target every 4 s. Raptor (two hawks) → Sky
  Hunters (dives stun). Scout Hawk (its target takes 10% more from everyone) → Eagle Eye (marks three).
- **C. Grappling Arrow**: shoot a line up to 6 units and zip along it. Leap Shot (three arrows down as you fly) →
  Skyfall (a Falling Star where you land). Rescue Line (pull a party member to you) → Lifeline (they land shielded).
- **D. Camouflage**: stand still 1 s to vanish; your first arrow from hiding does double. Sniper's Nest (longer reach
  hidden) → Ghillie (stay hidden after the first shot). Decoy Cloak (leave a decoy that draws monsters) → Smoke Cloak
  (the party near you vanishes too).

**Rogue**
- **A. Poison Blade** (recommended): for 8 s your stabs poison. Venom (more stacks) → Virulence (spreads when it kills).
  Paralytic (three stacks stun) → Nerve Strike (longer stun, more crits on it).
- **B. Shuriken**: a star that bounces between three monsters and comes back. Ricochet (five bounces) → Blade Ring
  (three stars circle you for 4 s). Bleeding Star (bleeds 4 s) → Hemorrhage (crits on a bleeding monster hit harder).
- **C. Shadow Clone**: a clone copies your stabs at 40% for 6 s. Twin Fang (60%) → Shadow Army (two clones). Bait Clone
  (it draws the monsters) → Mirror Trick (it bursts when it falls).
- **D. Caltrops**: spikes on the ground for 6 s that slow and hurt what walks in. Razor Spikes → Blade Field (wider,
  harder). Tripwire (the first three to cross fall 1.5 s) → Snare Field (wider, longer).

**Warrior**
- **A. Leap** (recommended): hold and aim, leap up to 4 units and land on them. Earthquake (wider, stuns) → Aftershock
  (a second ring). Guardian Leap (onto the friend in most trouble, monsters turn on you) → Last Stand (they take half
  damage for 5 s).
- **B. Ground Slam**: a stomp that hits all round and knocks back. Fissure (a crack 6 units ahead) → Rift (it erupts
  again). Shockwave (stuns all round 1 s) → Seismic Wave (rolls outwards twice).
- **C. Iron Chain**: throw a chain up to 6 units and drag a monster to you. Hook (drag and stun) → Drag Down (two at
  once). Shackles (chain up to three to you for 4 s) → Chain Gang (they take more from your swings).
- **D. Battle Banner**: plant a banner for 8 s: players near it deal 10% more. War Banner (and heal 2% a second) →
  Warlord's Standard (bigger, longer). Iron Banner (players near it take 15% less) → Bastion Standard (and nothing
  knocks them back).

The ones not picked can come later as more skills. Each pick gets numbers in its class's PR, balanced as layer 3 is.

➡️ Yes: Arcane Orb, Hawk Companion, Poison Blade, Leap.

---

❓ **Q7** - **Switching paths, 50 coins a layer**: at Wilfred you can reset one skill's **layer 3 for 50 coins** (its
points back; choose it again or leave it), or its **layer 2 for 100 coins**: the upgrade and the layer 3 under it, 50 a
layer, so you can take the other path. Layer 1 has no choice, so it isn't reset alone; the class reset (200 coins, every
rank and the class) stays as it is.

➡️ Yes: 50 for a layer 3, 100 for a layer 2 with its layer 3; the class reset unchanged.

---

❓ **Q8** - **Older apps and the new HP**: an older phone draws a monster's HP bar against the HP in its own copy of the
game (`MonsterArt.tsx`, `hpShare(hp, spec.hp)`), so after PR 2 its bars would sit full for most of a fight (a cave wisp
at 641,650 HP shows a full bar until it is under 12,300), and its own knockback guess runs off. Damage and kills are the
room's, so nothing is lost. **PR 2 sends each monster's top HP with it to phones that know it, and asks older apps to
update (the update prompt's minimum version) the day it merges.** The ranks PR (1) needs no minimum: older apps keep
working there (round 1 Q2).

➡️ Yes: top HP in the room's message, and a minimum app version with PR 2.


---

## Round 1 (asked 17 Dec 2026, answered 1:23pm: see round 2's first section)


Daniel, 12:57pm: "draft more skills for a third layer". 1:01pm: max rank 5 instead of 10, refund ranks past 5, rank 5 at
least today's rank 10, more skills, mobs with more HP and strength, damage that grows faster with level ("maybe even 3
damage increase per level"). 1:02pm: one layer-3 option per layer-2 upgrade, paths through the tree, a fourth class
skill with its own layer 2 and 3, split into PRs.

The design these questions settle: `docs/plains/plans/skills-layer3.md` (draft PR). Every number below comes from the
code on `main` at 2.17.171, run in a scratch script.

### Facts first

- **Class points**: 3 at Lv. 10, then 1 a level: 58 at Lv. 65, 68 at Lv. 75 (the cap). Today's tree takes 60 (3 skills
  x 10 ranks, and one upgrade of each x 10), so it is full at Lv. 67 and 8 points have nowhere to go.
- **Skill slots**: the HUD has four skill rings (Q, E, R, F; `SKILL_SLOTS = 4`, `JOB_SKILL_SLOTS = 4`). A class fills
  three; the F ring sits empty. The Ultimate has its own button. **A fourth class skill needs no new button.**
- **Damage per level is not +1.** A weapon hit is (weapon + level - 1) x 1.05^(level - 20): the +1 a level, and 5% more
  a level, compounding, from Lv. 20 (#865, 10 Dec). The Warrior's average hit with the weapon of its level: Lv. 10: 36,
  Lv. 20: 56, Lv. 30: 126, Lv. 45: 357, Lv. 60: 1,081, Lv. 75: 2,752. Monster HP grows at about the same rate (Lv. 16
  lobster 385, Lv. 30 mummy 1,120, Lv. 61 cave wisp 12,300, Lv. 75 fuse sprite 29,500), so a monster 14 levels below you
  always takes about as many hits: that is what Daniel feels.
- **Hits to kill today** (an average class's basic attack, the weapon of its level, a monster of that level):

  | You | Monster 14 below | 5 below | same level | 3 above |
  | --- | --- | --- | --- | --- |
  | Lv. 10 | 0.6 | 1.6 | 5.3 | 7.6 |
  | Lv. 20 | 1.6 | 5.2 | 9.3 | 7.6 |
  | Lv. 30 | 2.6 (lobster, Lv. 16) | 6.4 | 7.4 | 11.6 |
  | Lv. 45 | 2.6 | 6.0 | 9.1 | 10.6 |
  | Lv. 60 | 2.8 | 5.9 | 10.0 | 12.7 |
  | Lv. 75 | 3.7 | 7.6 | 8.9 | 8.9 (nothing above 75) |

---

❓ **Q1** - **Ranks: top rank 5, and what each rank is worth**: Every class skill, upgrade and new skill tops out at
rank 5 (`JOB_SKILL_MAX` 10 to 5), 1 point a rank as now. Rank r is worth today's rank 2r, so rank 5 is today's rank 10,
and rank 5 then gets a bonus on top: **10% more damage (or heal, guard, shield) and 10% shorter cooldown than today's
rank 10.** Examples at rank 5: Twin Claw 2 x 160% every 5.0 s (today rank 10: 2 x 145%, 5.5 s); Triple Stab 3 x 185%
every 5.9 s (today 3 x 168%, 6.5 s); Iron Wall 43% for 9.6 s every 18.2 s (today 39%, 8.7 s, 20.2 s). A class skill at
rank 5 opens its two upgrades, and an upgrade at rank 5 opens its layer 3, as rank 10 does today.

➡️ Yes: top rank 5, rank r = today's rank 2r, rank 5 plus 10% and 10% shorter cooldowns; rank 5 opens the next layer.

---

❓ **Q2** - **The refund**: Your words: "refund the skill points to those who have more than 5 lvs added for that
skill". Read as written: **every skill and upgrade above rank 5 drops to 5 and gives the rest back.** Twin Claw at 10
becomes 5 (now as strong as today's 10, plus Q1's bonus) and gives 5 points back; at 7 it becomes 5 and gives 2 back.
Nothing below 5 changes. A taken upgrade stays taken. A Lv. 75 with today's full tree (60 points) keeps everything at
rank 5 (30 points) and gets 30 back to spend on Q4's fourth skill and Q5's layer 3. (The other reading, halving every
rank, gives fewer points back and leaves low ranks weaker; not recommended.)

How: Convex does it the first time a new app loads your profile (no bulk run over the table: Convex bandwidth), in
new optional fields beside the old ones (additive schema only). The app then shows once: **"Skills now go to rank 5.
Your skills kept their strength and 30 class points came back. Spend them in Skills."** Older apps keep working: the
old fields stay written in today's units (rank 5 saved as 10), so an older phone still shows the skill at its top, its
upgrade taken, and casts it at the new strength (the room decides every hit). An older phone can't see or spend the
points that came back until it updates; Convex refuses a spend it sends past rank 5.

➡️ Yes: cap at 5 and refund the rest, on first load by a new app, new optional fields, the old fields kept in old units,
a one-time "N class points came back" notice.

---

❓ **Q3** - **Damage that grows with your level against weaker monsters**: Your +3 a level in place of +1 makes every
fight shorter by the same share, so a Lv. 30 still needs 1.5 hits on a Lv. 16 (and same-level fights halve, to about
4 hits). The gap you want comes from monsters below you, so the recommended rule is an **over-level bonus: you deal 12%
more damage for each level you are above the monster** (today you deal 5% less for each level below it; that stays).
Same-level fights are unchanged; monsters below you fall much faster:

| You | 14 below | 5 below | same level | 3 above |
| --- | --- | --- | --- | --- |
| Lv. 10 | 0.3 | 1.0 | 5.3 | 7.6 |
| Lv. 20 | 0.6 | 3.2 | 9.3 | 7.6 |
| Lv. 30 | **1.0** (the Lv. 16 lobster) | 4.3 | 7.4 | 11.6 |
| Lv. 45 | 0.9 | 4.4 | 9.1 | 10.6 |
| Lv. 60 | 1.1 | 4.0 | 10.0 | 12.7 |
| Lv. 75 | 1.4 | 5.1 | 8.9 | 8.9 |

For comparison, +3 a level alone: Lv. 30 gives 1.5 / 3.7 / 4.2 / 6.6; Lv. 75 2.1 / 4.2 / 5.0 / 5.0. Skills and the
Ultimate get the same bonus (it is on the hit, not the weapon); bosses too. EXP for low monsters is untouched (the level
gap already cuts it).

➡️ Yes: +12% damage a level above the monster, in place of +3 a level; the weapon curve stays as it is.

---

❓ **Q4** - **Monsters: more HP and strength**: Layer 3 and the fourth skill make a full Lv. 75 tree 22 to 27% quicker on
one monster than today's best build of its class, and 34 to 55% on a pack; Q1's bonus adds about 10% more (skills are
about half of a fight's damage). To keep a same-level fight where the pace test holds it (5 to 10 basic hits; about 9
today at Lv. 75, about 8 after this) and the Lv. 65 to 75 climb about 10 hours, **every monster and boss gets more HP by
level band: +10% up to Lv. 30, +20% from 31 to 50, +25% from 51 (where layer 3 and the fourth skill are reachable),
and its touch and moves hit 15% harder everywhere.** The Runaway Engine: 150,000 to 187,500 HP, touch 190-210 to
219-242. The Desert, Caverns and Metro keep their order and gaps; the pace test and the damage curve test are re-pinned
in the same PR.

➡️ Yes: HP +10% / +20% / +25% by band, touch and moves +15%, bosses included, the pace rule kept.

---

❓ **Q5** - **Layer 3: one per layer-2 upgrade, and when it opens**: 24 layer-3 skills, one under each upgrade, so the
upgrade you chose decides the layer 3 you can reach (the paths are drawn in the doc: `skills-layer3/tree-mage.svg`).
Each has 5 ranks, opens when its upgrade is at rank 5 **and you are Lv. 45** (about where The Desert starts; without a level gate it
opens at about Lv. 37), and replaces its upgrade on the ring. Rank 1 beats its upgrade at today's rank 10, in a cast and
over a fight. The 24 are listed in the doc with numbers; for example Pyroblast (from Fireball: 440% and a 3 s burn,
280% around), Starfall (from Falling Star: three great arrows 0.5 s apart), Flurry (from Triple Stab: five stabs),
Tempest (from Whirlwind: hold to keep spinning, a hit all round every 0.4 s). Bosses take the damage of every one and
are never stunned, pinned, frozen or lured.

➡️ Yes: one layer 3 per upgrade as listed, 5 ranks, opening at its upgrade's rank 5 and Lv. 45.

---

❓ **Q6** - **The fourth class skill**: Each class gets a fourth class skill on the empty F ring, with two upgrades and a
layer 3 under each, like the others: **Mage: Arcane Orb** (a slow orb that hits everything it passes; Frost Orb slows,
Chaos Orb bounces). **Archer: Hunter's Trap** (a trap at your feet that pins; Explosive Trap, Net Trap). **Rogue: Poison
Blade** (stabs poison for a while; Venom stacks higher, Paralytic stuns at three stacks). **Warrior: Leap** (a leap onto
a spot; Earthquake hits wider, Guardian Leap lands by the friend in most trouble). It **opens at Lv. 30**, 1 point a
rank like the others. Points then add up: 4 skills x (5 + 5 + 5) = 60, full at Lv. 67, 8 left at Lv. 75 for the next
cap raise (as today).

➡️ Yes: these four, on F, from Lv. 30, 1 point a rank.

---

❓ **Q7** - **Switching paths**: Today the only way back is the class reset (200 coins at Wilfred, every rank and the
class gone). With paths, add a **branch reset at Wilfred: 60 coins gives back one class skill's upgrade and layer 3
(their points too), so you can choose that skill's other path.** The class reset stays as it is.

➡️ Yes: a 60-coin branch reset at Wilfred, one skill at a time; the class reset unchanged.

---

❓ **Q8** - **The split, in order, each PR playable on its own**:
1. Ranks to 5, Q1's bonus and Q2's refund (Convex, the room, the Skills window, the notice).
2. Q3's over-level bonus and Q4's monster HP and strength (the pace and damage curve tests re-pinned).
3. to 6. Layer 3, one class a PR (Mage, Archer, Rogue, Warrior): 6 skills each, with art and previews, and the branch
   reset in PR 3.
7. to 10. The fourth skill, one class a PR, with its two upgrades and their layer 3s (5 skills each).

Each changes the room, so each gets a review of its head (CodeRabbit, the Plains netcode), Fable's review, STAGING
READY for you, and iPhone and web screenshots. A fight across a release: rooms restart on deploy and fighters rejoin
with their saved ranks, so nobody is mid-cast on old numbers; cooldowns and the Ultimate meter are kept as now.

➡️ Yes: this order and split.

---

# The design

A plan only: nothing here is built. Where a round-1 answer above differs from this section, the answer wins.

## 1. What there is today (2.17.171)

Each class has a basic attack, three class skills (layer 1) and one Ultimate. A class skill at rank 10 opens two
upgrades (layer 2); you take one for good and it replaces the skill on its ring (ADR 0026). Rank-10 numbers, as the
Skills window prints them (`jobSkillNumbers`):

| Class | Layer 1 (rank 10) | Layer 2, path A (rank 10) | Layer 2, path B (rank 10) |
| --- | --- | --- | --- |
| Mage | Twin Claw: 2 x 145%, 5.5 s | Triple Claw: 3 x 155%, 5.1 s | Fireball: 410%, 260% to others within 2.0, 5.5 s |
| Mage | Blink: 4.85 units, 6.9 s | Warp: 5.5 units, wormhole 6 x 20% in 2.2, 6.9 s | Nova Step: 5.5 units, 240% in 2.0, 0.7 s untouchable, 6.9 s |
| Mage | Group Heal: you 52, others 104, 3.4 units, 13.7 s | Sanctuary: you 24 / others 48 a second for 6 s, 4.0 units, 13.7 s | Guardian Light: you 92 / others 184, 50 HP shield 5 s, 13.7 s |
| Archer | Double Shot: 2 x 135%, 5.5 s | Triple Shot: 3 x 148%, 5.1 s | Piercing Arrow: 380%, 250% behind, 5.5 s |
| Archer | Roll Shot: 117%, 6.9 s | Pinning Shot: 210%, pinned 3 s, 6.9 s | Scatter Shot: 190% at up to 3, 6.9 s |
| Archer | Arrow Rain: up to 6 x 54%, 12.4 s | Arrow Storm: up to 8 x 65% in 3.0, 12.4 s | Falling Star: 600% in 2.0, lands after 0.8 s, 12.4 s |
| Rogue | Twin Stab: 2 x 135%, 6.9 s | Triple Stab: 3 x 168%, 6.5 s | Backstab: 315%, 70% critical, 6.9 s |
| Rogue | Dodge: 0.49 s untouchable, 2 s | Shadow Step: 0.7 s, next stab a sure crit for 270%, 2 s | Smoke Bomb: 0.7 s, chasers lose you 3 s, 2 s |
| Rogue | Fan of Knives: 125% in 3.1, 8.2 s | Blade Storm: 3 x 95% in 3.6, 8.2 s | Dagger Volley: 220% in a fan 5.5 long, 8.2 s |
| Warrior | Cleave: up to 310%, 9.5 s | Crushing Blow: up to 630% on one, 9.5 s | Whirlwind: up to 480% all round in 3.6, 9.5 s |
| Warrior | Charge: 240%, stunned 2 s, 8.2 s | Stunning Charge: 400%, stunned 3 s, 8.2 s | Trample: 360% to all along 5.0, 8.2 s |
| Warrior | Iron Wall: 39% less for 8.7 s, 20.2 s | Fortress: 60% less for 14 s, steady, 20.2 s | War Cry: you 55%, others 40% within 4.0 for 12 s, taunts, 20.2 s |

Ultimates: Arcane Beam (Mage), Gale Arrow (Archer), Shadow Veil (Rogue), Awakening (Warrior). Points and slots: see
round 1's facts.

## 2. The tree after the rework

Every class gets 4 class skills x (1 + 2 upgrades + 2 layer 3s), 20 tiles, of which a fighter learns at most 12 (each
skill, one of its upgrades, that upgrade's layer 3). Every rank is 1 point, top rank 5, so a full path is 15 points and
the tree 60.

![The Mage's tree, every path](skills-layer3/tree-mage.svg)

- **Paths.** The upgrade you take decides which layer 3 you can reach: Twin Claw → Fireball → Pyroblast closes Triple
  Claw and Claw Barrage. 4 skills x 2 paths = 16 builds a class.
- **On the ring.** Each layer replaces the one above it on its ring, as upgrades do today: Q holds Twin Claw, then
  Fireball, then Pyroblast.
- **Gates** (round 1 answers): a layer opens when the skill above it is at rank 5, with no level gate; the fourth skill opens at Lv. 20.
- **When points arrive** (1 a level from 3 at Lv. 10): a first layer 3 at rank 1 as early as Lv. 18 (11 points down one
  path); three skills at rank 5 by Lv. 22; their upgrades at 5 by Lv. 37; the fourth skill and its upgrade at 5 by
  Lv. 47; all four layer 3s at 5 by Lv. 67; 8 points left at Lv. 75.
- **Switching paths**: 50 coins to reset a layer 3, 100 for an upgrade with its layer 3, at Wilfred (round 2 Q7).
- **The damage curve** (round 2): a hit is (weapon + 2 a level) x 1.05 a level from Lv. 1, about 9,700 at Lv. 75
  (round 3 Q1). Monster HP is today's x (new hit / today's hit at its level) x the tree's power at that level; touches and
  moves 15% harder; no more 5% less / 8% more for a monster above you; no bonus for being above a monster (round 3 Q2).

The HUD needs no new button: the fourth skill takes the F ring, empty for every class today.

![The HUD with four class skills](skills-layer3/hud-fourth-ring.svg)

## 3. Layer 3: one under each upgrade

Numbers are rank 1 → rank 5 before the rank-5 bonus of the upgrade each grows from, which a layer 3 carries at every
rank: the Skills window shows each with 10% more damage (heal, guard, shield) and a 10% shorter cooldown. Cooldowns
already include `longerCooldown`. With that, each rank 1 beats its upgrade at the new rank 5 (today's rank 10 plus the
bonus) in one cast and over a fight (checked in the model, section 5). Each keeps
its upgrade's press: held stays held, pressed stays pressed, so an older phone's press of the parent casts it
(ADR 0026). **Bosses** take every hit but are never stunned, pinned, frozen, lured or carried. The path's flavour
(damage or group) follows the upgrade it comes from.

### Mage

| From | Layer 3 | In the game's words | Rank 1 → 5 | On screen |
| --- | --- | --- | --- | --- |
| Triple Claw | **Claw Barrage** | Four claw swipes at your locked or closest monster in reach. | 4 x 122% → 4 x 130%; 5.1 s → 4.9 s | Four claws, alternating sides; the fourth gold and bigger |
| Fireball | **Pyroblast** | A great ball of fire that bursts on the monster it hits and leaves it burning. | 440% + burn 3 x 15%, 260% to others within 2.2 → 480% + 3 x 20%, 280% within 2.4; 5.5 s | A bigger ball with a flame trail; small flames on the target for 3 s |
| Warp | **Singularity** | Blink and leave a deeper wormhole: it drags harder and collapses with a bang. | 7 pulses of 20% in 2.4, pull 0.8, collapse 60% → 7 x 22%, collapse 100%; 6.9 s | Warp's ring, darker, spiralling in; a white flash and ring outwards at the end |
| Nova Step | **Shock Step** | Blink and burst where you land, stunning every monster around you. | 260% in 2.2, stun 1.2 s, 0.7 s untouchable → 300% in 2.6, stun 2 s; 6.9 s | Nova's burst with blue sparks; stars over each stunned monster |
| Sanctuary | **Hallowed Ground** (round 3 Q8; was Haven) | A wider circle that heals everyone in it and burns every monster in it. | you 28 / others 56 a second for 6 s, 5.0 units, monsters 15% of a weapon hit a second → 36 / 72, 6.0 units, 25%; 13.7 s | Sanctuary's circle in gold with rising sparks; a small flare on each monster it hurts |
| Guardian Light | **Lifeward** | Heal and shield everyone around you; anyone it covers who would fall is saved instead. | heal you 100 / others 200, shield 60 for 6 s, saved within 8 s at 1 HP and healed 20% → 120 / 240, shield 90, 12 s, 35%; 13.7 s | Gold wings over each covered player while the ward lasts; a burst of feathers on a save |

### Archer

| From | Layer 3 | In the game's words | Rank 1 → 5 | On screen |
| --- | --- | --- | --- | --- |
| Triple Shot | **Deadeye** | Three arrows that fly further than Triple Shot's; the last is a sure critical hit. A tap, like Triple Shot. | 3 x 150%, reach 7 → 3 x 155%; 5.8 s | The bow's three arrows in white, the last one gold |
| Piercing Arrow | **Ballista Bolt** | A great bolt through every monster in its line, knocking the first one back. | 400% first, 260% behind, reach 7, knockback 1.5 → 440%, 290%; 5.5 s | A thick bolt with a shock ring where it first hits |
| Pinning Shot | **Nailing Shot** | Roll back and nail your target down: your arrows hit it harder while it's held. | 230%, pinned 3 s, your hits on it +6% → 250%, 3.5 s, +10%; 6.9 s. A boss is never pinned but takes the bonus for the time | Pinning Shot's mark, with a red ring while the bonus lasts |
| Scatter Shot | **Suppressing Fire** | Roll back loosing three arrows; the monsters they hit can't start a move for a while. | 210% each at up to 3, no moves 2 s → 230%, 3 s; 6.9 s | A grey "!" struck through over each one held |
| Arrow Storm | **Storm Wall** | Hold and aim a line, let go to rain arrows along it: monsters walking in are knocked back. | 8 volleys of 70% on a lane 6 x 1.6, knockback 0.8 → 80%, lane 7; 12.4 s | Arrow Rain's aim drawn as a lane; arrows falling all along it |
| Falling Star | **Starfall** | Hold and aim, let go to call three great arrows down one after another. | 3 x 210% in 1.8, 0.5 s apart along the aim → 3 x 230%; 12.4 s | Three numbered marks on the ground, filled as each lands ([sketch](skills-layer3/sketches.svg)) |

### Rogue

| From | Layer 3 | In the game's words | Rank 1 → 5 | On screen |
| --- | --- | --- | --- | --- |
| Triple Stab | **Flurry** | Hold briefly, let go to lunge into the first monster in your way and stab it five times. | 5 x 110% → 5 x 120%; 6.1 s → 5.9 s | Five quick white slashes, the last one red |
| Backstab | **Assassinate** | Reappear behind your target for one deadly stab; if it kills, Assassinate is ready again. | 360%, 75% critical → 400%, 85% critical; 6.9 s | Backstab's puff, a red slash; the ring flashes ready on a kill |
| Shadow Step | **Twin Shadows** | A quick sidestep nothing can touch; your next two stabs are sure critical hits. | 0.7 s untouchable, 2 stabs within 2.2 s primed, +130% → 0.8 s, 2.6 s, +160%; 2 s | Two blade glows on the dagger, one going out with each stab |
| Smoke Bomb | **Smoke Screen** | A sidestep into a big cloud of smoke: every player inside it is lost to the monsters chasing them. | cloud 3 units for 4 s → 4 units for 6 s; 8 s → 6 s. A boss is never fooled | A grey cloud that stays and thins as it runs out |
| Blade Storm | **Cyclone** | Spin with your knives out and keep moving, hitting everything around you five times. | 5 x 80% in 3.8 over 1.2 s, walking at 60% → 5 x 90%; 8.2 s | Blade Storm's ring, drawn round you as you walk |
| Dagger Volley | **Barbed Volley** | Throw a fan of barbed daggers: the next hit on each from anyone tears the barb out for more. | 230% in a fan 5.5 long, barb +80% for 5 s → 260%, +120%; 8.2 s | A small barb on each monster hit; a red tear when it is pulled |

### Warrior

| From | Layer 3 | In the game's words | Rank 1 → 5 | On screen |
| --- | --- | --- | --- | --- |
| Crushing Blow | **Stagger Blow** | Hold, then one great blow that breaks the monster's move: a boss too. | up to 660%, its move cancelled and none for 2 s (a boss 1 s) → 700%, 3 s (1.5 s); 9.5 s | Crushing Blow's crack; the struck monster's wind-up ring shatters |
| Whirlwind | **Tempest** | Hold to keep spinning, hitting everything around you as you walk. | a hit all round every 0.4 s for up to 2 s, 105% each in 3.8, walking at half pace; 9.5 s | Rings of orange round you, one per hit ([sketch](skills-layer3/sketches.svg)) |
| Stunning Charge | **Juggernaut** | Rush into a monster, stun it, and your next swing on it within 2 s is a sure critical hit. | 440%, stunned 3 s → 500%, 3.5 s; 8.2 s | Charge's aura and stars; the greatsword glows until the swing |
| Trample | **Battering Ram** | Rush through the monsters in your way and carry them with you to where you stop. | the first 370%, each carried 75% of that, up to 4 carried, 5 units → 390%, 6 carried, 5.5 units; 8.2 s | Trample's trail; carried monsters slide ahead of you and land in a heap |
| Fortress | **Thornwall** | Brace harder than ever: nothing knocks you back, and whatever hits you is hurt. | 62% less for 14 s, each touch hurts its monster 12% of a swing → 66% for 16 s, 18%; 20.2 s | Fortress's shell with spikes; a small red flash on each monster that touches you |
| War Cry | **Rallying Cry** | A great shout: you and everyone near you take less, and the others hit harder and move quicker. | you 55%, others 45% less, +10% damage and pace, 4.5 units, 12 s → others 50%, +15%, 5 units; 20.2 s | War Cry's rings; a red banner icon over each player who has it |

## 4. The fourth class skill

Each opens at Lv. 20 on the F ring, with two upgrades at its rank 5 and a layer 3 under each at the upgrade's rank 5.
Picks from round 2 Q6 and Daniel's 2:34pm message; round 3 Q4 to Q7 settle the Hawk, the Clone and Arcane Orb's upgrades. Hunter's Trap and Poison Blade move to the spare list (round 2 Q6). Numbers are before the rank-5 bonus; as in section 3, the upgrades and layer 3s carry it at every rank.

| Class | Skill (layer 1) | Upgrade A → its layer 3 | Upgrade B → its layer 3 |
| --- | --- | --- | --- |
| Mage | **Arcane Orb**: a slow orb 5 units ahead at 4 a second, hitting each monster it passes 3 times. 3 x 40% → 3 x 60%; 11 s → 10 s | **Meteor Orb**: aim a spot up to 6 units away; 0.6 s later it falls there as a burning star, 200% → 240% in 2; 9 s → **Meteor Shower**: three fall 0.3 s apart, 3 x 85% → 3 x 95% in 1.5; 10 s | **Orb Explosion**: each monster it touches bursts, 40% → 50% within 1.5 (as well as its 3 x 60%); 9 s → **Chain Reaction**: bursts 50% → 55%, and a monster a burst kills bursts again (100%), once each |
| Archer | **Hawk Companion**: for 10 s a hawk pecks the monster you hit last once a second, 25% → 35% of a weapon hit; 20 s | **Raptor**: 12 s, 40% → **Sky Hunter**: every 4th peck a dive, 70% and stunned 0.5 s (a boss not); 22 s | **Scout Hawk**: 12 s, 30%; what it pecks takes 10% more from everyone → **Eagle Eye**: 14 s; marks the last three monsters you hit, 10% more from everyone for 4 s each |
| Rogue | **Shadow Clone**: for 6 s a clone beside you mirrors every hit you land, on the same monster, at a share that rises across its life: 10% → 15% at rank 1, 10% → 23% at rank 5; 20 s | **Twin Fang**: copies your hits on your target only, 7 s, 14% → 30% → **Shadow Dance**: 8 s, 16% → 34%, copying crits as crits | **Split Shade**: two clones copying every hit you land, area hits too, 7 s, each 4% → 10% → **Shadow Army**: three clones, 8 s, each 3% → 8% |
| Warrior | **Leap**: hold and aim up to 4 units, leap (0.6 s, unhurt in the air), 150% → 180% in 1.8, knockback 1; 13 s → 12 s | **Earthquake**: 230% → 260% in 2.4, stunned 0.8 s; 11 s → **Aftershock**: a second ring 0.6 s later, 120% → 140% in 3.2 | **Guardian Leap**: onto the party member in most trouble within 6 (else where you aim), 200%; monsters within 3 of them turn on you 4 s → **Last Stand**: on landing they take 40% → 50% less for 5 s and you are steady 5 s |

Each class keeps its own: the Mage's orbs and stars, the Archer's hawk, the Rogue's shadows, the Warrior's
weight and guarding. No skill above copies another class's (the Mage's stun is a burst's, the Warrior's a charge's or
landing's; the Archer's knockback lane is a wall, the Warrior's War Cry a taunt).

## 5. Balance at Lv. 75

A model, not a room run: the class's damage a second in weapon hits (`sustainedDps`'s formula, every skill at its top,
basic attacks lost to casts counted, crits averaged), each class's best build. "Pack": a Metro 3 crowd of three (two
track crickets and a rust centipede) bunched within 2 units, each area skill reaching all three. Shadow Step's primed
crit isn't counted (`sustainedDps` doesn't), nor Ultimates. "Rank 5" is after PR 1: today's tree with every skill at the
new rank 5 (the 10% bonus). The later columns carry the bonus too, and layer 3 and the fourth skill carry it at every
rank (sections 3 and 4).

| Class | One monster: today | rank 5 | + layer 3 | + layer 3 and fourth skill | Pack: today | rank 5 | + layer 3 | + both |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Mage | 2.09 | 2.36 (+13%) | 2.71 (+30%) | 3.01 (+44%) | 3.61 | 4.22 (+17%) | 5.30 (+47%) | 6.54 (+81%) |
| Archer | 2.27 | 2.62 (+16%) | 3.03 (+34%) | 3.36 (+48%) | 4.10 | 4.86 (+18%) | 5.60 (+36%) | 5.91 (+44%) |
| Rogue | 2.57 | 2.78 (+8%) | 3.17 (+24%) | 3.52 (+37%) | 3.32 | 3.69 (+11%) | 4.55 (+37%) | 4.98 (+50%) |
| Warrior | 2.20 | 2.41 (+9%) | 2.76 (+25%) | 3.09 (+40%) | 4.45 | 4.87 (+9%) | 5.58 (+26%) | 6.69 (+50%) |

- **The 15% rule**, with the rank-5 bonus: after PR 1 the strongest build is the Rogue's on one monster (2.78) and the
  Warrior's on a pack (4.87). With layer 3 the strongest is the Rogue's 3.17 (+14%) and, on a pack, the Archer's 5.60
  and the Warrior's 5.58 (+15%, after Battering Ram's carried monsters went to 75%). Against today's builds, before the
  bonus, every column is about 10% higher: the bonus is Daniel's (round 1 Q1) and lifts everyone, so the rule is held
  against the build after it. The fourth skill goes past it on purpose, and monster HP takes that back (phased, per PR).
- **Every layer 3 at rank 1 beats its upgrade at the new rank 5**, in one cast and over a fight: by 0.7% (Claw Barrage)
  and 0.8% (Battering Ram) to 8.6% (Juggernaut) over a fight.
- **Order** on one monster: Rogue, Archer, Warrior, Mage (Claw Barrage trimmed so the Mage stays last); on a pack Archer
  and Warrior, Mage, Rogue.
- **Today's best builds**: Mage Triple Claw + Nova Step; Archer Triple Shot + Pinning Shot + Falling Star (Piercing +
  Scatter + Falling Star on a pack); Rogue Triple Stab + Blade Storm; Warrior Crushing Blow + Stunning Charge (Whirlwind
  + Trample on a pack).

**Time to kill, solo, at Lv. 75 in Railsteel** (weapon hit 2,752; today's monster HP, so before Q4; worked out before the rank-5 bonus, which takes about a tenth off the later columns):

| Class | Runaway Engine (150,000 HP; a hit while it runs counts a quarter: about 54% of a lap's damage lands): today / + layer 3 / + both | Metro 3 crowd (76,500 HP in all): today / + layer 3 / + both |
| --- | --- | --- |
| Mage | 51 s / 45 s / 40 s | 7.7 s / 6.7 s / 5.4 s |
| Archer | 47 s / 41 s / 37 s | 6.8 s / 5.9 s / 5.1 s |
| Rogue | 41 s / 37 s / 34 s | 8.4 s / 6.9 s / 6.2 s |
| Warrior | 48 s / 43 s / 39 s | 6.2 s / 5.3 s / 4.5 s |

**Standing in a Metro 3 pair** (a cricket and a centipede touching you, one bump each every 2.5 s, 106 HP each through
Railsteel's 48 Defence: about 85 HP a second; no potions, no kiting; each class's own guard or heal at its top, cast at
once):

| Class (Lv. 75 HP) | Today's best guard | Seconds | With layer 3 | Seconds |
| --- | --- | --- | --- | --- |
| Mage (632) | Sanctuary | 9.1 | Hallowed Ground | about 10 (no damage cut, but the pair burns) |
| Mage | Guardian Light | 8.0 | Lifeward (one save) | 11.1 |
| Archer (672) | none (lives by distance) | 7.9 | Storm Wall's knockback, not modelled | about 10 |
| Rogue (672) | Shadow Step or Smoke Bomb, 35% of the time untouchable | 12.2 | Twin Shadows | 12.2 (gains damage, not time) |
| Warrior (988) | Fortress | 20.0 | Thornwall | 22.2 |
| Warrior | War Cry | 18.2 | Rallying Cry | 18.2 for the Warrior; others get 45-50% |

Q4's +15% touch takes about an eighth off every one of these.

## 6. Older phones

As ADR 0026's rounds: layer 3 is upgrade round 6 to 9 (one class a PR), and a phone that says it can draw only an
earlier round is told each layer 3 by its upgrade's name, so it draws the upgrade and the room decides the hit. A fourth
class skill has no parent to be named after: its casts and hits go to older phones without a skill name, as Ultimates
do (`withoutUltimates`); an older phone's F ring stays empty and it can't cast it. The rank rework's compatibility is
round 1 Q2.

## 7. Tests each build PR adds

- Every layer 3 at rank 1 beats its upgrade at rank 5 (today's rank 10) in one cast and over a fight; each class's best
  full build stays within 15% of today's strongest, before the fourth skill.
- The refund: a profile with ranks past 5 comes back capped with the right points, once; an older app's fields keep
  the old units.
- The damage curve: (weapon + 2 a level) x 1.05 a level; a Lv. 30 kills a Lv. 16 in under 2.5 hits; the pace test's
  same-level 5 to 10 hits at every band with the new monster HP; damage of 10,000 and over shown as K.

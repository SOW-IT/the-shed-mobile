# Plan: the fourth skill layer (the masteries)

Daniel, 26 Dec 2026: "fourth layer of skills don't have to be at lvl 70". On 30 Dec: "replace 4th layer with 2 new options per 3rd
layer skill".

## What it is

- Two **masteries** under each of the 32 layer 3s, and you choose one. They open once that layer 3 is at rank 5, with no level of
  their own. The first can be learned at Lv. 23.
- Five ranks, one class point each. The level cap stays 75, where a player has 8 points for them.
- Not a new cast: the layer 3's own cast changes, so no slot, key or aim does.
- Wilfred switches paths at 50 coins a layer, as before: 50 to change a mastery.
- The 32 single masteries from 26 Dec are gone. Ranks in them come back as class points, for nothing, when the profile is read.

## What a rank gives

| Twist | A rank | At rank 5 |
| --- | --- | --- |
| Power (all but the support ones) | 3% more damage | 15% |
| The wounded, below 35% health, or the unhurt, above 80% | 6% more again | 30% |
| Bosses, or a monster with no other within 2.5 units | 4% more again | 20% |
| Crowds: each monster within 2.5 units, up to 3 | 2% more again | 10% each |
| Burn, over the 3 s after the last hit | 3% of the hit | 15% |
| Splash on what stands within 2.5 units | 6% of the hit | 30% |
| Marks it: everyone's hits do more for 3 s | 1.6% | 8% |
| Health per hit, at most once every 0.35 s | 0.4% of your top health | 2% |
| Health per kill | 1.2% of your top health | 6% |
| Cooldown | 2% shorter | 10% |
| On cast, you and players within 4 units, at most once every 5 s: a heal, or a shield for 5 s | 2% of your top health | 10% |
| The same, taking less damage for 5 s | 3% less | 15% |

A burn or a splash carries none of the skill's own bonuses, and sets off no other. Splash is only on skills that hit one monster.

## The 64

| Class | Layer 3 | One | The other |
| --- | --- | --- | --- |
| Mage | Claw Barrage | **Ember Claws**: burn | **Rending Claws**: the wounded |
| Mage | Pyroblast | **Wildfire**: crowds | **White Flame**: a monster alone |
| Mage | Singularity | **Event Horizon**: marks it for everyone | **Crushing Gravity**: crowds |
| Mage | Shock Step | **Static Shell**: shield on cast | **Thunderclap**: crowds |
| Mage | Hallowed Ground | **Healing Light**: heal on cast | **Judgement**: the wounded |
| Mage | Lifeward | **Second Breath**: heal on cast and cooldown | **Aegis**: less damage taken and cooldown |
| Mage | Meteor Shower | **Falling Embers**: burn | **Skybreaker**: bosses |
| Mage | Chain Reaction | **Critical Mass**: crowds | **Soul Spark**: health per kill |
| Archer | Deadeye | **Heartseeker**: the wounded | **Hunter's Mark**: marks it for everyone |
| Archer | Ballista Bolt | **Siege Breaker**: bosses | **Splinter Bolt**: burn |
| Archer | Nailing Shot | **Shrapnel**: splash | **Deep Wound**: burn |
| Archer | Suppressing Fire | **Field Cover**: shield on cast | **Crossfire**: crowds |
| Archer | Storm Wall | **Lifegiving Rain**: health per hit | **Monsoon**: cooldown |
| Archer | Starfall | **Burning Sky**: burn | **First Light**: the unhurt |
| Archer | Sky Hunter | **Razor Talons**: the wounded | **Apex Hunter**: a monster alone |
| Archer | Eagle Eye | **Watchful Eye**: cooldown | **Kindred Wings**: heal on cast |
| Rogue | Flurry | **Bloodletter**: burn | **Relentless**: a monster alone |
| Rogue | Assassinate | **Cold Open**: the unhurt | **Reaper**: health per kill |
| Rogue | Twin Shadows | **Dusk Veil**: shield on cast and cooldown | **Night Breath**: heal on cast and cooldown |
| Rogue | Smoke Screen | **Shroud**: less damage taken and cooldown | **Healing Mist**: heal on cast and cooldown |
| Rogue | Cyclone | **Red Harvest**: health per hit | **Whirling Blades**: crowds |
| Rogue | Barbed Volley | **Poison Barbs**: burn | **Open Wounds**: marks it for everyone |
| Rogue | Shadow Dance | **Final Act**: the wounded | **Duet**: a monster alone |
| Rogue | Shadow Army | **Dark Host**: crowds | **Endless Night**: cooldown |
| Warrior | Stagger Blow | **Giant Slayer**: bosses | **Sunder**: marks it for everyone |
| Warrior | Tempest | **Blood Whirl**: health per hit | **Wide Swings**: crowds |
| Warrior | Juggernaut | **Unstoppable**: shield on cast | **First Impact**: the unhurt |
| Warrior | Battering Ram | **Wrecking Run**: crowds | **Finish Line**: the wounded |
| Warrior | Thornwall | **Bramble**: crowds | **Iron Bloom**: heal on cast |
| Warrior | Rallying Cry | **War Song**: heal on cast and cooldown | **Shield Wall**: shield on cast and cooldown |
| Warrior | Aftershock | **Fault Line**: burn | **Landslide**: crowds |
| Warrior | Last Stand | **Hold the Line**: shield on cast | **Heroic Landing**: heal on cast |

## Older phones

`UPGRADE_SET` is 15. A phone that says 14 or less is not sent a mastery's id, so it sees the layer 3 alone, and the server refuses
the old masteries it may still offer. Its Wilfred shows a path's price without the mastery, so `resetPath` charges it that and takes
the mastery back for nothing (`showsChoices`).

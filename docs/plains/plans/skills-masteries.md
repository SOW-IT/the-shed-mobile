# Plan: the fourth skill layer (the masteries)

Daniel, 25 Dec 2026: "work on a new map and 4th layer of skills new lvl 70", then on 26 Dec: "fourth layer of skills don't have to be at
lvl 70".

## What it is

- One **mastery** under each of the 32 layer 3s. It opens once that layer 3 is at rank 5, with no level of its own, as layers 2
  and 3 do. The first can be learned at Lv. 23, with every point put into one path.
- Five ranks, one class point each. The level cap stays 75.
- It is not a new cast. The layer 3's own cast gets stronger, so no slot, key or aim changes, and a phone on an older
  version sees the cast it already knows.
- Points past Lv. 67 had nowhere to go. A Lv. 75 player has 8 to spare, so a whole mastery and more than half of a
  second. Which one is the choice.
- Wilfred switches paths at 50 coins a layer, as before: 50 for a mastery alone, 100 for a layer 3 with it, 150 for an
  upgrade with both.

## What a rank gives

| Twist | A rank | At rank 5 |
| --- | --- | --- |
| Power (all but the support ones) | 3% more damage | 15% |
| Hurt monsters, below 35% health | 6% more again | 30% |
| Fresh monsters, above 80% health | 6% more again | 30% |
| Bosses | 4% more again | 20% |
| Health per hit | 0.4% of your top health, at most once every 0.35 s | 2% |
| Cooldown | 2% shorter | 10% |
| Heal on cast, you and players within 4 units | 2% of your top health, at most once every 5 s | 10% |

## The 32

| Class | Layer 3 | Mastery | Twist |
| --- | --- | --- | --- |
| Mage | Claw Barrage | **Endless Claws** | hurt monsters |
| Mage | Pyroblast | **Sunfire** | fresh monsters |
| Mage | Singularity | **Black Hole** | cooldown |
| Mage | Shock Step | **Storm Step** | heal on cast |
| Mage | Hallowed Ground | **Holy Ring** | heal on cast |
| Mage | Lifeward | **Guardian Angel** | cooldown and heal on cast |
| Mage | Meteor Shower | **Cataclysm** | hurt monsters |
| Mage | Chain Reaction | **Supernova** | fresh monsters |
| Archer | Deadeye | **Perfect Aim** | hurt monsters |
| Archer | Ballista Bolt | **Siege Bolt** | bosses |
| Archer | Nailing Shot | **Iron Nail** | fresh monsters |
| Archer | Suppressing Fire | **Covering Fire** | heal on cast |
| Archer | Storm Wall | **Hurricane** | health per hit |
| Archer | Starfall | **Comet Rain** | cooldown |
| Archer | Sky Hunter | **Storm Talon** | bosses |
| Archer | Eagle Eye | **Far Sight** | cooldown |
| Rogue | Flurry | **Hundred Cuts** | hurt monsters |
| Rogue | Assassinate | **Silent End** | fresh monsters |
| Rogue | Twin Shadows | **Twilight** | cooldown and heal on cast |
| Rogue | Smoke Screen | **Nightfall** | cooldown and heal on cast |
| Rogue | Cyclone | **Razor Wind** | health per hit |
| Rogue | Barbed Volley | **Thorn Rain** | hurt monsters |
| Rogue | Shadow Dance | **Eclipse** | bosses |
| Rogue | Shadow Army | **Legion** | cooldown |
| Warrior | Stagger Blow | **Titan Breaker** | bosses |
| Warrior | Tempest | **Maelstrom** | health per hit |
| Warrior | Juggernaut | **Full Tilt** | fresh monsters |
| Warrior | Battering Ram | **Stampede** | hurt monsters |
| Warrior | Thornwall | **Living Fortress** | heal on cast |
| Warrior | Rallying Cry | **Battle Hymn** | cooldown and heal on cast |
| Warrior | Aftershock | **World Ender** | hurt monsters |
| Warrior | Last Stand | **Never Fall** | heal on cast |

## Older phones

An older phone's Wilfred shows a path's price without its mastery, so `resetPath` charges it that and takes the mastery
back for nothing (`showsMasteries`). It also counts mastery ranks as points still to spend; the server refuses those.

`UPGRADE_SET` is 14. A phone that says 13 or less is not sent a mastery's id; its casts, hits and cooldowns are the
layer 3's.

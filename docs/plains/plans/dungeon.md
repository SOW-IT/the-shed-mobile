# Party dungeons from The Outpost

Status: built on 24 Dec 2026 from the round 1 answers, on `docs/plains-dungeon`. What it came out as, with the numbers: `docs/plains/DESIGN.md`, "The Sunken Temple as built".

## The ask

Daniel, 24 Dec 2026, 12:55pm, word for word:

> /grill-me mattpocock
> for lvl 30+, add a dungeon quest from the outpost, that can be done if you talk to Daniel while in a party, where you fight various monsters the average of your party's level and there is a final boss that is a lot harder by making hp a lot, to kill, but gives a lot of exp and more potential for drops like 1/2 instead of 1/10 for the area monster
> and the type of dungeon depends on the final boss, so start with a boss like zakum in maplestory where the mechanic is to cut off arms of a big temple like idol like monster and each arm has its own ability and health, then you can target the body, and the moves change once all the arms are destroyed (reference it takes two bosses and maplestory big bosses for inspiration)

"Daniel" in the game is The Outpost's keeper (`DANIEL_KIM`, `shared/plains.ts`). A party is up to 4 (`PARTY_MAX`, `shared/plainsParty.ts`).
MapleStory and It Takes Two are inspiration only: the boss, its moves, its story and its art are our own.

## Round 1: questions

Each has a suggestion. "Yes" from Daniel means the suggestion.

### Getting in

1. **Party size:** 2 to 4 people, everyone Lv. 30 or higher? *Suggested: yes, and no solo runs to start with.*
2. **Starting:** the leader talks to Daniel at The Outpost, everyone gets a "Ready?" prompt, then all go in together to a private copy for that party? *Suggested: yes.*
3. **How often:** as many runs as you like, or a daily limit? *Suggested: full reward for the first 3 runs a day, then less EXP and normal drop chances.*

### The run

4. **Length:** three rooms of monsters, a short rest, then the boss, about 10 to 15 minutes in all? *Suggested: yes.*
5. **Monster level:** the party's average. A Lv. 30 with a Lv. 70 makes 50, very hard for the Lv. 30. *Suggested: only parties within 15 levels of each other.*
6. **Dying:** a teammate revives you by standing next to you for a few seconds, and the run ends if everyone is down at once? *Suggested: yes, with no EXP lost.*

### The boss: a giant stone temple idol

7. **Arms:** six, each with its own health bar and attack (slam, sweep, fireballs, a freezing beam, healing the other arms, calling in monsters)? *Suggested: yes, and the body can't be hurt until all six are gone.*
8. **Teamwork:** some moments that need two people, such as one holding down a glowing plate while the other hits an exposed arm? *Suggested: one or two, simple enough without voice chat.*
9. **After the arms:** the body wakes up with faster, bigger attacks, then gets angrier at 30% health? *Suggested: yes.*
10. **How tough:** about 5 to 7 minutes for a well-geared party of four, less health for smaller parties? *Suggested: yes.*

### Rewards

11. **Drops:** the 1 in 2 chance is rolled separately for each player, so nobody competes for loot? *Suggested: yes.*
12. **What drops:** existing armour and weapons for your level, or a new set only found here? *Suggested: existing gear plus one new cosmetic, such as an idol mask.*
13. **EXP:** levelling alone should stay about 30 hours for Lv. 20 to 75 (Daniel, 24 Dec, 12:49pm). Should a full run give about twice what normal hunting gives in the same time? *Suggested: yes, since it needs a party and the full reward is limited each day.*
14. **Name:** "The Sunken Temple", with a boss called "The Many-Handed Idol"? *Suggested: yes.*

## Round 1: answers

Daniel, 24 Dec 2026, afternoon, word for word ("yes" is the suggestion):

> for the-shed-mobile, on latest main pick up the draft design pr with these answers and implement it
> 1. 2-4 yes
> 2. yes
> 3. daily limit of 1, then less chance, get agy gemini 4 neon to write the copy for the wording of how to deliver this information to the user (and other copies)
> 4. yes
> 5. only allow parties within 15 levels of each other
> 6. yes
> 7. yes
> 8. no required teamwork, make it simple
> 9. yes
> 10. yes, scale based on player size
> 11. it's the chance for everyone
> 12. yes
> 13. give around 5 times what a normal hunting gives at the same time, almost like a quest, maybe around 60-70% of exp for that average level?
> 14. the sunken temple

## The plan

Numbers live in `shared/plainsDungeon.ts`; this says what they are for.

### Getting in

- The leader talks to Daniel at The Outpost and picks The Sunken Temple. It opens for a party of 2 to 4, everyone Lv. 30 or higher, all within 15 levels, all at The Outpost.
- Everyone else gets a "Ready?" card for 30 seconds. One "Not now", or the time running out, calls it off. When all are ready, all go in.
- The copy they go to is theirs. The World map, a poke, a party invite and a teleport never lead into it.
- An older app never shows the card, so nobody on one is ever taken in.

### The run

- One map, four chambers with no door between them. When a chamber is cleared, the whole party is carried to the next after a few seconds, so nobody is left behind.
- Three chambers of monsters the game already has, at the party's average level, three waves each. Then a rest that heals. Then the idol.
- Someone at 0 HP is down, not dead: no EXP lost. A teammate standing next to them for 3 seconds gets them up. When everyone is down the run is over and all go back to The Outpost.

### The Many-Handed Idol

- Six arms round the body, each a monster with its own health bar: slam, sweep, fireballs, a freezing beam, one that heals the others, one that calls monsters in.
- The body can't be hit until all six are gone. Then it wakes with faster, bigger attacks, and at 30% health it gets angrier: shorter warnings and shorter gaps.
- No move needs two people (answer 8).
- Health is by the party's level and size.

### Rewards

- The first win of the day pays in full: about 65% of the EXP bar at the party's average level over the whole run, a 1 in 2 chance of gear for your own level, and a chance of the Idol mask.
- Later wins that day pay less EXP and drop less often. A run you lose doesn't use up the day's full reward.
- Every roll is each player's own.

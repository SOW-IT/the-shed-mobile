# Party dungeons from The Outpost (design, not agreed yet)

Status: round 1 of questions is waiting for Daniel's answers. Nothing here is built.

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

None yet.

## Next steps, for whoever picks this up

1. Write Daniel's answers above, word for word, with the time.
2. Read the code first: rooms and copies, parties, bosses and their moves, drops, quests, EXP limits, older apps.
3. Ask one shorter round 2 with only what is still open, each question with a suggestion.
4. Draft pictures of the boss for Daniel to choose from: whole, half its arms gone, body only.
5. Add the plan here, split into small PRs. Schema changes are additive only, and no native dependency.
6. Build nothing until Daniel has agreed to the plan. This PR stays a draft until then.

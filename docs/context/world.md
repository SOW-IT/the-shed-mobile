# World

An online place where signed-in people walk around as their own character,
chat, play table games and look after a home and a backyard farm. This context
owns places, characters, presence, chat, homes, farms and the Café tables. It
reads names from [Org](./org.md) and opens other contexts' screens (the
Calendar, the Praise List, devotionals, the arcade games) without owning them.

## Places and people

**World**:
The whole online place, reached from Games. Every place in it is drawn the same
way and shares one chat and one set of characters. See
[ADR 0021](../adr/0021-shed-world-garden-without-gl.md).
_Avoid_: game, metaverse, Shed World (in copy, it's "the World")

**Place**:
One area of the World you can walk to: the Garden, the Chapel, the Campfire,
the Café, the Beach or the Library, plus each person's home and each map.
_Avoid_: level, scene, map (that's one part of a field)

**Garden**:
The place everyone arrives in, with the paths to every other place.

**Arcade**:
The cabinet in the Garden that opens the arcade games over the World. Whoever
has them open, or is playing one they opened there, stands beside it on a
spot of their own, with their name over them.
_Avoid_: games machine, lobby

**Garden table**:
The round table in the Garden, in front of the picnic blanket, with three
chairs anyone can sit on. Sitting there is only sitting: no game starts.

**Room**:
One copy of a place, holding up to 20 people. When a room is full, the next
person gets a new copy of the same place.
_Avoid_: server, instance (in copy), lobby

**Character**:
How a person looks in the World, which they make in the character editor.
The same character appears in some arcade games.
_Avoid_: avatar (that's the profile photo), skin

**Here now**:
The people in your room. **Not here right now** lists Staff who aren't in the
World, and anyone there can be poked.

**Napping**:
How someone is drawn after 20 seconds without doing anything: eyes shut, head
down, "z z z" by their name, wherever they are, chair included. Anything they
do wakes them. At the arcade, reading a devotional or playing a game, nobody
naps. Worked out on each phone; a still person writes nothing.
_Avoid_: AFK, idle, away (that's the arcade)

**Poke**:
A ping that asks someone to come to the World, or to your home. Opening it puts
them beside you.
_Avoid_: invite, nudge (that's for a Request)

**Profile** (in the World):
Another person's card, opened from More in the menu you get by tapping them,
from the People list or from their name in the chat: their character drawn
large, where they are, your **head to head** with them, their Café record,
and the actions (visit, invite, play, mute, block, report). Someone under
In the app or **Not here right now** has one too, opened from their row in
People: their character, where they are, head to head and Café record, and
no actions (their row's Poke and invite call them in).
_Avoid_: card (in copy), avatar (that's the profile photo)

**Head to head**:
Your games against one person, per game: played, your wins, theirs and
draws. Counted per game for the Café tables and mahjong hands you both sat
from 2 Dec 2026; Café games before then show as one "Earlier Café games" row.
Arcade scores and scissors paper rock duels aren't head to head.
_Avoid_: versus, rivalry

## Sound

**Area music**:
The music of the place you're in, looping while the World is up. When it
changes, the old track fades out as the new one fades in (1.5 s). It fades out
while an arcade or Café game, a mahjong table or another screen covers the
World, and stops when you leave the World or the app goes to the background.
Each area of The Plains has its own track, shared by its maps so it plays on
from one to the next (The Outpost and the Cave Camp have their own; The
Cloudtop borrows The Mountains' and The Blossom Terraces The Highlands'), and so
does each place of the World; Home and the Backyard share one. The World's
Beach and The Beach 1 and 2 are different tracks.
_Avoid_: soundtrack, BGM (in copy)

**Boss music**:
An area's tense version of its theme, played instead of it once a living
boss comes into sight. The area's theme comes back 4 s after the boss is
beaten, 20 s after it's out of sight while still alive (longer than the
Runaway Engine's lap takes it out of sight), and at once when you leave the
map. It carries on from where it was when the fight began. Each of the eight
areas with a boss has its own.
_Avoid_: battle music, fight theme

**Sound effects**:
The short sounds of the World and its fields, at the Effects level: your
swing (by class) and each skill's family as you make them, hits, crits and
monsters hurt (by size), a monster beaten, a boss waking, you hurt or down,
level ups, quests taken and done, pickups, potions, a gate's countdown and
arrival, and taps on the World's main buttons, buying and selling. Other
players' play at about a third of the level, and only when they're about a
screen from you; a kill is yours, at full level, only when your hit is in
it. At most 6 play at once, and your moments (a level up, a quest, being
knocked down, a boss waking, arrival, buying and selling, your own swing and
cast) play over that limit.
_Avoid_: SFX (in copy)

**Sound settings**:
The Sound switch and the Master, Music and Effects sliders at the top of the
World's Settings, kept on the phone, not the account. Sound starts on, with
Master at 100%, Music at 60% and Effects at 80%. The switch and Master also
cover the party games' sounds, which keep their own switch too. On an iPhone
the silent switch mutes all of it, and it plays alongside other apps' audio.
In a browser, sound starts at the first tap or key press.
_Avoid_: audio settings, mute (for the switch)

## Talking

**Line**:
One chat message, shown as a bubble over its speaker's head. Everyone in the
room receives it, but it shows faded for people out of earshot.
_Avoid_: message, post

**Earshot**:
How close you must be to hear a line clearly. Being out of earshot is a display
choice, not privacy.

**Emote**:
A short animation with a face and an icon, like a wave or a cheer.

**Mutual action**:
Something two people do together after one asks and the other accepts, like a
high five. Both must be standing close.

**Mute** / **Block** / **Report**:
Mute hides one person's bubbles for this visit only. Block lasts and hides both
people from each other. Report keeps the room's recent lines with the reason,
for good.

## Home and farm

**Home**:
A private place each person has, which they decorate with furniture they own.
Others come in only when invited.

**Ask to visit**:
The door button on someone in the World: asks them to invite you to their
home, wherever they are. They answer **Invite** (you get the usual invite) or
Not now (you're told they said not now; an ask nobody answers in time says
so instead). One open ask per pair, ten minutes before asking the same
person again, and none between blocked people.
_Avoid_: knock (in copy), request (that's a reimbursement Request)
_Avoid_: room, house (in copy)

**Backyard**:
The farm behind a home: crop plots to plant, water and harvest, and pens for
chickens and cows to feed. A crop or animal needs looking after once each Sydney
day.
_Avoid_: garden (that's the shared place), farm (alone, in copy)

**Bag**:
Where someone's seeds, feed and harvest are kept, and, on its Fields tab,
their spoils, potions and gear. In a map, the Bag button's count is their
spoils and gear (not the Starter sword), drops not saved yet included.
_Avoid_: inventory

**Shop**:
A character who trades in SOW coins: the Café's shop sells furniture, and the
farm shop by the Garden's flower bed sells seeds, animals and feed and buys
crops and eggs, and Wilfred Teh sells gear and potions and buys spoils.
_Avoid_: store

**Notice board**:
The Garden's board, holding notices admins pin up and the viewer's own
notifications.
_Avoid_: announcements (those are [Org](./org.md)'s messages to Leaders)

## Café tables

**Café table**:
A seat-for-two game in the Café: Four in a Row, Tic-tac-toe, Dots and Boxes,
Five in a Row, Reversi, Mancala, Memory Match, Quarti or Tac. Sitting at a table
with someone starts one round, with a timer per move (one timer covers both cards
of a Memory Match turn). Café tables pay no coins.
_Avoid_: match, lobby

**Quarti**:
The Café table game with sixteen wooden pieces on a four by four board, drawn
in 3D. Each piece has four **traits**: light or dark, tall or short, round or
square, hollow or filled. Each player has the eight of one colour, and places
one of them a turn. Completing a line of four that share a trait wins,
whoever placed the rest. You **choose** a piece, and can change it until it's
placed. The board turns and tilts under a finger, and zooms with two. A first
tap **aims** at a square, showing the piece there, and a second places it.

**Tac**:
The Café table game of stones on a five by five board, drawn in 3D (its id in
the code is `stones`). Each player has 21 **stones** and one **capstone**, and
wins with a **path**: their pieces, on top of their stacks, joining two
opposite sides. A stone lies **flat** (part of a path) or is **standing** (it
blocks, and is part of no path). A **stack** belongs to whoever's piece is on
top. With no path, the most flat stones on top wins once the board is full,
someone has placed every piece, or 30 moves in a row have placed nothing.
The board moves, and an empty square is **aimed** at and then placed on, as in
Quarti; a stack in hand drops a stone at each tap.
_Avoid_: road, wall, Tak

**Café record**:
Someone's wins, losses and draws at each Café table game, shown on their card.

**Watching**:
Following a Café game or mahjong hand without playing it. Players see how many
are watching.
_Avoid_: spectating (in copy)

**Café Games offline**:
The same table games on one phone, with no timer, played by passing the phone
or against **Cinna**, the Café's bot.

**Mahjong table**:
One of two four-seat tables in the Café for Hong Kong mahjong, filled with
people and bots. The first person to sit is the **host**, who sets the rules
and starts each hand. See [ADR 0023](../adr/0023-hk-mahjong-tables.md).

**Hand**:
One deal of mahjong, from the first draw to a win or a drawn wall. A bot takes
the seat of anyone who walks away until they sit back down.
_Avoid_: round, game

**Faan**:
Mahjong's scoring unit. A hand needs at least the table's minimum to win, and
counts no higher than its cap.

## The Plains

Being designed: [docs/plains/DESIGN.md](../plains/DESIGN.md),
[ADR 0024](../adr/0024-plains-live-map-on-durable-objects.md); visits: [ADR 0025](../adr/0025-plains-newest-visit-wins.md).

Planned for PR 3: the Bag gets a Fields tab for spoils and gear, and Wilfred
Teh becomes a Shop that sells gear and buys spoils.

**Field**:
A group of maps where people fight monsters together to earn EXP and level
up: The Plains (reached through a portal from the Garden), The Forest
(through the far portal of The Plains 3), The Beach (through The Forest 1's
branch gate), The Highlands (through the far portal of The Forest 3), The
Ruins (through The Highlands 2's branch gate), The Mountains (through The
Outpost's far gate), The Blossom Terraces (through The Outpost's west gate)
and The Desert (through The Highlands 3's far gate or The Mountains 3's far
gate). The Ruins 3 is a dead end.
_Avoid_: dungeon, RPG (in copy), zone

**Attack range**:
How far your basic attack lands, from your feet: the Warrior's swing 2 units,
the Rogue's stab 1.5, the Mage's claw 4.5, the Archer's arrow 5.5. Drawn as a
faint ring round your own fighter unless "Attack range" is turned off in the
Plains menu's Settings (saved on the device).
_Avoid_: aggro range (that is a monster's), radius

**The Plains**:
The first field, for levels 1 to 9, made of The Plains 1 (Lv. 1-3, green
snails and sprouts, with blue snails as guests), The Plains 2 (Lv. 3-6, blue
snails, ladybugs, red snails and hedgehogs) and The Plains 3 (Lv. 6-9, red
snails, stumps and leaf piles, with hedgehogs and mushrooms as guests, and the
Giant Snail). Since 27 Dec 2026 every level from 1 to 9 has a monster of its own
there or in The Forest 1, and since 31 Dec 2026 each map has one for every level
it recommends.

**The Forest**:
The second field, for levels 9 to 18: The Forest 1 (Lv. 9-12, mushrooms that
hop at you, pinecones that tip themselves along and slimes that bounce, with
horned mushrooms as guests), The Forest 2 (Lv. 12-15, horned mushrooms and blue
slimes, with ribboned pigs as guests) and The Forest 3 (Lv. 15-18, monkeys
that throw coconuts, tree frogs that leap onto you and snakes that lunge, with
ribboned pigs as guests), each reached through the far portal of the one
before.

**The Beach**:
A side road off The Forest 1, for levels 13 to 16: The Beach 1 (Lv. 13-14,
crabs that scuttle sideways and trotting pigs) and The Beach 2 (Lv. 15-16,
pigs with ribbons and lobsters that lunge). Not the Garden-side Beach older
apps reach, which is a place of its own and keeps its name.
_Avoid_: Beach (alone, for these maps), coast

**The Highlands**:
The third field on the main road, for levels 18 to 27, after The Forest 3: The
Highlands 1 (Lv. 18-21, deer that bound, boars that charge and bagpipes that
blast a cone of drone, with snakes as guests), The Highlands 2
(Lv. 21-24, boars, hawks that dive, thistles that throw burrs and wildcats that
pounce) and The Highlands 3 (Lv. 24-27, hawks, bulls that charge, haggises that
bound onto you, cairns that throw three pebbles and wildcats), each reached through the far portal of the
one before.
Since the Ruins opened, The Highlands 3 is off the main road; its far gate
leads on to The Desert.
_Avoid_: hills

**The Ruins**:
The fourth field on the main road, for levels 23 to 35, through The Highlands
2's branch gate: The Ruins 1 (Lv. 23-27, bats that dart in and out and
skeletons that throw bones, with cairns as guests), The Ruins 2 (Lv. 27-31,
skeletons, mummies that breathe grave dust, scarabs that run at you and
gargoyles that leap onto where you stand and canopic jars that spray sand along
four lines, with cairns as guests) and The Ruins 3 (Lv. 31-35, mummies, stone
golems that slam, asps that lunge and jackals that run at you, with gargoyles as
guests), each reached through the far portal of the one before. The Golem King is The Ruins 3's boss.
_Avoid_: dungeon, temple, tomb

**The Mountains**:
The field for levels 35 to 47, through The Outpost's far gate: The Mountains 1 (Lv. 35-39, mountain goats that butt, wolves that lunge and marmots that burrow up under you),
The Mountains 2 (Lv. 39-43, wolves and eagles that dive, with penguins and marmots as
guests) and The Mountains 3
(Lv. 43-47, eagles, penguins that slide at you on their bellies, snow foxes that
lunge, snowmen that throw snowballs and yetis that slam), each reached through the far portal of
the one before. The Great Yeti is The Mountains 3's boss. The Mountains 3's
far gate leads on to The Desert 1.
_Avoid_: peaks, the mountain, snowfield

**The Blossom Terraces**:
The hillside for levels 34 to 42, through The Outpost's west gate, whose maps
are called The Terraces 1 to 4: The Terraces 1 (Lv. 34-36, blossom hares and
stray kites), The Terraces 2 (Lv. 36-38, stray kites, lantern keepers and drum
pandas), The Terraces 3 (Lv. 38-40, drum pandas, paper parasols that spin rain
out in five lines and tile geckos) and The Terraces 4 (Lv. 40-42, tile geckos,
dangos that bounce onto you and petal mantises). The Paper Dragon is The
Terraces 4's boss, and its east gate leads on to The Mountains 2.
_Avoid_: the garden, Japan, blossom fields

**Shut gate**:
A gate that looks like a greyed portal with a lock and takes no one, for a
region not open yet, with a locked spot on the World map. None is left since
the Mountains opened.

**Deep snow**:
Pale patches in The Mountains, off the road between the gates, that you walk
through more slowly. Monsters aren't slowed. The road (**packed snow**) is
clear of it.
_Avoid_: drift, snowbank

**Snowfall**:
Snow falling over the screen in The Mountains, light in The Mountains 1 and
thicker in 3. Only drawn; it changes nothing.

**Pack**:
Wolves hunt in packs: when one wolf starts chasing someone, every wolf near it
that is chasing no one joins the chase. Wolves spawn near each other.
_Avoid_: group, party (a party is people)

**The Desert**:
The field for levels 47 to 62, through The Highlands 3's far gate or The
Mountains 3's far gate (into The Desert 1's branch gate): The Desert
1 (Lv. 47-52, scorpions whose sting poisons, sand worms that burrow and
tumbleweeds that roll at you and antlions that flick sand, with moles as guests), The Desert 2 (Lv. 52-57,
sand worms, vultures that circle and dive, and prickly pears that throw their
fruit) and The Desert 3 (Lv. 57-62, vultures, sand worms and dust devils that
dart at you, with boulder bugs and quartz tortoises as guests), each reached
through the far portal of the one before. The Sand Wyrm is The Desert 3's boss.
Cacti stand where other fields have trees.
_Avoid_: dunes, wasteland, sands

**Poison**:
What a scorpion's sting leaves: four more small hits, a second apart, shown as
green numbers. Armour doesn't cut it; Iron Wall and a shield do. Another sting
starts the four again; it never stacks.
_Avoid_: bleed, damage over time (in copy)

**Burrow**:
A sand worm's move: it sinks into the sand while a red ring shows where you
stand, runs under the sand and bursts up in the ring, hurting whoever is still
in it. Walk out of the ring to dodge it. The Sand Wyrm burrows too, with a
bigger ring.
_Avoid_: dig, tunnel

**The Caverns**:
The dark field under The Mountains, for levels 48 and up, reached through The
Mountains 3's cave mouth (its west gate) into The Caverns 1 (Lv. 48-50,
glow-worms, with antlions as guests), through **The Lantern Camp** to The Caverns 2 (Lv. 50-55,
glow-worms, moles, pale newts and glowcaps that puff spores, with sand worms and
fireflies as guests), or down The Desert
2's **sinkhole** straight into The Caverns 2; The Caverns 3 (Lv. 55-60, pale
newts, crystal crabs, boulder bugs, quartz tortoises that fling shards and
pangolins that flick their scales) is beyond it, and The Caverns 4 (Lv. 60-65,
boulder bugs, cave wisps, spiderlings, stalagmites that spring onto you,
pangolins, cave toads that croak at you, and the **Crystal Spider**) beyond
that. Their maps are dark (see **The dark**). On the World map they sit in the **Underground** inset, joined to the
island by dashed tunnels.
_Avoid_: cave, dungeon, underground (as its name)

**The Lantern Camp**:
A rest place under ground between The Caverns 1 and 2, for Lv. 50 and up: a
map with no monsters, no signpost and no quests, lit by lanterns (not dark),
where Wilfred Teh keeps a stall and a **campfire** heals as The Outpost's
bonfire does. The Caverns 1's west gate leads in, and its own west gate on to
The Caverns 2. A gate takes anyone in; the World map's teleport needs Lv. 50
("Lv. 50+"). On the World map it sits in the **Underground** inset between The
Caverns 1 and 2.
_Avoid_: rest stop, base, town (as its name)

**The Metro**:
The underground railway under The Desert, for levels 65 to 75, reached down
**stairs** at The Desert 3's north-west into The Metro 1 (Lv. 65-67, tunnel
rats and pigeons that run at you, with stalagmites as guests). Its maps are station platforms with a **line**
across them that **trains** run along. The Metro 2 (Lv. 67-70, "The Junction")
has two lines crossing, whose trains take turns, and **drain grates**, with
tunnel rats, lamp moths and mop buckets that splash water along four lines,
with pigeons as guests.
The Metro 3 (Lv. 70-73,
"The Depot") has one line and a **siding** either side of it, with track
crickets and rust centipedes. The Metro 4 and its boss, the Runaway Engine, come
later (docs/plains/plans/metro.md). Not on the World map yet.
_Avoid_: subway, underground, tube (as its name)

**The Cloudtop**:
Three maps of cloud in a line, for levels 70 to 75, reached up the stairs on
The Metro 3's south platform. The Cloudtop 1 (Lv. 70-72) has **sky jellies**
(which drop onto where you stand) and **cloud lambs**, with a Big Cloud Lamb
for its mini boss; The Cloudtop 2 (Lv. 71-73) cloud lambs and **sky rays**, with
a Big Sky Ray; The Cloudtop 3 (Lv. 73-75), the end of the line, sky rays and
**thunderheads**, with a Big Thunderhead. None has a final boss. Their holes
and corners are open sky, which nobody walks into, and their **soft cloud**
slows you as **deep snow** does.
_Avoid_: the sky, heaven, the clouds (as its name)

**Train**:
What runs along a Metro **line** every 20 to 30 seconds. Its **signals** go red
and its lane shows red 2.5 seconds before it comes out of its tunnel. It hits
whoever stands in the lane once: a fifth of your HP, never the last of it, and
you are thrown off the line; a monster loses 30%, and one it finishes pays
whoever hurt it most.
_Avoid_: carriage (a parked one, on a **siding**), tram, subway car

**Siding**:
Rails in The Metro 3 that no train runs on, with a buffer stop at each end and
two **carriages** parked on each. A carriage is solid: you walk round it, and a
monster can't leap or lunge through it. A rust centipede runs fast on a siding
as on a line.
_Avoid_: dead line, spur

**Drain grate**:
A square of bars in a Metro platform's floor (The Metro 2 has three, The Metro 3 four), home to
one **drain eel**. In its grate the eel can't be hit; it lunges out at anyone
within 3 units, lies on the floor for 2 seconds, then slides back in. A beaten
eel comes back to its own grate, and eels aren't counted among a map's monsters.
_Avoid_: drain, sewer, vent

**Runaway Engine**:
The Metro 4's boss: an engine with no driver that laps the **loop** round the
booking hall. It stops at each corner, venting steam that hurts anyone near,
and throws coal at anyone 5 to 12 units off. Running, it takes a quarter of a
hit; standing, all of it; dazed at a **buffer stop**, twice. Anyone in its lane
near it is run over and thrown off the rails.
_Avoid_: train (that runs on a **line**), locomotive, the boss train

**Spur**:
Rails off The Metro 4's **loop** to a **buffer stop**, one west and one north,
each with a **lever** beside it. The **Runaway Engine** goes out along a spur
only while its lever's points are set.
_Avoid_: siding (The Metro 3's, where carriages stand), branch

**Lever**:
What sets a **spur**'s points: stand on it half a second, having walked there
yourself (a push onto it doesn't count). The points stay set for 5 seconds or
until the engine takes them, and the lever can't be thrown again for 10.
_Avoid_: switch, button, points (what the lever sets)

**Buffer stop**:
The end of a **spur**. The **Runaway Engine** sent along a spur hits it, stands
dazed for 4 seconds taking twice the damage of a hit, then backs out.
_Avoid_: bumper, end stop

**Sinkhole**:
The Desert 2's way down to The Caverns 2, a gate on the south edge of its east
basin. Below, it lets a little daylight into The Caverns 2's middle chamber.
_Avoid_: pit, hole

**Mole**:
The Caverns 2's monster (Lv. 51) that lives under ground: a mound of earth
nobody can hit or lock on to. It goes after anyone who comes near, shows a ring
under them, and comes up in it, hurting whoever is still there; then it stays
up, dizzy, for 2.5 seconds, the time to hit it, before it digs down again. It
may drop a Mole claw.
_Avoid_: digger, burrower

**Pale newt**:
A blind monster of The Caverns 2 and 3 (Lv. 53) that darts about in short
bursts. In the dark it goes after anyone near; in a lit crystal's light or the
daylight it falls asleep where it is, a "z z" over it, and fights only if hit.
It may drop a Newt tail.
_Avoid_: salamander, axolotl

**Crystal crab**:
The Caverns 3's monster (Lv. 56) with a crystal **shell**. It scuttles sideways,
turning to face whoever it chases. After its claw snap it is stuck for 1.5
seconds and can't turn: the time to get behind it. It may drop a Crystal shard.
_Avoid_: rock crab, gem crab

**Boulder bug**:
The Caverns 3's monster (Lv. 58), a pill-bug the size of a boulder. It curls
up, rolls at you, bounces off one wall and rolls on, its **shell** up while it
is curled, then lies on its back for 2 seconds. It may drop a Bug plate.
_Avoid_: pill bug, woodlouse (as its name)

**Shell**:
What takes 40% of a hit on a crystal crab from the front or sides (none from
behind), and on a boulder bug while it is curled up. A hit the shell took shows
as a grey number with a small shield.
_Avoid_: armour, block, guard

**Cave wisp**:
The Caverns 4's monster (Lv. 61), a floating wisp of light. Every few seconds it
**blinks**: it goes out and shows again about 4 units off, never through rock.
It keeps its distance and throws sparks (a ring where you stand). It is a light
itself, so it and what is near it show in the dark, and a lit crystal draws it
in to drift round it. It may drop a Wisp ember.
_Avoid_: ghost, will-o'-the-wisp (as its name)

**Spiderling**:
The Caverns 4's monster (Lv. 63), a small crystal spider that comes down from
the roof on a thread and hops. Up close it pounces; further off it shoots web
(a ring where you stand), and caught in it you walk slowly for 3 seconds. It
may drop Spider silk.
_Avoid_: baby spider, small spider

**Crystal**:
A pale stone that stands in a dark map. Hit it with a swing, a shot or a spell
and it lights for 20 seconds, for everyone, flickering in its last 3 seconds;
hit it again to start the 20 seconds over. It blocks the way as a tree does.
_Avoid_: lamp, torch, lantern

**Daylight**:
The light at a cave's mouth, from the gate out: always lit. The Caverns 1's
signpost stands in it.
_Avoid_: sunlight, entrance light

**Glow-worm**:
The Caverns 1's monster (Lv. 49): a slow larva that inches along, its tail
lit, so it shows in the dark. From a few steps off it spits glow at you. Beaten,
it leaves a **puddle** of glow that lights the ground round it for 8 seconds. It may drop a Glow sac.
_Avoid_: grub, larva (as its name)

**Underground**:
The World map's inset, above the island, for places under the ground: The
Caverns and The Lantern Camp.
_Avoid_: basement, subterranean

**The Outpost**:
A traders' camp in the middle of The Ruins 2, The Highlands 3 and The
Mountains 1, joined to each, and to The Terraces 1: a map with no monsters, no
signpost and no quests, where Daniel Kim keeps his shop. Its portals lead back to The Ruins 2
(near), on to The Mountains 1 (far), to The Highlands 3 (branch) and to The
Terraces 1 (west); The Ruins
2's and The Highlands 3's branch gates lead in. Anyone may walk in through a
portal, at any level, and those portals never say your level is too low; only
the World map's teleport needs Lv. 30 ("Lv. 30+").
_Avoid_: base, camp, town (as its name)

**Daniel Kim**:
The shopkeeper who stands in The Outpost: tap him to open his shop. He sells
every piece of gear from Lv. 30 (Runed, Obsidian, Dragonscale, Sunforged and Railsteel armour and
the Lv. 30, 40, 50, 60 and 70 class weapons), every potion including the Elixirs, and buys
spoils and gear, like Wilfred Teh. He has no Class tab, but a Temple tab,
where a party's leader starts a **temple run**. He stands solid: you
walk round him, as round a tree trunk.

**The Sunken Temple**:
The party dungeon, entered only by a temple run from Daniel Kim. One map with
four rooms and no doors between them, a private copy for each party. The World
map, a poke, a party invite and a teleport never lead into it.
_Avoid_: raid, instance (as its name)

**Temple run**:
One party's go at The Sunken Temple, 2 to 4 people of Lv. 30 or higher within
15 levels of each other: three rooms of monsters at the party's average level,
a rest, then The Many-Handed Idol. It is won when the idol falls and lost when
everyone is down at once. The first win of a day (Sydney) pays in full, later
ones less.
_Avoid_: quest (it isn't one), raid

**The Many-Handed Idol**:
The Sunken Temple's boss. Its body can't be hurt until its six arms, each with
its own health and its own attack, are gone.

**The Café Cellar**:
The easier party dungeon, entered only by a run from Josh Quek's Cellar tab in
The Café: 2 to 4 people of Lv. 10 or higher within 15 levels of each other, two
rooms, a rest, then The Grumpy Kettle. Its full reward is once a day too,
counted apart from The Sunken Temple's.
_Avoid_: basement, raid

**The Grumpy Kettle**:
The Café Cellar's boss. At 70% and 35% health it shuts its lid and can't be
hurt until the slimes it called are beaten.

**The Dark Quarry**:
The highest-level party dungeon, entered only by a run from Wilfred Teh's Quarry tab
in The Lantern Camp: 2 to 4 people of Lv. 50 or higher within 15 levels of each
other, three rooms, a rest, then The Lamplighter. Its full reward is once a day,
counted apart from the other dungeons'.
_Avoid_: mine, raid

**The Lamplighter**:
The Dark Quarry's boss. At 75% and 45% health its shutters close and it can't be
hurt until the cave wisps it called are beaten; at 30% its flame turns blue.

**Down** (in a dungeon):
At 0 HP in a dungeon run: you stay where you fell until a teammate has stood
next to you for 3 seconds. Not **defeated**: there is no card and no EXP lost.

**Map**:
One numbered part of a field, like The Plains 2 or Forest 1. Each map is a
place of its own, bigger than other places, with the view following you.
Portals join neighbouring maps, and each portal shows its map's
**recommended level**. A portal takes you at any level (since 6 Dec): below
the map's lowest recommended level it warns "Your level is too low for this
area" and still takes you (The Outpost's portal never warns). Only the World
map's teleport is locked below that level. Each map has its own trees, with trunks you and the monsters walk
round, scattered through the middle of the map and kept well clear of every
edge (since 8 Dec; they used to line the side edges, where monsters got
stuck), and a wooden **fence** along its top (since 7 Dec) that nobody,
monster or person, gets past into the sky.
_Avoid_: level, stage, zone

**Layout**:
A map's own shape: the ground you can walk on and the box its painted field
covers. Its **round** goes up whenever the shape or the gates change, and an
app a round behind can't play that map until it updates (since 13 Dec 2026).
_Avoid_: bounds (for the shape), version (for the round)

**Monster set**:
A group of monsters added to maps that are already open, all in one release:
a phone says the latest set it can draw in its hello (`monsterSet`), and the
room never sends a phone that says less a monster of a later set, its hits, or
a spoil it drops as it drops (the totals in a save can still name them, and
that phone skips names it doesn't know); that phone's fighter can't hit one,
and one never chases or hurts it. A monster nobody on the map can fight doesn't
count toward the map's number, and new ones come only of kinds someone there
can fight, so a phone alone or with other older phones always has the map's
usual number to fight. Set 1 is the sprout, ladybug, hedgehog and leaf pile (27
Dec 2026), set 2 the pinecone and tree frog (28 Dec 2026), set 3 the paper
parasol, dango, snow penguin and snowman (27 Dec 2026), set 4 the thistle,
haggis and cairn (27 Dec 2026), set 5 the tumbleweed, glowcap, prickly pear,
quartz tortoise, dust devil and stalagmite (27 Dec 2026), set 6 the pigeon,
mop bucket and sky jelly (27 Dec 2026), set 7 the scarab, gargoyle and asp (27
Dec 2026), set 8 the bagpipe, canopic jar and jackal (31 Dec 2026), set 9 the snow fox and antlion (31 Dec 2026), set 10 the pangolin and cave toad (31 Dec 2026), set 11 the wildcat, marmot and firefly (31 Dec 2026). Unlike a layout's round, it never keeps a phone off a map.
_Avoid_: round (that is a layout's), version

**Guest**:
A monster listed on a map other than its own, for a level the map recommends
that no monster of its own has (since 31 Dec 2026: a blue snail on The Plains 1,
a mole in The Desert 1). It spawns there as the map's own do and is lit by that
map's light. It keeps its one place, which adds one to the map's count, and the
places that go to the monster nearest your level go to the map's own kinds, so
the quests' monsters keep theirs. When that nearest kind is one no quest asks
for and a quest's kind is within a level, the two take the places by turns. No quest there asks for
it, so the quests and the EXP they pay stay as they were. An older phone knows
it already and sees it.
_Avoid_: visitor, stray

**Block**:
Ground in a layout that nobody can stand on: thicket, cliff, wall, water or
mesa. Walkers go round it and fliers over it; arrows and spells cross it
(since 13 Dec 2026; no map has one yet).
_Avoid_: obstacle, collider; trunk (a tree's, which is its own thing)

**Keep**:
The part of a map a boss won't leave, where its layout gives it one.
_Avoid_: arena, leash

**In sight**:
What is near enough the view to be drawn at all: the box round the camera,
moved two tiles at a time. Plants (since 4 Dec 2026) and butterflies (since 9
Dec 2026) out of sight are not drawn, so they cost nothing. Monsters out of
view are left out by a check of their own; people are always drawn. Nothing in
sight is ever left out.
_Avoid_: culled, on screen (it is a little bigger than the screen)

**Portal**:
A gate at a map's edge to its neighbour; you walk onto it and stand for a
moment; any level.
_Avoid_: travel (in copy)

**Branch gate**:
A third portal, in the middle of a map's bottom edge, leading off the main
road: The Forest 1's to The Beach 1. The Plains 3 has none.

**Teleport**:
The World map's jump to any map at or under your level, from anywhere in the
fields or the Garden.
_Avoid_: travel (in copy)

**Level**:
How far a person has come in the fields, from 1 to 75 (30 until 8 Dec 2026, 50 until 13 Dec 2026, 65 until 15 Dec 2026). EXP earned at 75 is
dropped: the bar reads "Top". The EXP to the next
level (the bar) is 74 at level 1 and grows 1.29 times a level, and 1.71 times
on the first level of a new map (3, 6 and 9), to 1,704 at level 10; then 1.12
times a level to 16,437 at level 30, and 1.09 times a level to 84,515 at level 49, 307,844 at level 64 and 728,779 at level 74
(20% smaller to level 30 and slower growing from there since 9 Dec 2026; quests
still pay what they did on the old bar). Hunting on the right map, each level takes a bit longer than
the last, except levels 20, 30, 40, 50, 60 and 70, quicker than the one before because of their new class
weapons (the levelling review, 6 Dec 2026; the weapon tier spread, 8 Dec 2026; stronger weapons, 24 Dec 2026).
Since 17 Dec 2026 the first level on a new map of the main road is also quicker than the one before:
Lv. 31 by about 4%, 39 by 1%, 47 by 5%, 52 by 2%, 65 by 6% and 73 by 1% (with the weapons of 31 Dec 2026). Its higher monsters had slowed it by taking 5% less a level
above you, and that rule went with the skills rework (docs/plains/plans/skills-layer3.md, round 2 Q3).
Never an area.

**Monster level**:
The level shown over a monster. A monster's numbers are its own level's,
whoever fights it: since 17 Dec 2026 a monster above you no longer takes 5%
less a level or hits 8% harder a level, and being above one gives no bonus.
Its HP grows with the hit of its level and the tree's power there
(`monsterHp`, **Damage curve**), and its touches and moves hit 15% harder than
its table says (`MONSTER_STRENGTH`), except up to level 3 (`GENTLE_UP_TO`:
the green and blue snails), which hit as before so a new player's first
minutes feel the same (Daniel, 18 Dec 2026). A monster's EXP comes from its level alone
(`monsterExp`): 4 at level 1, about 23% more for each level up to 25 at level
10 (rounded: 4, 6, 9, 13, 20 at levels 1, 3, 5, 7, 9), then 10% more for each
level above; from level 20 it moves by 35% of what the weapons changed its fight
since before 24 Dec 2026 (`killExpShare`). The weapons of 31 Dec 2026 hit a little
softer than those, so from level 20 a monster gives 0.3% to 1.8% more. Your own level never changes it. Your hits knock a monster
back further the more of its health they take and the higher your level is
above it, and less when it is above you (`knockScale`).

**Damage curve**:
How a hit grows with your level: (weapon + 2 a level) x 1.05 a level from
Lv. 1 (`swordDamage`, 17 Dec 2026; before, +1 a level and 5% a level from
Lv. 20). A monster's HP grows by as much at its level (`hitGrowth`), times the
**Tree's power** there. Since 31 Dec 2026 each weapon from Lv. 20 hits 10% more
than the one before it in the same hands (16% from 24 Dec), a little softer than
the weapons before 24 Dec, and monster HP stayed, so a monster of your level takes
a few more hits than it did before 24 Dec and gives a little more EXP (`killExpShare`). Numbers from 10,000 float over a hit short: "12.4K", "640K",
"1.2M" (`damageNumber`).

**Tree's power**:
How much harder the average class's best skills hit on one monster at a
level than before the skills rework (`treePower`). Monster HP is multiplied by
it. It counts only the skills there are: 1.11 from about Lv. 25 with ranks to
5 alone, raised by each layer-3 and fourth-skill release for its class. It
never goes over the plan's curve for all of them (1.05 at Lv. 16, 1.15 at 20,
1.42 at 75), so no release leaves the monsters ahead of the skills.

**Map room**:
One live copy of a map, holding the monsters and up to 20 people at that
moment. When it's full, the next person gets a new copy.
_Avoid_: server, instance (in copy); **Room** is the World's copy of a place

**Spoil**:
What a monster sometimes leaves when it dies, such as a Green snail shell.
Each monster has its own small chance of leaving one. It goes into the Bag
of whoever did the most damage, and of each of their party members on the
same copy of the map. Wilfred buys a spoil by where its monster lives: 1 SOW
coin for a map whose band starts below Lv. 30 (The Plains to The Ruins 2), 2
SOW coins from Lv. 30 (The Ruins 3 and later). A spoil from maps either side
sells at the higher price.
Rarer than a spoil, a kill can also drop a piece of **Gear** (see Gear).
_Avoid_: loot, drop (in copy)

**Party**:
Up to 4 people in the fields who share EXP, spoils, gear drops and quest
kills from monsters killed on the copy of a map they're all on. Made by
inviting someone, or asking to join their party, by tapping them; they
accept or decline within 30 s. It lasts across maps, keeps someone who left
the World for 5 minutes, and ends when one person is left. Its **leader**
can kick; when the leader goes, whoever has been in it longest leads.
_Avoid_: group, team (in copy)

**Gear**:
The weapons and armour someone owns for the fields: a sword, a helmet and
body armour. Bought for SOW coins, kept in the Bag, never lost: Wilfred Teh
sells the gear below Lv. 30 and Daniel Kim every piece from Lv. 30. A monster kill also drops a piece 1 time in 200 (a boss instead drops
its own pieces 1 time in 10: see Boss): one of Wilfred's pieces within 3 levels of the monster's
level (the nearest level when none is that close), with weapons only for the
killer's class (a beginner's are the Bronze, Iron and Steel swords). It goes
to whoever landed the killing hit, and to each of their party members on the
same copy of the map, each a piece for their own class. It flies to the Bag
with "Dropped: Steel helmet" across the top.
_Avoid_: equipment, items (in copy)

**Equip** / **Equipped**:
Choosing which owned sword, helmet and body armour you wear. You change it
from the Bag anywhere, inside a map too; there the room reads your new gear
from your profile within about 2 seconds, and everyone sees it. Gear dropped
in a map can be equipped once it has saved (a moment after it drops).
_Avoid_: wield, wear (in copy)

**Starter sword**:
The sword everyone has from the start. It can't be sold, and you always
have a sword equipped.

**Defence**:
What armour gives: that many points come off each hit you take, never below
1.
_Avoid_: armour rating, DEF (in copy)

**Armour tier**:
The metal a helmet and body armour come in, one tier at each level a new set
opens: Leather (Lv. 1), Bronze (3), Iron (6), Steel (9), Mithril (15), Gilded
(20), Runed (30), Obsidian (40), Dragonscale (50), Sunforged (60, the Sand
Wyrm's) and Railsteel (70, for The Metro). Each tier has its own colour on the
helmet, the top and the thumbnail. From Lv. 30 a new tier comes every 10
levels.
_Avoid_: rarity, grade

**Potion**:
Something you drink in a map by tapping the potion slot. A red potion heals
30 HP, a greater potion 75 and a mega potion 150; Wilfred Teh and Daniel Kim
sell them 10, 4 and 2 for 1 SOW coin. An **Elixir** heals 250 and a **Grand
elixir** 400; only Daniel Kim sells them, 6 for 5 SOW coins and 3 for 4. Every
potion comes to 300 HP a coin. You carry up to 100 of each. The potion slot drinks
the one you chose in your Bag (red until you choose). Inside a map, potions
are the only heal you choose; a level up also fills your HP. Blue potions (MP)
wait until MP exists and their slot is hidden.
_Avoid_: consumable (in copy)

**Pack**:
What potions are sold in: 10 red, 4 greater or 2 mega for 1 SOW coin, 6
Elixirs for 5, or 3 Grand elixirs for 4.
_Avoid_: bundle, stack (in copy)

**Fountain**:
The Garden's centre piece (the birdbath on older apps). Standing within
1.6 units of its middle heals your Plains HP by 12% of your most (at least 8)
every 10 seconds, up to your most: the only healing outside a map. Your HP otherwise carries over between
maps, and fills only on a level up and when you respawn after dying.
_Avoid_: well, healing spot (in copy)

**Wilfred Teh**:
The Garden's shop, by the portal to The Plains: he sells the gear below Lv. 30
and the red, greater and mega potions, buys spoils and gear, and resets a
class. The Lv. 30 gear and the Elixirs are Daniel Kim's. He also keeps a stall
in The Lantern Camp, where he sells the weapons and armour from Lv. 60 (the
Sunforged and Railsteel sets, which Daniel Kim sells too) and the same potions, and buys
spoils and gear; that stall has no Class tab.

**World map**:
The overview of every field, with the Garden as one spot, the maps joined
by their portals, each map's recommended level, where you are, and how
many people are on each map now. It is drawn as one island, close to
square, each area its own patch of ground, the road winding from the Garden
in the south-west to The Desert in the north-east. It opens on where you
are, not the whole island; pinch,
the +/- buttons or "Show the whole map" zoom it out and in, and a drag
pans it.
_Avoid_: atlas, overview (in copy)

**The dark**:
How a dark map is drawn (The Caverns): its ground dim, and a soft **light**
round each person, each lit crystal, a cave's daylight and a glow-worm's puddle
that shows it in full. Something outside every light is a faint shape, and a
monster there shows only its eyes. Auto-lock picks only monsters in a light;
a hit lands either way.
_Avoid_: fog of war, shadow

**Cave light**:
The World setting for how dark a dark map is, Normal or Bright ("Bright cave
light" in the Settings tab). Bright lifts the dark and widens your light. It
changes nothing in a fight.
_Avoid_: brightness, gamma

**Minimap**:
The small map in the corner of a map, showing you, other people, monsters
and portals.

**Quest**:
A task a map's signpost gives you, such as "Beat 12 green snails". Each map
has a first quest and **follow-ups**, each opening once the one before is
claimed, asking for more kills for more EXP and never fewer coins: as many quests as
levels the map's band spans, never under three (four in The Ruins and The
Mountains, five in The Desert and The Caverns 2 to 4). A first quest pays a
share of the EXP bar at the map's middle level (90% at Lv. 1, 76% at Lv. 3,
tapering toward 35%) but never more than 52 of that map's kills, the same rule on
every map unless a map sets its own, and each follow-up 20% more. Whatever those
give, a first quest pays at least 35% of the level's real bar and no quest more
than one whole bar. A map with more than three quests pays no more coins all told
than its three did, and quests on maps up to The Mountains, and in The Blossom
Terraces, pay none. Reaching the kill goal
makes the quest ready; stand at that map's signpost and claim it to receive its
EXP, and any SOW coins, once. A claimed quest's row in the Quests list shows each
monster it took and the total ("12 defeated"): the kills a quest counts stop at
its goal, so that is the goal's numbers.
_Avoid_: mission, task (in copy)

**Signpost**:
The post near where you arrive in a map that holds that map's quests. A gold
"!" over it means a quest there can be accepted; a grey one, that you have one
going; a bouncing gold "?", that a quest there is ready to claim.
_Avoid_: notice, quest board

**Level up**:
Reaching the next level, from a fight or a quest. Everyone in the map room
sees a burst of light around you and "Level up!" with your new level.

**Skill**:
Something you use from a skill slot in a map, beside the basic attack:
Heavy attack, Dash and Pierce for beginners, each with a skill level from 1
to 3, or your job's three class skills once you have one. Each has a cooldown
before it can be used again.
_Avoid_: ability, spell, move (in copy)

**Skill point**:
What you spend in the Skills window to learn a skill or raise its level. Beginner
points come one a level from Lv. 1 to Lv. 10 (capped at 10). Separate job skill
points start at 3 at Lv. 10 plus 1 each level after, and bank while you stay a
beginner.
_Avoid_: SP (in copy)

**Skill slot**:
One of the four rings by the sword button. Learned skills fill them in the
order you learned them until you choose otherwise in the **HUD editor**; on
the web they're Q, E, R and F, and the key follows the slot. With a job,
your class skills take the slots instead, in the order learned. A slot
fades while its skill cools down and lights up when it's ready again;
there's no countdown number. On a phone a tap skill casts when your finger
lifts on the slot, and a hold skill charges while it's down and casts when it
lifts; drag off the slot and it turns red, and letting go there cancels with
no cooldown spent (keys on the web are unaffected). Sliding off the sword
button stops swinging the same way. A skill's cooldown is the same clock
time wherever you go: it carries into the next map, the Garden and a restart
of the app, saved once as you leave a map (`combat.readyAt` on
`plainsProfiles`).

**HUD editor**:
Opened from Edit HUD in a map's Settings: move the skill slots and the
potion slot, and choose which skill each slot holds. Saved to your account
when you tap Done.
_Avoid_: layout editor, customise (in copy)

**Job**:
A path chosen from Lv. 10: Mage (Sijin Yang, staff), Archer (Josh Kim, bow),
Rogue (Wilfred Teh, dagger) or Warrior (Josh Quek, greatsword). Stored on
`plainsProfiles` as optional `job`, `jobSkills` and `jobSince`, and resettable
at Wilfred Teh for 200 SOW coins. Shown as a colour-coded initial badge next to
names in the World and in the fields. Every hit from a job (basic attacks
and every damaging class skill, each hit of a two-hit skill on its own roll)
can be a critical hit for 1.5x damage: Mage and Warrior 5%, Archer 7%, Rogue
15%. Beginners never crit.
_Avoid_: class (in backend identifiers; "Class" is used in player-facing copy)

**Class quest**:
The Lv. 10 quest "Beat the Giant Snail", offered on the Class tab of any of the
four trainers (Josh Kim and Wilfred Teh in the Garden; Sijin Yang and Josh Quek
in the Café). A player may accept copies from any or all four trainers, then
turn in at one accepted trainer after defeating the Giant Snail in The Plains 3
to choose that class and receive 1,065 EXP, 7 SOW coins and its Lv. 10
apprentice weapon. Resetting a class at Wilfred keeps the quest done so a new
class can be chosen straight away.

**Special move**:
Something a monster does besides walking at you, with a 0.6 s wind-up and a red
**mark** on the ground where it will land: a lane for a lunge (the snake), a
ring for a throw (the monkey's coconut) or a dive (the hawk), a longer, wider
lane for a charge (the bull), a cone for a breath (the mummy's grave dust). A
charge hurts everyone it runs over on the way, once each, and leaves the bull winded for 0.6 s; it hurts only where the
bull is as it passes, so stepping into the lane behind it is safe. For the
other moves, whoever is still in the mark when it lands is hit; walking or
dashing out of it dodges it. A hawk whose target falls or leaves mid-dive
comes down where it is instead, and its mark hurts nobody. A monster making one isn't
stunned or knocked back, and its body doesn't hurt on touch. The Giant Snail's
stomp came first and works much the same, but with a 1.2 s wind-up, and its
body still hurts on touch while it stomps. The wait before the next move is
random each time, within a range set per monster (since 8 Dec, Daniel: moves
come more often and less predictably), so you can't count the beat. The monkey
keeps walking at you while it throws and between throws; it no longer stands
off a few steps away.
_Avoid_: attack, skill (those are yours)

**Flight** (of a flier):
How a monster that dives flies between dives, dives, and moves its wings. The
hawk (and the vulture) circles at a steady height, beats its wings steadily and
glides straight down onto its mark. The eagle (since 10 Dec 2026, Daniel) soars
higher on its wide circle, mostly gliding between slow beats, hangs still with
its wings spread as it winds up, then stoops: it holds its height most of the
way and drops steeply at the end. The bat flits low on a zig-zag circle,
turning back every so often and swinging nearer and further, flutters fast,
shivers as it winds up, swoops from closer in and quicker, and darts back out
fast once it takes off again. Their damage, HP and how often they dive are the
same as before.
_Avoid_: AI, behaviour tree

**Out of reach**:
A hawk in the air, from the moment it takes off, through circling you and its
dive, until it lands. Since 8 Dec 2026 (Daniel) this only means it can't hurt
you by touch: attacks reach it. Any basic attack or skill whose hitbox overlaps
where the hawk is (its spot on the ground, under where it is drawn) hits it for
the usual damage and stuns it, and a hawk stunned in the air hovers where it is
until the stun ends. A hit never pushes a hawk in the air or brings it down; it
lands only from its own dive or when it gives up. As with any monster mid-move,
a hit during the dive itself doesn't stun it. A lock on a hawk in the air turns
you toward it, on the phone and in the room alike (both use `headingToLock`),
and aims and lunges pick it like any other monster.
A skill that hits more than once (Twin Claw, Double Shot, Twin Stab) keeps the
target it picked when cast. If the target has died by a later hit, that hit
goes to another monster in the skill's reach (Twin Stab: on the blade's side of
where the lunge ends), or lands nothing if there's none. A Double Shot or Roll
Shot cast with no target flies along its line and hits the first monster in
reach on it.
After a dive that lands it sits on the ground for 3 s, then takes off
again if whoever it chases is still standing. A dive cut short because its
target fell has no such window: the hawk comes down where it is and takes off
again whenever it chases someone still standing, which can be at once.

**Boss**:
One big monster a map, at most one alive per room, coming 1 to 1.5 minutes
after the room opens and again 1 to 1.5 minutes after each kill, with a room
banner: the Giant Snail (The Plains 3), the Giant Monkey (The Forest 3), the
Giant Bull (The Highlands 3), the Golem King (The Ruins 3), the Great Yeti (The Mountains 3), the Sand Wyrm (The Desert 3) and the Crystal Spider (The Caverns 4). Only fighters who damaged it and are alive on the
map when it falls get its EXP and kill credit, split by damage. Each kill drops
a piece 1 time in 10. Upgrades hurt a boss but never pin, stun or drag it, and
Smoke Bomb doesn't fool it; War Cry turns it.

**Giant Snail**:
The Lv. 10 boss of The Plains 3 (1,050 HP), whose kill counts for the Class quest. It stomps, slowly, and by turns with that spits a
glob of slime at where you stand; caught in it you walk slowly for 2 seconds.
It drops a Steel helmet or Steel plate.

**Giant Monkey**:
The Lv. 19 boss of The Forest 3 (4,500 HP). A barrage (five coconuts in a row,
each at where you stand as it throws), a star (16 coconuts on 8 rays all round
it at once) and a 6-unit charge; up close it stomps as well.
No hit stuns or pushes it. It drops a Gilded helmet, a Gilded plate or the killer's Lv. 20 class weapon.

**Giant Bull**:
The Lv. 28 boss of The Highlands 3 (8,100 HP). Two stomps in a row up close and
three charges in a row from further off, each aimed again. Near or far it also
kicks up three rocks, one after another, each at where you stand.
No hit stuns or pushes it. It drops a Runed helmet, a Runed plate or the killer's Lv. 30 class
weapon.

**Golem King**:
The Lv. 36 boss of The Ruins 3 (12,000 HP). It walks up to you, and up close
it slams round itself and throws its star by turns: twelve boulders all round it
at once, then twelve more turned to land in the first twelve's gaps. From
further off it throws its star, or (half as often) four boulders one after
another at where you stand. No hit stuns or pushes it. It drops a Runed
helmet, a Runed plate or the killer's Lv. 30 class weapon.

**Great Yeti**:
The Lv. 48 boss of The Mountains 3 (22,000 HP). Two stomps in a row up close,
as the Giant Bull's; further off, its ice breath or an avalanche. Near or far
it leaps onto you, then stands winded for a moment; it never leaps off its
shelf. No hit stuns or pushes it. It drops an Obsidian helmet, an Obsidian plate or the
killer's Lv. 40 class weapon.

**Ice breath**:
The Great Yeti's move from a few steps off: a cone on the ground from its feet
toward whoever it chases, then everyone in it is hurt and walks slower for
3 seconds (**chilled**).
_Avoid_: frost, freeze (nothing stops you)

**Avalanche**:
The Great Yeti's move from further off: three lanes marked down the field,
one on whoever it chases, then a boulder rolls down each and hits whoever is
in its lane. Step out of the lane to dodge it.
_Avoid_: rockfall, boulders (the Golem King throws boulders)

**Crystal Spider**:
The Lv. 66 boss of The Caverns 4 (89,000 HP), in the round hollow at its west
end. Up close it stomps; further off it shoots web. Near or far it charges
through where you stand, then stands winded for a second. About every 25
seconds of a fight comes its **lights out**: it screeches, every lit crystal goes dark,
everyone's own light shrinks to half for 8 seconds, and it climbs to the roof,
where nothing can hit it, then drops on someone (a ring shows where). A crystal
lit while it stands in that crystal's light **dazzles** it: it stands still for
3 seconds. Each crystal dazzles it once between two lights out. No hit stuns or
pushes it. It drops a Sunforged helmet, a Sunforged plate or the killer's Lv. 60
class weapon, and its own prize, the **Crystal helmet**, 1 time in 20 to whoever
did it most damage.
_Avoid_: spider queen, Crystal Queen

**Crystal helmet**:
A helmet (Lv. 65, Defence 20) only the Crystal Spider gives: no shop sells it
and no other monster drops it. Worn in The Caverns, your own light reaches 4.5
units instead of 3.5. It sells for what a Sunforged helmet does.
_Avoid_: crystal hat, glowing helmet

**Sand Wyrm**:
The Lv. 63 boss of The Desert 3 (75,000 HP). A thrash round itself up close,
and from further off it burrows and bursts up under you, or sends sand
spouting up all round it on eight rays. Near or far it blasts sand in a cone,
and whoever is caught walks slowly for 2.5 seconds. No hit stuns or
pushes it. It drops a Sunforged helmet, a Sunforged plate or the killer's Lv. 60 class weapon.

**Slam**:
A stone golem's or a yeti's move: it stands still over a red ring round
itself (a second for a golem, 1.4 s and a wider ring for a yeti), then hurts
whoever is still in it. A hit doesn't stop it.
_Avoid_: stomp (for a golem; a boss stomps)

**Class skill**:
One of a job's three skills, each with ranks 1 to 5 bought with class points
(3 at Lv. 10, one a level after). Mage: Twin Claw, Blink, Group Heal. Archer:
Double Shot, Roll Shot, Arrow Rain. Rogue: Twin Stab, Dodge, Fan of Knives.
Warrior: Cleave, Charge, Iron Wall. Once you have a job, Heavy attack, Dash and
Pierce no longer work. Twin Stab, and Triple Stab and Flurry after it, heal the
Rogue 8%, 10% and 12% of the damage their stabs deal, at most 3%, 3.5% and 4% of
the Rogue's max HP a use (since 28 Dec 2026); Backstab and Assassinate don't.

**Rank**:
One step of a **Class skill** or an **Upgrade**, from 1 to 5. Rank 5 is the
top rank, and does 10% more with a 10% shorter cooldown. Until 17 Dec 2026 ranks
went to 10; rank r is worth that old rank 2r, and ranks above 5 came back as
class points.
_Avoid_: level, skill level (a level is yours or a monster's; beginner skills
keep "skill level", 1 to 3)

**Upgrade**:
One of the two stronger skills a **Class skill** opens at **Rank** 5, such as
Triple Claw or Fireball from Twin Claw. You choose one for good and the other
stays locked; the one you choose takes the place of the skill it came from in
its **Skill slot**. An upgrade carries its skill's rank-5 bonus at every rank,
and its rank 1 does more than rank 5 of the skill it came from, in one use and
over a fight.
_Avoid_: evolution, advanced skill, tier 2, second job

**Layer 3**:
The skill an **Upgrade** opens at its **Rank** 5, one under each upgrade, such
as Claw Barrage under Triple Claw or Pyroblast under Fireball. Nothing to
choose: learning it takes the upgrade's place in its **Skill slot**, and its
rank 1 does more than the upgrade's rank 5. The Mage has six from 18 Dec 2026,
the Archer, the Rogue and the Warrior six each from 19 Dec 2026. The upgrade
is layer 2 and the
class skill layer 1.
_Avoid_: tier 3, third upgrade, ultimate (an Ultimate is the meter skill)

**Fourth skill**:
A class's fourth class skill, from Lv. 20, on the fourth button: the Mage's
Arcane Orb from 19 Dec 2026, the Archer's Hawk Companion and the Rogue's Shadow
Clone and the Warrior's Leap from 20 Dec 2026. It has its own pair of
**Upgrades** and a **Layer 3** under each, as the first three do. Before
Lv. 20 it shows in the **Skill tree**, shut.
_Avoid_: fourth slot skill, bonus skill, ultimate (an Ultimate is the meter skill)

**Hawk**:
The Archer's companion from **Hawk Companion** (their **Fourth skill**) and its
upgrades: for a while it pecks the monster its Archer hit last, once a second,
and circles them while they have hit nothing. Not the Highlands' hawk, a monster.
_Avoid_: pet, familiar, summon

**Mark** (a hawk's):
Scout Hawk's and Eagle Eye's gold eye over a monster: while it lasts, everyone's
hits on that monster do 10% more. Not Nailing Shot's red ring, which is the
Archer's own.
_Avoid_: debuff, spot

**Shadow**:
A faint copy of the Rogue beside them, from **Shadow Clone** (their **Fourth
skill**) and its upgrades: for a few seconds it copies the Rogue's hits on the
same monster, at a share that grows while it stays. Split Shade has two, Shadow
Army three. A copy pushes and stuns nothing. Not Shadow Step, a sidestep, or
Shadow Veil, the Rogue's **Ultimate**.
_Avoid_: clone (in copy; the skill is Shadow Clone), decoy, double

**Leap**:
The Warrior's **Fourth skill**: held and aimed like a rain, a leap of up to 4
units onto the spot (onto the monster locked on), unhurt in the air, landing on
every monster round it. Earthquake lands wider and stuns; Aftershock's landing
holds them there and a second ring knocks them back. Guardian Leap lands beside
the party member in most trouble and turns the monsters round them on the
Warrior; Last Stand also guards that friend and steadies the Warrior.
_Avoid_: jump, slam (Ground Slam was another draft), dash

**Mastery**:
The fourth layer of the **Skill tree**: two under each **Layer 3**, opening
once that layer 3 is at rank 5, whatever your level. You choose one of the two. It is not a new cast: it makes the layer
3's own cast stronger in one or two ways (a burn, a splash on what stands beside
it, more damage to the wounded or to a crowd, health back, a shield). Five
ranks, a class point each. In the app it is called by its name or "mastery", never by its layer.
_Avoid_: layer 4 skill (in copy), passive, perk (the ways one helps, in code)

**Path**:
The **Upgrade** you chose from a pair, with the **Layer 3** and the **Mastery**
chosen under it. Wilfred switches one: 50 coins a layer, so 50 for a mastery alone, 100
for a layer 3 with its mastery and 150 for all three, the ranks coming back as
class points ("switching paths"). The class reset
(200 coins) still undoes the lot.
_Avoid_: branch, build, spec

**Skill tree**:
The board in the Skills window: the basic attack on top, your class skills
under it, and under each of those its two **Upgrades**, shown even while
locked, and under each upgrade its **Layer 3** and one tile for that layer 3's two **Masteries**,
faded while locked or off your path.
_Avoid_: skill board, talent tree

**Wormhole**:
What a Mage's Warp leaves where they blinked from: for about two seconds it
drags the monsters on it toward its middle and hurts them a little each
pulse. A boss is hurt but never dragged.
_Avoid_: black hole, vortex, portal (a portal joins two maps)

**Sanctuary**:
A healing circle a Mage lays on the ground. It stays where it was laid for
6 seconds and heals whoever stands in it each second. Aimed by the joystick
alone, never the lock; with the stick at rest it lands on the Mage.
_Avoid_: heal zone, healing field

**Shield**:
What a Mage's Guardian Light puts on everyone it reaches: it takes the next
damage in their place, up to its HP, and is gone after 5 seconds. A new one
replaces the old; they don't add up. A hit it takes whole shows "Blocked".
_Avoid_: barrier, guard (a guard, as Iron Wall's, cuts every hit by a share)

**Pinned**:
What an Archer's Pinning Shot does to the monster it hits: for a second and a
half to three seconds it can't move, chase or be knocked back, but still hurts
whoever stands against it. A boss is never pinned.
_Avoid_: rooted, frozen, stunned (a stun is the short pause after any hit)

**Falling Star mark**:
The golden mark an Archer's Falling Star puts on the ground where it will land,
0.8 seconds before it does. Everyone in the map sees it.
_Avoid_: target, reticle (the Archer's own aim ring while holding)

**Primed stab**:
A Rogue's next basic stab soon after a Shadow Step (within 1.3 seconds at
rank 1, up to 2 at rank 5): a sure critical hit with extra damage. The
dagger glows while it lasts.
_Avoid_: charged stab (a charge is a held skill)

**Lost** (a monster):
What a Rogue's Smoke Bomb does to the monsters chasing them: they stop chasing
until the smoke clears or the Rogue hits them, then come back. A boss is never
lost.
_Avoid_: blinded, confused, stealth

**Stunned** (a monster):
What a Warrior's Stunning Charge does to the monster it hits: for a while it
can't walk, chase, start a move or hurt anyone it touches. Stars circle its
head. A boss is never stunned.
_Avoid_: dazed (the code's word, `dazedUntil`), frozen

**Taunt**:
What a Warrior's War Cry does to the monsters near them, a boss too: they turn
on the Warrior and stay on them until the cry is over, whoever else hits them.
_Avoid_: aggro, provoke

**Arrow Rain aim**:
Where an Archer's Arrow Rain lands. While it's held the joystick aims the
ring instead of walking: the stick's direction is the bearing and its tilt the
distance, from about 1 unit ahead at a slight tilt to the skill's full reach at
full tilt. With the stick at rest it lands straight ahead at full reach. A lock
wins over the stick: the ring sits on the locked monster and follows it, never
farther than the reach. The room checks the spot the phone sends against the
same rule. On the web the keys aim at full reach.

**Basic attack**:
What the attack button does: the sword swing for beginners, or your job's own
attack: Arcane Claw (Mage), an arrow (Archer), a quick forward stab (Rogue) or
a wide greatsword arc (Warrior). With nothing in reach an Archer's arrow still
flies the way they face, to full reach.

**Moves card**:
The Class tab's list of a class's basic attack and three skills, each with a
looping preview of a stand-in fighter using it on a practice snail, a line on
what it does and its rank-1 numbers. One preview plays at a time; Reduce Motion
shows still frames.

**Class weapon**:
A weapon only one job can buy and equip, drawn in the hand by its kind: bow,
dagger, greatsword or staff. Each class has one at Lv. 10, 20, 30, 40, 50 and 60,
each tier hitting harder by a wider range than the last. A beginner can buy none. One already owned by
someone of another job (bought before 7 Dec 2026, or kept after a class reset)
stays in their Bag and can be sold, but not equipped.

**Ultimate**:
A class's one big move, there from the moment you have a class (no skill
point): Arcane Beam (Mage), Gale Arrow (Archer), Rage (Warrior) and Shadow Veil
(Rogue). It has its own round button just above the attack button (T on the
web) and can be used only when the **Ultimate meter** is full, which it empties.
_Avoid_: super, special (a **Special move** is a monster's), limit break

**Ultimate meter**:
The ring round the Ultimate button. It fills only from damage you deal to
monsters yourself (not overkill, not a party member's), about 90 s of steady
fighting with your basic attack to fill, and glows when full. It never drains,
doesn't fill while an Ultimate runs, empties when you die or reset your class,
and is kept between maps the same way skill cooldowns are.
_Avoid_: rage bar, energy, charge (a **Class skill** charges)

**Class advancement notice**:
The card a beginner sees from Lv. 10 until they accept a Class quest: above
the HP bar in the fields ("go back to the Garden"), and above the chat bar in
the Garden and the Café. It names each class's trainer, by place.
_Avoid_: job notice, banner (that's the Giant Snail's)

**Milestone**:
A lasting change to someone's progress in the fields: EXP gained, a level, a
death, an item or a spoil. Only milestones are kept; a fight's moment-to-moment
isn't.
_Avoid_: save, checkpoint (in copy)

**Plains visit**:
One admission of one person to one map room, numbered by Convex when the
room lets them in. The room's milestone batches are counted within a visit,
so two rooms holding the same person never share batch numbers. The newest
visit wins once it has saved: an older room's next save still counts, and then
that room tells the phone it was replaced.
_Avoid_: session, lease (in copy)

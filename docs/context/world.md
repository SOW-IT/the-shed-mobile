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
the Café, the Beach or the Library, plus each person's home.
_Avoid_: level, map, scene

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
and the actions (visit, invite, play, mute, block, report).
_Avoid_: card (in copy), avatar (that's the profile photo)

**Head to head**:
Your games against one person, per game: played, your wins, theirs and
draws. Counted per game for the Café tables and mahjong hands you both sat
from 2 Dec 2026; Café games before then show as one "Earlier Café games" row.
Arcade scores and scissors paper rock duels aren't head to head.
_Avoid_: versus, rivalry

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
Not now (you're told it wasn't taken up). One open ask per pair, ten minutes
before asking the same person again, and none between blocked people.
_Avoid_: knock (in copy), request (that's a reimbursement Request)
_Avoid_: room, house (in copy)

**Backyard**:
The farm behind a home: crop plots to plant, water and harvest, and pens for
chickens and cows to feed. A crop or animal needs looking after once each Sydney
day.
_Avoid_: garden (that's the shared place), farm (alone, in copy)

**Bag**:
Where someone's seeds, feed and harvest are kept.
_Avoid_: inventory

**Shop**:
A character who trades in SOW coins: the Café's shop sells furniture, and the
farm shop by the Garden's flower bed sells seeds, animals and feed and buys
crops and eggs.
_Avoid_: store

**Notice board**:
The Garden's board, holding notices admins pin up and the viewer's own
notifications.
_Avoid_: announcements (those are [Org](./org.md)'s messages to Leaders)

## Café tables

**Café table**:
A seat-for-two game in the Café: Four in a Row, Tic-tac-toe, Dots and Boxes,
Five in a Row, Reversi, Mancala or Memory Match. Sitting at a table with
someone starts one round, with a timer per move (in Memory Match, one timer
covers both cards of a turn). Café tables pay no coins.
_Avoid_: match, lobby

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
[ADR 0024](../adr/0024-plains-live-map-on-durable-objects.md).

**The Plains**:
A place, reached through a portal from the Garden, where people fight
monsters together to earn EXP and level up. Bigger than other places, with
the view following you.
_Avoid_: dungeon, RPG (in copy), level (that's what you reach)

**Map room**:
One live copy of a Plains map, holding the monsters and everyone in it at
that moment.
_Avoid_: server, instance (in copy); **Room** is the World's copy of a place

**Milestone**:
A lasting change to someone's progress in the Plains: EXP gained, a level, a
death, an item or gold. Only milestones are kept; a fight's moment-to-moment
isn't.
_Avoid_: save, checkpoint (in copy)

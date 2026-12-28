# Games

Short single-player games you can play anywhere, even offline, each with a
leaderboard for everyone at SOW. This context owns the games, each person's
best and the leaderboards. Games are opened from the offline screen, Games and
the [World](./world.md)'s arcade; the Café's table games belong to the World.
Guess! and Spot On, party games for a room, have their own Party games
section under them in the Games list, with no leaderboard. Mini Golf has a
new hole each day, a nine-hole course and its own results.

## Language

**Arcade game**:
One of the single-player games: Sky Shooter, Mystic Man, Flap, Swoop, Hop,
Garden Dash, Crossing, Slicer, Snakes, Doubles, Stack, Harvest, Beat and Whack-a-Gnome. Each plays without
a connection or an account.
_Avoid_: mini-game (in copy), level

**Arcade**:
The cabinet in the World, and the list in Games, that opens the arcade games.

**Run**:
One play of an arcade game, from start to game over, ending with a score.
It pauses when the app stops being in front, and stays paused until the player
presses Continue; a Doubles run has nothing to pause. In Whack-a-Gnome a run is
a **round**, one minute long.
_Avoid_: game, round, attempt

**Saved board**:
A Doubles run in progress, kept on the phone after every move. Leaving the
game doesn't end the run: opening Doubles again carries on from the same
board, and only game over, or ending it by hand, publishes its score. It
belongs to the account that played it, so nobody else on the phone finishes
it; one played signed out goes to the first person who signs in and opens
Doubles, after any board of their own.
_Avoid_: save slot, paused game

**Kept game**:
A game in progress saved on the phone while it's open: an arcade run, a Café
Games table, or a Guess! or Spot On sitting. Nothing the app does to itself
loses it: an update's restart, iOS closing the app in the background, or a
crash opens straight back into it, paused, with its score, turn and timer
where they were (a cold start at the home screen opens the game it closed
in, if it was kept within the day). A screen that throws keeps the game as it
last drew it, once. Leaving the game lets it go. An arcade run kept under an
older version of its game (a new leaderboard) is let go. An open game holds
an update back until it's left, or until the app has been in the background
half an hour, when the game is kept first. A game at a World café table is
the server's: the phone keeps only that one is on, and a cold start opens the
World again for it while the server still holds the player's seat (about two
minutes). Not the Doubles saved board, which outlives leaving.
_Avoid_: save, autosave, resume (in copy)

**Perfect drop**:
A Stack bale dropped square on the one below, so nothing is cut off. It's
worth twice a plain drop, and every third in a row makes the bale wider again.
_Avoid_: bullseye, exact drop

**Merge** (Harvest):
Two pieces of the same produce touching in Harvest's crate become one of the
next size: blueberry, strawberry, radish, tomato, beetroot, onion, capsicum,
lettuce, watermelon, pumpkin. A merge is worth the new size's points. Two
pumpkins make a golden pumpkin, which clears away for 250. Only the smallest
five are dealt.
_Avoid_: combine, fuse

**Chain** (Harvest):
Merges each within a second of the one before. A chain's second merge is
worth half its points again, its third twice its points, and so on up to
three times its points from the fifth on. Shown for a moment over the crate.
_Avoid_: combo (that's Slicer's)

**The line** (Harvest):
The dashed line near the top of the crate. It turns amber when the pile comes
near it and red, with the pieces over it ringed, when something rests above it;
anything resting above it for two seconds ends the run. A piece still falling
from its drop doesn't count.
_Avoid_: limit, danger zone

**Whack-a-Gnome**:
The arcade game where Josh K.'s gnomes pop up from twelve holes and pots in a
garden bed, 3 across and 4 down, for a one-minute round that gets busier and
faster. `gnome` in ids. Every round has the same pops at the same moments
(`TIMELINE` in `src/lib/games/gnome.ts`); its seed only picks the holes, so
every round has the same top score. Like a Beat song, a round isn't kept: it's
a minute.
_Avoid_: whack-a-mole (another game's name), level

**Tap time** (Whack-a-Gnome):
How long a tap took, from the frame a gnome was first drawn to the moment the
finger landed, by the touch's own clock, so a phone slow to handle the touch
costs nothing. Within 250 ms is worth 100 points, slower is worth 100 × 250 ÷
the tap time, down to 10. Under 120 ms is a **guess**: 10 points, and left out
of the average and quickest tap on the results. A pause holds a gnome's time:
it carries on from where it stopped once the gnome is drawn again. A sunflower costs 50, an empty hole 15, and
a tap just after a gnome ducks is "Too late", for nothing. The score never
goes below 0.
_Avoid_: reaction time (in copy), speed

**Song**:
In Beat, one of the World's own tracks with notes to tap, picked on the start
card. A run is one song from start to end, and every note Perfect with
no off-beat taps scores 10,000. Each song has its own leaderboard, a tab under
Beat's. The notes come from the scores
in `scripts/sounds` (`node scripts/beat-charts.mjs`), never by ear. Not a
praise song.
_Avoid_: level, track (in copy)

**Timing**:
How far from the music a player's taps land in Beat, in milliseconds, saved on
the phone. Plus means the sound reaches them late, as over Bluetooth, so notes
fall and are judged that much later. Set by tapping along with a steady beat,
or 5 ms at a time.
_Avoid_: calibration, latency, offset (in copy)

**Speed**:
How fast Beat's notes come down the road, from 0.5x to 3x, saved on the phone.
It changes only what's drawn: notes are due, judged and scored the same at
every speed. 1x is three seconds from the top to the line. On a board of a
given size, how fast notes move at the line depends only on the speed, not on
how long the road is. At 0.5x a song waits longer before its first note, so
the road starts empty.
_Avoid_: scroll speed, tempo (in copy)

**Guess!**:
The party game where one player holds the phone sideways on their forehead,
screen out, and the room gives clues for the word on it. Always written with
its exclamation mark; `guess` in ids and file names. Not an arcade game: no
scores leave the phone.
_Avoid_: Heads Up (another app's name), charades

**Signed out**:
Every arcade game, Café Games (against Bot or passing the phone) and Guess!
play without an account, online or offline. Signed out, a phone's top bar and
a wide screen's sidebar have Games, which opens the Games list. The list
leaves out coins, the World and who's playing, and there are no leaderboards:
one line says to sign in, with the Sign in button. The server gives no board
to anyone signed out either.
_Avoid_: guest (in the code that can also mean signed in with no SOW profile)

**Party game**:
A game for a room around one phone, played offline with no leaderboard. Its
own section of the Games list, below the arcade games: Guess! and Spot On.
_Avoid_: arcade game (that's the single-player ones), group game

**Turn** (Guess!):
One player's minute with the phone on their forehead, after a 3, 2, 1 count.
Tipping it down (or tapping the right half) is got it, a point; tipping it up
(or the left half) is a pass.
_Avoid_: run (that's an arcade game's), round (in copy)

**Deck** (Guess!):
A list of words a turn draws from. The built-in decks are written for SOW and
bundled with the app, and no word is in two of them. A word that has shown,
answered or not, doesn't come up twice in one sitting until the whole deck
has.
_Avoid_: category, pack

**Word library** (Guess!):
The screen, opened from the Guess! setup only, that lists every deck's words
A-Z and searches them. It's where your own decks are made and shared decks
are found.
_Avoid_: word list, dictionary

**Your deck** (Guess!):
A deck someone made on their phone: kept there, private, and playable once it
has 5 words. A Leader can make theirs a **public deck**, which everyone sees in
the word library, signed in or not ("Made by" its owner), and can add to
their setup or copy as a deck of their own. Shared decks, in the library and
on the setup, are in a list of their own, closed until opened, after the
built-in decks and yours. Anyone signed in can report one.
A take-down sticks: made private, a taken-down deck stays for admins, and a
deck like it shared again waits for an admin. Two reports hide a public deck
until an admin takes it down or puts it back.
_Avoid_: custom deck, category (in copy)

**Mini Golf**:
A 3D golf game with three ways to play: Today's Hole, Nine Holes and Eighteen
Holes. A hole
opens at the tee, and dragging turns and tilts the view around the ball until
you press Aim; then pull back and let go to
hit. Fewest hits is best, after at most eight a hole, or twelve on the hardest. `golf` in
ids. It isn't an arcade game: it keeps its own results (`golfRounds`) and pays
coins only as the **day's prize**.
_Avoid_: putt putt, level

**Today's Hole** (Mini Golf):
One hole a day, the same for everyone, made from random obstacles at midnight
in Sydney. The first finished round to reach the server is a person's score for that
day, and any later play that day is **practice**, kept nowhere. One finished offline
counts if it reaches the server by the end of the next day.
_Avoid_: daily course, daily challenge

**Day's prize** (Mini Golf):
5 coins for the fewest hits on Today's Hole, paid once within an hour of midnight in
Sydney. One person gets it: on a tie, whoever's round reached the server first.
A round that arrives after midnight still counts but can't win.
_Avoid_: podium, daily bonus

**Nine Holes** (Mini Golf):
A nine-hole course that never changes, to play as often as you like. Each
person's best round is on one board that never resets.
_Avoid_: full course, career

**Eighteen Holes** (Mini Golf):
Nine Holes followed by nine longer, harder ones (`shared/golf/backNine.ts`), each
harder than the last. Those allow twelve hits a hole instead of eight. It keeps
each person's best round on its own board, which never resets.
_Avoid_: back nine (in copy), hard mode

**Golf round** (Mini Golf):
One play through a course. It's sent as its shots, which the server plays
again to count the hits.
_Avoid_: run, game

**Golf results** (Mini Golf):
Boards with the fewest hits first, where equal hits share a place: one for Nine
Holes, one for Eighteen Holes, and one for each day's hole, with buttons to the day before and the day
after that skip days nobody played.
_Avoid_: high scores

**Spot On**:
The party game where the clue-giver alone sees a secret spot on a scale
between two words (Cold to Hot), hides it, says a clue and passes the phone;
the others turn the dial's needle to where they think the spot is, and hold
Lock it in for 3 seconds. `spot-on` in ids, `spotOn` in code. Everyone plays
together, or two teams take turns.
_Avoid_: Wavelength (a board game's name)

**Dial** (Spot On):
The half circle the scale is drawn on, like a speedometer: the left word's
end at the left foot, the right word's at the right, its words in coloured
boxes under the two feet. The group turns its **needle** from the hub
(Daniel, 15 Dec 2026: "make it a dial (semicircle)").
_Avoid_: slider, wheel

**Clue-giver** (Spot On):
The player whose turn it is: the only one to see the spot. In Everyone mode
each player is the clue-giver once a lap; in Teams mode a smaller team's
players take turns at its extra clues, so both teams give as many (Lap).
_Avoid_: psychic, leader

**Scale** (Spot On):
The pair of words a turn is about, one at each end, and the dial between
them from 0 to 100. About 80 bundled pairs; a pair doesn't come up twice in a
sitting until every one has, and the clue-giver may swap it once a turn.
_Avoid_: card, spectrum

**Target** (Spot On):
The bands round the secret spot: within 2 scores 4, within 7 scores 3,
within 12 scores 2, five slices of 5 marks that cover a quarter of the dial.
Shown to the clue-giver, then hidden until the reveal.
_Avoid_: zone (in copy)

**Lap** (Spot On):
Every player giving one clue (in Teams mode, as many clues each team as the
larger team has players), then the scores.
_Avoid_: round

**Left or right bonus** (Spot On, Teams mode):
After a team locks in its guess, the other team calls whether the spot is
left or right of it, for 1 point; nothing on a bullseye. A setting, on by
default.
_Avoid_: steal

**Best**:
A person's highest score in one game, the only score the leaderboard keeps for
them. A run played offline or signed out is queued on the phone and published
once they're online and signed in. Runs played signed out go to the first
person to sign in on that phone, and nobody after them. See
[ADR 0020](../adr/0020-offline-games-leaderboard-keeps-each-best.md).
_Avoid_: high score (in code), record

**Leaderboard**:
One game's list of bests, one per person, by place. Anyone signed in can see
it.
_Avoid_: scoreboard, ranking

**Podium**:
A leaderboard's top three, which pay SOW coins on a leaderboard with enough
people on it. Beat's songs pay none. Climbing pays only the difference from the place already paid,
so a board pays a person at most 1st place's coins, except that winning 1st
back after losing it pays again.

**Reset**:
Wiping one game's leaderboard, usually because the game changed. Bests from
before a reset count as nothing, and the places can be won and paid again.
_Avoid_: season

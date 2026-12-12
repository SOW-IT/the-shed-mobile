# Games

Short single-player games you can play anywhere, even offline, each with a
leaderboard for everyone at SOW. This context owns the games, each person's
best and the leaderboards. Games are opened from the offline screen, Games and
the [World](./world.md)'s arcade; the Café's table games belong to the World.
Guess!, a party game for a room, has its own Party games section under them
in the Games list, with no leaderboard.

## Language

**Arcade game**:
One of the single-player games: Sky Shooter, Mystic Man, Flap, Swoop, Hop,
Garden Dash, Crossing, Slicer, Snakes, Doubles and Stack. Each plays without
a connection or an account.
_Avoid_: mini-game (in copy), level

**Arcade**:
The cabinet in the World, and the list in Games, that opens the arcade games.

**Run**:
One play of an arcade game, from start to game over, ending with a score.
It pauses when the app stops being in front, and stays paused until the player
presses Continue; a Doubles run has nothing to pause.
_Avoid_: game, round, attempt

**Saved board**:
A Doubles run in progress, kept on the phone after every move. Leaving the
game doesn't end the run: opening Doubles again carries on from the same
board, and only game over, or ending it by hand, publishes its score. It
belongs to the account that played it, so nobody else on the phone finishes
it; one played signed out goes to the first person who signs in and opens
Doubles, after any board of their own.
_Avoid_: save slot, paused game

**Perfect drop**:
A Stack bale dropped square on the one below, so nothing is cut off. It's
worth twice a plain drop, and every third in a row makes the bale wider again.
_Avoid_: bullseye, exact drop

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
own section of the Games list, below the arcade games. Guess! is the first.
_Avoid_: arcade game (that's the single-player ones), group game

**Turn** (Guess!):
One player's minute with the phone on their forehead, after a 3, 2, 1 count.
Tipping it down (or tapping the right half) is got it, a point; tipping it up
(or the left half) is a pass.
_Avoid_: run (that's an arcade game's), round (in copy)

**Deck** (Guess!):
A list of words a turn draws from, written for SOW and bundled with the app.
A word that has shown, answered or not, doesn't come up twice in one sitting
until the whole deck has.
_Avoid_: category, pack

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
people on it. Climbing pays only the difference from the place already paid,
so a board pays a person at most 1st place's coins, except that winning 1st
back after losing it pays again.

**Reset**:
Wiping one game's leaderboard, usually because the game changed. Bests from
before a reset count as nothing, and the places can be won and paid again.
_Avoid_: season

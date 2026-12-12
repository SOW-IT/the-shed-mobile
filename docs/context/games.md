# Games

Short single-player games you can play anywhere, even offline, each with a
leaderboard for everyone at SOW. This context owns the games, each person's
best and the leaderboards. Games are opened from the offline screen, Games and
the [World](./world.md)'s arcade; the Café's table games belong to the World.

## Language

**Arcade game**:
One of the single-player games: Sky Shooter, Mystic Man, Flap, Swoop, Hop,
Garden Dash, Crossing, Slicer, Snakes, Doubles and Stack. Each plays without
a connection.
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
board, and only game over, or ending it by hand, publishes its score.
_Avoid_: save slot, paused game

**Perfect drop**:
A Stack bale dropped square on the one below, so nothing is cut off. It's
worth twice a plain drop, and every third in a row makes the bale wider again.
_Avoid_: bullseye, exact drop

**Best**:
A person's highest score in one game, the only score the leaderboard keeps for
them. A run played offline or signed out is queued on the phone and published
once they're online and signed in. See
[ADR 0020](../adr/0020-offline-games-leaderboard-keeps-each-best.md).
_Avoid_: high score (in code), record

**Leaderboard**:
One game's list of bests, one per person, by place. Anyone can see it, signed
in or not.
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
